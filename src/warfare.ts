import { timedDefense } from './operations'
import { clear, distance, objective, sight, type Point } from './arena'
import { lifelike, type Plan, seasoned } from './model'
import { approachBy } from './deployment'
import { pacedRoute } from './missionRoute'
import { followWithdrawal, planWithdrawal } from './withdrawal'
import type { Battle, Event, Unit } from './sim'

type Side = Unit['side']
type Zone = 'A' | 'B' | 'C' | 'F'
export const reliefSize = (count: number) => Math.floor(count / 4)
export const withdrawalSeconds = 8
export const orderlySeconds = 12

// A surviving approach belongs to the sector. The recording owns the pre-battle copy.
export function openingZone(plan: Plan) {
  return !plan.operation &&
    (!plan.mission.task || plan.mission.task === 'Reconnaissance') &&
    !plan.mission.defend &&
    !plan.mission.rescue &&
    !plan.elimination &&
    !plan.triageDrill
    ? plan.sector?.flank
    : undefined
}

function phase(zone: Zone, start: number) {
  return { zone, start, contested: 0, alone: [0, 0], best: [0, 0], breaks: [0, 0] }
}
function sideName(b: Battle, side: Side) {
  return b.plan.adversary ? (side ? 'Red' : 'Gold') : side ? b.plan.mission.enemy : 'PMC'
}

export function captured(b: Battle, u: Unit) {
  if (!u.human.surrendered || u.dead || b.revision < 13) return false
  if (b.war && u.human.guard != null) return true
  if (b.war && b.outcome === 'Timed out') return false
  return u.side ? b.outcome === 'Secured' && !b.plan.mission.rescue : b.outcome !== 'Secured'
}

// Observer measurements never feed target selection. The only shared signal used
// by both forces is the public objective clock.
export class Warfare {
  phases: ReturnType<typeof phase>[]
  moments: Event[] = []
  retreat?: { side: Side; until: number; reason: string; rout?: boolean }
  // A patrol that breaks during an operation leaves, but the work goes on.
  routed = false
  // When the patrol's reserve sets out, and when its leader first knew of a loss.
  reliefAt?: number
  private lossAt?: number
  get closing() {
    return this.retreat?.rout ? undefined : this.retreat
  }
  private occupancy = [0, 0]
  private strained = [0, 0]
  contestedSince?: number
  private checked = false
  get current() {
    return this.phases[this.phases.length - 1]
  }
  constructor(b: Battle) {
    const flank = openingZone(b.plan)
    this.phases = [phase(flank ? 'B' : 'A', 0)]
    if (flank) b.center = { ...flank }
    for (const side of [0, 1] as const) {
      if (b.plan.adversary ? !b.plan.relief : !side) continue
      const team = b.units.filter((v) => v.side === side)
      for (const u of team.slice(team.length - reliefSize(team.length))) {
        u.reserve = true
        u.state = 'Reserve'
      }
    }
  }
  mark(b: Battle, cue: Event['cue'], text: string, actor?: Unit, tone: Event['tone'] = 'neutral') {
    b.log(text, tone, actor)
    const event = b.events[b.events.length - 1]
    event.cue = cue
    this.moments.push(event)
  }
  deploy(b: Battle, side: Side, reason: string) {
    if (side && this.routed) return
    const waiting = b.units.filter((u) => u.side === side && u.reserve)
    if (!waiting.length) return
    if (b.plan.field?.ground) approachBy(b, side, waiting)
    if (!side && reason === 'Taking over') b.net('Relief')
    if (!side && b.pending?.trigger) b.pending = undefined
    for (const u of waiting) {
      u.reserve = false
      u.state = 'Deploying'
      u.nextThink = b.time
    }
    this.mark(
      b,
      'Reserves',
      sideName(b, side) + ' reserves +' + waiting.length + ' · ' + reason,
      waiting[0],
      side ? 'bad' : 'good',
    )
  }
  withdraw(b: Battle, side: Side, reason: string) {
    if (this.closing) return
    // Going in turn takes longer than everybody running at once.
    const seconds = seasoned(b) ? orderlySeconds : withdrawalSeconds
    this.retreat = { side, until: Math.min(b.duration, b.time + seconds), reason }
    b.pending = undefined
    this.pullOut(b, side)
    this.mark(b, 'Withdrawal', sideName(b, side) + ' withdrawing · ' + reason, b.commander(side))
  }
  private pullOut(b: Battle, side: Side) {
    if (seasoned(b)) planWithdrawal(b, side)
    else this.fallBack(b, side)
  }
  private fallBack(b: Battle, side: Side) {
    for (const u of b.units) {
      if (u.side !== side || u.down || u.reserve) continue
      u.goal = {
        x: side ? b.bounds.right - 3 : b.bounds.left + 3,
        y: Math.max(b.bounds.top + 4, Math.min(b.bounds.bottom - 4, u.y)),
      }
      u.path = []
      u.post = u.cover = undefined
      u.mind.perimeter = undefined
      u.nextThink = b.time
    }
  }
  private rout(b: Battle, reason: string) {
    this.routed = true
    // A patrol on its way out no longer claims the stop.
    b.progress[1] = 0
    this.retreat = { side: 1, until: b.time + 30, reason, rout: true }
    this.pullOut(b, 1)
    this.mark(b, 'Withdrawal', sideName(b, 1) + ' breaking off · ' + reason, b.commander(1), 'good')
  }
  // A withdrawal concedes the objective. Keep ballistics, aid and prisoner
  // checks running while survivors move back to their own deployment strip.
  update(b: Battle, dt: number) {
    this.custody(b)
    if (
      !this.closing &&
      b.units.some((u) => u.side && !u.down) &&
      b.units.some((u) => !u.side && !u.down)
    )
      this.command(b, dt)
    if (!this.retreat) return false
    followWithdrawal(b)
    if (this.retreat.rout) {
      // Those who are still in somebody's sight walk off rather than vanish.
      const late = b.time - this.retreat.until
      const watched = (u: Unit) =>
        b.allies.some((v) => !v.down && v.mind.contacts.some((c) => c.visible && c.id === u.s.id))
      const gone = (u: Unit) => u.x >= b.bounds.right - 9 || (late >= 0 && !watched(u)) || late >= 30
      for (const u of b.units)
        if (u.side && !u.down && !u.reserve && gone(u)) {
          u.reserve = true
          u.state = 'Withdrawn'
          u.path = []
          // Nobody keeps watching the spot where he was last seen.
          for (const v of b.units) v.mind.contacts = v.mind.contacts.filter((c) => c.id !== u.s.id)
        }
      if (!b.units.some((u) => u.side && !u.down && !u.reserve)) this.retreat = undefined
      return false
    }
    const { side, until } = this.retreat
    const clear = b.units.every(
      (u) =>
        u.down ||
        u.reserve ||
        u.side !== side ||
        (side ? u.x >= b.bounds.right - 9 : u.x <= b.bounds.left + 9),
    )
    const opposition = b.units.some((u) => u.side !== side && !u.down)
    if (!opposition || clear || b.time >= until || b.time >= b.duration) {
      if (!b.plan.adversary && !side) b.finish('Withdrawn')
      else {
        const winner = opposition ? 1 - side : side
        b.finish(winner ? 'Defeated' : 'Secured')
      }
    }
    return true
  }
  // Count only the force's own strength, supplies and distress. Hold orders
  // remain in force until the group breaks or the player orders a withdrawal.
  command(b: Battle, dt: number) {
    for (const side of [0, 1] as const) {
      if (side && this.routed) continue
      const team = b.units.filter((u) => u.side === side)
      const field = team.filter((u) => !u.reserve && !u.down)
      const waiting = team.some((u) => u.reserve)
      if (waiting && !field.length) {
        this.deploy(b, side, 'Taking over')
        continue
      }
      if ((!side && !b.plan.adversary) || !field.length) continue
      const losses = team.some((u) => u.down)
      const pressed = field.some((u) => u.pinned || u.stress > 45 || u.human.fear > 55)
      if (waiting) {
        // Fresh patrols hold their relief force for the first checkpoint.
        // A returning garrison still follows its known reinforcement schedule.
        if (seasoned(b) && side && b.plan.operation && !b.plan.mission.front) {
          // The leader sends for them once he knows he has lost somebody, or
          // some time after word of a finished stage has come back.
          const lead = b.commander(1)
          if (lead && !lead.down && lead.squad.casualties.size + lead.mind.witnessed.size)
            this.lossAt ??= b.time
          if (b.time >= (this.reliefAt ?? Infinity))
            this.deploy(b, side, 'Moving to ' + this.current.zone)
          else if (this.lossAt != null && b.time >= this.lossAt + 7) this.deploy(b, side, 'Casualty')
          continue
        }
        if (side && b.plan.operation && !b.plan.mission.front && !b.leg) continue
        const reason = losses
          ? 'Casualty'
          : pressed
            ? 'Under pressure'
            : b.progress[1 - side] > 0
              ? 'Zone threatened'
              : b.time >= (b.plan.mission.front?.reliefAt ?? 14)
                ? 'Relief due'
                : ''
        if (reason) this.deploy(b, side, reason)
        continue
      }
      // A retreat must not award delivery, escort or observation credit.
      const paced = side === 1 && !b.plan.adversary && pacedRoute(b.plan.operation)
      if (!paced && (b.plan.operation || (b.plan.mission.task && !timedDefense(b.plan.mission.task))))
        continue
      const dry = field.every((u) => !u.mag && !u.ammo)
      // On a paced route a patrol that has lost half its people will not fight on
      // to the last man.
      const beaten = paced
        ? field.length * 2 <= team.length &&
          field.some((u) => u.pinned || u.human.fear > 40 || u.stress > 45)
        : field.length * 3 <= team.length
      const broken =
        beaten &&
        field.every(
          (u) =>
            paced ||
            u.pinned ||
            u.human.fear > 45 ||
            u.blood < 75 ||
            u.stress > 50 ||
            (!u.mag && !u.ammo),
        )
      // One man left who has slipped away, or lies hurt, empty or hidden with
      // nothing to do about it, is out of the fight. One who chose to stand,
      // or was told to hold, is not.
      const last = field.length === 1 && team.length >= 3 ? field[0] : undefined
      const mind = last?.mind
      const done = !!last && (last.blood < 78 || (!last.mag && !last.ammo) || last.human.fear > 48)
      const finished =
        lifelike(b) &&
        !!last &&
        !!mind?.alone &&
        !mind.pressOn &&
        b.mode(last) !== 'Hold' &&
        (mind.alone === 'Slip away'
          ? b.time - mind.aloneAt > 6
          : done ||
            (mind.alone === 'Hide' &&
              b.time - Math.max(last.lastThreat, last.lastShot, mind.contacts[0]?.at ?? 0) > 20))
      this.strained[side] =
        (dry || broken || finished) && (paced || !b.progress[side]) ? this.strained[side] + dt : 0
      if (this.strained[side] >= 3 - 1e-8 && paced) {
        this.rout(b, dry ? 'Out of ammunition' : 'Heavy losses')
        return
      }
      if (this.strained[side] >= 3 - 1e-8) {
        this.withdraw(b, side, dry ? 'Ammunition exhausted' : 'Heavy losses under pressure')
        return
      }
    }
  }
  // Control requires one continuous local guard. A rescuer, wall or loss of
  // the guard breaks custody. The prisoner never returns to combat.
  custody(b: Battle) {
    for (const p of b.units) {
      const h = p.human
      if (!h.surrendered || p.dead) continue
      if (p.fell === b.time)
        this.moments.push({
          cue: 'Surrender',
          time: b.time,
          text: b.name(p) + ' surrendered',
          subject: p.s.id,
          tone: 'neutral',
        })
      const near = b.units.filter(
        (u) =>
          !u.down &&
          !u.reserve &&
          !!u.lift === !!p.lift &&
          distance(p, u) <= 5 &&
          sight(b.boxes, b.terrain, u, p, 1.35, 1),
      )
      const eligible = near.some((u) => u.side === p.side)
        ? []
        : near.filter(
            (u) =>
              !u.pinned && !u.aid && !u.drag && u.stunnedUntil <= b.time && u.panickedUntil <= b.time,
          )
      const guard = eligible.find((u) => u.s.id === h.watch?.id) ?? eligible[0]
      if (h.watch?.id !== guard?.s.id) {
        if (h.guard != null) {
          this.mark(b, 'Custody', b.name(p) + ' · Guard lost contact', p)
          h.guard = undefined
          p.state = 'Surrendered'
        }
        h.watch = guard && { id: guard.s.id, since: b.time }
      }
      if (guard && h.guard == null && h.watch && b.time - h.watch.since >= 2 - 1e-8) {
        h.guard = guard.s.id
        p.state = 'Detained'
        this.mark(b, 'Custody', b.name(guard) + ' guarding ' + b.name(p), guard)
      }
    }
  }
  nextStop(b: Battle, zone: Zone, text: string) {
    this.phases.push(phase(zone, b.time))
    this.occupancy.fill(0)
    this.contestedSince = undefined
    this.mark(b, 'Relocation', text, undefined, zone === 'F' ? 'bad' : 'good')
  }
  private alternate(b: Battle): Point | undefined {
    if (this.current.zone === 'B') return objective(false)
    const sign = b.plan.mission.seed % 2 ? 1 : -1
    const { land } = b.environment ?? {}
    if (b.plan.field?.ground && land?.places) {
      // Fall back to the nearest landmark that both forces can walk to.
      const from = { ...b.center }
      const next = land.places
        .filter((p) => distance(p, from) > 20 && distance(p, from) < 48 && p.x > 30)
        .sort((p, q) => distance(p, from) - distance(q, from))
        .find((p) => clear(b.boxes, p, p, 0, 1) && b.paths.find(from, p).length)
      if (next) return { x: next.x, y: next.y }
    }
    for (const offset of [19, -19, 23, -23]) {
      for (const x of [50, 47, 53]) {
        const p = { x, y: 35 + sign * offset }
        if (
          clear(b.boxes, p, p, 0, 1) &&
          b.paths.find({ x: b.bounds.left + 4, y: 35 }, p).length &&
          b.paths.find({ x: b.bounds.right - 4, y: 35 }, p).length
        )
          return p
      }
    }
  }
  control(b: Battle, present: Unit[], dt: number) {
    if (b.plan.elimination) return
    const phaseNow = this.current
    const contested = present.some((u) => u.side) && present.some((u) => !u.side)
    if (contested) {
      phaseNow.contested += dt
      this.contestedSince ??= b.time
    } else this.contestedSince = undefined
    for (const side of [0, 1] as const) {
      const occupant = present.find((u) => u.side === side)
      // Special orders count film, buses and other cumulative milestones in
      // progress. Measure uninterrupted occupancy independently of that clock.
      const claim = b.plan.mission.task ? this.occupancy[side] : b.progress[side]
      this.occupancy[side] = !contested && occupant ? claim + dt : 0
      if (!contested && occupant) {
        phaseNow.alone[side] += dt
        if (
          !side &&
          !b.plan.operation &&
          (b.plan.mission.task ? timedDefense(b.plan.mission.task) : b.plan.mission.defend)
        )
          continue
        phaseNow.best[side] = Math.max(phaseNow.best[side], claim + dt)
        if (!claim)
          this.mark(
            b,
            'Control',
            sideName(b, side) + ' securing zone ' + phaseNow.zone,
            occupant,
            side ? 'bad' : 'good',
          )
      } else if (
        claim > 0 &&
        (side || b.plan.operation || !b.plan.mission.task || !timedDefense(b.plan.mission.task))
      ) {
        phaseNow.breaks[side]++
        if (claim >= 1)
          this.mark(
            b,
            'Control',
            sideName(b, side) + ' lost control after ' + claim.toFixed(1) + 's',
            present[0],
          )
      }
    }
    if (b.plan.operation) return
    // Only an unused listening post may move. Never erase recorded intelligence
    // or displace a physical pickup, delivery, shelter or protective detail.
    const task = b.plan.mission.task
    if (task && (task !== 'Reconnaissance' || b.progress[0] || present.length)) return
    if (this.checked || b.plan.mission.defend || b.time >= b.duration - 12) return
    const deadlock = this.contestedSince != null && b.time - this.contestedSince >= 4
    if (!deadlock && (present.length || b.time < 45)) return
    this.checked = true
    const next = this.alternate(b)
    if (!next) return
    const zone = phaseNow.zone === 'A' ? 'B' : 'A'
    this.phases.push(phase(zone, b.time))
    b.center = next
    b.progress.fill(0)
    for (const u of b.units) {
      const p = { x: next.x + (u.side ? 3 : -3), y: next.y + ((u.slot % 5) - 2) * 2 }
      u.goal = clear(b.boxes, p, p, 0, 0.45) && b.paths.find(u, p).length ? p : { ...next }
      u.path = []
      u.post = undefined
      u.mind.perimeter = undefined
      u.squad.pending = u.squad.order = u.squad.repeat = undefined
      u.squad.nextCall = u.nextThink = 0
    }
    this.mark(
      b,
      'Relocation',
      (contested ? 'Stalemate' : 'Zone abandoned') +
        ' · Switch to ' +
        zone +
        (zone === 'B' ? (next.y < 35 ? ' north' : ' south') : ' at centre'),
    )
  }
}

export function fieldReport(b: Battle) {
  if (!b.war) return
  const forces = ([0, 1] as const).map((side) => {
    const field = b.units.filter((u) => u.side === side && (!u.reserve || u.state === 'Withdrawn'))
    return {
      name: sideName(b, side),
      deployed: field.length,
      shots: field.reduce((n, u) => n + u.shots, 0),
      hits: field.reduce((n, u) => n + u.hits, 0),
      down: field.filter((u) => u.down && !u.human.surrendered).length,
      surrendered: field.filter((u) => u.human.surrendered).length,
      prisoners: field.filter((u) => captured(b, u)).length,
    }
  })
  const moments = [...b.war.moments]
  for (const u of b.units) {
    // A blast that kills outright leaves the time of the fall at zero.
    const at = u.fell || u.deathAt
    if (u.down && !u.human.surrendered && at)
      moments.push({
        time: at,
        subject: u.s.id,
        tone: 'neutral',
        text: b.name(u) + (u.dead && at === u.deathAt ? ' killed' : ' down'),
      })
    if (u.evacuatedAt != null)
      moments.push({
        time: u.evacuatedAt,
        subject: u.evacuatedBy,
        tone: 'neutral',
        text: b.name(u) + ' evacuated',
      })
  }
  for (const h of b.handovers) {
    const next = b.units.find((u) => u.s.id === h.next)!
    moments.push({ time: h.at, subject: h.next, tone: 'neutral', text: b.name(next) + ' takes command' })
  }
  moments.sort((a, c) => a.time - c.time)
  return { forces, phases: b.plan.elimination ? [] : b.war.phases, moments, retreat: b.war.retreat }
}
