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
function rig(u: Unit, time: number, stance: Stance) {
  const prone = stance === 'Prone',
    low = stance === 'Crouching'
  const elapsed = Math.max(0, time - u.fell)
  const fall = u.down ? clamp(elapsed / 0.58, 0, 1) : 0
  const f = fall * fall * (3 - 2 * fall)
  const side = u.s.id % 2 ? 1 : -1
  const twist = u.down ? Math.sin(u.fell * 5 + u.s.id * 4.3) : 0
  const fallenDirection = prone ? -1 : 1
  const angle = u.face + f * twist * 0.87
  const phase = u.movingTime * 12.5
  const step = u.moving ? Math.sin(phase) : 0
  const recoil = Math.max(0, 1 - (time - u.lastShot) * 7)
  const pain = Math.max(0, 1 - (time - u.woundTime) * 2.8)
  const sway = Math.sin(time * 2.5 + u.s.id) * 0.012
  const breath = sway * (u.dead ? 0 : 1)
  const bob = -0.042 * Math.abs(step)
  const lean = (u.moving ? 0.11 : 0) - pain * 0.13
  const hip = mix(prone ? [-0.32, 0, 0.18] : [0, 0, (low ? 0.53 : 0.93) + bob], [0, 0, 0.15], f)
  const shoulders = mix(
    prone
      ? [0.21, 0, 0.29 + breath]
      : [0.08 + lean, 0, (low ? 0.97 : 1.42) + bob + breath - pain * 0.12],
    [-0.49 * fallenDirection, side * 0.12, 0.18 + breath],
    f,
  )
  const head = mix(
    prone ? [0.4, 0, 0.42 + breath] : offset(shoulders, 0.067, 0, 0.214),
    [-0.735 * fallenDirection, side * 0.16, 0.15 + breath],
    f,
  )
  const gun = mix(
    offset(shoulders, prone ? 0.08 : 0, 0.14, 0.045 - recoil * 0.026),
    [-0.23, side * (0.66 + 0.11 * twist), 0.08],
    f,
  )
  const handsDown = u.reload > 0 || u.jam > 0
  const pitch =
    (u.down ? 0 : handsDown ? -0.54 : u.target?.down || !u.target ? -0.19 : 0.005) + recoil * 0.065
  const barrel = (length: number, z = 0) =>
    offset(
      gun,
      length * Math.cos(pitch) * Math.cos(twist * f) - recoil * 0.047,
      length * Math.sin(twist * f),
      z + Math.sin(pitch) * length,
    )
  const limbs = [-1, 1].map((j) => {
    const stride = j * step * (u.injury === 'leg' ? 0.18 : 0.32)
    const lift = u.moving ? Math.max(0, Math.cos(phase) * j) * 0.16 : 0
    const thigh = offset(hip, 0, j * 0.118, 0)
    const shoulder = offset(shoulders, 0, j * 0.225, 0)
    const knee = mix(
      prone
        ? [-0.73 + stride * 0.31, j * 0.21, 0.124]
        : low
          ? [j === 1 ? -0.23 : 0.35, j * 0.19, j === 1 ? 0.13 : 0.455]
          : [0.083 + stride * 0.5 + lift, j * 0.16, 0.51 + bob],
      [0.37 * fallenDirection, j * (0.207 + twist * 0.071), 0.125 + (j === side ? 0.084 : 0)],
      f,
    )
    const boot = mix(
      prone
        ? [-1.1 + stride * 0.34, j * 0.29, 0.085]
        : [low ? (j === 1 ? -0.53 : 0.26) : stride + 0.115 * j, j * 0.17, 0.096 + lift],
      [(0.78 - j * twist * 0.071) * fallenDirection, j * (0.29 + twist * 0.13) + side * 0.15, 0.085],
      f,
    )
    const elbow = mix(
      offset(shoulder, j < 0 ? 0.17 : -0.035, j * 0.083, prone ? -0.145 : -0.25),
      [-0.28 * fallenDirection, j * 0.39, 0.115],
      f,
    )
    const grip = barrel(j < 0 ? 0.54 : 0.257, -0.07)
    const reach = handsDown && j < 0 ? Math.sin(time * 6.3) * 0.47 + 0.5 : 0
    const hand = mix(
      mix(grip, offset(hip, 0.24, -0.18, 0.08), reach),
      [(-0.15 + (j === side ? 0.11 : -0.26) + twist * 0.13) * fallenDirection, j * 0.58, 0.082 + breath],
      f,
    )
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
