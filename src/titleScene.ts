// A single 480 × 270 title frame. All coordinates are in the field monitor's
// raster. The local seed keeps the landscape independent of campaign draws.
export function drawWatch(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')!
  let seed = 1986
  const rand = (n = 1) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return (seed / 4294967296) * n
  }
  function box(ink: string, x: number, y: number, w = 1, h = 1) {
    g.fillStyle = ink
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  function line(ink: string, x: number, y: number, u: number, v: number) {
    const n = Math.ceil(Math.max(Math.abs(x - u), Math.abs(y - v))) || 1
    for (let i = 0; i <= n; i++) box(ink, x + ((u - x) * i) / n, y + ((v - y) * i) / n)
  }
  function shape(ink: string, d: string) {
    g.fillStyle = ink
    g.fill(new Path2D(d))
  }
  function glow(x: number, y: number, r: number, color: string) {
    const light = g.createRadialGradient(x, y, 0, x, y, r)
    light.addColorStop(0, color)
    light.addColorStop(1, color.slice(0, 7) + '00')
    g.fillStyle = light
    g.fillRect(x - r, y - r, 2 * r, 2 * r)
  }

  // Sunset, broken cloud banks and the last light above the pass.
  const sky = g.createLinearGradient(0, 0, 0, 158)
  ;['#0a2428', '#204445', '#507166', '#9b9870', '#f2ad62', '#ffcf77'].forEach((c, i) =>
    sky.addColorStop(i / 5, c),
  )
  g.fillStyle = sky
  g.fillRect(0, 0, 480, 270)
  glow(326, 128, 116, '#ffc56797')
  for (let i = 0; i < 105; i++) box('#eeffca66', rand(480), rand(58))
  function cloud(x: number, y: number, width: number, ink: string) {
    for (let j = 0; j < 35; j++) {
      const t = rand()
      box(
        ink,
        x + t * width,
        y - Math.round(Math.sin(t * Math.PI) * rand(6)),
        rand(width / 3) + 1,
        1 + rand(2),
      )
    }
  }
  for (let i = 0; i < 31; i++) {
    const y = rand(102) + 15
    cloud(rand(525) - 90, y, 22 + rand(74), y < 70 ? '#183d403d' : '#55675540')
  }
  for (let y = -29; y <= 29; y++) {
    const dx = Math.round(Math.sqrt(29 * 29 - y * y))
    box('#ffe192', 326 - dx, 122 + y, 2 * dx)
  }
  glow(326, 122, 48, '#ffdb7f79')
  for (let j = 0; j < 60; j++) box('#ffcc79a3', rand(275) + 195, rand(37) + 94, rand(51) + 3)
  for (const [x, y, w] of [
    [216, 101, 84],
    [343, 84, 120],
    [358, 114, 42],
    [236, 132, 55],
  ]) {
    cloud(x, y, w, '#b78b5964')
    box('#ffcf82ae', x, y + 2, w)
  }

  // Ridges are sampled at one-pixel intervals with a rough, sunlit upper edge.
  function ridge(points: number[], ink: string, edge: string, rough: number) {
    let noise = 0
    for (let i = 0; i < points.length - 2; i += 2) {
      const [x, y, u, v] = points.slice(i, i + 4)
      for (let k = x; k < u; k++) {
        noise = noise * 0.76 + rough * (rand() - 0.5)
        const top = Math.round(y + ((v - y) * (k - x)) / (u - x) + noise)
        box(ink, k, top, 1, 270 - top)
        if (rand() < 0.75) box(edge, k, top, 1, 1 + rand(v > y ? 1 : 4))
        if (rand() < 0.55) line(edge, k, top + 2, k - 3, top + rand(5) + 4)
      }
    }
  }
  ridge(
    [
      0, 143, 164, 121, 205, 135, 232, 111, 252, 129, 264, 123, 283, 139, 302, 127, 322, 142, 349, 126,
      359, 131, 392, 102, 410, 120, 435, 96, 480, 126,
    ],
    '#9e7950',
    '#d49960',
    2,
  )
  ridge(
    [
      0, 158, 180, 116, 205, 124, 211, 122, 247, 147, 274, 141, 291, 150, 320, 157, 365, 135, 377, 141,
      412, 118, 480, 148,
    ],
    '#67654c',
    '#857551',
    1.7,
  )
  ridge(
    [
      0, 160, 178, 135, 201, 131, 216, 145, 234, 147, 269, 160, 294, 164, 322, 161, 354, 155, 403, 136,
      428, 126, 480, 133,
    ],
    '#405449',
    '#62684e',
    1.3,
  )
  glow(318, 157, 69, '#fdaf5a61')
  box('#6d7757', 210, 167, 213, 46)
  for (let i = 0; i < 580; i++)
    box(rand() > 0.52 ? '#284e417d' : '#889265aa', rand(234) + 200, rand(41) + 167, rand(11) + 1)
  // A meandering channel, with strips of gold on the water.
  for (let y = 0; y < 41; y++) {
    const x = 313 + Math.sin(y / 4 + 1) * (10 + y * 0.89)
    box('#c8a362', x - y / 3, 167 + y, 5 + y * 0.75)
    box('#ffe594', x + rand(5) - 4, 167 + y, rand(7))
  }
  const shadow = '#08191a',
    ink = '#061013',
    pine = '#102b28',
    metal = '#375047',
    lamp = '#ffbb56'
  function fir(x: number, y: number, h: number, c: string) {
    box(c, x, y - h, 1, h + 1)
    for (let j = 1; j < h - 1; j++) {
      const r = j * 0.21
      const w = rand(r) + 0.6 * r
      box(c, x - w * 0.8, y - h + j, 1 + w * 1.5)
      if (j % 3 === 0) line(c, x, y - h + j - 1, x + (rand() > 0.5 ? 1 : -1) * r * 2, y - h + j + 1)
    }
  }
  for (let i = 0; i < 110; i++) {
    const x = rand(188) + 215,
      y = rand(12) + 164
    box('#36463a', x, y, 2 + rand(7), rand(6) + 2)
    if (rand() < 0.5) box('#f8c06b', x + 1, y + 2)
  }
  ridge(
    [0, 178, 184, 155, 225, 161, 287, 185, 306, 204, 352, 184, 402, 150, 480, 141],
    '#213f36',
    '#354b38',
    1.6,
  )
  for (let x = 160; x < 480; x++) {
    const y = 200 - Math.abs(x - 310) * 0.35
    if (rand() < 0.8) fir(x, y + rand(4), rand(9) + 3, '#213f36')
  }
  for (let i = 0; i < 190; i++) {
    const x = rand(189) + 201,
      y = rand(18) + 166
    if (Math.abs(x - 321) < 15) continue
    box(rand() > 0.4 ? '#dd9652' : '#ffe082', x, y, rand(1.2) + 0.5)
    if (i % 6 === 0) glow(x, y, 5, '#ffc45e48')
  }
  for (const [x, y] of [
    [233, 168],
    [256, 174],
    [369, 172],
  ]) {
    box('#263c32', x, y - 16, 2, 17)
    box(lamp, x, y - 16, 2)
    for (let i = 0; i < 36; i++) box('#4d503d47', x + i * 0.6, y - 18 - i * 0.25 + rand(3), rand(5), 2)
  }
  for (let x = 155; x < 480; x++) {
    const y = 226 - Math.abs(x - 294) * 0.28 + Math.sin(x / 13) * 6
    box(pine, x, y, 1, 270 - y)
    if (rand() < 0.75) fir(x, y + rand(6), 5 + rand(21), pine)
  }
  for (const x of [185, 202, 208, 222, 237, 249, 359, 371, 463, 478]) fir(x, 226, rand(43) + 31, shadow)

  // Steel observation post and radio mast, foreground right.
  for (const x of [397, 417, 429]) {
    line(ink, x, 147, x - 6, 213)
    line(ink, x + 1, 147, x - 5, 213)
    for (const y of [153, 174, 195]) {
      box(ink, x - 4, y, 17, 2)
      line(ink, x - 4, y, x + 12, y + 21)
      line(ink, x + 13, y, x - 4, y + 21)
    }
  }
  box(ink, 389, 149, 50, 4)
  box(ink, 395, 126, 38, 22)
  box('#24362f', 395, 137, 21, 10)
  for (let y = 138; y < 148; y += 2) box('#132521', 395, y, 21)
  for (let x = 397; x <= 425; x += 6) box(x < 417 ? '#efa85b' : '#8c7046', x, 129, 5, 6)
  box('#201f1c', 406, 131, 2, 4)
  box('#191f1b', 405, 133, 4, 2)
  shape(ink, 'M389 126L398 120H426L439 126V128H389Z')
  line(metal, 389, 126, 398, 120)
  box(metal, 398, 119, 28)
  for (const y of [141, 145]) box(shadow, 387, y, 53)
  for (let x = 387; x < 441; x += 5) box(ink, x, 141, 1, 9)
  for (const [x, y] of [
    [405, 87],
    [424, 61],
    [430, 95],
  ]) {
    box(ink, x, y, 1, 122 - y)
    line(shadow, x, y + 8, x - 7, 119)
    box(ink, x - 2, y + 10, 5)
  }
  line(ink, 424, 65, 431, 120)
  for (let i = 0; i < 4; i++) {
    box(ink, 417 + i, 80 + i * 7, 15 - i * 2)
    line(ink, 424, 80 + i * 7, 428, 87 + i * 7)
  }
  line(shadow, 425, 83, 480, 164)
  for (const [x, y] of [
    [424, 60],
    [388, 141],
    [432, 136],
    [405, 86],
  ]) {
    glow(x, y, 6, '#ff8a39af')
    box('#ff9c42', x, y, 2, 2)
    box('#ffe3a3', x, y)
  }
  ridge([0, 207, 186, 207, 251, 226, 294, 237, 333, 224, 367, 213, 429, 193, 480, 181], ink, shadow, 2.1)
  for (let i = 0; i < 380; i++) {
    const x = rand(210) + 270
    box(ink, x, 235 - (x - 283) * 0.25 - rand(6), rand(4), rand(10) + 3)
  }
  for (let i = 0; i < 7; i++) {
    const x = 366 + i * 20,
      y = 199 - i * 5
    box(ink, x, y, 2, 24)
    line(ink, x, y, x - 4, y - 5)
    for (const d of [-4, 0, 4, 8, 12, 16]) line(ink, x - 2, y + d, x + 18, y + d - 5)
    for (let k = 0; k < 4; k++) line(ink, x + k * 5, y - 5 - k, x + k * 5 + 2, y - 3 - k)
  }

  // Two transports in echelon. Paint the glazing separately so it picks up
  // the sunset through the pilot's door and the far side of the cabin.
  function transport(x: number, y: number, size: number, c: string) {
    g.save()
    g.translate(x, y)
    g.scale(size, size)
    g.rotate(-0.095)
    shape(
      c,
      'M-33 4L-31 0-22 -8H-15L-12 -11H-8L-6 -14H7L13 -10L17 -4L49 -8L54 -18H58L56 -5L58 -1H52L49 -4L17 2L12 8L5 10H-23L-31 8Z',
    )
    box(c, -2, -19, 3, 7)
    box(c, -5, -16, 9, 2)
    box(c, 8, -12, 9, 3)
    shape(c, 'M-63 -19H-4L7 -20H63L63 -19L6 -18L-62 -17Z')
    box(c, -26, 14, 39, 1.6)
    box(c, -21, 9, 2, 6)
    box(c, 6, 9, 2, 6)
    line(c, -30, 12, -26, 15)
    line(c, -25, 7, -28, 13)
    line(c, -29, 6, -36, 5)
    box(c, 47, -6, 15)
    box(c, 54, -13, 1, 14)
    box(c, 29, -6, 2, 8)
    shape('#91a180', 'M-30 1L-22 -7H-20L-23 0ZM-21 0L-18 -7H-14V0Z')
    box('#75896a', -12, -6, 4, 5)
    box('#526d5e', -6, -6, 5, 5)
    box('#526d5e', 1, -6, 5, 5)
    if (size > 0.6) {
      box('#253932', -10, 1, 15, 6)
      box('#34463c', -6, -12, 8, 2)
      box(lamp, 54, -17, 2)
      box(lamp, 9, 8, 2)
      box('#ffda83', -31, 5, 2)
      glow(-32, 5, 5, '#ffb1528a')
    }
    g.restore()
  }
  transport(235, 109, 0.39, '#343828')
  transport(308, 81, 1.03, ink)

  // Coarse ordered dithering like a colour frame captured on a field terminal.
  const frame = g.getImageData(0, 0, 480, 270)
  const order = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
  for (let i = 0; i < frame.data.length; i += 4) {
    const x = (i / 4) % 480,
      y = Math.floor(i / 1920)
    const d = order[(x % 4) + 4 * (y % 4)] / 16 - 0.5 + rand(0.48) - 0.24
    for (let k = i; k < i + 3; k++) {
      const step = frame.data[k] < 32 ? 4 : 12
      frame.data[k] = Math.round(frame.data[k] / step + d) * step
    }
  }
  g.putImageData(frame, 0, 0)
}
