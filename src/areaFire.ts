import { leaving } from './withdrawal'
import { altitude, distance, sight, type Point } from './arena'
import { roll } from './instinct'
import { weaponFamily } from './model'
import { blockedPoint, currentContact } from './perception'
import { launchPoint } from './posture'
import type { Battle, Unit } from './sim'

// Which sighting he is firing on, how many bursts he has given it and when
// the next may follow. Losing sight again starts a new count.
export type AreaPlan = { key: string; bursts: number; next: number; threat: number }

const shots = ['Incoming fire', 'Gunfire', 'Muffled shots']

// The last stretch may hit the lip a man ducked behind. Anything solid
// nearer than that, or a friend beside the line, stops the burst.
export function areaLane(b: Battle, u: Unit, p: Point & { height: number }) {
  if (blockedPoint(b, u, p, p.height)) return false
  // A guess is wider than an aimed shot. Leave friends more room.
  for (const v of b.units) {
    if (v === u || v.side !== u.side || v.down || v.reserve) continue
    const range = Math.max(0.1, distance(u, p))
    const along = ((v.x - u.x) * (p.x - u.x) + (v.y - u.y) * (p.y - u.y)) / range
    const off = Math.abs((v.x - u.x) * (p.y - u.y) - (v.y - u.y) * (p.x - u.x)) / range
    if (along > 0 && along < range + 6 && off < 0.9 + along * 0.05) return false
  }
  const muzzle = launchPoint(b, u, p)
  const end = { x: u.x + (p.x - u.x) * 0.82, y: u.y + (p.y - u.y) * 0.82 }
  return sight(
    b.boxes,
    b.terrain,
    u,
    end,
    muzzle.z - altitude(b.terrain, u) - 0.05,
    muzzle.z * 0.18 + (altitude(b.terrain, p) + p.height) * 0.82 - altitude(b.terrain, end),
  )
}

// Keep shooting at the place a man ducked behind, or toward the shots that
// just came in. The aim is only his own frozen sighting or his own ears.
export function areaFire(b: Battle, u: Unit) {
  const m = u.mind,
    c = currentContact(u)
  if (!c || c.visible || u.suppression || c.cue === 'Fallen' || m.team.covering != null) return
  if (leaving(b, u)) return
  const family = weaponFamily(u.s.gun)
  const since = b.time - u.lastThreat
  // Told to take his time and make rounds count, he shoots at men only. The
  // one exception is a round after the man he was already aiming at.
  const order = u.preparation?.fire
  const heard =
    order !== 'Deliberate' &&
    c.source === 'Sound' &&
    shots.includes(c.cue) &&
    since > 0.9 &&
    since < 5 &&
    !(u.trait === 'Cautious' && u.human.fear > 40)
  const seen = c.source === 'Sight' && c.lastLost != null
  if (!heard && !seen) return
  const plan = (m.area ??= { key: '', bursts: 0, next: 0, threat: -99 })
  if (heard && u.lastThreat - plan.threat < 5) return
  const key = c.number + ':' + c.lastLost
  if (seen && plan.key !== key) {
    const onIt = (c.lastAim ?? 0) >= 0.35 || b.time - u.lastShot < 0.6
    plan.key = key
    plan.bursts = order === 'Deliberate' && !onIt ? 99 : 0
    plan.next = b.time + (onIt ? 0.05 : 0.5 + roll(b, u, b.tick) * 0.5)
  }
  // Going to ground ends the exchange for this sighting.
  if (seen && (u.pinned || u.duckUntil > b.time || b.time - u.woundTime < 2)) plan.bursts = 99
  const bursts =
    order === 'Deliberate' || u.trait === 'Cautious' || family === 2 || u.ammo < 40
      ? 1
      : (family === 3 ? 4 : 2) + (order === 'Snap' ? 1 : 0)
  if (
    b.time - c.at > 5 ||
    u.moving ||
    u.pinned ||
    u.cool > 0 ||
    u.mag < Math.min(9, Math.ceil((u.inserted?.capacity ?? 30) * 0.4)) ||
    u.stress > 60 ||
    distance(u, c) < 8 ||
    (seen && (plan.bursts >= bursts || b.time < plan.next))
  )
    return
  const p = { x: c.x, y: c.y, lift: c.lift, height: 1.15 }
  m.areaReady = b.time + 0.3
  if (!areaLane(b, u, p)) {
    // Behind a parapet: come up once for the shot when the worst has passed.
    if (
      heard &&
      u.stance !== 'Standing' &&
      u.cover &&
      b.time > (m.firePressure?.lowUntil ?? 0) &&
      b.time - u.stanceAt > 0.4 &&
      m.raisedUntil < u.lastThreat &&
      sight(
        b.boxes,
        b.terrain,
        u,
        { x: u.x + (p.x - u.x) * 0.82, y: u.y + (p.y - u.y) * 0.82 },
        1.4,
        1.2,
      )
    )
      m.raisedUntil = b.time + 1.4
    return
  }
  if (seen) {
    plan.bursts++
    plan.next = b.time + 1.1 + roll(b, u, b.tick + 7) * 0.8
  } else plan.threat = u.lastThreat
  u.suppression = {
    ...p,
    until: b.time + 1,
    remaining: order === 'Deliberate' || family === 2 ? 1 : family === 3 ? 4 : 2,
    ...(heard ? { heard } : {}),
  }
}
