import { building, durability, intersect, separated, type Bank, type Box, type Point } from './arena'
import { fieldBounds, type Bounds } from './bounds'
import { random } from './model'

export type Footprint = Pick<Box, 'x' | 'y' | 'w' | 'd'>
export type Road = { width: number; path: Point[] }
export interface Place extends Point {
  kind:
    | 'farm'
    | 'hamlet'
    | 'chapel'
    | 'compound'
    | 'checkpoint'
    | 'freight'
    | 'ruin'
    | 'quarry'
    | 'orchard'
    | 'wood'
    | 'hill'
    | 'sawmill'
    | 'gardens'
    | 'boulders'
  name: string
  radius: number
}
export interface Landscape {
  roads: Road[]
  rails: number[]
  plots: (Footprint & { crop?: 'orchard' | 'wheat' })[]
  // Only surveyed battlefields have named places and water. The channel is
  // painted from its course. Walkers and brush use the matching footprints.
  places?: Place[]
  // Standing crops and undergrowth that hide a crouching soldier.
  thickets?: (Point & { radius: number })[]
  river?: Road
  water?: Footprint[]
  bridges?: (Footprint & { along: 'x' | 'y'; kind: 'road' | 'rail' | 'foot' | 'ford' })[]
}

// The renderer, planting and building survey use the same right of way.
export function onRoute(land: Landscape, box: Footprint, margin = 0) {
  if (land.rails.some((y) => box.y - margin <= y + 1.6 && box.y + box.d + margin >= y - 1.6)) return true
  for (const { path, width } of land.roads) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      if (intersect(a, b.x - a.x, b.y - a.y, box, width / 2 + margin) !== Infinity) return true
    }
  }
  return false
}

function protectedGround(o: Box) {
  // Every possible casualty, ambulance, handoff, objective and alternate
  // shares this survey, even when a different task returns to the same site.
  if (o.x < 31 && o.x + o.w > 9 && o.y < 49 && o.y + o.d > 21) return true
  return [12, 16, 35, 54, 58].some((y) => intersect({ x: 50, y }, 0, 0, o, 2) !== Infinity)
}

export function generateSite(map: number, site: 1 | 2 | 3, seed: number, bounds: Bounds) {
  const rand = random(seed)
  const roll = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1))
  const side = rand() < 0.5 ? -1 : 1
  const full = fieldBounds(map, 6)
  const settlement = site === 2
  const industrial = map === 1 || map === 3
  const turn = side * roll(7, 14)
  const junction = roll(53, 66)
  const main: Road = {
    width: site === 1 ? 5 : settlement ? 3.8 : 2.8,
    path: [
      { x: full.left - 4, y: 35 + turn },
      { x: roll(0, 10), y: 35 + turn * 0.7 },
      { x: 27, y: 35 },
      { x: 50, y: 35 },
      { x: junction, y: 35 },
      { x: roll(80, 94), y: 35 - turn },
      { x: full.right + 4, y: 35 - turn * 0.6 },
    ],
  }
  const roads = [main]
  for (const d of [-1, 1]) {
    const x = settlement ? junction : d === side ? 50 : 27
    roads.push({
      width: settlement ? 3 : 1.8,
      path: [
        { x, y: 35 },
        { x: x + d * roll(3, 12), y: 35 + d * roll(16, 25) },
        { x: x + d * roll(10, 30), y: d < 0 ? full.top - 4 : full.bottom + 4 },
      ],
    })
  }
  const track = roll(8, 12)
  const rails =
    map === 1
      ? site === 1
        ? [track, track + 6, 64 - track, 70 - track]
        : settlement
          ? [track, 70 - track]
          : [35 + side * roll(14, 21)]
      : map === 3 && site === 1
        ? [35 + side * 25]
        : []
  if (settlement) {
    // A second street runs behind the houses and joins both approaches.
    const y = 35 + side * roll(17, 22)
    roads.push({
      width: 2.2,
      path: [{ x: 27, y: 35 }, { x: 32, y }, { x: junction + 13, y }, main.path[5]],
    })
  }
  if (site === 3) {
    // A trail off the main track curls through the outer woods or works.
    const trail = roads[1]
    const bend = trail.path[1]
    trail.path.splice(2, 0, { x: bend.x + roll(13, 22), y: bend.y - roll(3, 7) })
    const far = roads[2]
    far.path[2] = { x: full.right + 4, y: 35 + roll(17, 31) }
  }
  const land: Landscape = { roads, rails, plots: [] }
  const boxes: Box[] = []
  const banks: Bank[] = []

  // Only permanent structures live in the common footprint. Sample all trees
  // and slopes before clipping so changing rank cannot shuffle a landmark.
  function add(o: Box) {
    if (o.kind !== 'tree' && (o.x < 4 || o.x + o.w > 96 || o.y < 2 || o.y + o.d > 68)) return false
    if (o.shell && map === 2 && site === 1 && o.x + o.w > 17 && o.x < 83) return false
    if (protectedGround(o) || onRoute(land, o, 0.6) || !separated(boxes, o)) return false
    boxes.push(o)
    return true
  }
  function cover(kind: 'stone' | 'wood' | 'masonry', x: number, y: number, w: number, d: number) {
    return add({
      kind,
      x: x - w / 2,
      y: y - d / 2,
      w,
      d,
      h: kind === 'wood' ? 1.29 : kind === 'masonry' ? 2.45 : 1.04,
      integrity: durability(kind),
    })
  }
  function tree(x: number, y: number) {
    add({ kind: 'tree', x, y, w: 0.75, d: 0.75, h: map === 2 ? 5 : 4.4 })
  }

  // Keep a blast wall beside the single fuel track even on a crowded seed.
  if (map === 1 && site === 3) {
    for (const x of [72, 45, 87, 34]) if (cover('masonry', x, rails[0] + side * 5, 7, 0.8)) break
  }

  // Streets of houses face the green. Remote sites have scattered outposts,
  // rail corridors get long freight sheds, and the pass has small cabins.
  const homes = settlement ? [11, 9, 6, 10][map] : site === 1 ? [4, 4, 2, 4][map] : [3, 3, 1, 2][map]
  for (let i = 0; i < homes; i++) {
    const front = settlement && i < 6
    const w = roll(map === 1 ? 10 : 8, map === 2 ? 10 : 13)
    const d = roll(6, settlement ? 10 : 8)
    for (let j = 0; j < 28; j++) {
      const row = (i % 2 ? -1 : 1) * side
      const x =
        map === 2 && site === 1
          ? i === 0
            ? roll(9, 11)
            : roll(89, 91)
          : front && j < 10
            ? 37 + Math.floor(i / 2) * 18 + roll(-4, 4)
            : roll(12, 88)
      const y = 35 + row * (front && j < 10 ? roll(9, 15) : roll(8, 27))
      if (add(building(map, x, y, w, d))) break
    }
  }

  if (map === 0) {
    // Fences follow cadastral boundaries. On the orchard site they enclose
    // regular rows of trees, interrupted by the farm tracks.
    for (const sign of [-1, 1]) {
      let x = full.left + roll(1, 6)
      while (x < full.right) {
        const w = roll(12, 24),
          d = roll(17, 25)
        const y = sign < 0 ? 35 - roll(7, 11) - d : 35 + roll(7, 11)
        land.plots.push({ x, y, w, d })
        for (let k = 3; k < d - 2; k += 9) cover('stone', x, y + k, 0.8, 6)
        x += w + roll(2, 5)
      }
    }
  } else if (map === 1) {
    // Paired cargo stacks flank the actual tracks. A blast wall protects each
    // fuel bay on the isolated siding, leaving gaps between the bays.
    for (const y of rails) {
      const d = y < 35 ? 1 : -1
      for (let x = roll(7, 14); x < 94; x += roll(9, 15)) {
        if (site === 3) cover('masonry', x, y - d * 5, 7, 0.8)
        const stack = roll(1, 3)
        for (let j = 0; j < stack; j++) cover('wood', x + 4 * j, y + d * 4.2, 2, 2)
      }
    }
  } else if (map === 3) {
    // Timber is stacked in long parallel piles. At the kilns the enclosing
    // walls are broken into U-shaped bays with open ends and firing gaps.
    for (const sign of [-1, 1]) {
      for (let x = roll(12, 20); x < 94; x += roll(15, 20)) {
        const y = 35 + sign * roll(11, 23)
        if (site === 1) {
          for (let i = -1; i <= 1; i++) cover('wood', x, y + i * 4, roll(7, 11), 2)
        } else {
          cover('masonry', x, y + sign * 6, 10, 0.8)
          for (const offset of [-5, 5]) cover('masonry', x + offset, y, 0.8, 7)
        }
      }
    }
  }
  for (let i = 0; i < (industrial ? 25 : 17); i++) {
    const x = roll(6, 94),
      y = roll(4, 66)
    if (industrial && rand() < 0.65) cover('wood', x, y, 2, 2)
    else if (rand() < 0.5) cover('stone', x, y, roll(4, 7), 1)
    else cover('stone', x, y, 1, roll(4, 7))
  }

  // The saddle has two high shoulders. Pine Hollow has a ring of ridges
  // around an open floor, and the mining camp has short spoil banks.
  function bank(x: number, y: number, w: number, d: number, h: number) {
    if (
      boxes.some(
        (o) =>
          o.shell &&
          x + w > o.x - 1 &&
          x - w < o.x + o.w + 1 &&
          y + d > o.y - 1 &&
          y - d < o.y + o.d + 1,
      )
    )
      return
    banks.push([x, y, w, d, h])
  }
  if (map === 2) {
    for (const sign of [-1, 1]) {
      if (site === 1) bank(50 + sign * roll(1, 6), 35 + sign * 16, roll(19, 25), 12, 4.8)
      if (site === 3)
        for (const x of [14, 49, 84]) bank(x + roll(-5, 5), 35 + sign * roll(18, 25), 18, 14, 4)
      if (settlement) for (let i = 0; i < 6; i++) bank(roll(8, 92), 35 + sign * roll(7, 35), 8, 6, 2.5)
    }
  }
  for (let i = 0; i < (map === 2 ? 36 : 22); i++) {
    const x = roll(full.left, full.right),
      y = roll(full.top, full.bottom)
    if (industrial && y > 6 && y < 64) continue
    bank(x, y, roll(8, 16), roll(7, 12), 0.75 + rand() * (map === 2 ? 2.1 : 0.9))
  }

  if (map === 0 && site === 3) {
    for (const { x, y, w, d } of land.plots)
      for (let i = 3; i < w - 1; i += 4) for (let j = 2; j < d - 1; j += 4.5) tree(x + i, y + j)
  }
  const clusters = map === 2 ? [0, 30, 23, 43][site] : industrial ? 10 : 14
  for (let i = 0; i < clusters; i++) {
    const x = roll(full.left, full.right),
      y = roll(full.top, full.bottom)
    for (let j = 0; j < (map === 2 ? 5 : 3); j++) tree(x + roll(-7, 7), y + roll(-6, 6))
  }
  const visible = boxes.filter(
    (o) =>
      o.kind !== 'tree' ||
      (o.x >= bounds.left + 5 &&
        o.x + o.w <= bounds.right - 5 &&
        o.y >= bounds.top + 2 &&
        o.y + o.d <= bounds.bottom - 2),
  )
  return { boxes: visible, banks, land }
}
