import { clamp } from './model'
import type { Unit } from './sim'
import { weaponReady, type Stance, type Vec } from './body'

export const risers = 10
// One full stride, both feet. A faster man covers more ground with each step
// and keeps each boot down for less of it, with both feet off the ground in a run.
const strideLength = (stance: Stance, speed: number) =>
  stance === 'Standing'
    ? 1.45 + clamp(speed - 1.7, 0, 3) * 0.42
    : stance === 'Crouching'
      ? 0.98 + clamp(speed - 1.1, 0, 1.2) * 0.35
      : 0.6
export const runFraction = (speed: number) => {
  const t = clamp((speed - 2.3) / 2, 0, 1)
  return t * t * (3 - 2 * t)
}
const contactShare = (u: Unit, stance: Stance, speed: number) =>
  u.stair || stance !== 'Standing' ? 0.5 : 0.5 - 0.17 * clamp((speed - 1.7) / 2.7, 0, 1)
const track = (stance: Stance, speed: number) =>
  stance === 'Standing' ? 0.135 - 0.04 * runFraction(speed) : 0.135

// The phase is the sum of the strides already taken. Dividing the whole
// distance by the current stride would spin the legs on every change of pace.
export function gait(u: Unit, stance = u.stance) {
  const m = tracks.get(u)
  const speed = m?.speed ?? pace(u)
  const duty = contactShare(u, stance, speed)
  if (u.stair) return { cycle: 0.5, phase: (u.stair.progress * risers) / 2, duty, width: 0.135 }
  const cycle = strideLength(stance, speed)
  const phase = m ? m.phase + (u.travel - m.travel) / cycle : u.travel / cycle + u.slot * 0.25
  return { cycle, phase, duty, width: track(stance, speed) }
}

type Plant = { index: number; x: number; y: number; stance: Stance }
type Motion = {
  drive: number
  speed: number
  heading: number
  ready: number
  duck: number
  phase: number
  travel: number
  feet: (Plant | undefined)[]
}

// Record only kinematics. Updating on the simulation clock lets a skipped
// frame, a second lens and a replay reconstruct the same stance foot.
const tracks = new WeakMap<Unit, Motion>()
const pace = (u: Unit) => (u.stair ? 1 : u.moving ? Math.hypot(u.velocity.x, u.velocity.y) : 0)
const ready = (u: Unit, time: number) => (weaponReady(u, time) ? 1 : 0)
export function locomotion(u: Unit, time: number): Motion {
  const speed = pace(u)
  return (
    tracks.get(u) ?? {
      phase: gait(u).phase,
      travel: u.travel,
      drive: clamp(speed * 1.8, 0, 1),
      speed,
      heading: u.heading,
      ready: ready(u, time),
      duck: clamp((u.duckUntil - time) * 4, 0, 1),
      feet: [],
    }
  )
}
export function recordStride(u: Unit, time: number, dt: number) {
  if (u.down || u.reserve) return
  const m = locomotion(u, time)
  if (!tracks.has(u)) {
    m.drive = m.speed = 0
    tracks.set(u, m)
  }
  m.phase = gait(u).phase
  m.travel = u.travel
  const speed = pace(u)
  const drive = clamp(speed * 1.85, 0, 1)
  const delta = u.heading - m.heading
  // Let the trailing leg finish its step as the soldier brakes. Settle
  // the sight and shoulders separately from the lower body's momentum.
  m.heading +=
    Math.atan2(Math.sin(delta), Math.cos(delta)) * (m.drive < 0.06 ? 1 : 1 - Math.exp(-dt * 21))
  m.drive += (drive - m.drive) * (1 - Math.exp(-dt * (drive > m.drive ? 18 : 13)))
  if (m.drive < 0.003 && !drive) m.drive = 0
  m.speed += (speed - m.speed) * (1 - Math.exp(-dt * 13))
  m.ready += (ready(u, time) - m.ready) * (1 - Math.exp(-dt * 16))
  if (time - u.lastShot < dt / 2) m.ready = ready(u, time)
  m.duck += (clamp((u.duckUntil - time) * 4, 0, 1) - m.duck) * (1 - Math.exp(-dt * 20))
  if (u.stair || u.stance === 'Prone' || !m.drive) {
    m.feet.length = 0
    return
  }
  const { phase, cycle, duty, width } = gait(u)
  const index = Math.floor(2 * phase)
  const foot = index % 2 ? -1 : 1
  const slot = foot === 1 ? 1 : 0
  const old = m.feet[slot]
  if (old?.index === index && old.stance === u.stance) return
  const advance = cycle * (duty / 2 - phase + index / 2)
  m.feet[slot] = {
    index,
    stance: u.stance,
    x: u.x + advance * Math.cos(m.heading) - foot * width * Math.sin(u.face),
    y: u.y + advance * Math.sin(m.heading) + foot * width * Math.cos(u.face),
  }
}

export function stepTarget(u: Unit, m: Motion, stance: Stance, j: number, weak: boolean): Vec {
  const { cycle, phase, duty, width } = gait(u, stance)
  const stair = u.stair
  const step = (phase + (j < 0 ? 0.5 : 0)) % 1
  const swing = Math.max(0, (step - duty) / (1 - duty))
  const recover = swing * swing * (3 - 2 * swing)
  const stride = cycle * (duty / 2 - step + recover)
  const angle =
    (stair ? Math.atan2(stair.to.y - stair.from.y, stair.to.x - stair.from.x) : m.heading) - u.face
  const rise = stair ? ((stair.to.lift ?? 0) - (stair.from.lift ?? 0)) / risers : 0
  const tread = rise * (0.5 - 2 * step + 2 * recover)
  const run = stance === 'Standing' && !stair ? runFraction(m.speed) : 0
  // A runner snaps the heel up behind the hip early in the swing.
  const lift = Math.sin(Math.PI * swing ** (1 - 0.3 * run)) ** 2
  const reach =
    stance === 'Standing'
      ? 0.083 + 0.067 * clamp(m.speed / 3, 0, 1) + 0.17 * run
      : 0.084 + 0.03 * m.drive
  let f = Math.cos(angle) * stride,
    r = j * width + Math.sin(angle) * stride
  const plant = m.feet[j < 0 ? 0 : 1]
  if (!stair && plant && plant.stance === stance) {
    const index = Math.floor(phase * 2)
    if (plant.index === index || plant.index === index - 1) {
      // Carry the release point into the swing. Replacing it with an
      // idealised trailing foot at toe-off pops the boot during turns.
      const dx = plant.x - u.x,
        dy = plant.y - u.y
      const left = 1 - recover
      const swingTravel = cycle * recover
      f =
        (Math.cos(u.face) * dx + Math.sin(u.face) * dy + Math.cos(angle) * swingTravel) * left +
        recover * f
      r =
        (Math.cos(u.face) * dy - Math.sin(u.face) * dx + Math.sin(angle) * swingTravel) * left +
        recover * r
    }
  }
  // Leave the knee room on a side step. A sore leg skims the ground on
  // recovery, but does not skate backwards while it supports the body.
  if (!stair) r = j * clamp(j * r, 0.063, 0.39)
  return [f, r, 0.091 + tread + lift * (stair ? 0.158 : reach * (weak ? 0.37 : 1))]
}
