import type { Box } from './arena'
import { cellSeed } from './precipitation'
import { random } from './model'

// Distances are relative to the original wall. A breach can leave several
// disjoint fragments, even a short one whose longer dimension is now its depth.
function span(o: Box) {
  const original = o.structure ?? o
  const alongX = original.w >= original.d
  const origin = alongX ? original.x : original.y
  const length = alongX ? original.w : original.d
  const first = (alongX ? o.x : o.y) - origin
  const last = first + (alongX ? o.w : o.d)
  const seed = cellSeed(Math.round(original.x * 100), Math.round(original.y * 100))
  return { alongX, origin, length, first, last, seed }
}

// Keep each joint in the same place in plan view and in orbit. A broken
// end gets only its share of the slab, including the same surface fissures.
export function coping(
  o: Box,
  emit: (alongX: boolean, start: number, end: number, u: number, width: number, flip: boolean) => void,
) {
  const { alongX, length, first, last, seed } = span(o)
  const pitch = length / Math.ceil(length / 0.83)
  for (let i = Math.floor(first / pitch); i * pitch < last - 1e-7; i++) {
    const left = i * pitch,
      start = Math.max(left, first),
      end = Math.min(last, left + pitch)
    if (end - start < 0.001) continue
    emit(
      alongX,
      start - first,
      end - first,
      (start - left) / pitch,
      (end - start) / pitch,
      !!((i + seed) & 1),
    )
  }
}

type Fitting = 'post' | 'fuse' | 'address' | 'shutter' | 'pipe'
export function fixtures(
  o: Box,
  sign: number,
  emit: (kind: Fitting, axis: boolean, at: number, plate: number) => void,
) {
  const { alongX, origin, length, first, last, seed } = span(o)
  const place = (kind: Fitting, at: number, wide: number) => {
    if (at - wide / 2 >= first - 1e-6 && at + wide / 2 <= last + 1e-6)
      emit(kind, alongX, origin + at, (seed >>> 11) & 3)
  }
  if (o.kind === 'masonry') {
    place('post', 0.072, 0.14)
    place('post', length - 0.072, 0.14)
    if (length >= 2.7) {
      const original = o.structure ?? o
      const outside = alongX ? original.y < 35 : original.x < 50
      if (sign === (outside ? -1 : 1)) place('fuse', 0.84, 0.58)
      place('pipe', length - 0.44, 0.15)
    }
  } else if (o.kind === 'house' && o.part === 'wall' && o.face && !o.upper) {
    const outward = o.face === 'North' || o.face === 'West' ? -1 : 1
    if (sign !== outward) return
    if (!alongX && length >= 1.95) {
      place('address', 0.42, 0.43)
      place('pipe', length - 0.22, 0.15)
    } else if (!alongX && length >= 0.54) {
      place('shutter', length - 0.27, 0.51)
    } else if (alongX && length > 4) {
      place('pipe', 0.29, 0.15)
      place('fuse', length - 1.04, 0.58)
    }
  }
}

// Small piles of fallen mortar, limestone and low weeds along the footing.
// Never place them on the upper floor, across a threshold or in a breach.
export function verge(
  o: Box,
  emit: (x: number, y: number, size: number, spin: number, grass: boolean) => void,
) {
  if (
    o.upper ||
    o.shell ||
    (o.kind !== 'stone' && o.kind !== 'masonry' && !(o.part === 'wall' && o.face))
  )
    return
  const { alongX, origin, length, first, last, seed } = span(o)
  const rng = random(seed)
  const exterior = o.face === 'North' || o.face === 'West' ? -1 : 1
  for (const side of [-1, 1]) {
    if (o.face && side !== exterior) continue
    const edge = alongX ? o.y + (side > 0 ? o.d : 0) : o.x + (side > 0 ? o.w : 0)
    for (let i = 0; i < length * 2; i++) {
      const center = rng() * length
      const grass = rng() < 0.29
      for (let j = 0; j < 4; j++) {
        const s = center + 0.41 * (rng() - 0.5)
        const p = edge + side * (0.026 + 0.25 * rng() ** 2)
        const size = 0.042 + 0.124 * rng() ** 2
        const yaw = rng() * Math.PI
        if (s < first || s > last) continue
        emit(alongX ? origin + s : p, alongX ? p : origin + s, size, yaw, grass && j === 0)
      }
    }
  }
}

// Determine the hit plane before applying the camera cut. A low cut should
// hide the hole instead of dragging it down onto the newly exposed top.
export function scars(
  o: Box,
  height: number,
  emit: (
    axis: 'x' | 'y' | 'top',
    sign: number,
    at: number,
    z: number,
    radius: number,
    spin: number,
  ) => void,
) {
  const s = o.structure
  if (!s) return
  for (const m of s.marks) {
    if (!s.health[m.section] || m.height > height || m.height < 0) continue
    const x = m.x - o.x,
      y = m.y - o.y
    const dx = Math.min(x, o.w - x),
      dy = Math.min(y, o.d - y)
    if (Math.min(dx, dy) < -1e-4) continue
    const rng = random(
      cellSeed(Math.round(m.x * 1000), Math.round(m.y * 1000)) ^ Math.round(m.height * 1000),
    )
    const top = o.h - m.height < Math.min(dx, dy)
    const room = top ? Math.min(dx, dy) : Math.min(dx < dy ? dy : dx, m.height, height - m.height)
    const radius = Math.min(0.085 + rng() * 0.055, room)
    if (radius < 0.012) continue
    const spin = rng() * 2 * Math.PI
    if (top) emit('top', 1, x, y, radius, spin)
    else if (dx < dy) emit('x', x < o.w / 2 ? -1 : 1, y, m.height, radius, spin)
    else emit('y', y < o.d / 2 ? -1 : 1, x, m.height, radius, spin)
  }
}
