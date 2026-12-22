import { Quaternion, Vector3 } from 'three'
import type { Fragment } from './collapse'
import type { Vertex } from './sectionCut'
export const outline: Vertex[] = [
  [0, 0.08],
  [0.92, 0],
  [1, 0.68],
  [0.83, 1],
  [0, 0.9],
]
export const thickness = (p: Fragment) => p.sectionShape?.height ?? Math.min(0.24, 0.65 * p.depth)
export const footprintLocal = (p: Fragment): Vertex[] =>
  p.sectionShape?.vertices ?? outline.map(([u, v]) => [(u - 0.5) * p.width, (v - 0.5) * p.depth])

export function orient(p: Fragment, roll: number, pitch: number) {
  p.rotation = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), p.angle).toArray()
  p.rollRate = roll
  p.pitchRate = pitch
}
export function rotate(p: Fragment, dt: number) {
  const velocity = new Vector3(p.rollRate, p.pitchRate, p.spin)
  const angle = velocity.length() * dt
  if (!angle) return
  const q = new Quaternion().fromArray(p.rotation!)
  const delta = new Quaternion().setFromAxisAngle(velocity.normalize(), angle)
  p.rotation = q.premultiply(delta).normalize().toArray()
}
export function stopTurning(p: Fragment) {
  p.spin = 0
  if (p.rotation) p.rollRate = p.pitchRate = 0
}

// Monotone chain of the horizontal projection, used for wall sweeps.
function footprint(points: Vector3[]) {
  const order = points.slice().sort((a, b) => a.x - b.x || a.y - b.y)
  function half() {
    const out: Vector3[] = []
    for (const v of order) {
      while (out.length > 1) {
        const a = out[out.length - 2],
          b = out[out.length - 1]
        if ((b.x - a.x) * (v.y - a.y) > (v.x - a.x) * (b.y - a.y) + 1e-12) break
        out.pop()
      }
      out.push(v)
    }
    out.pop()
    return out
  }
  const bottom = half()
  order.reverse()
  return bottom.concat(half())
}

function geometry(p: Fragment) {
  const { x, y, z, rotation, width, depth, angle } = p
  const q = rotation
    ? new Quaternion().fromArray(rotation)
    : new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), angle)
  const up = new Vector3(0, 0, 1).applyQuaternion(q)
  const vertices = footprintLocal(p)
  const points = [-0.5, 0.5].flatMap((h) =>
    vertices.map(([u, v]) => new Vector3(u, v, h * thickness(p)).applyQuaternion(q)),
  )
  const bottom = Math.min(...points.map((v) => v.z))
  const center = new Vector3(x, y, z - bottom)
  for (const v of points) v.add(center)
  const sides = vertices.map((_, i) =>
    points[(i + 1) % vertices.length].clone().sub(points[i]).normalize(),
  )
  const normals = [up, ...sides.map((v) => v.clone().cross(up))]
  return {
    x,
    y,
    z,
    rotation,
    width,
    depth,
    angle,
    center,
    points,
    hull: footprint(points),
    edges: [up, ...sides],
    normals,
    top: Math.max(...points.map((p) => p.z)),
  }
}
const cache = new WeakMap<Fragment, ReturnType<typeof geometry>>()
export function solid(p: Fragment) {
  const g = cache.get(p)
  if (
    g &&
    g.rotation === p.rotation &&
    g.x === p.x &&
    g.y === p.y &&
    g.z === p.z &&
    g.width === p.width &&
    g.depth === p.depth &&
    g.angle === p.angle
  )
    return g
  const next = geometry(p)
  cache.set(p, next)
  return next
}

// Find a separating plane among face normals and edge cross products.
// Keep the shortest translation and the opposing support features.
export function solidContact(a: Fragment, b: Fragment, tolerance: number) {
  const left = solid(a),
    right = solid(b)
  if (left.top + tolerance < b.z || right.top + tolerance < a.z) return
  let depth = Infinity
  const normal = new Vector3()
  function test(axis: Vector3) {
    if (axis.lengthSq() < 1e-14) return true
    axis.normalize()
    let lo = Infinity,
      hi = -Infinity,
      l = Infinity,
      h = -Infinity
    for (const v of left.points) {
      const d = v.dot(axis)
      lo = Math.min(lo, d)
      hi = Math.max(hi, d)
    }
    for (const v of right.points) {
      const d = v.dot(axis)
      l = Math.min(l, d)
      h = Math.max(h, d)
    }
    const overlap = Math.min(hi - l, h - lo)
    if (overlap < -tolerance) return false
    if (overlap < depth) {
      depth = overlap
      normal.copy(axis).multiplyScalar(hi - l < h - lo ? 1 : -1)
    }
    return true
  }
  const axis = new Vector3()
  for (const v of left.normals) if (!test(axis.copy(v))) return
  for (const v of right.normals) if (!test(axis.copy(v))) return
  for (const e of left.edges) for (const f of right.edges) if (!test(axis.crossVectors(e, f))) return
  function support(points: Vector3[], sign: number) {
    const extremum = Math.max(...points.map((v) => sign * v.dot(normal)))
    const face = points.filter((v) => extremum - sign * v.dot(normal) < 1e-7)
    return face.reduce((s, v) => s.add(v), new Vector3()).divideScalar(face.length)
  }
  const point = support(left.points, 1).lerp(support(right.points, -1), 0.5)
  const torqueA = normal.clone().cross(point.clone().sub(left.center))
  const torqueB = normal.clone().cross(point.clone().sub(right.center))
  return {
    x: normal.x,
    y: normal.y,
    z: normal.z,
    depth,
    armA: torqueA.z,
    armB: torqueB.z,
    torqueA,
    torqueB,
  }
}

// Apply the inverse box inertia tensor in body coordinates and rotate
// back to the world axes for the collision impulse.
export function angular(p: Fragment, arm: Vector3) {
  const q = p.rotation
    ? new Quaternion().fromArray(p.rotation)
    : new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), p.angle)
  const w = p.width ** 2,
    d = p.depth ** 2,
    h = thickness(p) ** 2
  const change = arm
    .clone()
    .applyQuaternion(q.clone().invert())
    .divide(new Vector3(d + h, w + h, w + d))
    .multiplyScalar(12 / p.mass)
    .applyQuaternion(q)
  const speed = arm.dot(new Vector3(p.rollRate, p.pitchRate, p.spin))
  return {
    speed,
    inverse: arm.dot(change),
    apply(impulse: number) {
      p.rollRate = (p.rollRate ?? 0) + impulse * change.x
      p.pitchRate = (p.pitchRate ?? 0) + impulse * change.y
      p.spin += impulse * change.z
    },
  }
}
