import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, hz, resume, tick } from '../src/sim'
import { defaults, toPlan, triageDrill, medicDrill } from '../src/scenario'
import { assess, bloodLossRate, treat } from '../src/care'
import { careHistory, needsAid, untreatedSeconds, urgency } from '../src/triage'
import { occurred } from '../src/review'
import { advance, createCompany, loadCompany, settle } from '../src/campaign'
import { missions } from '../src/model'

test('triage drill treats the more distant critical casualty first, then evacuates both', () => {
  const b = new Battle(triageDrill())
  const [m, near, far] = b.units
  assert.equal(b.rules, '0.7.3')
  assert.equal(urgency(near), 'Urgent')
  assert.equal(urgency(far), 'Immediate')
  assert.equal(untreatedSeconds(far), 7)
  b.step()
  assert.equal(m.aid?.patient, far)
  assert.ok(!b.prioritize(far.s.id))
  const events: string[] = []
  while (!b.outcome) {
    b.step()
    for (const stop of ['pressure', 'stabilization', 'evacuation'] as const)
      if (occurred(b, m, stop)) events.push(stop)
  }
  assert.deepEqual(events, [
    'pressure',
    'stabilization',
    'pressure',
    'stabilization',
    'evacuation',
    'evacuation',
    'evacuation',
    'evacuation',
  ])
  assert.equal(b.outcome, 'Secured')
  assert.ok(near.evacuatedAt && far.evacuatedAt && b.time <= 60)
  assert.equal(far.evacuatedBy, m.s.id)
  assert.ok(far.treatedAt! < near.treatedAt! && near.treatedAt! < near.evacuatedAt!)
  assert.equal(m.evacuations, 2)
  assert.ok(m.kit && !m.sparesMedical)
  assert.deepEqual(careHistory(far, b.units), [
    '00:05.77 · Treated by Voss',
    '00:23.00 · Evacuated by Voss',
  ])
})

test('an override costs time, survives rewind and playback, and clears when aid finishes', () => {
  const b = new Battle(triageDrill())
  const [, near, far] = b.units
  assert.ok(b.prioritize(near.s.id))
  assert.ok(!b.prioritize(near.s.id))
  b.step()
  assert.equal(b.units[0].aid?.patient, near)
  while (!b.outcome) b.step()
  assert.equal(b.outcome, 'Defeated')
  assert.equal(b.priority, null)
  assert.ok(far.dead && far.deathAt && !far.compression)
  assert.equal(b.units[0].sparesMedical, 1)
  assert.deepEqual(careHistory(far, b.units), ['00:07.75 · Died of blood loss'])
  const tape = JSON.parse(
    JSON.stringify({ rules: b.rules, tick: b.tick, commands: b.orders, plan: b.plan }),
  )
  const early = resume({ ...tape, tick: 2 * hz }, false)
  assert.equal(early.priority, near.s.id)
  assert.equal(early.units[2].deathAt, undefined)
  assert.equal(early.units[1].compression, early.units[0])
  const replay = resume(tape, true)
  while (!replay.outcome) tick(replay, tape)
  assert.deepEqual(replay.events, b.events)
  assert.deepEqual(replay.orders, b.orders)
  assert.deepEqual(replay.voices, b.voices)
  assert.equal(replay.units[2].deathAt, far.deathAt)
  assert.equal(b.prioritize(null), false)
})

test('same-tick clearing restores automatic triage without delaying regular orders', () => {
  const b = new Battle(triageDrill())
  assert.equal(b.prioritize(0), false)
  assert.equal(b.prioritize(999), false)
  assert.ok(b.command('Advance'))
  assert.ok(b.prioritize(1))
  assert.ok(b.prioritize(null))
  const copy = resume({ rules: b.rules, plan: b.plan, commands: b.orders, tick: 0 }, false)
  assert.deepEqual(copy.pending, b.pending)
  assert.deepEqual(copy.orders, b.orders)
  copy.step()
  assert.equal(copy.allies[0].aid?.patient.s.id, 2)
})
test('pressure slows loss only while applied and borrowing a dressing charges the patient on completion', () => {
  const b = new Battle(triageDrill())
  const [m, , p] = b.allies
  m.kit = false
  m.sparesMedical = 0
  Object.assign(m, { x: p.x - 1, y: p.y })
  b.tick = hz
  assess(b, m)
  assert.equal(m.aid?.usePatientKit, true)
  assert.ok(treat(b, m, 0.2))
  assert.equal(bloodLossRate(p), 2)
  assert.ok(treat(b, m, 0.3))
  assert.equal(bloodLossRate(p), 0.7)
  m.lastThreat = b.time
  assert.equal(treat(b, m, 0.1), false)
  assert.equal(bloodLossRate(p), 2)
  assert.ok(p.kit && !m.kit && !p.compression)
  b.tick += 3 * hz
  assess(b, m)
  assert.ok(treat(b, m, 10))
  assert.ok(!p.kit && !m.kit && !p.compression)
  assert.equal(bloodLossRate(p), 0)
  assert.equal(needsAid(p), false)
})
test('priority cannot reveal a hidden patient, bypass danger, or assign a second helper', () => {
  const b = new Battle(toPlan(defaults()))
  b.tick = hz * 6
  b.boxes = []
  const [a, p, c, , enemy] = b.units
  Object.assign(p, { x: 15, y: 35, down: true, blood: 50, bleeding: 2, fell: 0 })
  Object.assign(a, { x: 10, y: 35 })
  Object.assign(c, { x: 11, y: 35 })
  enemy.down = true
  enemy.bleeding = 2
  assert.ok(!b.prioritize(enemy.s.id))
  assert.ok(b.prioritize(p.s.id))
  assess(b, a)
  assert.equal(a.aid, undefined)
  a.mind.witnessed.add(p.s.id)
  a.lastThreat = b.time
  b.tick += hz
  assess(b, a)
  assert.equal(a.aid, undefined)
  b.tick += hz * 2
  c.mind.witnessed.add(p.s.id)
  assess(b, a)
  assess(b, c)
  assert.ok(a.aid)
  assert.equal(c.aid, undefined)
})
test('saved campaign debrief keeps named rescue times and records an evacuation bond without first aid', () => {
  const company = createCompany()
  company.team[0].medic = true
  const b = new Battle({
    mission: missions(1, 0, 13)[0],
    team: structuredClone(company.team),
    start: 'Hold',
    route: 'Center',
    reserve: 0,
  })
  company.battle = { plan: b.plan, commands: [], tick: 0, rules: b.rules }
  const [m, p] = b.allies
  Object.assign(p, { down: true, evacuatedAt: 22.5, evacuatedBy: m.s.id, injury: 'leg' })
  m.evacuations = 1
  b.finish('Secured')
  settle(company, b)
  const saved = loadCompany(JSON.stringify(company))
  advance(saved)
  assert.equal(saved.team[1].bonds?.[m.s.id], 100)
  assert.ok(saved.reports[0].results[1].notes?.includes('00:22.50 · Evacuated by Voss'))
  assert.equal(saved.reports[0].record.plan.team[1].bonds?.[m.s.id], 75)
})
test('0.7.1 has no priority, compression or borrowing and keeps the old aid timing', () => {
  const b = new Battle(toPlan(medicDrill()), '0.7.1')
  b.tick = hz * 4
  b.boxes = []
  const [u, p] = b.units
  Object.assign(p, { x: u.x + 1, y: u.y, down: true, bleeding: 2, fell: 0 })
  assert.ok(!b.prioritize(p.s.id))
  u.kit = false
  assess(b, u)
  assert.equal(u.aid, undefined)
  u.kit = true
  b.tick += hz
  assess(b, u)
  assert.ok(treat(b, u, 1))
  assert.equal(bloodLossRate(p), 2)
  assert.equal(p.pressureAt, undefined)
})
