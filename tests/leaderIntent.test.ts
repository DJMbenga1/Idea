import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Paths } from '../src/arena'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { updateSquad } from '../src/squad'
import { perceive } from '../src/perception'
import { decide } from '../src/judgment'

function field(rules: '0.33.0' | '0.34.0' = '0.34.0') {
  const setup = defaults(daylight)
  setup.teams[0].roster.length = 3
  setup.teams[1].roster.length = 1
  const b = new Battle(toPlan(setup, true), rules)
  b.boxes = []
  b.paths = new Paths([])
  const [leader, mate] = b.units.filter((u) => u.side === 0)
  const foe = b.units.find((u) => u.side === 1)!
  Object.assign(leader, { x: 20, y: 35 })
  Object.assign(mate, { x: 18, y: 38 })
  Object.assign(foe, { x: 40, y: 35 })
  return { b, leader, mate, foe }
}

test('on contact the leader issues a drill from his own sighting', () => {
  const { b, leader, foe } = field()
  b.tick = 40
  perceive(b, leader)
  leader.lastThreat = b.time
  updateSquad(b, leader)
  assert.ok(leader.squad.order?.intent)
  assert.notEqual(leader.squad.order?.intent, 'Hold')
  assert.equal(leader.mind.contacts[0]?.x, foe.x)
})

test('Hold orders still win over a contact drill', () => {
  const { b, leader } = field()
  b.order = 'Hold'
  b.tick = 40
  perceive(b, leader)
  leader.lastThreat = b.time
  updateSquad(b, leader)
  assert.equal(leader.squad.order?.formation, 'Hold')
  assert.equal(leader.squad.order?.intent, 'Hold')
})

test('Advance orders never issue Break or Hold', () => {
  const { b, leader } = field()
  b.order = 'Advance'
  leader.stress = 70
  leader.pinned = true
  leader.lastThreat = 1
  b.tick = 40
  perceive(b, leader)
  updateSquad(b, leader)
  assert.notEqual(leader.squad.order?.intent, 'Break')
  assert.notEqual(leader.squad.order?.intent, 'Hold')
})

test('a teammate receives the leader intent only after the order arrives', () => {
  const { b, leader, mate } = field()
  b.tick = 40
  perceive(b, leader)
  leader.lastThreat = b.time
  updateSquad(b, leader)
  const pending = mate.squad.pending
  assert.ok(pending?.intent)
  assert.equal(mate.mind.intent, undefined)
  while (b.time < pending!.due) b.step()
  updateSquad(b, mate)
  assert.equal(mate.squad.order?.intent, pending!.intent)
  if (pending!.intent !== 'Hold') assert.equal(mate.mind.intent, pending!.intent)
})

test('a received base-of-fire intent makes a bound less attractive', () => {
  const { b, mate, foe } = field()
  Object.assign(foe, { x: 24, y: 38 })
  b.tick = 40
  perceive(b, mate)
  mate.mind.intent = 'Base of fire'
  decide(b, mate, true)
  assert.ok(mate.mind.contacts.length)
  const advance = mate.mind.options.find((o) => o.title === 'Advance')
  assert.equal(advance?.factors['Leader intent'], -8)
})

test('Advance orders ignore a received base-of-fire intent', () => {
  const { b, mate, foe } = field()
  b.order = 'Advance'
  Object.assign(foe, { x: 24, y: 38 })
  b.tick = 40
  perceive(b, mate)
  mate.mind.intent = 'Base of fire'
  decide(b, mate, true)
  const advance = mate.mind.options.find((o) => o.title === 'Advance')
  assert.equal(advance?.factors['Leader intent'], 0)
})

test('v0.33.0 formation orders carry no contact drill', () => {
  const { b, leader } = field('0.33.0')
  b.tick = 40
  perceive(b, leader)
  leader.lastThreat = b.time
  updateSquad(b, leader)
  assert.equal(leader.squad.order?.intent, undefined)
  assert.equal(leader.mind.intent, undefined)
})
