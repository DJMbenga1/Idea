import { rescueMarks, smooth } from './rescue'
import { socket } from './aidMotion'
import { flightAt, releases, type TraumaCue } from './trauma'
import { mix } from './body'
import { displayPose } from './playbackPose'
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
  const p = displayPose(b.terrain, u, time)
  const tight = (1 - p.fall) * clamp((lens - 1) / 0.85, 0, 1)
  const weight = 0.17 + 0.81 * tight
  const [f, r, z] = p.hip.map((v, i) => v + (p.shoulders[i] - v) * weight)
  const lead = (1 - p.fall) * (0.13 + 0.07 * tight)
  const x = u.x + Math.cos(p.angle) * (f + lead) - Math.sin(p.angle) * r
  const y = u.y + Math.sin(p.angle) * (f + lead) + Math.cos(p.angle) * r
  return { x, y, z: altitude(b.terrain, u) + z }
}

// A replay cut aims at the injured joint and eases back to include the
// landing. Compute the whole move from tape time, even on a single step.
export function impactFrame(b: Battle, u: Unit, time: number, cue: TraumaCue, center: Position) {
  const age = time - cue.time
  if (cue.id !== u.s.id || age < -0.85 || age > 3.5) return 1
  const ease = (a: number, z: number) => {
    const x = clamp((age - a) / (z - a), 0, 1)
    return x * x * (3 - 2 * x)
  }
  const p = displayPose(b.terrain, u, time)
  const l = p.limbs[cue.limb?.startsWith('left') ? 0 : 1]
  const head = cue.effect === 'Open skull'
  const joint = cue.limb
    ? cue.limb.endsWith('arm')
      ? l.elbow
      : l.knee
    : head
      ? p.head
      : mix(p.hip, p.shoulders, cue.effect === 'Evisceration' ? 0.24 : 0.69)
  const [f, r, z] = joint
  const c = Math.cos(p.angle),
    s = Math.sin(p.angle)
  const weight = ease(-0.85, -0.45) * (1 - ease(0.12, 1.23)) * (head ? 0.79 : 0.66)
  center.x += (u.x + c * f - s * r - center.x) * weight
  center.y += (u.y + s * f + c * r - center.y) * weight
  center.z += (altitude(b.terrain, u) + z - center.z) * weight
  const tight = head ? 1.64 : cue.limb ? 1.32 : 1.44
  let zoom = 1 + (tight - 1) * ease(-0.85, -0.08) * (1 - ease(0.09, 1.28))
  if (cue.limb && age >= 0) {
    const piece = releases(b).find(
      (p) => p.owner === cue.id && p.time === cue.time && p.kind === cue.limb,
    )
    if (piece) {
      const { start, end } = flightAt(piece, time)
      const [x, y, z] = mix(start, end, 0.5)
      const spread = Math.hypot(x - center.x, y - center.y)
      const follow = ease(0.04, 0.86) * (1 - ease(1.95, 3.5))
      const offset = Math.min(0.32, 0.9 / Math.max(0.01, spread)) * follow
      center.x += (x - center.x) * offset
      center.y += (y - center.y) * offset
      center.z += (z - center.z) * offset
      zoom *= 1 - follow * clamp((spread - 1.35) * 0.15, 0, 0.35)
    }
  }
  return zoom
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

// Hold both actors during the approach, drift down to the hands while the
// dressing is being secured, then widen along the actual evacuation route.
// Use only this snapshot for framing, even when the complete tape is indexed.
export function rescueFrame(b: Battle, u: Unit, time: number, center: Position) {
  const mark = rescueMarks(b).findLast((m) => m.patient === u.s.id)
  const helper =
    u.compression ??
    u.draggedBy ??
    b.units.find((v) => v.aid?.patient === u) ??
    (mark && b.units.find((v) => v.s.id === mark.helper))
  if (!helper) return 1
  if (helper === u) {
    if (!u.aid?.started) return 1
    const rig = displayPose(b.terrain, u, time)
    const mid = socket(b.terrain, u, rig.angle, mix(rig.limbs[0].hand, rig.limbs[1].hand, 0.5))
    const t = smooth(u.aid.elapsed / 0.55) * smooth((u.aid.duration - u.aid.elapsed) / 0.45)
    for (const axis of ['x', 'y', 'z'] as const) center[axis] += (mid[axis] - center[axis]) * 0.72 * t
    return 1 + 0.26 * t
  }
  const aid = helper.aid?.patient === u ? helper.aid : undefined
  const drag = helper.drag?.patient === u ? helper.drag : undefined
  const handed = u.evacuatedAt != null
  const d = Math.hypot(helper.x - u.x, helper.y - u.y)
  const weight = handed
    ? 1
    : smooth((3.7 - d) / 1.7) * (aid || drag ? 1 : smooth(1 - (time - (mark?.time ?? 0)) / 1.4))
  if (!weight) return 1
  const rig = displayPose(b.terrain, helper, time)
  const torso = socket(b.terrain, helper, rig.angle, mix(rig.hip, rig.shoulders, 0.55))
  const working = aid?.started
    ? smooth((aid.elapsed - 0.12) / 0.88) * smooth((aid.duration - aid.elapsed) / 0.72)
    : 0
  const hands = socket(b.terrain, helper, rig.angle, mix(rig.limbs[0].hand, rig.limbs[1].hand, 0.5))
  const frame = handed ? 0.5 + 0.5 * smooth((time - u.evacuatedAt!) / 0.65) : 0.47
  for (const axis of ['x', 'y', 'z'] as const) {
    const pair = center[axis] + (torso[axis] - center[axis]) * frame
    const detail = hands[axis] * 0.59 + torso[axis] * 0.25 + center[axis] * 0.16
    center[axis] += (pair + (detail - pair) * working - center[axis]) * weight
  }
  return 1 + weight * (-0.18 + working * 0.37 - 0.11 * clamp(d - 1.5, 0, 1))
}
