import { kneel, selfAid } from './aidMotion'
import { smooth } from './rescue'
import { gesture, signalHand } from './signals'
import { actionWeight, workingHand } from './weaponMotion'
import { loadKg } from './handling'
import { startlePose } from './experience'
import { altitude, elevation, type Terrain } from './arena'
import { blendPose, joint, mix, offset, pose, stanceProgress, type Vec } from './body'
import { clamp, weapons } from './model'
import { collapse } from './ragdoll'
import { trackContacts } from './fallContacts'
import type { Battle, Unit } from './sim'

export type Skeleton = ReturnType<typeof pose>

// Keep presentation state out of the battle and save file. Replaying the
// casualty tick captures the same initial conditions, even on a long seek.
const falls = new WeakMap<Unit, ReturnType<typeof collapse>>()
const transfers = new WeakMap<Unit, { from: Skeleton; time: number }>()

// The solved fall may be facing the opposite way from the pickup. Raise the
// torso from the recorded position and turn along the short arc into the grip.
export function transferPose(b: Battle, u: Unit) {
  transfers.set(u, { from: animatedPose(b.terrain, u, b.time), time: b.time })
  falls.delete(u)
}
function carryPose(u: Unit, time: number, p: Skeleton) {
  const transfer = transfers.get(u)
  if (!transfer || time >= transfer.time + 0.6) return p
  const { from } = transfer
  const t = smooth((time - transfer.time) / 0.6)
  const turn = p.angle - from.angle
  const result = blendPose(from, p, t)
  result.angle = from.angle + Math.atan2(Math.sin(turn), Math.cos(turn)) * t
  return result
}

export function beginFall(b: Battle, u: Unit) {
  const { terrain, time } = b
  falls.set(
    u,
    collapse(animatedPose(terrain, u, time), localFloor(terrain, u), u, time, trackContacts(b, u)),
  )
}

// Pose coordinates are metres along the soldier's forward, right and up axes.
export function localFloor(terrain: Terrain, u: Unit) {
  const { x, y, face } = u
  const c = Math.cos(face),
    s = Math.sin(face)
  const base = elevation(terrain, x, y)
  return ([f, r]: Vec) => elevation(terrain, x + c * f - s * r, y + s * f + c * r) - base
}

// Freeze the in-between pose at the interruption tick. Capture the rifle
// basis too so a later recoil or stance change can't move its old endpoints.
// This keeps the cost constant through a run of rapid stance changes.
const interrupted = new WeakMap<Unit, { time: number; from: Skeleton }>()
export function changingStance(terrain: Terrain, u: Unit, time: number) {
  if (stanceProgress(u, time) >= 1) {
    interrupted.delete(u)
    return
  }
  const from = animatedPose(terrain, u, time)
  const stock = from.barrel(0),
    tip = from.barrel(1),
    up = from.barrel(0, 1)
  from.barrel = (n, z = 0) =>
    offset(mix(stock, tip, n), (up[0] - stock[0]) * z, (up[1] - stock[1]) * z, (up[2] - stock[2]) * z)
  interrupted.set(u, { time, from })
}

export const risers = 10
export function gait(u: Unit, stance = u.stance) {
  if (u.stair) return { cycle: 0.5, phase: (u.stair.progress * risers) / 2 }

  const cycle = stance === 'Standing' ? 1.45 : stance === 'Crouching' ? 0.98 : 0.6
  return { cycle, phase: u.travel / cycle + u.slot * 0.25 }
}

// Keep the old hit volumes and launch positions for every rules version. Solve
// the visible chains after blending targets, so limbs don't shrink mid-stride.
export function animatedPose(terrain: Terrain, u: Unit, time: number): Skeleton {
  if (u.down && !u.draggedBy?.drag?.linked && !u.human.surrendered)
    return falls.get(u)?.(time) ?? carryPose(u, time, pose(u, time))
  const p = pose(u, time, actionWeight(u))
  if (u.down) return carryPose(u, time, p)
  const ground = localFloor(terrain, u)
  const current = gait(u),
    before = gait(u, u.previousStance)
  const progress = stanceProgress(u, time)
  const upright = u.stance === 'Standing' ? progress : u.previousStance === 'Standing' ? 1 - progress : 0
  const crouched =
    u.stance === 'Crouching' ? progress : u.previousStance === 'Crouching' ? 1 - progress : 0
  const speed = u.stair ? 1 : Math.hypot(u.velocity.x, u.velocity.y)
  const walking = u.moving ? clamp(speed * 1.8, 0, 1) * (upright + crouched) : 0
  const sway =
    ((1 - progress) * Math.sin(before.phase * Math.PI * 2) +
      progress * Math.sin(current.phase * Math.PI * 2)) *
    walking
  const stair = u.stair
  const angle =
    (stair ? Math.atan2(stair.to.y - stair.from.y, stair.to.x - stair.from.x) : u.heading) - u.face
  let lower = 0
  for (const l of p.limbs) {
    // During contact the boot travels back at exactly ground speed. Recover
    // on a raised arc and shorten the stride of an injured leg.
    const plant = ({ phase, cycle }: ReturnType<typeof gait>): Vec => {
      const step = (phase + (l.j < 0 ? 0.5 : 0)) % 1
      const swing = Math.max(0, step * 2 - 1)
      const recover = swing * swing * (3 - 2 * swing)
      const stride = cycle * (0.25 - step + recover)
      // Synchronize both planted soles to individual treads, including descent.
      // Raise the leading boot before swinging it past the next riser.
      const rise = stair ? ((stair.to.lift ?? 0) - (stair.from.lift ?? 0)) / risers : 0
      const tread = rise * (0.5 - step * 2 + 2 * recover)
      const lift = Math.sin(Math.PI * swing) ** 2
      return [
        Math.cos(angle) * stride,
        l.j * 0.135 + Math.sin(angle) * stride,
        0.09 + tread + lift * (0.158 - 0.07 * crouched),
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
  const shift = (v: Vec) =>
    offset(v, 0, 0, walking * crouched * 0.085 - Math.min(stair ? 0.28 : 0.17, lower))
  p.hip = shift(p.hip)
  const hit = u.wounds.at(-1)
  const age = time - u.woundTime
  const impulse =
    hit && age >= 0 && age < 0.5
      ? Math.min(hit.severity, 1) * Math.sin(age * 28) * Math.exp(-age * 9)
      : 0
  const dir = (hit?.angle ?? 0) - u.face
  // Move shoulders and both grips together, with a slightly later recovery
  // at the head. Leave the firing instant and care sockets undisturbed.
  const reflex = !u.aid?.started && !u.drag?.linked && startlePose(u, time)
  const settle = reflex ? clamp((time - u.lastShot) * 9, 0, 1) : 0
  const duck = reflex ? reflex.bend * settle : 0
  const lean = reflex ? reflex.lean * settle : 0
  // Carry load into the direction of travel. An exhausted soldier breathes
  // through the shoulders, with the motion damped when acquiring a target.
  const free =
    !u.aid?.started && !u.drag?.linked && u.human.response?.kind !== 'Frozen' && !u.human.surrendered
  const weight = free ? clamp((time - u.lastShot) * 5, 0, 1) * (u.target ? 0.18 : 1) : 0
  const carry = walking * weight * clamp(speed / 3, 0, 1) * (0.032 + 0.0022 * loadKg(u))
  const breath = weight * clamp(u.fatigue / 100, 0, 1) * 0.023 * Math.sin(time * 3.9 + u.slot)
  const react = (v: Vec, strength = 1) =>
    offset(
      shift(v),
      arc[0] +
        carry * Math.cos(angle) +
        duck * 0.042 * strength +
        Math.cos(dir) * impulse * 0.14 * strength,
      arc[1] +
        carry * Math.sin(angle) +
        lean * 0.086 * strength +
        Math.sin(dir) * impulse * 0.12 * strength,
      arc[2] + breath - duck * 0.084 * strength - Math.abs(impulse) * 0.05,
    )
  p.shoulders = react(p.shoulders)
  p.head = react(p.head, 1.4)

  // Pivot the rifle at the stock. Apply less sway while sighting, and lock
  // the procedural offset out at discharge to meet the recorded muzzle.
  const barrel = p.barrel
  const pitch = weight * (Math.sin(time * 2.6 + u.s.id) * 0.009 - Math.abs(sway) * 0.079)
  p.barrel = (length, z = 0) =>
    offset(react(barrel(length, z)), 0, weight * length * sway * 0.045, pitch * length)
  // Bring the cheek to the comb while acquiring the sight picture. Rotate
  // around the muzzle so the stock, sights and both grips move as a rigid
  // assembly. The collision pose and recorded launch point stay independent.
  if (free && u.target && !u.reload && !u.jam && u.aimed > 0 && time >= u.stunnedUntil) {
    const t = clamp(u.aimed / 0.26, 0, 1)
    const aim = t * t * (3 - 2 * t) * (1 - 0.68 * duck)
    const sight = [0.081, 0.123, 0.112, 0.081][u.s.gun]
    const raw = p.barrel
    const tip = raw(weapons[u.s.gun].length)
    const pitch = aim * (upright + crouched) * (sight > 0.1 ? 0.028 : 0.055)
    const c = Math.cos(pitch),
      s = Math.sin(pitch)
    p.barrel = (length, z = 0) => {
      const [x, y, h] = raw(length, z)
      return [
        tip[0] + (x - tip[0]) * c + (h - tip[2]) * s,
        y,
        tip[2] + (h - tip[2]) * c - (x - tip[0]) * s,
      ]
    }
    const eye = p.barrel(p.head[0] - p.barrel(0)[0] + 0.11, sight)
    p.head = offset(
      p.head,
      0.038 * aim,
      clamp(eye[1] - 0.034 - p.head[1], -0.085, 0.085) * aim,
      clamp(eye[2] - 0.006 - p.head[2], -0.065, 0.03) * aim,
    )
  }
  const patient = u.drag?.linked ? u.drag.patient : u.aid?.started ? u.aid.patient : undefined
  // Transform the actual patient sockets into the helper's moving frame.
  const partner = patient && patient !== u && patient.down ? patient : undefined
  const casualty = partner && animatedPose(terrain, partner, time)
  for (const l of p.limbs) {
    l.thigh = shift(l.thigh)
    const knee = joint(l.thigh, l.boot, [1, l.j * 0.24, 0.2], 0.438, 0.433)
    l.knee = mix(l.knee, knee, Math.max(walking, upright))
    l.knee[2] = Math.max(l.knee[2], ground(l.knee) + 0.09)
    l.shoulder = react(l.shoulder)
    const grip = l.j < 0 ? 0.46 : 0.256
    const delta = barrel(grip, -0.057)
    const working = free && l.j < 0 && (u.swap || u.jam)
    const held = free && !working && Math.hypot(...l.hand.map((x, i) => x - delta[i])) < 0.001
    l.hand = held ? p.barrel(grip, -0.057) : shift(l.hand)
    if (working) l.hand = workingHand(u, p.barrel, p.hip, 1 - upright - crouched)
    const cue = l.j < 0 && held && gesture(u, time)
    if (cue) l.hand = signalHand(cue, l.hand, l.shoulder, p.head, 1 - upright - crouched)
    if (partner && casualty) {
      const point = u.drag?.linked
        ? casualty.limbs[l.j < 0 ? 0 : 1].shoulder
        : mix(casualty.hip, casualty.shoulders, partner.injury === 'abdomen' ? 0.36 : 0.73)
      const dx =
        partner.x - u.x + Math.cos(casualty.angle) * point[0] - Math.sin(casualty.angle) * point[1]
      const dy =
        partner.y - u.y + Math.sin(casualty.angle) * point[0] + Math.cos(casualty.angle) * point[1]
      const z = point[2] + altitude(terrain, partner) - altitude(terrain, u)
      const contact: Vec = [
        dx * Math.cos(u.face) + dy * Math.sin(u.face),
        dy * Math.cos(u.face) - dx * Math.sin(u.face),
        z,
      ]
      l.hand = u.drag?.linked
        ? contact
        : offset(contact, 0, l.j * 0.055, 0.135 + Math.sin(time * 8) * 0.017)
    }
    // Limit the hand to the arm's reach when kneeling to give aid or
    // changing the magazine. This keeps the wrist attached during blends.
    const reach = Math.hypot(...l.hand.map((x, i) => x - l.shoulder[i]))
    if ((!held || cue) && reach > 0.64) l.hand = mix(l.shoulder, l.hand, 0.64 / reach)
    l.elbow = joint(l.shoulder, l.hand, [-0.31, l.j * 0.6, -1], 0.306, 0.334)
    l.elbow[2] = Math.max(ground(l.elbow) + 0.085, l.elbow[2])
  }
  if (patient === u) selfAid(u, p)
  else if (casualty && u.aid?.started) kneel(terrain, u, p, casualty)
  const interruptedAt = interrupted.get(u)
  if (interruptedAt && progress < 1 && interruptedAt.time === u.stanceAt) {
    return blendPose(interruptedAt.from, p, progress)
  }
  return p
}
