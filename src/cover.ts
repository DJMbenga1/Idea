import type { Contact } from './perception'
import { leaving } from './withdrawal'
import {
  alreadyWeighed,
  beenThere,
  desperation,
  pauseBeforeLeg,
  rememberStop,
  stepsBack,
  waitsForPartner,
} from './habits'
import { lifelike, seasoned } from './model'
import { underFire, type FirePressure } from './firePressure'
import { stuckBarrel } from './posture'
import { breachAvailable } from './demolition'
import { crossingPace, observationTime } from './temperament'
import { integrityAt } from './destruction'
import { clear, distance, radius, sight, inside, type Box, type Point } from './arena'
import { certainty, currentContact, experience } from './perception'
import { projected, relevance } from './memory'
import { hazards, smokeBetween } from './ordnance'
import type { Battle, Unit } from './sim'

export const coverNames = {
  house: 'building',
  masonry: 'brick wall',
  wood: 'crate',
  stone: 'stone wall',
  tree: 'tree',
}
export type RouteOption = {
  point: Point
  via?: Point
  length: number
  kind: string
  cost: number
  factors: Record<string, number>
  exposure: number
  protectedFrom: number
  threats: number
  changing: boolean
  weak: boolean
}
export type CoverReview = { origin: Point; at: number; choices: RouteOption[]; accepted: boolean }
export type Shelter = RouteOption & { box: Box }
function route(b: Battle, u: Unit, p: Point, reach: number) {
  if (clear(b.boxes, u, p, 0, 0.39)) return { length: distance(u, p) }
  // Short moves may round a corner, but should never turn into a long detour.
  let via: Point | undefined
  let length = reach + 0.001
  for (const corner of b.paths.nodes) {
    const d = distance(u, corner) + distance(corner, p)
    if (d >= length || !b.bounds.contains(corner)) continue
    if (!clear(b.boxes, u, corner, 0, 0.39) || !clear(b.boxes, corner, p, 0, 0.39)) continue
    length = d
    via = corner
  }
  if (via) return { length, via }
}
function along(a: Point, b: Point, t: number) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, lift: a.lift }
}
export function stops(u: Unit, box: Box, primary: Point, reach: number): Point[] {
  const mid = box.x + box.w * 0.5,
    cy = box.y + box.d * 0.5
  if (distance(u, { x: mid, y: cy }) > reach + Math.max(box.w, box.d)) return []
  const x = primary.x > mid ? box.x - 0.82 : box.x + box.w + 0.82
  const y = primary.y > cy ? box.y - 0.82 : box.y + box.d + 0.82
  return [
    { x, y: box.y + 0.18 },
    { x, y: box.y + box.d - 0.18 },
    { x, y: cy },
    { x: box.x + 0.18, y },
    { x: box.x + box.w - 0.18, y },
    { x: mid, y },
  ]
}

// Nobody takes shelter beside a blaze.
const burning = (b: Battle, p: Point) =>
  lifelike(b) && hazards(b).some((f) => distance(f, p) < f.radius + 1.2)

// Before contact, bound toward the assigned lane. A line from the far side
// of the objective is a terrain test only. It never enters sensory memory.
function approachCover(b: Battle, u: Unit, lane: Point, known?: Point) {
  const axis = known ?? { x: b.center.x + (u.side ? -18 : 18), y: b.center.y }
  const pace = b.revision >= 35 ? crossingPace(u, b.revision) : 0
  const reach = (b.mode(u) === 'Advance' ? 14 : 11) + Math.max(0, pace) * 2
  const remaining = distance(u, u.goal)
  const mates = b.units.filter((v) => v !== u && v.side === u.side && !v.down && !v.reserve && !v.lift)
  const options: Shelter[] = []
  for (const box of b.boxes) {
    if (box.upper || box.part === 'deck' || box.part === 'lintel' || box.part === 'door') continue
    for (const p of stops(u, box, axis, reach)) {
      const length = distance(u, p)
      const progress = remaining - distance(p, u.goal)
      if (
        length > reach ||
        burning(b, p) ||
        progress < 2 ||
        length - progress > 2.8 ||
        !b.bounds.contains(p) ||
        !protects(b, box, p, axis) ||
        !clear(b.boxes, u, p, 0, 0.4)
      )
        continue
      const detour = length + distance(p, lane) - distance(u, lane)
      if (
        detour > 4.5 ||
        mates.some((v) => distance(v, p) < 1.65 || (v.cover && distance(v.cover, p) < 2))
      )
        continue
      // Rounding a wall can increase straight-line distance to the checkpoint.
      // Don't scout the same stop again on the way out of that dead end.
      if (
        (b.plan.operation?.revision || lifelike(b)) &&
        u.mind.coverGoal === u.goal &&
        u.mind.lastStop &&
        distance(p, u.mind.lastStop) < 2.5
      )
        continue
      if (beenThere(b, u, p)) continue
      const weak = box.kind === 'wood' || box.kind === 'tree' || (integrityAt(box, p) ?? Infinity) < 1
      const view = sight(b.boxes, b.terrain, p, axis, 1.64, 1.3)
      const factors = {
        ...(b.revision >= 35
          ? {
              'Preferred crossing length': -pace * length * 0.85,
              'Sturdy shelter': weak && u.trait === 'Cautious' ? 2.5 : 0,
              'Clear lane ahead': view && u.trait === 'Methodical' ? -2 : 0,
              'Stay near the team':
                u.trait === 'Protective' &&
                u.mind.allies.length &&
                !u.mind.allies.some((a) => distance(a, p) < 9)
                  ? 3
                  : 0,
            }
          : {}),
        'Lane detour': detour * 1.6,
        'Fragile cover': weak ? 1.5 : 0,
        'Limited view': view ? 0 : 1.8,
        'Forward progress': -progress * 0.45,
      }
      const cost = Object.values(factors).reduce((n, v) => n + v, 0)
      options.push({
        box,
        point: p,
        length,
        kind: coverNames[box.kind],
        cost,
        factors,
        exposure: 0,
        protectedFrom: 0,
        threats: 0,
        changing: false,
        weak,
      })
    }
  }
  // A stop must not lead him into a yard he has to walk back out of.
  if (options.length && seasoned(b)) {
    const from = walk(b, u, u.goal)
    const near = options.sort((a, c) => a.cost - c.cost).slice(0, 8)
    options.length = 0
    for (const o of near)
      if (options.length < 3 && o.length + walk(b, o.point, u.goal) <= from + 3.5) options.push(o)
  }
  if (options.length) return review(b, u, options)
}

// How sure he still is, from 0 to 1, that a man he lost sight of is where he
// went. It fades over twenty seconds unless somebody goes and looks.
export function believed(b: Battle, c: Contact) {
  if (!seasoned(b) || c.visible || c.lastLost == null || !c.lostAt || c.cue === 'Fallen') return 0
  const age = b.time - c.lastLost
  return age > 20 ? 0 : Math.max(0, Math.min(1, 0.95 - age * 0.035))
}

function walk(b: Battle, from: Point, to: Point) {
  const path = b.paths.find(from, to)
  if (!path.length) return Infinity
  return path.reduce((n, p, i) => n + distance(i ? path[i - 1] : from, p), 0)
}
// Compare the next few metres of the ordinary route with a diversion to
// shelter. Only this soldier's recent estimates can make a crossing risky.
function exposedAdvance(b: Battle, u: Unit, destination: Point) {
  const next =
    u.path.at(-1) === destination
      ? u.path[0]
      : clear(b.boxes, u, destination, 0, 0.38)
        ? destination
        : b.paths.find(u, destination)[0]
  if (!next) return 0
  const end = Math.min(1, 5 / Math.max(0.1, distance(u, next)))
  let exposure = 0
  for (const c of u.mind.contacts) {
    const kept = believed(b, c)
    if (!c.visible && b.time - c.at > 2.5 && !kept) continue
    const weight = Math.max(certainty(c, b.time), kept)
    const from = kept ? c.lostAt! : c
    for (const t of [0.25, 0.6, 1]) {
      const p = along(u, next, end * t)
      if (sight(b.boxes, b.terrain, p, from, 1.35, 1.45))
        exposure += (weight / 3) * (lifelike(b) ? smokeBetween(b, p, c) : 1)
    }
    if (exposure >= 1.5) return 1.5
  }
  if (!lifelike(b)) return exposure
  // He was shot at along this line a moment ago. Nobody has to be in sight
  // for it to matter.
  const memory = b.mode(u) === 'Advance' ? 5 : 10
  let warned = 0
  for (const lane of u.mind.lanes) {
    const fade = 1 - (b.time - lane.at) / memory
    if (fade <= 0) continue
    const seen = [0.25, 0.6, 1].filter((t) =>
      sight(b.boxes, b.terrain, along(u, next, end * t), lane, 1.35, 1.45),
    ).length
    warned = Math.max(warned, (fade * seen) / 3)
  }
  return Math.min(1.5, Math.max(exposure, warned))
}

type Approach = { fresh: boolean; danger: boolean; urgent: boolean; lane: Point }

// The direction worth sheltering from can differ from the visible target.
// A near miss gives a bearing, never an identity or permission to fire.
function coverThreat(b: Battle, u: Unit) {
  const focus = currentContact(u)
  if (b.revision < 34 || !focus || b.time - u.lastThreat >= 2.3) return focus
  let threat = focus
  for (const c of u.mind.contacts) {
    if (c.cue !== 'Incoming fire' || b.time - c.at >= 2.3) continue
    if (threat.cue !== 'Incoming fire' || c.at > threat.at) threat = c
  }
  return threat
}

// A soldier can already be behind a wall without a cover waypoint, e.g.
// while engaging, passing a corner, or after an injury cleared the route.
export function coverAt(b: Battle, u: Point, from: Point) {
  return b.boxes.find(
    (box) =>
      !!u.lift === !!box.upper &&
      box.part !== 'deck' &&
      box.part !== 'door' &&
      box.part !== 'lintel' &&
      Math.hypot(
        Math.max(box.x - u.x, 0, u.x - box.x - box.w),
        Math.max(box.y - u.y, 0, u.y - box.y - box.d),
      ) <= 1.25 &&
      protects(b, box, u, from),
  )
}

export function planCover(b: Battle, u: Unit, { fresh, danger, urgent, lane }: Approach) {
  const m = u.mind,
    t = m.team,
    now = b.time
  const threat = coverThreat(b, u)
  const fire = underFire(b, u)
  // Where the enemy was when the leader sent him here.
  const sent = seasoned(b) && m.play?.state === 'Arrived' && now < m.play.until ? m.play.at : undefined
  const axis = fire?.bearing ?? threat ?? sent
  const tactical = b.revision >= 34
  const mode = b.mode(u)
  const retiring = leaving(b, u)
  if (tactical) {
    if (mode === 'Hold') m.holdPoint ??= { x: u.x, y: u.y }
    else m.holdPoint = undefined
    if (threat && m.primary !== m.lastFocus) u.nextCover = now
    if (u.cover && m.shelter && distance(u, u.cover) < 0.2) {
      m.lastStop = { ...u.cover, at: now }
      rememberStop(b, u)
    }
  }
  if (fire) {
    const safe = coverAt(b, u, fire.bearing)
    if (safe) {
      if (!u.cover || m.shelter !== safe || distance(u, u.cover) >= 0.2) {
        u.cover = { x: u.x, y: u.y, lift: u.lift }
        m.shelter = safe
        m.coverKind = coverNames[safe.kind]
        m.settledAt = now
        u.path = []
      }
      u.leaveAt = Math.max(u.leaveAt, fire.until)
      m.coverGoal = u.goal
      return { point: u.cover, candidate: undefined, exposed: 0, scout: false, threat }
    }
  }
  // He knows about somebody but has not seen him lately. He goes on from stop
  // to stop, not straight across the ground that man was watching.
  const stale =
    seasoned(b) &&
    !!threat &&
    !threat.visible &&
    !fresh &&
    !danger &&
    !m.lingering &&
    threat.cue !== 'Fallen'
  const scout =
    tactical &&
    !fire &&
    (!threat || stale) &&
    !sent &&
    mode !== 'Hold' &&
    !retiring &&
    !urgent &&
    !u.lift &&
    !u.stair &&
    !u.aid &&
    !u.drag &&
    u.mag + u.ammo > 0 &&
    !u.post &&
    t.support == null &&
    t.covering == null &&
    !t.requests.length &&
    !b.plan.triageDrill &&
    !b.plan.mission.rescue &&
    !(m.alone && !m.pressOn) &&
    !breachAvailable(b, u)
  let kept: { point: Point; box: Box; kind: string } | undefined
  if (u.cover) {
    const normal = (mode === 'Advance' ? 0.55 : 1.15) + (u.slot % 3) * 0.18
    const pause = b.revision >= 35 ? observationTime(u, normal, b.revision) : normal
    const busy = b.revision >= 35 && (u.reload > 0 || (m.watch?.ally != null && m.watch.until > now))
    const looked = lifelike(b) && scout ? pauseBeforeLeg(b, u, pause, urgent) : pause
    const waiting = lifelike(b) && scout && waitsForPartner(b, u, urgent)
    const checked = !busy && !waiting && m.settledAt >= 0 && now - m.settledAt >= looked
    const changed = tactical && (retiring || (m.coverGoal && m.coverGoal !== u.goal))
    const invalid =
      m.shelter &&
      (!b.boxes.includes(m.shelter) ||
        (axis &&
          (tactical ? !protects(b, m.shelter, u.cover, axis) : clear([m.shelter], u.cover, axis, 0.59))))
    if (
      (fire &&
        (!m.shelter ||
          (u.pinned && distance(u, u.cover) > (lifelike(b) ? 8 : 2.5)) ||
          (distance(u, u.cover) > fire.exposedLimit && fire.at >= m.evaluatedAt))) ||
      ((!axis || (stale && scout)) && (!scout || !m.shelter || checked)) ||
      changed ||
      invalid ||
      (now >= u.leaveAt && !m.lingering && !sent) ||
      !clear(b.boxes, u.cover, u.cover, 0, 0.38)
    ) {
      if (
        seasoned(b) &&
        axis &&
        m.shelter &&
        !invalid &&
        !changed &&
        !fire &&
        distance(u, u.cover) < 0.2
      )
        kept = { point: u.cover, box: m.shelter, kind: m.coverKind }
      u.cover = undefined
      m.shelter = undefined
      m.coverKind = ''
      u.path = []
      u.nextCover = tactical ? (axis ? now : now + 0.45) : now + (danger ? 0.25 : 1.9)
    }
  }
  let candidate: Shelter | undefined
  const committed =
    b.revision >= 36 &&
    !danger &&
    ((t.covering != null && b.signals[t.covering].fire) ||
      (t.support != null && b.signals[t.support].fire))
  if (!committed && !u.aid && (!u.pinned || fire) && !u.cover && now >= u.nextCover) {
    if (fire) {
      u.nextCover = now + 0.45
      const low = desperation(b, u)
      if (low) fire.exposedLimit = Math.max(fire.exposedLimit, Math.min(12, 5 + low))
      const reach = u.pinned ? Math.min(8, 2.5 + low) : Math.min(14, 9 + low)
      candidate = shelter(b, u, true, threat, false, reach, fire)
    } else if (threat && !(seasoned(b) && scout) && !danger && alreadyWeighed(b, u, threat)) {
      u.nextCover = now + 0.5
    } else if (threat && (!tactical || (!retiring && (threat.visible || fresh || danger)))) {
      u.nextCover = now + (danger ? 0.52 : 1.05)
      candidate = shelter(b, u, danger, threat)
      if (candidate && stepsBack(b, u, threat, candidate.point)) candidate = undefined
      // No better place than this one. He stays and looks again shortly.
      if (kept && candidate && distance(candidate.point, u.goal) > distance(u, u.goal) - 3) {
        candidate = undefined
        if (mode === 'Hold' || now - m.settledAt < 20) {
          u.cover = kept.point
          m.shelter = kept.box
          m.coverKind = kept.kind
          u.leaveAt = now + 2
        }
      }
    } else if (
      scout &&
      // Far out and nothing heard yet: walk on in file.
      !(lifelike(b) && m.threatSince < 0 && distance(u, b.center) > 45) &&
      (distance(u, b.center) > radius || b.plan.elimination) &&
      distance(u, u.goal) > 4
    ) {
      u.nextCover = now + 0.65
      candidate = approachCover(b, u, lane, stale ? threat : undefined)
    }
  }
  // A wall can still stop rounds after it has become a dead end for observation.
  // A visible contact can also be impossible to shoot at full height.
  const obstructed = threat?.visible && stuckBarrel(b, u)
  if (
    b.revision >= 35 &&
    u.cover &&
    m.shelter &&
    m.settledAt >= 0 &&
    now >= u.nextCover &&
    !danger &&
    !urgent &&
    !retiring &&
    !u.aid &&
    !u.drag &&
    !u.pinned &&
    !u.jam &&
    !u.post &&
    !t.requests.length &&
    t.support == null &&
    t.covering == null &&
    t.duty == null &&
    mode !== 'Hold' &&
    u.trait !== 'Cautious' &&
    threat?.source === 'Sight' &&
    distance(u, threat) > 10 &&
    (obstructed ||
      (!threat.visible &&
        threat.lastLost != null &&
        now - threat.lastLost < 3.2 &&
        now - m.settledAt >= (u.trait === 'Assertive' ? 0.35 : 0.8) &&
        !sight(b.boxes, b.terrain, u, threat, 1.66, 1.4)))
  ) {
    u.nextCover = now + 1.2
    candidate = shelter(b, u, false, threat, true)
  }
  const exposed =
    tactical &&
    mode !== 'Hold' &&
    ((threat && (threat.visible || fresh || now - u.lastThreat < 2.3)) ||
      (!urgent &&
        lifelike(b) &&
        (m.lanes.some((l) => now - l.at < 10) || m.contacts.some((c) => believed(b, c) > 0))))
      ? exposedAdvance(b, u, t.leg?.point ?? lane)
      : 0
  return { point: candidate?.point ?? u.cover, candidate, exposed, scout, threat }
}

// Require the selected obstacle itself to obstruct the low sight line.
// Earlier recordings tested the whole scene, including unrelated obstacles.
export function protects(b: Battle, box: Box, p: Point, from: Point) {
  return (
    !clear([box], p, { x: from.x, y: from.y, lift: p.lift }, 0.59) &&
    !sight(b.revision >= 34 ? [box] : b.boxes, b.terrain, p, from, 0.73, 1.45)
  )
}

export function shelter(
  b: Battle,
  u: Unit,
  hurt: boolean,
  primary = currentContact(u),
  changeAngle = false,
  maxRoute = Infinity,
  fire?: FirePressure,
) {
  const axis = fire?.bearing ?? primary
  if (!axis || u.stair) return
  const room = u.lift ? b.paths.stairs.find((s) => inside(s.home, u))?.home : undefined
  if (u.lift && !room) return
  const field = u.s.stats.Fieldcraft,
    mode = b.mode(u),
    cautious = u.trait === 'Cautious'
  const tactical = b.revision >= 34
  const here = distance(u, b.center)
  const reach = changeAngle
    ? u.trait === 'Assertive'
      ? 7
      : 5
    : mode === 'Hold'
      ? 5
      : Math.min(16, 6 + field * 0.48 + experience(u) * 2)
  const mates = b.units.filter((v) => v !== u && v.side === u.side && !v.down && !v.reserve)
  const contacts = [
    ...(primary ? [primary] : []),
    ...u.mind.contacts
      .filter((c) => c !== primary && certainty(c, b.time) > 0.36)
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 3),
  ]
  const threats: { c: Point; weight: number; future?: Point }[] = contacts.map((c) => {
    const future = projected(c, 1.25, b)
    return {
      c,
      weight: certainty(c, b.time),
      future: distance(future, c) > 0.6 && clear(b.boxes, c, future, 1.8) ? future : undefined,
    }
  })
  // The same shot can already have a sound report or a visual contact.
  // Its bearing still constrains the route, but it isn't a second shooter.
  if (
    fire &&
    !contacts.some((c) => {
      const dx = c.x - u.x,
        dy = c.y - u.y
      return (
        (c.visible || c.cue === 'Incoming fire') &&
        dx * (fire.bearing.x - u.x) + dy * (fire.bearing.y - u.y) >
          0.92 * distance(u, c) * distance(u, fire.bearing)
      )
    })
  )
    threats.push({ c: fire.bearing, weight: 1 })
  const old = u.mind.sectors.filter((s) => !contacts.some((c) => distance(c, s) < 8))
  const options: Shelter[] = []
  for (const box of b.boxes) {
    if (!!box.upper !== !!u.lift || box.part === 'deck' || box.part === 'lintel' || box.part === 'door')
      continue
    const points = stops(u, box, axis, reach)
    for (const p of points) {
      if (room) {
        if (!inside(room, p, 0.8)) continue
        p.lift = u.lift
      }
      if (distance(u, p) > reach || !b.bounds.contains(p)) continue
      if (burning(b, p)) continue
      if (tactical) {
        const { holdPoint, lastStop } = u.mind
        if (holdPoint && distance(holdPoint, p) > 5) continue
        // A weak, repeated report must not pull a mover back to the same stop.
        if (
          !hurt &&
          !primary?.visible &&
          lastStop &&
          b.time - lastStop.at < 4 &&
          distance(lastStop, p) < 2.5
        )
          continue
      }
      const forward = distance(p, b.center) - here
      // An exposed advancing soldier can step sideways or back into safety.
      if (!hurt && mode === 'Advance' && forward > (tactical ? 3 : -0.6)) continue
      if (!hurt && !b.plan.elimination && here < radius && distance(p, b.center) > radius) continue
      if (!protects(b, box, p, axis) || !clear(b.boxes, p, p, 0, 0.39)) continue
      if (mates.some((m) => distance(m, p) < 1.45 || (m.cover && distance(m.cover, p) < 1.85))) continue
      const path = route(b, u, p, reach)
      if (!path) continue
      const { via, length } = path
      if (length > maxRoute) continue
      const hidden = !sight(b.boxes, b.terrain, p, axis, 1.66, 1.4)
      const firingPosition = tactical && !hidden && sight(b.boxes, b.terrain, p, axis, 1.43, 1.05)
      if (changeAngle && (!firingPosition || (primary?.visible && length < 0.8))) continue
      const weakness =
        (box.kind === 'wood' ? 1.4 : box.kind === 'tree' ? 1.1 : 0) +
        ((integrityAt(box, p) ?? Infinity) < 1 ? 2 : 0)
      let exposed = 0,
        protectedFrom = 0,
        changing = false
      for (const { c, weight, future } of threats) {
        if (sight(b.boxes, b.terrain, p, c, 0.73, 1.45)) exposed += weight
        else if (future && sight(b.boxes, b.terrain, p, future, 0.73, 1.45)) {
          exposed += weight * 0.65
          changing = true
        } else protectedFrom++
      }
      // Probe the actual path at equal distance intervals. Old, anonymous
      // warnings can discourage a crossing but never count as confirmed threats.
      let exposure = 0,
        warning = 0
      const first = via ? distance(u, via) : length
      const samples = length > 6 ? 5 : 3
      for (let i = 0; i < samples; i++) {
        const d = (length * (i + 0.5)) / samples
        const q =
          via && d > first
            ? along(via, p, (d - first) / (length - first))
            : along(u, via ?? p, d / Math.max(first, 0.001))
        let seen = fire && sight(b.boxes, b.terrain, q, fire.bearing, 1.35, 1.45) ? 1 : 0
        for (const t of threats) {
          if (t.weight <= seen) continue
          if (sight(b.boxes, b.terrain, q, t.c, 1.35, 1.45)) seen = t.weight
          else if (t.future && sight(b.boxes, b.terrain, q, t.future, 1.35, 1.45))
            seen = Math.max(seen, t.weight * 0.65)
        }
        exposure += seen / samples
        for (const s of old) if (distance(q, s) < 12) warning += relevance(s, b.time) / samples
      }
      // Count the open part of the actual path, including turns. A short
      // scramble is worth taking. A long dash across incoming fire isn't.
      if (fire && exposure * length > fire.exposedLimit) continue
      if (changeAngle && (protectedFrom < threats.length || exposure * length > 2.5)) continue
      const isolated =
        u.trait === 'Protective' &&
        mates.some((m) => distance(m, u) < 12) &&
        !mates.some((m) => distance(m, p) < 9)
      const factors = {
        ...(tactical
          ? {
              Crossfire: exposed * 4,
              'Protected firing position': !hurt && firingPosition ? -3 : 0,
              'Time in the open': exposure * length * (hurt ? 0.68 : 0.32),
              'Unstable protection': changing ? 2.5 : 0,
            }
          : {}),
        ...(b.revision >= 35 && !hurt
          ? {
              'Keep a clear shot': firingPosition && u.trait === 'Methodical' ? -3 : 0,
              'Avoid a long crossing': u.trait === 'Cautious' ? exposure * length * 0.6 : 0,
              'Close behind cover':
                u.trait === 'Assertive' && exposure < 0.4 ? Math.min(0, forward) * 0.55 : 0,
            }
          : {}),
        ...(b.environment ? { Vegetation: -b.environment.density(p) * 1.8 } : {}),
        ...(fire ? { 'Open ground under fire': exposure * length * (2.2 - experience(u)) } : {}),
        Distance: length * (hurt ? 0.86 : 0.46),
        'Fragile cover': weakness,
        'Earlier sightings': Math.min(2, warning) * 1.4,
        'Route exposure':
          exposure * length * (0.08 + field * 0.012 + (cautious ? 0.26 : 0) + u.fatigue * 0.0015),
        'Unblocked contacts': exposed * (1.5 + field * 0.12),
        'Distance from teammates': isolated ? 2 : 0,
        [hurt || cautious ? 'Concealment' : 'Limited view']: hidden ? (hurt || cautious ? -2.5 : 4) : 0,
        'Objective distance':
          forward * (hurt ? 0.03 : mode === 'Hold' ? 0.08 : u.trait === 'Assertive' ? 0.76 : 0.41),
      }
      const cost = Object.values(factors).reduce((n, v) => n + v, 0)
      options.push({
        box,
        point: p,
        via,
        length,
        kind: coverNames[box.kind],
        cost,
        factors,
        exposure,
        protectedFrom,
        threats: threats.length,
        changing,
        weak: weakness > 0,
      })
    }
  }
  if (!changeAngle || options.length) return review(b, u, options)
}

function review(b: Battle, u: Unit, options: Shelter[]) {
  options.sort((a, b) => a.cost - b.cost)
  // Keep distinct stops for comparison, without references to mutable terrain.
  const choices: RouteOption[] = []
  for (const { box, ...option } of options) {
    if (choices.every((o) => distance(o.point, option.point) > 1.25)) choices.push(option)
    if (choices.length >= 3) break
  }
  u.mind.coverReview = {
    origin: { x: u.x, y: u.y, ...(u.lift ? { lift: u.lift } : {}) },
    at: b.time,
    choices,
    accepted: false,
  }
  if (b.revision < 63 || options.length < 2) return options[0]
  const best = options[0]
  const green = experience(u) < 0.28
  const hurried = u.human.fear > 42 || u.stress > 48 || !!u.pinned || u.human.exhaustion > 55
  const threatened = hurried || !!currentContact(u) || !!underFire(b, u)
  if (!threatened) return best
  // Under pressure a soldier takes the first adequate hole. Temperament still
  // decides among calm choices: cautious men keep the cheaper stop, assertive
  // men accept a nearer one.
  if (hurried) {
    return options.slice().sort((a, c) => a.length - c.length || a.cost - c.cost)[0]
  }
  if (u.trait === 'Cautious' || u.trait === 'Methodical') return best
  const slack =
    Math.max(1.2, Math.abs(best.cost) * (u.trait === 'Assertive' ? 0.28 : 0.18)) + (green ? 1.4 : 0)
  const good = options.filter((o) => o.cost <= best.cost + slack)
  good.sort((a, c) => a.length - c.length || a.cost - c.cost)
  return good[0]
}
