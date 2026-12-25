import { original } from './bounds'
import { wornYard } from './millYard'
import type { FloorView } from './floors'
import { random } from './model'
import { reveal } from './reveal'
import type { Environment } from './environment'
import { elevation } from './arena'
import type { Battle } from './sim'

type Context = CanvasRenderingContext2D
let tiles: ReturnType<typeof gravelTile> | undefined
// Paint a second, metre-scale layer once. Gravel, dry grass and grit have
// a fixed world origin so panning, rewinding and zooming never re-roll it.
function gravelTile() {
  const tile = document.createElement('canvas')
  tile.width = 1024
  tile.height = 768
  const g = tile.getContext('2d')!
  const rng = random(847966)
  for (let i = 0; i < 46000; i++) {
    const x = rng() * tile.width,
      y = rng() * tile.height
    g.fillStyle = i % 3 ? '#ffdfab38' : '#1c140b6a'
    g.fillRect(x, y, 0.5 + rng() * 2, 0.5 + rng())
  }
  const dust = document.createElement('canvas')
  dust.width = tile.width
  dust.height = tile.height
  dust.getContext('2d')!.drawImage(tile, 0, 0)
  g.clearRect(0, 0, tile.width, tile.height)
  for (let i = 0; i < 87; i++) {
    const x = rng() * tile.width,
      y = rng() * tile.height
    for (let k = 0; k < 10; k++) {
      const a = rng() * Math.PI * 2,
        d = rng() * 65
      const px = x + d * Math.cos(a),
        py = y + d * Math.sin(a)
      const r = 0.7 + rng() ** 3 * 4
      for (const [h, color] of [
        [-1, '#160d0899'],
        [0, '#857661ad'],
        [0.52, '#cbba9178'],
      ] as const) {
        g.fillStyle = color
        g.beginPath()
        g.ellipse(
          px + h * r * 0.67,
          py - h * r * 0.26,
          r * (1 - h * 0.65),
          r * (0.61 - h * 0.44),
          a * 0.12,
          0,
          Math.PI * 2,
        )
        g.fill()
      }
    }
    if (i % 3) continue
    for (let k = 0; k < 19; k++) {
      const px = x + rng() * 43,
        py = y + rng() * 18
      const tip = px + rng() * 22 - 10
      const height = 3 + rng() * 15
      g.fillStyle = k % 3 ? '#a0a05299' : '#565524d9'
      g.beginPath()
      g.moveTo(px - 1.5, py)
      g.lineTo(tip, py - height)
      g.lineTo(px + 1, py)
      g.fill()
    }
  }
  // Broad patches of weathered leaves and twigs in the mountain pass.
  // Both ground projections sample them in the same world coordinates.
  const litter = document.createElement('canvas')
  litter.width = 1024
  litter.height = 768
  const floor = litter.getContext('2d')!
  for (let i = 0; i < 80; i++) {
    const cx = rng() * 1024,
      cy = rng() * 768
    for (let k = 0; k < 23; k++) {
      const a = rng() * Math.PI * 2
      const d = 12 + rng() ** 2 * 101
      const x = cx + Math.cos(a) * d,
        y = cy + Math.sin(a) * d
      const len = 4 + 9 * rng()
      const tilt = rng() * Math.PI
      floor.fillStyle = '#180e04b0'
      floor.beginPath()
      floor.ellipse(x - 1.4, y - 1, len, 0.46 * len, tilt, 0, Math.PI * 2)
      floor.fill()
      floor.fillStyle = ['#ae8042', '#e0b771', '#784229', '#965228', '#a99358'][k % 5]
      floor.beginPath()
      floor.ellipse(x, y, len, 0.38 * len, tilt, 0, Math.PI * 2)
      floor.fill()
      floor.strokeStyle = '#3d220ccc'
      floor.lineWidth = k === 0 ? 4 : 1.6
      floor.beginPath()
      floor.moveTo(x, y)
      const branch = k === 0 ? 7 : 1.3
      floor.lineTo(x + branch * len * Math.cos(tilt), y + branch * len * Math.sin(tilt))
      floor.stroke()
    }
  }
  return { gravel: tile, dust, litter }
}
// Feed pixels per metre at which gravel and grass start to show.
export const surfaceFrom = 10
export function surfaceDetail(g: Context, map: number, env?: Environment) {
  const grid = env?.bounds ?? original
  const { gravel, dust, litter } = (tiles ??= gravelTile())
  const near = g.getTransform().a
  const pattern = g.createPattern(gravel, 'repeat')!
  pattern.setTransform(new DOMMatrix().scale(0.0057, 0.0057))
  g.save()
  const grit = g.createPattern(dust, 'repeat')!
  grit.setTransform(new DOMMatrix().scale(0.0057, 0.0057))
  g.fillStyle = grit
  g.globalAlpha = Math.min(0.8, (near - surfaceFrom) / 90 + 0.12 * reveal(near, surfaceFrom, 30))
  g.fillRect(grid.left, (grid.top * 5) / 7, grid.width, (grid.height * 5) / 7)
  // Don't grow grass through the raised floors or the paved mill yard.
  const exclude = (x: number, y: number, w: number, d: number) => {
    g.beginPath()
    g.rect(grid.left, (grid.top * 5) / 7, grid.width, (grid.height * 5) / 7)
    g.rect(x, (y * 5) / 7, w, (d * 5) / 7)
    g.clip('evenodd')
  }
  if (map === 3 && !env?.site) {
    if (env) {
      wornYard(g)
      exclude(20, 25, 60, 20)
      exclude(40, 20, 20, 30)
    } else exclude(40, 26.5, 20, 17)
  }
  for (const h of env?.homes ?? []) exclude(h.x, h.y - (h.base ?? 0), h.w, h.d)
  if (map === 2) {
    const leaves = g.createPattern(litter, 'repeat')!
    leaves.setTransform(new DOMMatrix().scale(0.009, 0.0064))
    g.fillStyle = leaves
    g.save()
    g.globalAlpha = 0.78 * reveal(near, surfaceFrom, 56)
    g.fillRect(grid.left, (grid.top * 5) / 7, grid.width, (grid.height * 5) / 7)
    g.restore()
  }
  g.fillStyle = pattern
  g.globalAlpha *= 0.75
  g.fillRect(grid.left, (grid.top * 5) / 7, grid.width, (grid.height * 5) / 7)
  g.restore()
}

export function groundDamage(g: Context, b: Battle, includeLive: boolean, floors: FloorView) {
  const mark = (x: number, y: number, angle: number) => {
    if (!floors.onFloor({ x, y })) return
    const rng = random(Math.round(x * 131 + y * 977))
    g.save()
    g.translate(x, ((y - elevation(b.terrain, x, y)) * 5) / 7)
    g.scale(1, 5 / 7)
    g.rotate(angle)
    for (let i = 0; i < 12; i++) {
      const r = rng() * 0.017 + 0.004
      g.fillStyle = i % 2 ? '#28190ec0' : '#e2c28c8b'
      g.fillRect(rng() * 0.29 - 0.07, (rng() - 0.5) * 0.28, r * 1.5, r)
    }
    for (const [x, y, r, color] of [
      [0, 0, 0.099, '#2d1f146b'],
      [0.01, 0.012, 0.064, '#bc9869b8'],
      [0, 0, 0.053, '#211913'],
    ] as const) {
      g.fillStyle = color
      g.beginPath()
      g.ellipse(x, y, r * 1.2, r * 0.72, 0, 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
  }
  for (const d of b.plan.sector?.divots ?? []) mark(...d)
  if (includeLive) for (const e of b.effects) if (e.ground) mark(e.x, e.y, e.angle)
}
