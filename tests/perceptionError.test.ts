import { test } from 'node:test'
import assert from 'node:assert/strict'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { perceive } from '../src/perception'

function pair(rules: '0.33.0' | '0.38.0' = '0.38.0') {
  const setup = defaults(daylight)
  setup.teams[0].roster.length = 1
  setup.teams[1].roster.length = 1
  return new Battle(toPlan(setup, true), rules)
}

test('uncertain movement can appear as a false alarm without a live enemy id', () => {
  const b = pair()
  const u = b.units[0]
  u.mind.nextFalse = 0
  u.stress = 80
  u.trait = 'Watchful'
  let alarm
  for (let i = 0; i < 80 && !alarm; i++) {
    b.tick = i * 8
    u.mind.nextFalse = 0
    perceive(b, u)
    alarm = u.mind.contacts.find((c) => c.cue === 'Uncertain movement')
  }
  assert.ok(alarm)
  assert.equal(alarm.id, undefined)
  assert.equal(alarm.source, 'Sound')
})

test('v0.33.0 does not invent uncertain movement', () => {
  const b = pair('0.33.0')
  const u = b.units[0]
  u.stress = 80
  u.trait = 'Watchful'
  for (let i = 0; i < 20; i++) {
    b.tick = i * 8
    perceive(b, u)
  }
  assert.equal(
    u.mind.contacts.some((c) => c.cue === 'Uncertain movement'),
    false,
  )
})

test('a trusted radio report stays current longer under v0.38.0', () => {
  const b = pair()
  const u = b.units[0]
  const mate = b.units.find((v) => v.side === 1)!
  const deliver = () => {
    u.message = {
      point: { x: 40, y: 35 },
      at: b.time,
      seen: b.time,
      sender: 'Petric',
    }
    perceive(b, u)
  }
  deliver()
  const track = u.mind.contacts.find((c) => c.source === 'Radio')
  assert.ok(track)
  u.social!.reports.set(track!.number, { from: mate.s.id, weight: 6, at: 0 })
  const before = track!.expires
  b.tick = 8
  deliver()
  const held = u.mind.contacts.find((c) => c.number === track!.number)
  assert.ok(held)
  assert.ok(held!.expires >= Math.max(before, 3.4))
})
