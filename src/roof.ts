import { along, channel, openings, shapeChannel } from './channels'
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
  cracked: number
  bounds: [number, number]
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
        let cracked = 0
        let removed = 0,
          solid = 0
        const norm = Math.hypot(1, slope)
        const normal: Vec =
          axis === 0 ? [1, 0, 0] : axis === 1 ? [0, 1, 0] : [0, -slope / norm, 1 / norm]
        const incidence = Math.min(1, Math.abs(velocity[axis]) / (length * (axis === 2 ? norm : 1)))
        const path: Hit['path'] = []
        function layer(isTile: boolean, a: number, b: number) {
          if (b <= a) return
          const { name, resistance } = isTile ? tile : timber
          function add(start: number, end: number, factor: number) {
            if (end - start <= 1e-12) return
            skips.push(removed)
            const size = (end - start) * length
            solid += size
            if (factor < 1) cracked += size
            path.push({ name, resistance: resistance * factor, length: size })
          }
          // Fissures weaken only tile intersected by the fracture band.
          // The timber backing still pays its full cost.
          const cracks = isTile ? roof?.cracks?.get(panel) : undefined
          let cursor = a
          if (cracks)
            for (const span of openings(cracks, [u, y, 0], [dx, dy, 0], a, b)) {
              add(cursor, span.start, 1)
              add(span.start, span.end, 0.55)
              cursor = span.end
            }
          add(cursor, b, 1)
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
          cracked,
          bounds: [width, half],
        }
        end = t
      }
    }
  }
  return best
}

// Only remove material the projectile actually reached. A stopped round
// cuts a blind bore. A ricochet leaves the deck intact.
export function puncture(
  hit: Hit,
  layers: { traveled: number; absorbed: number; name: string }[],
  fracture = false,
) {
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
  if (fracture) {
    const energy = layers.reduce((a, l) => a + l.absorbed, 0)
    const radius = 0.006 + 0.008 * Math.sqrt(energy)
    const phase = origin[0] * 7 + origin[1] * 11 + hit.previous
    const stretch = 1 + 0.65 * (1 - hit.incidence)
    const bore = shapeChannel(
      channel(origin, delta.map((x) => x * depth) as Vec, radius),
      [
        radius * 1.12,
        radius * 0.85,
        radius * 0.82,
        radius * (traveled + 1e-8 >= hit.thickness ? 1.32 : 0.58),
      ],
      stretch,
      phase,
    )
    holes.get(panel)!.push(bore)
    const cracks = (roof.cracks ??= new Map())
    if (!cracks.has(panel)) cracks.set(panel, [])
    const lines = cracks.get(panel)!
    const from = lines.length
    let distance = 0
    for (const [i, l] of layers.entries()) {
      if (l.name === 'Tile' && l.absorbed > 0) {
        const at = along(origin, delta, distance + skips[i] + l.traveled * 0.5)
        const count = 3 + Math.floor(l.absorbed * 5)
        for (let j = 0; j < count; j++) {
          const angle = phase + (j * Math.PI * 2) / count + 0.13 * Math.sin(j * 4)
          const direction: Vec = [Math.cos(angle), Math.sin(angle), 0]
          let extent = (0.045 + 0.19 * Math.sqrt(l.absorbed)) * (0.85 + 0.15 * Math.sin(phase + 3 * j))
          for (let k = 0; k < 2; k++)
            if (direction[k] !== 0)
              extent = Math.min(extent, ((direction[k] > 0 ? hit.bounds[k] : 0) - at[k]) / direction[k])
          if (extent <= radius) continue
          lines.push(
            channel(
              [at[0], at[1], 0],
              direction.map((x) => x * extent) as Vec,
              0.003 + 0.006 * l.absorbed,
            ),
          )
        }
      }
      distance += l.traveled
    }
    return {
      radius,
      depth,
      number: hit.previous + 1,
      profile: bore.profile,
      cracks: lines.slice(from),
      weakened: layers.reduce(
        (sum, l, i) =>
          sum + (l.name === 'Tile' && hit.path[i].resistance < tile.resistance ? l.traveled : 0),
        0,
      ),
    }
  }
  const radius = 0.012
  holes.get(panel)!.push(channel(origin, delta.map((x) => x * depth) as Vec, radius))
  return { radius, depth, number: hit.previous + 1 }
}
