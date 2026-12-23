export type Point = { x: number; y: number; lift?: number }
export const storey = 3.15
export type Stair = { lower: Point; upper: Point; home: Box }
// Classic recordings pass their original map number. The living battlefield
// supplies the environment so old maps keep their exact height functions.
export type Bank = [number, number, number, number, number]
export type Terrain = number | { map: number; banks?: Bank[]; site?: number }
export const altitude = (map: Terrain, p: Point) => elevation(map, p.x, p.y) + (p.lift ?? 0)
export function inside(o: Pick<Box, 'x' | 'y' | 'w' | 'd'>, p: Point, inset = 0) {
  return p.x >= o.x + inset && p.x <= o.x + o.w - inset && p.y >= o.y + inset && p.y <= o.y + o.d - inset
}
export interface CoverState extends Point {
  w: number
  d: number
  base: number
  health: number[]
  hinges?: number[]
  shed?: Set<number>
  fractures?: import('./bending').Fracture[]
  marks: (Point & { height: number; section: number })[]
}
export interface Box extends Point {
  part?: 'door' | 'sill' | 'lintel' | 'deck' | 'wall'
  upper?: boolean
  // An unopened building uses its envelope for navigation. The projectile
  // solver checks its walls individually, including the far wall.
  shell?: Box[]
  // Each strip of a gable roof rests on the two opposing eaves.
  roof?: {
    cracks?: Map<number, import('./channels').Channel[]>
    holes?: Map<number, import('./channels').Channel[]>
    North?: number[]
    South?: number[]
    y: number
    d: number
    released: Set<number>
    dropped: Set<number>
  }
  face?: 'North' | 'South' | 'East' | 'West'
  base?: number
  structure?: CoverState
  frame?: import('./structure').HouseFrame
  integrity?: number
  w: number
  d: number
  h: number
  kind: 'stone' | 'wood' | 'house' | 'tree' | 'masonry'
}
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const objective = (defend: boolean) => ({ x: defend ? 27 : 50, y: 35 })
export const radius = 9
export type Placement = Point & { shape: 'crate' | 'horizontal' | 'vertical' }
export function durability(kind: Box['kind']) {
  switch (kind) {
    case 'wood':
      return 2.1
    case 'stone':
      return 3
    case 'masonry':
      return 3.25
    case 'house':
      return 2.4
    case 'tree':
      return undefined
  }
}
export function piece({ shape, x, y }: Placement): Box {
  const wood = shape === 'crate'
  const w = wood ? 2 : shape === 'vertical' ? 1 : 6,
    d = wood ? 2 : shape === 'vertical' ? 6 : 1
  return {
    kind: wood ? 'wood' : 'stone',
    x: x - w / 2,
    y: y - d / 2,
    w,
    d,
    h: wood ? 1.29 : 1.04,
    integrity: durability(wood ? 'wood' : 'stone'),
  }
}
// Keep deployment strips, both objective centres and a walkable gap around props clear.
export function fits(boxes: Box[], b: Box) {
  const { x, y, w, d } = b
  return (
    x >= 10 &&
    x + w <= 90 &&
    y >= 2 &&
    y + d <= 68 &&
    [27, 50].every((cx) => intersect({ x: cx, y: 35 }, 0, 0, b, 1.25) === Infinity) &&
    boxes.every((o) => x >= o.x + o.w + 1 || x + w + 1 <= o.x || y >= o.y + o.d + 1 || y + d + 1 <= o.y)
  )
}
export function separated(boxes: Box[], b: Box) {
  return boxes.every(
    (o) =>
      b.x >= o.x + o.w + 1.5 ||
      b.x + b.w + 1.5 <= o.x ||
      b.y >= o.y + o.d + 1.5 ||
      b.y + b.d + 1.5 <= o.y,
  )
}

export function building(map: number, cx: number, cy: number, w: number, d: number): Box {
  const x = cx - w / 2,
    y = cy - d / 2,
    h = storey
  const wall = 0.42
  const base = elevation(map, cx, cy)
  const roof = { y, d, released: new Set<number>(), dropped: new Set<number>() }
  function side(face: Box['face'], x: number, y: number, w: number, d: number): Box {
    return {
      kind: 'house',
      face,
      x,
      y,
      w,
      d,
      h,
      base,
      roof: face === 'North' || face === 'South' ? roof : undefined,
      integrity: durability('house'),
    }
  }
  // Butt joints keep the four corners solid without overlapping volumes.
  return {
    kind: 'house',
    x,
    y,
    w,
    d,
    h,
    base,
    shell: [
      side('North', x, y, w, wall),
      side('South', x, y + d - wall, w, wall),
      side('West', x, y + wall, wall, d - 2 * wall),
      side('East', x + w - wall, y + wall, wall, d - 2 * wall),
    ],
  }
}

export function arena(map: number, extra: Placement[] = [], living = false) {
  const boxes: Box[] = []
  function add(kind: Box['kind'], x: number, y: number, w: number, d: number, h: number) {
    boxes.push({
      integrity: durability(kind),
      kind,
      x: x - w / 2,
      y: y - d / 2,
      w,
      d,
      h,
    })
  }
  for (const side of [0, 1]) {
    const mirror = (n: number) => (side ? 100 - n : n)
    const turn = (n: number) => (side ? 70 - n : n)
    const house = (x: number, y: number, w: number, d: number) =>
      boxes.push(building(map, mirror(x), turn(y), w, d))
    const wall = (x: number, y: number, w: number, d: number) =>
      add('stone', mirror(x), turn(y), w, d, 1.04)
    const crate = (x: number, y: number) => add('wood', mirror(x), turn(y), 2, 2, 1.29)
    if (map === 0) {
      if (living) {
        house(32, 35, 10, 9)
        house(47, 22, 10, 9)
      }
      house(30, 14, 11, 8)
      house(13, 54, 8, 6)
      wall(25, 28, 1, 7)
      wall(35, 46, 1, 8)
      wall(34, 49.5, 7, 1)
      crate(26, 47)
      crate(41, 26)
      crate(39, 24)
    } else if (map === 1) {
      if (living) house(38, 37, 10, 9)
      house(24, 22, 10, 8)
      house(39, 54, 13, 8)
      house(47, 13, 7, 5)
      wall(18, 43, 1, 6)
      wall(35, 27, 1, 7)
      wall(37, 30, 5, 1)
      crate(26, 40)
      crate(29, 42)
      crate(41, 45)
    } else if (map === 3) {
      if (living) house(33, 22, 10, 8)
      house(18, 13, 11, 9)
      house(32, 55, 14, 8)
      wall(25, 29, 1, 7)
      wall(32, 41, 1, 8)
      crate(28, 37)
      crate(28, 39)
      crate(39, 28)
      // Roofless factory at the objective. Open doors on all four sides.
      const masonry = (x: number, y: number, w: number, d: number) =>
        add('masonry', mirror(x), turn(y), w, d, 2.85)
      masonry(40, 30, 0.65, 7)
      masonry(40, 40, 0.65, 7)
      masonry(44, 26.5, 8, 0.65)
      masonry(56, 26.5, 8, 0.65)
      masonry(47, 30, 0.55, 3.3)
      crate(44, 37.5)
      crate(46.1, 37.5)
      crate(52, 31)
      // Leave the center corridor clear.
    } else {
      if (living) house(19, 19, 9, 7)
      else house(41, 17, 8, 6)
      wall(30, 23, 1, 10)
      wall(25, 46, 1, 7)
      wall(29, 43, 8, 1)
      crate(18, 29)
      crate(32, 30)
      crate(39, 39)
      crate(41, 41)
    }
    if (map !== 3) wall(46, side ? 31 : 32, 1, 4)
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
  if (map === 2) {
    for (const [x, y] of [
      [29, 39],
      [34, 41],
      [37, 32],
      [43, 30],
      [64, 42],
      [68, 40],
      [56, 27],
      [71, 33],
      [72, 26],
      [30, 53],
      [55, 13],
      [58, 17],
    ]) {
      add('tree', x, y, 0.68, 0.68, 5)
    }
  }
  if (living) {
    // Keep trunks and props out of the rooms and their doorways.
    const homes = boxes.filter((o) => o.shell)
    for (let i = boxes.length - 1; i >= 0; i--) {
      const o = boxes[i]
      if (
        !o.shell &&
        homes.some(
          (h) =>
            o.x < h.x + h.w + 0.9 &&
            o.x + o.w > h.x - 0.9 &&
            o.y < h.y + h.d + 0.9 &&
            o.y + o.d > h.y - 0.9,
        )
      )
        boxes.splice(i, 1)
    }
  }
  for (const entry of extra.slice(0, 16)) {
    const box = piece(entry)
    if (fits(boxes, box)) boxes.push(box)
  }
  if (living)
    for (const box of boxes) {
      box.base = elevation({ map }, box.x + box.w / 2, box.y + box.d / 2)
      for (const side of box.shell ?? []) side.base = box.base
    }
  return boxes
}
// Slab intersection with a finite motion segment. Returns the first fraction of the segment inside the box.
export function intersect(
  a: Point,
  dx: number,
  dy: number,
  b: Pick<Box, 'x' | 'y' | 'w' | 'd'>,
  pad = 0,
) {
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
  if (Math.abs((a.lift ?? 0) - (b.lift ?? 0)) > 1.5) return false
  return !boxes.some(
    (o) =>
      o.part !== 'deck' &&
      o.part !== 'lintel' &&
      (height > 0 || o.part !== 'door') &&
      !!o.upper === !!a.lift &&
      o.h > height &&
      intersect(a, b.x - a.x, b.y - a.y, o, pad) <= 1,
  )
}
// Visibility graph around expanded footprints. Reused by all soldiers in a battle.
export class Paths {
  private floors = new Map<Stair, Paths>()
  private visible: (a: Point, b: Point, pad: number) => boolean
  nodes: Point[] = []
  links: number[][] = []
  constructor(
    public boxes: Box[],
    public stairs: Stair[] = [],
    floor?: Box,
  ) {
    // Build a small independent graph per upper floor. Restrict corners to
    // the slab even after a breach removes an exterior wall.
    for (const stair of stairs) {
      const walls = boxes.filter((o) => o.upper && inside(stair.home, o, -0.01))
      this.floors.set(stair, new Paths(walls, [], stair.home))
    }
    const interior = boxes.some((o) => o.part)
    if (interior) {
      // A continuous run of wall and window sills needs only two ends
      // in the walking graph. Preserve the independent ballistics boxes.
      const walking: Box[] = []
      for (const o of boxes) {
        if (!!o.upper !== !!floor || o.part === 'deck' || o.part === 'lintel' || o.part === 'door')
          continue
        const last = walking.at(-1)
        if (
          o.part &&
          last?.part &&
          last.x === o.x &&
          last.w === o.w &&
          Math.abs(last.y + last.d - o.y) < 1e-6
        )
          walking[walking.length - 1] = { ...last, d: last.d + o.d }
        else walking.push(o)
      }
      this.boxes = boxes = walking
    }
    for (const b of boxes)
      for (const x of [b.x - 0.6, b.x + b.w + 0.6])
        for (const y of [b.y - 0.6, b.y + b.d + 0.6]) {
          const p = floor ? { x, y, lift: storey } : { x, y }
          if (floor && !inside(floor, p, 0.8)) continue
          if (clear(boxes, p, p, 0, 0.4)) this.nodes.push(p)
        }
    if (interior) {
      // The walking list already contains one floor and no doors. Reject
      // distant boxes before running the slab test for each pair of corners.
      const barriers = boxes
        .filter((o) => o.h > 0)
        .map((o) => ({
          o,
          left: o.x - 0.4,
          right: o.x + o.w + 0.4,
          top: o.y - 0.4,
          bottom: o.y + o.d + 0.4,
        }))
      // Reuse the same broad phase for the first and last leg of a
      // route. Dense woodlands have over a thousand possible corners.
      this.visible = (a, b, pad) => {
        const left = Math.min(a.x, b.x),
          right = Math.max(a.x, b.x)
        const top = Math.min(a.y, b.y),
          bottom = Math.max(a.y, b.y)
        for (const wall of barriers) {
          if (wall.left > right || wall.right < left || wall.top > bottom || wall.bottom < top) continue
          if (intersect(a, b.x - a.x, b.y - a.y, wall.o, pad) <= 1) return false
        }
        return true
      }
      this.links = this.nodes.map(() => [])
      for (let i = 0; i < this.nodes.length; i++)
        for (let j = 0; j < i; j++)
          if (this.visible(this.nodes[i], this.nodes[j], 0.4)) {
            this.links[i].push(j)
            this.links[j].push(i)
          }
      return
    }
    this.visible = (a, b, pad) => clear(boxes, a, b, 0, pad)
    this.links = this.nodes.map((p, i) =>
      this.nodes.flatMap((q, j) => (i !== j && clear(boxes, p, q, 0, 0.4) ? [j] : [])),
    )
  }
  find(a: Point, b: Point): Point[] {
    if (a.lift || b.lift) {
      const start = a.lift ? this.stairs.find((s) => inside(s.home, a, 0.75)) : undefined
      const end = b.lift ? this.stairs.find((s) => inside(s.home, b, 0.8)) : undefined
      if ((a.lift && !start) || (b.lift && !end)) return []
      if (start && start === end) return this.floors.get(start)!.route(a, b)
      const path = this.route(start?.lower ?? a, end?.lower ?? b)
      if (!path.length) return []
      if (start) {
        const out = this.floors.get(start)!.route(a, start.upper)
        if (!out.length) return []
        path.unshift(...out, start.lower)
      }
      if (end) {
        const entry = this.floors.get(end)!.route(end.upper, b)
        if (!entry.length) return []
        path.push(end.upper, ...entry)
      }
      return path
    }
    return this.route(a, b)
  }
  private route(a: Point, b: Point) {
    if (this.visible(a, b, 0.38)) return [b]
    const score = this.nodes.map((p) => (this.visible(a, p, 0.38) ? distance(a, p) : Infinity))
    const prev = this.nodes.map(() => -1)
    const visited = new Uint8Array(score.length)
    for (;;) {
      let best = Infinity,
        u = -1
      for (let i = 0; i < score.length; i++)
        if (score[i] < best && !visited[i]) {
          best = score[i]
          u = i
        }
      if (u < 0) return []
      if (this.visible(this.nodes[u], b, 0.38)) {
        const path = [b]
        while (u !== -1) {
          path.unshift(this.nodes[u])
          u = prev[u]
        }
        return path
      }
      visited[u] = 1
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

// Terrain heights in meters. The same surface drives vision, rounds and rendering.
// Finite slopes leave a level foundation below the village and yard buildings.
// Each bank has a counterpart on the opposite approach.
const banks = [
  [
    [19, 37, 6, 11, 1.85],
    [42, 42, 6, 10, 2.1],
    [39, 14, 3.4, 8, 0.85],
  ],
  [
    [26, 32, 6, 5, 1.75],
    [14, 52, 8, 5, 1.3],
    [44, 24, 6, 6, 1.65],
  ],
  [],
  [
    [15, 29, 5, 10, 1.5],
    [33, 12, 9, 5.8, 2.4],
    [20, 51, 4, 9, 1.7],
  ],
].map((list) =>
  list.flatMap(([x, y, w, d, h]) => [
    [x, y, w, d, h],
    [100 - x, 70 - y, w, d, h],
  ]),
)

function bankHeight(slopes: number[][], x: number, y: number, merge = false) {
  let height = 0
  for (const bank of slopes) {
    const dx = (x - bank[0]) / bank[2]
    if (Math.abs(dx) >= 1) continue
    const dy = (y - bank[1]) / bank[3]
    const t = 1 - dx * dx - dy * dy
    if (t > 0) {
      const z = bank[4] * t * t
      // Each new slope has a gradient below one. Take the higher surface at
      // overlaps so a projected row still identifies exactly one ground point.
      height = merge ? Math.max(height, z) : height + z
    }
  }
  return height
}

export function elevation(map: Terrain, x: number, y: number): number {
  const extra = typeof map !== 'number' && map.banks ? bankHeight(map.banks, x, y, !!map.site) : 0
  if (typeof map !== 'number' && map.site) return extra
  if (typeof map !== 'number' && map.map !== 2) {
    return extra + bankHeight(banks[map.map], x, y)
  }
  if (typeof map === 'number' && map !== 2) return 0
  const ridge = (cx: number, cy: number, width: number, depth: number) =>
    Math.exp(-(((x - cx) / width) ** 2 + ((y - cy) / depth) ** 2))
  return (
    3.5 * ridge(39, 24, 10, 10) +
    3.5 * ridge(61, 46, 10, 10) +
    1.6 * ridge(50, 12, 27, 8) +
    1.6 * ridge(50, 58, 27, 8) +
    extra
  )
}
// A surviving fragment keeps the original foundation height on a slope.
export function foundation(map: Terrain, box: Box) {
  return box.structure?.base ?? box.base ?? elevation(map, box.x + box.w / 2, box.y + box.d / 2)
}
export function sight(boxes: Box[], map: Terrain, from: Point, to: Point, eye: number, aim: number) {
  // Test each footprint at the lowest point of the line inside it. Tracing
  // from the lower endpoint handles both faces and descending top strikes.
  const start = altitude(map, from) + eye
  const finish = altitude(map, to) + aim
  const a = start <= finish ? from : to,
    b = start <= finish ? to : from
  const origin = Math.min(start, finish),
    dz = Math.abs(finish - start)
  const dx = b.x - a.x,
    dy = b.y - a.y
  if (map === 2 || typeof map !== 'number') {
    const samples = Math.ceil(distance(a, b) / 1.5)
    for (let i = 1; i < samples; i++) {
      const t = i / samples
      if (elevation(map, a.x + t * dx, a.y + t * dy) >= origin + dz * t) return false
    }
  }
  for (const o of boxes) {
    const t = intersect(a, dx, dy, o)
    if (t > 1) continue
    const base = foundation(map, o)
    if (origin + dz * t >= base + o.h) continue
    // An ascending ray can enter the footprint below a sill or a suspended floor.
    if (o.part && origin + dz * (1 - intersect(b, -dx, -dy, o)) < base) continue
    return false
  }
  return true
}
