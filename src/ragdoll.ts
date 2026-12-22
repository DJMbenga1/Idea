import { type Contact, settleTime } from './fallContacts'
import { blendPose, mix, offset, type Vec } from './body'
import type { Skeleton } from './animation'
import type { Unit } from './sim'
import { clamp, weapons } from './model'

type Particle = { p: Vec; previous: Vec; radius: number; mobility: number }
const dt = 1 / 80
const distance = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

export function collapse(
  initial: Skeleton,
  ground: (p: Vec) => number,
  u: Unit,
  start: number,
  contactAt: (elapsed: number) => Contact | undefined,
) {
  const particles: Particle[] = []
  const constraints: { a: Particle; b: Particle; min: number; max: number; initial: number }[] = []
  const hit = u.wounds.at(-1)
  const impulse = hit && start - hit.time < 0.2 ? clamp(hit.severity * 1.2, 0.15, 1.25) : 0
  const dir = (hit?.angle ?? u.face) - u.face
  const c = Math.cos(u.face),
    s = Math.sin(u.face)
  const forward = c * u.velocity.x + s * u.velocity.y,
    right = c * u.velocity.y - s * u.velocity.x
  const struck = impulse && hit?.limb ? (hit.limb.startsWith('left') ? -1 : 1) : 0
  const fatal = u.dead
  const running = clamp(Math.hypot(forward, right) / 2.7, 0, 1)
  // A planted sole arrests the foot, not the whole body. Carry the
  // airborne leg through and let a hit on one side rotate the chest.
  function particle(
    p: Vec,
    radius: number,
    mobility: number,
    kick: number,
    spread = 0,
    carry = 0.72,
    vertical = 0,
  ) {
    const vx = forward * carry + kick * (0.22 + Math.cos(dir) * impulse)
    const vy = right * carry + kick * Math.sin(dir) * impulse + spread
    const node = {
      p: [...p] as Vec,
      previous: offset(p, -vx * dt, -vy * dt, -vertical * dt),
      radius,
      mobility,
    }
    particles.push(node)
    return node
  }
  function link(a: Particle, b: Particle, min = distance(a.p, b.p), max = min) {
    constraints.push({ a, b, min, max, initial: distance(a.p, b.p) })
  }
  const hip = particle(initial.hip, 0.16, 0.3, 0.22)
  const chest = particle(initial.shoulders, 0.19, 0.32, 1, struck * 0.18)
  const head = particle(initial.head, 0.134, 0.76, hit?.part === 'head' ? 1.8 : 1.06)
  link(hip, chest)
  link(chest, head)
  link(hip, head, 0.6, 0.76)
  const limbs = initial.limbs.map((l) => {
    const j = l.j
    const thigh = particle(l.thigh, 0.11, 0.45, 0.24)
    const leg = j === struck && hit?.part === 'leg'
    const arm = j === struck && hit?.part === 'arm'
    const swing = clamp((l.boot[2] - ground(l.boot) - 0.092) / 0.084, 0, 1)
    const knee = particle(
      l.knee,
      0.098,
      0.79,
      leg ? 0.91 : 0.13,
      j * (leg ? 0.46 : 0.13),
      0.32 + 0.57 * swing,
      leg ? -0.85 : 0,
    )
    const boot = particle(l.boot, 0.091, 1, 0, j * 0.14 * swing, 1.28 * swing, -0.49 * running * swing)
    const shoulder = particle(
      l.shoulder,
      0.095,
      0.45,
      arm ? 1.32 : 0.86,
      j * 0.08,
      0.73,
      arm ? -0.63 : 0,
    )
    const elbow = particle(
      l.elbow,
      0.078,
      1,
      arm ? 0.94 : 0.43,
      j * (arm ? 0.96 : 0.46),
      0.69,
      arm ? -1.1 : 0,
    )
    const hand = particle(
      l.hand,
      0.055,
      1.32,
      arm ? 0.63 : 0.31,
      j * (arm ? 1.22 : 0.54),
      0.76,
      arm ? -1.2 : -0.18,
    )
    link(hip, thigh)
    link(chest, thigh)
    link(shoulder, hip)
    link(chest, shoulder)
    link(shoulder, thigh)
    link(thigh, knee, 0.438)
    link(knee, boot, 0.433)
    link(thigh, boot, 0.48, 0.869)
    link(chest, knee, 0.43, 0.957)
    link(chest, boot, 0.78, 1.38)
    link(shoulder, elbow, 0.306)
    link(elbow, hand, 0.334)
    link(shoulder, hand, 0.19, 0.638)
    link(chest, elbow, 0.26, 0.51)
    link(hip, hand, 0.22, 1.28)
    return { j, thigh, knee, boot, shoulder, elbow, hand }
  })
  // Prevent a folded shin from passing through a forearm or across the
  // opposite hip. Distance limits also stop the knees bending fully double.
  for (const [i, l] of limbs.entries()) {
    link(l.knee, limbs[1 - i].thigh, 0.415, 0.67)
    for (const arm of limbs) {
      link(l.boot, arm.elbow, 0.24, Infinity)
      link(l.boot, arm.hand, 0.19, Infinity)
      link(l.knee, arm.elbow, 0.2, Infinity)
    }
  }
  link(limbs[0].thigh, limbs[1].thigh)
  link(limbs[0].shoulder, limbs[1].shoulder)
  link(limbs[0].knee, limbs[1].knee, 0.19, 0.82)
  link(limbs[0].boot, limbs[1].boot, 0.16, 1.13)
  const length = weapons[u.s.gun].length
  // A released rifle carries the runner’s full speed until first contact.
  const stock = particle(initial.barrel(0), 0.073, 1, 0.15, 0.78, 1.04)
  const muzzle = particle(initial.barrel(length), 0.041, 1, 0.42, 1.38, 1.04)
  link(stock, muzzle, length)
  // The butt begins against the shoulder. A hard chest exclusion on
  // the first solver pass would launch it away from the hands.
  link(stock, hip, 0.23, Infinity)
  link(stock, chest, 0.19, Infinity)
  const supporting = limbs.find((l) => l.j === (struck ? -struck : initial.hip[1] > 0 ? -1 : 1))!
  const upright = initial.shoulders[2] - ground(initial.shoulders) > 0.78
  // Sample long spans too. Endpoints alone let a dropped rifle straddle
  // a thin wall with the entire receiver passing through the masonry.
  const spans: { a: Particle; b: Particle; t: number; radius: number }[] = []
  spans.push({ a: hip, b: chest, t: 0.5, radius: 0.17 })
  for (const l of limbs) {
    for (const [a, b] of [
      [l.thigh, l.knee],
      [l.knee, l.boot],
      [l.shoulder, l.elbow],
      [l.elbow, l.hand],
    ])
      spans.push({ a, b, t: 0.5, radius: Math.min(a.radius, b.radius) })
  }
  const samples = Math.ceil(length / 0.095)
  for (let i = 1; i < samples; i++) spans.push({ a: stock, b: muzzle, t: i / samples, radius: 0.043 })
  // Correct penetration without adding the positional correction to the
  // velocity. Absorb the inward component and damp sliding at a contact.
  function resolve(node: Particle, d: Vec, weight = 1) {
    const { p, previous } = node
    const v: Vec = [p[0] - previous[0], p[1] - previous[1], p[2] - previous[2]]
    const inward =
      Math.min(0, v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) /
      Math.max(1e-12, d[0] ** 2 + d[1] ** 2 + d[2] ** 2)
    for (let i = 0; i < 3; i++) {
      p[i] += d[i] * weight
      previous[i] = p[i] - 0.91 * (v[i] - inward * d[i])
    }
  }
  const reset = particles.map(({ p, previous }) => ({
    p: [...p] as Vec,
    previous: [...previous] as Vec,
  }))
  let frame = 0
  // Position-based dynamics. Project the bone lengths and joint limits,
  // then resolve ground contacts with tangential friction and restitution.
  function step() {
    const contact = contactAt((frame + 1) * dt)
    for (const node of particles) {
      const { p, previous } = node
      node.previous = [...p]
      node.p = mix(previous, p, node === stock || node === muzzle ? 1.999 : 1.985)
      node.p[2] -= 9.81 * dt * dt
    }
    const elapsed = (frame + 1) * dt
    const relaxation = clamp(elapsed / 0.16, 0, 1)
    const release = relaxation * relaxation * (3 - 2 * relaxation)
    // A soldier who is still alive can reach briefly with the sound
    // arm. On a fatal hit gravity and the existing momentum take over.
    if (!fatal && upright && elapsed > 0.07 && elapsed < 0.44) {
      const reach = Math.sin((Math.PI * (elapsed - 0.07)) / 0.37)
      const palm = supporting.hand.p
      const side = supporting.j
      palm[0] += clamp(forward, -1, 1) * reach * dt * dt * 3.2
      palm[1] += side * reach * dt * dt * 6.5
      palm[2] -= reach * dt * dt * 10.2
    }
    for (let pass = 0; pass < 6; pass++) {
      for (const { a, b, min, max, initial } of constraints) {
        const d = distance(a.p, b.p)
        if (!d || (d >= min && d <= max)) continue
        const goal = clamp(d, min, max)
        const limit = goal + (initial - clamp(initial, min, max)) * (1 - release)
        if ((d < min && d >= limit) || (d > max && d <= limit)) continue
        const correction = (1 - limit / d) / (a.mobility + b.mobility)
        for (let k = 0; k < 3; k++) {
          const delta = (b.p[k] - a.p[k]) * correction
          a.p[k] += delta * a.mobility
          b.p[k] -= delta * b.mobility
        }
      }
      if (contact) {
        for (const { a, b, t, radius } of spans) {
          const d = contact(mix(a.p, b.p, t), radius)
          if (!d) continue
          const mass = a.mobility * (1 - t) ** 2 + b.mobility * t * t
          resolve(a, d, (a.mobility * (1 - t)) / mass)
          resolve(b, d, (b.mobility * t) / mass)
        }
        for (const node of particles) {
          const d = contact(node.p, node.radius)
          if (d) resolve(node, d)
        }
      }
      for (const { p, previous, radius } of particles) {
        const floor = ground(p) + radius
        if (p[2] >= floor) continue
        previous[2] = floor + Math.min(0, p[2] - previous[2]) * 0.14
        p[2] = floor
        for (let k = 0; k < 2; k++) previous[k] += (p[k] - previous[k]) * 0.36
      }
    }
    frame++
  }
  return (time: number): Skeleton => {
    const age = clamp(time - start, 0, settleTime)
    if (!age) return initial
    const target = Math.round(age / dt)
    if (target < frame) {
      particles.forEach((node, i) => {
        node.p = [...reset[i].p]
        node.previous = [...reset[i].previous]
      })
      frame = 0
    }
    while (frame < target) step()
    const a = stock.p,
      b = muzzle.p
    const turn = clamp(age / 0.59, 0, 1)
    const roll = (turn * turn * (3 - 2 * turn) * Math.PI) / 2
    const yaw = Math.atan2(b[1] - a[1], b[0] - a[0])
    const fallen = clamp((age - 0.035) / (upright ? 0.68 : 0.33), 0, 1)
    const result: Skeleton = {
      angle: initial.angle,
      fall: fallen * fallen * (3 - 2 * fallen),
      hip: hip.p,
      shoulders: chest.p,
      head: head.p,
      limbs: limbs.map((l) => ({
        j: l.j,
        thigh: l.thigh.p,
        knee: l.knee.p,
        boot: l.boot.p,
        shoulder: l.shoulder.p,
        elbow: l.elbow.p,
        hand: l.hand.p,
      })),
      barrel: (n, z = 0) =>
        offset(
          mix(a, b, n / length),
          -Math.sin(yaw) * Math.sin(roll) * z,
          Math.cos(yaw) * Math.sin(roll) * z,
          Math.cos(roll) * z,
        ),
    }
    // Ease any hard projection out of cover at the transition from IK.
    if (age < 0.095) {
      const t = age / 0.095
      const blended = blendPose(initial, result, t * (2 - t))
      blended.fall = result.fall
      return blended
    }
    return result
  }
}
