import { observationSeconds } from './observation'
// Follow a fresh company for up to 24 days or its first finale attempt.
// Arguments select the campaign seed and the cash threshold for expanding Quarters.
import {
  advance,
  available,
  bankrupt,
  campaignPlan,
  createCompany,
  equip,
  hire,
  loadCompany,
  offers,
  settle,
} from '../src/campaign'
import { asking, designateElite, negotiate, promote } from '../src/career'
import { fillPositions } from '../src/deployment'
import { issued, kitProblem, repair, roundCount, topUp } from '../src/logistics'
import { build, bunks, installFinder } from '../src/management'
import { campaignRules, ready, type Mission } from '../src/model'
import { Battle } from '../src/sim'
import { share } from '../src/war'
import { finalMission } from '../src/world'

const seed = Number(process.argv[2] ?? 1986)
const expandAt = Number(process.argv[3] ?? 9500)
let c = createCompany(seed, 'Orna Field Services')
const days = []
while (c.day <= 24 && !bankrupt(c) && !c.verdict) {
  if (c.funds > expandAt && c.team.length >= bunks(c) - 1) build(c, 'Quarters')
  for (const p of available(c)) if (c.funds > p.fee + 2250) hire(c, p.id)
  if (c.funds > 5200) installFinder(c)
  for (const p of c.team) {
    const f = c.files[p.id]
    if (!p.plates && c.funds > 4500) equip(c, p.id, -1)
    if (!p.guns.length) equip(c, p.id, 0)
    for (const item of issued(c, p.id)) if (item.condition < 55) repair(c, item.id)
    topUp(c, p.id)
    promote(c, p.id)
    if (f.qualifications[0]) designateElite(c, p.id, f.qualifications[0])
    if (f.contract.due <= p.ops) negotiate(c, p.id, asking(p, f, false))
  }
  const team = c.team.filter(
    (s) => ready(s) && !kitProblem(issued(c, s.id)) && roundCount(issued(c, s.id)) > 5,
  )
  const morning = {
    day: c.day,
    rep: c.rep,
    USA: share(c.management.influence.USA),
    cash: c.funds,
    roster: c.team.length,
    elite: c.team.filter((s) => c.files[s.id].elite).length,
    finder: !!c.management.directionFinder,
    fallen: c.fallen.length,
  }
  if (!team.length || (team.length < 3 && c.team.length > 4)) {
    days.push({ ...morning, order: 'Rest' })
    advance(c)
    continue
  }
  // Prefer low risk. At rank four, accept moderate risk for the chosen client.
  const score = (m: Mission) => (m.client === 'USA' ? (c.rep < 90 ? 1 : 2) : 0) - m.level * 1.3
  const m = finalMission(c) ?? offers(c).sort((a, b) => score(b) - score(a))[0]
  const plan = structuredClone(
    campaignPlan(c, m, team, { route: 'Center', start: 'Advance', reserve: 0, deputies: [null, null] }),
  )
  const positions = fillPositions(new Battle(plan, campaignRules), [])
  if (!positions.every((p) => p != null)) throw Error('Incomplete formation')
  plan.field.positions = positions
  const b = new Battle(plan, campaignRules)
  c.battle = { plan: structuredClone(plan), commands: [], tick: 0, rules: campaignRules }
  while (!b.outcome && b.time < observationSeconds) b.step()
  if (!b.outcome) throw Error('Unresolved contract')
  settle(c, b)
  days.push({ ...morning, order: m.name, client: m.client, deployed: team.length, outcome: b.outcome })
  c = loadCompany(JSON.stringify(c))
  if (m.finale) break
}
console.table(days)
console.log({
  seed,
  expandAt,
  rules: campaignRules,
  day: c.day,
  rep: c.rep,
  cash: c.funds,
  bankrupt: bankrupt(c),
  winner: c.verdict?.winner,
})
