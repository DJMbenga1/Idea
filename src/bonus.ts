import { clock, dealer, type Mission, type Plan } from './model'
import type { Battle } from './sim'
import { captured, fieldReport } from './warfare'

export type BonusKind =
  | 'Everyone home'
  | 'Ahead of schedule'
  | 'Leave it standing'
  | 'Bring one back'
  | 'Cut the head off'
  | 'Small detail'
// A goal the client would like but does not insist on. The contract is won or
// lost without it, and it pays only alongside a win.
export type Bonus = { kind: BonusKind; pay: number; limit?: number }
export type Objective = { kind: BonusKind; met: boolean; pay: number }

// Asking for extra risk pays a quarter of the fee. Asking for care pays a fifth.
const rates: Record<BonusKind, number> = {
  'Everyone home': 0.2,
  'Ahead of schedule': 0.2,
  'Leave it standing': 0.2,
  'Cut the head off': 0.2,
  'Bring one back': 0.25,
  'Small detail': 0.25,
}
// These jobs run to a timetable the squad cannot beat, or have no route at all.
const timetabled = ['Search and rescue', 'Road interception', 'Signal hunt']

function eligible({ task, rescue, level }: Mission): BonusKind[] {
  return [
    'Everyone home',
    'Cut the head off',
    ...(task && !timetabled.includes(task) ? (['Ahead of schedule'] as const) : []),
    ...(task !== 'Demolition raid' ? (['Leave it standing'] as const) : []),
    ...(level && !rescue ? (['Bring one back'] as const) : []),
    ...(level === 1 ? (['Small detail'] as const) : []),
  ]
}

// Larger jobs always carry a goal and about half the routine ones do. The size
// of a small detail follows the published patrol estimate, never the real count.
export function offerBonus(m: Mission, previous?: BonusKind): Bonus | undefined {
  if (m.finale || (m.rescue && !m.task)) return
  const { rng, pick } = dealer(m.seed, m.day, 0x5b0a11)
  if (!m.level && rng() < 0.5) return
  const kind = pick(eligible(m).filter((v) => v !== previous))
  const base = m.pay - m.adjustment
  const pay = 50 * Math.round((base * rates[kind]) / 50)
  if (kind !== 'Small detail') return { kind, pay }
  const patrol = (m.estimate ?? m.count) + Number(!!m.guided)
  return { kind, pay, limit: Math.max(2, Math.ceil(patrol * 0.8)) }
}

export function bonusText({ kind, limit }: Bonus, plan?: Plan) {
  const time = plan?.operation && clock(plan.operation.limit)
  switch (kind) {
    case 'Everyone home':
      return 'Finish with nobody down or captured'
    case 'Ahead of schedule':
      return time ? 'Finish within ' + time : 'Finish before the client’s deadline'
    case 'Leave it standing':
      return 'Knock down no walls or buildings'
    case 'Bring one back':
      return 'Take a prisoner'
    case 'Cut the head off':
      return 'Put the patrol leader out of action'
    case 'Small detail':
      return 'Take ' + limit + ' operators or fewer, reserves included'
  }
}

// Read the result from the finished battle. Nothing during the fight depends on
// it, so a recording plays back the same with or without the goal.
export function judgeBonus(b: Battle): Objective | undefined {
  const { mission, operation, team } = b.plan
  const { bonus } = mission
  if (!bonus) return
  const { kind, pay, limit = 0 } = bonus
  function done() {
    if (b.outcome !== 'Secured') return false
    switch (kind) {
      case 'Everyone home':
        return b.allies.every(
          (u) => u.convoyIndex != null || !(u.down || u.dead || u.lost || captured(b, u)),
        )
      case 'Ahead of schedule':
        return !!operation && b.time <= operation.limit
      case 'Leave it standing':
        // Crates and doors are not walls.
        return !b.collapses.length && b.rubble.every((o) => o.kind === 'wood')
      case 'Bring one back':
        return !!fieldReport(b)?.forces[1].prisoners
      case 'Cut the head off': {
        // Command passes to the next man at once, so look for the original.
        const leader = b.units.find((u) => u.side === 1)
        return !!leader && (leader.down || captured(b, leader))
      }
      case 'Small detail':
        return team.length <= limit
    }
  }
  const met = done()
  return { kind, met, pay: met ? pay : 0 }
}
