import { elevation, foundation, inside, intersect, storey, type Box, type Point } from './arena'
import { random } from './model'
import type { Battle } from './sim'
import type { Spray } from './trauma'

type Face = 'east' | 'west' | 'north' | 'south' | 'top' | 'underside'
type Surface = { box: Box; face: Face; base: number }
export type Drop = Point & {
  z: number
  delay: number
  duration: number
  dx: number
  dy: number
  dz: number
  r: number
  color: string
  surface?: Surface
}
const cached = new WeakMap<Spray, Drop[]>()
const gravity = 9.81

// A drop travels in a straight line in plan view. Clip that ray to the
// footprint first, then check its height at entry and both vertical roots.
export function land(b: Battle, e: Spray, dx: number, dy: number, dz: number, cover: Box[]) {
  const at = (t: number) => ({ x: e.x + dx * t, y: e.y + dy * t, z: e.z + t * (dz - gravity * 0.5 * t) })
  const root = (z: number, up: boolean) => {
    const d = dz * dz + 2 * gravity * (e.z - z)
    if (d < 0) return Infinity
    return (dz + (up ? -1 : 1) * Math.sqrt(d)) / gravity
  }
  let lift = e.lift
  let duration = 0
  for (let i = 0; i < 4; i++) {
    const { x, y } = at(duration)
    if (lift >= storey / 2 && !b.environment?.homes.some((home) => inside(home, { x, y }))) lift = 0
    const floor = elevation(b.terrain, x, y) + lift
    duration = root(Math.min(e.z, floor), false)
  }
  let surface: Surface | undefined
  for (const box of cover) {
    const enter = duration * intersect(e, dx * duration, dy * duration, box)
    if (!Number.isFinite(enter) || enter >= duration) continue
    const base = foundation(b.terrain, box),
      top = base + box.h
    const p = at(enter)
    if (p.z >= base && p.z <= top && enter > 0) {
      const alongX = Math.min(Math.abs(p.x - box.x), Math.abs(p.x - box.x - box.w)) < 1e-6
      surface = { box, base, face: alongX ? (dx > 0 ? 'west' : 'east') : dy > 0 ? 'north' : 'south' }
      duration = enter
      continue
    }
    const up = p.z < base
    const t = root(up ? base : top, up)
    if (t >= enter && t < duration && inside(box, at(t))) {
      duration = t
      surface = { box, base, face: up ? 'underside' : 'top' }
    }
  }
  return { ...at(duration), duration, lift: surface ? e.lift : lift, surface }
}

// Cache at impact, including if the renderer is off. A broken wall may
// lose its stains later but never changes the flight of an earlier drop.
export function droplets(b: Battle, e: Spray) {
  const saved = cached.get(e)
  if (saved) return saved
  const drops: Drop[] = []
  cached.set(e, drops)
  if (!e.blood) return drops
  const rng = random(e.seed)
  const cover = b.boxes.filter((box) => box.integrity !== 0 && intersect(e, 0, 0, box, 12) === 0)
  const count = e.pulse ? Math.ceil(7 + 12 * e.strength) : Math.ceil(24 + 84 * e.strength)
  for (let i = 0; i < count; i++) {
    const back = !e.pulse && i % 4 === 1
    const a = e.angle + (back ? Math.PI : 0) + (rng() - 0.5) * (e.pulse ? 0.52 : i % 3 ? 1.26 : 3.22)
    const speed = e.pulse
      ? (1.25 + rng() * 1.6) * e.strength
      : (0.48 + rng() ** 2 * 4.27) * (back ? 0.52 : 1) * e.strength
    const dx = Math.cos(a) * speed,
      dy = Math.sin(a) * speed
    const dz = e.pulse ? (0.85 + 1.6 * rng()) * e.strength : (rng() * 4.52 - 1.02) * e.strength
    const delay = rng() * (e.pulse ? 0.084 : 0.11)
    const tissue = !e.pulse && e.strength > 1 && i % 13 === 0
    const r = tissue ? 0.029 : (0.006 + rng() ** 2 * 0.021) * (0.64 + e.strength * 0.46)
    const color = tissue ? (i % 2 ? '#e8a18e' : '#c96356') : i % 3 ? '#ab1514' : '#690507'
    drops.push({ ...land(b, e, dx, dy, dz, cover), delay, dx, dy, dz, r, color })
  }
  return drops
}

// Return dimensions in world metres. Vertical marks run down from the
// impact over several seconds and stop at the bottom of the surface.
export function surfaceMark(d: Drop, age: number) {
  const s = d.surface
  if (!s || age < 0 || s.box.integrity === 0 || d.z > s.base + s.box.h + 0.001) return
  const { face } = s
  const r = 1.92 * d.r
  const flat = face === 'top' || face === 'underside'
  const run = flat
    ? 0
    : Math.min(Math.max(0, d.z - s.base - r), Math.max(0, r - 0.034) * 7 * (1 - Math.exp(-age * 0.61)))
  const x = d.x + (face === 'east' ? 0.006 : face === 'west' ? -0.006 : 0)
  const y = d.y + (face === 'south' ? 0.006 : face === 'north' ? -0.006 : 0)
  const z = d.z - run / 2 + (flat ? (face === 'top' ? 0.006 : -0.006) : 0)
  const rx = face === 'west' || face === 'east' ? 0.009 : r
  const ry = face === 'north' || face === 'south' ? 0.009 : r
  return { x, y, z, rx, ry, rz: flat ? 0.009 : r + run / 2, face, box: s.box, base: s.base }
}
