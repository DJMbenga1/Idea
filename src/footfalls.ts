import { gait } from './animation'
import { elevation, inside, type Point } from './arena'
import { clamp } from './model'
import type { Battle, Unit } from './sim'

type Print = Point & { time: number; wet: number; angle: number; foot: number; side: number }
const marks = new WeakMap<Battle, Print[]>()
export function bootprints(b: Battle): readonly Print[] {
  return marks.get(b) ?? []
}

// A strike is a crossing of a half-cycle, irrespective of render frequency.
// The sole is one quarter-stride ahead of the root at touchdown.
export function footfall(b: Battle, u: Unit, step: number) {
  const env = b.environment
  if (!env || u.stair || u.lift || u.stance === 'Prone') return
  const { cycle, phase } = gait(u)
  const index = Math.floor(2 * phase)
  if (Math.floor(2 * (phase - step / cycle)) === index) return
  const foot = index % 2 ? -1 : 1
  const advance = cycle * (0.25 - phase + index / 2)
  const x = u.x + advance * Math.cos(u.heading) - 0.135 * foot * Math.sin(u.face)
  const y = u.y + advance * Math.sin(u.heading) + 0.135 * foot * Math.cos(u.face)
  if (env.homes.some((box) => inside(box, { x, y }))) return
  const wet = env.rain({ x, y })
  const list = marks.get(b) ?? []
  list.push({ x, y, time: b.time, wet, angle: u.face + 0.1 * foot, foot, side: u.side })
  while (list.length > 240 || b.time - list[0].time > 11) list.shift()
  marks.set(b, list)
}

export function printLayer(g: CanvasRenderingContext2D, b: Battle, time: number, observer?: Unit) {
  const sy = 5 / 7
  const matrix = g.getTransform()
  g.save()
  for (const p of bootprints(b)) {
    const age = time - p.time
    if (age < 0 || age > 5 + p.wet * 6 || (observer && p.side !== observer.side)) continue
    const py = (p.y - elevation(b.terrain, p.x, p.y)) * sy
    const x = matrix.a * p.x + matrix.e,
      y = matrix.d * py + matrix.f
    if (x < -30 || x > g.canvas.width + 30 || y < -30 || y > g.canvas.height + 30) continue
    g.save()
    g.translate(p.x, py)
    g.scale(1, sy)
    g.rotate(p.angle)
    g.globalAlpha = (0.22 + 0.23 * p.wet) * clamp(1 - age / (5 + 6 * p.wet), 0, 1)
    g.fillStyle = '#1f1c10'
    g.fillRect(-0.085, -0.052, 0.074, 0.104)
    for (let i = 0; i < 5; i++)
      g.fillRect(0.03 + i * 0.032, -0.063 + 0.002 * i, 0.021, 0.128 - 0.004 * i)
    if (age < 0.26 && p.wet > 0.1) {
      g.globalAlpha = (1 - age / 0.26) * p.wet * 0.78
      g.strokeStyle = '#d1d9c6'
      g.lineWidth = 0.014
      g.beginPath()
      g.ellipse(0.04, 0, 0.11 + age * 0.6, 0.055 + age * 0.6, 0, 0, Math.PI * 2)
      g.stroke()
      g.fillStyle = '#d6dfd6'
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4 + p.foot
        const r = 0.07 + age * (0.45 + (i % 3) * 0.22)
        g.fillRect(Math.cos(a) * r, Math.sin(a) * r - age * (1.26 - 4.905 * age), 0.017, 0.027)
      }
    }
    g.restore()
  }
  g.restore()
}
