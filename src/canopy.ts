import { elevation, foundation, type Box, type Point } from './arena'
import { clamp, random } from './model'
import type { Environment } from './environment'
import { reveal } from './reveal'
import { winds } from './weather'

// A branch and its projected shade use the same tape-clock gust.
export function boughs(box: Box, env: Environment | number, time: number) {
  const x = box.x + box.w / 2,
    y = box.y + box.d / 2
  const top = foundation(env, box) + box.h
  const wind = winds[typeof env === 'number' ? 'Calm' : env.wind]
  const rng = random(Math.floor(x * 164 + y * 359))
  const gust = Math.sin(time * 1.73 + x * 0.4 + y * 0.14)
  return Array.from({ length: 12 }, (_, i) => {
    const a = i * 2.4
    const r = 0.52 + rng() * 0.56
    const sway = 0.095 * gust + 0.037 * Math.sin(3 * time + 2 * x + a)
    const dx = Math.cos(a) * r + wind.x * sway,
      dy = Math.sin(a) * r + wind.y * sway
    const z = top + rng() * 1.1 - 0.14
    return {
      x: x + dx,
      y: y + dy,
      z,
      length: Math.hypot(dx, dy),
      angle: Math.atan2(dy, dx),
      size: 1.04 + rng() * 0.55,
      i,
    }
  })
}

let shadow: HTMLCanvasElement | undefined
function leafShade() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const rng = random(6221)
  const shade = g.createRadialGradient(64, 64, 0, 64, 64, 62)
  shade.addColorStop(0, '#090d08a3')
  shade.addColorStop(1, '#090d0800')
  g.fillStyle = shade
  g.fillRect(0, 0, 128, 128)
  g.fillStyle = '#0f120d65'
  for (let i = 0; i < 144; i++) {
    const a = i * 2.4,
      r = rng() ** 0.6 * 55
    g.beginPath()
    g.ellipse(
      64 + Math.cos(a) * r,
      64 + Math.sin(a) * r,
      3 + rng() * 10,
      2 + rng() * 4,
      a,
      0,
      Math.PI * 2,
    )
    g.fill()
  }
  return c
}

export function treeShadows(g: CanvasRenderingContext2D, env: Environment, time: number) {
  const m = g.getTransform()
  const fade = reveal(m.a, 5, 12)
  if (!fade) return
  g.save()
  g.scale(1, 5 / 7)
  for (const box of env.boxes) {
    if (box.kind !== 'tree') continue
    const sx = box.x * m.a + m.e,
      sy = ((box.y * 5) / 7) * m.d + m.f
    if (
      sx < -4 * m.a ||
      sx > g.canvas.width + 9 * m.a ||
      sy < -4 * m.a ||
      sy > g.canvas.height + 9 * m.a
    )
      continue
    for (const p of boughs(box, env, time)) {
      const h = p.z - elevation(env, p.x, p.y)
      const x = p.x - h * 0.75,
        y = p.y - h * 0.36
      const d = p.size * 1.37
      g.globalAlpha = 0.37 * env.ambient(time) * fade
      g.drawImage((shadow ??= leafShade()), x - d / 2, y - elevation(env, x, y) - d / 2, d, d)
    }
  }
  g.restore()
}

// In orbit the terrain is prelit, so sample the same canopy for figures
// crossing the pools of shade. Do not feed this into combat visibility.
export function canopyLight(env: Environment, p: Point, time: number) {
  let cover = 0
  for (const box of env.boxes) {
    if (box.kind !== 'tree' || Math.abs(box.x - p.x) > 8 || Math.abs(box.y - p.y) > 6) continue
    for (const q of boughs(box, env, time)) {
      const h = q.z - elevation(env, p.x, p.y) - (p.lift ?? 0) - 1
      if (h <= 0) continue
      const d = Math.hypot(q.x - h * 0.75 - p.x, q.y - h * 0.36 - p.y)
      cover += clamp(1 - d / q.size, 0, 1)
    }
  }
  return 1 - clamp(cover * 0.135, 0, 0.4) * env.ambient(time)
}
