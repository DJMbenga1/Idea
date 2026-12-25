import type { Point } from './arena'

// Keep the original survey origin so a change of contract never moves a
// building, a rescue beacon or a damaged wall on the district map.
export function fieldBounds(map: number, tier = 0, expanded = false, surveyed = false) {
  const dx = tier
    ? 5 * tier + [5, 4, 0, 0][map] + (expanded ? 18 + 2 * tier : 0) + (surveyed ? 9 + tier : 0)
    : 0
  const dy = tier
    ? 4 * tier + [2, 0, 5, 0][map] + (expanded ? 14 + tier : 0) + (surveyed ? 9 + tier : 0)
    : 0
  const width = 100 + dx * 2,
    height = 70 + dy * 2
  return {
    left: -dx,
    right: 100 + dx,
    top: -dy,
    bottom: 70 + dy,
    width,
    height,
    area: width * height,
    zoom: Math.min(100 / width, 70 / height),
    contains(p: Point, inset = 1) {
      return (
        p.x >= -dx + inset && p.x <= 100 + dx - inset && p.y >= -dy + inset && p.y <= 70 + dy - inset
      )
    },
  }
}
export const original = fieldBounds(0)
export type Bounds = typeof original
