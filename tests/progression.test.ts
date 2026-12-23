import assert from 'node:assert/strict'
import test from 'node:test'
import { rating } from '../src/attributes'
import {
  advance,
  campaignPlan,
  createCompany,
  hire,
  loadCompany,
  offers,
  settle,
  type Company,
} from '../src/campaign'
import { designateElite, eliteCoaching, promote } from '../src/career'
import { surveyIntel } from '../src/deployment'
import { factions, type Faction } from '../src/factions'
import { lifeline } from '../src/lifeline'
import { build, bunks, finderCost, installFinder } from '../src/management'
import { campaignRules, type Mission } from '../src/model'
import { forecastLesson } from '../src/school'
import { chapters } from '../src/serviceBook'
import { Battle, resume, type Outcome } from '../src/sim'
import { finalRep, finalist, forecastWin, progressAt, share } from '../src/war'
import { finalMission } from '../src/world'

const reload = (c: Company) => loadCompany(JSON.stringify(c))
const orders = { start: 'Advance', reserve: 0, route: 'Center' } as const
function sign(c: Company, m: Mission, reserve = 0) {
  const plan = campaignPlan(c, m, c.team, { ...orders, reserve })
  c.battle = { plan: structuredClone(plan), commands: [], rules: campaignRules, tick: 0 }
  return new Battle(plan, campaignRules)
}

function resolve(c: Company, m: Mission, outcome: Outcome = 'Secured', reserve = 0) {
  const b = sign(c, m, reserve)
  if (m.rescue && outcome === 'Secured') for (const u of b.crew) u.evacuatedAt = 1
  b.finish(outcome)
  settle(c, b)
  return b
}

function supported(side: Faction) {
  const c = createCompany(113)
  c.rep = finalRep
  c.management.influence = { USA: 0.1, Drevnik: 0.1, USSR: 0.1, [side]: 0.8 }
  return c
}

test('only a commissioned win decides the war, with one distinct signed route for each client', () => {
  const objectives = new Set()
  for (const side of factions) {
    let c = createCompany(898)
    // Play through the live posting rotation, including both days of commitments.
    for (let i = 0; i < 18 && !finalist(c); i++) {
      const m = offers(c).find((m) => m.client === side)!
      const before = progressAt(c, side)
      const forecast = forecastWin(c, m)
      assert.deepEqual(progressAt(c, side), before)
      resolve(c, m)
      const { after } = c.reports[0].campaign!
      assert.deepEqual(c.reports[0].campaign!.before, before)
      assert.ok(after.influence >= forecast.influence)
      assert.equal(after.rep, before.rep + forecast.rep)
      assert.equal(after.held, forecast.held)
      assert.equal(c.verdict, undefined)
      if (c.world.commitment) assert.equal(finalMission(c), undefined)
      if (!c.world.commitment) advance(c)
    }
    assert.equal(finalist(c), side)
    assert.equal(offers(c).length, 4)
    const m = finalMission(c)!
    assert.equal(m.client, side)
    assert.ok(!offers(c).some((o) => o.seed === m.seed))
    assert.deepEqual(finalMission(reload(c)), m)
    const initial = sign(c, m)
    objectives.add(initial.plan.operation!.task)
    assert.equal(initial.plan.operation!.stops.length, 3)
    c = reload(c)
    const b = resume(c.battle!, false)
    assert.ok(b.plan.mission.finale)
    b.finish('Secured')
    settle(c, b)
    const result = c.verdict!
    assert.equal(result.winner, side)
    assert.equal(result.operation, m.name)
    assert.ok(result.veterans.length)
    assert.equal(finalMission(c), undefined)
    const saved = JSON.stringify(result)
    const day = c.day
    settle(c, b)
    assert.equal(c.day, day)
    c = reload(c)
    resolve(
      c,
      offers(c).find((o) => o.client !== side)!,
    )
    c.reports = []
    c.team[0].name = 'Renamed'
    assert.equal(JSON.stringify(reload(c).verdict), saved)
    assert.equal(finalMission(c), undefined)
  }
  assert.equal(objectives.size, 3)
})

test('influence, two-day obligations and rank gate the finale, and a failed attempt can be recovered', () => {
  const c = supported('USA')
  c.management.influence = { USA: 0.49999, Drevnik: 0.25, USSR: 0.25001 }
  assert.equal(share(0.49999), '49%')
  assert.equal(finalMission(c), undefined)
  c.management.influence = { USA: 0.5, Drevnik: 0.25, USSR: 0.25 }
  const first = finalMission(c)!
  assert.equal(first.client, 'USA')
  c.world.commitment = { due: c.day, map: 0, task: 'Convoy escort', client: 'USA', name: 'Return' }
  assert.equal(finalMission(c), undefined)
  delete c.world.commitment
  resolve(c, first, 'Withdrawn')
  assert.equal(c.verdict, undefined)
  assert.equal(c.rep, finalRep - 4)
  assert.equal(finalMission(c), undefined)
  resolve(
    c,
    offers(c).find((m) => m.client === 'USA')!,
  )
  if (c.world.commitment) resolve(c, offers(c)[0])
  assert.equal(finalist(c), 'USA')
  for (let i = 0; i < 8 && finalist(c) !== 'USSR'; i++) {
    resolve(
      c,
      offers(c).find((m) => m.client === 'USSR')!,
    )
  }
  assert.equal(finalist(c), 'USSR')
  assert.equal(c.verdict, undefined)
})

test('each friendly district removes one opponent without rerolling the patrol or changing the fee', () => {
  for (const side of factions) {
    const c = supported(side)
    const m = finalMission(c)!
    for (let i = 0; i < 4; i++) {
      c.control[i] = side
      const next = finalMission(c)!
      assert.equal(next.count, m.count - i - 1)
      assert.equal(next.pay, m.pay)
      assert.equal(next.patrol, m.patrol)
    }
  }
})

test('rescue progress records the paid fraction and a failed job cannot move influence or unlock kit', () => {
  const c = createCompany(1)
  const m = lifeline(c.day, c.seed)
  const full = forecastWin(c, m)
  const b = sign(c, m)
  b.crew[0].evacuatedAt = 1
  b.finish('Partial rescue')
  settle(c, b)
  const { before, after } = c.reports[0].campaign!
  assert.ok(after.influence > before.influence && after.influence < full.influence)
  assert.equal(after.rep, before.rep)
  assert.equal(after.held, before.held)
  resolve(c, offers(c)[0], 'Defeated')
  const loss = c.reports[0].campaign!
  assert.equal(loss.after.influence, loss.before.influence)
  assert.equal(loss.after.tier, loss.before.tier)
  assert.deepEqual(reload(c).reports[1].campaign, { before, after })
})

test('letters follow actual field service. One elite specialty improves combat grades and teaching', () => {
  const c = createCompany(19)
  const [s, pupil] = c.team
  const f = c.files[s.id]
  const letters = (id: number) => c.files[id].events.filter((e) => e.title.startsWith('Field letter'))
  resolve(c, offers(c)[0], 'Secured', 1)
  assert.equal(letters(0).length, 1)
  assert.equal(letters(1).length, 0)
  assert.match(letters(0)[0].detail, /map case/)
  while (s.ops < 3) resolve(c, offers(c)[0])
  assert.equal(letters(0).length, 2)
  assert.equal(f.qualifications[0], 'Commander')
  promote(c, s.id)
  designateElite(c, s.id, 'Commander')
  assert.equal(f.elite, undefined)
  while (s.ops < 6) resolve(c, offers(c)[0])
  designateElite(c, s.id, 'Gunner')
  assert.equal(f.elite, undefined)
  const grade = rating(s, 'Decisions')
  s.fitness = 100
  pupil.fitness = 100
  pupil.skills!.Medical = 9
  const course = { drill: 'First aid', pace: 'Standard', mentor: s.id } as const
  const base = forecastLesson(c, pupil, course)
  assert.equal(base.reason, '')
  assert.equal(base.availability, '')
  s.days = 1
  designateElite(c, s.id, 'Commander')
  assert.equal(f.elite, undefined)
  s.days = 0
  designateElite(c, s.id, 'Commander')
  designateElite(c, s.id, 'Commander')
  assert.equal(reload(c).files[s.id].elite, 'Commander')
  assert.equal(rating(s, 'Decisions'), grade + 1)
  assert.equal(forecastLesson(c, pupil, course).bonus, base.bonus + eliteCoaching)
  assert.equal(f.events.filter((e) => e.title === 'Elite Commander').length, 1)
  assert.match(chapters(f, s)[0].text, /Elite Commander/)
  assert.equal(letters(0).length, 2)
})

test('quarters unlock field strength, and the direction finder needs two starting radios and is bought once', () => {
  const c = createCompany(48)
  installFinder(c)
  assert.equal(c.management.directionFinder, undefined)
  c.rep = 60
  const cash = c.funds
  installFinder(c)
  installFinder(c)
  assert.equal(c.funds, cash - finderCost)
  const equipped = campaignPlan(c, offers(c)[0], c.team, orders)
  assert.equal(surveyIntel(equipped), 0)
  assert.equal(surveyIntel(equipped, false, false, reload(c).management.directionFinder), 1)
  assert.equal(surveyIntel(equipped, false, true, true), 2)
  assert.equal(surveyIntel(equipped, true, false, true), 2)
  assert.equal(surveyIntel({ ...equipped, reserve: 1 }, false, false, true), 0)
  c.funds = 1e6
  build(c, 'Quarters')
  assert.equal(bunks(c), 10)
  build(c, 'Quarters')
  assert.equal(bunks(c), 12)
  for (let i = 0; i < 4; i++) {
    for (const s of c.pool) hire(c, s.id)
    for (let j = 0; j < 4; j++) advance(c)
  }
  assert.equal(c.team.length, 12)
  assert.equal(sign(c, offers(c)[0]).allies.filter((u) => u.convoyIndex == null).length, 12)
})

test('projected rewards cannot reveal hidden patrol rolls or mutate standing and paid access', () => {
  const c = createCompany(19)
  const m = offers(c).find((m) => m.level === 2)!
  const saved = JSON.stringify(c)
  const low = forecastWin(c, { ...m, count: m.estimate! - 1 })
  const high = forecastWin(c, { ...m, count: m.estimate! + 1 })
  assert.deepEqual(low, high)
  assert.equal(JSON.stringify(c), saved)
  resolve(c, m)
  assert.ok(c.management.arsenal[m.client] >= low.arsenal)
  assert.ok(low.unlocks.length)
  const archive = JSON.stringify(c.reports[0].campaign)
  advance(c)
  assert.equal(JSON.stringify(c.reports[0].campaign), archive)
})

test('an ordinary win after eligibility, an unsigned battle and a rested company cannot conclude the war', () => {
  const c = supported('Drevnik')
  advance(c)
  resolve(
    c,
    offers(c).find((m) => m.client === 'Drevnik')!,
  )
  if (c.world.commitment) resolve(c, offers(c)[0])
  assert.equal(c.verdict, undefined)
  const m = finalMission(c)!
  const b = sign(c, m)
  b.finish('Secured')
  delete c.battle
  settle(c, b)
  assert.equal(c.verdict, undefined)
})
