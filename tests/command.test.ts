import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Battle, hz, resume } from '../src/sim'
import { defaults, promote, resize, toPlan } from '../src/scenario'
import { inCommand, succeed, updateSquad } from '../src/squad'
import { occurred } from '../src/review'
import { decide } from '../src/judgment'
import { learn } from '../src/cooperation'

function setup() {
  const s = defaults()
  for (const t of s.teams) t.roster[1].deputy = true
  return s
}

test('deputies follow their soldier through roster edits, clear on promotion and stay out of Pairs mode', () => {
  const s = setup(),
    t = s.teams[0]
  const original = toPlan(s)
  assert.deepEqual(original.deputies, [original.team[1].id, original.adversary!.team[1].id])
  t.roster = promote(t.roster, 3)
  assert.deepEqual(toPlan(JSON.parse(JSON.stringify(s))).deputies, original.deputies)
  t.roster = promote(t.roster, 2)
  assert.equal(toPlan(s).deputies![0], null)
  t.roster[3].deputy = true
  t.roster = resize(t.roster)
  s.teams[1].coordination = 'Pairs'
  assert.deepEqual(toPlan(s).deputies, [null, null])
})

test('a named deputy has priority and a shorter handover on either team', () => {
  for (const side of [0, 1] as const) {
    const b = new Battle(toPlan(setup()))
    const [l, d, other] = b.units.filter((v) => v.side === side)
    l.down = true
    d.s.stats.Leadership = 9
    other.s.stats.Leadership = 19
    b.step()
    const h = b.handovers[0]
    assert.equal(b.commander(side), d)
    assert.equal(h.deputy, d.s.id)
    assert.equal(h.candidates[0].id, other.s.id)
    const score = h.candidates.find((c) => c.id === d.s.id)!.score
    assert.ok(Math.abs(h.ready - h.at - (4.6 - 0.15 * score) * 0.6) < 1e-6)
    assert.ok(!inCommand(b, d))
    assert.ok(occurred(b, l, 'command'))
    assert.equal(h.issued, undefined)
    const old = structuredClone(h.candidates)
    other.stress = 100
    other.s.stats.Leadership = 1
    assert.deepEqual(h.candidates, old)
  }
})

test('an unavailable deputy yields to a ready candidate and cannot reclaim command on recovery', () => {
  for (const reason of ['Shaken', 'Recovering from impact', 'In reserve', 'Down']) {
    const b = new Battle(toPlan(setup()))
    const [l, d, v] = b.units
    l.down = true
    d.s.stats.Leadership = 20
    v.s.stats.Leadership = 18
    if (reason === 'Shaken') d.panickedUntil = 2
    if (reason === 'Recovering from impact') d.stunnedUntil = 2
    if (reason === 'In reserve') d.reserve = true
    if (reason === 'Down') d.down = true
    b.leader = succeed(b, l)
    assert.equal(b.leader, v)
    assert.equal(b.handovers[0].bypassed, reason)
    while (b.time < 3) b.step()
    assert.equal(b.leader, v)
  }
})

test('superseded handovers never acquire a later leader’s dispatch or receipts', () => {
  const b = new Battle(toPlan(setup()))
  b.leader!.down = true
  b.step()
  b.leader!.down = true
  b.step()
  while (b.time < 6) b.step()
  const [first, second] = b.handovers
  assert.equal(first.issued, undefined)
  assert.ok(first.candidates.every((c) => c.received == null))
  assert.ok(second.issued! >= second.ready)
  assert.ok(second.candidates.every((c) => c.received! >= second.issued!))
})

test('a veteran steadies a scattered soldier locally after a delay, without issuing orders or breaking Hold', () => {
  const b = new Battle(toPlan(defaults()))
  b.boxes = []
  b.plan.radio = ['Silent', 'Full']
  const [l, v, u] = b.units
  l.panickedUntil = 12
  v.s.ops = 18
  b.tick = 5 * hz
  updateSquad(b, v)
  updateSquad(b, u)
  const due = u.squad.guide!.due
  assert.ok(!u.squad.guide!.active && due > b.time)
  b.tick = Math.ceil(due * hz)
  updateSquad(b, u)
  assert.equal(u.squad.guide?.id, v.s.id)
  assert.ok(occurred(b, u, 'rally') && occurred(b, v, 'rally'))
  assert.equal(u.squad.status, 'Scattered')
  assert.equal(u.squad.order, undefined)
  assert.equal(u.squad.commander, l.s.id)
  assert.equal(u.mind.contacts.length, 0)
  decide(b, u, false)
  assert.ok(u.mind.options.some((o) => o.factors['Veteran guidance'] === 16))
  b.order = 'Hold'
  decide(b, u, false)
  assert.equal(u.advancing, false)
  b.boxes = [{ kind: 'stone', x: 5, y: (u.y + v.y) / 2, w: 4, d: 0.5, h: 3 }]
  updateSquad(b, u)
  assert.equal(u.squad.guide, undefined)
})

test('local guidance favors trusted veterans but yields to restored orders', () => {
  const b = new Battle(toPlan(defaults()))
  b.boxes = []
  const [l, v, u, w] = b.units
  b.tick = 5 * hz
  for (const veteran of [v, w]) {
    veteran.s.ops = 18
    updateSquad(b, veteran)
  }
  learn(u, w.s.id, b.time, true)
  updateSquad(b, u)
  assert.equal(u.squad.guide?.id, w.s.id)
  b.tick += 2 * hz
  updateSquad(b, u)
  assert.ok(u.squad.guide?.active)
  updateSquad(b, l)
  u.squad.pending!.misheard = false
  b.tick += 2 * hz
  updateSquad(b, u)
  assert.equal(u.squad.status, 'Linked')
  assert.equal(u.squad.guide, undefined)
})

test('seeded succession rewinds before delivery and reconstructs both command changes and veteran support', () => {
  const s = setup()
  s.seed = 42854
  s.teams[0].roster[2].level = 2
  const plan = toPlan(s)
  const b = new Battle(plan, '0.6.11')
  let rally = 0
  while (!b.outcome) {
    b.step()
    if (occurred(b, b.units[3], 'rally') && !rally) rally = b.tick
  }
  const h = b.handovers.find((v) => !v.side)!
  assert.ok(rally > h.at * hz)
  assert.ok(h.candidates.some((c) => c.received! > h.issued!))
  const copy = resume({ plan, rules: b.rules, tick: Math.round(h.at * hz), commands: [] }, false)
  const initial = copy.handovers.find((v) => !v.side)!
  assert.equal(initial.issued, undefined)
  assert.ok(initial.candidates.every((c) => c.received == null))
  while (copy.tick < rally && !copy.outcome) copy.step()
  assert.ok(occurred(copy, copy.units[3], 'rally'))
  while (!copy.outcome) copy.step()
  assert.deepEqual(copy.handovers, b.handovers)
  assert.deepEqual(
    copy.units.map((v) => v.squad),
    b.units.map((v) => v.squad),
  )
})
