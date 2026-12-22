import { elevation, inside, type Point } from './arena'
import type { Environment } from './environment'
import { random } from './model'
import type { OrbitView } from './orbit'
import { intensity, winds } from './weather'

type Sky = Partial<Pick<Environment, 'bounds'>> & Pick<Environment, 'conditions' | 'wind'>
export function rainy({ conditions: c }: Sky) {
  return c.weather === 'Rain' || c.front?.weather === 'Rain'
}

// Sample the recent front analytically. There is no wetness buffer to clear
// or rebuild on a seek. A passing shower leaves water behind for 18 seconds.
export function wetness(env: Sky, p: Point, time: number) {
  const rain = (t: number) => intensity(env.conditions, env.wind, p, t, 'Rain', env.bounds)
  if (!env.conditions.front) return rain(time)
  return 0.32 * rain(time) + 0.28 * rain(time - 3) + 0.23 * rain(time - 9) + 0.17 * rain(time - 18)
}

// A point mirrored below the water reaches the eye through this offset
// on the surface, per metre of height above the water.
export function reflectionSlope(view?: OrbitView) {
  return view
    ? { x: (view.sx * view.run) / view.rise, y: (view.sy * view.run) / view.rise }
    : { x: 0, y: 1 }
}

export function cellSeed(x: number, y: number) {
  return Math.imul(x + 41, 0x736c19) ^ Math.imul(y + 79, 0x219d451)
}

export type Bounds = { left: number; top: number; right: number; bottom: number }
export type Drop = { x: number; y: number; z: number; age: number; length: number; speed: number }

// Both the 3D streak and the surface ripple are evaluated from the same
// landing site. Keep the outgoing ripple alive as the next drop falls.
export function rainField(
  env: Environment,
  time: number,
  bounds: Bounds,
  emit: (drop: Drop) => void,
  surfaceOnly = false,
) {
  if (!rainy(env)) return
  const wind = winds[env.wind]
  for (let x = Math.floor(bounds.left); x < bounds.right; x++)
    for (let y = Math.floor(bounds.top); y < bounds.bottom; y++) {
      const seed = cellSeed(x, y)
      const phase = time * 4 + random(seed)()
      for (let i = Math.ceil(phase - 4 * 0.42); i <= phase + (surfaceOnly ? 0 : 4 * 0.65); i++) {
        const rng = random(seed ^ Math.imul(i, 0x13579bd))
        const age = (phase - i) / 4
        const site = { x: x + rng(), y: y + rng() }
        if (rng() >= intensity(env.conditions, env.wind, site, time - age, 'Rain', env.bounds)) continue
        if (env.sheltered(site)) continue
        const speed = 6.5 + 2 * rng()
        const height = Math.max(0, -speed * age)
        const px = site.x - 0.23 * wind.x * height
        const py = site.y - 0.23 * wind.y * height
        if (height && env.homes.some((home) => inside(home, { x: px, y: py }))) continue
        emit({
          x: px,
          y: py,
          z: elevation(env, site.x, site.y) + height,
          age,
          speed,
          length: 0.07 + rng() * 0.2,
        })
      }
    }
}
