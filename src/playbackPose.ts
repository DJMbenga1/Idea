import { animatedPose, freezeBarrel, type Skeleton } from './animation'
import { altitude, type Terrain } from './arena'
import { blendPose, offset, type Vec } from './body'
import { settleTime } from './fallContacts'
import type { Battle, Unit } from './sim'

type Sample = {
  time: number
  end: number
  x: number
  y: number
  z: number
  from: Skeleton
  to?: Skeleton
  drawn?: { time: number; pose: Skeleton }
}
const samples = new WeakMap<Unit, Sample>()

// Only the last tick before a displayed frame needs a pair of poses. Bulk
// seeks, simulation and exact paused views never have to advance a render clock.
export function captureStep(b: Battle, hz: number) {
  for (const u of b.units) {
    if (u.reserve || u.evacuatedAt != null || (u.down && !u.draggedBy && b.time - u.fell > settleTime)) {
      samples.delete(u)
      continue
    }
    const from = { ...animatedPose(b.terrain, u, b.time) }
    freezeBarrel(from)
    samples.set(u, {
      time: b.time,
      end: (b.tick + 1) / hz,
      x: u.x,
      y: u.y,
      z: altitude(b.terrain, u),
      from,
    })
  }
}

// Both lenses, the detailed figure and its shadow share the same pose. Blend
// in the turning body frame, then express root travel in that frame as well.
// Doing only one of these leaves the feet sliding a full tick at slow speeds.
export function displayPose(terrain: Terrain, u: Unit, time: number): Skeleton {
  // Never displace settled contacts. Only a living casualty's chest and
  // shoulders rise with a shallow breath, leaving the hands and rifle still.
  if (u.down && !u.draggedBy && !u.human.surrendered && time > u.fell + settleTime) {
    const p = animatedPose(terrain, u, time)
    if (u.dead) return p
    const age = time - u.fell - settleTime
    const rise = 0.012 * Math.min(1, age * 2) * Math.sin(age * 1.57) ** 2
    const chest = (v: Vec) => offset(v, 0, 0, rise)
    return {
      ...p,
      shoulders: chest(p.shoulders),
      limbs: p.limbs.map((l) => ({ ...l, shoulder: chest(l.shoulder) })),
    }
  }
  const sample = samples.get(u)
  if (!sample || time < sample.time - 1e-8 || time >= sample.end - 1e-8)
    return animatedPose(terrain, u, time)
  if (sample.drawn?.time === time) return sample.drawn.pose
  const { from, x, y, z } = sample
  const to = (sample.to ??= animatedPose(terrain, u, sample.end))
  const dx = x - u.x,
    dy = y - u.y,
    dz = z - altitude(terrain, u)
  if (Math.hypot(dx, dy, dz) > 1) return to
  const t = Math.max(0, (time - sample.time) / (sample.end - sample.time))
  const p = blendPose(from, to, t)
  const turn = to.angle - from.angle
  p.angle = from.angle + Math.atan2(Math.sin(turn), Math.cos(turn)) * t
  p.fall = from.fall + (to.fall - from.fall) * t
  if (dx || dy || dz) {
    const c = Math.cos(p.angle),
      s = Math.sin(p.angle)
    const f = (dx * c + dy * s) * (1 - t),
      r = (dy * c - dx * s) * (1 - t),
      h = dz * (1 - t)
    function move(v: Vec) {
      v[0] += f
      v[1] += r
      v[2] += h
      return v
    }
    move(p.hip)
    move(p.shoulders)
    move(p.head)
    for (const l of p.limbs) {
      move(l.thigh)
      move(l.knee)
      move(l.boot)
      move(l.shoulder)
      move(l.elbow)
      move(l.hand)
    }
    const barrel = p.barrel
    p.barrel = (n, z) => move(barrel(n, z))
  }
  sample.drawn = { time, pose: p }
  return p
}
