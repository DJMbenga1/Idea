import { boxesAlong, altitude, distance, elevation, foundation, intersect, type Point } from './arena'
import type { Environment } from './environment'
import { footRange } from './evidence'
import type { Unit } from './sim'

// Observers keep only their own estimate. No emitter ID or true position
// belongs in the playback feed, even if the emitter is later identified.
export type Heard = Point & {
  time: number
  origin: Point
  cue: string
  error: number
  muffled: boolean
  rain: boolean
}

export function rainNoise(env: Environment, p: Point) {
  return env.exposedRain(p) > 0
}
export function stepRange(env: Environment, listener: Unit, now: number, standing = true) {
  const wet = env.exposedRain(listener)
  return footRange(listener, now, standing) * (wet === 1 ? 0.68 : 1 - wet * 0.32)
}

// A direct sound path at chest height. Intersect the vertical interval as
// well as the footprint so a window, open door or stairwell passes sound.
// The penalties are gameplay distances in metres, not decibel measurements.
export function soundPath(env: Environment, listener: Point, source: Point) {
  const dx = source.x - listener.x,
    dy = source.y - listener.y
  const start = altitude(env, listener) + 1.35
  const dz = altitude(env, source) + 1.35 - start
  const span = distance(listener, source)
  const length = Math.hypot(span, dz)
  let barrier = 0,
    deck = false
  for (const box of boxesAlong(env.boxes, listener, source)) {
    const enter = intersect(listener, dx, dy, box)
    if (enter > 1) continue
    const exit = 1 - intersect(source, -dx, -dy, box)
    const a = start + dz * enter,
      b = start + dz * exit
    const base = foundation(env, box)
    if (Math.max(a, b) < base || Math.min(a, b) > base + box.h) continue
    if (box.part === 'deck') {
      if (!deck) barrier += 5
      deck = true
    } else if (box.part === 'door') barrier += 3.4
    else if (box.part) barrier += 6
    else barrier += box.kind === 'tree' ? 0.7 : 2
  }
  const n = Math.ceil(span)
  let wet = 0,
    brush = 0,
    ridge = false
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const x = listener.x + dx * t,
      y = listener.y + dy * t
    const z = start + dz * t - elevation(env, x, y)
    if (z <= 0) ridge = true
    if (z < 2.4) brush += env.density({ x, y })
    wet += env.exposedRain({ x, y, lift: z })
  }
  if (ridge) barrier += 5
  const sample = n ? span / n : 0
  const loss = barrier + sample * (brush * 0.42 + wet * 0.13)
  return {
    length,
    muffled: barrier >= 3 || brush * sample > 5,
    rain: wet > 0 || rainNoise(env, listener),
    quietCost: length + loss,
    shotCost: length + Math.min(29, barrier * 2.5) + sample * (brush * 0.52 + wet * 0.2),
  }
}
