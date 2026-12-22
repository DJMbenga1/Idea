import { flowPath, perfuse, type FlowPath } from './flowPath'
import type { Channel } from './channels'
import type { Track } from './anatomy'
import { collisionBody } from './body'
import { channelInclination } from './deformation'
import type { Unit } from './sim'

// Connected spaces in the local wound frame. All quantities use
// the same normalized volume scale as circulating blood.
export type Flow = {
  path?: FlowPath
  retained: number[]
  capacity: number[]
  source: number[]
  drained: number
  lost: number
  through: boolean
}
export function initialFlow(c: Channel, track: Track, through: boolean, detailed = false): Flow {
  if (detailed) return flowPath(c, track, through)
  const source = [0, 0, 0],
    capacity = [0, 0, 0]
  const radii = c.profile!.radii
  for (let i = 0; i < 3; i++) {
    const a = (i * track.traveled) / 3,
      b = ((i + 1) * track.traveled) / 3
    for (const layer of track.layers) {
      const overlap = Math.max(0, Math.min(b, layer.end) - Math.max(a, layer.start))
      source[i] += (layer.absorbed * overlap) / Math.max(1e-12, layer.end - layer.start)
    }
    const area = radii.slice(4 * i, 4 * i + 5).reduce((s, r) => s + (r / 0.006) ** 2, 0) / 5
    capacity[i] = 0.06 + area * c.length * 1.8
  }
  const work = source.reduce((a, b) => a + b, 0)
  return {
    retained: [0, 0, 0],
    drained: 0,
    lost: 0,
    through,
    capacity,
    source: source.map((v) => v / work),
  }
}

export function transport(
  f: Flow,
  loss: number,
  incline: number,
  dt: number,
  moving: boolean,
  dressed: boolean,
) {
  if (f.path) return perfuse(f, f.path, loss, incline, dt, moving, dressed)
  f.lost += loss
  const q = f.retained
  for (let i = 0; i < 3; i++) q[i] += loss * f.source[i]
  // Pressure and gravitational head drive flow. Limit each flux to
  // what its donor contains, including at a closed far end.
  const mobility = dt * (moving ? 1.6 : 1)
  for (let i = 0; i < 2; i++) {
    const difference = q[i] / f.capacity[i] - q[i + 1] / f.capacity[i + 1] - incline * 0.36
    const flux = Math.min(q[i], Math.max(-q[i + 1], mobility * difference * 0.32))
    q[i] -= flux
    q[i + 1] += flux
  }
  if (!dressed)
    for (const i of f.through ? [0, 2] : [0]) {
      const drain = Math.min(q[i], ((mobility * q[i]) / f.capacity[i]) * 0.54)
      q[i] -= drain
      f.drained += drain
    }
}

export function advanceFluid(u: Unit, time: number, dt: number, loss: number) {
  if (!u.wounds.some((w) => w.flow)) return 0
  // A partial deposit first has to bridge the source before it can slow bleeding.
  const rate = (w: Unit['wounds'][number]) =>
    w.dressed ? 0 : w.bleed * (1 - (0.85 * Math.max(0, (w.flow?.path?.seal ?? 0) - 0.12)) / 0.88)
  const totalRate = () => u.wounds.reduce((sum, w) => sum + rate(w), 0)
  const active = totalRate()
  const body = collisionBody(u, time, true)
  let pressure = 0
  for (const w of u.wounds) {
    const c = w.response?.channel,
      f = w.flow
    if (!c || !f) continue
    const volume = body.volumes.find((v) => v.limb === w.limb && v.region === w.region)
    const incline = volume ? channelInclination(c, volume, body) : 0
    transport(f, active ? (loss * rate(w)) / active : 0, incline, dt, u.moving, w.dressed)
    // Normal filling is already represented by trauma. Only overfilling
    // a local compartment adds a separate pressure floor.
    if (f.path) {
      const held = f.retained.reduce((s, q) => s + q, 0)
      pressure = Math.max(pressure, held / f.capacity.reduce((s, v) => s + v, 0) - 1)
    } else
      for (const [i, q] of f.retained.entries()) pressure = Math.max(pressure, q / f.capacity[i] - 1)
  }
  if (u.wounds.some((w) => w.flow?.path)) u.bleeding = totalRate()
  return Math.min(35, pressure * 1.5)
}
