import { altitude, foundation, inside, type Box } from './arena'
import { pose, type Vec } from './body'
import { clamp } from './model'
import type { Battle, Unit } from './sim'

type Capsule = { a: Vec; axis: Vec; length2: number; radius: number }
type Solid = { min: Vec; max: Vec }
export type Contact = (p: Vec, radius: number) => Vec | undefined

// Capture contact geometry in simulation time. The visual solver can then
// run at a higher frequency, including after a seek or a skipped frame.
export const settleTime = 1.5
const frequency = 20
type Track = { unit: Unit; start: number; frames: (Contact | undefined)[] }
const active = new WeakMap<Battle, Set<Track>>()
export function trackContacts(b: Battle, unit: Unit) {
  const frames = [fallContacts(b, unit)]
  const list = active.get(b) ?? new Set<Track>()
  list.add({ unit, start: b.time, frames })
  active.set(b, list)
  return (elapsed: number) => frames[Math.min(frames.length - 1, Math.floor(elapsed * frequency + 1e-6))]
}

export function sampleContacts(b: Battle) {
  const list = active.get(b)
  if (!list) return
  for (const t of list) {
    const age = b.time - t.start
    if (t.unit.draggedBy?.drag?.linked || t.unit.evacuatedAt != null || age > settleTime + 1e-6) {
      list.delete(t)
      continue
    }
    if (age * frequency + 1e-6 >= t.frames.length) t.frames.push(fallContacts(b, t.unit))
  }
  if (!list.size) active.delete(b)
}

// Local snapshots contain values only. Later motion and newly opened doors
// cannot change the contacts that were present at an earlier tick.
export function fallContacts(b: Battle, u: Unit): Contact | undefined {
  const x = u.x,
    y = u.y,
    z = altitude(b.terrain, u)
  const cos = Math.cos(u.face),
    sin = Math.sin(u.face)
  const solids: Solid[] = []
  const bodies: Capsule[] = []
  const add = (box: Box) => {
    if (!inside(box, u, -3.5) || box.integrity === 0) return
    if (box.shell) {
      box.shell.forEach(add)
      return
    }
    const base = foundation(b.terrain, box)
    if (base > z + 2.3 || base + box.h <= z + 0.01) return
    solids.push({ min: [box.x, box.y, base], max: [box.x + box.w, box.y + box.d, base + box.h] })
  }
  b.boxes.forEach(add)
  for (const v of b.units) {
    if (v === u || v.reserve || v.evacuatedAt != null || Math.hypot(x - v.x, y - v.y) > 2.7) continue
    const base = altitude(b.terrain, v)
    if (Math.abs(z - base) > 2) continue
    const rig = pose(v, b.time)
    const c = Math.cos(rig.angle),
      s = Math.sin(rig.angle)
    const world = ([f, r, h]: Vec): Vec => [v.x + c * f - s * r, v.y + s * f + c * r, base + h]
    const bone = (from: Vec, to: Vec, radius: number) => {
      const a = world(from)
      const axis = world(to).map((n, i) => n - a[i]) as Vec
      bodies.push({ a, axis, length2: Math.max(0.0001, dot(axis, axis)), radius })
    }
    bone(rig.hip, rig.shoulders, 0.185)
    bone(rig.shoulders, rig.head, 0.118)
    for (const l of rig.limbs) {
      bone(l.thigh, l.knee, 0.105)
      bone(l.knee, l.boot, 0.08)
    }
  }
  if (!solids.length && !bodies.length) return
  // Return the deepest correction in the local skeleton basis.
  return ([f, r, h], radius) => {
    const q: Vec = [x + cos * f - sin * r, y + sin * f + cos * r, z + h]
    let depth = 0,
      correction: Vec | undefined
    function push(dx: number, dy: number, dz: number, limit: number) {
      const length2 = dx * dx + dy * dy + dz * dz
      if (length2 >= limit * limit) return
      const d = Math.sqrt(length2)
      if (limit - d <= depth) return
      depth = limit - d
      const t = d ? depth / d : 0
      correction = d ? [(cos * dx + sin * dy) * t, (cos * dy - sin * dx) * t, dz * t] : [0, 0, depth]
    }
    for (const { min, max } of solids) {
      const dx = q[0] - clamp(q[0], min[0], max[0])
      const dy = q[1] - clamp(q[1], min[1], max[1])
      const dz = q[2] - clamp(q[2], min[2], max[2])
      if (dx || dy || dz) push(dx, dy, dz, radius)
      else {
        // A joint inside a thin face needs the nearest exit normal.
        let gap = Infinity,
          axis = 0,
          sign = 1
        for (let i = 0; i < 3; i++) {
          if (q[i] - min[i] < gap) {
            gap = q[i] - min[i]
            axis = i
            sign = -1
          }
          if (max[i] - q[i] < gap) {
            gap = max[i] - q[i]
            axis = i
            sign = 1
          }
        }
        push(axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0, 1 + gap + radius)
      }
    }
    for (const { a, axis, length2, radius: r } of bodies) {
      const dx = q[0] - a[0],
        dy = q[1] - a[1],
        dz = q[2] - a[2]
      const t = clamp((dx * axis[0] + dy * axis[1] + dz * axis[2]) / length2, 0, 1)
      push(dx - t * axis[0], dy - t * axis[1], dz - t * axis[2], radius + r)
    }
    return correction
  }
}
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
