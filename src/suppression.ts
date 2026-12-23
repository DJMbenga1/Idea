import { weaponFamily } from './model'
import { altitude, distance, sight, type Point } from './arena'
import { knownDown } from './cooperation'
import { launchPoint } from './posture'
import { blockedPoint, currentContact } from './perception'
import type { Battle, Unit } from './sim'
import type { Shot } from './ballistics'

// Only the guard's own observations and incoming messages can sustain fire.
// The mover, the radio and the spectator's shot report cannot supply an aim.
export function fireMission(b: Battle, u: Unit) {
  const id = u.mind.team.covering
  if (id == null) return
  const call = b.signals[id]
  if (
    !call.fire ||
    call.ended != null ||
    b.time >= call.until ||
    u.mind.primary !== call.fire.focus ||
    b.war?.retreat?.side === u.side ||
    (call.task === 'Move' && b.mode(u) === 'Hold') ||
    knownDown(u, call.recipients[0].to) ||
    u.down ||
    u.reserve ||
    u.stair ||
    u.moving ||
    u.pinned ||
    u.aid ||
    u.drag ||
    u.reload ||
    u.jam ||
    u.stunnedUntil > b.time ||
    u.duckUntil > b.time ||
    u.panickedUntil > b.time ||
    u.mag <= 2 ||
    u.heat > 0.87 ||
    call.fire.rounds >= call.fire.budget
  )
    return
  const c = currentContact(u)
  if (!c || distance(c, call.point) > 6.5 || distance(u, c) < 10) return
  return call
}

export function followUp(b: Battle, u: Unit) {
  if (u.burst || !u.target) return false
  const call = fireMission(b, u)
  if (!call || !currentContact(u)?.visible) return false
  // Space short bursts out over the crossing. The normal weapon cooldown
  // still applies outside the call, and each shot checks aim and safety.
  const pause =
    (weaponFamily(u.s.gun) === 2 ? 1.4 : weaponFamily(u.s.gun) === 3 ? 0.8 : 0.96) +
    (u.trait === 'Methodical' || u.trait === 'Cautious' ? 0.18 : 0) +
    u.heat * 0.26
  return b.time - u.lastShot >= pause
}

export function recordFire(b: Battle, u: Unit, shot: Shot, area: boolean) {
  const id = u.mind.team.covering
  if (id == null) return
  const call = b.signals[id]
  const fire = call.fire
  if (
    !fire ||
    fire.focus !== u.mind.primary ||
    b.time >= call.until ||
    distance(shot.aim, call.point) > 6.5
  )
    return
  fire.rounds++
  if (area) fire.area++
  fire.last = b.time
  fire.lastTrack = fire.focus
  shot.coverCall = call.id
}

// After a positive reply, a guard who has already fired at this contact
// may finish a short burst at the frozen sighting. No live victim is assigned.
export function lastSighting(b: Battle, u: Unit): Point | undefined {
  if (
    u.target ||
    u.trait === 'Cautious' ||
    weaponFamily(u.s.gun) === 2 ||
    b.time - u.lastThreat < 0.7 ||
    u.stress > 32
  )
    return
  const call = fireMission(b, u)
  if (
    !call ||
    call.task !== 'Move' ||
    call.recipients[0].replyAt == null ||
    call.recipients[0].result !== 'Moving'
  )
    return
  const fire = call.fire!
  const c = currentContact(u)!
  if (
    fire.lastTrack !== c.number ||
    fire.area >= 2 ||
    c.visible ||
    c.source !== 'Sight' ||
    c.lastLost == null ||
    c.lastLost < call.sent ||
    b.time - c.lastLost > 1.05 ||
    b.time - c.at > 1.2 ||
    b.time - fire.last < (fire.area ? 0.2 : 0.48) ||
    b.time - fire.last > 1.5 ||
    Math.cos(Math.atan2(c.y - u.y, c.x - u.x) - u.face) < 0.998
  )
    return
  const p = { x: c.x, y: c.y, lift: c.lift }
  if (blockedPoint(b, u, p, 1.2)) return
  const muzzle = launchPoint(b, u, p)
  // Allow the distant lip of cover to intercept a round, never a wall at
  // the guard's own position. The projectile solver handles the last stretch.
  const end = { x: u.x + (p.x - u.x) * 0.82, y: u.y + (p.y - u.y) * 0.82 }
  const h = muzzle.z - altitude(b.terrain, u) - 0.05
  if (
    !sight(
      b.boxes,
      b.terrain,
      u,
      end,
      h,
      muzzle.z * 0.18 + (altitude(b.terrain, p) + 1.2) * 0.82 - altitude(b.terrain, end),
    )
  )
    return
  return p
}
