import { altitude, distance, sight, type Point } from './arena'
import type { Environment } from './environment'
import type { FloorView } from './floors'
import { flareAt, flareLight } from './flare'
import { intensity } from './weather'
import { clamp } from './model'
import type { Unit } from './sim'

// Orbit uses an orthographic lens. All fog distances are relative to its
// tracking point, so a turn or lens adjustment doesn't move the fog bank.
export const orbitRange = 150
export const lampHeight = 2.85
export const lightLimit = 3
export type FieldLight = {
  x: number
  y: number
  z: number
  power: number
  range: number
  color: number
}

export function airAt(env: Environment, focus: Point, time: number) {
  if (env.sheltered(focus)) return
  const fog = intensity(env.conditions, env.wind, focus, time, 'Fog', env.bounds)
  const rain = intensity(env.conditions, env.wind, focus, time, 'Rain', env.bounds)
  return {
    fog,
    rain,
    near: orbitRange - 1.55 * fog - 0.62 * rain,
    far: orbitRange + 1 / (0.052 + 0.167 * fog + 0.065 * rain),
  }
}

export function flashAt(u: Unit, time: number) {
  const age = time - u.lastShot
  return age < 0 ? 0 : clamp(1 - age / 0.12, 0, 1) ** 1.5
}

// Choose lights only from this floor and this observer's list. Rank by
// estimated irradiance at the subject, not the order units were spawned.
export function fieldLights(
  env: Environment | undefined,
  floors: FloorView,
  time: number,
  focus?: Point,
) {
  const dark = env ? 1 - env.ambient(time) : 0
  const lights: FieldLight[] = []
  if (focus && env && dark > 0) {
    const flare = env.flare && flareAt(env.flare, env.wind, time)
    if (flare) {
      const strength = flareLight(env, focus, flare)
      // Preserve the flare's simulated footprint as it descends. Compensate
      // the point light's inverse-square falloff at the tracked soldier.
      const d2 = distance(flare, focus) ** 2 + (flare.altitude - altitude(env, focus) - 1.25) ** 2
      if (strength > 0)
        lights.push({
          x: flare.x,
          y: flare.y,
          z: flare.altitude,
          range: 48,
          power: dark * strength * d2 * 3.6,
          color: 0xffe5b4,
        })
    }
    for (const lamp of env.lights) {
      if (
        !floors.onFloor(lamp) ||
        distance(lamp, focus) >= lamp.radius ||
        !sight(env.boxes, env, lamp, focus, 1.5, 1.25)
      )
        continue
      lights.push({
        x: lamp.x,
        y: lamp.y,
        z: altitude(env, lamp) + lampHeight,
        power: 31 * dark * lamp.strength,
        range: lamp.radius,
        color: 0xffa34e,
      })
    }
  }
  for (const u of floors.shown) {
    const flash = flashAt(u, time)
    if (!flash) continue
    const m = u.shotLog.at(-1)?.muzzle
    if (!m || (focus && distance(m, focus) > 6)) continue
    lights.push({ x: m.x, y: m.y, z: m.z, power: flash * (5 + 5 * dark), range: 4.5, color: 0xffbd68 })
  }
  const z = focus && env ? altitude(env, focus) + 1.25 : 0
  const weight = (p: FieldLight) =>
    p.power / (1 + (focus ? distance(focus, p) ** 2 + (p.z - z) ** 2 : 0))
  return lights.sort((a, b) => weight(b) - weight(a)).slice(0, lightLimit)
}
