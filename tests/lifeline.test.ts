import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, hz, resume, tick } from '../src/sim'
import { createCompany, loadCompany, payroll, settle } from '../src/campaign'
import { handoff, lifeline, rescueReport, rescued } from '../src/lifeline'
import { defaults, lifelineDrill, toPlan, triageDrill } from '../src/scenario'
import type { RecordBattle } from '../src/model'

function record(b: Battle): RecordBattle {
  return JSON.parse(JSON.stringify({ rules: b.rules, plan: b.plan, commands: b.orders, tick: b.tick }))
}
function resolve(b: Battle) {
  while (!b.outcome && b.time <= b.duration) b.step()
  assert.ok(b.outcome)
}
function campaign(seed: number) {
  const c = createCompany()
  c.control[3] = 'USSR'
  c.seed = seed
  const b = new Battle({
    team: structuredClone(c.team),
    mission: lifeline(1, c.seed),
    route: 'Center',
    start: 'Balanced',
    reserve: 0,
  })
  c.battle = record(b)
  return { c, b }
}

test('Lifeline lets a second rescuer finish an interrupted evacuation', () => {
  const b = new Battle(lifelineDrill())
  const [ortega, park] = b.crew
  const [voss, hayes] = b.allies
  assert.equal(b.duration, 75)
  assert.equal(new Set(b.units.map((u) => u.s.id)).size, b.units.length)
  assert.ok(b.crew.every((p) => p.down && p.bleeding > 0 && voss.squad.casualties.has(p.s.id)))
  resolve(b)
  assert.equal(b.outcome, 'Secured')
  assert.equal(ortega.treatedBy, voss.s.id)
  assert.equal(ortega.evacuatedBy, hayes.s.id)
  assert.equal(park.evacuatedBy, hayes.s.id)
  assert.equal(park.evacuatedAt, 18.675)
  assert.equal(ortega.evacuatedAt, 30.75)
  assert.equal(hayes.evacuations, 2)
  assert.ok(!b.divert('South'))
})

test('changing pickup redirects both active drags in place and replays at the original tick', () => {
  const b = new Battle(lifelineDrill())
  assert.ok(!b.divert('Center'))
  while (b.tick < 12 * hz) b.step()
  const positions = () => b.crew.map((p) => [p.x, p.y, p.draggedBy?.s.id])
  const before = positions()
  assert.ok(b.divert('North'))
  assert.deepEqual(positions(), before)
  for (const p of b.crew) {
    assert.ok(p.draggedBy?.drag?.linked)
    assert.deepEqual(p.draggedBy.drag.exit, handoff(p, 'North'))
  }
  const checkpoint = record(b)
  const earlier = resume({ ...checkpoint, tick: b.tick - 1 }, false)
  assert.equal(earlier.pickup, 'Center')
  const restored = resume(checkpoint, false)
  assert.equal(restored.pickup, 'North')
  resolve(b)
  resolve(restored)
  assert.equal(b.outcome, 'Partial rescue')
  assert.equal(b.crew[0].evacuatedAt, 24.3)
  assert.equal(b.crew[1].evacuatedAt, undefined)
  assert.deepEqual(restored.events, b.events)
  const tape = record(b)
  const replay = resume(tape, true)
  while (!replay.outcome && replay.tick <= tape.tick) tick(replay, tape)
  assert.deepEqual(replay.events, b.events)
  assert.deepEqual(replay.orders, b.orders)
})

test('same-tick triage and pickup commands survive saves, with a fresh center post on rematch', () => {
  const b = new Battle(lifelineDrill())
  assert.ok(b.prioritize(b.crew[0].s.id))
  assert.ok(b.divert('South'))
  assert.ok(b.prioritize(null))
  const copy = resume(record(b), false)
  assert.deepEqual(copy.orders, b.orders)
  assert.equal(copy.pickup, 'South')
  resolve(copy)
  assert.equal(copy.outcome, 'Partial rescue')
  assert.equal(copy.crew[1].evacuatedAt, 16.95)
  assert.equal(rescued(copy), 1)
  assert.equal(new Battle(lifelineDrill()).pickup, 'Center')
})

test('eliminating the patrol and holding the mill do not satisfy the handoff deadline', () => {
  const b = new Battle(lifelineDrill())
  for (const u of b.units) if (u.side) u.down = true
  Object.assign(b.leader!, b.center)
  b.progress[0] = 11.99
  b.step()
  assert.equal(b.outcome, undefined)
  b.tick = b.duration * hz - 1
  b.step()
  assert.equal(b.outcome, 'Timed out')
  assert.equal(rescued(b), 0)
})

test('a full rescue pays once and archives the crew separately from the company', () => {
  const { c, b } = campaign(4)
  const wages = payroll(c)
  resolve(b)
  settle(c, b)
  assert.equal(c.victories, 1)
  assert.deepEqual(c.control, { 3: 'USSR' })
  assert.deepEqual(c.standing, { USA: 2, USSR: -1, Vardania: 0 })
  const r = c.reports[0]
  assert.equal(r.income, 3600)
  assert.equal(c.funds, 8000 + r.income - r.cost - wages)
  assert.deepEqual(r.crew, rescueReport(b))
  assert.deepEqual(
    r.results.map((s) => s.id),
    [0, 1],
  )
  assert.deepEqual(
    c.team.map((s) => s.id),
    [0, 1],
  )
  assert.equal(c.fallen.length, 0)
  assert.equal(c.battle, undefined)
  const saved = loadCompany(JSON.stringify(c))
  saved.reports = []
  assert.deepEqual(saved.lifeline, JSON.parse(JSON.stringify(r)))
  saved.battle = record(b)
  settle(saved, b)
  assert.equal(saved.funds, c.funds)
  assert.equal(saved.day, 2)
})

test('a handoff during the withdrawal delay still pays half and leaves standing unchanged', () => {
  const { c, b } = campaign(7)
  while (b.time < 16) b.step()
  assert.equal(rescued(b), 0)
  assert.ok(b.command('Withdraw'))
  resolve(b)
  settle(c, b)
  const r = c.reports[0]
  assert.equal(r.outcome, 'Partial rescue')
  assert.deepEqual(
    r.crew?.map((p) => p.status),
    ['Stabilized · left behind', 'Evacuated'],
  )
  assert.equal(r.income, 1800)
  const partial = c.management.influence.USA
  assert.ok(partial > 1 / 3)
  const full = campaign(7)
  for (const crew of full.b.crew) crew.evacuatedAt = 20
  full.b.finish('Secured')
  settle(full.c, full.b)
  assert.ok(full.c.management.influence.USA > partial)
  assert.equal(r.rep, 0)
  assert.equal(c.victories, 0)
  assert.deepEqual(c.standing, { USA: 0, USSR: 0, Vardania: 0 })
  assert.deepEqual(c.control, { 3: 'USSR' })
  assert.deepEqual(resume(r.record, false).events, b.events)
})

test('no handoffs pay nothing and the sector stays with its previous owner', () => {
  const { c, b } = campaign(4)
  assert.ok(b.command('Withdraw'))
  resolve(b)
  settle(c, b)
  assert.equal(c.lifeline?.outcome, 'Withdrawn')
  assert.equal(c.lifeline?.income, 0)
  assert.equal(c.standing.USA, -1)
  assert.deepEqual(c.control, { 3: 'USSR' })
  assert.equal(lifeline(1, 4, 2).pay, 3960)
})

test('regular contracts and v0.7.2 triage replays have no convoy or pickup orders', () => {
  const normal = new Battle(toPlan(defaults()))
  assert.ok(!normal.divert('North'))
  assert.equal(normal.crew.length, 0)
  const legacy = new Battle(triageDrill(), '0.7.2')
  assert.ok(!legacy.divert('South'))
  assert.equal(legacy.revision, 14)
  resolve(legacy)
  assert.equal(legacy.outcome, 'Secured')
  assert.equal(legacy.time, 23)
})
