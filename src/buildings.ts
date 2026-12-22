import { distance, inside, intersect, storey, type Box, type Point, type Stair } from './arena'
import type { Battle, Unit } from './sim'

// The map editor reserves the entire footprint. In play the walls, sills,
// doors and floor slabs are separate solids from the first frame.
export function interiors(envelopes: Box[]) {
  const stairs: Stair[] = []
  const boxes: Box[] = []
  for (const home of envelopes) {
    if (!home.shell) {
      boxes.push(home)
      continue
    }
    const { x, y, w, d } = home
    const cx = x + w / 2,
      cy = y + d / 2
    const tall = d >= 8
    const base = home.base!
    for (const upper of tall ? [false, true] : [false]) {
      const z = base + (upper ? storey : 0)
      for (const wall of home.shell) {
        if (wall.w > wall.d) {
          boxes.push({
            ...wall,
            base: z,
            upper,
            part: 'wall',
            roof: upper === tall ? wall.roof : undefined,
          })
          continue
        }
        const panel = (start: number, end: number, part: Box['part'], h = storey, rise = 0) => {
          if (end <= start) return
          const door = part === 'door'
          boxes.push({
            ...wall,
            upper,
            y: start,
            d: end - start,
            h,
            base: z + rise,
            part,
            ...(door ? { kind: 'wood', w: 0.16, x: wall.x + 0.13, integrity: 0.42 } : {}),
          })
        }
        // The window has a real low parapet. A crouching figure can peek
        // over it but cannot walk through it. The top room overlooks the road.
        const gap = (mid: number, width: number, door: boolean) => {
          const a = mid - width / 2,
            b = mid + width / 2
          panel(a, b, door ? 'door' : 'sill', door ? 2.35 : 0.86)
          panel(a, b, 'lintel', storey - 2.35, 2.35)
          return b
        }
        let start = wall.y
        if (!upper) {
          const width = Math.min(1.32, d / 2 - 1.75)
          const window = cy - 1.2 - width / 2
          panel(start, window - width / 2, 'wall')
          start = gap(window, width, false)
        }
        const width = upper ? d * 0.54 : 2
        panel(start, cy - width / 2, 'wall')
        start = gap(cy, width, !upper)
        panel(start, wall.y + wall.d, 'wall')
      }
    }
    if (!tall) continue
    const sy = cy - 1.85
    stairs.push({ home, lower: { x: cx - 1.25, y: sy }, upper: { x: cx + 1.25, y: sy, lift: storey } })
    const slab = (x: number, y: number, w: number, d: number) =>
      boxes.push({ kind: 'house', part: 'deck', x, y, w, d, base: base + storey - 0.19, h: 0.19 })
    slab(x, y, w, sy - 0.75 - y)
    slab(x, sy + 0.75, w, y + d - sy - 0.75)
    slab(x, sy - 0.75, w / 2 - 1.25, 1.5)
    slab(cx + 1.25, sy - 0.75, w / 2 - 1.25, 1.5)
    // Divide the ground floor, leaving a broad passage between rooms.
    boxes.push({
      kind: 'house',
      part: 'wall',
      x: cx - 0.14,
      y: cy + 1.15,
      w: 0.28,
      d: d / 2 - 1.57,
      h: storey,
      base,
      integrity: 1.5,
    })
  }
  return { boxes, stairs }
}

export function overwatch(stairs: Stair[], u: Unit, center: Point) {
  const approach = stairs.filter(({ home }) => (u.side ? home.x > center.x : home.x + home.w < center.x))
  const score = ({ lower }: Stair) => distance(u, lower) * 0.52 + distance(lower, center)
  const stair = approach.sort((a, b) => score(a) - score(b))[0]
  if (!stair) return
  const { home } = stair
  return { x: u.side ? home.x + 1.12 : home.x + home.w - 1.12, y: home.y + home.d / 2, lift: storey }
}

export function openDoor(b: Battle, u: Unit, q: Point) {
  if (u.lift) return
  for (const door of b.boxes) {
    if (door.part !== 'door' || intersect(u, q.x - u.x, q.y - u.y, door, 0.52) > 1) continue
    b.boxes.splice(b.boxes.indexOf(door), 1)
    b.environment!.open.push(door)
    b.environment!.changed()
    b.log(b.name(u) + ' · Opened door', 'neutral', u)
    return
  }
}

// Finish the current flight even if a support failure invalidates the
// remainder of the route. No other movement can change a soldier's level.
export function climb(b: Battle, u: Unit, p: Point | undefined, dt: number) {
  if (!u.stair && p && !!p.lift !== !!u.lift) {
    const stair = b.paths.stairs.find((s) => inside(s.home, u) && (s.lower === p || s.upper === p))
    if (!stair) {
      u.path = []
      return true
    }
    u.stair = { from: u.lift ? stair.upper : stair.lower, to: p, progress: 0 }
    u.velocity.x = u.velocity.y = 0
  }
  const step = u.stair
  if (!step) return false
  const { from, to } = step
  const t = (step.progress = Math.min(1, step.progress + dt / 2.5))
  u.moving = true
  u.movingTime += dt
  u.x = from.x + (to.x - from.x) * t
  u.y = from.y + (to.y - from.y) * t
  u.lift = storey * (to.lift ? t : 1 - t)
  u.fatigue = Math.min(100, u.fatigue + dt * (to.lift ? 3 : 1))
  if (t === 1) {
    u.stair = undefined
    u.path = []
    b.log(b.name(u) + (u.lift ? ' · Upstairs' : ' · Ground floor'), 'neutral', u)
  }
  return true
}
