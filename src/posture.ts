import { distance, sight, type Point } from './arena'
import { aimHeight, eyeHeight } from './body'
import { currentContact, note, tag } from './perception'
import type { Battle, Unit } from './sim'

// The same launch height and target point are used for the shot and its preview.
export function muzzle(u: Unit, time: number) {
  return eyeHeight(u, time) - (u.stance === 'Prone' ? 0.1 : 0.18)
}
export function shotHeight(b: Battle, u: Unit, v: Unit, z = muzzle(u, b.time), origin: Point = u) {
  const center = aimHeight(v, b.time)
  if (sight(b.boxes, b.map, origin, v, z, center)) return center
  const exposed = center + (eyeHeight(v, b.time) - center) * 0.78
  if (sight(b.boxes, b.map, origin, v, z, exposed)) return exposed
  return undefined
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
  if (sight(b.boxes, b.map, u, c, eyeHeight(u, now), 1.1) || !sight(b.boxes, b.map, u, c, 1.64, 1.1))
    return
  const careful = u.trait === 'Cautious'
  if (u.stress > (careful ? 17 : 27)) return
  m.peekUntil = now + (careful ? 0.85 : u.trait === 'Watchful' ? 1.5 : 1.15)
  m.nextPeek = m.peekUntil + 1.4
  m.peeks++
  note(
    b,
    u,
    'Action',
    'Looking over cover',
    'A low stance obscures ' + tag(c) + '. Rise briefly to check the last estimate.',
  )
}
