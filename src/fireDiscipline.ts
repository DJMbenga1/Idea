import { distance } from './arena'
import { weaponFamily } from './model'
import { currentContact, experience } from './perception'
import { aggression } from './readiness'
import type { Battle, Unit } from './sim'

// This is a decision to pass up an otherwise valid shot. It never grants
// permission to fire or changes the route to the soldier's next position.
export type FirePause = {
  focus: number
  since: number
  lastStride: number
  reason: string
}

export function waitForFooting(b: Battle, u: Unit, v: Unit) {
  const m = u.mind
  const c = currentContact(u)
  const range = distance(u, v)
  const bold = u.trait === 'Assertive'
  const deliberate = u.trait === 'Methodical' || u.trait === 'Cautious'
  const family = weaponFamily(u.s.gun)
  const heavy = family === 2 || family === 3
  const close = (bold ? 18 : deliberate ? 11 : 14) - (heavy ? 2 : 0)
  // Only react to this observer's own confirmed sighting or a received task.
  // A guard should not leave a teammate uncovered waiting for a perfect shot.
  if (
    !c?.visible ||
    c.id !== v.s.id ||
    range <= close ||
    u.burst ||
    aggression(b, u) ||
    m.team.covering != null ||
    c.allyAtRisk ||
    b.time - u.lastThreat < 0.7 ||
    (c.cue === 'Firing this way' && range < 24 && m.team.support == null)
  ) {
    m.firePause = undefined
    return false
  }
  const speed = Math.hypot(u.velocity.x, u.velocity.y)
  if (!m.firePause || m.firePause.focus !== c.number) {
    if (!u.moving || speed < 1.15) return false
    const destination =
      m.team.support != null
        ? 'Keep moving under covering fire.'
        : u.cover && m.shelter
          ? 'Reach cover before firing.'
          : m.coverKind === 'clear lane'
            ? 'Finish the sidestep.'
            : 'Keep moving and track the contact.'
    m.firePause = {
      focus: c.number,
      since: b.time,
      lastStride: b.time,
      reason: destination + ' At ' + Math.round(range) + ' m a running shot is likely to miss.',
    }
  }
  const pause = m.firePause
  if (u.moving && speed > 0.35) pause.lastStride = b.time
  const steady = (deliberate ? 0.24 : bold ? 0.12 : 0.18) + (heavy ? 0.08 : 0) - experience(u) * 0.05
  // On a long, unsupported crossing allow a short burst after a bounded
  // delay. Near shelter, or with a partner covering, finish the move first.
  const protectedMove = m.team.support != null || (u.cover && distance(u, u.cover) <= 3.5)
  const patience = (bold ? 0.55 : deliberate ? 1.35 : 0.95) + (heavy ? 0.35 : 0)
  if (b.time - pause.lastStride >= steady || b.time - pause.since >= (protectedMove ? 2.6 : patience)) {
    m.firePause = undefined
    return false
  }
  u.state = speed > 0.35 ? 'Tracking on the move' : 'Steadying weapon'
  return true
}
