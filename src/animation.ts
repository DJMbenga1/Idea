import { elevation, type Terrain } from './arena'
import { joint, mix, offset, pose, stanceProgress, type Vec } from './body'
import { clamp } from './model'
import { collapse } from './ragdoll'
import type { Unit } from './sim'

export type Skeleton = ReturnType<typeof pose>

// Keep presentation state out of the battle and save file. Replaying the
// casualty tick captures the same initial conditions, even on a long seek.
const falls = new WeakMap<Unit, ReturnType<typeof collapse>>()
export const releaseFall = (u: Unit) => falls.delete(u)

export function beginFall(terrain: Terrain, u: Unit, time: number) {
  falls.set(u, collapse(animatedPose(terrain, u, time), localFloor(terrain, u), u, time))
}

// Pose coordinates are metres along the soldier's forward, right and up axes.
export function localFloor(terrain: Terrain, u: Unit) {
  const { x, y, face } = u
  const c = Math.cos(face),
    s = Math.sin(face)
  const base = elevation(terrain, x, y)
  return ([f, r]: Vec) => elevation(terrain, x + c * f - s * r, y + s * f + c * r) - base
}

export function gait(u: Unit, stance = u.stance) {
  const cycle = stance === 'Standing' ? 1.45 : stance === 'Crouching' ? 0.98 : 0.6
  return { cycle, phase: u.travel / cycle + u.slot * 0.25 }
}

// Keep the old hit volumes and launch positions for every rules version. Solve
// the visible chains after blending targets, so limbs don't shrink mid-stride.
export function animatedPose(terrain: Terrain, u: Unit, time: number): Skeleton {
  if (u.down && !u.draggedBy?.drag?.linked && !u.human.surrendered)
    return falls.get(u)?.(time) ?? pose(u, time)
  const p = pose(u, time)
  if (u.down) return p
  const ground = localFloor(terrain, u)
  const current = gait(u),
    before = gait(u, u.previousStance)
  const progress = stanceProgress(u, time)
  const upright = u.stance === 'Standing' ? progress : u.previousStance === 'Standing' ? 1 - progress : 0
  const crouched =
    u.stance === 'Crouching' ? progress : u.previousStance === 'Crouching' ? 1 - progress : 0
  const speed = Math.hypot(u.velocity.x, u.velocity.y)
  const walking = u.moving ? clamp(speed * 1.8, 0, 1) * (upright + crouched) : 0
  const sway =
    ((1 - progress) * Math.sin(before.phase * Math.PI * 2) +
      progress * Math.sin(current.phase * Math.PI * 2)) *
    walking
  const angle = u.heading - u.face
  let lower = 0
  for (const l of p.limbs) {
    // During contact the boot travels back at exactly ground speed. Recover
    // on a raised arc and shorten the stride of an injured leg.
    const plant = ({ phase, cycle }: ReturnType<typeof gait>): Vec => {
      const step = (phase + (l.j < 0 ? 0.5 : 0)) % 1
      const swing = Math.max(0, step * 2 - 1)
      const stride = cycle * (0.25 - Math.min(step, 0.5) + swing * swing * (1.5 - swing))
      const lift = Math.sin(Math.PI * swing) ** 2
      return [
        Math.cos(angle) * stride,
        l.j * 0.135 + Math.sin(angle) * stride,
        0.09 + lift * (0.158 - 0.07 * crouched),
      ]
    }
    const weak = u.injuries.includes(l.j < 0 ? 'left leg' : 'right leg')
    const target = progress === 1 ? plant(current) : mix(plant(before), plant(current), progress)
    l.boot = mix(l.boot, target, walking * (weak ? 0.4 : 1))
    l.boot[2] += ground(l.boot)
    // Lower the pelvis on a downhill step rather than extending the shin.
    const span = (l.boot[0] - l.thigh[0]) ** 2 + (l.boot[1] - l.thigh[1]) ** 2
    lower = Math.max(
      lower,
      (l.thigh[2] - l.boot[2] - Math.sqrt(Math.max(0, 0.87 ** 2 - span))) * upright,
    )
  }
  // Arc the upper body through the change of stance instead of compressing
  // the spine as it pitches forward. Keep the rifle and hands in that frame.
  const transition = 4 * progress * (1 - progress)
  const spineLength = Math.hypot(...p.shoulders.map((x, i) => x - p.hip[i]))
  const extend = transition * Math.max(0, 0.495 / spineLength - 1)
  const arc = p.shoulders.map((x, i) => (x - p.hip[i]) * extend)
  const shift = (v: Vec) => offset(v, 0, 0, walking * crouched * 0.085 - Math.min(0.17, lower))
  p.hip = shift(p.hip)
  const hit = u.wounds.at(-1)
  const age = time - u.woundTime
  const impulse =
    hit && age >= 0 && age < 0.5
      ? Math.min(hit.severity, 1) * Math.sin(age * 28) * Math.exp(-age * 9)
      : 0
  const dir = (hit?.angle ?? 0) - u.face
  const react = (v: Vec, strength = 1) =>
    offset(
      shift(v),
      arc[0] + Math.cos(dir) * impulse * 0.14 * strength,
      arc[1] + Math.sin(dir) * impulse * 0.12 * strength,
      arc[2] - Math.abs(impulse) * 0.05,
    )
  p.shoulders = react(p.shoulders)
  p.head = react(p.head, 1.4)

  // Pivot the rifle at the stock. Apply less sway while sighting, and lock
  // the procedural offset out at discharge to meet the recorded muzzle.
  const barrel = p.barrel
  const free = !u.aid?.started && !u.drag?.linked && u.human.response?.kind !== 'Frozen'
  const weight = free ? clamp((time - u.lastShot) * 5, 0, 1) * (u.target ? 0.18 : 1) : 0
  const pitch = weight * (Math.sin(time * 2.6 + u.s.id) * 0.009 - Math.abs(sway) * 0.079)
  p.barrel = (length, z = 0) =>
    offset(react(barrel(length, z)), 0, weight * length * sway * 0.045, pitch * length)
  for (const l of p.limbs) {
    l.thigh = shift(l.thigh)
    const knee = joint(l.thigh, l.boot, [1, l.j * 0.24, 0.2], 0.438, 0.433)
    l.knee = mix(l.knee, knee, Math.max(walking, upright))
    l.knee[2] = Math.max(l.knee[2], ground(l.knee) + 0.09)
    l.shoulder = react(l.shoulder)
    const grip = l.j < 0 ? 0.46 : 0.256
    const delta = barrel(grip, -0.057)
    const held = free && Math.hypot(...l.hand.map((x, i) => x - delta[i])) < 0.001
    l.hand = held ? p.barrel(grip, -0.057) : shift(l.hand)
    // Limit the hand to the arm's reach when kneeling to give aid or
    // changing the magazine. This keeps the wrist attached during blends.
    const reach = Math.hypot(...l.hand.map((x, i) => x - l.shoulder[i]))
    if (!held && reach > 0.64) l.hand = mix(l.shoulder, l.hand, 0.64 / reach)
    l.elbow = joint(l.shoulder, l.hand, [-0.31, l.j * 0.6, -1], 0.306, 0.334)
    l.elbow[2] = Math.max(ground(l.elbow) + 0.085, l.elbow[2])
  }
  return p
}
