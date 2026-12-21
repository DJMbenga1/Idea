import { swapProgress } from './feed'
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
export const limb = (j: number, part: 'arm' | 'leg'): Limb =>
  j < 0 ? (('left ' + part) as Limb) : (('right ' + part) as Limb)
const eye = { Standing: 1.64, Crouching: 1.15, Prone: 0.42 }
const center = { Standing: 1.22, Crouching: 0.88, Prone: 0.27 }
function progress(u: Unit, time: number) {
  if (!u.previousStance) return 1
  const t = clamp(
    (time - u.stanceAt) / (u.stance === 'Prone' || u.previousStance === 'Prone' ? 0.38 : 0.25),
    0,
    1,
  )
  return t * t * (3 - 2 * t)
}
function height(u: Unit, time: number, levels: Record<Stance, number>) {
  const start = levels[u.previousStance ?? u.stance]
  return start + (levels[u.stance] - start) * progress(u, time)
}
export const eyeHeight = (u: Unit, time: number) => height(u, time, eye)
export const aimHeight = (u: Unit, time: number) => height(u, time, center)

// Collision, muzzle location, shadows and rendering use the same interpolated skeleton.
export function pose(u: Unit, time: number) {
  const p = rig(u, time, u.stance)
  const t = progress(u, time)
  if (t === 1 || !u.previousStance) return p
  const a = rig(u, time, u.previousStance)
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
function joint(root: Vec, end: Vec, pole: Vec, upper: number, lower: number): Vec {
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
function rig(u: Unit, time: number, stance: Stance) {
  const prone = stance === 'Prone',
    low = stance === 'Crouching'
  const hit = u.wounds.at(-1)
  const age = Math.max(0, time - u.woundTime),
    elapsed = Math.max(0, time - u.fell)
  const fall = u.down ? clamp(elapsed / (prone ? 0.36 : low ? 0.61 : 0.79), 0, 1) : 0
  const f = fall * fall * (3 - 2 * fall)
  const side = hit?.limb?.startsWith('left') ? -1 : hit?.limb ? 1 : u.s.id % 2 ? 1 : -1
  const twist = u.down ? Math.sin(u.fell * 5 + u.s.id * 4.3) : 0
  const fallenDirection = prone ? -1 : 1
  const angle = u.face + f * twist * 0.93
  const leg = u.injuries.find((l) => l.endsWith('leg'))
  const phase = u.travel * (prone ? 10.5 : low ? 6.4 : 4.33) + u.slot * 1.57
  const step = u.moving ? Math.sin(phase) : 0
  const weak = leg ? (leg === 'right leg' ? 1 : -1) : 0
  const limp = Math.max(0, step * weak)
  const recoil = clamp(1 - (time - u.lastShot) * 7, 0, 1)
  const flinch = clamp((u.duckUntil - time) * 4, 0, 1)
  const reflex = Math.sin(Math.min(1, age / 0.46) * Math.PI)
  const guard = (u.down ? 0 : clamp((u.stunnedUntil - time + 0.4) * 2.2, 0, 1)) * Math.min(1, age * 8)
  const buckle = u.injury === 'leg' ? guard : 0
  const torso = u.injury === 'abdomen' || u.injury === 'torso' ? guard : 0
  const caring = u.aid?.started
  const breath =
    Math.sin(time * (u.pain > 30 ? 5 : 2.6) + u.s.id) * (u.dead ? 0 : u.down ? 0.006 : 0.011)
  const bob = -0.047 * Math.abs(step) - 0.078 * limp
  const crouch = (low ? 0.055 : 0.15) * flinch + (low ? 0.12 : 0.32) * buckle + torso * 0.069
  const drop = Math.sin(fall * Math.PI) * 0.19
  const hip = mix(
    prone ? [-0.32, 0, 0.18] : [0, step * 0.024, (low ? 0.54 : 0.93) + bob - crouch],
    [0, 0, 0.15],
    Math.min(1, f + drop),
  )
  const lean = (u.moving ? 0.09 : 0) + torso * 0.13 + (caring ? 0.15 : 0)
  const del = u.threatAngle - u.face
  const shoulders = mix(
    prone
      ? [0.21, 0, 0.29 + breath - flinch * 0.067]
      : offset(
          hip,
          0.084 + lean + Math.cos(del) * reflex * 0.11,
          Math.sin(del) * reflex * 0.09 - guard * side * 0.05,
          0.485 + breath - lean * 0.44 - torso * 0.055,
        ),
    [-0.49 * fallenDirection, side * 0.12, 0.18 + breath],
    f,
  )
  const head = mix(
    prone
      ? [0.41, 0, 0.42 + breath - flinch * 0.085]
      : offset(shoulders, 0.063 + lean * 0.33 + flinch * 0.081, 0, 0.216 - (flinch + guard) * 0.049),
    [-0.735 * fallenDirection, side * 0.16, 0.147 + breath],
    f,
  )
  const gun = mix(
    offset(shoulders, prone ? 0.08 : 0, 0.113, 0.03 - recoil * 0.028),
    [-0.23, side * (0.66 + 0.11 * twist), 0.085],
    f,
  )
  const handsDown = u.reload > 0 || u.jam > 0
  const actionPitch = prone ? 0.07 : -0.42
  const pitch =
    (u.down
      ? 0
      : caring
        ? -0.78
        : handsDown
          ? actionPitch
          : u.target?.down || !u.target
            ? -0.205
            : 0.018) +
    u.rise -
    guard * (prone ? 0.095 : 0.53) -
    flinch * 0.23
  const barrel = (length: number, z = 0): Vec =>
    caring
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
    const lift = u.moving ? Math.max(0, Math.cos(phase) * j) * (weak === j ? 0.047 : 0.125) : 0
    const thigh = offset(hip, 0, j * 0.107, 0)
    const shoulder = offset(shoulders, j === -1 ? 0.049 : -0.04, j * 0.186, 0)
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
    if (caring) {
      const patient = u.aid!.patient
      const self = patient === u
      const shift = Math.sin(time * 8 + j) * 0.043
      const point: Vec = self
        ? u.injury === 'leg'
          ? offset(hip, 0.29, weak * 0.15, 0.024)
          : offset(hip, 0.19, 0, 0.15)
        : [0.58, 0, 0.288 + shift]
      hand = offset(point, 0, j * 0.068, shift)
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

// Project onto the plane normal to the bone for the cylinder, then test
// both rounded ends. No gaps or scalloped outlines when joints bend.
function capsule(a: Vec, v: Vec, start: Vec, end: Vec, r: number) {
  const axis = sub(end, start),
    w = sub(a, start),
    len2 = dot(axis, axis)
  if (len2 < 1e-10) return entry(w, v, r)
  const h = dot(w, axis) / len2,
    rate = dot(v, axis) / len2
  const t = entry(along(w, axis, -h), along(v, axis, -rate), r)
  const height = h + t * rate
  return height >= 0 && height <= 1 ? t : Math.min(entry(w, v, r), entry(sub(a, end), v, r))
}

// Keep the exact collision geometry used by a hit. Only numerical data is
// stored in a replay, with no references back to live soldiers or weapons.
interface Volume {
  part: Part
  region: string
  limb?: Limb
  center: Vec
  shape: { radii: Vec } | { end: Vec; radius: number }
}

export function collisionBody(u: Unit, time: number) {
  const p = pose(u, time)
  const spine = sub(p.shoulders, p.hip)
  const length = Math.hypot(...spine)
  const tilt = Math.hypot(spine[0], spine[2])
  const up = spine.map((n) => n / length) as Vec
  const front: Vec = [spine[2] / tilt, 0, -spine[0] / tilt]
  const right: Vec = [up[1] * front[2], up[2] * front[0] - up[0] * front[2], -up[1] * front[0]]
  const volumes: Volume[] = []
  function oval(part: Part, region: string, center: Vec, radii: Vec) {
    volumes.push({ part, region, center, shape: { radii } })
  }
  function bone(part: Part, region: string, center: Vec, end: Vec, radius: number, limb?: Limb) {
    volumes.push({ part, region, center, shape: { end, radius }, limb })
  }
  oval('head', 'head', p.head, [0.127, 0.103, 0.147])
  bone('head', 'neck', p.shoulders, p.head, 0.073)
  oval('torso', 'chest', mix(p.hip, p.shoulders, 0.73), [0.158, 0.205, 0.213])
  oval('abdomen', 'abdomen', mix(p.hip, p.shoulders, 0.31), [0.142, 0.17, 0.174])
  oval('abdomen', 'pelvis', p.hip, [0.14, 0.187, 0.132])
  for (const l of p.limbs) {
    const arm = limb(l.j, 'arm'),
      leg = limb(l.j, 'leg')
    if (u.lost !== arm) {
      bone('arm', 'upper arm', l.shoulder, l.elbow, 0.087, arm)
      bone('arm', 'forearm', l.elbow, l.hand, 0.069, arm)
      bone('arm', 'hand', l.hand, l.hand, 0.074, arm)
    }
    if (u.lost !== leg) {
      bone('leg', 'thigh', l.thigh, l.knee, 0.106, leg)
      bone('leg', 'shin', l.knee, l.boot, 0.082, leg)
      bone('leg', 'foot', l.boot, offset(l.boot, 0.13, 0, -0.015), 0.077, leg)
    }
  }
  return { hip: p.hip, front, right, up, length, volumes }
}
export type CollisionBody = ReturnType<typeof collisionBody>

export function castBody(body: CollisionBody, a: Vec, v: Vec, maxT: number, candidates?: number[]) {
  const { front, right, up, volumes } = body
  let index = -1,
    t = maxT
  const count = candidates?.length ?? volumes.length
  for (let n = 0; n < count; n++) {
    const i = candidates?.[n] ?? n
    const { center, shape } = volumes[i]
    let at: number
    if ('radii' in shape) {
      const [depth, width, height] = shape.radii
      const scale = (q: Vec): Vec => [dot(q, front) / depth, dot(q, right) / width, dot(q, up) / height]
      at = entry(scale(sub(a, center)), scale(v), 1)
    } else {
      at = capsule(a, v, center, shape.end, shape.radius)
    }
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
  body: CollisionBody
  index: number
  point: Vec
  direction: Vec
}

// Sweep in the same forward/right/up frame as the animated skeleton.
export function bodyHit(u: Unit, time: number, a: Vec, v: Vec, maxT: number): BodyStrike | undefined {
  const body = collisionBody(u, time)
  const hit = castBody(body, a, v, maxT)
  if (!hit) return
  const { part, region, limb } = body.volumes[hit.index]
  const speed = Math.hypot(...v)
  const direction: Vec = speed ? [v[0] / speed, v[1] / speed, v[2] / speed] : [1, 0, 0]
  return { ...hit, body, direction, part, region, limb, plate: hit.contact?.face }
}
