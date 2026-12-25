import { inside, storey, type Box, type Point } from './arena'
import { observable } from './field'
import type { Battle, Unit } from './sim'

export const floors = ['Ground', '2F'] as const
export type Floor = (typeof floors)[number]
export const nextFloor = (mode: Floor) => floors[(floors.indexOf(mode) + 1) % floors.length]
export const upstairs = (p: Point) => (p.lift ?? 0) > storey / 2
export const floorOf = (p: Point): Floor => (upstairs(p) ? '2F' : 'Ground')

// One switch cuts every house at the same height. No building opens, closes or
// changes floor because of who walked past it, so the map holds still.
// Rendering and picking must agree, even during a climb or a rewind.
export function floorView(
  b: Battle,
  mode: Floor,
  observer?: Unit,
  { squadView = false, flat = false }: { squadView?: boolean; flat?: boolean } = {},
) {
  const seen = b.units.filter(
    (u) =>
      observable(u, observer) &&
      (!squadView ||
        !u.side ||
        b.units.some((v) => !v.side && !v.down && !v.reserve && observable(u, v))),
  )
  const twoStorey = b.paths.stairs
  const above = new Set<Box>(mode === '2F' ? twoStorey.map((s) => s.home) : [])
  // On the flat map a raised upper floor covers a strip of ground behind the
  // house. Anything there would otherwise look as if it were in the bedroom.
  const raised = [...above]
  const covered = (p: Point) =>
    flat &&
    !upstairs(p) &&
    raised.some((h) => p.x > h.x && p.x < h.x + h.w && p.y <= h.y && p.y > h.y - storey - parapet)
  const onFloor = (p: Point, upper = upstairs(p)) => {
    const stair = twoStorey.find((s) => inside(s.home, p))
    return stair ? above.has(stair.home) === upper : upper || !covered(p)
  }
  const shown: Unit[] = [],
    away: Unit[] = []
  for (const u of seen) (onFloor(u) ? shown : away).push(u)
  return { above, away, onFloor, mode, shown }
}
export type FloorView = ReturnType<typeof floorView>
// Height left standing when the walls are cut away.
export const parapet = 0.72
