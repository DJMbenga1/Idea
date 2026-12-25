import { chargeKg, bagKg } from './logistics'
import { grenadeKinds, sidearmOf, specialKg } from './ordnance'
import { reactToFault } from './outlook'
import { edge } from './attributes'
import { impairment } from './care'
import { clamp, magazineKg, weapons } from './model'
import type { Battle, Unit } from './sim'

export function loadKg(u: Unit) {
  const gun = weapons[u.s.gun]
  // Count by size so the original load calculation for old recordings
  // retains exactly the same floating-point evaluation order.
  const count = u.spares.length + Number(!!u.inserted)
  let long = Number(u.inserted?.capacity === 40)
  for (const m of u.spares) if (m.capacity === 40) long++
  const boxes = (count - long) * magazineKg() + long * magazineKg(40)
  return (
    gun.weight +
    (u.s.equipment?.extraKg ?? 0) +
    (u.s.plates ? (u.s.equipment?.vestKg ?? 6) : 0) +
    (u.kit ? 0.3 : 0) +
    u.sparesMedical * 0.3 +
    u.charges * chargeKg +
    (u.traumaBag ? bagKg : 0) +
    boxes +
    (u.mag + u.ammo) * gun.roundWeight +
    (u.sidearm
      ? sidearmOf(u.sidearm.model).weight +
        sidearmOf(u.sidearm.model).magKg * (Number(u.sideMag > 0) + u.sideSpare.length) +
        (u.sideMag + u.sideSpare.reduce((n, rounds) => n + rounds, 0)) *
          sidearmOf(u.sidearm.model).roundWeight
      : 0) +
    u.frags * grenadeKinds[0].kg +
    u.smokes * grenadeKinds[1].kg +
    specialKg(u)
  )
}

export function settleWeapon(u: Unit, dt: number) {
  const control =
    (5 + u.s.stats.Marksmanship * 0.23 + edge(u.s, 'Weapon handling') * 0.22) *
    (1 - u.fatigue * 0.003 - impairment(u, 'arm') * 0.35)
  const decay = Math.exp(-dt * control)
  u.rise *= decay
  u.drift *= decay
  u.heat = Math.max(0, u.heat - dt * 0.09)
  u.balance = clamp(u.balance + dt * (u.moving ? 0.35 : 1.1) * (1 - u.fatigue * 0.005), 0, 1)
}

export function kick(u: Unit) {
  const impulse =
    weapons[u.s.gun].kick *
    (1 - (u.s.equipment?.weaponTuning?.recoil ?? 0) / 100) *
    (u.s.equipment?.brake ? (u.s.equipment.brakeFactor ?? 0.8) : 1) *
    (u.stance === 'Prone' ? 0.46 : u.stance === 'Crouching' ? 0.74 : 1) *
    (1.8 - u.balance * 0.8 + impairment(u, 'arm') * 0.55 + u.fatigue * 0.004)
  u.rise += impulse
  u.drift += impulse * (u.s.id % 2 ? 0.31 : -0.31)
  u.balance = Math.max(0, u.balance - impulse * 2)
  u.heat = Math.min(1, u.heat + 0.13)
}

export function malfunction(b: Battle, u: Unit) {
  if (!u.chamber || u.jam || u.reload || u.down || u.reserve) return false
  const chance =
    (100 - (u.s.equipment?.condition ?? 100)) * 0.0006 +
    0.004 +
    0.00036 * (20 - u.s.stats.Fieldcraft) +
    u.fatigue * 0.00005 +
    u.heat * u.heat * 0.025
  const roll = b.rng()
  if (roll >= chance) return false
  const misfire = roll < chance * 0.4
  u.fault = misfire ? 'Misfire' : 'Feed jam'
  const round = u.chamber
  u.chamber = undefined
  if (misfire) u.duds++
  else u.blockedRound = round
  u.burst = u.aimed = u.mind.carryAim = 0
  u.jam =
    (misfire ? 3.1 : 4.8) -
    edge(u.s, 'Weapon handling') * 0.065 -
    u.s.stats.Fieldcraft * 0.1 +
    impairment(u, 'arm') * 1.5
  if (b.revision >= 45) reactToFault(b, u)
  b.weaponEvents.push({
    tick: b.tick,
    soldier: u.s.id,
    kind: u.fault,
    round,
    duration: u.jam,
    chance,
    heat: u.heat,
  })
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
