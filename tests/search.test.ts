import { test } from 'node:test'
import assert from 'node:assert/strict'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { decide } from '../src/judgment'
import { perceive } from '../src/perception'

function hunt(rules: '0.33.0' | '0.34.0' = '0.34.0') {
  const setup = defaults(daylight)
  setup.map = 0
  setup.objective = 2
  setup.teams[0].roster.length = 1
  setup.teams[1].roster.length = 1
  const b = new Battle(toPlan(setup, true), rules)
  const u = b.units[0]
  const foe = b.units.find((v) => v.side === 1)!
  Object.assign(u, { x: 20, y: 35, goal: { x: 20, y: 35 }, face: 0 })
  Object.assign(foe, { x: 80, y: 12 })
  u.mind.nextPatrol = 0
  u.lastThreat = -10
  return { b, u, foe }
}

test('v0.34.0 searches a house or window instead of a fixed lane', () => {
  const { b, u } = hunt()
  decide(b, u, false)
  const home = b.environment!.homes[0]
  assert.ok(home)
  const nearHouse = b.environment!.homes.some(
    (room) =>
      Math.hypot(u.goal.x - (room.x + room.w / 2), u.goal.y - (room.y + room.d / 2)) < 8 ||
      (u.goal.x >= room.x - 1.2 &&
        u.goal.x <= room.x + room.w + 1.2 &&
        u.goal.y >= room.y - 1.2 &&
        u.goal.y <= room.y + room.d + 1.2),
  )
  assert.ok(nearHouse)
  assert.notEqual(u.goal.x, 67)
})

test('v0.33.0 still sweeps the fixed elimination lanes', () => {
  const { b, u } = hunt('0.33.0')
  decide(b, u, false)
  assert.equal(u.goal.x, 67)
})

test('v0.34.0 checks a witnessed fall before walking the next room', () => {
  const { b, u } = hunt()
  u.mind.archive.unshift({
    number: 4,
    reason: 'Saw fall',
    at: b.time,
    trail: [],
    point: { x: 28, y: 35 },
  })
  decide(b, u, false)
  assert.ok(Math.hypot(u.goal.x - 28, u.goal.y - 35) < 0.2)
})

test('search does not walk to a hidden live enemy', () => {
  const { b, u, foe } = hunt()
  Object.assign(foe, { x: 62, y: 48 })
  perceive(b, u)
  decide(b, u, false)
  assert.ok(Math.hypot(u.goal.x - foe.x, u.goal.y - foe.y) > 8)
})
