import { building, durability, separated, type Bank, type Box } from './arena'
import { fieldBounds, type Bounds } from './bounds'
import { random } from './model'
import { onRoute, type Landscape } from './siteTerrain'

// Keep the old survey intact. Extend the existing road ends, then connect
// both flanks to the through road outside the original settlement.
function roadNetwork(map: number, full: Bounds, rand: () => number, existing?: Landscape) {
  const land: Landscape = existing ?? {
    roads: [
      {
        width: 3,
        path: [
          { x: 0, y: 35 },
          { x: 100, y: 35 },
        ],
      },
    ],
    rails: map === 1 ? [9, 28, 42, 61] : map === 3 ? [6, 64] : [],
    plots: [],
  }
  const main = land.roads[0].path
  main.unshift({ x: full.left - 4, y: main[0].y })
  main.push({ x: full.right + 4, y: main.at(-1)!.y })
  for (const { path } of land.roads.slice(1)) {
    const { x, y } = path.at(-1)!
    if (x > 100) path.push({ x: full.right + 4, y })
    else if (y < 0 || y > 70) path.push({ x, y: y < 0 ? full.top - 4 : full.bottom + 4 })
  }
  for (const side of [-1, 1]) {
    const y = 35 + side * (44 + rand() * 3)
    land.roads.push({
      width: map === 2 ? 1.6 : 2.4,
      path: [
        { x: -18, y: 35 },
        { x: -18, y: y - side * 10 },
        { x: -5, y },
        { x: 32, y: y + rand() * 5 - 2.5 },
        { x: 68, y: y - side * 4 },
        { x: 105, y },
        { x: 118, y: y - side * 10 },
        { x: 118, y: 35 },
      ],
    })
    if (map === 0) {
      for (let x = full.left + 3; x < full.right - 22; x += 25) {
        land.plots.push({ x, y: side < 0 ? y - 25 : y + 3, w: 21, d: 22 })
      }
    }
  }
  return land
}

export function outskirts(
  map: number,
  seed: number,
  bounds: Bounds,
  core: Box[],
  banks: Bank[],
  existing?: Landscape,
) {
  const rand = random(seed ^ 0x6df48513)
  const full = fieldBounds(map, 6, true)
  const land = roadNetwork(map, full, rand, existing)
  const boxes = core.filter(
    (o) =>
      o.kind !== 'tree' || (o.x >= 0 && o.x <= 100 && o.y >= 0 && o.y <= 70) || !onRoute(land, o, 0.6),
  )
  function add(o: Box) {
    if (onRoute(land, o, 0.6) || !separated(boxes, o)) return false
    boxes.push(o)
    return true
  }
  function cover(kind: 'wood' | 'masonry' | 'stone', x: number, y: number, w: number, d: number) {
    add({
      kind,
      x: x - w / 2,
      y: y - d / 2,
      w,
      d,
      h: kind === 'wood' ? 1.29 : kind === 'stone' ? 1.04 : 2.45,
      integrity: durability(kind),
    })
  }
  // The smallest new field includes these buildings and firing positions.
  // Append homes in a fixed order so saved roof and damage indices survive.
  for (const end of [-1, 1]) {
    const x = 50 + end * 59
    const first = rand() < 0.5 ? -1 : 1
    for (let i = 0; i < 25; i++) {
      const y = 35 + (i % 2 ? -first : first) * (12 + Math.floor(rand() * 21))
      const home = building(map, x, y, map === 1 ? 10 : 8, 7)
      if (
        banks.some(
          ([cx, cy, w, d]) => Math.abs(cx - x) < w + home.w / 2 && Math.abs(cy - y) < d + home.d / 2,
        )
      )
        continue
      if (add(home)) break
    }
    for (const y of [5, 19, 35, 51, 65]) {
      if (map === 1) {
        for (const dx of [-3, 1, 5]) cover('wood', x + dx, y, 2, 2)
      } else if (map === 3) {
        cover('masonry', x + 4 * end, y, 1, 8)
        cover('wood', x - end, y, 5, 2)
      } else {
        cover('stone', x, y, 1, 7)
        cover('stone', x - 5 * end, y + 3, 6, 1)
      }
    }
  }
  for (const side of [-1, 1]) {
    // Broken boundaries leave crossing gaps on both sides of the track.
    for (let x = 4; x <= 100; x += 16) {
      const y = 35 + side * (37 + rand() * 2)
      if (map === 0) cover('stone', x, y, 10, 1)
      else if (map === 1) {
        cover('masonry', x, y, 8, 0.8)
        cover('wood', x + 7, y, 2, 2)
      } else if (map === 2) cover('stone', x, y, 1, 6)
      else {
        cover('wood', x, y, 8, 2)
        cover('wood', x, y + side * 4, 8, 2)
      }
    }
    // The higher tiers reveal the outer ridgelines and the woods beyond.
    for (let i = 0; i < 9; i++) {
      const x = full.left + 10 + (i * (full.width - 20)) / 8
      const y = 35 + side * (59 + rand() * 12)
      banks.push([x, y, 12 + rand() * 8, 10 + rand() * 4, [1.8, 1.25, 3.9, 1.5][map]])
    }
    // Shelter the exposed approaches on either side of the through road.
    for (const y of [2, 68]) {
      banks.push([50 + side * 92, y, 11, 14, [2, 1.6, 3.7, 1.8][map]])
    }
    for (let i = 0; i < 12; i++) {
      const flank = i < 8
      const x = flank ? full.left + rand() * full.width : 50 + side * (74 + rand() * 24)
      const y = flank ? 35 + side * (48 + rand() * 26) : rand() * 70
      for (let j = 0; j < (map === 2 ? 5 : 3); j++) {
        add({
          kind: 'tree',
          x: x + j * 3.5,
          y: map === 0 ? y : y + rand() * 10 - 5,
          w: 0.75,
          d: 0.75,
          h: map === 2 ? 5 : 4.4,
        })
      }
    }
  }
  return {
    banks,
    land,
    boxes: boxes.filter(
      (o) =>
        o.kind !== 'tree' ||
        (o.x >= bounds.left + 5 &&
          o.x + o.w <= bounds.right - 5 &&
          o.y >= bounds.top + 2 &&
          o.y + o.d <= bounds.bottom - 2),
    ),
  }
}
