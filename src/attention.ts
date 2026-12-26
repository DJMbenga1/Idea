import { leaving } from './withdrawal'
import { distance, type Point } from './arena'
import { gaze } from './body'
import { bearing, reaction } from './perception'
import type { Battle, Unit } from './sim'

// A glance is a snapshot of the listener's estimate. It cannot track an
// unseen person, even if they move while the soldier is still turning.
export type FlankCheck = Point & {
  until: number
  reason: string
}

// Follow the next waypoint rather than twitching with every avoidance step.
export function travelDirection(u: Unit) {
  const point = u.path[0]
  return u.mind.headTurn != null && point && distance(u, point) > 0.25
    ? Math.atan2(point.y - u.y, point.x - u.x)
    : u.heading
}

function available(b: Battle, u: Unit) {
  const m = u.mind
  return !(
    u.down ||
    u.reserve ||
    u.pinned ||
    u.panickedUntil > b.time ||
    u.stunnedUntil > b.time ||
    u.duckUntil > b.time ||
    u.breach ||
    u.stair ||
    u.drag ||
    u.aid ||
    u.human.rally ||
    u.human.response?.kind === 'Frozen' ||
    u.reload ||
    u.jam ||
    m.refuge ||
    m.firingPeek ||
    u.suppression ||
    u.burst ||
    m.team.covering != null ||
    m.team.duty != null ||
    leaving(b, u)
  )
}

export function checkingFlank(b: Battle, u: Unit) {
  const check = u.mind.flankCheck
  if (check && check.until > b.time && available(b, u)) return check
}

// A bump from behind gives a direction, not a sighting. Either person
// can turn to check it, even when the other was standing still.
export function checkBump(b: Battle, u: Unit, point: Point) {
  if (
    !available(b, u) ||
    checkingFlank(b, u) ||
    (u.target && distance(u, u.target) < 9) ||
    Math.cos(Math.atan2(point.y - u.y, point.x - u.x) - gaze(u)) >= 0.4
  )
    return
  u.mind.flankCheck = {
    x: point.x,
    y: point.y,
    until: b.time + (u.stance === 'Prone' ? 1.95 : 1.3),
    reason: 'Felt someone brush past. Turn and identify them before firing.',
  }
  u.aimed = u.mind.carryAim = 0
  u.mind.firePause = undefined
}

export function considerFlank(b: Battle, u: Unit) {
  const m = u.mind
  const target = u.target
  // A confirmed immediate threat wins over investigating a noise.
  if (
    !available(b, u) ||
    (target &&
      (distance(u, target) < 9 || (b.time - target.lastShot < 0.65 && b.time - u.lastThreat < 0.65)))
  ) {
    m.flankCheck = undefined
    return
  }
  const check = checkingFlank(b, u)
  if (check) {
    if (m.contacts.some((c) => c.visible && distance(c, check) < 5)) m.flankCheck = undefined
    return
  }
  m.flankCheck = undefined
  // With no visual fix the normal contact search already turns to sound.
  if (!target || b.time < m.nextFlankCheck || b.time - u.lastShot < 0.25) return
  const watchful = u.trait === 'Watchful'
  const protective = u.trait === 'Protective'
  let best
  let high = u.trait === 'Assertive' ? 9 : u.trait === 'Methodical' ? 7 : 5
  for (const c of m.contacts) {
    const age = b.time - c.at
    if (c.source !== 'Sound' || c.visible || age < reaction(u) * 0.55 || age > 1.15) continue
    const d = distance(u, c)
    const angle = Math.atan2(c.y - u.y, c.x - u.x)
    if (Math.cos(angle - gaze(u)) > 0.12) continue
    const incoming = c.cue === 'Incoming fire'
    const score =
      (incoming ? 13 : c.cue === 'Gunfire' ? 14 - d * 0.55 : 10 - d) +
      (watchful ? 3 : u.trait === 'Cautious' ? 1 : 0) +
      (protective && m.allies.some((a) => a.busy && distance(a, c) < 6) ? 3 : 0) -
      u.stress * 0.04
    if (score > high) {
      best = c
      high = score
    }
  }
  if (!best) return
  const until = b.time + (u.stance === 'Prone' ? 1.95 : 1.3)
  m.flankCheck = {
    x: best.x,
    y: best.y,
    until,
    reason:
      best.cue + ' to the ' + bearing(u, best) + '. Break aim briefly to check the sound before firing.',
  }
  m.nextFlankCheck = until + (watchful ? 1.8 : 3)
  u.aimed = m.carryAim = 0
}
