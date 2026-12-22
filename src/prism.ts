import type { Box, Point } from './arena'
import type { Fragment } from './collapse'

import { footprintLocal, outline, thickness, solid, solidContact } from './tumble'
export { outline, thickness }
// The broad phase encloses the prism at every orientation. Fragment z tracks its lowest vertex.
export const reach = (p: Fragment) =>
  p.sectionShape
    ? Math.max(...p.sectionShape.vertices.map(([x, y]) => Math.hypot(x, y, thickness(p) / 2)))
    : (p.rotation ? Math.hypot(p.width, p.depth, thickness(p)) : Math.hypot(p.width, p.depth)) / 2
export function corners(p: Fragment) {
  if (p.rotation) return solid(p).hull
  const c = Math.cos(p.angle),
    s = Math.sin(p.angle)
  return footprintLocal(p).map(([a, d]) => {
    return { x: p.x + a * c - d * s, y: p.y + a * s + d * c }
  })
}
function normals(vertices: Point[]) {
  return vertices.map((p, i) => {
    const q = vertices[(i + 1) % vertices.length]
    const dx = q.x - p.x,
      dy = q.y - p.y,
      len = Math.hypot(dx, dy)
    return { x: dy / len, y: -dx / len }
  })
}
function interval(points: Point[], x: number, y: number) {
  let min = Infinity,
    max = -Infinity
  for (const p of points) {
    const t = p.x * x + p.y * y
    min = Math.min(min, t)
    max = Math.max(max, t)
  }
  return { min, max }
}

// Vertical extrusion adds one shared face normal to the polygon axes.
export function prismContact(a: Fragment, b: Fragment, tolerance = 0) {
  if (a.rotation || b.rotation) return solidContact(a, b, tolerance)
  const up = a.z + thickness(a) - b.z,
    down = b.z + thickness(b) - a.z
  let depth = Math.min(up, down)
  if (depth < -tolerance) return
  let normal = { x: 0, y: 0, z: up <= down ? 1 : -1 }
  const left = corners(a),
    right = corners(b)
  for (const { x, y } of [...normals(left), ...normals(right)]) {
    const u = interval(left, x, y),
      v = interval(right, x, y)
    const plus = u.max - v.min,
      minus = v.max - u.min
    if (Math.min(plus, minus) < -tolerance) return
    if (Math.min(plus, minus) < depth) {
      depth = Math.min(plus, minus)
      const sign = plus <= minus ? 1 : -1
      normal = { x: sign * x, y: sign * y, z: 0 }
    }
  }
  // The center of the overlap along the tangent sets the moment arm for
  // an off-center collision, even with no initial tangential velocity.
  const { x, y } = normal
  const u = interval(left, -y, x),
    v = interval(right, -y, x)
  const tangent = (Math.max(u.min, v.min) + Math.min(u.max, v.max)) / 2
  return {
    ...normal,
    depth,
    torqueA: undefined,
    torqueB: undefined,
    armA: tangent + a.x * y - a.y * x,
    armB: tangent + b.x * y - b.y * x,
  }
}

// Time interval during which a translating polygon overlaps standing cover.
// Rotation advances between the small steps of the contact solver.
export function sweepPrism(p: Fragment, dx: number, dy: number, o: Box) {
  const r = reach(p)
  if (
    Math.max(p.x, p.x + dx) + r < o.x ||
    Math.min(p.x, p.x + dx) - r > o.x + o.w ||
    Math.max(p.y, p.y + dy) + r < o.y ||
    Math.min(p.y, p.y + dy) - r > o.y + o.d
  )
    return Infinity
  const points = corners(p)
  let first = 0,
    last = 1
  for (const { x, y } of [{ x: 1, y: 0 }, { x: 0, y: 1 }, ...normals(points)]) {
    const { min, max } = interval(points, x, y)
    const center = (o.x + o.w / 2) * x + (o.y + o.d / 2) * y
    const half = (o.w * Math.abs(x) + o.d * Math.abs(y)) / 2
    const lo = center - half - max,
      hi = center + half - min
    const rate = dx * x + dy * y
    if (Math.abs(rate) < 1e-12) {
      if (lo >= 0 || hi <= 0) return Infinity
    } else {
      first = Math.max(first, Math.min(lo / rate, hi / rate))
      last = Math.min(last, Math.max(lo / rate, hi / rate))
      if (first >= last) return Infinity
    }
  }
  return first
}
