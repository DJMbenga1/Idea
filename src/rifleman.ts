import { distance, radius, sight } from './arena'
import { eyeHeight } from './body'
import { combatRole } from './combatRoles'
import { knownDown } from './cooperation'
import { lifelike } from './model'
import type { Battle, Unit } from './sim'

export function rifleman(b: Battle, u: Unit) {
  return b.roleRevision >= 3 && combatRole(b, u) === 'Rifleman'
}

// The roster is known. A missing specialist only changes plans after a
// witnessed fall or a casualty report, even when a radio is silent.
export function lostRole(b: Battle, u: Unit, role: ReturnType<typeof combatRole>) {
  return b.units.some((v) => v.side === u.side && knownDown(u, v.s.id) && combatRole(b, v) === role)
}

export function rifleDuty(b: Battle, u: Unit, mates: Unit[]) {
  const guard =
    !u.lift &&
    !b.plan.elimination &&
    !b.plan.triageDrill &&
    !b.plan.mission.task &&
    !b.plan.mission.rescue &&
    (b.progress[u.side] > 0 || (!u.side && b.plan.mission.defend)) &&
    distance(u, b.center) <= radius - 1.5
  const supportLost = lostRole(b, u, 'Gunner') || lostRole(b, u, 'Marksman')
  const assaultLost = lostRole(b, u, 'Assault')
  const distanceLeft = distance(u, u.goal)
  const visible = mates.filter(
    (v) =>
      !v.drag &&
      !v.aid &&
      !v.pinned &&
      sight(b.boxes, b.terrain, u, v, eyeHeight(u, b.time), eyeHeight(v, b.time)),
  )
  const lead = (v: Unit) => distanceLeft - distance(v, u.goal)
  const front = Math.max(...visible.map(lead))
  const pushing = visible.some((v) => v.moving && combatRole(b, v) === 'Assault' && lead(v) >= 0)
  const covering = u.s.role !== 'Mover' && (pushing || (supportLost && visible.some((v) => v.moving)))
  if (lifelike(b)) {
    // Once watching, let the gap grow a little before following.
    const duty = u.mind.duty
    duty.watch = front < (duty.watch ? 10 : 6)
    duty.regroup = front < (duty.regroup ? -2 : -6)
    return {
      guard,
      covering,
      supportLost,
      assaultLost,
      watch: covering && duty.watch,
      follow: !duty.watch,
      regroup: duty.regroup && visible.some((v) => v.moving),
    }
  }
  return {
    guard,
    covering,
    supportLost,
    assaultLost,
    // Keep watching until the advancing element opens a gap, then follow it.
    watch: covering && front < 6,
    follow: front >= 6,
    regroup: front < -6 && visible.some((v) => v.moving),
  }
}

// Alternate a forward check with a wider sweep on the soldier's own wing.
// Use the squad's direction of attack, never an unseen opponent's position.
export function flankSweep(b: Battle, u: Unit) {
  const wing = (u.y < b.center.y ? -1 : u.y > b.center.y ? 1 : u.slot % 2 ? 1 : -1) * (u.side ? -1 : 1)
  const scan = u.mind.sweep
  return scan > 0 ? wing * (0.75 + scan * 0.65) : wing * scan * 0.38
}
