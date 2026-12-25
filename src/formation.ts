import { clear, distance, type Point } from './arena'
import { lifelike } from './model'
import type { Battle, Unit } from './sim'

// The issued slot remains a snapshot. A receiver can adjust it to fit the
// terrain at receipt, but must still make progress toward their own goal.
function reachable(b: Battle, u: Unit, p: Point) {
  return (
    b.bounds.contains(p) &&
    distance(u, p) >= 0.8 &&
    distance(p, u.goal) < distance(u, u.goal) - 0.6 &&
    clear(b.boxes, u, p, 0, 0.42)
  )
}

export function adjustSlot(b: Battle, u: Unit, slot: Point) {
  if (distance(u, u.goal) < 10 || distance(u, slot) < 0.8 || reachable(b, u, slot)) return
  // Ignore an overtaken stop. Search on both sides of an obstruction,
  // considering shorter steps before crossing into another lane.
  const length = distance(u, slot)
  if (distance(slot, u.goal) >= distance(u, u.goal) || length > 18) return
  const dx = (slot.x - u.x) / length,
    dy = (slot.y - u.y) / length
  const mates = b.units.filter(
    (v) =>
      v !== u &&
      v.side === u.side &&
      !v.reserve &&
      !v.down &&
      distance(v, slot) < 6 &&
      clear(b.boxes, u, v, 1.55),
  )
  let best: Point | undefined
  let cost = Infinity
  for (const back of [0, 1.6, 3.2, 4.8]) {
    if (length - back < 1) break
    for (const side of [0, 1.6, -1.6, 3.2, -3.2]) {
      if ((!back && !side) || Math.hypot(back, side) > 4.81) continue
      const p = { x: slot.x - dx * back - dy * side, y: slot.y - dy * back + dx * side }
      if (!reachable(b, u, p) || mates.some((v) => distance(v, p) < 1.5)) continue
      const score = back + Math.abs(side) * 1.15 + 0.35 * distance(p, u.goal)
      if (score < cost) {
        cost = score
        best = p
      }
    }
  }
  return best
}

const length = (from: Point, path: Point[]) =>
  path.reduce((sum, p, i) => sum + distance(i ? path[i - 1] : from, p), 0)

// Going by way of the slot must not cost more than a few extra steps. A
// place that only looks closer, behind a wall or up a blind alley, is
// refused before the first step and not after he has walked there.
function onTheWay(b: Battle, u: Unit, slot: Point) {
  // Nor does he turn on his heel for it.
  const v = u.velocity,
    pace = Math.hypot(v.x, v.y)
  const d = distance(u, slot)
  if (pace > 0.5 && ((slot.x - u.x) * v.x + (slot.y - u.y) * v.y) / (pace * d) < 0) return false
  const direct = b.paths.find(u, u.goal)
  const onward = b.paths.find(slot, u.goal)
  if (!direct.length || !onward.length) return false
  return distance(u, slot) + length(slot, onward) <= length(u, direct) + 2.5
}

// Recheck the short segment while moving. A supported move, cover choice,
// treatment or immediate danger always takes precedence.
export function formationPoint(b: Battle, u: Unit) {
  const order = u.squad.order
  const p = order?.adjusted ?? order?.point
  if (!p || u.pinned || b.mode(u) === 'Hold' || distance(u, u.goal) < 10) return
  const busy = !!u.target || b.time - u.lastThreat < 2
  if (lifelike(b)) {
    // A slot is taken up or turned down once. A glimpse of the enemy decides
    // whether he moves, never which way.
    if (order!.dropped || distance(u, p) < 0.8) return
    if (!order!.taken) {
      if (busy) return
      if (reachable(b, u, p) && onTheWay(b, u, p)) order!.taken = true
      else order!.dropped = true
    } else if (!reachable(b, u, p)) order!.dropped = true
    return order!.dropped ? undefined : p
  }
  if (busy || !reachable(b, u, p)) return
  return p
}
