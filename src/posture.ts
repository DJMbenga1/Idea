import { roll } from './instinct'
import { altitude, elevation, distance, sight, type Point } from './arena'
import { lifelike, weapons, seasoned } from './model'
import { aimHeight, eyeHeight, pose, stanceProgress } from './body'
import { currentContact, note, tag } from './perception'
import type { Battle, Unit } from './sim'

// Clamp the barrel at very short range so the launch cannot skip the target.
export function launchPoint(b: Battle, u: Unit, v: Point) {
  const length = weapons[u.s.gun].length
  const p = pose(u, b.time).barrel(length)
  const scale = Math.min(1, (distance(u, v) * 0.45) / Math.hypot(p[0], p[1]))
  const c = Math.cos(u.face),
    s = Math.sin(u.face)
  return {
    x: u.x + (c * p[0] - s * p[1]) * scale,
    y: u.y + (s * p[0] + c * p[1]) * scale,
    z: altitude(b.terrain, u) + p[2],
  }
}
type Mark = Unit | (Point & { height: number })
export function shotHeight(
  b: Battle,
  u: Unit,
  v: Mark,
  z?: number,
  origin: Point = u,
): number | undefined {
  if (z == null && lifelike(b)) return lineHeight(b, u, v, 0) ?? lineHeight(b, u, v, shoulder(b, u, v))
  return lineHeight(b, u, v, 0, z, origin)
}
// The sights sit close to the eye. If the low hold catches on the lip of
// a crate, he lifts the rifle until he can fire over what he can see over.
const shoulder = (b: Battle, u: Unit, v: Point) =>
  u.moving
    ? 0
    : Math.max(0, altitude(b.terrain, u) + eyeHeight(u, b.time) - 0.09 - launchPoint(b, u, v).z)
export function raisedBy(b: Battle, u: Unit, v: Mark) {
  if (!lifelike(b) || lineHeight(b, u, v, 0) != null) return 0
  const up = shoulder(b, u, v)
  return lineHeight(b, u, v, up) != null ? up : 0
}
function lineHeight(b: Battle, u: Unit, v: Mark, up: number, z?: number, origin: Point = u) {
  if (z == null) {
    const p = launchPoint(b, u, v)
    p.z += up
    // Leave room for the bottom of the barrel and breathing above the lip.
    z = p.z - elevation(b.terrain, p.x, p.y) - 0.04
    if (!sight(b.boxes, b.terrain, u, p, p.z - altitude(b.terrain, u) - 0.04, z)) return
    origin = p
  }
  if ('height' in v) return sight(b.boxes, b.terrain, origin, v, z, v.height) ? v.height : undefined
  const center = aimHeight(v, b.time)
  if (sight(b.boxes, b.terrain, origin, v, z, center)) return center
  const exposed = center + (eyeHeight(v, b.time) - center) * 0.78
  if (sight(b.boxes, b.terrain, origin, v, z, exposed)) return exposed
  // A head over the wall is enough to shoot at.
  const crown = eyeHeight(v, b.time) - 0.04
  if (seasoned(b) && sight(b.boxes, b.terrain, origin, v, z, crown)) return crown
  return undefined
}

// Give a stance transition time to raise the weapon. Only treat a
// persistent obstruction at full height as a failed firing position.
export function stuckBarrel(b: Battle, u: Unit) {
  return (
    b.revision >= 47 &&
    u.state === 'Raising weapon' &&
    u.stance === 'Standing' &&
    !u.moving &&
    stanceProgress(u, b.time) === 1 &&
    u.mind.laneSince >= 0 &&
    b.time - u.mind.laneSince >= 0.28 &&
    !!u.target &&
    shotHeight(b, u, u.target) == null
  )
}

export function checkCover(b: Battle, u: Unit, behind: boolean, avoid: boolean) {
  const m = u.mind,
    now = b.time
  if (!behind || !m.shelter) {
    m.settledAt = -1
    m.peekUntil = 0
    return
  }
  if (m.settledAt < 0) m.settledAt = now
  const c = currentContact(u)
  if (!c || avoid || u.aid || u.reload || u.jam || now < u.duckUntil || now - u.lastThreat < 0.65) {
    m.peekUntil = 0
    return
  }
  if (u.target || now < m.nextPeek || now < m.settledAt + 0.45 || now - c.at > 4.2 || distance(u, c) < 2)
    return
  // Only test the obstacle against remembered ground. A peek can find nothing.
  if (
    sight(b.boxes, b.terrain, u, c, eyeHeight(u, now), 1.1) ||
    !sight(b.boxes, b.terrain, u, c, 1.64, 1.1)
  )
    return
  const careful = u.trait === 'Cautious'
  if (u.stress > (careful ? 17 : 27)) return
  m.peekUntil = now + (careful ? 0.85 : u.trait === 'Watchful' ? 1.5 : 1.15)
  if (seasoned(b)) {
    // Each look that finds nobody makes the next one longer in coming. If
    // they shot at him here, he is in even less of a hurry.
    if (!m.looks || m.looks.at !== m.settledAt || c.visible || c.at > m.looks.last)
      m.looks = { at: m.settledAt, count: 0, last: now }
    const warned = u.lastThreat > m.settledAt && now - u.lastThreat < 12
    m.looks.count += warned ? 2 : 1
    m.looks.last = now
    const wait = 1.6 + 2.2 * roll(b, u, m.peeks * 7 + 5)
    m.nextPeek =
      m.peekUntil +
      Math.min(9, wait * (0.7 + 0.5 * m.looks.count)) +
      (warned ? 1.5 * roll(b, u, m.peeks * 7 + 6) : 0)
  } else m.nextPeek = m.peekUntil + 1.4
  m.peeks++
  note(
    b,
    u,
    'Action',
    'Looking over cover',
    'A low stance obscures ' + tag(c) + '. Rise briefly to check the last estimate.',
  )
}
