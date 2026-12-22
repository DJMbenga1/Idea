import { gait } from './animation'
import { mix, offset, type Vec } from './body'
import { clamp } from './model'
import type { Unit } from './sim'

// Damped displacement from a foot strike and the last kick. Sampling it
// analytically keeps the gear in sync even when replaying frame by frame.
export function flex(u: Unit, time: number) {
  const phase = 2 * Math.PI * gait(u).phase
  const run = u.moving ? clamp(Math.hypot(u.velocity.x, u.velocity.y) / 3, 0, 1) : 0
  const age = Math.max(0, time - u.lastShot)
  const kick = Math.sin(age * 27) * Math.exp(-age * 5)
  return { lateral: run * Math.sin(phase - 0.85), bounce: run * Math.cos(phase * 2 - 0.4) + 1.25 * kick }
}

// Choose the sag of a fixed-length parabolic strap by solving for its arc
// length. Across the ground the webbing spills sideways instead of shrinking.
export function sling(
  heel: Vec,
  swivel: Vec,
  ground: (v: Vec) => number,
  motion: ReturnType<typeof flex>,
) {
  const forward = swivel.map((x, i) => x - heel[i])
  const span = Math.hypot(...forward)
  const axis = forward.map((x) => x / Math.max(1e-6, span))
  let lo = 0,
    hi = 0.46
  for (let i = 0; i < 10; i++) {
    const sag = (lo + hi) * 0.5
    const ratio = (4 * sag) / Math.max(0.001, span)
    const length = span * 0.5 * (Math.hypot(1, ratio) + Math.asinh(ratio) / ratio)
    if (length < 0.86) lo = sag
    else hi = sag
  }
  const sag = (lo + hi) * 0.5
  const centre = mix(heel, swivel, 0.5)
  const room = clamp((centre[2] - ground(centre) - 0.018) / sag, 0, 1)
  const swing = 0.23 + motion.lateral * 0.2 + motion.bounce * 0.12
  const tilt = Math.max(swing, Math.acos(room))
  const load = [0.04 * motion.bounce, -Math.sin(tilt), -Math.cos(tilt)]
  const dot = load.reduce((n, x, i) => n + x * axis[i], 0)
  const bend = load.map((x, i) => x - dot * axis[i])
  const scale = sag / Math.max(0.001, Math.hypot(...bend))
  const points = [heel]
  for (let i = 1; i < 12; i++) {
    const t = i / 12
    const k = 4 * t * (1 - t) * scale
    const p = offset(mix(heel, swivel, t), k * bend[0], k * bend[1], k * bend[2])
    p[2] = Math.max(ground(p) + 0.011, p[2])
    points.push(p)
  }
  points.push(swivel)
  return points
}
