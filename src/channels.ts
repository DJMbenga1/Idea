import type { Vec } from './body'

// Finite channels in material coordinates. Ray parameters are unchanged
// by a linear change of frame, even when direction is no longer unit length.
export type Channel = { origin: Vec; axis: Vec; length: number; radius: number; profile?: Profile }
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
    if (c.profile) {
      intervals.push(...clipProfile(c, c.profile, o, v, start, end))
      continue
    }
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

// Each rim lies in the channel's own transverse plane. Consecutive
// stations scale the same convex rim, giving a series of tapered prisms.
type Profile = { right: Vec; up: Vec; rim: [number, number][]; radii: number[] }
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export function shapeChannel(c: Channel, radii: number[], stretch: number, phase: number) {
  const r = cross(c.axis, Math.abs(c.axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])
  const right = r.map((x) => x / Math.hypot(...r)) as Vec
  const up = cross(c.axis, right)
  // Uneven angular spacing on an ellipse preserves convexity. The
  // directional bias produces a wider lip on one side of the cut.
  const rim = Array.from({ length: 9 }, (_, i): [number, number] => {
    const a = (i * 2 * Math.PI) / 9 + 0.19 * Math.sin(phase + i * 2.4)
    return [stretch * Math.cos(a) + 0.14 * Math.sin(phase), Math.sin(a) + 0.08 * Math.cos(phase)]
  })
  c.profile = { right, up, rim, radii }
  return c
}
function clipProfile(c: Channel, p: Profile, o: Vec, v: Vec, start: number, end: number) {
  const w = along(o, c.origin, -1)
  const x = dot(w, p.right),
    y = dot(w, p.up),
    z = dot(w, c.axis)
  const dx = dot(v, p.right),
    dy = dot(v, p.up),
    dz = dot(v, c.axis)
  const step = c.length / (p.radii.length - 1),
    spans: Interval[] = []
  // Intersect the ray with the two caps and all sloping side planes.
  for (let i = 0; i < p.radii.length - 1; i++) {
    let lo = start,
      hi = end
    function clip(gap: number, rate: number) {
      if (Math.abs(rate) < 1e-12) {
        if (gap < -1e-12) hi = -Infinity
      } else if (rate < 0) lo = Math.max(lo, gap / rate)
      else hi = Math.min(hi, gap / rate)
    }
    clip(z - i * step, -dz)
    clip((i + 1) * step - z, dz)
    const slope = (p.radii[i + 1] - p.radii[i]) / step
    const radius = p.radii[i] + slope * (z - i * step)
    for (let j = 0; j < p.rim.length && hi > lo; j++) {
      const [a, b] = p.rim[j],
        [d, e] = p.rim[(j + 1) % p.rim.length]
      const nx = e - b,
        ny = a - d,
        k = nx * a + ny * b
      clip(radius * k - nx * x - ny * y, nx * dx + ny * dy - k * slope * dz)
    }
    if (hi > lo + 1e-10) spans.push({ start: lo, end: hi })
  }
  return spans
}
