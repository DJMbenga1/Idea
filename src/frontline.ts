import { groups } from './factions'
import { inObjective } from './routeBattle'
import type { Company } from './campaign'
import { cash, date, type Mission } from './model'
import type { Battle } from './sim'

// Only the latest operation in this district matters. Take a copy at briefing
// so releases, changes of control and the campaign clock cannot rewrite a tape.
export interface Front {
  day: number
  posture: 'Regrouping' | 'Entrenched' | 'Patrolling'
  reliefAt: number
  reason: string
  closedThrough?: number
}
export interface Aftermath {
  closedThrough?: number
  cause?: string
  operatorId?: number
  clearedBy?: string
  bonus?: number
}
const recoveryDays = 3
export const clearancePay = 300

function latest(c: Company, map: number) {
  return c.reports.find((r) => !r.record.plan.mission.rescue && r.record.plan.mission.map === map)
}
export function roadClosure(c: Company, map: number) {
  const end = latest(c, map)?.aftermath?.closedThrough
  return end != null && c.day <= end ? end : undefined
}
export function briefFront(c: Company, m: Mission): Mission {
  if (m.rescue) return m
  const r = latest(c, m.map)
  if (!r?.field || c.day <= r.day || c.day - r.day > recoveryDays) return m
  const old = r.record.plan
  const patrol = r.field.forces[1]
  const same = old.mission.enemy === m.enemy
  const held = same && c.prisoners?.some((p) => p.army === m.enemy && p.since === r.day)
  const losses = same && patrol.deployed > 0 && patrol.down * 2 >= patrol.deployed
  const withdrew = same && r.field.retreat?.side === 1
  const regroup = held || losses || withdrew
  const entrenched = !!c.control[m.map] && c.control[m.map] === groups[m.enemy].backer
  const front: Front = {
    day: r.day,
    posture: regroup ? 'Regrouping' : entrenched ? 'Entrenched' : 'Patrolling',
    reliefAt: regroup ? 20 : entrenched ? 8 : 14,
    reason: withdrew
      ? 'Patrol withdrew'
      : losses
        ? 'Heavy patrol losses'
        : held
          ? 'Patrol member in custody'
          : entrenched
            ? 'Sector under enemy control'
            : 'Recent fighting',
    closedThrough: roadClosure(c, m.map),
  }
  // A returning garrison covers the approach used against it last time.
  return { ...m, front, patrol: same && front.posture === 'Entrenched' ? old.route : m.patrol }
}

export function clearanceTeam(b: Battle) {
  if (!b.plan.mission.front?.closedThrough) return
  const able = b.allies.filter(
    (u) => !u.down && !u.reserve && !u.dead && !u.lost && u.convoyIndex == null,
  )
  return able.find((u) => inObjective(b, u)) ?? able.find((u) => b.plan.engineers?.includes(u.s.id))
}

export function aftermath(b: Battle): Aftermath | undefined {
  if (!b.war || b.plan.adversary || b.plan.mission.rescue) return
  const { front, day } = b.plan.mission
  if (front?.closedThrough) {
    const operator = clearanceTeam(b)
    if (b.outcome === 'Secured' && operator)
      return { operatorId: operator.s.id, clearedBy: operator.s.name, bonus: clearancePay }
    // A failed return trip cannot extend the original closure indefinitely.
    return { closedThrough: front.closedThrough, cause: 'Clearance incomplete' }
  }
  const cause =
    b.outcome === 'Timed out'
      ? 'Unresolved fighting'
      : !b.plan.operation && b.war.phases.length > 1
        ? 'Objective shifted'
        : b.collapses.some((e) => e.cause === 'Support')
          ? 'Structural collapse'
          : undefined
  if (cause) return { closedThrough: day + recoveryDays, cause }
}

export function roadReport(a?: Aftermath) {
  if (a?.clearedBy) return a.clearedBy + ' reopened the road · ' + cash(a.bonus!) + ' earned.'
  if (a?.closedThrough) return a.cause + ' · Road closed through ' + date(a.closedThrough) + '.'
  return ''
}
