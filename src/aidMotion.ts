import { altitude, clear, elevation, type Box, type Terrain } from './arena'
import type { Skeleton } from './animation'
import { joint, mix, offset, type Vec } from './body'
import type { Wound } from './care'
import { mainWound, smooth, wrapping } from './rescue'
import type { Unit } from './sim'

export function dressingSite(p: Skeleton, w: Wound) {
  const leg = w.part === 'leg'
  const side = w.limb?.startsWith('left') ? 0 : 1
  const link = p.limbs[side]
  const root = leg ? link.thigh : link.shoulder
  const hinge = leg ? link.knee : link.elbow
  const end = leg ? link.boot : link.hand
  const upper = w.region === 'upper arm' || w.region === 'shoulder' || w.region === 'thigh'
  const distal = w.region === 'hand' || w.region === 'foot'
  const middle = w.region === 'knee' || w.region === 'elbow'
  const start = w.severed
    ? mix(hinge, root, 0.32)
    : mix(upper ? root : hinge, upper ? hinge : end, upper ? 0.34 : middle ? 0.01 : distal ? 0.71 : 0.16)
  const finish = w.severed
    ? hinge
    : mix(upper ? root : hinge, upper ? hinge : end, upper ? 0.63 : middle ? 0.3 : distal ? 1 : 0.45)
  const center = w.limb
    ? mix(start, finish, 0.5)
    : w.part === 'head'
      ? p.head
      : mix(p.hip, p.shoulders, w.part === 'abdomen' ? 0.34 : 0.75)
  const radius = w.limb
    ? (leg ? 0.102 : 0.081) + (upper || w.severed ? 0.015 : 0)
    : w.part === 'head'
      ? 0.12
      : 0.17
  return { start, finish, center, radius }
}

export function socket(terrain: Terrain, u: Unit, angle: number, [x, y, h]: Vec) {
  return {
    x: u.x + Math.cos(angle) * x - Math.sin(angle) * y,
    y: u.y + Math.sin(angle) * x + Math.cos(angle) * y,
    z: altitude(terrain, u) + h,
  }
}

// Use an independent presentation rig for the last step in to the casualty.
// Combat, pathfinding, line of sight and the original shot history stay on
// the simulation's root, which can be up to 1.46 m from the patient.
export function kneel(terrain: Terrain, u: Unit, p: Skeleton, casualty: Skeleton) {
  const aid = u.aid!
  const v = aid.patient
  const wound = mainWound(v)
  if (!wound) return
  const { center, radius } = dressingSite(casualty, wound)
  const site = socket(terrain, v, casualty.angle, center)
  const dx = site.x - u.x,
    dy = site.y - u.y
  const weight = smooth(aid.elapsed / 0.78) * smooth((aid.duration - aid.elapsed) / 0.51)
  const twist = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
  const approach = twist(Math.atan2(dy, dx) - casualty.angle)
  // Work alongside the casualty. A straight approach from the head would
  // put both knees inside the patient's torso when treating a shin.
  const side = Math.sign(approach) || 1
  const target = casualty.angle + side * Math.max(1.14, Math.min(2.0, Math.abs(approach)))
  const anchor = {
    x: site.x - 0.67 * Math.cos(target),
    y: site.y - 0.67 * Math.sin(target),
    lift: v.lift,
  }
  if (
    typeof terrain !== 'number' &&
    'boxes' in terrain &&
    !clear(terrain.boxes as Box[], u, anchor, 0.1, 0.2)
  )
    return
  p.angle += twist(target - p.angle) * weight
  const c = Math.cos(p.angle),
    s = Math.sin(p.angle)
  const tx = anchor.x - u.x,
    ty = anchor.y - u.y
  const shift: Vec = [
    (tx * c + ty * s) * weight,
    (ty * c - tx * s) * weight,
    (elevation(terrain, anchor.x, anchor.y) - elevation(terrain, u.x, u.y)) * weight,
  ]
  const translate = (a: Vec) => offset(a, ...shift)
  const hip = p.hip
  const posture = (a: Vec, to: Vec) => translate(mix(a, to, weight))
  const roll = wrapping(aid)
  const pulse = Math.sin(aid.elapsed * 5) * 0.008
  p.hip = posture(hip, [0, 0, 0.45])
  p.shoulders = posture(p.shoulders, [0.435, 0, 0.69 + pulse])
  p.head = posture(p.head, [0.633, 0, 0.8 + pulse])
  const barrel = p.barrel
  p.barrel = (a, z) => posture(barrel(a, z), [-0.235 + 0.45 * a + (z ?? 0), 0.29, 0.98 - 0.865 * a])
  for (const l of p.limbs) {
    const j = l.j
    l.thigh = posture(l.thigh, [0, j * 0.097, 0.44])
    l.knee = posture(l.knee, [0.246, j * 0.193, 0.101])
    l.boot = posture(l.boot, [-0.17, j * 0.222, 0.115])
    l.shoulder = posture(l.shoulder, [0.435, j * 0.18, 0.69 + pulse])
    // One palm holds the pad while the other draws the roll and ties it.
    const turn = Math.sin(roll * Math.PI * 4)
    const active = j > 0 ? turn : 0
    const lift = j > 0 ? Math.sin(roll * Math.PI * 2) ** 2 : 0
    const target: Vec = [
      dx * c + dy * s + active * 0.088,
      dy * c - dx * s + j * (0.048 + lift * 0.046),
      site.z - altitude(terrain, u) + radius + 0.026 + lift * 0.077,
    ]
    l.hand = mix(l.hand, target, weight)
    reach(l, [-0.8, j * 0.52, 0.3])
  }
}

function reach(l: Skeleton['limbs'][number], pole: Vec) {
  const length = Math.hypot(...l.hand.map((x, i) => x - l.shoulder[i]))
  if (length > 0.64) l.hand = mix(l.shoulder, l.hand, 0.64 / length)
  l.elbow = joint(l.shoulder, l.hand, pole, 0.306, 0.334)
}

export function rollHand(u: Unit) {
  return u.aid?.patient === u && mainWound(u)?.limb === 'right arm' ? 0 : 1
}

// Brace an injured forearm against the vest before the other hand reaches
// across it. Recompute the dressing site after moving the injured arm.
export function selfAid(u: Unit, p: Skeleton) {
  const aid = u.aid
  const w = mainWound(u)
  if (!aid?.started || !w) return
  const weight = smooth(aid.elapsed / 0.38) * smooth((aid.duration - aid.elapsed) / 0.32)
  const roll = wrapping(aid)
  const working = rollHand(u)
  const arm = w.part === 'arm'
  if (arm) {
    const brace = p.limbs[1 - working]
    brace.hand = mix(brace.hand, offset(p.shoulders, 0.24, -brace.j * 0.13, -0.23), weight)
    reach(brace, [0.36, brace.j * 0.37, -0.75])
  }
  const { center, radius } = dressingSite(p, w)
  for (const [i, l] of p.limbs.entries()) {
    if (arm && i !== working) continue
    const turn = i === working ? 0.043 * Math.sin(roll * 4 * Math.PI) : 0
    const contact = offset(
      center,
      w.part === 'leg' ? turn : radius + 0.025,
      arm ? turn : l.j * 0.055,
      w.part === 'leg' ? radius : turn,
    )
    l.hand = mix(l.hand, contact, weight)
    reach(l, [-0.15, l.j * 0.48, -0.66])
  }
}
