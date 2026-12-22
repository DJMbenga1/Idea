import { channel, shapeChannel, union, openings, type Interval, type Channel } from './channels'
import type { BodyStrike, Vec, Volume, CollisionBody } from './body'
import type { Unit } from './sim'

// Project the impulse onto the pose at contact. Keep the material response
// in local coordinates so subsequent changes of stance carry it along.
type Basis = Pick<CollisionBody, 'front' | 'right' | 'up'>
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const relative = (a: Vec, b: Vec) => a.map((v, i) => v - b[i]) as Vec
function axes(frame: Basis) {
  return [frame.front, frame.right, frame.up]
}
const local = (p: Vec, b: Basis) => axes(b).map((axis) => dot(p, axis)) as Vec
const world = (p: Vec, b: Basis) =>
  b.front.map((x, i) => p[0] * x + p[1] * b.right[i] + p[2] * b.up[i]) as Vec
function materialFrame(volume: Volume, body: Basis): Basis {
  const { shape, center } = volume
  if ('radii' in shape) return shape.axes ?? body
  // Follow the long axis of a flexing limb, including during reloads.
  const delta = relative(shape.end, center)
  const length = Math.hypot(...delta)
  if (length < 1e-8) return body
  const up = delta.map((x) => x / length) as Vec
  const ref = Math.abs(dot(body.front, up)) < 0.95 ? body.front : body.right
  const along = dot(ref, up)
  const front = ref.map((x, i) => (x - up[i] * along) / Math.sqrt(1 - along * along)) as Vec
  const right: Vec = [
    up[1] * front[2] - up[2] * front[1],
    up[2] * front[0] - up[0] * front[2],
    up[0] * front[1] - up[1] * front[0],
  ]
  return { up, front, right }
}
export type Response = {
  channel?: Channel
  axis: Vec
  offset: Vec
  peak: number
  rise: number
  length: number
  time: number
}
export type Strain = { axis: Vec; center: Vec; ratio: number; shift: number }

export function responseAt(hit: BodyStrike, blunt: number, time: number): Response {
  const { body, index, direction, point } = hit
  const volume = body.volumes[index]
  const shape = volume.shape
  const frame = materialFrame(volume, body)
  const track = hit.tissue?.track
  const work =
    track?.layers.reduce(
      (s, l) => s + l.absorbed * (l.kind === 'Bone' ? 0.12 : l.kind === 'Organ' ? 0.84 : 1),
      0,
    ) ?? 0
  const radius = 'radii' in shape ? Math.min(...shape.radii) : shape.radius
  const length = 2 * radius
  // A critically damped impulse: a compliant region has a larger stroke
  // and takes longer to recover. Plate work is distributed over a wider area.
  const compliance = hit.part === 'head' ? 0.35 : hit.limb ? 0.76 : 1
  const peak = Math.min(length * 0.22, compliance * (0.026 * Math.sqrt(work) + 0.011 * Math.sqrt(blunt)))
  return {
    axis: local(direction, frame),
    offset: local(relative(point, volume.center), frame),
    peak,
    rise: 0.016 + compliance * radius * 0.14,
    length,
    time,
  }
}

export function displacement(r: Response, seconds: number) {
  const t = seconds / r.rise
  return t <= 0 || t > 12 ? 0 : r.peak * t * Math.exp(1 - t)
}

// Incompressible affine strain: shortening along the normal is compensated
// by expansion in both transverse axes. Transform rays by the inverse so
// the existing contour and capsule solvers still measure world distances.
export function deform(v: Vec, s: Strain, inverse = false, vector = false): Vec {
  const d = vector ? v : relative(v, s.center)
  const along = dot(d, s.axis)
  const lateral = inverse ? Math.sqrt(s.ratio) : 1 / Math.sqrt(s.ratio)
  const axial = inverse
    ? (along - (vector ? 0 : s.shift)) / s.ratio
    : along * s.ratio + (vector ? 0 : s.shift)
  return d.map(
    (x, i) => (vector ? 0 : s.center[i]) + x * lateral + s.axis[i] * (axial - along * lateral),
  ) as Vec
}

export function applyResponses(u: Unit, time: number, body: Basis & { volumes: Volume[] }) {
  for (const wound of u.wounds) {
    const r = wound.response
    if (!r) continue
    const amount = displacement(r, time - r.time)
    if (amount < 1e-6 && !r.channel) continue
    const target = body.volumes.find((v) => v.region === wound.region && v.limb === wound.limb)
    if (!target) continue
    if (r.channel) (target.channels ??= []).push(r.channel)
    if (amount < 1e-6) continue
    const frame = materialFrame(target, body)
    const axis = world(r.axis, frame)
    const offset = world(r.offset, frame)
    const center = target.center.map((x, i) => x + offset[i] + axis[i] * r.length * 0.5) as Vec
    const strain = { axis, center, ratio: 1 - amount / r.length, shift: amount * 0.5 }
    ;(target.strains ??= []).push(strain)
  }
}

// Cast in the uncompressed local frame. A channel follows its host when
// the pose changes, and temporarily narrows or expands with that volume.
function localRay(hit: BodyStrike, volume: Volume) {
  const frame = materialFrame(volume, hit.body)
  let { point, direction } = hit
  for (let i = (volume.strains?.length ?? 0) - 1; i >= 0; i--) {
    const s = volume.strains![i]
    point = deform(point, s, true)
    direction = deform(direction, s, true, true)
  }
  return { origin: local(relative(point, volume.center), frame), delta: local(direction, frame) }
}
export function permanentTrack(hit: BodyStrike, tearing = false) {
  const track = hit.tissue?.track
  if (!track?.traveled) return
  const { origin, delta } = localRay(hit, hit.body.volumes[hit.index])
  const work = track.layers.reduce((sum, l) => sum + l.absorbed, 0)
  if (work <= 1e-10) return
  const c = channel(origin, delta.map((x) => x * track.traveled) as Vec, 0.003 + 0.005 * Math.sqrt(work))
  if (!tearing) return c
  // Adjacent sections tear differently as the projectile crosses layers.
  // Smooth the local work over a short window to avoid discontinuities.
  const phase = delta[0] * 7 + delta[1] * 5 + delta[2] * 3 + hit.index
  const radii = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12,
      d = t * track.traveled
    const half = track.traveled / 12
    const localWork = track.layers.reduce((s, l) => {
      const overlap = Math.max(0, Math.min(l.end, d + half) - Math.max(l.start, d - half))
      return s + (overlap * l.absorbed) / Math.max(1e-12, l.end - l.start)
    }, 0)
    const spread = Math.sqrt(localWork / work)
    return (
      c.radius * (0.63 + 0.89 * spread + 0.12 * Math.sin(phase + i * 2.3) + 0.14 * Math.sin(Math.PI * t))
    )
  })
  return shapeChannel(c, radii, 1 + 0.35 * Math.abs(delta[1]), phase)
}
export function previousTracks(hit: BodyStrike, depth: number) {
  const tracks: Interval[] = []
  for (const v of hit.body.volumes) {
    if (!v.channels || v.limb !== hit.limb || v.part !== hit.part) continue
    const { origin, delta } = localRay(hit, v)
    tracks.push(...openings(v.channels, origin, delta, 0, depth))
  }
  return union(tracks)
}

export function channelInclination(c: Channel, volume: Volume, body: Basis) {
  return world(c.axis, materialFrame(volume, body))[2]
}
