import test from 'node:test'
import assert from 'node:assert/strict'
import { createCompany, advance, offers, settle, type Company } from '../src/campaign'
import { date, missions, type Mission, type Plan } from '../src/model'
import { Battle, resume, type Outcome } from '../src/sim'

function play(c: Company, m: Mission, outcome: Outcome) {
  const plan: Plan = {
    team: structuredClone(c.team),
    start: 'Balanced',
    reserve: 0,
    route: 'Center',
    mission: m,
  }
  c.battle = { plan, tick: 0, commands: [] }
  const b = new Battle(plan)
  b.finish(outcome)
  settle(c, b)
  return b
}

test('both clients offer a two-person patrol every day and contest every sector', () => {
  assert.equal(date(1), '14 Mar 1986')
  const sectors = new Set()
  for (let day = 1; day <= 12; day++) {
    const list = missions(day, 120, 38)
    assert.equal(new Set(list.map((m) => m.map)).size, 4)
    assert.equal(new Set(list.map((m) => m.seed)).size, 4)
    for (const side of ['USA', 'USSR']) {
      const jobs = list.filter((m) => m.client === side)
      assert.equal(jobs.length, 2)
      assert.ok(jobs.some((m) => m.level === 0 && m.count === 2))
      for (const m of jobs) {
        assert.notEqual(m.client, m.enemy)
        sectors.add([m.name, m.client].join('/'))
      }
    }
  }
  assert.equal(sectors.size, 24)
})

test('opposing patrol, equipment and offer survive replay for both clients', () => {
  const c = createCompany()
  for (const mission of offers(c)) {
    const plan: Plan = { mission, team: c.team, route: 'Center', start: 'Balanced', reserve: 0 }
    const b = new Battle(plan)
    for (let i = 0; i < 16; i++) b.step()
    const replay = resume(JSON.parse(JSON.stringify({ plan, tick: b.tick, commands: [] })), false)
    const other = (battle: Battle) => battle.units.filter((u) => u.side).map((u) => u.s)
    assert.deepEqual(other(replay), other(b))
    assert.equal(replay.plan.mission.pay, mission.pay)
    const usa = mission.enemy === 'USA'
    const patrol = other(b)
    assert.equal(patrol[0].gun, usa ? 1 : 0)
    if (mission.level) assert.equal(patrol[2].gun, usa ? 2 : 3)
    assert.ok(patrol.every((s) => s.origin === (usa ? 'United States' : 'Soviet Union')))
    assert.equal(new Set(patrol.map((s) => s.name)).size, mission.count)
  }
})

test('one settlement moves the front and rates once, then the PMC can change sides', () => {
  const c = createCompany()
  const b = play(c, offers(c)[0], 'Secured')
  assert.deepEqual(c.standing, { USA: 2, USSR: -1 })
  assert.equal(c.control[0], 'USA')
  const saved = JSON.stringify(c)
  const restored: Company = JSON.parse(saved)
  settle(c, b)
  assert.equal(JSON.stringify(c), saved)
  const low = offers(restored).filter((m) => m.level === 0)
  assert.equal(low.find((m) => m.client === 'USA')?.pay, 2640)
  const soviet = low.find((m) => m.client === 'USSR')!
  assert.equal(soviet.pay, 2280)
  assert.equal(soviet.map, 0)
  play(restored, soviet, 'Secured')
  assert.equal(restored.control[0], 'USSR')
  assert.deepEqual(restored.standing, { USA: 1, USSR: 1 })
  assert.equal(restored.reports[0].income, 2280)
  assert.deepEqual(restored.reports[1].standing, { USA: 2, USSR: -1 })
  advance(restored)
  assert.deepEqual(restored.standing, { USA: 1, USSR: 1 })
  assert.equal(restored.control[0], 'USSR')
})

test('the sector follows the outcome and failed contracts cost standing without paying', () => {
  for (const outcome of ['Defeated', 'Withdrawn', 'Timed out'] as const) {
    const c = createCompany()
    c.control[3] = 'USSR'
    play(c, offers(c)[1], outcome)
    assert.deepEqual(c.standing, { USA: 0, USSR: -1 })
    assert.equal(c.reports[0].income, 0)
    assert.equal(c.control[3], outcome === 'Timed out' ? undefined : 'USA')
  }
})

test('rate modifiers stop at twenty percent without locking out either client', () => {
  const c = createCompany()
  for (let i = 0; i < 6; i++)
    play(
      c,
      offers(c).find((m) => m.client === 'USSR')!,
      'Secured',
    )
  assert.deepEqual(c.standing, { USA: -4, USSR: 4 })
  for (const m of offers(c))
    assert.equal(m.adjustment, (m.pay - m.adjustment) * (m.client === 'USA' ? -0.2 : 0.2))
})
