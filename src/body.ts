import { applyResponses, deform, type Strain } from './deformation'
import { contourEntry, contourFor, type Contour } from './contours'
import { plateAt, type Plate, type PlateContact } from './armor'
import { clamp } from './model'
import type { Unit } from './sim'
export type Vec = [number, number, number] // local forward, right, up in metres
export type Part = 'head' | 'torso' | 'abdomen' | 'arm' | 'leg'
export type Limb = 'left arm' | 'right arm' | 'left leg' | 'right leg'
export type Stance = 'Standing' | 'Crouching' | 'Prone'
export const mix = (a: Vec, b: Vec, t: number): Vec => [
  a[0] + t * (b[0] - a[0]),
  a[1] + t * (b[1] - a[1]),
  a[2] + t * (b[2] - a[2]),
]
export const offset = (a: Vec, x: number, y: number, z: number): Vec => [a[0] + x, a[1] + y, a[2] + z]
export const missing = (u: Unit, part: Limb) =>
  u.lost === part || u.wounds.some((w) => w.severed && w.limb === part)
const limbOrder: Limb[] = ['left arm', 'right arm', 'left leg', 'right leg']
export function lostLimbs(u: Unit) {
  return limbOrder.filter((part) => missing(u, part))
}
export function lostLimbText(u: Unit) {
  const limbs = lostLimbs(u)
  if (!limbs.length) return u.lost ?? ''
  if (limbs.length === 1) return limbs[0]
  return limbs.slice(0, -1).join(', ') + ' and ' + limbs.at(-1)
}
export const limb = (j: number, part: 'arm' | 'leg'): Limb =>
  j < 0 ? (('left ' + part) as Limb) : (('right ' + part) as Limb)
// Collision and display share this clock. A graze waits until it is felt;
// a severe hit, plate stop or lost limb starts the reaction at once.
export function feltAge(u: Unit, time: number) {
  const hit = u.wounds.at(-1)
  if (!hit) return { hit, pending: false, feltAt: undefined, age: Math.max(0, time - u.woundTime) }
  const pending =
    hit.noticed === false && !(hit.severed || hit.blunt || hit.severity >= 0.55 || hit.bleed >= 0.8)
  const feltAt = pending ? undefined : (hit.feltAt ?? u.woundTime)
  return {
    hit,
    pending,
    feltAt,
    age: feltAt == null ? 0 : Math.max(0, time - feltAt),
  }
}
const eye = { Standing: 1.64, Crouching: 1.15, Prone: 0.42 }
const center = { Standing: 1.22, Crouching: 0.88, Prone: 0.27 }
export function swapProgress(u: Unit) {
  return u.swap ? 1 - u.reload / u.swap.duration : 0
}
// Going down is quick. Getting a loaded man off the ground again is not.
function changing(u: Unit) {
  const ground = u.stance === 'Prone' || u.previousStance === 'Prone'
  if (!u.mind.lifelike) return ground ? 0.38 : 0.25
  if (u.stance === 'Prone') return 0.45
  if (u.previousStance === 'Prone')
    return (u.stance === 'Standing' ? 1.15 : 0.7) * (1 + u.fatigue * 0.003)
  return u.stance === 'Standing' ? 0.45 : 0.3
}
export function stanceProgress(u: Unit, time: number) {
  if (!u.previousStance) return 1
  const t = clamp((time - u.stanceAt) / changing(u), 0, 1)
  return t * t * (3 - 2 * t)
}
function height(u: Unit, time: number, levels: Record<Stance, number>) {
  const start = levels[u.previousStance ?? u.stance]
  return start + (levels[u.stance] - start) * stanceProgress(u, time)
}
export const eyeHeight = (u: Unit, time: number) => height(u, time, eye)
export const aimHeight = (u: Unit, time: number) => height(u, time, center)

// The head scans independently of the spine, especially when prone.
// The detailed figure and the collision rig use identical angles and scale.
export const faceIndex = (id: number) =>
  [0, 4, 5, 10, 12].includes(id) ? 0 : [3, 14].includes(id) ? 1 : id === 9 ? 3 : 2
// In older recordings the head motion is cosmetic. New observers actually
// look along the head angle. The barrel and body still follow u.face.
export function gaze(u: Unit) {
  return u.face + (u.down || u.aid?.started ? 0 : (u.mind.headTurn ?? 0))
}
export function headPose(u: Unit, time: number) {
  const treating = u.aid?.started
  const alert = u.human.response?.kind !== 'Frozen' && !u.target && !u.down && !treating && u.travel > 0
  const left = Math.max(u.eyes?.left ?? 0, u.s.sight?.left ?? 0)
  const right = Math.max(u.eyes?.right ?? 0, u.s.sight?.right ?? 0)
  const scan =
    u.mind.headTurn != null
      ? gaze(u) - u.face
      : alert
        ? Math.sin(time * 1.9 + u.s.id) * 0.26 + Math.sin(time * 3) * 0.065
        : 0
  const look = scan + (left >= 0.35 || right >= 0.35 ? (left - right) * 0.22 : 0)
  const tilt = treating
    ? -0.48 + Math.sin(time * 5) * 0.055
    : u.stunnedUntil > time
      ? -0.2
      : clamp(1 - (time - u.lastShot) * 5, 0, 1) * 0.071
  const face = faceIndex(u.s.face)
  return { scan: look, tilt, face, size: face === 1 || face === 3 ? 0.955 : 1 }
}

// A guard covering a crossing keeps the rifle shouldered for a short
// follow-up. The pose and the muzzle solver must agree on the barrel height.
export function weaponReady(u: Unit, time: number) {
  return (
    (u.target && !u.target.down) ||
    (u.mind.lifelike && !u.moving && !u.pinned && (!!u.suppression || u.mind.areaReady > time)) ||
    (u.mind.team.bracedUntil > time &&
      !u.moving &&
      !u.pinned &&
      u.duckUntil <= time &&
      u.mind.firingPeek?.back == null)
  )
}

// Collision, muzzle location, shadows and rendering use the same interpolated skeleton.
// The display can ease the pitch during reloads without changing hit volumes.
type Movement = { drive: number; ready: number; duck: number; speed: number }
export function pose(u: Unit, time: number, actionWeight = 1, movement?: Movement) {
  const p = rig(u, time, u.stance, actionWeight, movement)
  const t = stanceProgress(u, time)
  if (t === 1 || !u.previousStance) return p
  return blendPose(rig(u, time, u.previousStance, actionWeight, movement), p, t)
}
export function blendPose(a: ReturnType<typeof rig>, p: ReturnType<typeof rig>, t: number) {
  const blend = (x: Vec, y: Vec) => mix(x, y, t)
  return {
    ...p,
    head: blend(a.head, p.head),
    hip: blend(a.hip, p.hip),
    shoulders: blend(a.shoulders, p.shoulders),
    barrel: (length: number, z = 0) => blend(a.barrel(length, z), p.barrel(length, z)),
    limbs: p.limbs.map((l, i) => {
      const v = a.limbs[i]
      return {
        j: l.j,
        thigh: blend(v.thigh, l.thigh),
        knee: blend(v.knee, l.knee),
        boot: blend(v.boot, l.boot),
        shoulder: blend(v.shoulder, l.shoulder),
        elbow: blend(v.elbow, l.elbow),
        hand: blend(v.hand, l.hand),
      }
    }),
  }
}
// Two-link inverse kinematics. The pole determines where the elbow or knee bends.
export function joint(root: Vec, end: Vec, pole: Vec, upper: number, lower: number): Vec {
  const d = offset(end, -root[0], -root[1], -root[2])
  const len = Math.max(0.001, Math.hypot(...d))
  const axis: Vec = [d[0] / len, d[1] / len, d[2] / len]
  const dot = axis[0] * pole[0] + axis[1] * pole[1] + axis[2] * pole[2]
  const side = offset(pole, -axis[0] * dot, -axis[1] * dot, -axis[2] * dot)
  const along = clamp((upper * upper - lower * lower + len * len) / (2 * len), 0, len)
  const bend =
    Math.sqrt(Math.max(0.00025, upper * upper - along * along)) / Math.max(0.001, Math.hypot(...side))
  return offset(mix(root, end, along / len), side[0] * bend, side[1] * bend, side[2] * bend)
}
function rig(u: Unit, time: number, stance: Stance, actionWeight: number, movement?: Movement) {
  const prone = stance === 'Prone',
    low = stance === 'Crouching'
  const { hit, feltAt, age } = feltAge(u, time),
    elapsed = Math.max(0, time - u.fell)
  const surrender = u.human.surrendered
  const fall = u.down && !surrender ? clamp(elapsed / (prone ? 0.36 : low ? 0.61 : 0.79), 0, 1) : 0
  const f = fall * fall * (3 - 2 * fall)
  const side = hit?.limb?.startsWith('left') ? -1 : hit?.limb ? 1 : u.s.id % 2 ? 1 : -1
  const hauled = u.draggedBy?.drag?.linked
  const pulling = u.drag?.linked
  const twist = u.down && !hauled ? Math.sin(u.fell * 5 + u.s.id * 4.3) : 0
  const fallenDirection = prone && !hauled ? -1 : 1
  const angle = u.face + f * twist * 0.93
  const leg =
    u.injuries.find((l) => l.endsWith('leg')) ?? u.s.recovery?.find((w) => w.part === 'leg')?.limb
  const phase = u.travel * (prone ? 10.5 : low ? 6.4 : 4.33) + u.slot * 1.57
  const step = movement ? 0 : u.moving ? Math.sin(phase) : 0
  const weak = leg ? (leg === 'right leg' ? 1 : -1) : 0
  const limp =
    Math.max(0, step * weak) *
    (u.s.limits?.limp ||
    u.lost?.includes('leg') ||
    u.wounds.some((w) => w.severed && w.limb?.includes('leg'))
      ? 1.35
      : 1)
  const recoil = clamp(1 - (time - u.lastShot) * 7, 0, 1)
  const flinch = movement?.duck ?? clamp((u.duckUntil - time) * 4, 0, 1)
  const reflex =
    Math.sin(Math.min(1, age / 0.46) * Math.PI) * (hit ? 0.72 + Math.min(0.55, hit.severity) : 1)
  const twitch = hit?.severed && feltAt != null ? Math.sin(age * 17) * Math.exp(-age * 2.4) * 0.045 : 0
  const guard = movement
    ? clamp((u.stunnedUntil - time + 0.36) / 0.45, 0, 1) * Math.min(1, age * 5.6) ** 2
    : (u.down ? 0 : clamp((u.stunnedUntil - time + 0.4) * 2.2, 0, 1)) * Math.min(1, age * 8)
  const buckle = u.injury === 'leg' ? guard : 0
  const torso = u.injury === 'abdomen' || u.injury === 'torso' ? guard : 0
  const caring = u.aid?.started
  const breath =
    Math.sin(time * (u.pain > 30 ? 5 : 2.6) + u.s.id) * (u.dead ? 0 : u.down ? 0.006 : 0.011)
  const shock = u.human.shock / 100
  const frozen = u.human.response?.kind === 'Frozen'
  const bob = -shock * 0.09 - 0.047 * Math.abs(step) - 0.078 * limp
  const crouch = (low ? 0.055 : 0.15) * flinch + (low ? 0.12 : 0.32) * buckle + torso * 0.069
  const drop = Math.sin(fall * Math.PI) * 0.19
  const hip = mix(
    prone ? [-0.32, 0, 0.18] : [0, step * 0.024, (low ? 0.54 : 0.93) + bob - crouch],
    [0, 0, 0.15],
    Math.min(1, f + drop),
  )
  const lean =
    (pulling ? 0.19 : 0) +
    shock * 0.11 +
    (movement ? movement.drive * 0.033 : u.moving ? 0.09 : 0) +
    torso * 0.13 +
    (caring ? 0.15 : 0)
  const del = u.threatAngle - u.face
  const shoulders = mix(
    prone
      ? [0.21, 0, 0.29 + breath - flinch * 0.067]
      : offset(
          hip,
          0.084 + lean + Math.cos(del) * reflex * 0.11,
          Math.sin(del) * reflex * 0.09 - guard * side * 0.05 + twitch,
          0.485 + breath - lean * 0.44 - torso * 0.055,
        ),
    [-0.49 * fallenDirection, hauled ? 0 : side * 0.12, (hauled ? 0.39 : 0.18) + breath],
    f,
  )
  const head = mix(
    prone
      ? [0.41, 0, 0.42 + breath - flinch * 0.085]
      : offset(
          shoulders,
          0.063 + lean * 0.33 + flinch * 0.081 - (u.injury === 'head' ? reflex * 0.07 : 0),
          u.injury === 'head' ? Math.sin(del) * reflex * 0.06 : 0,
          0.216 - (flinch + guard) * 0.049 - (u.injury === 'head' ? reflex * 0.04 : 0),
        ),
    [-0.735 * fallenDirection, hauled ? 0 : side * 0.16, (hauled ? 0.42 : 0.147) + breath],
    f,
  )
  const gun = mix(
    offset(shoulders, prone ? 0.08 : 0, 0.113, 0.03 - recoil * 0.028),
    [-0.23, side * (0.66 + 0.11 * twist), 0.085],
    f,
  )
  const handsDown = frozen || u.reload > 0 || u.jam > 0
  const actionPitch = prone ? 0.07 : -0.42
  const readyPitch = movement ? -0.205 + 0.223 * movement.ready : weaponReady(u, time) ? 0.018 : -0.205
  const pitch =
    (u.down
      ? 0
      : caring
        ? -0.78
        : handsDown
          ? actionPitch + (readyPitch - actionPitch) * (1 - actionWeight)
          : readyPitch) +
    u.rise -
    guard * (prone ? 0.095 : 0.53) -
    flinch * 0.23
  const barrel = (length: number, z = 0): Vec =>
    pulling || caring || surrender || frozen
      ? prone
        ? offset(hip, -0.5 + length, 0.42, 0.12 + z * 0.5)
        : offset(
            hip,
            -0.202 + length * 0.13 + z,
            0.298 + length * 0.04,
            0.631 - length * 0.989 + z * 0.129,
          )
      : offset(
          gun,
          length * Math.cos(pitch) * Math.cos(twist * f) - recoil * 0.043,
          length * Math.sin(twist * f + u.drift),
          z + Math.sin(pitch) * length,
        )
  const limbs = [-1, 1].map((j) => {
    const stride = j * step * (weak === j ? 0.147 : low ? 0.179 : 0.338)
    const lift =
      u.moving && !movement ? Math.max(0, Math.cos(phase) * j) * (weak === j ? 0.047 : 0.125) : 0
    const thigh = offset(hip, 0, j * 0.107, missing(u, limb(j, 'leg')) ? twitch * j : 0)
    const shoulder = offset(
      shoulders,
      j === -1 ? 0.049 : -0.04,
      j * 0.186,
      missing(u, limb(j, 'arm')) ? twitch : 0,
    )
    const dx = Math.cos(u.heading - u.face) * stride
    const dy = Math.sin(u.heading - u.face) * stride * 0.54
    const boot = mix(
      prone
        ? [-1.1 + stride * 0.51, j * 0.29, 0.085]
        : [
            low ? (j === 1 ? -0.53 : 0.26) + dx : dx - 0.115 * j,
            j * 0.16 + dy,
            0.091 + lift + Math.max(0, -dx) * 0.087,
          ],
      [(0.78 - j * twist * 0.071) * fallenDirection, j * (0.29 + twist * 0.13) + side * 0.15, 0.085],
      f,
    )
    const knee = mix(
      prone
        ? [-0.73 + stride * 0.55, j * 0.21, 0.124]
        : low
          ? [
              j === 1 ? -0.13 + dx * 0.52 : 0.36 + dx * 0.56,
              j * 0.19 + dy * 0.5,
              j === 1 ? 0.13 + lift : 0.455,
            ]
          : joint(thigh, boot, [1, j * 0.24, 0.2], 0.438, 0.433),
      [0.37 * fallenDirection, j * (0.207 + twist * 0.071), 0.125 + (j === side ? 0.076 : 0)],
      f,
    )
    const grip = barrel(j < 0 ? 0.46 : 0.256, -0.057)
    let hand = grip
    if (j < 0 && u.swap) {
      // Reach the well on removal and insertion. The hand and its collision
      // volume pause together if the reload clock is interrupted.
      const t = swapProgress(u)
      const well = offset(barrel(0.402, -0.113), 0, -0.038, 0)
      const pouch = offset(hip, prone ? 0.39 : 0.24, -0.18, 0.08)
      const reach = clamp(1 - Math.abs(t - 0.5) * 6, 0, 1)
      const working = clamp(Math.min(t, 1 - t) * 4, 0, 1)
      hand = mix(grip, mix(well, pouch, reach * reach * (3 - 2 * reach)), working)
    } else if (j < 0 && u.jam) {
      hand = mix(
        grip,
        offset(barrel(0.32 + Math.sin(u.jam * 6) * 0.065), 0, -0.057, 0),
        Math.min(1, u.jam * 5),
      )
    }
    if (pulling) {
      hand = [0.55, j * 0.18, 0.42]
    } else if (surrender) {
      hand = offset(shoulder, 0.13, j * 0.14, 0.37 + Math.sin(time * 6 + j) * 0.012)
    } else if (frozen) {
      hand = offset(head, 0.04, j * 0.132, 0.015)
    } else if (caring) {
      const patient = u.aid!.patient
      const self = patient === u
      const shift = Math.sin(time * 8 + j) * 0.043
      const point: Vec = self
        ? u.injury === 'leg'
          ? offset(hip, 0.29, weak * 0.15, 0.024)
          : offset(hip, 0.19, 0, 0.15)
        : [0.58, 0, 0.288 + shift]
      hand = offset(point, 0, j * 0.068, shift)
    } else if (
      Math.max(u.eyes?.left ?? 0, u.eyes?.right ?? 0, u.s.sight?.left ?? 0, u.s.sight?.right ?? 0) >=
        0.35 &&
      !u.target &&
      j === ((u.eyes?.left ?? u.s.sight?.left ?? 0) >= (u.eyes?.right ?? u.s.sight?.right ?? 0) ? -1 : 1)
    ) {
      hand = mix(hand, offset(head, 0.05, j * 0.08, 0.02), 0.72)
    } else if (
      (u.lost?.includes('arm') || u.wounds.some((w) => w.severed && w.limb?.includes('arm'))) &&
      ((missing(u, 'left arm') && j < 0) || (missing(u, 'right arm') && j > 0))
    ) {
      hand = offset(shoulder, 0.04, j * 0.08, -0.12)
    } else if (
      (u.eyes?.left ?? u.s.sight?.left ?? 0) >= 0.72 &&
      (u.eyes?.right ?? u.s.sight?.right ?? 0) >= 0.72 &&
      u.moving &&
      !u.target &&
      j > 0
    ) {
      hand = mix(hand, offset(shoulders, 0.28, 0.08, 0.04), 0.64)
    } else if (guard) {
      if (u.injury === 'arm') {
        hand = mix(
          hand,
          j === side ? offset(hip, 0.157, j * 0.149, 0.02) : offset(shoulders, 0.13, side * 0.13, -0.17),
          guard,
        )
      } else if (j < 0) {
        hand = mix(
          hand,
          u.injury === 'leg'
            ? offset(hip, 0.23, side * 0.14, -0.1)
            : offset(shoulders, 0.15, 0.056, -(u.injury === 'abdomen' ? 0.32 : 0.14)),
          guard,
        )
      }
    }
    hand = mix(
      hand,
      [(-0.15 + (j === side ? 0.11 : -0.26) + twist * 0.13) * fallenDirection, j * 0.58, 0.082 + breath],
      f,
    )
    const elbow = mix(
      joint(shoulder, hand, [-0.31, j * 0.6, -1], 0.306, 0.334),
      [-0.28 * fallenDirection, j * 0.39, 0.115],
      f,
    )
    elbow[2] = Math.max(0.095, elbow[2])
    return { j, thigh, knee, boot, shoulder, elbow, hand }
  })
  return { hip, shoulders, head, limbs, barrel, fall: f, angle }
}
export type { Plate } from './armor'
export interface Strike {
  tissue?: { depth: number; bone?: string; graze: boolean; track?: import('./anatomy').Track }
  part: Part
  limb?: Limb
  region?: string
  plate?: Plate
  contact?: PlateContact
  t: number
}

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const along = (a: Vec, v: Vec, t: number): Vec => [a[0] + v[0] * t, a[1] + v[1] * t, a[2] + v[2] * t]

// Earliest intersection of a + t*v with a sphere at the origin.
function entry(a: Vec, v: Vec, r: number) {
  const c = dot(a, a) - r * r
  if (c <= 0) return 0
  const b = dot(a, v),
    k = dot(v, v),
    det = b * b - k * c
  return b >= 0 || det < 0 ? Infinity : (-b - Math.sqrt(det)) / k
}

// A bone is the union of spheres swept from start to end with a linearly
// varying radius. Minimize squared distance minus squared radius along the
// bone, then solve for entry on the tapered side or either rounded end.
function capsule(a: Vec, v: Vec, start: Vec, end: Vec, r: number, tip: number) {
  const axis = sub(end, start),
    w = sub(a, start)
  const change = tip - r,
    den = dot(axis, axis) - change * change
  const caps = Math.min(entry(w, v, r), entry(sub(a, end), v, tip))
  if (den < 1e-10 || caps === 0) return caps
  const h = dot(w, axis) + r * change,
    rate = dot(v, axis)
  const c = dot(w, w) - r * r - (h * h) / den
  if (c <= 0 && h >= 0 && h <= den) return 0
  const b = dot(w, v) - (h * rate) / den,
    k = dot(v, v) - (rate * rate) / den
  const det = b * b - k * c
  if (det < 0) return caps
  const root = Math.sqrt(det)
  // Use the equivalent form that avoids cancellation as the ray
  // approaches a tangent. A parallel ray can only enter through a cap
  // if it never approaches the side.
  if (k === 0 && b >= 0) return caps
  const t = b < 0 ? c / (root - b) : (-b - root) / k
  const height = h + t * rate
  return t >= 0 && height >= 0 && height <= den ? Math.min(t, caps) : caps
}

type Axes = { front: Vec; right: Vec; up: Vec }
const upright: Axes = { front: [1, 0, 0], right: [0, 1, 0], up: [0, 0, 1] }

// Keep the exact collision geometry used by a hit. Only numerical data is
// stored in a replay, with no references back to live soldiers or weapons.
export interface Volume {
  channels?: import('./channels').Channel[]
  strains?: Strain[]
  part: Part
  region: string
  limb?: Limb
  center: Vec
  shape: { radii: Vec; axes?: Axes; contour?: Contour } | { end: Vec; radius: number; tip: number }
}

export function collisionBody(u: Unit, time: number, detailed = false) {
  const p = pose(u, time)
  const spine = sub(p.shoulders, p.hip)
  const length = Math.hypot(...spine)
  const spineTilt = Math.hypot(spine[0], spine[2])
  const up = spine.map((n) => n / length) as Vec
  const front: Vec = [spine[2] / spineTilt, 0, -spine[0] / spineTilt]
  const right: Vec = [up[1] * front[2], up[2] * front[0] - up[0] * front[2], -up[1] * front[0]]
  const volumes: Volume[] = []
  function oval(part: Part, region: string, center: Vec, radii: Vec, axes?: Axes, limb?: Limb) {
    volumes.push({
      part,
      region,
      center,
      limb,
      shape: { radii, axes, contour: detailed ? contourFor(region) : undefined },
    })
  }
  function bone(
    part: Part,
    region: string,
    center: Vec,
    end: Vec,
    radius: number,
    tip: number,
    limb?: Limb,
  ) {
    volumes.push({ part, region, center, shape: { end, radius, tip }, limb })
  }
  const { scan, tilt, size } = headPose(u, time)
  const c = Math.cos(scan),
    s = Math.sin(scan),
    ct = Math.cos(tilt),
    st = Math.sin(tilt)
  const head: Axes = { front: [c * ct, s * ct, st], right: [-s, c, 0], up: [-c * st, -s * st, ct] }
  const facial = (forward: number, z: number) =>
    along(along(p.head, head.front, forward * size), head.up, z * size)
  oval('head', 'skull', facial(-0.016, 0.024), [0.122 * size, 0.097 * size, 0.117 * size], head)
  oval('head', 'jaw', facial(0.038, -0.06), [0.079 * size, 0.076 * size, 0.074 * size], head)
  bone('head', 'neck', p.shoulders, facial(-0.032, -0.053), 0.076, 0.063)
  oval('torso', 'chest', mix(p.hip, p.shoulders, 0.73), [0.158, 0.205, 0.213])
  oval('abdomen', 'abdomen', mix(p.hip, p.shoulders, 0.31), [0.142, 0.17, 0.174])
  oval('abdomen', 'pelvis', p.hip, [0.14, 0.187, 0.132])
  for (const l of p.limbs) {
    const arm = limb(l.j, 'arm'),
      leg = limb(l.j, 'leg')
    const joint = (part: 'arm' | 'leg', name: string, pos: Vec, radii: Vec) =>
      oval(part, name, pos, radii, upright, part === 'arm' ? arm : leg)
    // Sleeves and trousers taper toward joints. Keep the proximal segment
    // if the figure has lost its lower arm or lower leg.
    joint('arm', 'shoulder', l.shoulder, [0.091, 0.085, 0.092])
    bone('arm', 'upper arm', l.shoulder, l.elbow, 0.086, 0.071, arm)
    joint('arm', 'elbow', l.elbow, [0.077, 0.074, 0.077])
    if (!missing(u, arm)) {
      bone('arm', 'forearm', l.elbow, l.hand, 0.072, 0.048, arm)
      joint('arm', 'hand', l.hand, [0.068, 0.052, 0.059])
    }
    bone('leg', 'thigh', l.thigh, l.knee, 0.11, 0.083, leg)
    joint('leg', 'knee', l.knee, [0.098, 0.089, 0.1])
    if (!missing(u, leg)) {
      bone('leg', 'shin', l.knee, l.boot, 0.086, 0.065, leg)
      joint('leg', 'foot', offset(l.boot, 0.05, 0, -0.012), [0.15, 0.071, 0.077])
    }
  }
  const body = { hip: p.hip, front, right, up, length, volumes, detailed }
  if (detailed && u.wounds.length) applyResponses(u, time, body)
  return body
}
export type CollisionBody = ReturnType<typeof collisionBody>

export function castVolume(body: CollisionBody, volume: Volume, a: Vec, v: Vec) {
  const { center, shape } = volume
  if (volume.strains)
    for (let i = volume.strains.length - 1; i >= 0; i--) {
      a = deform(a, volume.strains[i], true)
      v = deform(v, volume.strains[i], true, true)
    }
  if ('radii' in shape) {
    const { front, right, up } = shape.axes ?? body
    const [depth, width, height] = shape.radii
    const scale = (q: Vec): Vec => [dot(q, front) / depth, dot(q, right) / width, dot(q, up) / height]
    const position = scale(sub(a, center)),
      delta = scale(v)
    return shape.contour ? contourEntry(shape.contour, position, delta) : entry(position, delta, 1)
  } else {
    return capsule(a, v, center, shape.end, shape.radius, shape.tip)
  }
}

export function castBody(body: CollisionBody, a: Vec, v: Vec, maxT: number, candidates?: number[]) {
  const { volumes } = body
  let index = -1,
    t = maxT
  const count = candidates?.length ?? volumes.length
  for (let n = 0; n < count; n++) {
    const i = candidates?.[n] ?? n
    const at = castVolume(body, volumes[i], a, v)
    if (at < t || (index < 0 && at === t)) {
      t = at
      index = i
    }
  }
  if (index < 0) return
  const point = along(a, v, t)
  const volume = volumes[index]
  let contact: PlateContact | undefined
  if (volume.part === 'torso') {
    const { front, right, up } = body
    const p = sub(point, body.hip)
    contact = plateAt(
      dot(p, right),
      dot(p, up) / body.length,
      dot(p, front),
      dot(v, front) / Math.hypot(...v),
    )
  }
  return { t, index, point, contact }
}

export interface BodyStrike extends Strike {
  response?: import('./deformation').Response
  body: CollisionBody
  index: number
  point: Vec
  direction: Vec
}

// Sweep in the same forward/right/up frame as the animated skeleton.
export function bodyHit(
  u: Unit,
  time: number,
  a: Vec,
  v: Vec,
  maxT: number,
  detailed = false,
): BodyStrike | undefined {
  const body = collisionBody(u, time, detailed)
  const hit = castBody(body, a, v, maxT)
  if (!hit) return
  const { part, region, limb } = body.volumes[hit.index]
  const speed = Math.hypot(...v)
  const direction: Vec = speed ? [v[0] / speed, v[1] / speed, v[2] / speed] : [1, 0, 0]
  return { ...hit, body, direction, part, region, limb, plate: hit.contact?.face }
}

// Measure the connected chord in the struck region, merging overlapping
// joint and limb shapes so a seam between two volumes is never a graze.
export function regionChord(hit: BodyStrike) {
  const { body, point, direction, part, limb } = hit
  const end = along(point, direction, 2)
  const reverse = direction.map((n) => -n) as Vec
  const spans: { enter: number; exit: number; index: number }[] = []
  for (const [index, v] of body.volumes.entries()) {
    if (v.part !== part || v.limb !== limb) continue
    const enter = index === hit.index ? 0 : castBody(body, point, direction, 2, [index])?.t
    if (enter == null) continue
    const back = castBody(body, end, reverse, 2, [index])
    if (back) spans.push({ enter, exit: 2 - back.t, index })
  }
  let depth = 0
  const indices: number[] = []
  for (const span of spans.sort((a, b) => a.enter - b.enter)) {
    if (span.enter > depth + 1e-6) break
    depth = Math.max(depth, span.exit)
    indices.push(span.index)
  }
  return { indices, depth }
}

// Retain the original coarse internal shapes for recorded v0.6.6 encounters.
export function tissuePath(hit: BodyStrike) {
  const { indices, depth } = regionChord(hit)
  const { body, point, direction, part } = hit
  const cores: Volume[] = []
  for (const index of indices) {
    const volume = body.volumes[index],
      shape = volume.shape
    if ('end' in shape) {
      const radius = part === 'leg' ? 0.021 : 0.014
      cores.push({ ...volume, shape: { ...shape, radius, tip: radius } })
    } else if (volume.region !== 'chest' && volume.region !== 'abdomen') {
      const scale = volume.region === 'skull' ? 0.9 : volume.region === 'pelvis' ? 0.72 : 0.52
      cores.push({ ...volume, shape: { ...shape, radii: shape.radii.map((r) => r * scale) as Vec } })
    }
  }
  if (part === 'torso' || part === 'abdomen') {
    const center = along(body.hip, body.front, -0.065)
    cores.push({
      part,
      region: 'spine',
      center,
      shape: { end: along(center, body.up, body.length), radius: 0.023, tip: 0.019 },
    })
  }
  const core = castBody({ ...body, volumes: cores }, point, direction, depth)
  const bone = core ? cores[core.index].region : undefined
  return { depth, bone, graze: !bone && depth < 0.045 }
}
