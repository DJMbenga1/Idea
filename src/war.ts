import type { Company } from './campaign'
import { arsenalThresholds, arsenalTier, creditJob, factions, type Faction } from './factions'
import { factionGear, spec } from './logistics'
import { maxRank, rank, rankStep, type Mission } from './model'
import { orders } from './operations'
import { minimumStrength, sourceFor } from './shortwave'

export const finalOrders = {
  USA: {
    name: 'Negative Space',
    map: 2,
    task: 'Recovery',
    aim: 'Give the Home Guard control of the mountain passes.',
    story:
      'A camera plane caught the last Soviet supply column crossing the ridge. Get the film to our liaison car. With proof on the table, the Home Guard can force a withdrawal.',
    ending:
      'The photographs ran in every morning paper. Moscow recalled its advisers. The Home Guard signed a defence pact with Washington and took charge of the passes.',
  },
  Drevnik: {
    name: 'Open Session',
    map: 0,
    task: 'VIP protection',
    aim: 'Put the roads back under civilian rule.',
    story:
      'Both militias have agreed to disarm if the Interior Minister reaches the district council before the vote. Get the minister through. Keep your field leader on his feet.',
    ending:
      'The minister read the agreement into the record. Parliament refused both foreign garrisons. The first civilian bus crossed the Orna without an escort.',
  },
  USSR: {
    name: 'Iron Schedule',
    map: 1,
    task: 'Convoy escort',
    aim: 'Put the rail network in the hands of the Workers’ Front.',
    story:
      'The last fuel trucks are waiting for an escort. Get them through to the railway. The Workers’ Front can reopen the line and bring the capital to terms.',
    ending:
      'The first fuel train left Lesna at dawn. The Workers’ Front formed a government and granted Moscow exclusive access to the line. Northstar pulled out that night.',
  },
} as const

export const finalRep = (maxRank - 1) * rankStep
// Routine work keeps a company alive. Dangerous work is what makes its name.
export const reputationGain = (m: Mission) => [8, 15, 24][m.level]
export const territorial = (m: Mission) => !m.rescue && (!m.task || orders[m.task].territorial)
const mandate = 0.5
// Never display 50% for a share just below the threshold.
export const share = (n: number) => Math.floor(n * 100) + '%'
export const held = (c: Company, side: Faction) =>
  c.world.regions.filter((_, i) => c.control[i] === side).length

export function finalist(c: Company) {
  if (c.verdict || c.rep < finalRep || c.world.commitment) return
  const sides = factions.filter((side) => c.management.influence[side] >= mandate)
  return sides.length === 1 ? sides[0] : undefined
}

export function gearNames(side: Faction, before: number, after: number) {
  return factionGear[side].slice(before, after).map((p) => spec(p).name)
}

// Percentage of the current supply tier, matching the Armory segments.
export function gearProgress(score: number) {
  const tier = arsenalTier(score)
  const start = arsenalThresholds[tier - 1] ?? 0
  const target = arsenalThresholds[tier]
  return target ? share(Math.max(0, (score - start) / (target - start))) : '100%'
}

export function progressAt(c: Company, side: Faction) {
  return {
    influence: c.management.influence[side],
    tier: arsenalTier(c.management.arsenal[side]),
    arsenal: c.management.arsenal[side],
    rep: c.rep,
    held: held(c, side),
  }
}

export type WarProgress = ReturnType<typeof progressAt>

export function nextRank(rep: number) {
  if (rep >= finalRep) return 'Rank 5'
  const n = rank(rep)
  return n * rankStep - rep + ' rep to rank ' + (n + 1)
}

// Full success, zero kills. Use the bottom of the public patrol range
// until the player has identified the actual strength on Shortwave.
export function forecastWin(c: Company, m: Mission) {
  const projection = { ...c.management.influence }
  const count = minimumStrength(m, sourceFor(c, m))
  const weight = creditJob(projection, { ...m, count }, m.pay, 0)
  const arsenal = c.management.arsenal[m.client] + weight
  const tier = arsenalTier(arsenal)
  const before = progressAt(c, m.client)
  const changesControl = territorial(m)
  return {
    influence: projection[m.client],
    rep: reputationGain(m),
    arsenal,
    unlocks: gearNames(m.client, before.tier, tier),
    territorial: changesControl,
    held: before.held + Number(changesControl && c.control[m.map] !== m.client),
  }
}

// Record the ceasefire at the end of the operation, before overnight
// movements. The free-play company and rolling report archive can change.
export function verdict(c: Company, m: Mission) {
  const veterans = [...c.team, ...(c.captives ?? []).map((v) => v.soldier), ...(c.retired ?? [])]
  return {
    day: c.day,
    winner: m.client,
    operation: m.name,
    company: c.companyName,
    wins: c.victories,
    influence: c.management.influence[m.client],
    districts: held(c, m.client),
    displaced: c.world.regions.reduce((sum, r) => sum + r.displaced, 0),
    fallen: c.fallen.map((s) => ({ id: s.id, name: s.name })),
    paid: { ...c.management.work },
    veterans: veterans
      .filter((s) => s.ops)
      .sort((a, b) => b.ops - a.ops)
      .map((s) => ({
        id: s.id,
        name: s.name,
        ops: s.ops,
        elite: c.files[s.id].elite,
        status: c.retired?.includes(s) ? 'Retired' : !c.team.includes(s) ? 'POW' : undefined,
      })),
  }
}
export type Verdict = ReturnType<typeof verdict>
