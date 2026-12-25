import type { Intelligence } from './deployment'
import { dealer, patrolCap, rate, type Mission } from './model'

// One change to the usual job. Each works through a field that older orders do
// not have, so nothing signed before 0.40.0 plays differently.
export const twists = {
  'Short-handed': {
    pay: -0.15,
    note: 'Part of the patrol is drawing rations. Expect two fewer rifles.',
  },
  'Double shift': { pay: 0.2, note: 'The relief came early. Expect one more rifle.' },
  'Night move': { pay: 0.1, note: 'You leave after dark. The patrol is one man short.' },
  'Bad weather': { pay: 0.05, note: 'Rain or fog for the whole job. It will not lift.' },
  'Flak vests': { pay: 0.2, note: 'Most of the patrol wears body armour. One man fewer.' },
  Marksmen: { pay: 0.15, note: 'Extra rifles with sights. Keep to cover.' },
  'Marked positions': { pay: -0.05, note: 'A shepherd has marked where the patrol sleeps.' },
} as const
export type Twist = keyof typeof twists

// Deal from the budgeted patrol, before local guides or the hidden variation.
// Buying intelligence during the day must never change the job itself.
function eligible(m: Mission, dark: boolean): Twist[] {
  const large = m.level > 0
  return [
    ...(large && m.count >= 5 ? (['Short-handed'] as const) : []),
    ...(m.count < (large ? patrolCap - 1 : 5) ? (['Double shift'] as const) : []),
    ...(!dark && m.count >= 3 ? (['Night move'] as const) : []),
    'Bad weather',
    ...(large && m.count >= 4 ? (['Flak vests', 'Marksmen'] as const) : []),
    'Marked positions',
  ]
}
export function dealTwist(m: Mission, dark: boolean, used: (Twist | undefined)[]) {
  // The first days teach the ordinary job. An agreed second day stays as agreed.
  if (m.day < 3 || m.finale || m.stage === 2 || (m.rescue && !m.task)) return
  const { rng, pick } = dealer(m.seed, m.day, 0x74a15c)
  if (rng() >= 0.45) return
  return pick(eligible(m, dark).filter((t) => !used.includes(t)))
}

// The shepherd's map counts as one more independent report on the survey.
export const markedPositions = (m: Mission, intel: Intelligence) =>
  (m.twist === 'Marked positions' ? Math.min(2, intel + 1) : intel) as Intelligence

const change: Partial<Record<Twist, number>> = {
  'Short-handed': -2,
  'Double shift': 1,
  'Night move': -1,
  'Flak vests': -1,
}
// Move the real patrol and the published estimate together. The printed range
// must stay true whichever way the hidden variation went.
export function applyTwist(m: Mission, twist: Twist | undefined, standing: number): Mission {
  if (!twist) return m
  const guide = Number(!!m.guided)
  const floor = m.level ? 3 - guide : 2
  const sized = (n: number) => Math.min(patrolCap - guide, Math.max(floor, n + (change[twist] ?? 0)))
  const base = 100 * Math.round(((m.pay - m.adjustment) * (1 + twists[twist].pay)) / 100)
  const adjustment = (base * rate(standing)) / 100
  return {
    ...m,
    twist,
    count: sized(m.count),
    ...(m.estimate ? { estimate: sized(m.estimate) } : {}),
    adjustment,
    pay: base + adjustment,
  }
}
