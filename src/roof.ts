import { along, channel, openings } from './channels'
import type { Pending } from './collapse'
import type { Box } from './arena'
import type { Vec } from './body'
import type { Round } from './sim'
import { tile, timber, type materialPath } from './material'

type Roof = NonNullable<Box['roof']>
type Hit = {
  t: number
  roof: Roof
  panel: number
  face: 'North' | 'South'
  normal: Vec
  thickness: number
  incidence: number
  origin: Vec
  delta: Vec
  skips: number[]
  previous: number
  path: ReturnType<typeof materialPath>
}

// Each half strip is a slab in (x, y, height above the pitched deck).
// Continue to its exit even across tick boundaries, as for wall materials.
export function roofContact(boxes: Box[], r: Round, delta: Vec, end: number, pending: Pending[] = []) {
  const [dx, dy, dz] = delta
  const length = Math.hypot(...delta)
  if (!length) return
  let best: Hit | undefined
  const seen = new Set<Roof>()
  // A roof remains in flight calculations during the release delay even
  // if the very last standing wall was removed in this tick.
  const sources = pending.length
    ? boxes.concat(
        pending.flatMap((job) =>
          'roof' in job && job.frame ? [{ ...job.roof, frame: job.frame }] : [],
        ),
      )
    : boxes
  for (const box of sources) {
    const o = box.shell?.[0] ?? box
    const roof = o.frame?.roof ?? o.roof
    if (!roof || seen.has(roof)) continue
    seen.add(roof)
    const { x, w, base } = o.frame?.walls.North ?? o.structure ?? o
    const top = base! + o.h
    if (Math.max(r.z, r.z + dz * end) < top - 0.25 || Math.min(r.z, r.z + dz * end) > top + 0.97)
      continue
    const n = Math.max(1, Math.round(w / 2)),
      width = w / n,
      half = roof.d / 2
    for (let i = 0; i < n; i++) {
      if (roof.dropped.has(i)) continue
      const u = r.x - x - i * width
      if (dx === 0 && i < n - 1 && u >= width - 1e-10 && !roof.dropped.has(i + 1)) continue
      const north = Math.min(0.25, roof.North?.[i] ?? 0),
        south = Math.min(0.25, roof.South?.[i] ?? 0)
      const ridge = top + 0.85 - (north + south) / 2
      for (const face of ['North', 'South'] as const) {
        const side = face === 'North' ? 0 : 1
        const panel = i * 2 + side
        const y = r.y - roof.y - half * side
        if (!dy && !side && y === half) continue
        const slope = side ? (top - south - ridge) / half : (ridge - top + north) / half
        const q = r.z - ridge - slope * (y - (side ? 0 : half))
        const rate = dz - slope * dy
        let lo = -Infinity,
          hi = Infinity,
          axis = 0
        const pos = [u, y, q],
          velocity = [dx, dy, rate],
          size = [width, half, 0.12]
        for (let k = 0; k < 3; k++) {
          const a = pos[k],
            v = velocity[k]
          if (!v) {
            if (a < 0 || a > size[k]) hi = -Infinity
            continue
          }
          const t = ((v > 0 ? 0 : size[k]) - a) / v
          if (t > lo) {
            lo = t
            axis = k
          }
          hi = Math.min(hi, ((v > 0 ? size[k] : 0) - a) / v)
        }
        let t = Math.max(0, lo)
        if (t > end || hi <= t + 1e-10 || (t < 1e-8 && r.roofPass?.get(roof)?.has(panel))) continue
        // Store each bore in the sloped panel's own coordinates so it
        // moves with the eaves. Ignore empty stretches of the old bore.
        const old = roof.holes?.get(panel) ?? []
        const holes = openings(old, pos as Vec, velocity as Vec, t, hi)
        if (holes[0]?.start <= t + 1e-10) t = holes[0].end
        if (t > end || hi - t < 1e-10) continue
        const skips: number[] = []
        let removed = 0,
          solid = 0
        const norm = Math.hypot(1, slope)
        const normal: Vec =
          axis === 0 ? [1, 0, 0] : axis === 1 ? [0, 1, 0] : [0, -slope / norm, 1 / norm]
        const incidence = Math.min(1, Math.abs(velocity[axis]) / (length * (axis === 2 ? norm : 1)))
        const path: Hit['path'] = []
        function layer(isTile: boolean, a: number, b: number) {
          if (b <= a) return
          skips.push(removed)
          solid += (b - a) * length
          const { name, resistance } = isTile ? tile : timber
          path.push({ name, resistance, length: (b - a) * length })
        }
        function span(a: number, b: number) {
          if (b <= a) return
          const split = rate ? Math.max(a, Math.min(b, (0.08 - q) / rate)) : b
          layer(rate ? rate < 0 : q >= 0.08, a, split)
          layer(rate > 0, split, b)
        }
        let cursor = t
        for (const hole of holes) {
          if (hole.end <= t) continue
          span(cursor, hole.start)
          removed += (hole.end - hole.start) * length
          cursor = hole.end
        }
        span(cursor, hi)
        best = {
          t,
          roof,
          panel,
          face,
          normal,
          thickness: solid,
          incidence,
          path,
          origin: along(pos as Vec, velocity as Vec, t),
          delta: velocity.map((x) => x / length) as Vec,
          skips,
          previous: old.length,
        }
        end = t
      }
    }
  }
  return best
}

// Only remove material the projectile actually reached. A stopped round
// cuts a blind bore. A ricochet leaves the deck intact.
export function puncture(hit: Hit, layers: { traveled: number }[]) {
  const { roof, panel, origin, delta, skips } = hit
  let traveled = 0,
    depth = 0
  for (const [i, l] of layers.entries()) {
    if (l.traveled <= 0) break
    traveled += l.traveled
    depth = traveled + skips[i]
  }
  if (!depth) return
  const holes = (roof.holes ??= new Map())
  if (!holes.has(panel)) holes.set(panel, [])
  const radius = 0.012
  holes.get(panel)!.push(channel(origin, delta.map((x) => x * depth) as Vec, radius))
  return { radius, depth, number: hit.previous + 1 }
}
