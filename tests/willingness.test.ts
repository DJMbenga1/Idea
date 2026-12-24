import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Paths } from '../src/arena'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { decide, intention } from '../src/judgment'
import { perceive } from '../src/perception'

function field(rules: '0.33.0' | '0.38.0' = '0.38.0', count = 2) {
  const setup = defaults(daylight)
  setup.teams[0].roster.length = count
  setup.teams[1].roster.length = 1
  const b = new Battle(toPlan(setup, true), rules)
  b.boxes = []
  b.paths = new Paths([])
  const men = b.units.filter((u) => u.side === 0)
  men.forEach((u, i) => Object.assign(u, { x: 20, y: 35 + i * 2, face: 0, goal: { x: 40, y: 35 } }))
  const foe = b.units.find((u) => u.side === 1)!
  Object.assign(foe, { x: 70, y: 12 })
  return { b, men, foe }
}

test('v0.38.0 keeps a spent soldier down after recent fire', () => {
  const { b, men } = field('0.38.0', 1)
  const u = men[0]
  u.fatigue = 80
  u.lastThreat = b.time - 1
  decide(b, u, false)
  assert.equal(u.mind.options[0].title, 'Stay down')
  assert.match(intention(b, u).reason, /Waiting for .+ to call him forward/)
})

test('v0.33.0 still lets a spent soldier advance after recent fire', () => {
  const { b, men } = field('0.33.0', 1)
  const u = men[0]
  u.fatigue = 80
  u.lastThreat = b.time - 1
  decide(b, u, false)
  assert.notEqual(u.mind.options[0].title, 'Stay down')
})

test('a named moving teammate can get a spent soldier up', () => {
  const { b, men } = field()
  const [u, mate] = men
  u.fatigue = 80
  u.lastThreat = b.time - 1
  mate.moving = true
  perceive(b, u)
  decide(b, u, false)
  assert.notEqual(u.mind.options[0].title, 'Stay down')
})

test('a fresh teammate still advances while a spent man stays down', () => {
  const { b, men } = field()
  const [spent, fresh] = men
  spent.fatigue = 80
  spent.lastThreat = b.time - 1
  fresh.fatigue = 10
  fresh.human.fear = 0
  decide(b, spent, false)
  decide(b, fresh, false)
  assert.equal(spent.mind.options[0].title, 'Stay down')
  assert.notEqual(fresh.mind.options[0].title, 'Stay down')
})
