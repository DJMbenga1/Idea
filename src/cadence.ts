import { distance } from './arena'
import { roll } from './instinct'
import { clamp, weaponFamily, weapons } from './model'
import { experience } from './psychology'
import type { Battle, Unit } from './sim'

// How a man shoots at somebody he can see. Close in he keeps firing, and far
// off he settles for each shot. Nobody keeps time.

// 0 at arm's length, 1 at a range where a shot is worth settling for.
const settled = (d: number) => clamp((d - 7) / 25, 0, 1)
// Nobody stands looking at a man a few steps away until his timer runs out.
export const closeIn = 15

export function pauseCap(u: Unit, v: Unit) {
  return (weapons[u.s.gun].interval + 1.09) * (0.16 + 0.84 * settled(distance(u, v)))
}
export function rounds(b: Battle, u: Unit, v: Unit, normal: number) {
  if (normal < 2) return normal
  const d = distance(u, v),
    r = roll(b, u, b.tick + 31)
  const rattled = (u.stress > 22 || u.human.fear > 35) && roll(b, u, b.tick + 11) < 1 - experience(u)
  let n = normal + (rattled ? 1 : 0)
  if (d < closeIn) n += 1 + Math.floor(r * 3)
  else if (d < 32) n += Math.floor(r * 2.6) - 1
  else n += Math.floor(r * 2) - 1
  if (weaponFamily(u.s.gun) === 3) n += Math.floor(roll(b, u, b.tick + 57) * 3)
  return Math.max(1, Math.min(n, u.mag))
}
export function pause(b: Battle, u: Unit, v: Unit, fired: number) {
  const { interval } = weapons[u.s.gun],
    d = distance(u, v),
    r = roll(b, u, b.tick + 83)
  // At range the usual rhythm stands, only less even.
  if (d > closeIn) return 0.44 + interval + 0.65 * r
  return (
    (0.44 + interval) * (0.16 + 0.84 * settled(d)) * (0.7 + 0.6 * r) + clamp((fired - 2) * 0.06, 0, 0.25)
  )
}
