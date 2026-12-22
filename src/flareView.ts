import { elevation, inside, storey, type Terrain, type Point } from './arena'
import type { Environment } from './environment'
import type { FloorView } from './floors'
import { flareAge, flareAt, flareLight, ignition, radius } from './flare'
import { winds } from './weather'

type Ctx = CanvasRenderingContext2D
// Undo the battlefield's height offset. The targeting reticle and the
// projected pool of light use the same terrain as walking and vision.
export function groundPoint(map: Terrain, x: number, row: number) {
  let y = row
  for (let i = 0; i < 9; i++) {
    const next = row + elevation(map, x, y)
    if (Math.abs(next - y) < 0.01) break
    y = next
  }
  return { x, y }
}
export function projectedRow(map: Terrain, p: Point) {
  return p.y - elevation(map, p.x, p.y)
}

const textures = new WeakMap<Environment, { canvas: HTMLCanvasElement; stamp: string }>()

// Sample the same shadow rays as the simulation on a one-metre grid.
// Only the picture is cached. Sight checks use the exact position and time.
export function illuminateGround(g: Ctx, env: Environment, time: number, floors?: FloorView) {
  const flare = env.flare
  if (!flare) return
  const source = flareAt(flare, env.wind, time)
  if (!source) return
  const grid = env.bounds
  let texture = textures.get(env)
  if (!texture) {
    const canvas = document.createElement('canvas')
    canvas.width = grid.width
    canvas.height = grid.height
    texture = { canvas, stamp: '' }
    textures.set(env, texture)
  }
  const upper = env.homes.filter((home) => floors?.above.has(home))
  const stamp = [Math.floor(time * 8), env.boxes.length, ...upper.map((h) => env.homes.indexOf(h))].join(
    '/',
  )
  if (texture.stamp !== stamp) {
    const ctx = texture.canvas.getContext('2d')!
    const pixels = ctx.createImageData(grid.width, grid.height)
    const left = Math.max(grid.left, Math.floor(source.x - radius))
    const top = Math.max(grid.top, Math.floor(source.y - radius - 4))
    for (let row = top; row < Math.min(grid.bottom, source.y + radius); row++) {
      for (let col = left; col < Math.min(grid.right, source.x + radius); col++) {
        const p: Point = groundPoint(env, col + 0.5, row + 0.5)
        for (const home of upper) {
          const above = { x: p.x, y: row + 0.5 + home.base! + storey }
          if (inside(home, above)) {
            p.lift = storey
            p.y = above.y
            break
          }
        }
        const light = flareLight(env, p, source)
        if (!light) continue
        const i = ((row - grid.top) * grid.width + col - grid.left) * 4
        pixels.data[i] = 255
        pixels.data[i + 1] = 230
        pixels.data[i + 2] = 174
        pixels.data[i + 3] = light * 190
      }
    }
    ctx.putImageData(pixels, 0, 0)
    texture.stamp = stamp
  }
  g.save()
  g.globalAlpha = 1 - env.ambient(time)
  g.imageSmoothingEnabled = true
  g.drawImage(texture.canvas, grid.left, grid.top)
  g.restore()
}

// Draw the bright canopy above its ground projection. A small cross on
// the surface marks the moving centre, independent of unit visibility.
export function flareMarker(g: Ctx, env: Environment, scale: number) {
  const f = env.flare
  if (!f) return
  const age = flareAge(f, env.time)
  const source = flareAt(f, env.wind, env.time)
  if (!source && age >= ignition) return
  const p = source ?? f
  const sy = 5 / 7
  const ground = projectedRow(env, p) * sy
  g.save()
  g.translate(p.x, ground)
  g.scale(1 / scale, 1 / scale)
  g.lineWidth = 1.5
  g.strokeStyle = '#ffda80'
  g.shadowColor = '#080d11'
  g.shadowBlur = 3
  g.beginPath()
  g.arc(0, 0, source ? 6 : 8 + 7 * (1 - age / ignition), 0, Math.PI * 2)
  g.moveTo(-10, 0)
  g.lineTo(10, 0)
  g.moveTo(0, -10)
  g.lineTo(0, 10)
  g.stroke()
  if (source) {
    const y = ((source.y - source.altitude) * sy - ground) * scale
    g.globalAlpha = source.power
    g.setLineDash([2, 5])
    g.beginPath()
    g.moveTo(0, -12)
    g.lineTo(0, y + 6)
    g.stroke()
    g.setLineDash([])
    g.translate(0, y)
    g.shadowBlur = 0
    const light = g.createRadialGradient(0, 0, 1, 0, 0, 26)
    light.addColorStop(0, '#fffde9')
    light.addColorStop(0.22, '#ffce7bba')
    light.addColorStop(1, '#ffaf2b00')
    g.fillStyle = light
    g.fillRect(-26, -26, 52, 52)
    const wind = winds[env.wind]
    g.lineWidth = 1
    for (let i = 0; i < 8; i++) {
      const t = (age * 1.8 + i / 8) % 1
      g.globalAlpha = source.power * (1 - t)
      g.fillStyle = '#fff9b6'
      g.fillRect((4 * Math.sin(37 * i) + wind.x * 6) * t, (14 + 4 * wind.y) * t, 1.5, 2.5)
    }
    g.globalAlpha = source.power
    g.strokeStyle = '#fff4d0'
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(-7, -12)
    g.quadraticCurveTo(0, -20, 7, -12)
    g.closePath()
    g.moveTo(-7, -12)
    g.lineTo(7, -12)
    g.stroke()
  }
  g.restore()
}
