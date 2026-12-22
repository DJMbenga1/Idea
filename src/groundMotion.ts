import { elevation } from './arena'
import { bootprints } from './footfalls'
import { clamp, random } from './model'
import { cellSeed } from './precipitation'
import type { Battle, Unit } from './sim'

// Only allied treads are available in an observer recording. Use the same
// strikes for displaced soil, water and bent grass, including after a seek.
export function strikes(b: Battle, time: number, observer?: Unit) {
  return bootprints(b).filter(
    (p) => time >= p.time && time - p.time < 2.4 && (!observer || p.side === observer.side),
  )
}

export function trample(steps: ReturnType<typeof strikes>, x: number, y: number, time: number) {
  let pressure = 0
  for (const p of steps) {
    const d = (p.x - x) ** 2 + (p.y - y) ** 2
    if (d >= 0.15) continue
    const age = time - p.time
    pressure = Math.max(pressure, (1 - d / 0.15) * clamp(age / 0.05, 0, 1) * (1 - age / 2.4) ** 2)
  }
  return pressure
}

export function kickup(
  b: Battle,
  step: ReturnType<typeof strikes>[number],
  time: number,
  emit: (x: number, y: number, z: number, r: number, wet: boolean) => void,
) {
  const age = time - step.time
  if (age < 0 || age > 0.42) return
  const rng = random(cellSeed(Math.floor(step.x * 100), Math.floor(step.y * 100)))
  const base = elevation(b.terrain, step.x, step.y)
  for (let i = 0; i < 6 + 9 * step.wet; i++) {
    const wet = rng() < step.wet
    const a = step.angle + Math.PI + (rng() - 0.5) * (wet ? 6.28 : 2.7)
    const d = 0.077 + age * (0.34 + rng() * 1.07)
    const x = step.x + Math.cos(a) * d,
      y = step.y + Math.sin(a) * d
    const vz = (0.62 + 1.39 * rng()) * (wet ? 1 : 0.7)
    const z = base + 0.012 + age * (vz - 4.905 * age)
    const radius = 0.013 + rng() * 0.024
    if (z > elevation(b.terrain, x, y)) emit(x, y, z, radius, wet)
  }
}

// A few dry leaves turn over under a boot, fall with drag and settle.
// Use the existing footprint as the only source of position and time.
export function leafLift(
  step: ReturnType<typeof strikes>[number],
  time: number,
  wind: { x: number; y: number },
  index: number,
) {
  const age = time - step.time
  if (age < 0 || age >= 2.4 || step.wet > 0.5) return
  const rng = random(
    cellSeed(Math.round(step.x * 100), Math.round(step.y * 100)) ^ Math.imul(index + 1, 0x41879),
  )
  const heading = step.angle + Math.PI + 3.5 * (rng() - 0.5)
  const span = 0.28 + 0.31 * rng()
  const t = Math.min(age / span, 1)
  const travel = (0.14 + 0.43 * rng()) * (1 - (1 - t) ** 2)
  const reach = 0.04 + travel
  return {
    x: step.x + reach * Math.cos(heading) + wind.x * span * 0.39 * t * t,
    y: step.y + reach * Math.sin(heading) + wind.y * span * 0.39 * t * t,
    z: 4 * t * (1 - t) * (0.06 + 0.18 * rng()),
    angle: heading + t * 5.6,
    tilt: Math.sin(t * Math.PI * 4) * 1.45,
    length: (0.085 + rng() * 0.088) * clamp((2.4 - age) / 0.5, 0, 1),
  }
}
