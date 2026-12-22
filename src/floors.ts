import { inside, storey, type Box, type Point } from './arena'
import { observable } from './field'
import type { Battle, Unit } from './sim'

export const floors = ['Auto', 'Ground', '2F'] as const
export type Floor = (typeof floors)[number]
export const nextFloor = (mode: Floor) => floors[(floors.indexOf(mode) + 1) % floors.length]
export const upstairs = (p: Point) => (p.lift ?? 0) > storey / 2

// Resolve each house separately, after applying the observer's knowledge.
// Rendering and picking must agree, even during a climb or a rewind.
export function floorView(b: Battle, mode: Floor, observer?: Unit, priority?: Unit, squadView = false) {
  const seen = b.units.filter(
    (u) =>
      observable(u, observer) &&
      (!squadView ||
        !u.side ||
        b.units.some((v) => !v.side && !v.down && !v.reserve && observable(u, v))),
  )
  const above = new Set<Box>()
  const hidden = new Map<Box, number>()
  const twoStorey = b.paths.stairs
  const center = observer ?? priority
  for (const { home } of twoStorey) {
    const occupants = seen.filter((u) => inside(home, u))
    const anchor =
      center && occupants.includes(center)
        ? center
        : (occupants.find((u) => !u.down && upstairs(u)) ??
          occupants.find((u) => !u.down) ??
          occupants[0])
    const upper = mode === '2F' || (mode === 'Auto' && !!anchor && upstairs(anchor))
    if (upper) above.add(home)
    const others = occupants.filter((u) => upstairs(u) !== upper && !u.dead)
    if (others.length) hidden.set(home, others.length)
  }
  const onFloor = (p: Point, upper = upstairs(p)) => {
    const stair = twoStorey.find((s) => inside(s.home, p))
    return !stair || above.has(stair.home) === upper
  }
  return { above, hidden, onFloor, mode, shown: seen.filter((u) => onFloor(u)) }
}
export type FloorView = ReturnType<typeof floorView>
