import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createCompany,
  loadCompany,
  advance,
  settle,
  offers,
  payroll,
  hire,
  projection,
  type Company,
} from '../src/campaign'
import { Battle, type Outcome } from '../src/sim'
import { type Faction, type Mission } from '../src/model'
import {
  active,
  agreement,
  build,
  bunks,
  employ,
  finance,
  insured,
  openCase,
  options,
  reply,
  scout,
  stored,
  storage,
  type Kind,
} from '../src/management'
import { asking } from '../src/career'
import { forecastLesson, schedule, timetable } from '../src/school'
import { listings, purchase } from '../src/market'
import { addAsset } from '../src/logistics'

function play(
  c: Company,
  client: Faction,
  outcome: Outcome = 'Secured',
  level = 0,
  reserve = 0,
  injury = false,
) {
  const mission: Mission = { ...offers(c).find((m) => m.client === client)!, level }
  const b = new Battle({
    team: structuredClone(c.team),
    start: 'Balanced',
    reserve,
    route: 'Center',
    mission,
  })
  c.battle = { plan: b.plan, tick: 0, commands: [] }
  if (injury) {
    b.allies[0].injury = 'arm'
    b.allies[0].down = true
    b.allies[0].wounds.push({
      part: 'arm',
      limb: 'left arm',
      severity: 1.2,
      time: 1,
      bleed: 0.1,
      angle: 0,
      blunt: false,
      dressed: true,
    })
  }
  b.finish(outcome)
  settle(c, b)
  return b
}
function choose(c: Company, kind: Kind, key: string, id?: number, amount?: number) {
  const m = openCase(c, kind, id)
  assert.ok(m?.dispatch, 'Missing ' + kind)
  reply(c, m.dispatch.serial, key, amount)
  assert.ok(!active(m), key + ' should close the case')
  return m
}
test('Only paid campaign work moves the balance. Both directions persist independently of standing.', () => {
  const c = createCompany(27)
  const battle = play(c, 'USA')
  settle(c, battle)
  play(c, 'USSR', 'Withdrawn')
  advance(c)
  assert.deepEqual(c.management.work, { USA: 1, USSR: 0, Vardania: 0 })
  play(c, 'USSR')
  assert.deepEqual(c.management.work, { USA: 1, USSR: 1, Vardania: 0 })
  assert.notEqual(c.standing.USA, c.standing.USSR)
  assert.deepEqual(loadCompany(JSON.stringify(c)).management, c.management)
  const old = loadCompany(JSON.stringify({ ...c, management: undefined }))
  assert.deepEqual(old.management.work, c.management.work)
  assert.equal(old.funds, c.funds)
  assert.equal(old.files[1].tours.length, 3)
})
test('An exclusive retainer is optional and the clawback happens once on switching sides', () => {
  const c = createCompany(14)
  play(c, 'USSR')
  play(c, 'USSR')
  const before = c.funds
  const m = choose(c, 'exclusive', 'pact')
  reply(c, m.dispatch!.serial, 'pact')
  assert.equal(c.funds, before + 800)
  assert.equal(c.management.retainer?.client, 'USSR')
  play(c, 'USA')
  assert.equal(c.management.retainer, undefined)
  assert.equal(c.reports[0].cost, 1200)
  assert.deepEqual(c.management.work, { USA: 1, USSR: 2, Vardania: 0 })
  assert.equal(c.ledger.filter((v) => v.text.includes('clawback')).length, 1)
})
test('Hayes pay dispute uses existing day rates and the Voss relationship', () => {
  const c = createCompany(2)
  const s = c.team[1],
    old = s.pay
  assert.equal(options(c, openCase(c, 'pay', 1)!).length, 4)
  choose(c, 'pay', 'offer', 1, asking(s, c.files[1], false))
  assert.ok(s.pay > old)
  assert.equal(c.team[0].morale, 88)
  advance(c)
  assert.ok(openCase(c, 'parity', 0))
  const d = createCompany(2)
  choose(d, 'pay', 'promote', 1)
  assert.equal(d.team[1].pay, old + 20)
  assert.ok(d.management.terms[1].billet)
  advance(d)
  const before = d.team[0].bonds![1]
  choose(d, 'rival', 'back', 0)
  assert.equal(d.team[0].bonds![1], before - 15)
})
test('Promised review survives a reload. Neglect spreads before the deadline.', () => {
  let c = createCompany(5)
  const l = c.management.terms[1].loyalty
  choose(c, 'pay', 'promise', 1)
  c = loadCompany(JSON.stringify(c))
  for (let i = 0; i < 7; i++) advance(c)
  choose(c, 'review', 'refuse', 1)
  assert.equal(c.management.terms[1].loyalty, l - 24)
  advance(c)
  assert.ok(openCase(c, 'retention', 1))
  const d = createCompany(5)
  advance(d)
  const morale = d.team[0].morale
  advance(d)
  assert.ok(d.team[0].morale < morale)
  advance(d)
  assert.ok(!openCase(d, 'pay', 1))
})
test('Field allowances exclude reserves and distinguish failure from victory', () => {
  const c = createCompany(8)
  for (const s of c.team) agreement(c, s.id, 14, 100, 50)
  play(c, 'USA', 'Secured', 2, 1)
  assert.equal(c.reports[0].cost, 150)
  play(c, 'USSR', 'Defeated', 2)
  assert.equal(c.reports[0].cost, 100)
  c.funds = 50000
  while (c.day < 15) advance(c)
  assert.equal(c.management.terms[1].expires, 0)
  assert.equal(c.management.terms[1].bonus, 0)
  assert.equal(c.team[1].pay, 145)
})
test('Insurance, a doctor and an infirmary shorten treatment without erasing impairment', () => {
  const c = createCompany()
  finance(c, 'insure')
  employ(c, 'Doctor')
  build(c, 'Infirmary')
  play(c, 'USA', 'Secured', 0, 0, true)
  assert.equal(c.reports[0].cost, 225 - Math.round(0.7 * 225))
  const before = c.funds
  choose(c, 'treatment', 'refer', 0)
  assert.equal(before - c.funds, 90)
  assert.equal(c.team[0].days, 0)
  assert.equal(c.files[0].scars[0].penalty, 'Coordination')
})
test('Rota controls real field school, individual progress and charges', () => {
  const c = createCompany(88)
  const p = c.team[0],
    q = c.team[1],
    wages = payroll(c)
  const course = { drill: 'First aid', pace: 'Light' } as const
  const points = forecastLesson(c, p, course).points
  schedule(c, p.id, course)
  q.training = true
  for (const s of c.team) c.management.terms[s.id].schedule[0] = false
  assert.equal(payroll(c), wages)
  advance(c)
  assert.equal(q.progress, 0)
  assert.equal(payroll(c), wages + 65)
  employ(c, 'Trainer')
  build(c, 'Range')
  assert.equal(timetable(c)[0].points, points + 10)
  advance(c)
  assert.ok(q.progress > 25)
})
test('Agency leads become regular operators, barracks and depot upgrades affect capacity', () => {
  const c = createCompany(42)
  c.rep = 100
  c.funds = 50000
  employ(c, 'Recruiter')
  const cash = c.funds
  scout(c, 0)
  scout(c, 0)
  assert.equal(c.funds, cash - 90)
  const p = c.pool[0]
  hire(c, p.id)
  assert.ok(c.management.terms[p.id])
  assert.ok(c.stores.items.some((i) => i.holder === p.id))
  build(c, 'Quarters')
  assert.equal(bunks(c), 10)
  while (stored(c) < storage(c)) addAsset(c, 'Dressing', 'Test')
  const key = listings(c, 0).find((o) => o.slot === 'Dressing')!.key
  assert.equal(purchase(c, 0, key), undefined)
  build(c, 'Depot')
  assert.ok(purchase(c, 0, key))
})
test('Seven day forecast follows loan and insurance end dates. Workshop repairs real equipment.', () => {
  const c = createCompany(51)
  c.funds = 40000
  finance(c, 'borrow')
  finance(c, 'insure')
  employ(c, 'Mechanic')
  const item = c.stores.items[0]
  item.condition = 50
  for (let i = 0; i < 14; i++) advance(c)
  assert.equal(item.condition, 100)
  assert.equal(insured(c), false)
  assert.equal(c.management.loan, 6)
  for (const row of projection(c)) {
    advance(c)
    assert.equal(row.balance, c.funds)
  }
  assert.equal(c.management.loan, 0)
})
