import { doorLeaves } from './doorMotion'
import { risers } from './animation'
import { elevation, foundation, inside, storey, type Box } from './arena'
import type { Environment } from './environment'
import { parapet, type FloorView } from './floors'
import { random } from './model'
import { coping } from './wallDetail'

type Ctx = CanvasRenderingContext2D
const sy = 5 / 7
const flight = 2.5 // run of the stairs
const tread = 1.48 // width of the stairs

// Floorboards, one plank at a time. The ground floor and the upper floor share
// them, so switching level does not swap one material for another.
export function floorBoards(g: Ctx, home: Box, x: number, y: number, scale = 1) {
  const { w } = home,
    d = home.d * scale
  g.fillStyle = '#59432e'
  g.fillRect(x, y, w, d)
  const grain = random(Math.floor(x * 415 + home.y * 832))
  const rows = Math.ceil(d / 0.19)
  const board = d / rows
  for (let row = 0; row < rows; row++) {
    const top = y + row * board
    for (let dx = 0; dx < w - 0.001;) {
      const length = Math.min(w - dx, dx ? 2.91 : 0.6 + grain() * 2.5)
      g.fillStyle = 'hsl(31 28% ' + (31 + grain() * 13) + '%)'
      g.fillRect(x + dx, top, length - 0.02, board - 0.019)
      g.fillStyle = '#ffe1ad55'
      g.fillRect(x + dx, top, length - 0.02, 0.021)
      for (let k = 0; k < 10; k++) {
        g.fillStyle = k % 3 ? '#2c190e43' : '#ffdfaf28'
        const t = grain() * 0.8
        g.fillRect(x + dx + t * length, top + board * grain(), length * grain() * (1 - t), 0.019)
      }
      dx += length
    }
  }
}
// Thousands of planks, so paint an upper floor once and keep the picture.
const slabs = new WeakMap<Box, HTMLCanvasElement>()
function slab(home: Box) {
  const kept = slabs.get(home)
  if (kept) return kept
  const canvas = document.createElement('canvas')
  const scale = 24
  canvas.width = Math.ceil(home.w * scale)
  canvas.height = Math.ceil(home.d * sy * scale)
  const g = canvas.getContext('2d')!
  g.scale(canvas.width / home.w, canvas.height / (home.d * sy))
  floorBoards(g, home, 0, 0, sy)
  g.fillStyle = '#2a1d1236'
  g.fillRect(0, 0, home.w, home.d * sy)
  slabs.set(home, canvas)
  return canvas
}

// Weathered plaster over brick, anchored to the wall in metres.
function plaster(g: Ctx, o: Box, x: number, top: number, w: number, h: number) {
  g.fillStyle = '#bdb196'
  g.fillRect(x, top, w, h)
  const rand = random(Math.floor(o.x * 97 + o.y * 389))
  for (let i = 0; i < w * h * 5; i++) {
    const width = 0.1 + rand() * 0.5
    const dx = rand() * Math.max(0, w - width),
      dy = rand() * (h - 0.06)
    g.fillStyle = i % 3 ? '#d8cdb12e' : '#6d624b30'
    g.fillRect(x + dx, top + dy, width, 0.05 + rand() * 0.07)
  }
  for (let i = 0; i < w / 1.7; i++) {
    const at = rand() * w
    for (let k = 0; k < 7; k++) {
      const dx = at + (rand() - 0.5) * 0.9,
        dy = h - 0.12 - rand() ** 2 * 0.42
      if (dx < 0 || dx + 0.21 > w || dy < 0) continue
      g.fillStyle = k % 2 ? '#8d5f48' : '#7a5140'
      g.fillRect(x + dx, top + dy, 0.21, 0.07)
    }
  }
  g.fillStyle = '#4e473a8c'
  g.fillRect(x, top + h - Math.min(0.14, h / 3), w, Math.min(0.14, h / 3))
}

// The storey below a raised floor. Without it the upper room floats and the
// planks of the ground floor stick out from under it.
function facade(g: Ctx, env: Environment, home: Box) {
  const bottom = home.y + home.d - home.base!
  g.fillStyle = '#17110d'
  g.fillRect(home.x, bottom - storey, home.w, storey)
  for (const o of env.boxes) {
    if (o.face !== 'South' || o.upper || o.part !== 'wall' || !inside(home, o, -0.01)) continue
    plaster(g, o, o.x, bottom - storey, o.w, storey)
    g.fillStyle = '#231d17'
    for (const mark of o.structure?.marks ?? [])
      if (inside(o, mark, -0.001)) g.fillRect(mark.x - 0.07, bottom - mark.height - 0.05, 0.14, 0.11)
  }
  // Keep the wall below in shade, so the room above reads first.
  const shade = g.createLinearGradient(0, bottom - storey, 0, bottom)
  shade.addColorStop(0, '#17120cc4')
  shade.addColorStop(0.16, '#1c171080')
  shade.addColorStop(1, '#1c171066')
  g.fillStyle = shade
  g.fillRect(home.x, bottom - storey, home.w, storey)
  g.fillStyle = '#211f19'
  g.fillRect(home.x - 0.06, bottom - storey, 0.09, storey + 0.06)
  g.fillRect(home.x + home.w - 0.03, bottom - storey, 0.09, storey + 0.06)
  g.fillRect(home.x - 0.06, bottom, home.w + 0.12, 0.08)
}

// Treads use the same projected centres as the boot IK. The flight is cut at
// head height on the ground floor and seen down its well from above.
function stairs(g: Ctx, x: number, middle: number, upper: boolean) {
  const run = flight / risers,
    rise = storey / risers
  const back = middle - tread / 2
  g.save()
  if (upper) {
    g.fillStyle = '#0f0c09'
    g.fillRect(x - 0.07, back - storey - 0.07, flight + 0.14, tread + 0.14)
    g.beginPath()
    g.rect(x, back - storey, flight, tread)
    g.clip()
  } else {
    g.fillStyle = '#17100a5c'
    g.fillRect(x - 0.14, back - 0.1, flight + 0.28, tread + 0.26)
  }
  for (let i = 0; i < risers; i++) {
    const left = x + i * run,
      top = back - (i + 0.5) * rise
    const cut = upper ? 1 : i < 6 ? 1 : 0.62 - (i - 6) * 0.16
    g.globalAlpha = cut
    // Closed side of the flight, down to the floor it stands on.
    g.fillStyle = '#3d3024'
    g.fillRect(left, top + tread, run + 0.01, upper ? rise : (i + 0.5) * rise)
    g.fillStyle = 'hsl(32 24% ' + (upper ? 12 + i * 3.4 : 38 + i * 2) + '%)'
    g.fillRect(left, top, run, tread)
    g.fillStyle = upper ? '#e5c59655' : '#e5c596'
    g.fillRect(left, top, 0.035, tread)
    g.fillStyle = '#1f170f6e'
    g.fillRect(left + run - 0.05, top, 0.05, tread)
  }
  g.restore()
  if (!upper) return
  // Handrail round the three closed sides of the well. Men step off at the east end.
  g.fillStyle = '#8d734c'
  g.fillRect(x - 0.08, back - storey - 0.1, flight + 0.08, 0.09)
  g.fillRect(x - 0.08, back - storey + tread + 0.01, flight + 0.08, 0.09)
  g.fillRect(x - 0.08, back - storey - 0.1, 0.09, tread + 0.2)
}

export function cutaway(g: Ctx, env: Environment, floors?: FloorView, time = env.time) {
  const above = floors?.above ?? new Set<Box>()
  const m = g.getTransform()
  const visible = (x: number, y: number, w: number, h: number) =>
    m.a * (x + w) + m.e >= 0 &&
    m.a * x + m.e <= g.canvas.width &&
    m.d * (y + h) * sy + m.f >= 0 &&
    m.d * y * sy + m.f <= g.canvas.height
  g.save()
  g.scale(1, sy)
  for (const { home, lower } of env.stairs) {
    const base = home.base!,
      raised = above.has(home)
    if (!visible(home.x - 1, home.y - base - storey - 1, home.w + 2, home.d + storey + 2)) continue
    if (raised) {
      facade(g, env, home)
      g.drawImage(slab(home), home.x, home.y - base - storey, home.w, home.d)
    }
    stairs(g, lower.x, lower.y - base, raised)
  }
  const active = (o: Pick<Box, 'x' | 'y' | 'upper'>) =>
    floors ? floors.onFloor(o, !!o.upper) : !o.upper
  const walls = env.boxes
    .filter(
      (o) =>
        o.part &&
        o.part !== 'deck' &&
        o.part !== 'lintel' &&
        active(o) &&
        visible(o.x - 1, o.y - foundation(env.map, o) - 2, o.w + 2, o.d + 3),
    )
    .sort((a, b) => a.y + a.d - b.y - b.d)
  const height = (o: Box) => (o.part === 'door' ? 0.45 : o.part === 'sill' ? 0.18 : parapet)
  // One path for all the contact shade, or every joint gets a darker square.
  g.beginPath()
  for (const o of walls) {
    const y = o.y - foundation(env.map, o)
    g.rect(o.x - 0.32, y - 0.16, o.w + 0.36, o.d + 0.3)
  }
  g.fillStyle = '#17130e52'
  g.fill()
  g.fillStyle = '#211f19'
  for (const o of walls) {
    const y = o.y - foundation(env.map, o),
      h = height(o)
    g.fillRect(o.x - 0.06, y - h - 0.06, o.w + 0.12, o.d + h + 0.12)
  }
  for (const o of walls) {
    const x = o.x,
      y = o.y - foundation(env.map, o),
      h = height(o)
    if (o.part === 'door') {
      g.fillStyle = '#7c522b'
      g.fillRect(x, y + o.d - h, o.w, h)
      g.fillStyle = '#c98f4b'
      g.fillRect(x, y - h, o.w, o.d)
    } else if (o.part === 'sill') {
      g.fillStyle = '#6f8f91'
      g.fillRect(x, y + o.d - h, o.w, h)
      g.fillStyle = '#8fb5b8'
      g.fillRect(x, y - h, o.w, o.d)
      g.fillStyle = '#c9dcdb'
      g.fillRect(x, y - h, o.w, 0.09)
      g.fillRect(x, y - h + o.d - 0.09, o.w, 0.09)
    } else {
      if (o.face === 'South') plaster(g, o, x, y + o.d - h, o.w, h)
      else {
        // Painted dado on the side that faces into the room.
        g.fillStyle = '#50655c'
        g.fillRect(x, y + o.d - h, o.w, h)
        g.fillStyle = '#8fa08e59'
        g.fillRect(x, y + o.d - h, o.w, 0.1)
        g.fillStyle = '#25251e7a'
        g.fillRect(x, y + o.d - 0.12, o.w, 0.12)
      }
      g.fillStyle = o.structure?.marks.length ? '#b9ab8e' : '#d6c9ad'
      g.fillRect(x, y - h, o.w, o.d)
      g.fillStyle = '#7b6d5575'
      coping(o, (alongX, start) => {
        if (start < 0.01) return
        if (alongX) g.fillRect(x + start - 0.015, y - h, 0.03, o.d)
        else g.fillRect(x, y - h + start - 0.015, o.w, 0.03)
      })
      g.fillStyle = '#fff3d480'
      g.fillRect(x, y - h, o.w, 0.045)
      g.fillStyle = '#2c2119c4'
      for (const mark of o.structure?.marks ?? [])
        if (inside(o, mark, -0.001))
          g.fillRect(mark.x - 0.06, mark.y - foundation(env.map, o) - h, 0.13, 0.12)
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
      g.fillStyle = '#c98f4b'
      g.fillRect(-leaf.length / 2, -0.081, leaf.length, 0.162)
      g.restore()
    }
  }
  g.restore()
}
