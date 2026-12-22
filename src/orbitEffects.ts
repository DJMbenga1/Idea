import { altitude, sight, storey } from './arena'
import type { Shot } from './ballistics'
import { smokePosition } from './environment'
import type { FloorView } from './floors'
import { clamp } from './model'
import type { OrbitView } from './orbit'
import { hz, type Battle, type Unit } from './sim'
import { lampHeight, airAt, fieldLights } from './fieldLight'
import { winds } from './weather'

type Ctx = CanvasRenderingContext2D

function glow(g: Ctx, x: number, y: number, r: number, c: string, alpha: number) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r)
  grad.addColorStop(0, c)
  grad.addColorStop(1, c + '00')
  g.fillStyle = grad
  g.globalAlpha = alpha
  g.fillRect(x - r, y - r, 2 * r, 2 * r)
}

// Keep the plume attached to the recorded discharge, even when the soldier
// turns away or changes floor. The initial jet slows as it mixes with air.
export function plume(shot: Shot, age: number, wind: { x: number; y: number }, index: number) {
  const { muzzle: m, aim } = shot
  const a = Math.atan2(aim.y - m.y, aim.x - m.x) + shot.lateral
  const k = index * 2.4 + shot.tick
  const travel = (1 - Math.exp(-age * 8)) * (0.16 + index * 0.075)
  const swirl = Math.sqrt(age) * 0.155
  return {
    x: m.x + Math.cos(a) * travel + Math.sin(k) * swirl + wind.x * age * 0.45,
    y: m.y + Math.sin(a) * travel + Math.cos(k) * swirl + wind.y * age * 0.45,
    z: m.z + age * (0.72 + 0.051 * index) + swirl * Math.cos(2 * k),
    radius: 0.073 + age * 0.46,
    alpha: 0.32 * clamp(1 - age / 1.38, 0, 1) ** 1.4,
  }
}

export function gunSmoke(g: Ctx, b: Battle, shown: Unit[], time: number, view?: OrbitView) {
  const project = view?.project ?? ((x: number, y: number, z: number) => ({ x, y: ((y - z) * 5) / 7 }))
  const wind = winds[b.environment?.wind ?? 'Calm']
  const night = 1 - (b.environment?.ambient(time) ?? 1)
  let exposure = 0
  g.save()
  for (const u of shown) {
    for (let i = u.shotLog.length - 1; i >= 0; i--) {
      const shot = u.shotLog[i],
        age = time - shot.tick / hz
      if (age > 1.38) break
      if (age < 0) continue
      const { muzzle: m, aim } = shot
      for (let j = 0; j < 8; j++) {
        const p = plume(shot, age, wind, j)
        const q = project(p.x, p.y, p.z)
        const hot = clamp(1 - age / 0.22, 0, 1)
        const cool = night > 0.5 ? '#8dabbc' : j % 2 ? '#cabfa5' : '#e3e4de'
        glow(g, q.x, q.y, p.radius, cool, p.alpha * (1 - hot))
        if (hot) glow(g, q.x, q.y, p.radius * 1.6, '#ffb065', p.alpha * hot)
      }
      if (age >= 0.36) continue
      const src = project(m.x, m.y, m.z)
      const life = clamp(1 - age / 0.09, 0, 1)
      const a = Math.atan2(aim.y - m.y, aim.x - m.x) + shot.lateral
      const pitch = clamp((aim.z - m.z) / Math.max(0.5, Math.hypot(aim.x - m.x, aim.y - m.y)), -1, 1)
      // The tube briefly blooms and lags behind a hot highlight. Evaluate
      // each pulse from its tape time, including overlapping automatic fire.
      const lag = Math.exp(-age * 15) * (0.42 + 0.68 * night)
      g.globalCompositeOperation = 'lighter'
      glow(g, src.x, src.y, 0.94, '#ff782e', lag * 0.49)
      g.save()
      g.translate(src.x, src.y)
      g.scale(1, 0.046)
      glow(g, 0, 0, 1.22, '#ffb668', lag * 0.49)
      g.restore()
      if (view) {
        const lens = g.getTransform()
        const onScreen =
          Math.abs(src.x) < g.canvas.width / (2 * lens.a) &&
          Math.abs(src.y) < g.canvas.height / (2 * lens.d)
        if (onScreen) exposure = Math.max(exposure, night * 0.15 * (1 - life) * (1 - age / 0.36) ** 2)
      }
      // Hot core and unburnt gas jet. The end fans into separate wisps
      // around the muzzle axis and foreshortens when seen head-on.
      if (life)
        for (let k = 0; k < 13; k++) {
          const t = k * 2.4 + shot.tick
          const f = (0.06 + k * 0.033) * (0.63 + 0.37 * life)
          const r = f * (0.05 + 0.18 * Math.sin(t * 1.7))
          const end = project(
            m.x + Math.cos(a) * f - r * Math.sin(a) * Math.sin(t),
            m.y + Math.sin(a) * f + r * Math.cos(a) * Math.sin(t),
            m.z + f * pitch + r * Math.cos(t),
          )
          glow(g, end.x, end.y, 0.05 + f * 0.26, k < 5 ? '#fff0a6' : '#ff8327', life * (1 - k / 16))
        }
      g.globalCompositeOperation = 'source-over'
    }
  }
  if (exposure) {
    g.resetTransform()
    g.fillStyle = '#07111d'
    g.globalAlpha = exposure
    g.fillRect(0, 0, g.canvas.width, g.canvas.height)
  }
  g.restore()
}

let smoke: Ctx | undefined
function smokeLayer(g: Ctx) {
  smoke ??= document.createElement('canvas').getContext('2d')!
  const canvas = smoke.canvas
  if (canvas.width !== g.canvas.width || canvas.height !== g.canvas.height) {
    canvas.width = g.canvas.width
    canvas.height = g.canvas.height
  }
  smoke.resetTransform()
  smoke.clearRect(0, 0, canvas.width, canvas.height)
  smoke.setTransform(g.getTransform())
  return smoke
}

export function orbitWeather(
  g: Ctx,
  b: Battle,
  view: OrbitView,
  u: Unit,
  floors: FloorView,
  time: number,
  width: number,
  height: number,
) {
  const env = b.environment
  if (!env) return
  g.save()
  // Composite the whole column once. Overlapping cells should thicken
  // the smoke without adding an opaque veil across the subject.
  const night = 1 - env.ambient(time)
  const fogLayer = env.smoke.size ? smokeLayer(g) : undefined
  const lights = fogLayer ? fieldLights(env, floors, time, u) : []
  for (const [k, mass] of env.smoke) {
    const p = smokePosition(k, env.legacyAir, env.bounds)
    if (!floors.onFloor(p, p.lift >= storey)) continue
    const q = view.project(
      p.x + 0.24 * Math.sin(time * 2 + k),
      p.y + 0.17 * Math.cos(time * 2 + k),
      altitude(env, p) + 0.9,
    )
    if (Math.abs(q.x) > width / 2 + 2 || Math.abs(q.y) > height / 2 + 2) continue
    const density = Math.min(0.74, mass) * clamp(0.25 + q.depth * 0.48, 0.03, 0.88)
    glow(fogLayer!, q.x, q.y, 1.95, night > 0.45 ? '#7a91a1' : '#c8c9bc', density)
    const z = altitude(env, p) + 0.9
    for (const light of lights) {
      const d2 = (light.x - p.x) ** 2 + (light.y - p.y) ** 2 + (light.z - z) ** 2
      if (d2 >= light.range ** 2) continue
      const scatter = Math.min(1, (0.42 * light.power) / (1 + d2))
      glow(fogLayer!, q.x, q.y, 1.63, '#ffbb70', density * scatter)
    }
  }
  if (fogLayer) {
    g.save()
    g.resetTransform()
    g.globalAlpha = 0.29
    g.drawImage(fogLayer.canvas, 0, 0)
    g.restore()
  }
  // Mesh depth handles the air between the lens and each surface.
  // Only scattered light from a visible fixture is added over the image.
  const air = airAt(env, u, time)
  if (night && air)
    for (const lamp of env.lights) {
      if (lamp.home) continue
      const z = altitude(env, lamp) + lampHeight
      const q = view.project(lamp.x, lamp.y, z)
      if (Math.abs(q.x) > width / 2 + 2 || Math.abs(q.y) > height / 2 + 2) continue
      if (!sight(env.boxes, env, lamp, u, lampHeight, 1.25)) continue
      g.globalCompositeOperation = 'lighter'
      // The reflector shades the air above it. Mist scatters light across
      // a wider area towards the bottom of the cone.
      const scatter = night * (air.fog * 0.095 + air.rain * 0.047)
      if (scatter)
        for (let j = 1; j <= 6; j++) {
          const d = j * 0.39
          const p = view.project(lamp.x, lamp.y, z - d)
          glow(g, p.x, p.y, 0.22 + d * 0.55, '#ffb566', scatter * (1 - j / 8))
        }
      glow(g, q.x, q.y, 0.61, '#ffc060', 0.49 * night)
      glow(g, q.x, q.y, 1.9, '#ffa04f', night * (0.09 + air.rain * 0.16 + air.fog * 0.31))
    }
  g.restore()
}
