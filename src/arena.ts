export type Point = { x: number; y: number }
export interface Box extends Point {
  w: number
  d: number
  h: number
  kind: 'stone' | 'wood' | 'house' | 'tree'
}
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const objective = (defend: boolean) => ({ x: defend ? 27 : 50, y: 35 })
export const radius = 9
export function arena(map: number) {
  const boxes: Box[] = []
  function add(kind: Box['kind'], x: number, y: number, w: number, d: number, h: number) {
    boxes.push({ kind, x: x - w / 2, y: y - d / 2, w, d, h })
  }
  for (const side of [0, 1]) {
    const mirror = (n: number) => (side ? 100 - n : n)
    const turn = (n: number) => (side ? 70 - n : n)
    const house = (x: number, y: number, w: number, d: number) =>
      add('house', mirror(x), turn(y), w, d, 4)
    const wall = (x: number, y: number, w: number, d: number) =>
      add('stone', mirror(x), turn(y), w, d, 1.04)
    const crate = (x: number, y: number) => add('wood', mirror(x), turn(y), 2, 2, 1.29)
    if (map === 0) {
      house(30, 14, 11, 8)
      house(13, 54, 8, 6)
      wall(25, 28, 1, 7)
      wall(35, 46, 1, 8)
      wall(34, 49.5, 7, 1)
      crate(26, 47)
      crate(41, 26)
      crate(39, 24)
    } else if (map === 1) {
      house(24, 22, 10, 8)
      house(39, 54, 13, 8)
      house(47, 13, 7, 5)
      wall(18, 43, 1, 6)
      wall(35, 27, 1, 7)
      wall(37, 30, 5, 1)
      crate(26, 40)
      crate(29, 42)
      crate(41, 45)
    } else {
      house(41, 17, 8, 6)
      wall(30, 23, 1, 10)
      wall(25, 46, 1, 7)
      wall(29, 43, 8, 1)
      crate(18, 29)
      crate(32, 30)
      crate(39, 39)
      crate(41, 41)
    }
    wall(46, side ? 31 : 32, 1, 4)
    wall(16, 19, 6, 1)
    for (const [x, y] of [
      [12, 13],
      [16, 8],
      [19, 13],
      [5, 57],
      [25, 60],
      [32, 55],
      [45, 7],
      [7, 9],
      [22, 6],
      [39, 58],
      [9, 26],
    ])
      add('tree', mirror(x), turn(y), 0.75, 0.75, 4.4)
  }
  return boxes
}
// Slab intersection with a finite motion segment. Returns the first fraction of the segment inside the box.
export function intersect(a: Point, dx: number, dy: number, b: Box, pad = 0) {
  let enter = 0,
    exit = 1
  if (dx === 0) {
    if (a.x < b.x - pad || a.x > b.x + b.w + pad) return Infinity
  } else {
    const p = (b.x - pad - a.x) / dx,
      q = (b.x + b.w + pad - a.x) / dx
    enter = Math.max(enter, Math.min(p, q))
    exit = Math.min(exit, Math.max(p, q))
  }
  if (enter > exit) return Infinity
  if (dy === 0) {
    if (a.y < b.y - pad || a.y > b.y + b.d + pad) return Infinity
  } else {
    const p = (b.y - pad - a.y) / dy,
      q = (b.y + b.d + pad - a.y) / dy
    enter = Math.max(enter, Math.min(p, q))
    exit = Math.min(exit, Math.max(p, q))
  }
  return enter > exit ? Infinity : enter
}
export function clear(boxes: Box[], a: Point, b: Point, height: number, pad = 0) {
  return !boxes.some((o) => o.h > height && intersect(a, b.x - a.x, b.y - a.y, o, pad) <= 1)
}
// Visibility graph around expanded footprints. Reused by all soldiers in a battle.
export class Paths {
  nodes: Point[] = []
  links: number[][] = []
  constructor(public boxes: Box[]) {
    for (const b of boxes)
      for (const x of [b.x - 0.6, b.x + b.w + 0.6])
        for (const y of [b.y - 0.6, b.y + b.d + 0.6]) {
          const p = { x, y }
          if (clear(boxes, p, p, 0, 0.4)) this.nodes.push(p)
        }
    this.links = this.nodes.map((p, i) =>
      this.nodes.flatMap((q, j) => (i !== j && clear(boxes, p, q, 0, 0.4) ? [j] : [])),
    )
  }
  find(a: Point, b: Point) {
    if (clear(this.boxes, a, b, 0, 0.38)) return [b]
    const score = this.nodes.map((p) => (clear(this.boxes, a, p, 0, 0.38) ? distance(a, p) : Infinity))
    const prev = this.nodes.map(() => -1)
    const visited = new Set<number>()
    for (;;) {
      let best = Infinity,
        u = -1
      for (let i = 0; i < score.length; i++)
        if (!visited.has(i) && score[i] < best) {
          best = score[i]
          u = i
        }
      if (u < 0) return []
      if (clear(this.boxes, this.nodes[u], b, 0, 0.38)) {
        const path = [b]
        while (u !== -1) {
          path.unshift(this.nodes[u])
          u = prev[u]
        }
        return path
      }
      visited.add(u)
      for (const v of this.links[u]) {
        const s = best + distance(this.nodes[u], this.nodes[v])
        if (s < score[v]) {
          score[v] = s
          prev[v] = u
        }
      }
    }
  }
}
