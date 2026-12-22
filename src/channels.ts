import type { Vec } from './body'

// Finite cylinders in material coordinates. Ray parameters are unchanged
// by a linear change of frame, even when direction is no longer unit length.
export type Channel = { origin: Vec; axis: Vec; length: number; radius: number }
export type Interval = { start: number; end: number }
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const along = (a: Vec, b: Vec, t: number) => a.map((x, i) => x + b[i] * t) as Vec
export function channel(origin: Vec, delta: Vec, radius: number): Channel {
  const length = Math.hypot(...delta)
  return { origin, axis: delta.map((x) => x / length) as Vec, length, radius }
}
function inside(c: Channel, o: Vec, v: Vec, start: number, end: number) {
  const offset = along(o, c.origin, -1)
  const h = dot(offset, c.axis),
    rate = dot(v, c.axis)
  if (Math.abs(rate) < 1e-12) {
    if (h < 0 || h > c.length) return
  } else {
    const a = -h / rate,
      b = (c.length - h) / rate
    start = Math.max(start, Math.min(a, b))
    end = Math.min(end, Math.max(a, b))
  }
  const p = along(offset, c.axis, -h),
    d = along(v, c.axis, -rate)
  const a = dot(d, d),
    b = dot(p, d),
    k = dot(p, p) - c.radius ** 2
  if (a < 1e-22) {
    if (k > 0) return
  } else {
    const det = b * b - a * k
    if (det <= 0) return
    const root = Math.sqrt(det)
    start = Math.max(start, (-b - root) / a)
    end = Math.min(end, (-b + root) / a)
  }
  if (end - start > 1e-10) return { start, end }
}

// Union intersecting holes before subtracting material. Crossing two
// overlapping holes must never give the projectile extra energy.
export function openings(channels: Channel[], o: Vec, v: Vec, start: number, end: number) {
  const intervals: Interval[] = []
  for (const c of channels) {
    const span = inside(c, o, v, start, end)
    if (span) intervals.push(span)
  }
  return union(intervals)
}
export function union(intervals: Interval[]) {
  intervals.sort((a, b) => a.start - b.start)
  const result: Interval[] = []
  for (const span of intervals) {
    const prev = result.at(-1)
    if (prev && span.start <= prev.end + 1e-10) prev.end = Math.max(prev.end, span.end)
    else result.push(span)
  }
  return result
}
