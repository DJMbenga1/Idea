import { test } from 'node:test'
import assert from 'node:assert/strict'
import { updatePeek } from '../src/firingPeek'
import { lane } from './coverLane'

function peekOf(fear = 0, threat = false, rules: '0.33.0' | '0.34.0' = '0.34.0') {
  const setup = lane(0, false, rules)
  setup.guard.human.fear = fear
  if (threat) setup.guard.lastThreat = setup.b.time - 1.4
  setup.guard.mind.settledAt = setup.b.time - 2
  return updatePeek(setup.b, setup.guard)
}

test('v0.34.0 peek length is not a fixed trait table', () => {
  const a = peekOf()
  const b = peekOf(42, true)
  assert.ok(a && b)
  assert.notEqual(a.until - a.since, b.until - b.since)
})

test('v0.33.0 still uses the trait peek length', () => {
  const peek = peekOf(0, false, '0.33.0')
  assert.ok(peek)
  assert.ok(Math.abs(peek.until - peek.since - 2.2) < 1e-9)
})
