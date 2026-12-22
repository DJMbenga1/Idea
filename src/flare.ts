import { altitude, elevation, inside, sight, storey, type Point } from './arena'
import type { Environment } from './environment'
import { clamp, type Wind } from './model'
import { intensity, winds } from './weather'

export type Flare = { x: number; y: number; start: number }
export const ignition = 2
export const burn = 16
export const burnout = ignition + burn
export const radius = 24
const driftSpeed = 1

// The command records the requested point. Drift starts when the parachute
// opens and can carry the light beyond the edge of the playable area.
export function drift(target: Point, wind: Wind, seconds: number) {
  const delta = driftSpeed * seconds
  return { x: target.x + winds[wind].x * delta, y: target.y + winds[wind].y * delta }
}

// Round the elapsed time to milliseconds so fractional tick times land
// on the same event boundaries after a rewind.
export const flareAge = (f: Flare, time: number) => Math.round((time - f.start) * 1000) / 1000

export function flareEvent(f: Flare, time: number) {
  switch (flareAge(f, time)) {
    case ignition:
      return 'Flare ignited'
    case ignition + burn / 2:
      return 'Flare halfway through burn'
    case burnout:
      return 'Flare burned out'
  }
}

export function flareAt(f: Flare, wind: Wind, time: number) {
  const age = flareAge(f, time) - ignition
  if (age < 0 || age >= burn) return
  return {
    ...drift(f, wind, age),
    altitude: 20 - (12 * age) / burn,
    power: clamp((burn - age) / 3, 0, 1),
    time,
  }
}
type Source = NonNullable<ReturnType<typeof flareAt>>

// The light ray goes from shoulder height to the canopy. Walls, trees,
// ridges and decks are the same solid objects used for vision. Test the roof
// separately since its surviving strips aren't part of the walking graph.
export function flareLight(env: Environment, p: Point, source: Source) {
  const dx = source.x - p.x,
    dy = source.y - p.y
  const r2 = (dx * dx + dy * dy) / (radius * radius)
  if (r2 >= 1 || env.sheltered(p)) return 0
  const z = altitude(env, p) + 1.25
  for (const home of env.homes) {
    const roof = home.d < 8 ? storey : storey * 2
    const t = (home.base! + roof - z) / (source.altitude - z)
    if (t <= 0 || t >= 1) continue
    const cross = { x: p.x + dx * t, y: p.y + dy * t, lift: roof - 0.01 }
    if (inside(home, cross) && env.sheltered(cross)) return 0
  }
  if (!sight(env.boxes, env, p, source, 1.25, source.altitude - elevation(env, source.x, source.y)))
    return 0
  const fog = intensity(env.conditions, env.wind, p, source.time, 'Fog', env.bounds)
  const rain = intensity(env.conditions, env.wind, p, source.time, 'Rain', env.bounds)
  return source.power * (1 - r2) ** 2 * (1 - 0.55 * fog - 0.22 * rain) * (1 - env.smokeAt(p) * 0.85)
}
