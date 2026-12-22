import { wornYard } from './millYard'
import type { FloorView } from './floors'
import { random } from './model'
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
  return { gravel: tile, dust }
}
export function surfaceDetail(g: Context, map: number, env?: Environment) {
  const { gravel, dust } = (tiles ??= gravelTile())
  const pattern = g.createPattern(gravel, 'repeat')!
  pattern.setTransform(new DOMMatrix().scale(0.0057, 0.0057))
  g.save()
  const grit = g.createPattern(dust, 'repeat')!
  grit.setTransform(new DOMMatrix().scale(0.0057, 0.0057))
  g.fillStyle = grit
  g.globalAlpha = Math.min(0.8, (g.getTransform().a - 24) / 90)
  g.fillRect(0, 0, 100, 50)
  // Don't grow grass through the raised floors or the paved mill yard.
  const exclude = (x: number, y: number, w: number, d: number) => {
    g.beginPath()
    g.rect(0, 0, 100, 50)
    g.rect(x, (y * 5) / 7, w, (d * 5) / 7)
    g.clip('evenodd')
  }
  if (map === 3) {
    if (env) {
      wornYard(g)
      exclude(20, 25, 60, 20)
      exclude(40, 20, 20, 30)
    } else exclude(40, 26.5, 20, 17)
  }
  for (const h of env?.homes ?? []) exclude(h.x, h.y - (h.base ?? 0), h.w, h.d)
  g.fillStyle = pattern
  g.globalAlpha *= 0.75
  g.fillRect(0, 0, 100, 50)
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
