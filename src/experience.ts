import { clamp } from './model'
import type { Unit } from './sim'
import type { Point } from './arena'
import type { Position } from './ballistics'

// These tracks belong to one playback. Reconstructing a battle, including
// an old save, rebuilds them without adding to the save or touching the RNG.
export interface Fix extends Point {
  tick: number
  stress: number
  distance: number
}
const routes = new WeakMap<Unit, Fix[]>()
export const route = (u: Unit): readonly Fix[] => routes.get(u) ?? []
export function recordFix(u: Unit, tick: number) {
  if (u.reserve) return
  const path = routes.get(u) ?? []
  const last = path.at(-1)
  if (
    last?.tick === tick ||
    (last &&
      (u.dead || u.evacuatedAt != null) &&
      last.x === u.x &&
      last.y === u.y &&
      last.stress === u.stress)
  )
    return
  const { x, y, lift, stress } = u
  const distance = last
    ? last.distance + Math.hypot(x - last.x, y - last.y, (lift ?? 0) - (last.lift ?? 0))
    : 0
  path.push({ tick, x, y, lift, stress, distance })
  routes.set(u, path)
}

// Project the cursor onto the nearest recorded segment. On an overlapping
// return route, prefer the most recent traversal.
export function onRoute(path: readonly Fix[], p: Point) {
  let best: (Point & { tick: number }) | undefined
  let gap = Infinity
  for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(0, i - 1)],
      b = path[i]
    const dx = b.x - a.x,
      dy = b.y - a.y
    const length2 = dx * dx + dy * dy
    const t = length2 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / length2, 0, 1) : 1
    const x = a.x + t * dx,
      y = a.y + t * dy
    const d = (x - p.x) ** 2 + (y - p.y) ** 2
    if (d > gap + 1e-8) continue
    gap = d
    best = { x, y, tick: Math.round(a.tick + t * (b.tick - a.tick)) }
  }
  return best
}

export interface Flyby extends Position {
  time: number
  gap: number
  side: 'Left' | 'Right' | 'Overhead'
  strength: number
  fast: boolean
}
const near = new WeakMap<Unit, Flyby[]>()
export const flybys = (u: Unit): readonly Flyby[] => near.get(u) ?? []

// Called only after the game's close-pass and line-of-sight checks. Do not
// retain the firer, the launch point or a line back to an unseen opponent.
export function recordFlyby(
  u: Unit,
  time: number,
  p: Position,
  ear: number,
  gap: number,
  speed: number,
) {
  const lateral = (p.y - u.y) * Math.cos(u.face) - (p.x - u.x) * Math.sin(u.face)
  const side = p.z - ear > Math.abs(lateral) ? 'Overhead' : lateral < 0 ? 'Left' : 'Right'
  const strength = clamp(1 - gap / 2.6, 0, 1) * clamp(speed / 480, 0.15, 1)
  const passes = near.get(u) ?? []
  passes.push({ x: p.x, y: p.y, z: p.z, time, gap, side, strength, fast: speed > 343 })
  near.set(u, passes)
}

// Blend simultaneous passes and let the twitch settle back to the current
// stance. This is a visual response in the soldier's current local frame.
export function startlePose(u: Unit, time: number) {
  const passes = near.get(u)
  if (!passes) return
  let bend = 0,
    lean = 0
  for (let i = passes.length - 1; i >= 0; i--) {
    const p = passes[i]
    const age = time - p.time - 0.047
    if (age > 0.52) break
    if (age <= 0) continue
    const impulse = p.strength * Math.sin(Math.PI * Math.sqrt(age / 0.52)) ** 2
    bend = Math.max(bend, impulse)
    lean += impulse * (p.side === 'Right' ? -1 : p.side === 'Left' ? 1 : 0)
  }
  if (!bend) return
  const range = u.stance === 'Prone' ? 0.25 : 1
  return { lean: clamp(lean, -1, 1) * range, bend: bend * range }
}
