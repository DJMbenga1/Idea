import { animatedPose } from './animation'
import { altitude, foundation, intersect, type Box, type Terrain } from './arena'
import type { Position } from './ballistics'
import { clamp } from './model'
import type { Battle, Unit } from './sim'

export type Angles = { yaw: number; tilt: number; sweepAt?: number }
export const initialAngles = (): Angles => ({ yaw: 36, tilt: 26 })
const radians = Math.PI / 180

// Sweep is a function of the tape clock. It stops on pause, runs backwards
// on rewind and doesn't accumulate a different angle on slower machines.
export function bearing(a: Angles, time: number) {
  const degrees = a.yaw + (a.sweepAt == null ? 0 : 16 * (time - a.sweepAt))
  return ((degrees % 360) + 360) % 360
}
export function turn(a: Angles, time: number, dx: number, dy: number): Angles {
  return { yaw: bearing(a, time) + dx, tilt: clamp(a.tilt + dy, 16, 68) }
}
export function sweep(a: Angles, time: number): Angles {
  return { ...turn(a, time, 0, 0), sweepAt: a.sweepAt == null ? time : undefined }
}

export function orbitView(center: Position, a: Angles, time: number) {
  const yaw = bearing(a, time) * radians,
    tilt = a.tilt * radians
  // Horizontal unit vector towards the camera, plus its elevation.
  const sx = Math.sin(yaw),
    sy = Math.cos(yaw)
  const rise = Math.sin(tilt),
    run = Math.cos(tilt)
  function project(x: number, y: number, z: number) {
    const dx = x - center.x,
      dy = y - center.y,
      dz = z - center.z
    const range = dx * sx + dy * sy
    return {
      x: dx * sy - dy * sx,
      y: range * rise - dz * run,
      depth: range * run + dz * rise,
    }
  }
  return { ...center, sx, sy, rise, run, project }
}
export type OrbitView = ReturnType<typeof orbitView>

// Rotate the world about a point on the animated body. As the lens tightens,
// shift up from the belt towards the cheek and the shoulder stock.
export function orbitCenter(b: Battle, u: Unit, time: number, lens: number): Position {
  const p = animatedPose(b.terrain, u, time)
  const tight = u.down ? 0 : clamp((lens - 1) / 0.85, 0, 1)
  const weight = 0.17 + 0.81 * tight
  const [f, r, z] = p.hip.map((v, i) => v + (p.shoulders[i] - v) * weight)
  const lead = u.down ? 0 : 0.13 + 0.07 * tight
  const x = u.x + Math.cos(p.angle) * (f + lead) - Math.sin(p.angle) * r
  const y = u.y + Math.sin(p.angle) * (f + lead) + Math.cos(p.angle) * r
  return { x, y, z: altitude(b.terrain, u) + z }
}

// Reduce only a foreground obstruction along the line to the subject.
// Never mutate the collision box or create a sight line for the simulation.
export function cutHeight(o: Box, terrain: Terrain, view: OrbitView) {
  const base = foundation(terrain, o)
  const range = 30
  const pad = o.part === 'deck' ? 0.18 : 0.49
  const t = intersect(view, range * view.sx, range * view.sy, o, pad)
  if (!Number.isFinite(t)) return o.h
  const top = view.z + (range * t * view.rise) / view.run
  if (base + o.h < top - 0.23) return o.h
  const end = { x: view.x + range * view.sx, y: view.y + range * view.sy }
  const far = 1 - intersect(end, -range * view.sx, -range * view.sy, o, pad)
  if (base > view.z + (range * far * view.rise) / view.run + 0.66) return o.h
  const margin = o.part === 'deck' ? 0.46 : o.part ? 1.14 : 0.58
  return Math.min(o.h, Math.max(0, top - base - margin))
}
