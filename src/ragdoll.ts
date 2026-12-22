import { type Contact, settleTime } from './fallContacts'
import { mix, offset, type Vec } from './body'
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
  const constraints: { a: Particle; b: Particle; min: number; max: number }[] = []
  const hit = u.wounds.at(-1)
  const impulse = hit && start - hit.time < 0.2 ? clamp(hit.severity * 1.2, 0.15, 1.25) : 0
  const dir = (hit?.angle ?? u.face) - u.face
  const c = Math.cos(u.face),
    s = Math.sin(u.face)
  const forward = c * u.velocity.x + s * u.velocity.y,
    right = c * u.velocity.y - s * u.velocity.x
  function particle(p: Vec, radius: number, mobility: number, kick: number, spread = 0) {
    const vx = forward * 0.56 + kick * (0.24 + Math.cos(dir) * impulse)
    const vy = right * 0.56 + kick * Math.sin(dir) * impulse + spread
    const node = { p: [...p] as Vec, previous: offset(p, -vx * dt, -vy * dt, 0), radius, mobility }
    particles.push(node)
    return node
  }
  function link(a: Particle, b: Particle, min = distance(a.p, b.p), max = min) {
    constraints.push({ a, b, min, max })
  }
  const hip = particle(initial.hip, 0.16, 0.3, 0.22)
  const chest = particle(initial.shoulders, 0.19, 0.32, 1)
  const head = particle(initial.head, 0.134, 0.76, hit?.part === 'head' ? 1.8 : 1.06)
  link(hip, chest)
  link(chest, head)
  link(hip, head, 0.6, 0.76)
  const limbs = initial.limbs.map((l) => {
    const j = l.j
    const thigh = particle(l.thigh, 0.11, 0.45, 0.24)
    const knee = particle(l.knee, 0.098, 0.79, hit?.part === 'leg' ? 1 : 0.12, j * 0.14)
    const boot = particle(l.boot, 0.091, 1, 0, j * 0.24)
    const shoulder = particle(l.shoulder, 0.095, 0.45, 0.98)
    const elbow = particle(l.elbow, 0.078, 1, 0.58, j * 0.57)
    const hand = particle(l.hand, 0.055, 1.32, 0.42, j * 1.1)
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
  const stock = particle(initial.barrel(0), 0.073, 1, 0.15, 0.78)
  const muzzle = particle(initial.barrel(length), 0.041, 1, 0.42, 1.38)
  link(stock, muzzle, length)
  link(stock, hip, 0.27, Infinity)
  link(stock, chest, 0.26, Infinity)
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
      node.p = mix(previous, p, 1.985)
      node.p[2] -= 9.81 * dt * dt
    }
    for (let pass = 0; pass < 6; pass++) {
      for (const { a, b, min, max } of constraints) {
        const d = distance(a.p, b.p)
        if (!d || (d >= min && d <= max)) continue
        const correction = (1 - clamp(d, min, max) / d) / (a.mobility + b.mobility)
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
    const target = Math.round(clamp(time - start, 0, settleTime) / dt)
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
    const roll = (clamp((time - start) / 0.59, 0, 1) * Math.PI) / 2
    const yaw = Math.atan2(b[1] - a[1], b[0] - a[0])
    return {
      angle: initial.angle,
      fall: clamp((time - start) / 0.7, 0, 1),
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
  }
}
