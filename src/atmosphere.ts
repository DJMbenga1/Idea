import { paintFace, paintCoping } from './coverFaces'
import { doorLeaves } from './doorMotion'
import { flashAt } from './fieldLight'
import { risers } from './animation'
import { illuminateGround } from './flareView'
import { altitude, elevation, foundation, inside, storey, type Box } from './arena'
import { original } from './bounds'
import { smokePosition, type Environment } from './environment'
import { intensity, winds, frontPosition } from './weather'
import { random } from './model'
import type { Unit } from './sim'
import type { FloorView } from './floors'

type Ctx = CanvasRenderingContext2D
const sy = 5 / 7
// Background detail is painted once per map. The same clumps generate
// the density grid used by movement and perception.
export function undergrowth(g: Ctx, env: Environment) {
  const rand = random(4312)
  for (const p of env.brush) {
    const r = p.radius
    g.save()
    g.translate(p.x, (p.y - elevation(env, p.x, p.y)) * sy)
    g.scale(1, sy)
    const shadow = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.4)
    shadow.addColorStop(0, '#14220be8')
    shadow.addColorStop(1, '#19211600')
    g.fillStyle = shadow
    g.fillRect(-r * 1.4, -r * 1.4, r * 2.8, r * 2.8)
    for (let i = 0; i < 45; i++) {
      const a = rand() * Math.PI * 2,
        d = r * Math.sqrt(rand()),
        x = d * Math.cos(a),
        y = d * Math.sin(a)
      const w = 0.12 + rand() * 0.49,
        h = w * (1.1 + rand())
      g.fillStyle = '#182716b0'
      g.beginPath()
      g.ellipse(x, y, w, h, a, 0, Math.PI * 2)
      g.fill()
      for (let j = 0; j < 6; j++) {
        g.fillStyle = ['#495334', '#79804b', '#62703c', '#949452', '#35492d'][Math.floor(rand() * 5)]
        g.beginPath()
        g.ellipse(
          x + (rand() - 0.38) * w * 1.65,
          y + (rand() - 0.74) * h,
          w * 0.4,
          h * 0.32,
          rand() * Math.PI,
          0,
          Math.PI * 2,
        )
        g.fill()
      }
    }
    g.restore()
  }
}

export function cutaway(g: Ctx, env: Environment, floors?: FloorView, time = env.time) {
  const above = floors?.above ?? new Set<Box>()
  g.save()
  g.scale(1, sy)
  for (const { home, lower } of env.stairs) {
    const lift = (above.has(home) ? storey : 0) + home.base!
    const y = lower.y - lift - 0.74
    if (above.has(home)) {
      g.fillStyle = '#524637'
      g.fillRect(home.x, home.y - lift, home.w, home.d)
      for (let row = 0; row < home.d; row += 0.4) {
        g.fillStyle = '#ab8d6a60'
        g.fillRect(home.x, home.y - lift + row, home.w, 0.33)
      }
    }
    if (g.getTransform().a > 20) {
      // Close camera uses the same projected tread centres as the boot IK.
      const run = 2.5 / risers,
        rise = storey / risers
      const base = lower.y - home.base! - 0.74
      for (let i = 0; i < risers; i++) {
        const x = lower.x + i * run,
          top = base - (i + 0.5) * rise
        g.fillStyle = '#261f18'
        g.fillRect(x - 0.02, top - 0.015, run + 0.04, 1.54 + rise)
        g.fillStyle = '#554535'
        g.fillRect(x, top + 1.48, run, rise)
        g.fillStyle = 'hsl(34 22% ' + (40 + i * 2) + '%)'
        g.fillRect(x, top, run, 1.48)
        g.fillStyle = '#372b2170'
        for (let j = 0; j < 6; j++) g.fillRect(x + 0.02 + j * 0.036, top, 0.013, 1.48)
        g.fillStyle = '#e5c596'
        g.fillRect(x, top, 0.032, 1.48)
        g.fillRect(x, top + 1.44, run, 0.04)
      }
      continue
    }
    g.fillStyle = '#1d1813'
    g.fillRect(lower.x - 0.12, y - 0.12, 2.74, 1.72)
    for (let i = 0; i < risers; i++) {
      g.fillStyle = 'hsl(39 28% ' + (35 + (i * 45) / risers) + '%)'
      g.fillRect(lower.x + i * (2.5 / risers), y, 2 / risers, 1.48)
    }
    g.strokeStyle = '#e8cd9e'
    g.lineWidth = 0.09
    g.strokeRect(lower.x - 0.13, y - 0.13, 2.76, 1.74)
  }
  const active = (o: Pick<Box, 'x' | 'y' | 'upper'>) =>
    floors ? floors.onFloor(o, !!o.upper) : !o.upper
  for (const o of env.boxes) {
    if (!o.part || o.part === 'deck' || o.part === 'lintel' || !active(o)) continue
    const x = o.x,
      y = o.y - foundation(env.map, o)
    const door = o.part === 'door',
      sill = o.part === 'sill'
    const h = door ? 0.45 : sill ? 0.18 : 0.72
    g.fillStyle = '#17130e48'
    g.fillRect(x - 0.37, y - h - 0.31, o.w + 0.43, o.d + h + 0.36)
    g.fillStyle = '#211f19'
    g.fillRect(x - 0.06, y - h - 0.08, o.w + 0.12, o.d + h + 0.13)
    g.fillStyle = door ? '#e2a452' : sill ? '#aedce1' : o.structure?.marks.length ? '#a09378' : '#dfd2b7'
    g.fillRect(x, y - h, o.w, o.d)
    if (door || sill) {
      g.fillStyle = door ? '#d89d48' : '#e9f8ff'
      g.fillRect(x - 0.09, y - h, o.w + 0.18, 0.12)
      g.fillRect(x - 0.09, y - h + o.d - 0.12, o.w + 0.18, 0.12)
    } else {
      g.fillStyle = '#6b5b47'
      g.fillRect(x, y + o.d - h, o.w, h - 0.08)
      if (g.getTransform().a > 20) {
        g.save()
        g.translate(x, y - h)
        paintCoping(g, o, o.w, o.d)
        g.translate(0, o.d)
        paintFace(g, o, o.w, h, true, h)
        g.fillStyle = '#19140e44'
        g.fillRect(0, 0, o.w, h)
        g.restore()
      }
      g.fillStyle = '#2c211995'
      for (const mark of o.structure?.marks ?? []) {
        if (inside(o, mark, -0.001))
          g.fillRect(mark.x - 0.06, mark.y - foundation(env.map, o) - h, 0.13, 0.12)
      }
    }
  }
  for (const o of env.ruins) {
    if (!active(o)) continue
    const rand = random(Math.floor(o.x * 327 + o.y * 237))
    for (let i = 0; i < 55; i++) {
      const x = o.x - 0.4 + rand() * (o.w + 0.8),
        y = o.y - 0.4 + rand() * (o.d + 0.8) - (o.upper ? storey : 0) - elevation(env, o.x, o.y)
      const w = 0.06 + rand() * 0.4
      g.fillStyle = '#1c1816'
      g.fillRect(x - 0.06, y + 0.04, w + 0.05, 0.18)
      g.fillStyle = o.kind === 'wood' ? '#b88b58' : i % 3 ? '#b1a58c' : '#797364'
      g.fillRect(x, y, w, 0.15)
    }
  }
  for (const o of env.open) {
    if (!active(o)) continue
    for (const leaf of doorLeaves(o, true, time)) {
      g.save()
      g.translate(leaf.cx, leaf.cy - foundation(env.map, o))
      g.rotate(leaf.angle)
      g.fillStyle = '#422918'
      g.fillRect(-leaf.length / 2, -0.125, leaf.length, 0.25)
      g.fillStyle = '#dea956'
      g.fillRect(-leaf.length / 2, -0.081, leaf.length, 0.162)
      g.restore()
    }
  }
  g.restore()
}

function glow(g: Ctx, x: number, y: number, r: number, color: string, opacity: number) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r)
  grad.addColorStop(0, color)
  grad.addColorStop(1, color + '00')
  g.globalAlpha = opacity
  g.fillStyle = grad
  g.fillRect(x - r, y - r, 2 * r, 2 * r)
}

// Smoke on the field monitor is a bank of hard cells, the same grit the
// pavement and wall breaches already use. A soft disc reads as a painted wash.
function smokeCells(
  g: Ctx,
  key: number,
  cx: number,
  cy: number,
  mass: number,
  time: number,
  opacity: number,
  tint?: string,
) {
  if (opacity <= 0.02) return
  const rand = random(key * 19 + 611)
  const cell = Math.max(0.13, 1.55 / Math.max(1, g.getTransform().a))
  const count = Math.min(18, 5 + Math.round(mass * 0.55))
  const reach = 0.42 + Math.min(1.15, mass * 0.045)
  const previous = g.globalAlpha
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2
    const d = rand() ** 0.7 * reach
    const tone = tint ?? (i % 4 === 0 ? '#d8d9ce' : i % 3 === 0 ? '#a7a99f' : i % 2 ? '#74766e' : '#4e504a')
    g.globalAlpha = previous * opacity * (0.28 + rand() * 0.42)
    g.fillStyle = tone
    g.fillRect(
      cx + Math.cos(a) * d + 0.05 * Math.sin(time * 1.6 + key + i),
      cy + Math.sin(a) * d * 0.62 - rand() * 0.35,
      cell * (0.85 + rand() * 0.7),
      cell * (0.7 + rand() * 0.45),
    )
  }
  g.globalAlpha = previous
}

// The same even-odd path masks the shade and cuts shelter out of rain and fog.
function shelterPath(g: Ctx, env: Environment, home: Box, lift: number) {
  const offset = home.base! + lift
  g.rect(home.x, home.y - offset, home.w, home.d)
  if (env.legacyAir) return
  for (const strip of home.shell![0].roof!.dropped) {
    const hole = env.roofOpening(home, strip, lift)
    if (hole) g.rect(hole.x, hole.y - offset, hole.w, hole.d)
  }
}

export function lighting(g: Ctx, env: Environment, time: number, shown: Unit[], floors?: FloorView) {
  const shade = 1 - env.ambient(time)
  g.save()
  g.fillStyle = '#091c36'
  g.globalAlpha = shade * 0.96
  g.fillRect(env.bounds.left, env.bounds.top * sy, env.bounds.width, env.bounds.height * sy)
  g.scale(1, sy)
  g.globalAlpha = 0.28 * (1 - shade)
  for (const home of env.homes) {
    if (env.legacyAir && home.shell![0].roof!.dropped.size) continue
    const lift = floors?.above.has(home) ? storey : 0
    const shadow = g.createLinearGradient(home.x, 0, home.x + home.w, 0)
    shadow.addColorStop(0, '#15120a00')
    shadow.addColorStop(0.45, '#15120a')
    shadow.addColorStop(1, '#15120a00')
    g.fillStyle = shadow
    g.beginPath()
    shelterPath(g, env, home, lift)
    g.fill('evenodd')
  }
  g.globalCompositeOperation = 'screen'
  if (env.flare) illuminateGround(g, env, time, floors)
  if (shade)
    for (const p of env.lights) {
      if (p.home && !!p.lift !== !!floors?.above.has(p.home)) continue
      const y = p.y - altitude(env, p)
      g.save()
      g.beginPath()
      for (const q of env.lightOutline(p)) g.lineTo(q.x, q.y)
      g.closePath()
      g.clip()
      // Keep the grain and tyre marks in the lit pavement. A broad amber
      // fringe gives way to a smaller incandescent core under the shade.
      const gain = shade * p.strength
      glow(g, p.x, y, p.radius, '#ffa34e', gain * 0.57)
      glow(g, p.x, y, p.radius * 0.43, '#ffce7d', gain * 0.49)
      g.restore()
    }
  for (const u of shown) {
    const power = flashAt(u, time)
    const m = u.shotLog.at(-1)?.muzzle
    if (!power || !m) continue
    const floor = elevation(env, m.x, m.y) + (u.lift ?? 0)
    const height = Math.max(0, m.z - floor)
    glow(
      g,
      m.x,
      m.y - floor,
      1.3 + height,
      '#ff9d43',
      (power * (0.2 + 0.54 * shade)) / (1 + height * 0.4),
    )
  }
  g.restore()
}

export function frontLine(g: Ctx, env: Environment, time: number, scale: number) {
  const front = env.conditions.front
  if (!front) return
  const pos = frontPosition(env.wind, time - front.start)
  if (pos == null) return
  const { x, y } = winds[env.wind]
  g.save()
  g.translate(
    x ? env.bounds.left + env.bounds.width * pos : 50,
    y ? (env.bounds.top + env.bounds.height * pos) * sy : 25,
  )
  g.rotate(Math.atan2(y, x))
  const span = (x ? env.bounds.height * sy : env.bounds.width) / 2
  g.beginPath()
  g.moveTo(0, -span)
  g.lineTo(0, span)
  g.setLineDash([8 / scale, 6 / scale])
  g.strokeStyle = '#0a1a21db'
  g.lineWidth = 3.6 / scale
  g.stroke()
  g.lineWidth = 1.6 / scale
  g.strokeStyle = '#a3f2ff'
  g.stroke()
  g.setLineDash([])
  for (let d = -span + 4; d < span; d += 8) {
    g.beginPath()
    g.moveTo(3 / scale, d - 5 / scale)
    g.lineTo(9 / scale, d)
    g.lineTo(3 / scale, d + 5 / scale)
    g.stroke()
  }
  g.restore()
}

export function weather(
  g: Ctx,
  env: Environment,
  time: number,
  floors?: FloorView,
  close?: { back: Ctx; subject: Unit },
) {
  const { conditions, wind, bounds } = env
  const { left, width } = bounds,
    top = bounds.top * sy,
    height = bounds.height * sy
  const { x: wx, y: wy } = winds[wind]
  g.save()
  g.beginPath()
  g.rect(env.bounds.left, env.bounds.top * sy, env.bounds.width, env.bounds.height * sy)
  g.clip()
  if (conditions.weather !== 'Clear' || conditions.front) {
    // The projection and the local simulation share one moving gradient.
    const amount = (kind: 'Rain' | 'Fog', x: number, y: number) =>
      intensity(conditions, wind, { x, y: y / sy }, time, kind, env.bounds)
    const veil = (kind: 'Rain' | 'Fog', color: string, alpha: number) => {
      const gradient = g.createLinearGradient(
        left,
        top,
        wy ? left : left + width,
        wy ? top + height : top,
      )
      for (let i = 0; i <= 20; i++) {
        const t = i / 20
        const k = amount(kind, left + t * width, top + t * height)
        gradient.addColorStop(t, 'rgba(' + color + ',' + k * alpha + ')')
      }
      g.fillStyle = gradient
      g.fillRect(env.bounds.left, env.bounds.top * sy, env.bounds.width, env.bounds.height * sy)
    }
    g.save()
    g.beginPath()
    g.rect(env.bounds.left, env.bounds.top * sy, env.bounds.width, env.bounds.height * sy)
    g.save()
    g.scale(1, sy)
    for (const home of env.homes) shelterPath(g, env, home, floors?.above.has(home) ? storey : 0)
    g.restore()
    g.clip('evenodd')
    if (conditions.weather === 'Fog' || conditions.front?.weather === 'Fog') {
      const rand = random(7925)
      veil('Fog', '192,204,208', 0.263)
      for (let i = 0; i < 56; i++) {
        const x =
          left + ((rand() * (width + 40) + width + 40 + wx * (time % 280) * 0.5) % (width + 40)) - 20
        const y =
          top + ((rand() * (height + 6) + height + 6 + wy * (time % 112) * 0.5) % (height + 6)) - 3
        const r = 6 + rand() * 13
        const fog = amount('Fog', x, y)
        if (fog) glow(g, x, y, r, '#d8e2df', 0.18 * fog)
      }
      g.globalAlpha = 1
    }
    if (conditions.weather === 'Rain' || conditions.front?.weather === 'Rain') {
      const rand = random(7925)
      veil('Rain', '32,52,60', 0.19)
      g.lineWidth = Math.max(0.012, 0.8 / g.getTransform().a)
      g.strokeStyle = '#c5d8e383'
      g.beginPath()
      for (let i = 0; i < 620; i++) {
        const x = left + ((rand() * width + width + wx * (time % 20) * 5) % width)
        const y = top + ((rand() * height + time * (22 + wy * 5)) % height)
        const h = 0.25 + rand() * 0.8
        // Stable thinning keeps streaks coherent as the front advances.
        if ((i * 0.61803398875) % 1 >= amount('Rain', x, y)) continue
        g.moveTo(x, y)
        g.lineTo(x + 0.23 * h * wx, y + h * (1 + 0.23 * wy))
      }
      g.stroke()
    }
    g.restore()
  }
  g.scale(1, sy)
  // In a close shot part of the smoke is behind the subject. Split the
  // volume along the viewing direction, keeping the full map view intact.
  const rear = close?.back
  rear?.save()
  rear?.scale(1, sy)
  const depth = close ? close.subject.y + altitude(env, close.subject) + 1 : 0
  for (const [k, mass] of env.smoke) {
    const p = smokePosition(k, env.legacyAir, env.bounds)
    if (floors && !floors.onFloor(p, p.lift >= storey)) continue
    const { x, y } = p
    const z = altitude(env, p)
    const cx = x + 0.24 * Math.sin(time * 2 + k)
    const cy = y - z - 0.9 + 0.17 * Math.cos(time * 2 + k)
    const opacity = Math.min(0.78, mass * 1.24)
    if (rear) {
      const front = Math.max(0, Math.min(1, (y + z + 1.4 - depth) * 0.6))
      const tint = ['#9c9e91', '#c8c9bc', '#a7a99f'][k % 3]
      smokeCells(rear, k, cx, cy, mass, time, opacity * (1 - front * 0.34), tint)
      if (front) smokeCells(g, k, cx, cy, mass, time, opacity * front * 0.135, tint)
    } else smokeCells(g, k, cx, cy, mass, time, opacity)
  }
  rear?.restore()
  g.restore()
}

// Worn concrete, drainage channels, rail sleepers and faded loading marks.
// Keep these in the static landscape cache and off the combat RNG stream.
export function yard(g: Ctx, map: number, grid = original, rails?: number[]) {
  const rand = random(1384 + map)
  g.save()
  g.scale(1, sy)
  if (map === 3 && !rails) {
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 6; j++) {
        const x = 20 + 5 * i,
          y = 20 + j * 5
        if ((j === 0 || j === 5) && (i < 4 || i >= 8)) continue
        g.fillStyle = '#302f28a0'
        g.fillRect(x, y, 5, 5)
        g.fillStyle = 'hsla(46 7% ' + (42 + rand() * 17) + '% / 0.69)'
        g.fillRect(x + 0.05, y + 0.05, 4.89, 4.89)
        for (let k = 0; k < 72; k++) {
          g.fillStyle = rand() > 0.6 ? '#f9ebda25' : '#25241a34'
          g.fillRect(x + rand() * 5, y + rand() * 5, rand() * 0.35, rand() * 0.13)
        }
        if (rand() < 0.23) glow(g, x + rand() * 5, y + rand() * 5, 1 + rand() * 3, '#28251b', 0.75)
        g.globalAlpha = 1
      }
    for (const x of [21, 63]) {
      for (const y of [26, 43]) {
        g.fillStyle = '#2a261e90'
        g.fillRect(x, y, 16, 1.1)
        for (let k = 0; k < 12; k++) {
          g.fillStyle = '#f7d488ba'
          const a = x + k * 1.29
          g.beginPath()
          g.moveTo(a, y)
          g.lineTo(a + 0.56, y)
          g.lineTo(a + 1.25, y + 1.1)
          g.lineTo(a + 0.69, y + 1.1)
          g.fill()
        }
      }
      for (const y of [32, 37]) {
        g.fillStyle = '#fae1a0a8'
        g.fillRect(x, y, 16, 0.18)
      }
    }
  }
  for (const y of rails ?? (map === 1 ? [9, 28, 42, 61] : [6, 64])) {
    g.fillStyle = '#28251990'
    g.fillRect(grid.left, y - 1.45, grid.width, 2.9)
    for (let i = grid.left; i < grid.right; i++) {
      g.fillStyle = '#1d1b15'
      g.fillRect(i, y - 1.19, 0.39, 2.43)
      g.fillStyle = rand() > 0.5 ? '#756453' : '#594e3f'
      g.fillRect(i + 0.08, y - 1.19, 0.31, 2.31)
    }
    for (const side of [-1, 1]) {
      g.fillStyle = '#171612'
      g.fillRect(grid.left, y + side * 0.74, grid.width, 0.28)
      g.fillStyle = '#bcb4a0'
      g.fillRect(grid.left, y + side * 0.74, grid.width, 0.12)
    }
  }
  g.restore()
}
