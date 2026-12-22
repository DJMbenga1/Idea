import { random } from './model'

type Context = CanvasRenderingContext2D
type Stream = () => number

const side = 512
let sheet: HTMLCanvasElement | undefined
// One opaque sheet shared by both cameras. The wall panels span 3.2 m.
// Paint is applied before weathering so the mortar, runoff and chips show
// through the old limewash. All measurements here are in texels.
export const finish = { brick: 0, plaster: 1, block: 2, case: 3 }

function masonry(g: Context, tile: number, rng: Stream) {
  const plaster = tile === finish.plaster
  const block = tile === finish.block
  const courses = block ? 12 : 32
  const pitch = side / courses
  const length = side / (block ? 6 : 12)
  g.fillStyle = block ? '#655f50' : '#aa947c'
  g.fillRect(0, 0, side, side)
  for (let j = 0; j < courses; j++) {
    for (let x = (-(j % 2) * length) / 2; x < side; x += length) {
      const y = j * pitch
      const light = 31 + rng() * 20
      g.fillStyle = block
        ? 'hsl(42 9% ' + (light + 7) + '%)'
        : 'hsl(' + (9 + rng() * 14) + ' 36% ' + light + '%)'
      g.fillRect(x + 1, y + 1, length - 2, pitch - 2)
      g.fillStyle = '#ffdfb94b'
      g.fillRect(x + 2, y + 1, length - 4, 1.4)
      g.fillStyle = '#170d0b5b'
      g.fillRect(x + 1, y + pitch - 2, length - 2, 2)
    }
  }
  const band = block ? 452 : 303
  if (!block) {
    g.fillStyle = plaster ? '#cfbe9bf5' : '#d5b28c17'
    g.fillRect(0, 0, side, side)
    g.fillStyle = plaster ? '#4d7368ee' : '#365451ac'
    g.fillRect(0, band, side, side - band)
    g.fillStyle = plaster ? '#284943' : '#d2b46b'
    g.fillRect(0, band - 10, side, 5)
    g.fillStyle = '#30292289'
    g.fillRect(0, band, side, 3)
  }
  // Irregular chips and mineral stains, concentrated around the bottom
  // of the render and the edge of each course.
  for (let i = 0; i < 90; i++) {
    const x = rng() * side
    const y = i % 3 ? side - rng() ** 3 * side : band + 30 * (rng() - 0.5)
    const r = 1 + 15 * rng() ** 2
    const shade = rng() > 0.35 ? '#2b241d62' : '#e4ceaa7f'
    for (let k = 0; k < 28; k++) {
      g.fillStyle = shade
      g.fillRect(x + (rng() - 0.5) * r * 2, y + (rng() - 0.5) * r, 1 + rng() * 5, 1 + rng() * 4)
    }
  }
  for (let i = 0; i < 110; i++) {
    const x = rng() * side
    const y = i % 2 ? band : 0
    const h = 12 + rng() ** 2 * 240
    const stain = g.createLinearGradient(0, y, 0, y + h)
    stain.addColorStop(0, '#20170e37')
    stain.addColorStop(1, '#30251400')
    g.fillStyle = stain
    g.fillRect(x, y, 1 + rng() ** 3 * 21, h)
  }
  const damp = g.createLinearGradient(0, side - 124, 0, side)
  damp.addColorStop(0, '#38311f00')
  damp.addColorStop(0.76, '#30261e49')
  damp.addColorStop(1, '#181713dd')
  g.fillStyle = damp
  g.fillRect(0, side - 124, side, 124)
}

// Low perimeter walls only sample the bottom 1.04 m of their panel.
// Store a worn steel jamb in the spare top left corner.
function guard(g: Context, rng: Stream) {
  g.save()
  g.beginPath()
  g.rect(0, 0, 128, 256)
  g.clip()
  g.fillStyle = '#423b30'
  g.fillRect(0, 0, 128, 256)
  g.fillStyle = '#d19941'
  for (let y = -30; y < 380; y += 67) {
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(128, y - 103)
    g.lineTo(128, y - 72)
    g.lineTo(0, y + 31)
    g.fill()
  }
  for (let i = 0; i < 630; i++) {
    const x = i % 2 ? rng() * 128 : rng() ** 3 * 24
    g.fillStyle = i % 3 ? '#60311c93' : '#231a14ac'
    g.fillRect(x, rng() * 256, rng() * 7, rng() ** 3 * 14)
  }
  for (const x of [0, 120]) {
    g.fillStyle = '#4a3c2f'
    g.fillRect(x, 0, 8, 256)
    g.fillStyle = '#ac8e69'
    g.fillRect(x, 0, 2, 256)
    for (let y = 15; y < 256; y += 75) {
      g.fillStyle = '#302219'
      g.fillRect(x + 1, y, 7, 8)
      g.fillStyle = '#aa9a78'
      g.fillRect(x + 1, y, 5, 3)
    }
  }
  g.restore()
}

function shippingCase(g: Context, rng: Stream) {
  g.fillStyle = '#251b14'
  g.fillRect(0, 0, side, side)
  for (let j = 0; j < 8; j++) {
    const y = j * 64
    g.fillStyle = 'hsl(' + (28 + 6 * rng()) + ' 29% ' + (35 + 13 * rng()) + '%)'
    g.fillRect(0, y, side, 61)
    g.fillStyle = '#eed2a358'
    g.fillRect(0, y, side, 3)
    for (let i = 0; i < 110; i++) {
      g.fillStyle = i % 3 ? '#2215082c' : '#eac38245'
      g.fillRect(rng() * side - 55, y + rng() * 59, 10 + 135 * rng(), rng() * 3)
    }
  }
  // A worn transport stripe and stencilled batch number. Cut the
  // bridges out of the wet stencil before putting it on the timber.
  g.fillStyle = '#892e1c94'
  g.fillRect(120, 0, 39, side)
  g.fillStyle = '#e3cba195'
  g.fillRect(159, 0, 6, side)
  g.save()
  g.translate(116, 123)
  g.scale(0.69, 0.69)
  g.fillStyle = '#30251c'
  g.fillRect(276, 292, 155, 111)
  g.fillStyle = '#d6c7a6'
  g.fillRect(280, 296, 147, 103)
  g.fillStyle = '#473829'
  g.font = '900 86px monospace'
  g.fillText('86', 300, 377)
  g.fillStyle = '#cfbf9f'
  g.fillRect(299, 343, 113, 5)
  g.restore()
  g.fillStyle = '#e7d5a5d4'
  for (let i = 0; i < 4; i++) g.fillRect(58, 346 + i * 12, 36 + rng() * 52, 5)
  for (let i = 0; i < 360; i++) {
    g.fillStyle = i % 2 ? '#2f1e1492' : '#b5916ac2'
    g.fillRect(rng() * side, rng() * side, rng() * 9, 1 + rng() * 4)
  }
  for (const x of [0, 456]) {
    g.fillStyle = '#261b13'
    g.fillRect(x, 0, 56, side)
    g.fillStyle = '#564435'
    g.fillRect(x + 5, 0, 44, side)
    for (let y = 25; y < side; y += 64) {
      g.fillStyle = '#231c14'
      g.fillRect(x + 21, y, 11, 11)
      g.fillStyle = '#bbae91'
      g.fillRect(x + 22, y, 8, 4)
    }
  }
}

export function coverSheet() {
  if (sheet) return sheet
  const c = document.createElement('canvas')
  c.width = c.height = side * 2
  const g = c.getContext('2d')!
  for (const tile of Object.values(finish)) {
    const rng = random(88525 + tile)
    g.save()
    g.translate((tile % 2) * side, Math.floor(tile / 2) * side)
    g.beginPath()
    g.rect(0, 0, side, side)
    g.clip()
    if (tile === finish.case) shippingCase(g, rng)
    else masonry(g, tile, rng)
    if (tile === finish.block) guard(g, rng)
    g.restore()
  }
  const pixels = g.getImageData(0, 0, c.width, c.height)
  const rng = random(7832)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (rng() - 0.5) * 37
    for (let k = 0; k < 3; k++) pixels.data[i + k] += grain
  }
  g.putImageData(pixels, 0, 0)
  sheet = c
  return c
}
