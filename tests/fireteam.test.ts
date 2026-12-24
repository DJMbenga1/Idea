import { test } from 'node:test'
import assert from 'node:assert/strict'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { fireteamMate, updateFireteam } from '../src/fireteam'
import { decide } from '../src/judgment'

function pair(rules: '0.33.0' | '0.38.0' = '0.38.0') {
  const setup = defaults(daylight)
  setup.teams[0].roster.length = 2
  setup.teams[1].roster.length = 2
  const b = new Battle(toPlan(setup, true), rules)
  const [a, c] = [b.units[0], b.units[1]]
  a.slot = 0
  c.slot = 1
  Object.assign(a, { x: 20, y: 34 })
  Object.assign(c, { x: 21, y: 36, advancing: true, moving: true })
  a.target = b.units.find((v) => v.side === 1)
  return { b, a, c }
}

test('v0.38.0 assigns a fireteam watch while the pair partner moves', () => {
  const { b, a, c } = pair()
  updateFireteam(b, a)
  assert.equal(fireteamMate(b, a)?.s.id, c.s.id)
  assert.equal(a.mind.fireteam?.mate, c.s.id)
  assert.equal(a.mind.fireteam?.watch, true)
})

test('v0.33.0 does not create a fireteam watch', () => {
  const { b, a } = pair('0.33.0')
  updateFireteam(b, a)
  assert.equal(a.mind.fireteam, undefined)
})

test('a watching partner holds instead of advancing with the mover', () => {
  const { b, a } = pair()
  updateFireteam(b, a)
  decide(b, a, true)
  const advance = a.mind.options.find((o) => o.title === 'Advance')
  assert.ok(advance)
  assert.ok((advance.factors['Fireteam watch'] ?? 0) < 0)
})

test('a pair still splits watch and movement after the squad leader is down', () => {
  const { b, a, c } = pair()
  const leader = b.commander(0)
  if (leader) leader.down = true
  updateFireteam(b, a)
  updateFireteam(b, c)
  assert.ok(a.mind.fireteam)
  assert.equal(a.mind.fireteam?.watch, true)
})
