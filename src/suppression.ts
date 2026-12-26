import { leaving } from './withdrawal'
import { hearSupport } from './crossing'
import { lifelike, weaponFamily } from './model'
import { altitude, distance, sight, type Point } from './arena'
import { knownDown } from './cooperation'
import { launchPoint } from './posture'
import { blockedPoint, currentContact } from './perception'
import type { Battle, Unit } from './sim'
import type { Shot } from './ballistics'

const supportWindow = (u: Unit) => (u.trait === 'Methodical' ? 1.55 : 1.85)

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
    leaving(b, u) ||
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
  const coveringMove =
    b.revision >= 52 &&
    call.task === 'Move' &&
    (call.recipients[0].replyAt != null || call.recipients[0].readyAt != null)
  return b.time - u.lastShot >= (coveringMove && weaponFamily(u.s.gun) !== 2 ? pause * 0.76 : pause)
}

// The first shot itself can open the call. Split the remaining rounds
// across the crossing instead of spending the whole budget on the offer.
export function spaceBurst(b: Battle, u: Unit) {
  const id = u.mind.team.covering
  if (id == null || !u.burst) return
  const call = b.signals[id],
    fire = call.fire
  if (!fire || call.task !== 'Move' || fire.last !== b.time) return
  const length =
    weaponFamily(u.s.gun) === 3 ? 4 : u.trait === 'Methodical' || u.trait === 'Cautious' ? 2 : 3
  if ((fire.inBurst ?? 0) >= length || fire.rounds >= fire.budget || u.mag <= 2 || u.heat > 0.87)
    u.burst = 0
}

export function recordFire(b: Battle, u: Unit, shot: Shot, area: boolean) {
  const id = u.mind.team.covering
  if (id == null) return
  const call = b.signals[id]
  const fire = call.fire
  if (
    !fire ||
    (b.revision >= 52 && fire.rounds >= fire.budget) ||
    // Agreed fire down an empty lane counts, whoever he has in mind.
    (fire.focus !== u.mind.primary && !(lifelike(b) && u.suppression?.agreed)) ||
    b.time >= call.until ||
    distance(shot.aim, call.point) > 6.5
  )
    return
  if (b.revision >= 52) fire.inBurst = b.time - fire.last <= 0.2 ? (fire.inBurst ?? 0) + 1 : 1
  fire.rounds++
  if (area) fire.area++
  else if (b.revision >= 52 && call.task === 'Move') u.mind.team.bracedUntil = b.time + supportWindow(u)
  fire.last = b.time
  fire.lastTrack = fire.focus
  shot.coverCall = call.id
  if (b.revision >= 54 && call.task === 'Move') hearSupport(b, u, call)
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
  if (!call || call.task !== 'Move') return
  // A mover can explicitly ask for another burst while still sheltered.
  // Wait for the message to reach the guard before acting on it.
  const r = call.recipients[0]
  const confirmed = r.replyAt != null ? (r.result === 'Moving' ? r.replyAt : undefined) : r.readyAt
  if (confirmed == null) return
  const fire = call.fire!
  const c = currentContact(u)!
  // A reply can take longer than the first burst. For the first half-second
  // after hearing it, finish a pair on the lip where the shooter ducked.
  // Nothing refreshes the sighting, even if the mover sends another report.
  const responding = b.revision >= 52 && b.time - confirmed < 0.5
  const age = responding ? supportWindow(u) : 1.05
  // Space the pair so the waiting soldier can react to the first round
  // before the second. Never extend the lifetime of the sighting.
  const interval = fire.area ? (r.readyAt != null ? 0.38 : 0.2) : 0.48
  if (
    fire.lastTrack !== c.number ||
    fire.area >= 2 ||
    c.visible ||
    c.source !== 'Sight' ||
    c.lastLost == null ||
    c.lastLost < call.sent ||
    b.time - c.lastLost > age ||
    b.time - c.at > (responding ? age : 1.2) ||
    b.time - fire.last < interval ||
    b.time - fire.last > (responding ? age : 1.5) ||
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
