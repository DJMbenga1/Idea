import { altitude, storey } from './arena'
import type { Shot } from './ballistics'
import { smokePosition } from './environment'
import type { FloorView } from './floors'
import { clamp, random } from './model'
import type { OrbitView } from './orbit'
import { hz, type Battle, type Unit } from './sim'
import { winds, intensity } from './weather'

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
        glow(g, q.x, q.y, p.radius, j % 2 ? '#d0c5aa' : '#e3e4de', p.alpha)
      }
      if (age >= 0.085) continue
      const life = 1 - age / 0.085
      const src = project(m.x, m.y, m.z)
      const a = Math.atan2(aim.y - m.y, aim.x - m.x) + shot.lateral
      g.globalCompositeOperation = 'lighter'
      glow(g, src.x, src.y, 0.63, '#ff9448', life * 0.68)
      for (let k = 0; k < 6; k++) {
        const f = k === 0 ? 0.37 : 0.12
        const r = k === 0 ? 0 : 0.13
        const t = k * 2.4 + shot.tick
        const end = project(
          m.x + Math.cos(a) * f - r * Math.sin(a) * Math.sin(t),
          m.y + Math.sin(a) * f + r * Math.cos(a) * Math.sin(t),
          m.z + r * Math.cos(t),
        )
        g.lineWidth = k === 0 ? 0.064 : 0.034
        g.globalAlpha = life
        g.strokeStyle = k === 0 ? '#fff9cf' : '#ffad46'
        g.beginPath()
        g.moveTo(src.x, src.y)
        g.lineTo(end.x, end.y)
        g.stroke()
      }
      g.globalCompositeOperation = 'source-over'
    }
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
  const fogLayer = env.smoke.size ? smokeLayer(g) : undefined
  for (const [k, mass] of env.smoke) {
    const p = smokePosition(k, env.legacyAir)
    if (!floors.onFloor(p, p.lift >= storey)) continue
    const q = view.project(
      p.x + 0.24 * Math.sin(time * 2 + k),
      p.y + 0.17 * Math.cos(time * 2 + k),
      altitude(env, p) + 0.9,
    )
    if (Math.abs(q.x) > width / 2 + 2 || Math.abs(q.y) > height / 2 + 2) continue
    glow(
      fogLayer!,
      q.x,
      q.y,
      1.95,
      '#c8c9bc',
      Math.min(0.74, mass) * clamp(0.25 + q.depth * 0.48, 0.03, 0.88),
    )
  }
  if (fogLayer) {
    g.save()
    g.resetTransform()
    g.globalAlpha = 0.29
    g.drawImage(fogLayer.canvas, 0, 0)
    g.restore()
  }
  const sheltered = env.sheltered(u)
  const rain = sheltered ? 0 : env.rain(u)
  const fog = sheltered ? 0 : intensity(env.conditions, env.wind, u, time, 'Fog')
  if (fog || rain) {
    g.globalAlpha = 1
    g.fillStyle = 'rgba(198,204,196,' + fog * 0.31 + ')'
    g.fillRect(-width / 2, -height / 2, width, height)
    g.fillStyle = 'rgba(34,61,79,' + rain * 0.18 + ')'
    g.fillRect(-width / 2, -height / 2, width, height)
  }
  if (rain > 0) {
    const rng = random(7925)
    const wind = winds[env.wind]
    const dx = 0.23 * (wind.x * view.sy - wind.y * view.sx)
    const dy = view.run + 0.23 * (wind.x * view.sx + wind.y * view.sy) * view.rise
    g.beginPath()
    for (let i = 0; i < rain * 99; i++) {
      const len = rng() * 0.18 + 0.04
      const x = ((((rng() + time * dx * 4) % 1) + 1) % 1) * width - width / 2
      const y = ((rng() + time * dy * (3 + len * 5)) % 1) * height - height / 2
      g.moveTo(x, y)
      g.lineTo(x + dx * len, y + dy * len)
    }
    g.strokeStyle = '#d7e1e953'
    g.lineWidth = 0.85 / g.getTransform().a
    g.stroke()
  }
  g.restore()
}
