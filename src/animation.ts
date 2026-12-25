import { gait, locomotion, runFraction, stepTarget } from './locomotion'
export { gait, risers } from './locomotion'
import { kneel, selfAid } from './aidMotion'
import { smooth } from './rescue'
import { gesture, signalHand } from './signals'
import { actionWeight, workingHand } from './weaponMotion'
import { loadKg } from './handling'
import { startlePose } from './experience'
import { altitude, elevation, type Terrain } from './arena'
import {
  blendPose,
  feltAge,
  joint,
  limb,
  missing,
  mix,
  offset,
  pose,
  stanceProgress,
  type Vec,
} from './body'
import { weaponFamily, clamp, weapons } from './model'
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

export function freezeBarrel(from: Skeleton) {
  const stock = from.barrel(0),
    tip = from.barrel(1),
    up = from.barrel(0, 1)
  from.barrel = (n, z = 0) =>
    offset(mix(stock, tip, n), (up[0] - stock[0]) * z, (up[1] - stock[1]) * z, (up[2] - stock[2]) * z)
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
  freezeBarrel(from)
  interrupted.set(u, { time, from })
}

// Save the moving pose before a wound, treatment or pickup changes the
// hands and stance. The first interruption owns the pose for the whole tick.
// Resolve the gun basis now, since rig.barrel may read the operator's drift.
const transitions = new WeakMap<Unit, { time: number; from: Skeleton; duration: number }>()
export function changingAction(b: Battle, u: Unit, duration = 0.28) {
  if (u.down || transitions.get(u)?.time === b.time) return
  const from = animatedPose(b.terrain, u, b.time)
  freezeBarrel(from)
  transitions.set(u, { time: b.time, from, duration })
}

// Keep the old hit volumes and launch positions for every rules version. Solve
// the visible chains after blending targets, so limbs don't shrink mid-stride.
export function animatedPose(terrain: Terrain, u: Unit, time: number): Skeleton {
  if (u.down && !u.draggedBy?.drag?.linked && !u.human.surrendered)
    return falls.get(u)?.(time) ?? carryPose(u, time, pose(u, time))
  if (u.down) return carryPose(u, time, pose(u, time, actionWeight(u)))
  const action = transitions.get(u)
  if (action?.time === time) return action.from
  const motion = locomotion(u, time)
  const p = pose(u, time, actionWeight(u), motion)
  const ground = localFloor(terrain, u)
  const current = gait(u),
    before = gait(u, u.previousStance)
  const progress = stanceProgress(u, time)
  const upright = u.stance === 'Standing' ? progress : u.previousStance === 'Standing' ? 1 - progress : 0
  const crouched =
    u.stance === 'Crouching' ? progress : u.previousStance === 'Crouching' ? 1 - progress : 0
  const { speed, drive } = motion
  const walking = drive * (upright + crouched)
  const crawl = drive * (1 - upright - crouched)
  const run = u.stair ? 0 : runFraction(speed) * drive * upright
  const creep = drive * crouched
  const wave = (phase: number, n = 1) =>
    (1 - progress) * Math.sin(before.phase * 2 * Math.PI * n + phase) +
    progress * Math.sin(current.phase * 2 * Math.PI * n + phase)
  const sway = wave(0) * walking
  const rotate = wave(Math.PI / 2) * walking
  const stair = u.stair
  const angle =
    (stair ? Math.atan2(stair.to.y - stair.from.y, stair.to.x - stair.from.x) : motion.heading) - u.face
  const { hit, feltAt, age } = feltAge(u, time)
  const leg =
    u.injuries.find((l) => l.endsWith('leg')) ?? u.s.recovery?.find((w) => w.part === 'leg')?.limb
  const weak = leg ? (leg === 'left leg' ? -1 : 1) : 0
  const favor = weak * Math.max(0, weak * sway)
  const guard =
    hit && feltAt != null ? smooth(age / 0.18) * smooth((u.stunnedUntil - time + 0.36) / 0.45) : 0
  const side = hit?.limb?.startsWith('left') ? -1 : 1
  const brace = hit?.part === 'leg' ? side * guard * (upright + crouched) : 0
  // Compress on loading, rise through mid-stance and let the pelvis
  // advance over the support foot. The upper body counters this rotation.
  const bob =
    (-0.024 - (0.027 + 0.018 * run) * wave(Math.PI * 0.74, 2)) * walking -
    0.03 * run -
    0.041 * Math.abs(favor)
  const lateral = 0.036 * sway - 0.045 * favor - 0.087 * brace
  const free =
    !u.aid?.started && !u.drag?.linked && u.human.response?.kind !== 'Frozen' && !u.human.surrendered
  const weight = free ? clamp((time - u.lastShot) * 5, 0, 1) * (1 - 0.82 * motion.ready) : 0
  // Off the sights, a crouched walker carries the hips higher and further back,
  // over boots that stay bent under the body.
  const hunch = creep * weight
  const shiftHip: Vec = [
    0.018 * wave(0, 2) * walking - 0.1 * hunch,
    lateral,
    bob + 0.085 * creep + 0.12 * hunch,
  ]
  let lower = 0
  for (const l of p.limbs) {
    const target = stepTarget(u, motion, u.stance, l.j, weak === l.j)
    const foot =
      progress === 1
        ? target
        : mix(stepTarget(u, motion, u.previousStance!, l.j, weak === l.j), target, progress)
    l.boot = mix(l.boot, foot, walking)
    if (crawl) {
      if (missing(u, limb(l.j, 'leg'))) {
        l.boot = offset(l.thigh, -0.16, l.j * 0.07, -0.03)
        l.knee = offset(l.thigh, -0.07, l.j * 0.05, -0.02)
      } else {
        const pull = l.j * wave(0) * crawl
        l.boot = offset(l.boot, 0.14 * pull, l.j * 0.07 * Math.max(pull, 0), 0.037 * Math.max(pull, 0))
        l.knee = offset(l.knee, 0.14 * pull, l.j * 0.114 * Math.max(pull, 0), 0)
      }
    }
    l.boot[2] += ground(l.boot)
    l.thigh = offset(l.thigh, l.j * (0.036 * rotate + 0.042 * wave(0) * crawl), 0, -0.009 * l.j * sway)
    // Leave some flex at full extension. A smooth minimum avoids a
    // straight-knee snap when the other leg takes over on a slope.
    const span = (l.boot[0] - l.thigh[0] - shiftHip[0]) ** 2 + (l.boot[1] - l.thigh[1] - lateral) ** 2
    lower = Math.max(
      lower,
      (l.thigh[2] + shiftHip[2] - l.boot[2] - Math.sqrt(Math.max(0, 0.85 ** 2 - span))) * upright,
    )
  }
  // Arc the upper body through the change of stance instead of compressing
  // the spine as it pitches forward. Keep the rifle and hands in that frame.
  const transition = 4 * progress * (1 - progress)
  const spineLength = Math.hypot(...p.shoulders.map((x, i) => x - p.hip[i]))
  const extend = transition * Math.max(0, 0.495 / spineLength - 1)
  const arc = p.shoulders.map((x, i) => (x - p.hip[i]) * extend)
  const shift = (v: Vec) =>
    offset(v, shiftHip[0], lateral, shiftHip[2] - Math.min(stair ? 0.28 : 0.17, lower))
  p.hip = shift(p.hip)
  const impulse =
    hit && feltAt != null && age >= 0 && age < 0.56
      ? Math.min(hit.severity + 0.12, 1) * Math.sin(age * 22) * Math.exp(-age * 7.8)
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
  const carry = walking * weight * clamp(speed / 3, 0, 1) * (0.032 + 0.0022 * loadKg(u))
  // A runner pitches forward over the leading boot. A crouched man bends well
  // over his knees and lifts his face, so his back stays below the cover line.
  const pitched = 0.13 * weight * run + 0.23 * hunch
  const sunk = 0.035 * weight * run + 0.16 * hunch
  const breath = weight * clamp(u.fatigue / 100, 0, 1) * 0.023 * Math.sin(time * 3.9 + u.slot)
  const shrug = hit?.part === 'arm' ? guard * side : 0
  const fold = hit?.part === 'abdomen' ? 0.082 * guard * (upright + crouched) : 0
  const counter = weight * ((0.039 + 0.034 * run) * rotate + 0.056 * wave(0) * crawl)
  const react = (v: Vec, strength = 1) =>
    offset(
      shift(v),
      arc[0] +
        (carry + pitched) * Math.cos(angle) +
        (duck * 0.042 + fold) * strength +
        Math.cos(dir) * impulse * 0.14 * strength,
      arc[1] +
        (carry + pitched * 0.6) * Math.sin(angle) +
        (lean * 0.086 - 0.016 * sway - 0.042 * brace + 0.033 * shrug) * strength +
        Math.sin(dir) * impulse * 0.12 * strength,
      arc[2] +
        breath -
        sunk -
        (duck * 0.084 + fold) * strength -
        Math.abs(impulse) * 0.05 -
        bob * 0.32 * strength,
    )
  p.shoulders = react(p.shoulders)
  p.head = offset(react(p.head, 1.4), 0.045 * (weight * run + hunch), 0, -0.02 * hunch)

  // Pivot the rifle at the stock. Apply less sway while sighting, and lock
  // the procedural offset out at discharge to meet the recorded muzzle.
  const barrel = p.barrel
  const pitch =
    weight * (Math.sin(time * 2.6 + u.s.id) * 0.009 - walking * (0.043 + 0.036 * wave(-0.86, 2)))
  const swing = weight * (0.048 * sway + 0.042 * wave(-0.8) * crawl)
  p.barrel = (length, z = 0) => offset(react(barrel(length, z)), 0, length * swing, pitch * length)
  // Carry the rifle across the chest at a run. It turns as a rigid piece about
  // the grip and comes back to the shoulder as soon as there is a target.
  const port = weight * run
  if (port > 0.001) {
    const raw = p.barrel
    const pivot = raw(0.256)
    const yaw = -(0.72 + 0.1 * sway) * port,
      rise = (0.52 + 0.07 * wave(0.5, 2)) * port
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cr = Math.cos(rise),
      sr = Math.sin(rise)
    p.barrel = (length, z = 0) => {
      const q = raw(length, z)
      const x = q[0] - pivot[0],
        h = q[2] - pivot[2]
      const f = x * cr - h * sr
      const y = q[1] - pivot[1]
      return [
        pivot[0] - 0.03 * port + f * cy - y * sy,
        pivot[1] - 0.035 * port + f * sy + y * cy,
        pivot[2] - 0.05 * port + x * sr + h * cr,
      ]
    }
  }
  // Bring the cheek to the comb while acquiring the sight picture. Rotate
  // around the muzzle so the stock, sights and both grips move as a rigid
  // assembly. The collision pose and recorded launch point stay independent.
  if (free && u.target && !u.reload && !u.jam && u.aimed > 0 && time >= u.stunnedUntil) {
    const t = clamp(u.aimed / 0.26, 0, 1)
    const aim = t * t * (3 - 2 * t) * (1 - 0.68 * duck)
    const sight = [0.081, 0.123, 0.112, 0.081][weaponFamily(u.s.gun)]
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
    l.shoulder = offset(react(l.shoulder), -l.j * counter, 0, l.j * (0.017 * sway - 0.056 * shrug))
    const grip = l.j < 0 ? 0.46 : 0.256
    const delta = barrel(grip, -0.057)
    const working = free && l.j < 0 && (u.swap || u.jam)
    const held = free && !working && Math.hypot(...l.hand.map((x, i) => x - delta[i])) < 0.001
    l.hand = held ? p.barrel(grip, -0.057) : shift(l.hand)
    // Retain one firm grip while the struck arm folds against the body.
    if (free && !working && guard && hit?.part === 'arm' && l.j !== side) l.hand = p.barrel(grip, -0.057)
    if (held && crawl && l.j < 0) {
      const pull = smooth((wave(0.54) + 1) / 2) * crawl
      const brace = offset(l.shoulder, 0.29 - 0.11 * wave(0), -0.091, -0.22)
      brace[2] = ground(brace) + 0.073
      l.hand = mix(l.hand, brace, pull)
    }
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
  const stancePose =
    interruptedAt && progress < 1 && interruptedAt.time === u.stanceAt
      ? blendPose(interruptedAt.from, p, progress)
      : p
  if (action && time >= action.time && time < action.time + action.duration) {
    const t = smooth((time - action.time) / action.duration)
    const changed = blendPose(action.from, stancePose, t)
    const turn = p.angle - action.from.angle
    changed.angle = action.from.angle + Math.atan2(Math.sin(turn), Math.cos(turn)) * t
    return changed
  }
  return stancePose
}
