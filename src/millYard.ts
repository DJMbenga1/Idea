import { random } from './model'
import { cellSeed } from './precipitation'

type Context = CanvasRenderingContext2D
export function paved(x: number, y: number) {
  return (x >= 20 && x < 80 && y >= 25 && y < 45) || (x >= 40 && x < 60 && y >= 20 && y < 50)
}

const slabs = new Map<number, HTMLCanvasElement>()
// Keep concrete fractures and chips in the close-up layer. Only create
// slabs when they enter the camera's texture window.
function slab(i: number, j: number) {
  const seed = cellSeed(i, j)
  const cached = slabs.get(seed)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const g = canvas.getContext('2d')!
  const rng = random(seed)
  g.scale(256 / 5, 256 / 5)
  for (let k = 0; k < 4; k++) {
    const x = 5 * rng(),
      y = 5 * rng()
    const stain = g.createRadialGradient(x, y, 0, x, y, 0.36 + rng())
    stain.addColorStop(0, '#2e20185c')
    stain.addColorStop(1, '#27160900')
    g.fillStyle = stain
    g.fillRect(x - 1.4, y - 1.4, 2.8, 2.8)
    for (let j = 0; j < 15; j++) {
      const r = 0.017 + rng() ** 4 * 0.1
      g.fillStyle = '#160d0834'
      g.beginPath()
      g.ellipse(x + rng() - 0.5, y + rng() - 0.5, r, 0.6 * r, rng() * 3, 0, Math.PI * 2)
      g.fill()
    }
  }
  const cracks = new Path2D()
  function fracture(x: number, y: number, angle: number, length: number, branch = false) {
    cracks.moveTo(x, y)
    for (let k = 0; k < length; k++) {
      const a = angle + (rng() - 0.5) * 1.65
      const d = 0.063 + rng() * 0.14
      x += Math.cos(a) * d
      y += Math.sin(a) * d
      cracks.lineTo(x, y)
      if (!branch && rng() < 0.1) {
        fracture(x, y, a + 1.2, 4 + rng() * 6, true)
        cracks.moveTo(x, y)
      }
    }
  }
  fracture(0, 5 * rng(), rng() - 0.5, 12 + rng() * 23)
  fracture(5 * rng(), 0, 1 + rng(), 9 + rng() * 18)
  g.save()
  g.translate(0.016, 0.023)
  g.lineWidth = 0.029
  g.strokeStyle = '#e6d4b35c'
  g.stroke(cracks)
  g.restore()
  g.lineWidth = 0.033
  g.strokeStyle = '#201a12bd'
  g.stroke(cracks)
  for (let k = 0; k < 4; k++) {
    g.translate(5, 0)
    g.rotate(Math.PI / 2)
    for (let n = 0; n < 90; n++) {
      const x = rng() * 5,
        y = rng() ** 4 * 0.3
      const w = 0.018 + rng() ** 2 * 0.097
      g.fillStyle = '#20170fc2'
      g.fillRect(x, y, w, w * 0.69)
      g.fillStyle = '#d1bd987c'
      g.fillRect(x + 0.013, y + w * 0.5, w * 0.76, w * 0.26)
    }
  }
  slabs.set(seed, canvas)
  return canvas
}

export function wornYard(g: Context) {
  g.save()
  g.globalAlpha = Math.min(0.96, g.globalAlpha * 3.2)
  g.scale(1, 5 / 7)
  const m = g.getTransform()
  for (let x = 20; x < 80; x += 5) {
    if (x * m.a + m.e > g.canvas.width || (x + 5) * m.a + m.e < 0) continue
    for (let y = 20; y < 50; y += 5) {
      if (!paved(x, y) || y * m.d + m.f > g.canvas.height || (y + 5) * m.d + m.f < 0) continue
      g.drawImage(slab(x, y), x, y, 5, 5)
    }
  }
  // Paired, worn tyre tracks across the loading apron.
  const rng = random(4918)
  g.translate(20, 32)
  g.rotate(0.04)
  for (const y of [-1, 1]) {
    g.fillStyle = '#20130824'
    g.fillRect(0, y - 0.13, 59, 0.29)
    g.fillStyle = '#26180945'
    for (let i = 0; i < 462; i++) {
      const x = i * 0.127
      if (rng() < 0.17 || (x + 20) * m.a + m.e < -1 || (x + 19) * m.a + m.e > g.canvas.width) continue
      g.fillRect(x, y - 0.12, 0.07, 0.111)
      g.fillRect(x + 0.036, y + 0.021, 0.07, 0.111)
    }
  }
  g.restore()
}
