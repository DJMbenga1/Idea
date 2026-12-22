import type { Channel } from './channels'
import type { Track } from './anatomy'
import type { Flow } from './fluid'

export type FlowPath = {
  edges: number[]
  bound: number[]
  conductance: number[]
  seal: number
}

// Integrate the tapered polygon between each pair of profile stations.
// Additional faces at material boundaries keep the bleeding source local.
export function flowPath(c: Channel, track: Track, through: boolean): Flow {
  const { radii, rim } = c.profile!
  const area =
    rim.reduce((sum, [x, y], i) => {
      const [u, v] = rim[(i + 1) % rim.length]
      return sum + x * v - y * u
    }, 0) / 2
  const stations = radii.map((_, i) => i / (radii.length - 1))
  const edges = stations.slice()
  for (const layer of track.layers) {
    const edge = layer.end / track.traveled
    if (edge > 0 && edge < 1 && edges.every((x) => Math.abs(x - edge) > 0.004)) edges.push(edge)
  }
  edges.sort((a, b) => a - b)
  const radiiAt = edges.map((x) => {
    const k = x * (radii.length - 1),
      i = Math.min(radii.length - 2, Math.floor(k))
    return (radii[i] + (radii[i + 1] - radii[i]) * (k - i)) / 0.006
  })
  const source: number[] = [],
    capacity: number[] = []
  for (let i = 0; i + 1 < edges.length; i++) {
    const start = edges[i],
      end = edges[i + 1],
      a = radiiAt[i],
      b = radiiAt[i + 1]
    const meanArea = ((area / Math.PI) * (a * a + a * b + b * b)) / 3
    capacity.push((end - start) * (0.18 + 5.4 * c.length * meanArea))
    source.push(
      track.layers.reduce((sum, l) => {
        const overlap = Math.max(
          0,
          Math.min(end * track.traveled, l.end) - Math.max(start * track.traveled, l.start),
        )
        const weight = l.kind === 'Bone' ? 0.35 : l.kind === 'Organ' ? 1.7 : 1
        return sum + (weight * l.absorbed * overlap) / Math.max(1e-12, l.end - l.start)
      }, 0),
    )
  }
  const total = source.reduce((s, v) => s + v, 0)
  const conductance = radiiAt.map((r) => 0.1 + 0.9 * r ** 4)
  return {
    retained: capacity.map(() => 0),
    capacity,
    source: source.map((s) => s / total),
    drained: 0,
    lost: 0,
    through,
    path: { edges, conductance, bound: capacity.map(() => 0), seal: 0 },
  }
}

// Pairwise pressure equilibration integrated over a half step. The reverse
// sweep cancels directional bias. Each shared face transfers one volume.
export function perfuse(
  f: Flow,
  path: FlowPath,
  loss: number,
  incline: number,
  dt: number,
  moving: boolean,
  dressed: boolean,
) {
  const { bound, edges, conductance } = path
  const { retained: q, capacity: c } = f
  const n = q.length
  f.lost += loss
  const mobile = dt * (moving ? 1.6 : 1)
  for (let i = 0; i < n; i++) q[i] += loss * f.source[i]
  const open = (i: number) => 1 / (1 + bound[i] / c[i])
  function face(i: number) {
    const j = i + 1
    const distance = (edges[j + 1] - edges[i]) * 0.5
    const a = q[i] - bound[i],
      b = q[j] - bound[j]
    const head = a / c[i] - b / c[j] - incline * distance * 1.08
    const k = 1 / c[i] + 1 / c[j]
    const rate = (0.11 * conductance[j] * open(i) * open(j)) / distance
    const transfer = (head * -Math.expm1(-0.5 * mobile * rate * k)) / k
    const flux = Math.max(-b, Math.min(a, transfer))
    q[i] -= flux
    q[j] += flux
  }
  for (let i = 0; i < n - 1; i++) face(i)
  for (let i = n - 2; i >= 0; i--) face(i)
  function drain(i: number, edge: number) {
    const fraction = -Math.expm1((-mobile * 0.54 * conductance[edge] * open(i)) / c[i])
    const volume = (q[i] - bound[i]) * fraction
    q[i] -= volume
    f.drained += volume
  }
  if (!dressed) {
    drain(0, 0)
    if (f.through) drain(n - 1, n)
  }
  // Bound blood stays in the retained total. Movement can dislodge part
  // of the clot, restoring mobility and raising the next tick's loss rate.
  path.seal = 0
  for (let i = 0; i < n; i++) {
    if (moving) bound[i] *= Math.exp(-dt * 0.09)
    const fraction = -Math.expm1(-dt * (dressed ? 0.15 : moving ? 0.004 : 0.018))
    bound[i] += Math.max(0, Math.min(q[i], c[i]) - bound[i]) * fraction
    path.seal += (f.source[i] * bound[i]) / c[i]
  }
}
