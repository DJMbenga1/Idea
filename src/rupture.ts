import type { CoverState } from './arena'
import type { Bending, Fracture } from './bending'

// Compare demand with the local section strength along a span. Interpolate
// the two end moments and include the sagging moment from unsupported
// weight. A high strike weakens a short length around its actual position.
export function rupture(beam: Bending, wall: CoverState, height: number) {
  const { step, moment } = beam
  const gauge = Math.min(wall.w, wall.d)
  const nominal = 0.81 * (gauge / 0.42) ** 0.38 * (2 / step) ** 0.5
  const vertical = wall.d > wall.w
  let best: Fracture | undefined
  let ratio = 1
  for (const [span, total] of beam.demand.entries()) {
    if (!total) continue
    const left = moment[span],
      right = moment[span + 1]
    const shear = Math.max(0, total - Math.abs(left + right) / step)
    const marks = wall.marks
      .filter((m) => m.height > height - 0.45)
      .map((m) => ({
        t: (vertical ? m.y - wall.y : m.x - wall.x) / step - span - 0.5,
        severity: 0.42 * (1 - Math.min(1, Math.abs(height - 0.12 - m.height) / 0.4)),
      }))
      .filter((m) => m.t > -0.25 && m.t < 1.25)
    function at(t: number) {
      const damage = 1 - ((1 - t) * wall.health[span] + t * wall.health[span + 1])
      const bending = left * (1 - t) + right * t + shear * step * 0.22 * t * (1 - t)
      const demand = shear + (2 * Math.abs(bending)) / step
      let strength = 1 - 0.13 * damage
      for (const m of marks) strength -= m.severity * Math.exp(-((((t - m.t) * step) / 0.16) ** 2))
      const limit = nominal * Math.max(0.38, strength)
      if (demand / limit > ratio) {
        ratio = demand / limit
        best = { span, demand, limit, at: t }
      }
      return demand / limit
    }
    // Resolve local extrema as well as narrow notches between samples.
    const edge = Math.min(0.2, (gauge * 0.35) / step)
    const stride = (1 - 2 * edge) / 24
    let peak = -Infinity,
      location = edge
    for (const t of [
      ...Array.from({ length: 25 }, (_, i) => edge + i * stride),
      ...marks.map((m) => m.t),
    ]) {
      if (t < edge || t > 1 - edge) continue
      const value = at(t)
      if (value > peak) {
        peak = value
        location = t
      }
    }
    let lo = Math.max(edge, location - stride),
      hi = Math.min(1 - edge, location + stride)
    for (let i = 0; i < 12; i++) {
      const a = (2 * lo + hi) / 3,
        b = (lo + 2 * hi) / 3
      if (at(a) > at(b)) hi = b
      else lo = a
    }
  }
  if (!best) return false
  ;(wall.fractures ??= []).push(best)
  return true
}

// Convert the disconnected nodes into physical lengths bounded by cuts.
// A roof tie can keep a section connected until a later roof failure.
export function detachedLengths(beam: Bending) {
  const lengths: { first: number; last: number; start: number; end: number }[] = []
  if (!beam.attached || !beam.fractures) return lengths
  const cuts = new Map(beam.fractures.map((f) => [f.span, (f.span + 0.5 + (f.at ?? 0.5)) * beam.step]))
  for (let i = 0; i < beam.attached.length; i++) {
    if (beam.attached[i]) continue
    const first = i
    while (i + 1 < beam.attached.length && !beam.attached[i + 1] && !cuts.has(i)) i++
    lengths.push({
      first,
      last: i,
      start: cuts.get(first - 1) ?? 0,
      end: cuts.get(i) ?? beam.attached.length * beam.step,
    })
  }
  return lengths
}
