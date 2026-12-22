import { angular, stopTurning, solid } from './tumble'
import { reach, prismContact, thickness, sweepPrism } from './prism'
import { elevation, foundation, intersect } from './arena'
import type { Fragment, Collapse } from './collapse'
import type { Battle } from './sim'

export const radiusOf = (p: Fragment) => 0.38 * Math.sqrt(p.width * p.depth)

// Bound the separation impulse by standing cover. Older recordings check
// the fragment center. Current pieces sweep the full rotated footprint.
function separate(b: Battle, p: Fragment, x: number, y: number, z: number) {
  const test = b.revision >= 8 ? sweepPrism : intersect
  const clear = !b.boxes.some(
    (o) =>
      (!o.part || foundation(b.map, o) <= p.z) &&
      foundation(b.map, o) + o.h > p.z &&
      test(p, x, y, o) <= 1,
  )
  if (clear) {
    p.x += x
    p.y += y
  }
  let floor = elevation(b.map, p.x, p.y)
  for (const o of b.boxes)
    if (test(p, 0, 0, o) === 0 && (b.revision < 8 || foundation(b.map, o) + o.h <= p.z + 1e-6))
      floor = Math.max(floor, foundation(b.map, o) + o.h)
  p.z = Math.max(floor, p.z + z)
}

// Normal impulse conserves linear momentum. Friction damps tangential
// motion and transfers some of it to rotation. Return the impulse delivered.
export function collide(b: Battle, a: Fragment, c: Fragment) {
  if (a.resting && c.resting) return 0
  const dx = c.x - a.x,
    dy = c.y - a.y,
    dz = c.z - a.z
  const precise = b.revision >= 8
  const ra = radiusOf(a),
    rc = radiusOf(c)
  const shape = precise ? prismContact(a, c) : undefined
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
  const overlap = precise ? (shape?.depth ?? 0) : ra + rc - length
  if (overlap <= 0) return 0
  const { x, y, z, armA, armB } = shape ?? {
    x: length ? dx / length : 1,
    y: length ? dy / length : 0,
    z: length ? dz / length : 0,
    armA: 0,
    armB: 0,
  }
  const vx = c.vx - a.vx,
    vy = c.vy - a.vy,
    vz = c.vz - a.vz
  const turnLeft = shape?.torqueA ? angular(a, shape.torqueA) : undefined
  const turnRight = shape?.torqueB ? angular(c, shape.torqueB) : undefined
  const speed =
    vx * x + vy * y + vz * z + (turnLeft?.speed ?? a.spin * armA) - (turnRight?.speed ?? c.spin * armB)
  if (
    b.boxes.some(
      (o) =>
        (!o.part || foundation(b.map, o) <= Math.min(a.z, c.z)) &&
        foundation(b.map, o) + o.h > Math.min(a.z, c.z) &&
        intersect(a, dx, dy, o) <= 1,
    )
  )
    return 0
  const ia = 1 / a.mass,
    ic = 1 / c.mass
  const inertiaA = (12 * ia) / (a.width ** 2 + a.depth ** 2),
    inertiaB = (12 * ic) / (c.width ** 2 + c.depth ** 2)
  const turnA = turnLeft?.inverse ?? armA ** 2 * inertiaA,
    turnB = turnRight?.inverse ?? armB ** 2 * inertiaB
  const transfer = Math.max(0, -1.24 * speed)
  const freeImpulse = transfer / (ia + ic + turnA + turnB)
  if (freeImpulse * ia > 0.45) a.resting = false
  if (freeImpulse * ic > 0.45) c.resting = false
  const ma = a.resting ? 0 : ia,
    mc = c.resting ? 0 : ic
  // Below the wake threshold a stationary support is fixed to the ground.
  // Its inverse mass must also be zero in the velocity solve.
  const impulse = transfer / (ma + mc + (ma ? turnA : 0) + (mc ? turnB : 0))
  const correction = (0.85 * Math.max(0, overlap - 0.001)) / (ma + mc)
  if (ma) separate(b, a, -x * correction * ma, -y * correction * ma, -z * correction * ma)
  if (mc) separate(b, c, x * correction * mc, y * correction * mc, z * correction * mc)
  if (!impulse) return 0
  const linear = vx * x + vy * y + vz * z
  const tx = vx - linear * x,
    ty = vy - linear * y,
    tz = vz - linear * z
  const drag = Math.min((0.26 * impulse) / Math.max(1e-9, Math.hypot(tx, ty, tz)), 0.34 / (ma + mc))
  const jx = x * impulse - tx * drag,
    jy = y * impulse - ty * drag,
    jz = z * impulse - tz * drag
  a.vx -= jx * ma
  a.vy -= jy * ma
  a.vz -= jz * ma
  c.vx += jx * mc
  c.vy += jy * mc
  c.vz += jz * mc
  if (turnLeft && turnRight) {
    if (ma) turnLeft.apply(impulse)
    if (mc) turnRight.apply(-impulse)
    return impulse
  }
  if (ma) a.spin += armA * impulse * inertiaA
  if (mc) c.spin -= armB * impulse * inertiaB
  const twist = (x * ty - y * tx) * drag
  a.spin += (twist * ma) / ra
  c.spin += (twist * mc) / rc
  return impulse
}

// A trapped piece can come to rest on other fragments. Test for a
// lower bearing surface again after a pile is disturbed or cover disappears.
function supported(b: Battle, p: Fragment, pieces: { p: Fragment; r: number }[]) {
  if (p.z <= elevation(b.map, p.x, p.y) + 1e-6) return true
  const precise = b.revision >= 8
  if (
    b.boxes.some(
      (o) =>
        (precise ? sweepPrism(p, 0, 0, o) : intersect(p, 0, 0, o)) === 0 &&
        (!o.part || foundation(b.map, o) <= p.z) &&
        foundation(b.map, o) + o.h >= p.z - 1e-6,
    )
  )
    return true
  if (p.rotation)
    return pieces.some(
      ({ p: q }) =>
        q.resting &&
        q.z < p.z &&
        solid(q).top + 0.008 >= p.z &&
        (prismContact(q, p, 0.008)?.z ?? 0) > 0.18,
    )
  if (precise)
    return pieces.some(
      ({ p: q }) =>
        q.resting &&
        q.z < p.z &&
        Math.abs(q.z + thickness(q) - p.z) < 0.006 &&
        prismContact(q, p, 0.006) != null,
    )
  const radius = radiusOf(p)
  return pieces.some(
    ({ p: q, r }) =>
      q.resting &&
      p.z - q.z > 0.4 * (r + radius) &&
      Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) <= r + radius + 0.004,
  )
}

type Move = (b: Battle, event: Collapse, p: Fragment, dt: number) => void
export function advanceDebris(b: Battle, dt: number, move: Move) {
  if (!b.dirty && !b.collapses.some((e) => e.settled == null && e.tick < b.tick)) return
  // Include previously settled piles. A subsequent fall can dislodge them.
  const precise = b.revision >= 8
  const pieces = b.collapses
    .filter((e) => e.tick < b.tick)
    .flatMap((event) => event.fragments.map((p) => ({ event, p, r: precise ? reach(p) : radiusOf(p) })))
  for (const { p } of pieces) if (p.resting && !supported(b, p, pieces)) p.resting = p.bounced = false
  let steps = 1
  for (const { p, r } of pieces)
    if (!p.resting)
      steps = Math.max(
        steps,
        Math.ceil(
          ((Math.hypot(p.vx, p.vy, p.vz) +
            9.81 * dt +
            (precise
              ? (p.rotation ? Math.hypot(p.spin, p.pitchRate!, p.rollRate!) : Math.abs(p.spin)) * r
              : 0)) *
            dt) /
            (precise ? Math.min(p.width, thickness(p)) * 0.48 : r * 0.55),
        ),
      )
  steps = Math.min(steps, 32)
  for (let i = 0; i < steps; i++) {
    const start = pieces.map(({ p }) => ({ p, x: p.x, y: p.y, z: p.z }))
    for (const { p, event } of pieces) if (!p.resting) move(b, event, p, dt / steps)
    // Sweep along the x axis. Stable ordering handles simultaneous contacts.
    pieces.sort((a, c) => a.p.x - a.r - (c.p.x - c.r))
    for (let j = 0; j < pieces.length; j++) {
      const a = pieces[j]
      for (let k = j + 1; k < pieces.length; k++) {
        const c = pieces[k]
        if (c.p.x - c.r > a.p.x + a.r) break
        if (Math.abs(c.p.y - a.p.y) > a.r + c.r) continue
        if (collide(b, a.p, c.p) > 0.025) {
          a.event.contacts++
          if (a.event !== c.event) c.event.contacts++
        }
      }
    }
    // Resolve the base of a stack first. Several contacts in one step
    // can compress a resting stack by a few millimeters. Restore the
    // bearing plane instead of counting the same weight as a fresh hit.
    if (precise) start.sort((a, b) => a.p.z - b.p.z)
    for (const { p, x, y, z } of start) {
      if (
        precise &&
        !p.rotation &&
        !p.resting &&
        Math.hypot(p.vx, p.vy) < 0.18 &&
        Math.abs(p.vz) < 0.45
      ) {
        const support = pieces.find(
          ({ p: q }) =>
            q.resting &&
            q.z < p.z &&
            Math.abs(q.z + thickness(q) - p.z) < 0.035 &&
            prismContact(q, p, 0.002)?.z === 1,
        )
        if (support) {
          p.z = support.p.z + thickness(support.p)
          p.vx = p.vy = p.vz = p.spin = 0
          p.resting = true
        }
      }
      if (p.rotation && !p.resting && Math.hypot(p.vx, p.vy, p.vz) < 0.45 && supported(b, p, pieces)) {
        stopTurning(p)
        p.vx = p.vy = p.vz = 0
        p.resting = true
      }
      if (p.resting) {
        if (!supported(b, p, pieces)) p.resting = p.bounced = false
      } else if (
        Math.hypot(p.vx, p.vy, p.vz) < 0.24 &&
        Math.hypot(p.x - x, p.y - y, p.z - z) < (0.04 * dt) / steps &&
        supported(b, p, pieces)
      ) {
        p.vx = p.vy = p.vz = p.spin = 0
        p.resting = true
      }
    }
  }
  for (const e of b.collapses) {
    if (e.tick === b.tick) continue
    if (e.fragments.every((p) => p.resting)) e.settled ??= b.tick
    else e.settled = undefined
  }
}
