import { reveal } from './reveal'
import { lampHeight, flashAt } from './fieldLight'
import { elevation, inside, type Point } from './arena'
import type { Environment } from './environment'
import type { FloorView } from './floors'
import { clamp, random } from './model'
import type { OrbitView } from './orbit'
import { cellSeed, rainField, rainy, reflectionSlope, wetness } from './precipitation'
import type { Unit } from './sim'

type Context = CanvasRenderingContext2D
const sy = 5 / 7
const turn = Math.PI * 2

// A broken shoreline and smaller satellite pools. Vary the footprint of a
// depression as it fills, keeping the same low point at every camera angle.
function shoreline(path: Path2D, x: number, y: number, radius: number, rng: () => number) {
  const direction = rng() * Math.PI
  const c = Math.cos(direction),
    s = Math.sin(direction)
  const ratio = 0.32 + 0.38 * rng()
  for (let j = 0; j < 3; j++) {
    const r = j ? radius * (0.08 + 0.19 * rng()) : radius
    const d = j ? radius * (0.77 + 0.63 * rng()) * (j === 1 ? -1 : 1) : 0
    const phase = rng() * turn
    for (let i = 0; i < 54; i++) {
      const a = (i * turn) / 54
      const v = r * (0.71 + 0.42 * rng() + 0.16 * Math.sin(3 * a + phase) + 0.11 * Math.cos(5 * a))
      const u = d + v * Math.cos(a),
        w = ratio * v * Math.sin(a)
      const px = x + u * c - w * s,
        py = y + u * s + w * c
      if (!i) path.moveTo(px, py)
      else path.lineTo(px, py)
    }
    path.closePath()
  }
}

export function water(
  g: Context,
  env: Environment,
  time: number,
  floors: FloorView,
  reflect: (unit: Unit, slope: Point) => void,
  view?: OrbitView,
) {
  const m = g.getTransform()
  const fade = reveal(m.a, 5, 12)
  if (!rainy(env) || !fade) return
  const bounds = {
    left: -m.e / m.a - 2,
    right: (g.canvas.width - m.e) / m.a + 2,
    top: -m.f / m.d / sy - 2,
    bottom: (g.canvas.height - m.f) / m.d / sy + 6,
  }
  const ponds = new Path2D()
  const glints = new Path2D()
  const shallows = new Path2D()
  let filled = false
  for (let i = Math.floor(bounds.left / 2); i * 2 < bounds.right; i++)
    for (let j = Math.floor(bounds.top / 2); j * 2 < bounds.bottom; j++) {
      const rng = random(cellSeed(i, j) ^ 0x5b17)
      const p = { x: (i + rng()) * 2, y: (j + rng()) * 2 }
      if (env.homes.some((h) => inside(h, p))) continue
      const amount = wetness(env, p, time)
      const depth = amount - rng() * 0.57
      if (depth <= 0) continue
      const radius = (0.48 + 0.95 * rng()) * Math.sqrt(depth)
      const x = p.x,
        y = p.y - elevation(env, p.x, p.y)
      shoreline(ponds, x, y, radius, rng)
      const a = rng() * Math.PI
      shallows.moveTo(x + radius * 0.64 * Math.cos(a), y + radius * 0.64 * Math.sin(a))
      shallows.ellipse(x, y, radius * 0.64, radius * 0.45, a, 0, turn)
      shallows.closePath()
      for (let k = 0; k < 14; k++) {
        glints.rect(x + radius * (2 * rng() - 1), y + radius * (rng() - 0.5), rng() * 0.29, 0.021)
      }
      filled = true
    }
  if (!filled) return
  g.save()
  g.scale(1, sy)
  for (const h of env.homes) {
    g.beginPath()
    g.rect(bounds.left, bounds.top - 6, bounds.right - bounds.left, bounds.bottom - bounds.top + 6)
    g.rect(h.x, h.y - (h.base ?? 0), h.w, h.d)
    g.clip('evenodd')
  }
  g.globalAlpha = fade
  g.strokeStyle = '#171c1d69'
  g.lineWidth = 0.074
  g.stroke(ponds)
  g.fillStyle = '#131e2366'
  g.fill(ponds)
  const light = env.ambient(time)
  const dark = 1 - light
  g.strokeStyle = light > 0.9 ? '#c3c9bb6e' : '#7f9da956'
  g.lineWidth = 0.018
  g.stroke(ponds)
  g.clip(ponds)
  g.lineWidth = 0.16
  g.strokeStyle = '#18150f42'
  g.stroke(ponds)
  // A more grazing view catches more sky.
  g.globalAlpha = (0.21 + 0.34 * (1 - (view?.rise ?? 0.707))) * fade
  g.fillStyle = light > 0.9 ? '#bbcecd' : '#476478'
  g.fill(ponds)
  g.globalAlpha = 1
  g.fillStyle = '#c6d9d619'
  g.fill(shallows)
  const slope = reflectionSlope(view)
  g.save()
  g.setTransform(m)
  for (const u of floors.shown) {
    if (!u.lift && !u.stair && !env.sheltered(u)) reflect(u, slope)
  }
  g.restore()
  const shine = (x: number, y: number, radius: number, alpha: number) => {
    // Ripples break the reflected lamp into a streak running towards
    // the lens. The shallow viewing angle stretches it along that axis.
    g.save()
    g.translate(x, y)
    g.rotate(view ? -Math.atan2(view.sx, view.sy) : 0)
    const stretch = 1 / (view?.rise ?? 0.707)
    g.scale(0.62, stretch)
    const flare = g.createRadialGradient(0, 0, 0, 0, 0, radius)
    flare.addColorStop(0, '#fff1a7')
    flare.addColorStop(0.32, '#ffb45c9c')
    flare.addColorStop(1, '#ff804000')
    g.globalAlpha = clamp(alpha, 0, 1) * fade
    g.fillStyle = flare
    g.fillRect(-radius, -radius, 2 * radius, 2 * radius)
    g.fillStyle = '#ffe5a9'
    for (let i = -12; i <= 12; i++) {
      const t = time * 5 + i * 7.4
      const w = (0.11 + 0.37 * Math.cos(t) ** 2) * radius
      const v = i / 12
      g.globalAlpha = (1 - v * v) * alpha * fade
      g.fillRect(-w / 2 + 0.12 * Math.sin(t), v * radius, w, 0.045 / stretch)
    }
    g.restore()
  }
  for (const lamp of env.lights) {
    if (lamp.home || light > 0.9) continue
    shine(
      lamp.x + slope.x * lampHeight,
      lamp.y - elevation(env, lamp.x, lamp.y) + slope.y * lampHeight,
      1.1,
      1 - light,
    )
  }
  for (const u of floors.shown) {
    const muzzle = u.shotLog.at(-1)?.muzzle
    const energy = flashAt(u, time)
    if (!muzzle || u.lift || !energy || env.sheltered(u)) continue
    const ground = elevation(env, muzzle.x, muzzle.y)
    const height = muzzle.z - ground
    shine(muzzle.x + height * slope.x, muzzle.y - ground + height * slope.y, 0.9, energy)
  }
  g.globalAlpha = (1 - dark * 0.47) * fade
  g.fillStyle = '#eefffe54'
  g.fill(glints)
  g.strokeStyle = '#e2f4f5'
  g.lineWidth = 0.028
  rainField(
    env,
    time,
    bounds,
    ({ x, y, z, age }) => {
      if (age < 0) return
      g.globalAlpha = (1 - age / 0.42) * (0.77 - 0.26 * dark) * fade
      g.beginPath()
      g.arc(x, y - z, 0.014 + age * 0.48, 0, turn)
      g.stroke()
    },
    true,
  )
  g.restore()
}
