import { observationSeconds } from './observation'
// Compare final operations with identical staffing, funding and territory.
// This isolates the objectives from the cost of building up the company.
import { advance, campaignPlan, createCompany, hire, settle } from '../src/campaign'
import { designateElite, promote, qualify } from '../src/career'
import { fillPositions } from '../src/deployment'
import { factions, type Faction } from '../src/factions'
import { build, installFinder } from '../src/management'
import { campaignRules } from '../src/model'
import { Battle } from '../src/sim'
import { finalRep } from '../src/war'
import { finalMission } from '../src/world'

function simulate(seed: number, side: Faction) {
  const c = createCompany(seed, 'Orna Field Services')
  c.rep = finalRep
  c.funds = 60000
  build(c, 'Quarters')
  build(c, 'Quarters')
  for (let i = 0; i < 3; i++) {
    for (const s of c.pool) hire(c, s.id)
    if (i < 2) for (let j = 0; j < 4; j++) advance(c)
  }
  installFinder(c)
  for (const s of c.team.slice(0, 3)) {
    s.ops = 8
    qualify(s, c.files[s.id], c.day)
    promote(c, s.id)
    if (s.id !== 0) designateElite(c, s.id, c.files[s.id].track)
  }
  c.management.influence = { USA: 0.15, USSR: 0.15, Drevnik: 0.15, [side]: 0.7 }
  c.management.arsenal[side] = 1.3
  c.control = { 0: side, 1: side, 2: side }
  c.victories = 10
  const m = finalMission(c)!
  const plan = structuredClone(
    campaignPlan(c, m, c.team, {
      route: 'Center',
      reserve: 0,
      start: 'Advance',
      deputies: [null, null],
    }),
  )
  const elite = c.team.filter((s) => c.files[s.id].elite).length
  const positions = fillPositions(new Battle(plan, campaignRules), [])
  if (!positions.every((p) => p != null)) throw Error('Incomplete formation')
  plan.field.positions = positions
  const b = new Battle(plan, campaignRules)
  c.battle = { plan, commands: [], tick: 0, rules: campaignRules }
  while (!b.outcome && b.time < observationSeconds) b.step()
  if (!b.outcome) throw Error('Unresolved final operation')
  settle(c, b)
  if ((c.verdict?.winner === side) !== (b.outcome === 'Secured')) throw Error('Incorrect verdict')
  return {
    seed,
    side,
    squad: plan.team.length,
    elite,
    enemies: m.count,
    outcome: b.outcome,
    seconds: Math.round(b.time),
    stage: plan.operation!.stops[b.leg].name,
    fallen: c.fallen.length,
  }
}

const seeds = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [1986, 42822, 889, 205, 792]
for (const seed of seeds) console.table(factions.map((side) => simulate(seed, side)))
