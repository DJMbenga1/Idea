// Start with a funded company and ordinary recruits. No assigned relationships,
// scripted casualties, alterations to ratings or intervention during a battle.
import assert from 'node:assert/strict'
import { advance, campaignPlan, createCompany, hire, loadCompany, offers, settle } from '../src/campaign'
import { issued, kitProblem } from '../src/logistics'
import { grudge, ties, together } from '../src/loyalties'
import { last, ready } from '../src/model'
import { Battle, hz, resume } from '../src/sim'
import { motives } from '../src/resolve'

const rules = '0.23.0'
let c = createCompany(1987)
c.funds = 300000
for (const id of [2, 3, 4]) hire(c, id)
for (let i = 0; i < 14; i++) advance(c)
assert(together(c, c.team[2], 3))
const decisions = (b: Battle) =>
  b.allies.flatMap((u) =>
    (u.reflection?.events ?? [])
      .filter((e) => motives.some((kind) => kind === e.kind))
      .map((e) => ({ soldier: last(u.s), ...e })),
  )
for (const name of ['Nightjar', 'Static Line', 'Crosswind', 'Black Water']) {
  const team = c.team.filter((s) => ready(s) && !kitProblem(issued(c, s.id))).slice(0, 4)
  if (name === 'Black Water') {
    // Branch at the briefing. Change the route with Petric in charge, then
    // return to the same company for Voss's original deployment.
    const petric = team.find((s) => s.id === 3)!
    const squad = [petric, ...team.filter((s) => s !== petric)]
    for (const route of ['North', 'South'] as const) {
      const draft = structuredClone(
        campaignPlan(c, offers(c)[0], squad, { start: 'Advance', route, reserve: 0 }, rules),
      )
      const alt = new Battle(draft, rules)
      while (!alt.outcome && alt.time < 19.5) alt.step()
      const hayes = alt.allies.find((u) => u.s.id === 1)!
      const refusal = decisions(alt).find((e) => e.kind === 'Refused order' && e.soldier === 'Hayes')
      console.log('Petric', route, refusal?.detail ?? 'No refusal')
      if (route === 'North') assert(!refusal)
      else {
        assert.equal(refusal?.peer, 3)
        assert.equal(refusal.time, 18.7)
        assert.equal(alt.mode(hayes), 'Hold')
        const record = { plan: draft, rules, commands: [], tick: alt.tick }
        const replay = resume(JSON.parse(JSON.stringify(record)), false)
        assert.deepEqual(decisions(replay), decisions(alt))
      }
    }
  }
  const plan = structuredClone(
    campaignPlan(c, offers(c)[0], team, { start: 'Advance', route: 'Center', reserve: 0 }, rules),
  )
  assert.equal(plan.mission.name, name)
  c.battle = { plan, rules, commands: [], tick: 0 }
  const b = new Battle(plan, rules)
  while (!b.outcome && b.tick < hz * b.duration) b.step()
  assert(b.outcome)
  const events = decisions(b)
  settle(c, b)
  console.log(name, b.outcome)
  console.table(events)
  if (name === 'Crosswind') {
    const hayes = c.team.find((s) => s.id === 1)!
    assert.equal(grudge(c, hayes, 3)?.cause, 'Broken cover')
    assert.equal(ties(c, hayes)?.contest?.peer, 0)
  }
  if (name === 'Black Water') {
    const find = (soldier: string, kind: string, peer: number) =>
      events.find((e) => e.soldier === soldier && e.kind === kind && e.peer === peer)
    assert.match(find('Hayes', 'Grudge', 3)!.detail, /Broken cover · Crosswind.+-9 → -13/)
    assert.match(find('Cole', 'Clique', 3)!.detail, /5 → 9/)
    assert.match(find('Hayes', 'Rivalry', 0)!.detail, /Advance priority \+13/)
    const replay = resume(JSON.parse(JSON.stringify(c.reports[0].record)), false)
    assert.equal(replay.outcome, b.outcome)
    assert.deepEqual(decisions(replay), events)
  }
  advance(c)
  advance(c)
  c = loadCompany(JSON.stringify(c))
}
