import { reveal } from './reveal'
import { soundPath, stepRange } from './acoustics'
import { levelLabel, sameLevel } from './evidence'
import { activeCall, taskName } from './cooperation'
import { relevance } from './memory'
import { visibleFraction } from './environment'
import { elevation, sight, inside, intersect, distance, type Point } from './arena'
import { eyeHeight, gaze } from './body'
import { last } from './model'
import { bearing, certainty, senses, spread, tag } from './perception'
import type { Battle, Unit } from './sim'

export function observable(u: Unit, observer?: Unit) {
  return (
    u.evacuatedAt == null &&
    !u.reserve &&
    (!observer ||
      u.side === observer.side ||
      (!observer.down && !u.down && observer.mind.contacts.some((c) => c.visible && c.id === u.s.id)))
  )
}

type Ctx = CanvasRenderingContext2D
const cyan = '#7ce3d9',
  gold = '#ffce75',
  coral = '#ff9b89'

// This is a reference envelope for standing figures. Actual detection also
// samples posture, exposure, motion and flashes for each individual.
export function field(g: Ctx, b: Battle, u: Unit, scale: number, sy: (p: Point) => number) {
  if (u.down) return
  for (const area of u.mind.sectors) {
    if (u.mind.contacts.some((c) => sameLevel(c, area) && Math.hypot(c.x - area.x, c.y - area.y) < 8))
      continue
    g.save()
    g.translate(area.x, sy(area))
    g.scale(1 / scale, 1 / scale)
    const radius = scale * 6
    g.globalAlpha = 0.45 + 0.5 * relevance(area, b.time)
    g.fillStyle = '#b4a1ff26'
    g.strokeStyle = '#d8c8ff'
    g.lineWidth = u.mind.recheck === area ? 2.3 : 1.2
    g.setLineDash([2, 5])
    g.beginPath()
    g.ellipse(0, 0, radius, radius * 0.714, 0, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    g.fillStyle = '#151328e6'
    g.fillRect(-19, -9, 38, 18)
    g.fillStyle = '#e0d8ff'
    g.font = '600 10px Terminal, monospace'
    g.textAlign = 'center'
    g.fillText(Math.floor(b.time - area.at) + 's', 0, 4)
    g.restore()
  }
  const { half, range } = senses(u)
  const eye = eyeHeight(u, b.time)
  const origin = elevation(b.terrain, u.x, u.y) + eye
  const y = sy(u)
  g.save()
  g.beginPath()
  g.moveTo(u.x, y)
  for (let i = 0; i <= 112; i++) {
    const a = gaze(u) - half + (2 * half * i) / 112
    const dx = range * Math.cos(a),
      dy = range * Math.sin(a)
    let end = 1
    if (dx > 0) end = Math.min(end, (b.bounds.right - u.x) / dx)
    if (dx < 0) end = Math.min(end, (b.bounds.left - u.x) / dx)
    if (dy > 0) end = Math.min(end, (b.bounds.bottom - u.y) / dy)
    if (dy < 0) end = Math.min(end, (b.bounds.top - u.y) / dy)
    if (b.environment) {
      // Trace the standing target envelope with the same floors, sills,
      // obscurants and lighting used for contact acquisition.
      const home = u.lift && b.environment.homes.find((h) => inside(h, u))
      let lo = 0,
        hi = end
      for (let j = 0; j < 7; j++) {
        const t = (lo + hi) / 2
        const q: Point = { x: u.x + dx * t, y: u.y + dy * t }
        if (home && inside(home, q)) q.lift = u.lift
        if (t <= visibleFraction(b, u, q, eye, 1.64) && sight(b.boxes, b.terrain, u, q, eye, 1.64))
          lo = t
        else hi = t
      }
      const p: Point = { x: u.x + dx * lo, y: u.y + dy * lo }
      if (home && inside(home, p)) p.lift = u.lift
      g.lineTo(p.x, sy(p))
      continue
    }
    for (const box of b.boxes) {
      const t = intersect(u, dx, dy, box)
      if (t >= end) continue
      if (
        origin + t * (1.64 - eye) <
        box.h + elevation(b.terrain, box.x + box.w * 0.5, box.y + box.d * 0.5)
      )
        end = t
    }
    if (b.map === 2) {
      for (let t = 1 / range; t < end; t += 1 / range) {
        if (elevation(b.terrain, u.x + t * dx, u.y + t * dy) >= origin + t * (1.64 - eye)) {
          end = t
          break
        }
      }
    }
    const p = { x: u.x + dx * end, y: u.y + dy * end }
    g.lineTo(p.x, sy(p))
  }
  g.closePath()
  const tint = g.createRadialGradient(u.x, y, 0, u.x, y, range)
  tint.addColorStop(0, '#70ffe145')
  tint.addColorStop(1, '#67d5ca19')
  g.fillStyle = tint
  g.fill()
  g.lineWidth = 1.2 / scale
  g.strokeStyle = '#93e4d5ab'
  g.stroke()
  g.restore()
}
// Reference contour for standing footsteps on the listener's own floor.
// Only use the geometry and local hearing threshold, never enemy positions.
export function hearingField(g: Ctx, b: Battle, u: Unit, scale: number, sy: (p: Point) => number) {
  if (u.down || !b.environment) return
  const env = b.environment
  const range = stepRange(env, u, b.time)
  const home = u.lift ? env.stairs.find((s) => inside(s.home, u))?.home : undefined
  g.save()
  g.beginPath()
  for (let i = 0; i < 72; i++) {
    const dx = Math.cos((i * Math.PI) / 36),
      dy = Math.sin((i * Math.PI) / 36)
    const at = (r: number) => ({ x: u.x + dx * r, y: u.y + dy * r, lift: u.lift })
    let lo = 0,
      hi = range
    for (let j = 0; j < 6; j++) {
      const r = (lo + hi) / 2,
        p = at(r)
      if (
        p.x < b.bounds.left ||
        p.y < b.bounds.top ||
        p.x >= b.bounds.right ||
        p.y >= b.bounds.bottom ||
        (home && !inside(home, p)) ||
        soundPath(env, u, p).quietCost > range
      )
        hi = r
      else lo = r
    }
    const p = at(lo)
    g.lineTo(p.x, sy(p))
  }
  g.closePath()
  g.fillStyle = '#ffbe412d'
  g.fill()
  g.strokeStyle = '#201608a8'
  g.lineWidth = 3.6 / scale
  g.stroke()
  g.strokeStyle = '#ffce75'
  g.lineWidth = 1.6 / scale
  g.stroke()
  // A short pulse around the listener's estimate, including its uncertainty.
  const cue = u.mind.heard[0]
  if (cue && b.time - cue.time < 2.5) {
    g.setLineDash([])
    g.globalAlpha = 1 - (b.time - cue.time) / 2.5
    g.strokeStyle = '#ffdb77'
    g.lineWidth = 2 / scale
    const r = cue.error + (b.time - cue.time) * 1.1
    g.beginPath()
    g.ellipse(cue.x, sy(cue), r, (r * 5) / 7, 0, 0, 2 * Math.PI)
    g.stroke()
    g.translate(cue.x, sy(cue) - (r * 5) / 7)
    g.scale(1 / scale, 1 / scale)
    const title = cue.cue.toUpperCase()
    g.font = '600 11px Terminal, monospace'
    const width = g.measureText(title).width + 36
    g.fillStyle = '#171609f2'
    g.fillRect(-width / 2, -26, width, 20)
    g.fillStyle = gold
    for (const [i, h] of [4, 9, 14, 7, 4].entries())
      g.fillRect(-width / 2 + 6 + i * 3, -16 - h / 2, 1.5, h)
    g.fillText(title, -width / 2 + 26, -12)
  }
  g.restore()
}

// Show intended sectors, not a detection cone. Personal views reveal only
// the selected guard's own plan, never another soldier's private decisions.
function perimeterMap(
  g: Ctx,
  b: Battle,
  selected: Unit,
  scale: number,
  sy: (p: Point) => number,
  personal: boolean,
) {
  for (const v of personal ? [selected] : b.units) {
    const post = v.mind.perimeter
    if (!post || post.center !== b.center || v.side !== selected.side || v.down || v.reserve) continue
    const tint = v === selected ? cyan : gold
    const { point, stop } = post
    const angle = Math.atan2(point.y - stop.y, point.x - stop.x)
    const reach = Math.min(8, distance(stop, point))
    const end = { x: stop.x + reach * Math.cos(angle), y: stop.y + reach * Math.sin(angle) }
    g.save()
    g.lineWidth = (v === selected ? 2 : 1.4) / scale
    g.strokeStyle = tint
    if (distance(v, stop) > 0.25) {
      g.beginPath()
      g.moveTo(v.x, sy(v))
      g.lineTo(stop.x, sy(stop))
      g.setLineDash([4 / scale, 4 / scale])
      g.stroke()
      g.setLineDash([])
    }
    g.beginPath()
    g.moveTo(stop.x, sy(stop))
    for (const offset of [-0.23, 0, 0.23]) {
      const p = {
        x: stop.x + reach * Math.cos(angle + offset),
        y: stop.y + reach * Math.sin(angle + offset),
      }
      g.lineTo(p.x, sy(p))
    }
    g.closePath()
    g.fillStyle = tint + (v === selected ? '42' : '27')
    g.fill()
    g.stroke()
    const naming = v === selected ? 1 : reveal(scale, 9, 15)
    if (naming) {
      g.globalAlpha *= naming
      g.translate(end.x, sy(end))
      g.scale(1 / scale, 1 / scale)
      const label = last(v.s).toUpperCase() + ' · ' + bearing(b.center, point)
      g.font = '600 11px Terminal, monospace'
      g.textAlign = 'center'
      const w = g.measureText(label).width + 12
      g.fillStyle = '#07130efa'
      g.fillRect(-w / 2, -9, w, 18)
      g.fillStyle = tint
      g.fillText(label, 0, 4)
    }
    g.restore()
  }
}
export function annotate(
  g: Ctx,
  b: Battle,
  u: Unit,
  scale: number,
  sy: (p: Point) => number,
  perception: boolean,
) {
  if (u.mind.perimeter && !u.down) perimeterMap(g, b, u, scale, sy, perception)
  const y = sy(u)
  g.save()
  // Draw the ring in around the boots up close, clear of the soldier's surroundings.
  const r = Math.max(1.92 - 0.87 * reveal(scale, 40, 85), 11 / scale)
  g.lineWidth = 1.9 / scale
  g.strokeStyle = cyan
  g.beginPath()
  g.ellipse(u.x, y, r, r * 0.715, 0, 0, 2 * Math.PI)
  g.stroke()
  if (!perception || u.down) {
    g.restore()
    return
  }
  if (b.revision >= 42) {
    // The selection ring is projected at ground level. Gold marks the torso,
    // cyan the centre of the visual arc, including during a moving glance.
    g.save()
    g.translate(u.x, y)
    g.scale(1, 0.715)
    for (const [angle, color] of [
      [u.face, gold],
      [gaze(u), cyan],
    ] as const) {
      g.save()
      g.rotate(angle)
      g.beginPath()
      const size = Math.max(7 / scale, 0.32)
      g.moveTo(r + size * 1.5, 0)
      g.lineTo(r - size * 0.4, -size)
      g.lineTo(r - size * 0.4, size)
      g.closePath()
      g.strokeStyle = '#061814'
      g.lineWidth = 2 / scale
      g.stroke()
      g.fillStyle = color
      g.fill()
      g.restore()
    }
    g.restore()
  }
  if (u.moving && u.path.length) {
    g.save()
    g.beginPath()
    g.moveTo(u.x, y)
    for (const p of u.path) g.lineTo(p.x, sy(p))
    g.strokeStyle = cyan
    g.setLineDash([6 / scale, 5 / scale])
    g.stroke()
    const p = u.path.at(-1)!
    g.fillStyle = cyan
    g.fillRect(p.x - 4 / scale, sy(p) - 4 / scale, 8 / scale, 8 / scale)
    // Show only the selected soldier's received assignment and live detour.
    const order = u.squad.order
    if (order?.point && order.adjusted === p) {
      const original = order.point
      g.strokeStyle = gold
      g.setLineDash([2 / scale, 3 / scale])
      g.beginPath()
      g.moveTo(p.x, sy(p))
      g.lineTo(original.x, sy(original))
      g.stroke()
      g.setLineDash([])
      g.strokeRect(original.x - 4 / scale, sy(original) - 4 / scale, 8 / scale, 8 / scale)
    }
    g.restore()
  }
  const placed: Point[] = []
  for (const c of [...u.mind.contacts].sort((a, b) => b.priority - a.priority)) {
    const col = c.visible ? coral : gold
    const cy = sy(c)
    g.save()
    g.strokeStyle = col
    if (c.number === u.mind.primary) {
      g.beginPath()
      g.moveTo(u.x, y)
      g.lineTo(c.x, cy)
      g.lineWidth = 1.4 / scale
      g.setLineDash([7 / scale, 5 / scale])
      g.stroke()
    }
    g.setLineDash(c.visible ? [] : [4 / scale, 4 / scale])
    g.lineWidth = 1.4 / scale
    const rad = c.visible ? Math.max(1.9, 10 / scale) : Math.max(spread(c, b.time), 10 / scale)
    g.beginPath()
    g.ellipse(c.x, cy, rad, rad * 0.714, 0, 0, 2 * Math.PI)
    if (!c.visible) {
      g.globalAlpha = 0.4 + certainty(c, b.time) * 0.55
      g.fillStyle = gold + '28'
      g.fill()
    }
    g.stroke()
    const label = { x: c.x * scale, y: cy * scale - 12 - (c.visible ? Math.max(21, scale * 3.1) : 0) }
    while (placed.some((p) => Math.abs(p.x - label.x) < 35 && Math.abs(p.y - label.y) < 19))
      label.y -= 19
    placed.push(label)
    g.scale(1 / scale, 1 / scale)
    g.fillStyle = '#10191cf5'
    const level = b.revision >= 18 && c.lift ? levelLabel(c) : ''
    const w = level ? 64 : 32
    g.fillRect(label.x - w / 2, label.y - 9, w, 18)
    g.fillStyle = col
    g.font = '700 11px Terminal, monospace'
    g.textAlign = 'center'
    g.fillText(tag(c) + level, label.x, label.y + 4)
    g.restore()
  }
  g.restore()
}

// The inspector pauses at the evaluation tick before displaying this snapshot.
export function routeMap(g: Ctx, u: Unit, scale: number, sy: (p: Point) => number, index: number) {
  const review = u.mind.coverReview
  if (!review || !review.choices[index]) return
  g.save()
  g.scale(1 / scale, 1 / scale)
  const order = review.choices
    .map((_, i) => i)
    .filter((i) => i !== index)
    .concat(index)
  for (const i of order) {
    const option = review.choices[i]
    if (!option) continue
    const active = index === i
    const p = option.point
    const color = active ? gold : '#c8ddd9'
    g.globalAlpha = active ? 1 : 0.8
    g.beginPath()
    g.moveTo(review.origin.x * scale, sy(review.origin) * scale)
    if (option.via) g.lineTo(option.via.x * scale, sy(option.via) * scale)
    g.lineTo(p.x * scale, sy(p) * scale)
    g.setLineDash(active ? [] : [5, 5])
    g.strokeStyle = '#10181fcc'
    g.lineWidth = active ? 5 : 3
    g.stroke()
    g.lineWidth = active ? 2.8 : 1.3
    g.strokeStyle = color
    g.stroke()
    g.setLineDash([])
  }
  for (const i of order) {
    const active = index === i,
      p = review.choices[i].point,
      color = active ? gold : '#c8ddd9'
    g.globalAlpha = active ? 1 : 0.92
    g.strokeStyle = color
    g.beginPath()
    g.arc(p.x * scale, sy(p) * scale, active ? 12 : 10, 0, Math.PI * 2)
    g.fillStyle = '#172125'
    g.fill()
    g.lineWidth = 2
    g.stroke()
    g.fillStyle = color
    g.font = '700 12px Terminal, monospace'
    g.textAlign = 'center'
    g.fillText('ABC'[i], p.x * scale, sy(p) * scale + 4)
  }
  g.restore()
}

// Draw only the observer's recorded estimates. Circles are uncertainty
// at receipt. The labels point to separate snapshots, never a live path.
export function evidenceMap(
  g: Ctx,
  u: Unit,
  scale: number,
  sy: (p: Point) => number,
  number: number,
  cam: Point,
  width: number,
  height: number,
) {
  const c =
    u.mind.contacts.find((c) => c.number === number) ?? u.mind.archive.find((c) => c.number === number)
  if (!c) return
  const small = width < 560 || height < 330
  const clues = c.trail.slice(0, small ? 3 : 5)
  const positions = clues.map((e) => ({
    x: (e.x - cam.x) * scale + width / 2,
    y: (sy(e) - cam.y) * scale + height / 2,
    radius: e.precision * scale,
    color: e.source === 'Sound' ? gold : e.source === 'Radio' ? '#c7b5ff' : coral,
    label: e.source + ' · ' + (Math.floor(e.time * 100 + 0.00001) / 100).toFixed(2) + 's',
  }))
  g.save()
  const dpr = Math.min(devicePixelRatio, 2)
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  const left = positions.reduce((s, p) => s + p.x, 0) > width * positions.length * 0.5
  const w = small ? 96 : 122,
    h = small ? 21 : 26
  const x = left ? (small ? 8 : width * 0.09) : width - w - (small ? 8 : width * 0.09)
  const step = small ? 31 : 42
  positions.forEach((p) => {
    if (p.radius < 1) return
    g.strokeStyle = p.color
    g.lineWidth = 1.5
    g.setLineDash([4, 4])
    g.fillStyle = p.color + '10'
    g.beginPath()
    g.ellipse(p.x, p.y, p.radius, (p.radius * 5) / 7, 0, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    g.setLineDash([])
  })
  positions.forEach((p, i) => {
    const y = height / 2 + step * (i - (positions.length - 1) * 0.5)
    const edge = left ? x + w : x,
      elbow = edge + (left ? 1 : -1) * (small ? 9 : 28)
    g.beginPath()
    g.moveTo(edge, y)
    g.lineTo(elbow, y)
    g.lineTo(p.x, p.y)
    g.strokeStyle = '#151a1fc7'
    g.lineWidth = 3
    g.stroke()
    g.strokeStyle = p.color
    g.lineWidth = 1.35
    g.stroke()
    g.beginPath()
    g.arc(p.x, p.y, 4, 0, Math.PI * 2)
    g.fillStyle = p.color
    g.fill()
    g.strokeStyle = '#161d21'
    g.stroke()
    g.fillStyle = '#10171cf5'
    g.beginPath()
    g.roundRect(x, y - h / 2, w, h, 4)
    g.fill()
    g.fillStyle = p.color
    g.fillRect(x, y - h / 2 + 2, 2, h - 4)
    g.font = small ? '600 10px Terminal, monospace' : '600 12px Terminal, monospace'
    g.textAlign = 'center'
    g.fillText(p.label, x + w / 2, y + 4)
  })
  g.restore()
}

// Review positions and paths are recorded at dispatch and receipt. Only the
// transmitted direction is shown, never a live marker for a hidden opponent.
export function radioMap(
  g: Ctx,
  b: Battle,
  scale: number,
  sy: (p: Point) => number,
  id: number,
  cam: Point,
  width: number,
  height: number,
) {
  if (!b.signals[id]) return
  const c = activeCall(b, b.signals[id])
  const small = width < 600 || height < 375
  const screen = (p: Point) => ({
    x: (p.x - cam.x) * scale + width / 2,
    y: (sy(p) - cam.y) * scale + height / 2,
  })
  const find = (id: number) => b.units.find((v) => v.s.id === id)!
  const name = (id: number) => last(find(id).s)
  const origin = screen(c.origin),
    target = screen(c.point)
  g.save()
  const dpr = Math.min(devicePixelRatio, 2)
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  function line(points: Point[], color: string, w: number, dashed = false) {
    g.beginPath()
    for (const p of points) g.lineTo(p.x, p.y)
    g.lineJoin = 'round'
    if (dashed) g.setLineDash([5, 5])
    g.strokeStyle = '#12181c99'
    g.lineWidth = w + 2
    g.stroke()
    g.strokeStyle = color
    g.lineWidth = w
    g.stroke()
    g.setLineDash([])
  }
  function ring(p: Point, color: string) {
    g.beginPath()
    const r = Math.max(small ? 11 : 17, scale * 0.93)
    g.ellipse(p.x, p.y, r, r * 0.7, 0, 0, 2 * Math.PI)
    g.strokeStyle = '#151a1ec9'
    g.lineWidth = 4
    g.stroke()
    g.strokeStyle = color
    g.lineWidth = 2
    g.stroke()
  }
  const a = Math.atan2(target.y - origin.y, target.x - origin.x)
  const end = {
    x: origin.x + Math.cos(a) * Math.min(small ? 62 : 122, distance(origin, target)),
    y: origin.y + Math.sin(a) * Math.min(small ? 62 : 122, distance(origin, target)),
  }
  line([origin, end], coral, 1.4, true)
  line(
    [
      { x: end.x - 10 * Math.cos(a + 0.5), y: end.y - 10 * Math.sin(a + 0.5) },
      end,
      { x: end.x - 10 * Math.cos(a - 0.5), y: end.y - 10 * Math.sin(a - 0.5) },
    ],
    coral,
    2,
  )
  const pins = [
    {
      p: origin,
      text: name(c.from),
      role: c.kind === 'Request' ? 'Ask' : c.kind === 'Cover' ? 'Cover' : 'Sent',
      color: cyan,
    },
  ]
  ring(origin, cyan)
  for (const r of c.recipients) {
    const p = screen(r.position ?? find(r.to))
    line([origin, p], '#c0afff', 1.6, true)
    const path = r.trail?.map(screen)
    if (r.destination) {
      const stop = screen(r.destination.point)
      line([p, stop], gold, 1.4, true)
      const { x, y } = stop
      line(
        [
          { x, y: y - 6 },
          { x: x + 6, y },
          { x, y: y + 6 },
          { x: x - 6, y },
          { x, y: y - 6 },
        ],
        gold,
        2,
      )
    }
    if (path?.length) line(path, gold, 3)
    const tip = path?.at(-1) ?? p
    ring(tip, gold)
    pins.push({
      p: tip,
      text: name(r.to),
      role:
        r.result === 'Assisted'
          ? taskName(c.task)
          : r.result === 'Declined'
            ? 'Declined'
            : r.result === 'Moving'
              ? r.progress!.toFixed(1) + ' m'
              : r.arrived != null
                ? '+' + (r.arrived - c.sent).toFixed(3).replace(/0$/, '') + 's'
                : 'Sent',
      color: gold,
    })
  }
  const used: number[] = []
  for (const { p, text, role, color } of pins) {
    const wide = small ? 98 : 152,
      h = small ? 22 : 28,
      offset = small ? 9 : Math.min(88, width * 0.07)
    const left = p.x < width / 2
    const x = left ? offset : width - offset - wide
    let y = Math.max(82, Math.min(height - 72, p.y - (small ? 28 : 54)))
    const step = h + 6
    for (let i = 0; i < 14 && used.some((v) => Math.abs(v - y) < step); i++)
      y = y + step > height - 62 ? 82 : y + step
    if (used.some((v) => Math.abs(v - y) < step)) continue
    used.push(y)
    const edge = left ? x + wide : x
    line([{ x: edge, y }, { x: edge + (left ? 1 : -1) * (small ? 6 : 16), y }, p], color, 1.2)
    g.fillStyle = '#10191cf5'
    g.beginPath()
    g.roundRect(x, y - h / 2, wide, h, 4)
    g.fill()
    g.fillStyle = color
    g.fillRect(x, y - h / 2 + 2, 2, h - 4)
    g.textAlign = 'left'
    g.font = small ? '600 10px Terminal, monospace' : '600 13px Terminal, monospace'
    g.fillText(text, x + (small ? 6 : 11), y + 4, wide * 0.52)
    g.textAlign = 'right'
    g.font = small ? '500 9px Terminal, monospace' : '500 11px Terminal, monospace'
    g.fillStyle = '#e3ebeb'
    g.fillText(role, x + wide - (small ? 5 : 10), y + 4, wide * 0.36)
  }
  g.restore()
}
