import { clear, distance, type Point } from './arena'
import { protects, stops } from './cover'
import { underFire } from './firePressure'
import { lifelike } from './model'
import type { Battle, Unit } from './sim'

// A man acting on his leader's call. Once he has started he finishes it: he
// gets there, or something stops him for good. He does not keep changing his
// mind on the way, and he does not wander off the moment he arrives.
export function activePlay(b: Battle, u: Unit, occupied: boolean) {
  const p = u.mind.play,
    now = b.time
  if (!lifelike(b) || !p?.point || p.state === 'Dropped') return
  const mode = b.mode(u)
  if (
    mode === 'Hold' ||
    mode === 'Withdraw' ||
    (mode === 'Advance' && p.intent === 'Break') ||
    b.war?.retreat?.side === u.side ||
    now >= p.until + (p.state === 'Started' ? 4 : 0)
  )
    return
  if (p.state === 'Arrived') return p
  if (distance(u, p.point) <= 1.5) {
    p.state = 'Arrived'
    return p
  }
  const fire = underFire(b, u)
  if (p.state === 'Started') {
    const met = u.mind.contacts.some((c) => c.visible && distance(u, c) < 14)
    if (
      occupied ||
      u.pinned ||
      u.woundTime >= p.startedAt! ||
      (p.intent === 'Flank' && (met || (fire && fire.at > p.startedAt!)))
    ) {
      p.state = 'Dropped'
      return
    }
    return p
  }
  // Nobody gets up into a stream of bullets because somebody shouted.
  if (occupied || u.pinned || fire || now - u.lastThreat < 0.8) return
  return p
}

// The pair goes round only while somebody is keeping the enemy busy.
export function baseIsFiring(b: Battle, u: Unit) {
  return b.units.some(
    (v) =>
      v !== u &&
      v.side === u.side &&
      !v.down &&
      b.time - v.lastShot < 2 &&
      v.lastShot > 0 &&
      distance(u, v) < 45,
  )
}

export function beginPlay(b: Battle, u: Unit) {
  const p = u.mind.play
  if (!p || p.state) return
  p.state = 'Started'
  p.startedAt = b.time
}

// Somewhere to stop near the place he was sent, with something solid between
// him and the enemy if there is anything.
export function stopNear(b: Battle, u: Unit, at: Point, from: Point, taken: Iterable<Point>) {
  const free = (p: Point) => [...taken].every((q) => distance(p, q) > 1.7)
  let best: Point | undefined,
    cost = 5
  for (const box of b.boxes) {
    if (box.upper || box.part === 'deck' || box.part === 'lintel' || box.part === 'door') continue
    for (const p of stops(u, box, from, 24)) {
      const d = distance(p, at)
      if (d >= cost || !b.bounds.contains(p) || !free(p) || !clear(b.boxes, p, p, 0, 0.45)) continue
      if (!protects(b, box, p, from)) continue
      cost = d
      best = p
    }
  }
  if (best) return best
  return b.bounds.contains(at) && free(at) && clear(b.boxes, at, at, 0, 0.45) ? at : undefined
}
