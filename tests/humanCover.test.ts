import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Paths, piece } from '../src/arena'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { think } from '../src/tactics'

function fight(rules: '0.33.0' | '0.34.0') {
  const setup = defaults(daylight)
  setup.teams[0].roster.length = 1
  setup.teams[1].roster.length = 1
  const b = new Battle(toPlan(setup, true), rules)
  const u = b.units[0]
  const v = b.units[1]
  Object.assign(u, { x: 20, y: 35, goal: { x: 46, y: 35 } })
  Object.assign(v, { x: 36, y: 35 })
  const side = piece({ x: 21, y: 40, shape: 'vertical' })
  const back = piece({ x: 14, y: 35, shape: 'vertical' })
  b.environment!.boxes = b.boxes = [side, back]
  b.paths = new Paths([side, back])
  return { b, u }
}

test('v0.34.0 takes the nearer adequate hole when fear is high', () => {
  const { b, u } = fight('0.34.0')
  u.human.fear = 50
  u.stress = 20
  think(b, u)
  assert.ok(u.cover)
  const choices = u.mind.coverReview?.choices ?? []
  assert.ok(choices.length >= 1)
  const closest = [...choices].sort((a, c) => a.length - c.length)[0]
  assert.ok(Math.hypot(u.cover.x - u.x, u.cover.y - u.y) <= closest.length + 1.5)
})

test('v0.33.0 still keeps the lowest-cost shelter under the same fear', () => {
  const { b, u } = fight('0.33.0')
  u.human.fear = 50
  u.stress = 20
  think(b, u)
  assert.ok(u.cover)
  const cheapest = u.mind.coverReview?.choices[0]
  assert.ok(cheapest)
  assert.equal(u.cover.x, cheapest.point.x)
  assert.equal(u.cover.y, cheapest.point.y)
})
