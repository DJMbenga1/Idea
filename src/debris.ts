import { elevation, foundation, intersect } from './arena'
import type { Fragment, Collapse } from './collapse'
import type { Battle } from './sim'

export const radiusOf = (p: Fragment) => 0.38 * Math.sqrt(p.width * p.depth)

// Round contact proxies let irregular pieces tumble without sharp corners
// catching. The center must stay above terrain and outside standing cover.
function separate(b: Battle, p: Fragment, x: number, y: number, z: number) {
  const clear = !b.boxes.some((o) => foundation(b.map, o) + o.h > p.z && intersect(p, x, y, o) <= 1)
  if (clear) {
    p.x += x
    p.y += y
  }
  let floor = elevation(b.map, p.x, p.y)
  for (const o of b.boxes)
    if (intersect(p, 0, 0, o) === 0) floor = Math.max(floor, foundation(b.map, o) + o.h)
  p.z = Math.max(floor, p.z + z)
}

// Normal impulse conserves linear momentum. Friction damps tangential
// motion and transfers some of it to rotation. Return the impulse delivered.
export function collide(b: Battle, a: Fragment, c: Fragment) {
  if (a.resting && c.resting) return 0
  const dx = c.x - a.x,
    dy = c.y - a.y,
    dz = c.z - a.z
  const ra = radiusOf(a),
    rc = radiusOf(c),
    r = ra + rc
  const d2 = dx * dx + dy * dy + dz * dz
  if (d2 >= r * r) return 0
  const length = Math.sqrt(d2)
  const x = length ? dx / length : 1,
    y = length ? dy / length : 0,
    z = length ? dz / length : 0
  const vx = c.vx - a.vx,
    vy = c.vy - a.vy,
    vz = c.vz - a.vz
  const speed = vx * x + vy * y + vz * z
  if (
    b.boxes.some((o) => foundation(b.map, o) + o.h > Math.min(a.z, c.z) && intersect(a, dx, dy, o) <= 1)
  )
    return 0
  const ia = 1 / a.mass,
    ic = 1 / c.mass
  const transfer = Math.max(0, -1.24 * speed)
  const freeImpulse = transfer / (ia + ic)
  if (freeImpulse * ia > 0.45) a.resting = false
  if (freeImpulse * ic > 0.45) c.resting = false
  const ma = a.resting ? 0 : ia,
    mc = c.resting ? 0 : ic
  // Below the wake threshold a stationary support is fixed to the ground.
  // Its inverse mass must also be zero in the velocity solve.
  const impulse = transfer / (ma + mc)
  const correction = (0.85 * Math.max(0, r - length - 0.001)) / (ma + mc)
  if (ma) separate(b, a, -x * correction * ma, -y * correction * ma, -z * correction * ma)
  if (mc) separate(b, c, x * correction * mc, y * correction * mc, z * correction * mc)
  if (!impulse) return 0
  const tx = vx - speed * x,
    ty = vy - speed * y,
    tz = vz - speed * z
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
  const twist = (x * ty - y * tx) * drag
  a.spin += (twist * ma) / ra
  c.spin += (twist * mc) / rc
  return impulse
}

// A trapped piece can come to rest on other fragments. Test for a
// lower bearing surface again after a pile is disturbed or cover disappears.
function supported(b: Battle, p: Fragment, pieces: { p: Fragment; r: number }[]) {
  if (p.z <= elevation(b.map, p.x, p.y) + 1e-6) return true
  if (b.boxes.some((o) => intersect(p, 0, 0, o) === 0 && foundation(b.map, o) + o.h >= p.z - 1e-6))
    return true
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
  const pieces = b.collapses
    .filter((e) => e.tick < b.tick)
    .flatMap((event) => event.fragments.map((p) => ({ event, p, r: radiusOf(p) })))
  for (const { p } of pieces) if (p.resting && !supported(b, p, pieces)) p.resting = p.bounced = false
  let steps = 1
  for (const { p, r } of pieces)
    if (!p.resting)
      steps = Math.max(steps, Math.ceil(((Math.hypot(p.vx, p.vy, p.vz) + 9.81 * dt) * dt) / (r * 0.55)))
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
    for (const { p, x, y, z } of start) {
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
