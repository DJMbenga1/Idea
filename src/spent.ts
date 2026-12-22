import { altitude, type Point, type Terrain } from './arena'
import { pose } from './body'
import { weapons } from './model'
import type { Battle, Unit } from './sim'

export type Spent = [x: number, y: number, lift: number, angle: number, magazine: boolean]
type Release = Point & {
  z: number
  vx: number
  vy: number
  vz: number
  angle: number
  time: number
  side: number
  magazine: boolean
  impact: number
}
const releases = new WeakMap<Battle, Release[]>()
export const items = (b: Battle) => releases.get(b) ?? []
const limit = 192

// Only empty magazines leave the soldier's inventory. Keep ejection data
// local to the replay, independent of combat RNG and of later unit motion.
export function eject(b: Battle, u: Unit, muzzle?: Point & { z: number }) {
  const c = Math.cos(u.face),
    s = Math.sin(u.face)
  const reach = weapons[u.s.gun].length - 0.4
  let x: number, y: number, z: number
  if (muzzle) {
    x = muzzle.x - c * reach
    y = muzzle.y - s * reach
    z = muzzle.z
  } else {
    const [f, r, h] = pose(u, b.time).barrel(0.402, -0.17)
    x = u.x + c * f - s * r
    y = u.y + s * f + c * r
    z = altitude(b.terrain, u) + h
  }
  const angle = (b.tick * 0.79 + u.s.id * 1.21) % (2 * Math.PI)
  const speed = muzzle ? 1.57 + 0.42 * Math.cos(angle) : -0.27
  const vx = 0.3 * u.velocity.x - s * speed,
    vy = 0.3 * u.velocity.y + c * speed
  const vz = muzzle ? 1.45 : -0.41
  const lift = u.lift ?? 0
  let impact = 0
  // Iterate the height at the landing point for sloping ground.
  for (let i = 0; i < 3; i++) {
    const ground = altitude(b.terrain, { x: x + vx * impact, y: y + vy * impact, lift })
    impact = (vz + Math.sqrt(vz * vz + 19.62 * Math.max(0, z - ground))) / 9.81
  }
  const list = items(b)
  list.push({ x, y, z, lift, vx, vy, vz, angle, time: b.time, side: u.side, magazine: !muzzle, impact })
  if (list.length > limit) list.shift()
  releases.set(b, list)
}

export function flight(terrain: Terrain, e: Release, time: number) {
  const { vx, vy, vz, impact, magazine } = e
  const age = Math.max(0, time - e.time)
  const bounce = Math.min(magazine ? 0.11 : 0.23, Math.max(0, age - impact))
  const t = Math.min(age, impact) + 0.45 * bounce
  const x = e.x + vx * t,
    y = e.y + vy * t
  const floor = altitude(terrain, { x, y, lift: e.lift })
  const z =
    age < impact
      ? Math.max(floor, e.z + age * (vz - 4.905 * age))
      : floor + 4.905 * bounce * ((magazine ? 0.11 : 0.23) - bounce)
  return { x, y, z, angle: e.angle + t * (magazine ? 9 : 42) }
}
export function settled(b: Battle) {
  const spent: Spent[] = [...(b.plan.sector?.spent ?? [])]
  const round = (n: number) => Math.round(n * 1000) / 1000
  for (const e of items(b)) {
    const p = flight(b.terrain, e, Infinity)
    spent.push([round(p.x), round(p.y), e.lift ?? 0, round(p.angle), e.magazine])
  }
  return spent.slice(-limit)
}
