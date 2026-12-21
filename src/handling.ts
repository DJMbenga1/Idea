import { impairment } from './care'
import { clamp, weapons } from './model'
import type { Battle, Unit } from './sim'

// Each entry is one magazine. Changing hands or reloading never combines partials.
export function exchange(u: Unit) {
  const fullest = Math.max(...u.spares)
  if (fullest <= u.mag) return
  const i = u.spares.indexOf(fullest)
  if (u.mag) u.spares[i] = u.mag
  else u.spares.splice(i, 1)
  u.mag = fullest
  u.aimed = u.mind.carryAim = 0
}

export function loadKg(u: Unit) {
  const gun = weapons[u.s.gun]
  return (
    gun.weight +
    (u.s.plates ? 6 : 0) +
    (u.kit ? 0.3 : 0) +
    (u.spares.length + 1) * 0.18 +
    (u.mag + u.ammo) * gun.roundWeight
  )
}

export function settleWeapon(u: Unit, dt: number) {
  const control =
    (5 + u.s.stats.Marksmanship * 0.23) * (1 - u.fatigue * 0.003 - impairment(u, 'arm') * 0.35)
  const decay = Math.exp(-dt * control)
  u.rise *= decay
  u.drift *= decay
  u.heat = Math.max(0, u.heat - dt * 0.09)
  u.balance = clamp(u.balance + dt * (u.moving ? 0.35 : 1.1) * (1 - u.fatigue * 0.005), 0, 1)
}

export function kick(u: Unit) {
  const impulse =
    weapons[u.s.gun].kick *
    (u.stance === 'Prone' ? 0.46 : u.stance === 'Crouching' ? 0.74 : 1) *
    (1.8 - u.balance * 0.8 + impairment(u, 'arm') * 0.55 + u.fatigue * 0.004)
  u.rise += impulse
  u.drift += impulse * (u.s.id % 2 ? 0.31 : -0.31)
  u.balance = Math.max(0, u.balance - impulse * 2)
  u.heat = Math.min(1, u.heat + 0.13)
}

export function malfunction(b: Battle, u: Unit) {
  const chance =
    0.004 + 0.00036 * (20 - u.s.stats.Fieldcraft) + u.fatigue * 0.00005 + u.heat * u.heat * 0.025
  const roll = b.rng()
  if (roll >= chance) return false
  const misfire = roll < chance * 0.4
  u.fault = misfire ? 'Misfire' : 'Feed jam'
  if (misfire) {
    u.mag--
    u.duds++
  }
  u.burst = u.aimed = u.mind.carryAim = 0
  u.jam = (misfire ? 3.1 : 4.8) - u.s.stats.Fieldcraft * 0.1 + impairment(u, 'arm') * 1.5
  u.jams++
  u.state = 'Clearing jam'
  b.log(
    b.name(u) +
      ' · ' +
      u.fault +
      (misfire ? ' · Round discarded' : '') +
      ' · ' +
      u.jam.toFixed(1) +
      's to clear',
    'neutral',
    u,
  )
  return true
}
