import { altitude, elevation, foundation, intersect, type Box, type Point } from './arena'
import type { Position } from './ballistics'
import type { Environment } from './environment'

type Face = {
  axis: 'x' | 'y'
  plane: number
  normal: number
  min: number
  max: number
  base: number
  top: number
  gain: number
}
type Echo = Position & { delay: number; gain: number; bounces: number }
const range = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const separation = (p: Point, f: Face) => (p[f.axis] - f.plane) * f.normal
const mirror = (p: Position, f: Face): Position => ({ ...p, [f.axis]: 2 * f.plane - p[f.axis] })

// Trace from the real receiver towards a mirrored source. A candidate must
// hit the finite, vertical face from the reflective side.
function bounce(image: Position, receiver: Position, f: Face): Position | undefined {
  const distance = separation(receiver, f)
  const behind = -separation(image, f)
  if (distance <= 0 || behind <= 0) return
  const t = distance / (distance + behind)
  const axis = f.axis === 'x' ? 'y' : 'x'
  const across = receiver[axis] + (image[axis] - receiver[axis]) * t
  const z = receiver.z + (image.z - receiver.z) * t
  if (across < f.min || across > f.max || z < f.base || z > f.top) return
  return f.axis === 'x' ? { x: f.plane, y: across, z } : { x: across, y: f.plane, z }
}

// Ignore a face touched at an endpoint. Test interior crossings at both
// heights so a path through a window remains possible beneath its lintel.
function clear(env: Environment, boxes: Box[], a: Position, b: Position) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z
  for (const o of boxes) {
    const near = intersect(a, dx, dy, o)
    if (near >= 1 - 1e-6) continue
    const far = 1 - intersect(b, -dx, -dy, o)
    if (far <= 1e-6) continue
    const z = foundation(env, o),
      enter = a.z + near * dz,
      exit = a.z + far * dz
    if (Math.min(enter, exit) < z + o.h && Math.max(enter, exit) > z) return false
  }
  const steps = Math.ceil(Math.hypot(dx, dy) / 1.5)
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    if (elevation(env, a.x + t * dx, a.y + t * dy) >= a.z + t * dz) return false
  }
  return true
}

// Image-source paths through the current map. Only the two-bounce search
// needs a budget, since all pairs of faces grow quadratically.
export function reflections(
  env: Environment,
  source: Position,
  listener: Point,
  ear = altitude(env, listener) + 1.4,
) {
  const end = { x: listener.x, y: listener.y, z: ear }
  const direct = range(source, end)
  const boxes: Box[] = []
  const add = (box: Box) => {
    if (box.integrity === 0 || box.kind === 'tree') return
    if (box.shell) box.shell.forEach(add)
    else boxes.push(box)
  }
  env.boxes.forEach(add)
  const faces: Face[] = []
  for (const box of boxes) {
    if (box.part === 'deck') continue
    const base = foundation(env, box)
    for (const axis of ['x', 'y'] as const) {
      const other = axis === 'x' ? 'y' : 'x'
      for (const normal of [-1, 1]) {
        const plane = box[axis] + (normal < 0 ? 0 : axis === 'x' ? box.w : box.d)
        if (Math.abs(source[axis] - plane) + Math.abs(end[axis] - plane) > direct + 62) continue
        faces.push({
          axis,
          plane,
          normal,
          min: box[other],
          max: box[other] + (other === 'x' ? box.w : box.d),
          base,
          top: base + box.h,
          gain: box.kind === 'wood' || box.part === 'door' ? 0.15 : 0.3,
        })
      }
    }
  }
  const echoes: Echo[] = []
  const record = (p: Position, length: number, weight: number, bounces: number) => {
    if (length - direct < 0.5 || length - direct > 62) return
    echoes.push({ ...p, bounces, delay: (length - direct) / 343, gain: weight / (1 + length / 34) })
  }
  for (const face of faces) {
    if (separation(source, face) <= 0 || separation(end, face) <= 0) continue
    const image = mirror(source, face)
    const p = bounce(image, end, face)
    if (!p || !clear(env, boxes, source, p) || !clear(env, boxes, p, end)) continue
    record(p, range(image, end), face.gain, 1)
  }
  const nearby = (p: Position) => {
    const distance = (f: Face) => {
      const q = p[f.axis === 'x' ? 'y' : 'x']
      return separation(p, f) ** 2 + Math.max(0, f.min - q, q - f.max) ** 2
    }
    return faces
      .filter((f) => separation(p, f) > 0)
      .sort((a, b) => distance(a) - distance(b))
      .slice(0, 12)
  }
  const receivers = nearby(end)
  for (const first of nearby(source)) {
    const initial = mirror(source, first)
    for (const second of receivers) {
      if (first === second) continue
      const image = mirror(initial, second)
      const length = range(image, end)
      if (length > direct + 62) continue
      const q = bounce(image, end, second)
      if (!q) continue
      const p = bounce(initial, q, first)
      if (!p || separation(p, second) <= 0) continue
      if (clear(env, boxes, source, p) && clear(env, boxes, p, q) && clear(env, boxes, q, end))
        record(q, length, first.gain * second.gain, 2)
    }
  }
  const audible: Echo[] = []
  for (const echo of echoes.sort((a, b) => a.delay - b.delay || b.gain - a.gain)) {
    if (audible.some((e) => Math.abs(e.delay - echo.delay) < 0.003)) continue
    audible.push(echo)
    if (audible.length === 3) break
  }
  return audible
}

export function reflection(env: Environment, source: Position, listener: Point, ear?: number) {
  return reflections(env, source, listener, ear)[0]
}
