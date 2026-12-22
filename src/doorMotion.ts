import type { Box, Point } from './arena'
import { clamp } from './model'

// The simulation instantly clears a passage. The two metre opening has
// two hinged leaves in the camera. Replaying the existing door event gives
// us the timestamp without storing transient animation data in a sector.
const starts = new WeakMap<Box, { time: number; direction: number }>()
export function startDoor(door: Box, time: number, from: Point) {
  const offset = door.w > door.d ? from.y - door.y - door.d / 2 : from.x - door.x - door.w / 2
  starts.set(door, { time, direction: offset > 0 ? -1 : 1 })
}

export function doorLeaves(door: Box, open: boolean, time: number) {
  const start = starts.get(door)
  // A door already open on deployment has no event on the current tape.
  const t = !open ? 0 : start == null ? 1 : clamp((time - start.time) / 0.43, 0, 1)
  const swing = 1 - (1 - t) ** 3 * Math.cos(t * 3.7)
  const across = door.w > door.d
  const length = Math.max(door.w, door.d) / 2
  const x = door.x + door.w / 2,
    y = door.y + door.d / 2
  const direction = start?.direction ?? (door.face === 'East' ? -1 : 1)
  return [-1, 1].map((side) => {
    const a = (Math.PI / 2) * swing
    const inward = Math.sin(a) * direction
    const along = -side * Math.cos(a)
    const ux = across ? along : inward,
      uy = across ? inward : along
    const cx = x + (across ? side * length : 0) + (ux * length) / 2
    const cy = y + (across ? 0 : side * length) + (uy * length) / 2
    const w = Math.abs(ux) * length + Math.abs(uy) * 0.085
    const d = Math.abs(uy) * length + Math.abs(ux) * 0.085
    return {
      cx,
      cy,
      ux,
      uy,
      length,
      angle: Math.atan2(uy, ux),
      bounds: { ...door, x: cx - w / 2, y: cy - d / 2, w, d },
    }
  })
}
