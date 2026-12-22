import { inside, elevation, storey, type Terrain } from './arena'
import { clamp, random } from './model'
import type { Impact } from './physics'
import { cellSeed, wetness } from './precipitation'
import type { Battle } from './sim'
import type { FloorView } from './floors'

export type Chip = {
  x: number
  y: number
  z: number
  yaw: number
  tilt: number
  length: number
  width: number
  tint: number
  kind: 'wood' | 'grit' | 'water' | 'spark'
}

// Impact fragments are visual only. Derive their full flight, first hop and
// resting point from the recorded contact, even on a direct seek to the end.
export function scatter(
  terrain: Terrain,
  e: Impact,
  time: number,
  wet: number,
  emit: (p: Chip) => void,
) {
  const age = time - e.time
  const spark = e.type === 'spark' || e.type === 'armor'
  if (age < 0 || e.type === 'blood' || (spark && age >= 0.33)) return
  const rng = random(cellSeed(Math.round(100 * e.x), Math.round(100 * e.y)) ^ Math.round(e.time * 400))
  const grain = e.type === 'splinter'
  const ground = elevation(terrain, e.x, e.y)
  const deck = e.z - ground >= storey ? storey : 0
  const outward = e.face ?? e.angle + (e.ground ? 0 : Math.PI)
  const g = 9.81
  for (let i = 0; i < 16; i++) {
    const water = e.ground && rng() < wet * 0.75
    const yaw = outward + (rng() - 0.5) * (e.ground ? 5.1 : 2.87)
    const speed = (0.56 + rng() * 2.75) * (spark ? 2.5 : 1)
    const vx = speed * Math.cos(yaw),
      vy = speed * Math.sin(yaw)
    const vz = (0.45 + 3.53 * rng()) * (grain ? 0.84 : 1)
    const spin = (rng() - 0.5) * 35
    const r = 0.012 + 0.03 * rng()
    const tint = grain
      ? i % 3
        ? 0xb28a57
        : 0xe5bc86
      : e.ground
        ? i % 3
          ? 0x705339
          : 0x493b2a
        : i % 3
          ? 0xb0a48a
          : 0x756e63
    const height = Math.max(e.z, ground + deck + 0.009)
    const t = (vz + Math.sqrt(vz * vz + 2 * g * (height - ground - deck))) / g
    const bounce = 0.19 * (1 - wet * 0.76) * Math.max(0, g * t - vz)
    const hop = clamp(age - t, 0, (2 * bounce) / g)
    const travel = Math.min(age, t) + 0.41 * hop
    const x = e.x + vx * travel,
      y = e.y + vy * travel
    const floor = elevation(terrain, x, y) + deck
    if ((spark || water) && age >= t) continue
    const flying = age < t + (2 * bounce) / g
    const z =
      age < t
        ? Math.max(floor, height + age * (vz - 0.5 * g * age))
        : floor + hop * (bounce - 0.5 * g * hop)
    emit({
      kind: spark ? 'spark' : water ? 'water' : grain ? 'wood' : 'grit',
      x,
      y,
      z: z + r * 0.31,
      yaw: yaw + (spark ? 0 : spin * travel),
      tilt: spark ? Math.atan2(vz - g * age, speed) : flying ? Math.sin(spin * age) : 0,
      length: spark ? 0.2 * (1 - age / 0.33) : water ? r * 1.45 : grain ? r * 4.3 : r * 1.56,
      width: spark ? 0.018 : r,
      tint: spark ? (age < 0.12 ? 0xffe595 : 0xe59138) : water ? 0xb6ced5 : tint,
    })
  }
}

export function impactFragments(
  b: Battle,
  time: number,
  floors: FloorView,
  near: (x: number, y: number, z: number, pad: number) => boolean,
  emit: (p: Chip) => void,
) {
  for (let i = b.effects.length - 1; i >= 0; i--) {
    const e = b.effects[i]
    if (e.type === 'blood' || !near(e.x, e.y, e.z, 6)) continue
    const upper = e.z - elevation(b.terrain, e.x, e.y) >= storey
    if (!floors.onFloor(e, upper)) continue
    const wet = e.ground && b.environment ? wetness(b.environment, e, e.time) : 0
    scatter(b.terrain, e, time, wet, (p) => {
      if (
        near(p.x, p.y, p.z, 0.23) &&
        floors.onFloor(p, upper) &&
        (!upper || b.environment?.homes.some((h) => inside(h, p)))
      )
        emit(p)
    })
  }
}
