import { altitude, elevation, inside, storey, type Point } from './arena'
import { clamp, random } from './model'
import type { FloorView } from './floors'
import type { OrbitView } from './orbit'
import type { Battle, Unit } from './sim'
import { flightAt, pools, poolSize, releases, sprays, type Spray } from './trauma'

type Ctx = CanvasRenderingContext2D
const sy = 5 / 7
type Drop = Point & {
  delay: number
  duration: number
  dx: number
  dy: number
  dz: number
  r: number
  color: string
}
const cached = new WeakMap<Spray, Drop[]>()

// Compute the arc and its landing together. Neither depends on the frame
// rate, the selected camera, or whether anybody watched the impact live.
export function droplets(b: Battle, e: Spray) {
  const saved = cached.get(e)
  if (saved) return saved
  const drops: Drop[] = []
  const rng = random(e.seed)
  if (e.blood)
    for (let i = 0; i < 24 + 84 * e.strength; i++) {
      const back = i % 4 === 1
      const a = e.angle + (back ? Math.PI : 0) + (rng() - 0.5) * (i % 3 ? 1.26 : 3.22)
      const speed = (0.48 + rng() ** 2 * 4.27) * (back ? 0.52 : 1) * e.strength
      const dx = Math.cos(a) * speed,
        dy = Math.sin(a) * speed,
        dz = (rng() * 4.52 - 1.02) * e.strength
      const delay = rng() * 0.11
      let x = e.x,
        y = e.y,
        duration = 0,
        lift = e.lift
      // Correct the landing for slopes and the edge of a second storey.
      for (let pass = 0; pass < 4; pass++) {
        const h = Math.max(0, e.z - elevation(b.terrain, x, y) - lift)
        duration = (dz + Math.sqrt(dz * dz + 19.62 * h)) / 9.81
        x = e.x + dx * duration
        y = e.y + dy * duration
        if (lift >= storey / 2 && !b.environment?.homes.some((home) => inside(home, { x, y }))) lift = 0
      }
      const tissue = e.strength > 1 && i % 13 === 0
      const r = tissue ? 0.029 : (0.006 + rng() ** 2 * 0.021) * (0.64 + e.strength * 0.46)
      const color = tissue ? (i % 2 ? '#f0b197' : '#c96356') : i % 3 ? '#ab1514' : '#690507'
      drops.push({ delay, duration, x, y, lift, dx, dy, dz, r, color })
    }
  cached.set(e, drops)
  return drops
}

function spot(g: Ctx, c: string, x: number, y: number, r: number, h = r * sy, angle = 0) {
  g.fillStyle = c
  g.beginPath()
  g.ellipse(x, y, r, h, angle, 0, Math.PI * 2)
  g.fill()
}

export function bloodGround(g: Ctx, b: Battle, time: number, floors: FloorView, observer?: Unit) {
  const y = (p: Point) => (p.y - altitude(b.terrain, p)) * sy
  const pool = (p: Point, r: number, dry: boolean) => {
    if (!floors.onFloor(p) || r <= 0) return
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
  for (const p of pools(b)) {
    if (p.time > time || (observer && p.side !== observer.side)) continue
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
      if (time < e.time + d.duration + d.delay || !floors.onFloor(d)) continue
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
    if (height < 0.25) {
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
    if (p.kind !== 'helmet' && time > p.time + 2) pool(a, 0.235, false)
  }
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
      const rand = random(e.seed)
      for (let i = 0; i < 17; i++) {
        const t = age - rand() * 0.26
        if (t < 0) continue
        const p = project(
          e.x + (rand() - 0.5) * (t + 0.19),
          e.y + 0.22 * t,
          e.z + t * (0.7 + rand() * 0.53),
        )
        const hot = t < 0.21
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
    if (!e.blood) continue
    if (age < 0.33) {
      const p = project(e.x, e.y, e.z)
      g.globalAlpha = clamp(1 - age / 0.33, 0, 1)
      spot(g, '#a1090e6e', p.x, p.y, (0.14 + age) * e.strength, (0.115 + age) * e.strength)
      g.globalAlpha = 1
    }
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
