import type { Environment } from './environment'
import { random } from './model'

// Paint once into the same relief texture used for the tactical view and the
// survey. Mirror the grass portion of the original art to omit its fixed roads.
export function siteGround(g: CanvasRenderingContext2D, env: Environment, earth: HTMLImageElement) {
  const { left, right, top, bottom } = env.bounds
  const { plots, roads } = env.land!
  const rand = random(env.field!.seed ^ 0x12b7e35)
  g.save()
  g.scale(1, 5 / 7)
  if (earth.naturalWidth) {
    for (let i = Math.floor((left - 5) / 48); 5 + i * 48 < right; i++)
      for (let j = Math.floor((top - 5) / 30); 5 + j * 30 < bottom; j++) {
        g.save()
        g.translate(5 + i * 48, 5 + j * 30)
        if (i % 2) {
          g.translate(48, 0)
          g.scale(-1, 1)
        }
        if (j % 2) {
          g.translate(0, 30)
          g.scale(1, -1)
        }
        g.drawImage(earth, 0, 0, earth.naturalWidth * 0.44, earth.naturalHeight * 0.42, 0, 0, 48, 30)
        g.restore()
      }
  }
  g.filter = 'none'
  // Cropped strips, ploughed ground and grass between orchard rows.
  for (const p of plots) {
    const orchard = p.crop ? p.crop === 'orchard' : !env.field?.ground && env.site === 3
    g.fillStyle =
      p.crop === 'wheat'
        ? '#c99a3b8c'
        : orchard
          ? '#24351485'
          : rand() < 0.45
            ? '#75462466'
            : '#c398435c'
    g.fillRect(p.x, p.y, p.w, p.d)
    for (let x = 0.5; x < p.w; x += orchard ? 2 : 0.52) {
      g.fillStyle = rand() < 0.5 ? '#30210e47' : '#dab2734a'
      g.fillRect(p.x + x, p.y + 0.5, orchard ? 0.52 : 0.28, p.d - 1)
    }
    g.strokeStyle = '#a8926540'
    g.lineWidth = 0.38
    g.strokeRect(p.x, p.y, p.w, p.d)
  }
  if (env.map === 1 || env.map === 3) {
    for (const { x, y, w, d, shell, kind } of env.landmarks) {
      if (!shell && kind !== 'masonry' && kind !== 'wood') continue
      g.fillStyle = env.map === 1 ? '#81786867' : '#826f5d6e'
      g.fillRect(x - 1.6, y - 1.6, w + 3.2, d + 3.2)
      g.strokeStyle = '#382d2575'
      g.lineWidth = 0.11
      g.strokeRect(x - 1.6, y - 1.6, w + 3.2, d + 3.2)
    }
  }
  g.lineJoin = 'round'
  g.lineCap = 'round'
  const { river, bridges = [] } = env.land!
  if (river) {
    // Muddy banks, a pale shallow edge and darker water along the channel.
    g.beginPath()
    for (const p of river.path) g.lineTo(p.x, p.y)
    for (const [extra, color] of [
      [5.4, '#4a3b2455'],
      [3.4, '#5d4a2c8a'],
      [1.5, '#8a7a52b0'],
      [0.4, '#4d6058'],
      [-1, '#35504f'],
      [-3, '#27413f'],
    ] as const) {
      g.lineWidth = Math.max(0.6, river.width + extra)
      g.strokeStyle = color
      g.stroke()
    }
    // Current lines follow the course, broken where the water is still.
    for (let i = 1; i < river.path.length; i++) {
      const a = river.path[i - 1],
        b = river.path[i]
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      const ux = (b.x - a.x) / length,
        uy = (b.y - a.y) / length
      for (let j = 0; j < 7; j++) {
        const across = (rand() - 0.5) * (river.width - 1.4),
          from = rand() * length,
          run = 0.5 + rand() * 1.9
        g.strokeStyle = rand() < 0.6 ? '#a9c0b22e' : '#0d1f1f55'
        g.lineWidth = 0.09 + rand() * 0.12
        g.beginPath()
        g.moveTo(a.x + ux * from - uy * across, a.y + uy * from + ux * across)
        g.lineTo(a.x + ux * (from + run) - uy * across, a.y + uy * (from + run) + ux * across)
        g.stroke()
      }
    }
  }
  for (const { x, y, w, d, along, kind } of bridges) {
    if (kind === 'ford') {
      // Gravel bars and stones break the surface where people wade across.
      for (let i = 0; i < w * d * 9; i++) {
        const a = rand() * Math.PI * 2,
          r = Math.sqrt(rand()) * 0.62
        const size = i < w * d * 2 ? 0.8 + rand() * 0.9 : 0.12 + rand() * 0.36
        g.fillStyle = i < w * d * 2 ? '#8b7d583a' : ['#c9bb92a0', '#4b513fa0', '#6d6d57a0'][i % 3]
        g.beginPath()
        g.ellipse(
          x + w / 2 + Math.cos(a) * r * w,
          y + d / 2 + Math.sin(a) * r * d,
          size,
          size * 0.7,
          0,
          0,
          Math.PI * 2,
        )
        g.fill()
      }
      continue
    }
    g.fillStyle = '#15120d66'
    g.fillRect(x + 0.5, y + 0.7, w, d)
    g.fillStyle = kind === 'road' ? '#8d8267' : '#6d5539'
    g.fillRect(x, y, w, d)
    const length = along === 'x' ? w : d
    for (let i = 0; i < length; i += kind === 'road' ? 1.6 : 0.42) {
      g.fillStyle = rand() < 0.5 ? '#2a1d1155' : '#e6d0a033'
      if (along === 'x') g.fillRect(x + i, y, kind === 'road' ? 0.13 : 0.2, d)
      else g.fillRect(x, y + i, w, kind === 'road' ? 0.13 : 0.2)
    }
    g.strokeStyle = '#2b2116a0'
    g.lineWidth = 0.3
    g.strokeRect(x, y, w, d)
  }
  for (const { path, width } of roads) {
    const track = width < 3
    g.beginPath()
    for (const p of path) g.lineTo(p.x, p.y)
    function stroke(w: number, color: string) {
      g.lineWidth = w
      g.strokeStyle = color
      g.stroke()
    }
    stroke(width + 1.1, '#4334224d')
    stroke(width + 0.45, '#c1ac7c3d')
    stroke(width, track ? '#9d855c6b' : '#ac96749c')
    stroke(width * 0.81, '#67563c70')
    stroke(width * 0.68, '#b5a17a77')
    stroke(width * 0.49, '#52422f55')
    stroke(width * 0.32, '#a18964ad')
    // Gravel on the verges softens the road edges at high zoom.
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      const dx = b.x - a.x,
        dy = b.y - a.y,
        length = Math.hypot(dx, dy)
      for (let j = 0; j < length * width * 13; j++) {
        const along = rand(),
          across = ((rand() - 0.5) * (width + 1.6)) / length
        g.fillStyle = rand() < 0.5 ? '#372c2046' : '#efd7ab4d'
        g.fillRect(
          a.x + dx * along + dy * across,
          a.y + dy * along - dx * across,
          rand() * 0.22 + 0.04,
          rand() * 0.14 + 0.04,
        )
      }
    }
  }
  if (env.map === 2) {
    for (const [x, y, w, d, h] of env.banks!) {
      const shade = g.createRadialGradient(x, y, 0, x, y, 1)
      shade.addColorStop(0, h > 3 ? '#c2b9a295' : '#857d6a73')
      shade.addColorStop(1, '#65645000')
      g.save()
      g.translate(x, y)
      g.scale(w, d)
      g.translate(-x, -y)
      g.fillStyle = shade
      g.fillRect(x - 1, y - 1, 2, 2)
      g.restore()
    }
  }
  // Keep the same soil treatment on the wider margins.
  g.fillStyle = ['#a7892310', '#41393534', '#19342a38', '#5f392b2b'][env.map]
  g.fillRect(left, top, right - left, bottom - top)
  g.restore()
}
