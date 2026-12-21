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
  const pitch =
    (u.down ? 0 : caring ? -0.78 : handsDown ? -0.51 : u.target?.down || !u.target ? -0.205 : 0.018) +
    recoil * 0.061 -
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
          length * Math.sin(twist * f),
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
    const reach = handsDown && j < 0 ? Math.sin(time * 6.3) * 0.47 + 0.5 : 0
    let hand = mix(grip, offset(hip, 0.24, -0.18, 0.08), reach)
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
export interface Strike {
  part: Part
  limb?: Limb
  t: number
}
// Intersect a swept projectile with overlapping anatomical volumes in body coordinates.
export function bodyHit(u: Unit, time: number, a: Vec, v: Vec, maxT: number) {
  const p = pose(u, time)
  let hit: Strike | undefined
  const length = v[0] * v[0] + v[1] * v[1] + v[2] * v[2]
  function sphere(part: Part, q: Vec, r: number, limb?: Limb) {
    const x = q[0] - a[0],
      y = q[1] - a[1],
      z = q[2] - a[2]
    const dot = x * v[0] + y * v[1] + z * v[2]
    const det = dot * dot - length * (x * x + y * y + z * z - r * r)
    if (det < 0) return
    const root = Math.sqrt(det)
    if (dot + root < 0) return
    const t = Math.max(0, (dot - root) / length)
    if (t <= maxT && (!hit || t < hit.t)) hit = { t, part, limb }
  }
  sphere('head', p.head, 0.153)
  sphere('torso', p.shoulders, 0.199)
  sphere('torso', mix(p.shoulders, p.hip, 0.32), 0.215)
  sphere('abdomen', mix(p.shoulders, p.hip, 0.7), 0.182)
  sphere('abdomen', p.hip, 0.181)
  for (const l of p.limbs) {
    for (const t of [0, 0.33, 0.67, 1]) {
      sphere('arm', mix(l.shoulder, l.elbow, t), 0.089, limb(l.j, 'arm'))
      sphere('arm', mix(l.elbow, l.hand, t), 0.079, limb(l.j, 'arm'))
      sphere('leg', mix(l.thigh, l.knee, t), 0.117, limb(l.j, 'leg'))
      sphere('leg', mix(l.knee, l.boot, t), 0.099, limb(l.j, 'leg'))
    }
  }
  return hit
}
