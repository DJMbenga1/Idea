import { leaving } from './withdrawal'
import { weaponFamily, weaponRoles } from './model'
import { distance, sight, type Point } from './arena'
import { eyeHeight } from './body'
import type { Battle, Unit } from './sim'

// A weapon changes the soldier's preferences. Explicit orders, the individual
// mover/guard assignment and urgent tasks still take precedence.
export function combatRole(b: Battle, u: Unit) {
  if (b.roleRevision < 1 || u.convoyIndex != null) return
  if (b.roleRevision >= 2) {
    if (u.medic) return 'Medic'
    if (u.s.demolition) return 'Demolition'
  }
  return weaponRoles[weaponFamily(u.s.gun)]
}

export function roleSuffix(b: Battle, u: Unit) {
  const role = u.medic ? 'Medic' : (u.s.calling ?? combatRole(b, u))
  return role ? ' · ' + role : ''
}

export function fieldKit(b: Battle, u: Unit) {
  if (u.medic) return u.traumaBag ? 'Medic · Trauma bag' : 'Field medic'
  if (combatRole(b, u) === 'Demolition') return 'Demolition · Charges ' + u.charges
  return combatRole(b, u) ?? 'Field kit'
}

export function watchFromRear(b: Battle, u: Unit, mates: Unit[]) {
  if (
    b.mode(u) !== 'Balanced' ||
    u.s.role === 'Mover' ||
    (u.post && (u.lift || distance(u, u.post) < 5)) ||
    u.stair ||
    leaving(b, u) ||
    b.duration - b.time < 20 ||
    b.progress[1 - u.side] >= 2 ||
    b.plan.mission.rescue
  )
    return false

  // Let the front element open a gap. Never wait for another marksman to
  // move first. If the squad gets too far ahead, follow it to the next lane.
  const range = distance(u, b.center)
  if (range < 10) return false
  const front = mates.filter(
    (v) =>
      combatRole(b, v) !== 'Marksman' &&
      !v.aid &&
      !v.drag &&
      !v.pinned &&
      sight(b.boxes, b.terrain, u, v, eyeHeight(u, b.time), eyeHeight(v, b.time)),
  )
  if (!front.length) return false
  const lead = range - Math.min(...front.map((v) => distance(v, b.center)))
  if (lead >= 8) return false
  if (front.some((v) => v.moving && distance(u, v) < 12)) return true
  return (
    !u.post &&
    lead > 2 &&
    range < 28 &&
    !b.plan.elimination &&
    sight(b.boxes, b.terrain, u, b.center, eyeHeight(u, b.time), 1.2)
  )
}

// Only score enemies the observer has personally identified.
export function targetFactors(
  b: Battle,
  u: Unit,
  v: Unit,
  range: number,
  firing: boolean,
): Record<string, number> | undefined {
  const role = combatRole(b, u)
  if (role === 'Marksman' && range >= 12)
    return {
      'Marksman · support weapon': weaponFamily(v.s.gun) === 3 ? 18 : 0,
      'Marksman · active shooter': firing ? 10 : 0,
      'Marksman · steady target': !v.moving && v.stance !== 'Prone' ? 6 : 0,
    }
  if (
    b.roleRevision >= 3 &&
    role === 'Rifleman' &&
    Math.abs(v.y - u.y) > (v.x - u.x) * (u.side ? -1 : 1) * 0.8
  )
    return { 'Protect the flank': 14 }
  if (role === 'Gunner') return { 'Suppress active fire': firing ? 12 : 0 }
  if (role === 'Assault' && (b.revision < 37 || (b.mode(u) !== 'Hold' && u.s.role !== 'Guard')))
    return { 'Clear the approach': range < 14 ? 12 : 0 }
}

export function suppressing(b: Battle, u: Unit, v: Unit) {
  return (
    combatRole(b, u) === 'Gunner' &&
    !u.moving &&
    !u.advancing &&
    !leaving(b, u) &&
    distance(u, v) >= 10 &&
    (u.mind.team.covering != null || b.time - v.lastShot < 1.5 || v.moving)
  )
}

// A snapshot, never a reference to an unseen unit.
export type Suppression = Point & {
  height: number
  until: number
  remaining: number
  // Fired at a sound, or on a teammate's request.
  heard?: boolean
  agreed?: boolean
}
