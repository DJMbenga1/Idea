import { elevation, type Point, type Terrain } from './arena'
import { fieldBounds, type Bounds } from './bounds'

export function projectedRow(map: Terrain, p: Point) {
  return p.y - elevation(map, p.x, p.y)
}

// Original districts add overlapping banks. Several points on a steep slope
// can therefore share one screen row. The landscape paints south over north.
// Cache the same columns used by the half-metre cursor and flare light grid.
const profiles = new WeakMap<object, Map<number, Float64Array>>()
const samplesPerMetre = 4

export function groundPoint(map: Terrain, x: number, row: number, bounds?: Bounds) {
  let low = row
  let high = row + 1
  if (typeof map !== 'number' && map.banks?.length && !map.site) {
    const grid = bounds ?? fieldBounds(map.map, 6)
    let columns = profiles.get(map)
    if (!columns) profiles.set(map, (columns = new Map()))
    let column = columns.get(x)
    const samples = grid.height * samplesPerMetre + 1
    if (!column || column.length !== samples) {
      column = new Float64Array(samples)
      for (let i = 0; i < column.length; i++)
        column[i] = projectedRow(map, { x, y: grid.bottom - i / samplesPerMetre })
      if (Number.isInteger(x * 2) && x >= grid.left && x <= grid.right) columns.set(x, column)
    }
    let i = 0
    while (i < column.length && column[i] > row) i++
    if (!i) return { x, y: grid.bottom }
    if (i === column.length) return { x, y: row }
    low = grid.bottom - i / samplesPerMetre
    if (column[i] === row) return { x, y: low }
    high = low + 1 / samplesPerMetre
  } else {
    // The other surfaces have a single intersection. Most clicks are on flat ground.
    if (!elevation(map, x, row)) return { x, y: row }
    while (projectedRow(map, { x, y: high }) < row) high += high - row
  }
  while (high - low > 0.001) {
    const y = (low + high) / 2
    if (projectedRow(map, { x, y }) < row) low = y
    else high = y
  }
  return { x, y: (low + high) / 2 }
}
