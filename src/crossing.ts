import { leaving } from './withdrawal'
import { soundPath } from './acoustics'
import { clear, distance, sight, type Box, type Point } from './arena'
import { coverAt, coverNames, protects, stops } from './cover'
import { knownDown, xy } from './cooperation'
import { masking } from './evidence'
import { underFire } from './firePressure'
import { cancelPeek } from './firingPeek'
import { last, lifelike } from './model'
import { lane } from './maneuver'
import { experience, note } from './psychology'
import type { Battle, Unit } from './sim'
import type { TeamCall } from './team'

export type Crossing = {
  kind: 'Wait for fire' | 'Cover lost'
  call: number
  at: number
  until: number
  point: Point
  box?: Box
  reason: string
}

// Only an actual round on this assignment can be a cue. Retain sound timing
// for the intended listener, never the guard's target or private readiness.
export function hearSupport(b: Battle, guard: Unit, call: TeamCall) {
  const r = call.recipients[0]
  const u = b.units.find((v) => v.side === guard.side && v.s.id === r.to)
  if (!u || u.reserve || u.down || u.stunnedUntil > b.time || r.stopped != null || r.decided != null)
    return
  const reach = 42 + u.s.stats.Awareness - u.stress * 0.1 - masking(u, b.time) * 13
  if (soundPath(b.environment!, u, guard).shotCost > reach) return
  if (r.heard == null || b.time - r.heard > 0.4) r.burstAt = b.time
  r.heard = b.time
  if (u.mind.team.crossing?.call === call.id) u.nextThink = Math.min(u.nextThink, b.time + 0.12)
}

function freshBurst(u: Unit, call: TeamCall, now: number) {
  const { heard, burstAt } = call.recipients[0]
  if (heard == null || burstAt == null) return false
  const green = 1 - experience(u)
  const delay = (u.trait === 'Assertive' ? 0.08 : u.trait === 'Methodical' ? 0.25 : 0.15) + green * 0.1
  const window = (u.trait === 'Cautious' ? 0.44 : u.trait === 'Assertive' ? 0.82 : 0.63) - green * 0.09
  return now - burstAt >= delay && now - heard <= window
}

// A pause between bursts is normal. A known casualty or an explicit radio
// recall takes priority over this estimate. Never look at the guard's state.
export function lostSupport(b: Battle, u: Unit, call: TeamCall) {
  if (knownDown(u, call.from)) return 'Covering teammate down'
  const r = call.recipients[0]
  const gap =
    (u.trait === 'Cautious'
      ? 1.22
      : u.trait === 'Watchful'
        ? 1.3
        : u.trait === 'Assertive'
          ? 1.85
          : 1.5) +
    experience(u) * 0.24 +
    (lifelike(b) ? 0.7 : 0)
  if (r.departed != null && b.time - (r.heard ?? r.departed) > gap) return 'Covering fire stopped'
}

function free(b: Battle, u: Unit) {
  return (
    !u.down &&
    !u.reserve &&
    !u.aid &&
    !u.drag &&
    !u.breach &&
    !u.stair &&
    !u.lift &&
    !u.post &&
    !u.human.rally &&
    !u.mind.refuge &&
    !u.pinned &&
    u.panickedUntil <= b.time &&
    !u.reload &&
    !u.jam &&
    !!u.mag &&
    u.stunnedUntil <= b.time &&
    u.convoyIndex == null &&
    b.mode(u) !== 'Withdraw' &&
    !leaving(b, u)
  )
}

function takePosition(b: Battle, u: Unit, action: Crossing) {
  const m = u.mind
  cancelPeek(u)
  m.team.crossing = action
  u.cover = action.box ? action.point : undefined
  m.coverGoal = u.goal
  m.shelter = action.box
  m.coverKind = action.box ? coverNames[action.box.kind] : ''
  m.settledAt = distance(u, action.point) < 0.2 ? b.time : -1
  u.leaveAt = action.until + 0.5
  u.advancing = false
  u.path = []
  note(b, u, 'Action', action.kind, action.reason)
  u.nextThink = b.time
}

// A waiting soldier keeps the shelter even if its normal observation stop
// would have expired. An offer can arrive after the first burst went quiet.
export function waitForFire(b: Battle, u: Unit, call: TeamCall) {
  if (
    call.task !== 'Move' ||
    !free(b, u) ||
    u.mind.team.covering != null ||
    b.mode(u) === 'Hold' ||
    underFire(b, u) ||
    b.time >= call.until
  )
    return false
  const t = u.mind.team,
    r = call.recipients[0]
  const offer = call.kind === 'Cover'
  if (offer && (r.result || !call.fire)) return false
  const box = coverAt(b, u, call.point)
  if (!box || (offer && freshBurst(u, call, b.time))) return false
  if (t.crossing?.call !== call.id) {
    const mate = b.units.find((v) => v.s.id === (offer ? call.from : r.to) && v.side === u.side)!
    const patience =
      (u.trait === 'Cautious' ? 2.1 : u.trait === 'Assertive' ? 1.3 : 1.75) + (1 - experience(u)) * 0.35
    r.waited = b.time
    takePosition(b, u, {
      kind: 'Wait for fire',
      at: b.time,
      call: call.id,
      point: xy(u),
      box,
      until: offer ? Math.min(b.time + patience, call.until - 0.5) : call.until,
      reason:
        'Stay behind the ' +
        coverNames[box.kind] +
        ' until ' +
        last(mate.s) +
        (offer ? ' fires down the agreed lane.' : ' answers and opens fire.'),
    })
  }
  return true
}

export function retainPosition(b: Battle, u: Unit) {
  const m = u.mind,
    t = m.team,
    action = t.crossing
  if (!action) return false
  const { box, point, until, reason } = action
  const fire = underFire(b, u)
  const waiting = action.kind === 'Wait for fire'
  if (
    !free(b, u) ||
    b.time >= until ||
    b.mode(u) === 'Hold' ||
    (waiting && (t.covering != null || (t.support !== action.call && t.requesting !== action.call))) ||
    (box && (!b.boxes.includes(box) || u.cover !== point || !clear(b.boxes, u, point, 0, 0.39))) ||
    (fire && (!box || !protects(b, box, point, fire.bearing) || distance(u, point) > fire.exposedLimit))
  ) {
    t.crossing = undefined
    return false
  }
  const title = !box ? 'Get low' : distance(u, point) < 0.2 ? 'Use cover' : 'Seek cover'
  m.options = [{ title, reason, score: 100, factors: { [action.kind]: 100 } }]
  m.evaluatedAt = b.time
  u.advancing = false
  u.nextThink = Math.min(u.nextThink, until)
  return true
}

export function breakCrossing(b: Battle, u: Unit, call: TeamCall, why: string) {
  const r = call.recipients[0]
  if (!r.departure || !free(b, u) || b.mode(u) === 'Hold') return
  const axis = underFire(b, u)?.bearing ?? call.point
  const here = coverAt(b, u, axis)
  let point = xy(u),
    box = here,
    choice = here ? 'Stay behind cover' : 'Get low in place'
  if (!here) {
    // Compare the actual route back and the remaining sprint. Search nearby
    // cover as well, since the original wall may have fallen or become occupied.
    const sector = lane(call.origin, call.point)
    // A distant obstacle can screen the soldier at ground level. Once out
    // of sight, prefer getting down to a long sprint back into view.
    const otherThreat = (p: Point) =>
      u.mind.contacts.some(
        (c) => c.visible && distance(c, axis) > 6.5 && sight(b.boxes, b.terrain, p, c, 0.73, 1.45),
      )
    const screened = !sight(b.boxes, b.terrain, u, axis, 0.73, 1.45) && !otherThreat(u)
    let best = screened ? 3 : Infinity
    const careful = u.trait === 'Cautious' || u.s.ops < 4
    const check = (p: Point, wall: Box | undefined, reason: string, bias: number) => {
      const d = distance(u, p)
      if (
        !wall ||
        d > 5 ||
        sector.crosses(u, p) ||
        !b.bounds.contains(p) ||
        !clear(b.boxes, u, p, 0, 0.4) ||
        !protects(b, wall, p, axis) ||
        b.units.some(
          (v) => v !== u && v.side === u.side && !v.down && !v.reserve && distance(v, p) < 1.1,
        )
      )
        return
      const cost = d + bias + (otherThreat(p) ? 3 : 0)
      if (cost >= best) return
      best = cost
      point = xy(p)
      box = wall
      choice = reason
    }
    check(
      r.departure,
      coverAt(b, r.departure, axis),
      'Fall back to the previous position',
      careful ? -1.15 : 0,
    )
    const end = r.destination?.point
    if (end) check(end, coverAt(b, end, axis), 'Finish the crossing', u.trait === 'Assertive' ? -1.1 : 0)
    for (const wall of b.boxes) {
      if (wall.upper || wall.part === 'deck' || wall.part === 'door' || wall.part === 'lintel') continue
      for (const p of stops(u, wall, axis, 3.5))
        if (distance(u, p) <= 3.5)
          check(p, wall, 'Divert to nearby cover', u.trait === 'Watchful' ? 0 : 0.5)
    }
  }
  const duration =
    distance(u, point) / 1.25 + (u.trait === 'Cautious' ? 1.85 : u.trait === 'Assertive' ? 0.9 : 1.35)
  takePosition(b, u, {
    kind: 'Cover lost',
    call: call.id,
    at: b.time,
    until: b.time + duration,
    point,
    box,
    reason: why + '. ' + choice + (box ? ' by the ' + coverNames[box.kind] : '') + '.',
  })
}
