import { mix, offset, type Vec } from './body'
import type { Wound } from './care'
import { clamp } from './model'
import { injuryEffect } from './trauma'

// Positions are in the same local frame as the skinned uniform. The same
// primitives are batched by both the software and WebGL figure renderers.
type Oval = (at: Vec, x: number, y: number, z: number, tint: number) => void
type Rod = (a: Vec, b: Vec, r: number, tint: number) => void
type Frame = (along: number, out: number, side?: number) => Vec
const bone = 0xf0dbb4,
  dark = 0x4d0708,
  blood = 0xa31012,
  muscle = 0xc03933,
  wet = 0x7a0c0e

function dripLength(age: number, reach: number) {
  return reach * clamp(0.28 + Math.max(0, age) / 2.1, 0.28, 1)
}

function drip(from: Vec, length: number, radius: number, oval: Oval, rod: Rod) {
  const tip = offset(from, 0.006, 0.003, -length)
  rod(from, tip, radius, blood)
  oval(tip, radius * 1.2, radius * 1.1, radius * 1.45, wet)
}

export function eyeWound(head: Vec, eyes: { left: number; right: number }, oval: Oval, rod: Rod) {
  for (const [side, damage] of [
    [-1, eyes.left],
    [1, eyes.right],
  ] as const) {
    if (damage < 0.18) continue
    const shut = damage >= 0.55
    oval(
      offset(head, 0.078, side * 0.038, 0.028),
      0.032,
      0.02,
      shut ? 0.013 : 0.018,
      shut ? dark : 0x6a2420,
    )
    oval(
      offset(head, 0.088, side * 0.038, 0.031),
      0.018 + damage * 0.014,
      0.012,
      0.013,
      shut ? 0x2a0808 : blood,
    )
    if (damage >= 0.35) {
      const run = 0.08 + damage * 0.05
      rod(
        offset(head, 0.07, side * 0.04, 0.01),
        offset(head, 0.05, side * 0.048, 0.01 - run),
        0.009 + damage * 0.007,
        blood,
      )
      oval(offset(head, 0.048, side * 0.05, -0.01 - run), 0.012, 0.01, 0.014, wet)
    }
  }
}

export function limbWound(w: Wound, from: Vec, to: Vec, radius: number, oval: Oval, rod: Rod, age = 0) {
  const a = mix(from, to, 0.18)
  const z = mix(from, to, 0.62)
  if (w.dressed) {
    rod(a, z, radius, 0xc4ae87)
    for (let n = 1; n < 5; n++) rod(mix(a, z, n / 5), mix(a, z, n / 5 + 0.038), radius + 0.001, 0x87765d)
    if (w.bleed > 0.08 || w.severity >= 0.28)
      oval(mix(a, z, 0.48), radius * 0.42, radius * 0.34, radius * 0.22, 0x763829)
    return
  }
  if (w.burn) {
    for (let i = 0; i < 7; i++) {
      const p = mix(from, to, 0.16 + i * 0.09)
      oval(p, radius * 0.72, radius * 0.62, radius * 0.55, i % 2 ? 0x2a1c16 : 0x5c3525)
    }
  }
  const hole = clamp(0.028 + w.severity * 0.07, 0.03, 0.09)
  const site = mix(from, to, 0.38)
  oval(site, hole, hole * 0.86, hole * 0.8, dark)
  oval(offset(site, 0.012, 0, 0.006), hole * 0.42, hole * 0.36, hole * 0.28, wet)
  for (let i = 0; i < 6; i++) {
    const turn = (i * Math.PI) / 3
    oval(
      offset(site, Math.cos(turn) * hole * 1.05, Math.sin(turn) * hole * 0.92, 0.004),
      hole * 0.34,
      hole * 0.3,
      hole * 0.28,
      i % 2 ? muscle : 0x5e1912,
    )
  }
  drip(site, dripLength(age, 0.11 + w.severity * 0.08), hole * 0.34, oval, rod)
  rod(mix(from, to, 0.42), mix(from, to, 0.88), hole * 0.28, blood)
  for (const j of [-1, 1]) {
    const flap = offset(mix(from, to, 0.34), 0.01, j * radius * 0.7, 0.01)
    rod(mix(from, to, 0.28), flap, radius * 0.18, w.blunt ? 0x4a4034 : 0x5e1912)
    oval(flap, radius * 0.2, radius * 0.16, radius * 0.14, muscle)
  }
}

export function skull(head: Vec, oval: Oval, rod: Rod, far: boolean) {
  const at = (x: number, y: number, z: number) => offset(head, x, y, z)
  oval(at(-0.022, 0, 0.015), 0.129, 0.109, 0.064, dark)
  for (const j of [-1, 1]) {
    oval(at(-0.024, 0.044 * j, 0.058), 0.093, 0.05, 0.048, 0xc65758)
    if (far) continue
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.032 - 0.023
      oval(
        at(x, 0.045 * j, 0.093 - 0.006 * (i - 2) ** 2),
        0.017,
        0.033,
        0.02,
        i % 2 ? 0xe58176 : 0xb73940,
      )
    }
    rod(at(0.075, j * 0.065, 0.028), at(0.061, j * 0.074, -0.087), 0.017, blood)
  }
  if (far) return
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7,
      x = Math.cos(a),
      y = Math.sin(a)
    const rim = at(x * 0.112 - 0.022, y * 0.095, 0.032)
    rod(
      rim,
      offset(rim, x * 0.015, y * 0.015, 0.03 + 0.021 * Math.cos(11 * i)),
      0.018,
      i % 3 ? bone : blood,
    )
    if (i % 4 === 1) rod(rim, offset(rim, x * 0.035, y * 0.023, -0.078), 0.023, muscle)
  }
}

export function stump(
  end: Vec,
  inside: Vec,
  leg: boolean,
  dressed: boolean,
  oval: Oval,
  rod: Rod,
  age = 0,
) {
  const r = leg ? 0.095 : 0.073
  const tip = mix(end, inside, -0.11)
  rod(mix(end, inside, 0.19), tip, r, dressed ? 0xbea481 : dark)
  if (dressed) {
    oval(tip, r, r, r * 0.72, 0xc9b293)
    return
  }
  // Build the torn cuff across the cut plane, including when a loose
  // sleeve spins end over end. Use an uneven rim and a recessed core.
  const dx = end[0] - inside[0],
    dy = end[1] - inside[1],
    dz = end[2] - inside[2]
  const planar = Math.hypot(dx, dy)
  const length = Math.hypot(planar, dz) || 1
  const cx = planar ? dx / planar : 1,
    cy = planar ? dy / planar : 0
  function edge(a: number, radius: number, depth: number) {
    const u = Math.cos(a) * radius,
      v = Math.sin(a) * radius
    return offset(
      tip,
      -cy * u + (cx * v * dz) / length + (dx * depth) / length,
      cx * u + (cy * v * dz) / length + (dy * depth) / length,
      (dz * depth - planar * v) / length,
    )
  }
  oval(tip, r * 0.85, r * 0.85, r * 0.85, blood)
  drip(tip, dripLength(age, 0.12), 0.013, oval, rod)
  for (let i = 0; i < 11; i++) {
    const a = (i * Math.PI * 2) / 11
    const l = r * (0.34 + 0.56 * Math.cos(i * 7) ** 2)
    const lip = edge(a, r * 0.72, l)
    const c = [dark, 0x84201a, muscle, 0x6a0709][i % 4]
    rod(edge(a, r * 0.79, -r * 0.57), lip, r * 0.28, c)
    oval(lip, r * 0.24, r * 0.22, r * 0.23, c)
    if (i % 4 === 1) rod(lip, offset(lip, 0.009, -0.003, -0.05), 0.009, 0x941416)
  }
  const core = edge(0.83, r * 0.16, r * 1.04)
  rod(tip, core, r * 0.24, 0xbc6954)
  rod(core, edge(0.86, r * 0.24, r * 1.28), r * 0.2, bone)
}

export function torsoWounds(
  wounds: Wound[],
  time: number,
  angle: number,
  head: Vec,
  body: Frame,
  floor: (p: Vec) => number,
  oval: Oval,
  rod: Rod,
) {
  let abdomen = false,
    chest = false,
    burn = false
  for (const w of wounds) {
    const age = time - w.time
    if (age < 0 || w.limb) continue
    const effect = injuryEffect(w)
    if (w.part === 'head') {
      if (effect !== 'Open skull') {
        const side = w.entry ?? (Math.cos(w.angle) > 0 ? -1 : 1)
        oval(offset(head, 0.062, side * 0.046, 0.02), 0.058, 0.064, 0.06, w.dressed ? 0xbca591 : dark)
        if (!w.dressed)
          drip(offset(head, 0.058, side * 0.046, 0.01), dripLength(age, 0.12), 0.012, oval, rod)
      }
      continue
    }
    const gut = w.part === 'abdomen'
    const h = gut ? 0.32 : 0.693
    const side = w.entry ?? (Math.cos(w.angle - angle) > 0 ? -1 : 1)
    const point = (a: number, x: number, y = 0) =>
      body(h + a, side * ((side > 0 ? 0.182 : 0.238) + x), y)
    if (w.burn && !burn) {
      burn = true
      const heat = clamp(1 - age / 0.84, 0, 1)
      for (let i = 0; i < 19; i++) {
        const a = 2.4 * i,
          d = Math.sqrt(i / 19) * w.burn
        const p = point(Math.cos(a) * 0.33 * d, 0.006, Math.sin(a) * 0.19 * d)
        const r = 0.052 + 0.038 * (1 - d)
        oval(p, r, r, r, i % 5 === 1 ? 0x5c3525 : i % 3 ? 0x201817 : 0x372c22)
        if (i % 3 === 1)
          oval(
            offset(p, r * 0.73 * side, 0, 0.029),
            0.029,
            0.019,
            0.025,
            heat > 0.16 ? 0xff8b19 : 0x9d4a2a,
          )
      }
    }
    if (w.blunt) continue
    if (w.dressed) {
      rod(point(-0.132, 0.02), point(0.117, 0.02), 0.089, 0xbca591)
      continue
    }
    const open = effect === 'Evisceration' || effect === 'Open chest'
    if (!open) {
      const r = clamp(0.034 + w.severity * 0.08, 0.035, 0.091)
      oval(point(0, 0), r, r, r, dark)
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3
        oval(
          point(Math.cos(a) * r * 1.15, 0.012, Math.sin(a) * r * 0.9),
          r * 0.38,
          r * 0.32,
          r * 0.3,
          i % 2 ? muscle : 0x5e1912,
        )
      }
      rod(point(0, 0.032), point(-0.28 - 0.1 * clamp(age / 2.1, 0, 1), 0.015, 0.022), r * 0.42, blood)
      drip(point(-0.04, 0.02), dripLength(age, 0.16), r * 0.28, oval, rod)
      continue
    }
    if (gut ? abdomen : chest) continue
    if (gut) abdomen = true
    else chest = true
    // The far side of a collapsed chest can face the camera after a fall.
    // Keep a torn exit on that side, anchored to the same shoulder frame.
    if (!gut) {
      const exit = (a: number, s: number, x: number) =>
        body(h + a, -side * ((side === 1 ? 0.247 : 0.179) + x), s)
      rod(exit(-0.087, 0, 0.005), exit(0.068, -0.018, 0.007), 0.093, dark)
      for (let i = 0; i < 11; i++) {
        const a = (i * Math.PI * 2) / 11
        const lip = exit(0.18 * Math.cos(a), 0.105 * Math.sin(a), 0.044)
        const tip = exit(
          (0.22 + 0.06 * Math.cos(i * 7)) * Math.cos(a),
          0.137 * Math.sin(a),
          0.071 + 0.02 * Math.sin(i * 4),
        )
        rod(lip, tip, 0.021 + (i % 3) * 0.005, i % 4 === 0 ? 0x46392d : i % 2 ? dark : blood)
      }
      for (const j of [-1, 1]) {
        oval(exit(-0.02, 0.051 * j, 0.048), 0.063, 0.052, 0.065, muscle)
        for (let n = 0; n < 3; n++) {
          const v = 0.086 * (n - 1)
          const tip = exit(v - 0.024, j * (0.032 + 0.018 * Math.cos(n * 4 + j)), 0.121)
          rod(exit(v, j * 0.108, 0.062), tip, 0.013, bone)
          oval(tip, 0.015, 0.018, 0.015, muscle)
        }
      }
    }
    const out = clamp(age / 0.38, 0, 1)
    const reach = 0.054 + 0.054 * out
    rod(point(-0.123, 0), point(0.125, 0), 0.136, dark)
    for (let n = 0; n < 12; n++) {
      const a = (Math.PI * n) / 6
      const edge = point(Math.cos(a) * 0.225, 0.034, Math.sin(a) * 0.139)
      oval(edge, 0.041, 0.039, 0.048, n % 3 ? blood : muscle)
    }
    if (gut) {
      // Keep both ends anchored at the tear. Free sections sag, swing
      // and make contact with the ground as the pelvis rolls over.
      const liver = w.organs?.includes('Liver')
      oval(point(0.063, reach, -0.018), 0.093, 0.119, 0.074, liver ? 0x802125 : 0xbd4940)
      oval(point(-0.053, reach, 0.033), 0.083, 0.086, 0.071, 0x9d2430)
      const swing = 0.058 * Math.sin(age * 13) * Math.exp(-age * 1.87)
      for (let j = 0; j < 3; j++) {
        let prev = point(0, 0.033)
        for (let i = 0; i <= 16; i++) {
          const t = i / 16,
            free = Math.sin(t * Math.PI) * out
          const x = reach + free * (0.092 + 0.037 * Math.cos(t * 9 + j))
          const p = point(
            0.064 - j * 0.048 + 0.07 * Math.sin(t * 9 + j),
            x,
            (t - 0.5) * 0.189 + free * (swing + 0.062 * Math.cos(t * 9 + j * 2)),
          )
          p[2] = Math.max(floor(p) + 0.027, p[2] - free * (0.162 + 0.069 * j))
          const c = i % 5 === 1 ? 0x9b2c2c : [0xe79077, 0xcc534e, 0xed7762][j]
          rod(prev, p, 0.027, c)
          oval(p, 0.027, 0.027, 0.027, c)
          prev = p
        }
      }
    } else {
      const heart = w.organs?.includes('Heart')
      for (const j of [-1, 1]) {
        const hit = w.organs?.includes(j === 1 ? 'Right lung' : 'Left lung')
        rod(
          point(0.113, reach, 0.066 * j),
          point(-0.087, reach, 0.065 * j),
          0.064,
          hit ? 0xde5a56 : 0x902331,
        )
        for (let i = 0; i < 3; i++) {
          const y = i * 0.113 - 0.089
          const end = point(y - 0.05, reach + 0.047, (0.042 + i * 0.012) * j)
          rod(point(y, 0.055, j * 0.134), end, 0.014, bone)
          oval(end, 0.017, 0.017, 0.018, muscle)
        }
      }
      oval(point(-0.021, reach + 0.032, -0.019), 0.056, 0.044, 0.061, heart ? 0xdb2125 : 0x76101b)
    }
  }
}
