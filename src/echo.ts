import { altitude, foundation, type Point } from './arena'
import type { Environment } from './environment'

// First wall reflection by the image-source method. A virtual path must
// actually meet a finite wall face between its foundation and its top.
export function reflection(
  env: Environment,
  source: Point & { z: number },
  listener: Point,
  ear = altitude(env, listener) + 1.4,
) {
  const direct = Math.hypot(listener.x - source.x, listener.y - source.y, ear - source.z)
  let shortest = direct + 62
  let hit: { x: number; y: number; z: number; delay: number; gain: number } | undefined
  for (const box of env.boxes) {
    if (box.kind === 'tree' || box.part === 'deck' || box.integrity === 0) continue
    for (const axis of ['x', 'y'] as const) {
      const other = axis === 'x' ? 'y' : 'x'
      const edge = box[axis]
      const face = source[axis] < edge ? edge : edge + (axis === 'x' ? box.w : box.d)
      const a = face - source[axis]
      const b = face - listener[axis]
      if (a * b <= 0 || (source[axis] >= edge && a >= 0)) continue
      const t = a / (a + b)
      const cross = source[other] + (listener[other] - source[other]) * t
      if (cross < box[other] || cross > box[other] + (axis === 'x' ? box.d : box.w)) continue
      const z = source.z + (ear - source.z) * t
      const base = foundation(env, box)
      if (z < base || z > base + box.h) continue
      const path = Math.hypot(a + b, listener[other] - source[other], ear - source.z)
      if (path >= shortest || path - direct < 0.5) continue
      shortest = path
      hit = {
        x: axis === 'x' ? face : cross,
        y: axis === 'x' ? cross : face,
        z,
        delay: (path - direct) / 343,
        gain: (box.kind === 'wood' ? 0.15 : 0.3) / (1 + path / 34),
      }
    }
  }
  return hit
}
