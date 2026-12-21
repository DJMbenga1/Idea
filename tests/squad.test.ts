import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clear, distance, Paths } from '../src/arena'
import { assess } from '../src/care'
import { learn } from '../src/cooperation'
import { noticeCasualty } from '../src/perception'
import { occurred } from '../src/review'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { formationPoint, inCommand, trust, updateSquad } from '../src/squad'

function openField() {
  const b = new Battle(toPlan(defaults()))
  b.boxes = []
  b.paths = new Paths([])
  return b
}

test('formation instructions take time, use a snapshot and yield to danger and Hold', () => {
  const b = openField()
  const [l, u] = b.units
  const goal = { ...u.goal }
  b.step()
  assert.equal(l.squad.order?.formation, 'Wedge')
  assert.ok(occurred(b, l, 'formation'))
  const sent = structuredClone(u.squad.pending!)
  assert.ok(sent.due > b.time)
  while (b.time < sent.due) {
    assert.equal(u.squad.order, undefined)
    b.step()
  }
  while (!occurred(b, u, 'formation') && b.time < 2) b.step()
  assert.deepEqual(formationPoint(b, u), sent.point)
  assert.equal(u.path.at(-1), u.squad.order?.point)
  assert.deepEqual(u.goal, goal)
  u.lastThreat = b.time
  assert.equal(formationPoint(b, u), undefined)
  u.lastThreat = -5
  b.order = 'Hold'
  assert.equal(formationPoint(b, u), undefined)
})

test('threats widen a line and a narrow route compresses it without stepping into cover', () => {
  const b = openField()
  const [l] = b.units
  l.lastThreat = 0
  updateSquad(b, l)
  assert.equal(l.squad.order?.formation, 'Line')
  const wide = l.squad.order!.interval
  b.boxes = [{ kind: 'stone', x: 12, y: 28, w: 2, d: 12, h: 2 }]
  b.tick = 3 * hz
  updateSquad(b, l)
  assert.equal(l.squad.order?.formation, 'Column')
  assert.ok(l.squad.order!.interval < wide)
  assert.equal(formationPoint(b, l), undefined)
})

test('succession excludes reserves, disrupts witnesses and leaves veterans able to lead locally', () => {
  const b = openField()
  const [l, next, v, r, reserve] = b.units
  reserve.side = 0
  reserve.reserve = true
  reserve.s.stats.Leadership = 20
  next.s.stats.Leadership = 18
  r.s.stats.Leadership = v.s.stats.Leadership = 8
  v.s.ops = 18
  l.down = true
  for (const u of [v, r]) u.mind.witnessed.add(l.s.id)
  b.step()
  assert.equal(b.leader, next)
  assert.equal(inCommand(b, next), false)
  assert.equal(next.squad.status, 'Taking command')
  updateSquad(b, v)
  updateSquad(b, r)
  assert.equal(v.squad.status, 'Initiative')
  assert.equal(r.squad.status, 'Scattered')
  const before = r.squad.cohesion
  v.pinned = true
  for (let i = 0; i < 5; i++) updateSquad(b, r)
  assert.ok(r.squad.cohesion < before)
  v.pinned = false
  while (b.time < 5) b.step()
  assert.equal(inCommand(b, next), true)
  assert.equal(r.squad.commander, next.s.id)
  assert.equal(r.squad.status, 'Linked')
})

test('silent soldiers can see close signals but distant ones lose contact', () => {
  const b = openField()
  b.plan.radio = ['Silent', 'Full']
  const [l, near, , far] = b.units
  updateSquad(b, l)
  assert.ok(near.squad.pending)
  assert.equal(far.squad.pending, undefined)
  b.tick = hz * 5
  updateSquad(b, far)
  assert.equal(far.squad.status, 'Scattered')
})

test('trust changes locally and affects cohesion', () => {
  const b = openField()
  const [l, u] = b.units
  updateSquad(b, l)
  l.squad.cohesion = 85
  learn(l, u.s.id, b.time, true)
  learn(l, u.s.id, b.time, true)
  assert.ok(trust(l, u.s.id) > trust(u, l.s.id))
  updateSquad(b, l)
  const high = l.squad.cohesion
  for (let i = 0; i < 9; i++) learn(l, u.s.id, b.time, false)
  updateSquad(b, l)
  assert.ok(l.squad.cohesion < high)
})

test('a delayed distress call allows one helper to approach without granting a sighting', () => {
  for (const silent of [true, false]) {
    const b = openField()
    if (silent) b.plan.radio = ['Silent', 'Full']
    const [w, p, u, v] = b.units
    b.tick = hz * 2
    p.down = true
    p.fell = 0
    p.bleeding = 0.7
    noticeCasualty(b, w, p, true)
    assert.ok(w.mind.witnessed.has(p.s.id))
    assess(b, u)
    assert.ok(!u.aid)
    b.tick += 2 * hz
    for (const helper of [u, v]) {
      updateSquad(b, helper)
      assert.ok(!helper.mind.witnessed.has(p.s.id))
      assess(b, helper)
    }
    assert.equal(b.units.filter((m) => m.aid?.patient === p).length, silent ? 0 : 1)
    assert.equal(u.squad.casualties.has(p.s.id), !silent)
  }
})

test('the adaptive playground reproduces errors, recovery, succession and movement after a rewind', () => {
  const plan = toPlan(defaults())
  const b = new Battle(plan)
  let checkpoint = 0
  while (!b.outcome) {
    b.step()
    if (!checkpoint && b.units.some((u) => u.squad.status === 'Unclear')) checkpoint = b.tick
    for (const u of b.units) {
      if (u.down) continue
      assert.ok(clear(b.boxes, u, u, 0, 0.37))
      assert.ok(u.squad.cohesion >= 0 && u.squad.cohesion <= 100)
      for (const v of b.units)
        if (!v.down && u.side === v.side && v !== u) assert.ok(distance(u, v) > 0.7)
    }
  }
  assert.ok(checkpoint)
  assert.ok(b.events.some((e) => e.text.includes('takes command')))
  const copy = resume({ plan, tick: checkpoint, commands: [] }, false)
  const confused = copy.units.find((u) => u.squad.status === 'Unclear')!
  assert.equal(confused.squad.order, undefined)
  assert.ok(occurred(copy, confused, 'formation'))
  while (!copy.outcome) copy.step()
  assert.ok(confused.mind.journal.some((e) => e.time > checkpoint / hz && e.title.includes('formation')))
  assert.deepEqual(copy.events, b.events)
  assert.deepEqual(
    copy.units.map((u) => u.squad),
    b.units.map((u) => u.squad),
  )
  assert.deepEqual(copy.signals, b.signals)
})
