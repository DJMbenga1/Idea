import { pools, poolSize, seepage, releases } from './trauma'
import { gait } from './animation'
import { elevation, inside, type Point } from './arena'
import { clamp } from './model'
import { reveal } from './reveal'
import type { Battle, Unit } from './sim'

type Transfer = { amount: number; time: number; source: number }
const soles = new WeakMap<Unit, (Transfer | undefined)[]>()
type Print = Point & {
  transfer?: Transfer
  time: number
  wet: number
  angle: number
  foot: number
  side: number
}
const marks = new WeakMap<Battle, Print[]>()
export function bootprints(b: Battle): readonly Print[] {
  return marks.get(b) ?? []
}

// A strike is a crossing of a half-cycle, irrespective of render frequency.
// The sole lands half its ground contact ahead of the root.
export function footfall(b: Battle, u: Unit, step: number) {
  const env = b.environment
  if (!env || u.stair || u.lift || u.stance === 'Prone') return
  const { cycle, phase, duty, width } = gait(u)
  const index = Math.floor(2 * phase)
  if (Math.floor(2 * (phase - step / cycle)) === index) return
  const foot = index % 2 ? -1 : 1
  const advance = cycle * (duty / 2 - phase + index / 2)
  const x = u.x + advance * Math.cos(u.heading) - width * foot * Math.sin(u.face)
  const y = u.y + advance * Math.sin(u.heading) + width * foot * Math.cos(u.face)
  if (env.homes.some((box) => inside(box, { x, y }))) return
  const wet = env.rain({ x, y })
  // Keep each tread separate. A wet right sole leaves its next mark
  // one full stride later. Dried stains on a return deployment do not transfer.
  const pair = soles.get(u) ?? []
  const indexFoot = foot === 1 ? 1 : 0
  const last = pair[indexFoot]
  let transfer: Transfer | undefined
  if (last) {
    const amount = last.amount * (0.69 - 0.25 * wet) * Math.exp(-(b.time - last.time) * 0.24)
    if (amount > 0.08) transfer = { source: last.source, amount, time: b.time }
  }
  const pickUp = (p: Point, r: number, start: number, side: number) => {
    if (p.lift || Math.abs(p.x - x) > r || Math.hypot(x - p.x, y - p.y) > r) return
    const amount = clamp(1 - (b.time - start) / (35 - 20 * wet), 0, 1)
    if (amount > Math.max(0.08, transfer?.amount ?? 0)) transfer = { amount, time: b.time, source: side }
  }
  for (const p of pools(b)) pickUp(p, poolSize(p, b.time), p.until ?? p.time, p.side)
  for (const p of releases(b)) {
    const stain = seepage(b, p, b.time)
    if (stain) pickUp(stain, stain.radius, p.time, p.side)
  }
  pair[indexFoot] = transfer
  soles.set(u, pair)
  const list = marks.get(b) ?? []
  list.push({ transfer, x, y, time: b.time, wet, angle: u.face + 0.1 * foot, foot, side: u.side })
  while (list.length > 480 || b.time - list[0].time > 24) list.shift()
  marks.set(b, list)
}

export function printLayer(
  g: CanvasRenderingContext2D,
  b: Battle,
  time: number,
  observer?: Unit,
  gore = false,
  orbit = false,
) {
  const sy = 5 / 7
  const matrix = g.getTransform()
  const fade = reveal(matrix.a, 6, 16)
  if (!fade) return
  g.save()
  for (const p of bootprints(b)) {
    const age = time - p.time
    const red =
      gore && p.transfer && (!observer || p.transfer.source === observer.side) ? p.transfer.amount : 0
    const life = red ? 24 - p.wet * 14 : 5 + p.wet * 6
    if (age < 0 || age > life || (observer && p.side !== observer.side)) continue
    const py = (p.y - elevation(b.terrain, p.x, p.y)) * sy
    const x = matrix.a * p.x + matrix.e,
      y = matrix.d * py + matrix.f
    if (x < -30 || x > g.canvas.width + 30 || y < -30 || y > g.canvas.height + 30) continue
    g.save()
    g.translate(p.x, py)
    g.scale(1, sy)
    g.rotate(p.angle)
    g.globalAlpha = (red ? 0.18 + red * 0.8 : 0.22 + 0.23 * p.wet) * clamp(1 - age / life, 0, 1) * fade
    g.fillStyle = red ? '#650909' : '#1f1c10'
    if (red) {
      g.fillRect(-0.053, -0.04, 0.095, red * 0.055)
      g.fillRect(0.027, -0.047, 0.115, red * 0.099)
    }
    g.fillRect(-0.085, -0.052, 0.074, 0.104)
    for (let i = 0; i < 5; i++)
      g.fillRect(0.03 + i * 0.032, -0.063 + 0.002 * i, 0.021, 0.128 - 0.004 * i)
    if (age < 0.26 && p.wet > 0.1) {
      g.globalAlpha = (1 - age / 0.26) * p.wet * 0.78 * fade
      g.strokeStyle = '#d1d9c6'
      g.lineWidth = 0.014
      g.beginPath()
      g.ellipse(0.04, 0, 0.11 + age * 0.6, 0.055 + age * 0.6, 0, 0, Math.PI * 2)
      g.stroke()
      g.fillStyle = '#d6dfd6'
      if (!orbit)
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
