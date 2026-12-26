import { finalCap, patrolCap, type Mission } from './model'

export const factions = ['USA', 'Drevnik', 'USSR'] as const
export type Faction = (typeof factions)[number]
export type Foreign = Exclude<Faction, 'Drevnik'>
export type Balance = Record<Faction, number>
export const clients = { USA: 'U.S. liaison', USSR: 'Soviet liaison', Drevnik: 'Drevnik government' }

// A signed plan names the unit in the field. Its sponsor handles prices and
// checkpoint control. The last two keys keep pre-proxy recordings playable.
export const groups = {
  Northstar: { label: 'Northstar · US-backed PMC', backer: 'USA' },
  Vympel: { label: 'Vympel · USSR-backed PMC', backer: 'USSR' },
  'Home Guard': { label: 'Home Guard · US-backed militia', backer: 'USA' },
  'Workers’ Front': { label: 'Workers’ Front · USSR-backed militia', backer: 'USSR' },
  'Civil Guard': { label: 'Civil Guard · government militia', backer: 'Drevnik' },
  'Red Hand': { label: 'Red Hand · terrorist cell', backer: undefined },
  'Free Orna': { label: 'Free Orna · anti-government militia', backer: undefined },
  USA: { label: 'U.S. Army', backer: 'USA' },
  USSR: { label: 'Soviet Army', backer: 'USSR' },
} as const
export type Opponent = keyof typeof groups
export const targets = {
  USA: ['Workers’ Front', 'Vympel', 'Civil Guard'],
  USSR: ['Home Guard', 'Northstar', 'Civil Guard'],
  Drevnik: ['Vympel', 'Northstar', 'Red Hand', 'Free Orna', 'Workers’ Front', 'Home Guard'],
} as const

// The opening day only. Later boards draw from the company's own seed.
export function opposition(client: Faction, day: number, level: number): Opponent {
  const pool = targets[client]
  return pool[(day - 1 + level) % pool.length]
}

export function initialInfluence(work?: Balance): Balance {
  // Earlier saves have job counts but may no longer have their field reports.
  const { USA = 0, USSR = 0, Drevnik = 0 } = work ?? {}
  const total = 9 + USA + USSR + Drevnik
  return { USA: (3 + USA) / total, USSR: (3 + USSR) / total, Drevnik: (3 + Drevnik) / total }
}

// Use the same lead for the header and the quartermaster. A close race
// keeps all three supply networks on ordinary terms.
export function influenceLead(balance: Balance) {
  const [leader, next] = [...factions].sort((a, b) => balance[b] - balance[a])
  const gap = balance[leader] - balance[next]
  return gap < 0.025 ? undefined : { leader, gap }
}

// A routine two-person patrol for $2,400 earns 0.115 before kills. A large
// contract may cross several thresholds. Keep the raw weight for permanent
// access and apply diminishing returns only to the three-way influence bar.
export const arsenalThresholds = [0.14, 0.34, 0.62, 1] as const
// Summing fractional fees can put an exact unlock a few ulps below its threshold.
export const arsenalTier = (score: number) => arsenalThresholds.filter((t) => score >= t - 1e-9).length
export function jobWeight(m: Mission, income: number, kills: number) {
  if (income <= 0) return 0
  const completion = m.rescue ? income / m.pay : 1
  const size = 0.005 * Math.max(0, m.count - 2)
  return completion * (0.075 + 0.04 * m.level + size + 0.015 * kills) + income / 60000
}

export function creditJob(balance: Balance, m: Mission, income: number, kills: number) {
  const weight = jobWeight(m, income, kills)
  if (!weight) return 0
  const shift = 1 - Math.exp(-weight)
  for (const side of factions) balance[side] += ((side === m.client ? 1 : 0) - balance[side]) * shift
  return weight
}

// Freeze resistance in the offer before intelligence and deployment. Neither
// changing allegiance nor loading a replay can reroll an existing encounter.
export function resistance(m: Mission, balance: Balance): Mission {
  const side = groups[m.enemy].backer
  if (!side) return m
  const gap = Math.max(...factions.map((f) => balance[f])) - balance[side]
  if (gap <= 0) return m
  const wave = gap >= 0.6 ? 2 : gap >= 0.3 ? 1 : 0
  // Two more rifles would double a routine patrol and make its printed risk a lie.
  const extra = m.level ? wave : Math.min(1, wave)
  // Final operations are already reduced by every friendly district.
  const cap = Math.max(m.count, m.finale ? finalCap : patrolCap)
  return { ...m, resistance: gap, count: Math.min(cap, m.count + extra) }
}
