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

// Paint several scales of wear. The large stains survive the field monitor's
// downsampling. Only the closest views resolve the gravel and hairline cracks.
function stain(g: Context, rng: Stream, x: number, y: number, w: number, h: number, color: string) {
  g.fillStyle = color
  g.beginPath()
  for (let i = 0; i < 23; i++) {
    const t = (i * 2 * Math.PI) / 23
    const r = 0.55 + 0.57 * rng()
    g.lineTo(x + w * r * Math.cos(t), y + h * r * Math.sin(t))
  }
  g.closePath()
  g.fill()
}

function split(g: Context, rng: Stream, x: number, y: number, n: number) {
  g.beginPath()
  g.moveTo(x, y)
  const drift = rng() * 11 - 5.5
  for (let i = 0; i < n; i++) {
    x += drift + 12 * rng() - 6
    y += 2 + rng() * 9
    g.lineTo(x, y)
    if (i === 4) {
      g.lineTo(x + 15, y + 7)
      g.lineTo(x + 17, y + 15)
      g.moveTo(x, y)
    }
  }
  g.strokeStyle = '#f1ddad99'
  g.lineWidth = 3
  g.stroke()
  g.translate(1.5, 0)
  g.strokeStyle = '#241b16d4'
  g.lineWidth = 2.7
  g.stroke()
  g.translate(-1.5, 0)
}

function weathering(g: Context, tile: number, rng: Stream) {
  const block = tile === finish.block
  const brick = tile === finish.brick
  const top = block ? 346 : 0
  // Limewash has peeled away in islands, exposing the old brick courses.
  for (let i = 0; i < 19; i++) {
    const x = rng() * side,
      y = top + rng() * (side - top),
      r = 14 + 44 * rng()
    stain(g, rng, x, y, r, r * 0.79, i % 3 ? '#392f1e22' : '#e4c6a235')
    if (tile !== finish.plaster || i % 3) continue
    for (let j = 0; j < 24; j++) {
      const v = Math.floor((y + (rng() - 0.5) * r * 1.6) / 16)
      const a = Math.round((x + (rng() - 0.5) * r * 2) / 42.66) * 42.66 + (v % 2) * 21.33
      if (Math.hypot(a - x, v * 16 - y) > r) continue
      const width = 12 + 28 * rng()
      stain(g, rng, a, v * 16, width * 0.68, 12, '#6f583fa7')
      g.fillStyle = rng() < 0.5 ? '#82412f' : '#9b5840'
      g.fillRect(a - width / 2, v * 16 - 6, width, 12)
      g.fillStyle = '#472a1c'
      g.fillRect(a - width / 2, v * 16 - 6, width, 2.5)
    }
  }
  if (block) {
    // A chipped ochre safety band and rust running from the form ties.
    g.fillStyle = '#ad6b20bd'
    g.fillRect(0, 383, side, 17)
    g.fillStyle = '#fcd98a96'
    g.fillRect(0, 383, side, 3)
    g.fillStyle = '#3b2e1ca3'
    g.fillRect(0, 401, side, 3)
    for (let j = 0; j < 145; j++)
      stain(
        g,
        rng,
        rng() * side,
        383 + rng() * 19,
        2 + rng() * 8,
        1 + rng() * 6,
        j % 3 ? '#69665dc1' : '#e0cba5c2',
      )
    for (const x of [39, 211, 379]) {
      for (const y of [368, 451]) {
        const rust = g.createLinearGradient(0, y, 0, y + 54)
        rust.addColorStop(0, '#7c351cc9')
        rust.addColorStop(1, '#62290e00')
        g.fillStyle = rust
        g.fillRect(x - 5, y, 9, 55)
        g.fillStyle = '#c4b598'
        g.fillRect(x - 5, y - 4, 11, 12)
        g.fillStyle = '#30291d'
        g.fillRect(x - 5, y - 5, 10, 10)
      }
    }
  }
  for (let i = 0; i < 6; i++) split(g, rng, 25 + 450 * rng(), top + (side - top) * rng(), 4 + rng() * 10)
  for (let i = 0; i < 130; i++) {
    const x = rng() * side,
      y = side - rng() ** 2 * (block ? 60 : 32)
    stain(g, rng, x, y, 4 + 19 * rng(), 6 + 17 * rng(), i % 4 ? '#262c17a6' : '#7f804e91')
  }
  // Soot under the cap and a damp, dark line where the wall meets earth.
  const drip = g.createLinearGradient(0, top, 0, top + 38)
  drip.addColorStop(0, '#160f08be')
  drip.addColorStop(1, '#201b1000')
  g.fillStyle = drip
  g.fillRect(0, top, side, 38)
  if (brick) {
    for (let i = 0; i < 10; i++) stain(g, rng, rng() * side, 290 + rng() * 30, 18, 9, '#a15b3d9c')
  }
}

// Use the unused upper half of the low-wall tile. The left quarter is
// reserved for the mill jamb, the centre for coping and the right for signs.
function fittings(g: Context, rng: Stream) {
  g.save()
  g.beginPath()
  g.rect(128, 0, 256, 256)
  g.clip()
  g.translate(128, 0)
  g.fillStyle = '#978f7b'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 120; i++) {
    const x = rng() * 256,
      y = rng() * 256
    stain(g, rng, x, y, 4 + rng() * 25, 6 + rng() * 30, i % 3 ? '#3d3b302c' : '#efe3b237')
  }
  for (let i = 0; i < 4; i++) {
    g.save()
    g.translate(128, 128)
    g.rotate((i * Math.PI) / 2)
    g.translate(-128, -128)
    g.fillStyle = '#d5c6a3'
    g.fillRect(0, 0, 256, 12)
    g.fillStyle = '#352f28'
    g.fillRect(0, 0, 256, 6)
    for (let j = 0; j < 42; j++)
      stain(
        g,
        rng,
        rng() * 256,
        5,
        1 + 12 * rng(),
        2 + 18 * rng() ** 3,
        j % 3 ? '#494437ad' : '#b69b74e0',
      )
    split(g, rng, 46 + rng() * 160, 0, 4 + rng() * 10)
    g.restore()
  }
  for (let i = 0; i < 530; i++) {
    g.fillStyle = i % 2 ? '#15191961' : '#fac5916c'
    g.fillRect(rng() * 256, rng() * 256, 1 + rng() * 6, 1 + rng() * 4)
  }
  g.restore()
  g.save()
  g.translate(384, 0)
  g.fillStyle = '#254746'
  g.fillRect(0, 0, 128, 256)
  // Baked enamel address plates. Hand-painted bars keep all digits
  // legible on machines with different fonts in the offline build.
  for (let i = 0; i < 4; i++) {
    g.save()
    g.translate((i % 2) * 64, Math.floor(i / 2) * 64)
    g.strokeStyle = '#d9c9a3'
    g.lineWidth = 2.8
    g.strokeRect(5, 8, 54, 48)
    g.fillStyle = '#f3e6c2'
    const bars = [
      [0, 0, 16, 5],
      [11, 0, 5, 17],
      [11, 15, 5, 17],
      [0, 27, 16, 5],
      [0, 15, 5, 17],
      [0, 0, 5, 17],
      [0, 13, 16, 5],
    ]
    for (const [j, digit] of [
      [0x06, 0x5b],
      [0x4f, 0x66],
      [0x6d, 0x7d],
      [0x07, 0x7f],
    ][i].entries()) {
      for (const [n, [x, y, w, h]] of bars.entries())
        if (digit & (1 << n)) g.fillRect(13 + j * 22 + x, 16 + y, w, h)
    }
    g.restore()
  }
  g.translate(0, 128)
  g.fillStyle = '#353328'
  g.fillRect(0, 0, 128, 128)
  g.fillStyle = '#ca9238'
  g.beginPath()
  g.moveTo(64, 7)
  g.lineTo(121, 112)
  g.lineTo(7, 112)
  g.fill()
  g.fillStyle = '#272317'
  g.beginPath()
  for (const [x, y] of [
    [70, 35],
    [47, 75],
    [64, 69],
    [55, 100],
    [84, 56],
    [65, 60],
    [80, 35],
  ])
    g.lineTo(x, y)
  g.fill()
  for (let i = 0; i < 110; i++) stain(g, rng, 128 * rng(), 128 * rng(), 4, 2, '#77401f89')
  g.restore()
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
    if (tile !== finish.case) weathering(g, tile, random(553 + tile))
    if (tile === finish.block) {
      guard(g, rng)
      fittings(g, rng)
    }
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
