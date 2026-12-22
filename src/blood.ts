import { altitude } from './arena'
import type { Point } from './arena'
import { winds } from './weather'
import { droplets, surfaceMark } from './spatter'
import { clamp, random } from './model'
import type { FloorView } from './floors'
import type { OrbitView } from './orbit'
import type { Battle, Unit } from './sim'
import { flightAt, pools, poolSize, seepage, releases, sprays } from './trauma'

type Ctx = CanvasRenderingContext2D
const sy = 5 / 7
function spot(g: Ctx, c: string, x: number, y: number, r: number, h = r * sy, angle = 0) {
  g.fillStyle = c
  g.beginPath()
  g.ellipse(x, y, r, h, angle, 0, Math.PI * 2)
  g.fill()
}

export function bloodGround(
  g: Ctx,
  b: Battle,
  time: number,
  floors: FloorView,
  observer?: Unit,
  orbit = false,
) {
  g.save()
  const matrix = g.getTransform()
  const visible = (x: number, py: number, pad: number) => {
    const a = x * matrix.a + matrix.e,
      b = py * matrix.d + matrix.f
    return (
      a > -pad * matrix.a &&
      b > -pad * matrix.d &&
      a < g.canvas.width + pad * matrix.a &&
      b < g.canvas.height + pad * matrix.d
    )
  }
  const y = (p: Point) => (p.y - altitude(b.terrain, p)) * sy
  const pool = (p: Point, r: number, dry: boolean) => {
    if ((orbit && p.lift) || r <= 0 || !visible(p.x, y(p), r * 1.8) || !floors.onFloor(p)) return
    const rand = random(Math.floor(p.x * 2427 + p.y * 8191))
    g.save()
    g.translate(p.x, y(p))
    g.scale(r, r * sy)
    const shade = g.createRadialGradient(0, 0, 0, 0, 0, 1.12)
    shade.addColorStop(0, dry ? '#371e17d9' : '#310206f5')
    shade.addColorStop(0.7, dry ? '#461d16ce' : '#620405f2')
    shade.addColorStop(1, dry ? '#572414ac' : '#941b10d8')
    g.beginPath()
    for (let i = 0; i < 55; i++) {
      const a = (i * Math.PI * 2) / 55
      const d = 0.84 + 0.16 * Math.cos(4 * a + p.x) + 0.08 * Math.sin(9 * a) + rand() * 0.13
      g.lineTo(d * Math.cos(a) * 1.12, d * Math.sin(a))
    }
    g.closePath()
    g.fillStyle = shade
    g.fill()
    for (let i = 0; i < 29; i++) {
      const a = rand() * Math.PI * 2,
        d = 0.78 + rand() * 0.56
      spot(
        g,
        dry ? '#48110c99' : '#790809bc',
        Math.cos(a) * d,
        Math.sin(a) * d,
        0.019 + rand() ** 3 * 0.116,
      )
    }
    if (!dry) spot(g, '#d3715d85', -0.61, 0.32, 0.14, 0.023, -0.7)
    g.restore()
  }
  for (const [x, y0, lift, size] of b.plan.sector?.blood ?? []) pool({ x, y: y0, lift }, size, true)
  const wetById = new Map<number, ReturnType<typeof pools>[number]>()
  for (const p of pools(b)) {
    if (p.time > time || (observer && p.side !== observer.side)) continue
    const previous = wetById.get(p.id)
    wetById.set(p.id, p)
    if (
      !(orbit && p.lift) &&
      previous &&
      previous.until === p.time &&
      Math.hypot(p.x - previous.x, p.y - previous.y) < 1 &&
      floors.onFloor(p) &&
      floors.onFloor(previous)
    ) {
      const a = previous
      const angle = Math.atan2(p.y - a.y, p.x - a.x)
      for (let n = -2; n <= 2; n++) {
        const dx = -Math.sin(angle) * 0.067 * n,
          dy = Math.cos(angle) * 0.067 * n * sy
        g.strokeStyle = n === 0 ? '#5a090bbe' : '#71100980'
        g.lineWidth = n === 0 ? 0.19 : 0.036
        g.beginPath()
        g.moveTo(a.x + dx, y(a) + dy)
        g.lineTo(p.x + dx, y(p) + dy)
        g.stroke()
      }
    }
    pool(p, poolSize(p, time), time - (p.until ?? p.time) > 48)
  }
  const drip = random(92)
  for (const p of b.drops) {
    if (!floors.onFloor(p) || (observer && p.side !== observer.side)) continue
    const r = 0.04 + drip() * 0.075
    spot(g, '#660709d9', p.x + 0.19 * drip(), y(p) + 0.12 * drip(), r)
    spot(g, '#480b09cd', p.x - 0.13, y(p) - 0.12 * drip(), r * 0.45)
  }
  for (const e of sprays(b)) {
    if (!e.blood || e.time > time || (observer && e.side !== observer.side)) continue
    for (const d of droplets(b, e)) {
      const elapsed = time - e.time - d.duration - d.delay
      if (elapsed < 0) continue
      if (d.surface) {
        if (orbit) continue
        const m = surfaceMark(d, elapsed)
        if (
          !m ||
          (m.face !== 'top' && m.face !== 'south') ||
          !b.boxes.includes(m.box) ||
          !floors.onFloor(d)
        )
          continue
        spot(g, '#630807dd', m.x, (m.y - m.z) * sy, m.rx, (m.ry + m.rz) * sy)
        continue
      }
      if ((orbit && d.lift) || !visible(d.x, y(d), 0.26) || !floors.onFloor(d)) continue
      const r = d.r * 1.8
      spot(
        g,
        d.dx > 0 ? '#6a0807d9' : '#540507cc',
        d.x,
        y(d),
        r * (1 + Math.hypot(d.dx, d.dy) * 0.21),
        r * 0.79,
        Math.atan2(d.dy * sy, d.dx),
      )
    }
  }
  for (const p of releases(b)) {
    if (p.time > time || (observer && p.side !== observer.side)) continue
    const { start, end } = flightAt(p, time)
    const a = { x: start[0], y: start[1], lift: p.lift }
    if (!floors.onFloor(a)) continue
    const height = start[2] - altitude(b.terrain, a)
    if (!(orbit && p.lift) && height < 0.25) {
      spot(
        g,
        '#160b086b',
        (a.x + end[0]) / 2,
        y(a) + ((end[1] - a.y) * sy) / 2,
        0.26,
        0.113,
        Math.atan2((end[1] - a.y) * sy, end[0] - a.x),
      )
    }
    const stain = seepage(b, p, time)
    if (stain) pool(stain, stain.radius, time - p.time > 48)
  }
  g.restore()
}

export function bloodAir(
  g: Ctx,
  b: Battle,
  time: number,
  floors: FloorView,
  observer?: Unit,
  view?: OrbitView,
) {
  const project = view?.project ?? ((x: number, y: number, z: number) => ({ x, y: (y - z) * sy }))
  g.save()
  g.lineCap = 'round'
  for (const e of sprays(b)) {
    const age = time - e.time
    if (age < 0 || age > 2.1 || (observer && observer.side !== e.side) || !floors.onFloor(e)) continue
    if (e.burn) {
      const wind = winds[b.environment?.wind ?? 'Calm']
      const rand = random(e.seed)
      for (let i = 0; i < 17; i++) {
        const t = age - rand() * 0.26
        const x = rand() - 0.5,
          rise = 0.7 + rand() * 0.53
        if (t < 0) continue
        const p = project(
          e.x + x * (t + 0.19) + wind.x * t * t * 0.27,
          e.y + 0.22 * t + wind.y * t * t * 0.27,
          e.z + t * rise,
        )
        const hot = t < 0.21
        g.globalAlpha = clamp((1.82 - t) * 2, 0, 1)
        spot(
          g,
          hot ? (i % 2 ? '#ffbb407c' : '#ff5a134f') : '#332e2720',
          p.x,
          p.y,
          hot ? 0.061 : 0.11 + 0.12 * t,
          0.076 + t * 0.21,
        )
      }
    }
    g.globalAlpha = 1
    if (!e.blood) continue
    if (!e.pulse && age < 0.33) {
      const rand = random(e.seed ^ 14793)
      g.globalAlpha = clamp(1 - age / 0.33, 0, 1)
      for (let i = 0; i < 9; i++) {
        const a = e.angle + (rand() - 0.5) * 1.9
        const d = (i % 4 ? 1 : -0.4) * age * rand() * 2.1 * e.strength
        const p = project(
          e.x + Math.cos(a) * d,
          e.y + Math.sin(a) * d,
          e.z + (rand() - 0.46) * age * 2.4,
        )
        const r = (0.09 + age * 1.26) * e.strength * (0.55 + rand() * 0.45)
        const mist = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
        mist.addColorStop(0, '#8c080942')
        mist.addColorStop(1, '#86100e00')
        g.fillStyle = mist
        g.fillRect(p.x - r, p.y - r, 2 * r, 2 * r)
      }
      g.globalAlpha = 1
    }
    if (view) continue
    for (const d of droplets(b, e)) {
      const t = age - d.delay
      if (t < 0 || t > d.duration) continue
      const at = (s: number) => project(e.x + d.dx * s, e.y + d.dy * s, e.z + s * (d.dz - 4.905 * s))
      const a = at(t),
        tail = at(Math.max(0, t - 0.019))
      g.strokeStyle = d.color
      g.lineWidth = d.r * 1.68
      g.beginPath()
      g.moveTo(tail.x, tail.y)
      g.lineTo(a.x, a.y)
      g.stroke()
    }
  }
  g.restore()
}
