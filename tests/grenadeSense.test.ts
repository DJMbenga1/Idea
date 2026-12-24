import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Paths, type Box } from '../src/arena'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { considerKit } from '../src/ordnance'
import { perceive } from '../src/perception'

function lane(rules: '0.33.0' | '0.34.0', mates = 1, foes = 2) {
  const setup = defaults(daylight)
  setup.teams[0].roster.length = mates
  setup.teams[1].roster.length = foes
  const b = new Battle(toPlan(setup, true), rules)
  b.boxes = []
  b.paths = new Paths([])
  const thrower = b.units.find((u) => u.side === 0)!
  const mate = b.units.find((u) => u.side === 0 && u !== thrower)
  const enemies = b.units.filter((u) => u.side === 1)
  Object.assign(thrower, {
    x: 20,
    y: 35,
    face: 0,
    frags: 1,
    smokes: 0,
    shots: 3,
    stress: 20,
    nextThrow: 0,
    lastThrow: -10,
    pinned: false,
  })
  if (mate) Object.assign(mate, { x: 18, y: 35, face: 0, lastThrow: -10 })
  enemies.forEach((foe, i) =>
    Object.assign(foe, { x: 36, y: 35 + i * 2, face: Math.PI, cover: undefined }),
  )
  return { b, thrower, mate, enemies }
}

function ready(b: Battle, thrower: (typeof b.units)[0], foe: (typeof b.units)[0]) {
  perceive(b, thrower)
  thrower.target = foe
}

test('v0.34.0 does not treat an unseen enemy as part of a grenade group', () => {
  const { b, thrower, enemies } = lane('0.34.0')
  const wall: Box = { kind: 'house', x: 34.5, y: 36.6, w: 3, d: 3, h: 4 }
  b.boxes = [wall]
  b.paths = new Paths([wall])
  Object.assign(enemies[1], { x: 36, y: 38.4 })
  ready(b, thrower, enemies[0])
  assert.equal(thrower.mind.contacts.filter((c) => c.visible).length, 1)
  assert.equal(considerKit(b, thrower), false)
  assert.equal(thrower.frags, 1)
})

test('v0.33.0 still counts live enemy bodies when grouping a grenade', () => {
  const { b, thrower, enemies } = lane('0.33.0')
  const wall: Box = { kind: 'house', x: 34.5, y: 36.6, w: 3, d: 3, h: 4 }
  b.boxes = [wall]
  b.paths = new Paths([wall])
  Object.assign(enemies[1], { x: 36, y: 38.4 })
  ready(b, thrower, enemies[0])
  assert.equal(considerKit(b, thrower), true)
  assert.equal(thrower.frags, 0)
})

test('v0.34.0 lets a pinned soldier throw when known friends are clear', () => {
  const { b, thrower, enemies } = lane('0.34.0', 1, 1)
  enemies[0].cover = { x: 36.4, y: 35 }
  thrower.pinned = true
  thrower.shots = 0
  ready(b, thrower, enemies[0])
  assert.equal(considerKit(b, thrower), true)
  assert.equal(thrower.frags, 0)
})

test('v0.33.0 still refuses a pinned fragmentation throw', () => {
  const { b, thrower, enemies } = lane('0.33.0', 1, 1)
  enemies[0].cover = { x: 36.4, y: 35 }
  thrower.pinned = true
  thrower.shots = 0
  ready(b, thrower, enemies[0])
  assert.equal(considerKit(b, thrower), false)
  assert.equal(thrower.frags, 1)
})

test('v0.34.0 ignores a teammate the thrower cannot see near the burst', () => {
  const { b, thrower, mate, enemies } = lane('0.34.0', 2, 1)
  enemies[0].cover = { x: 36.4, y: 35 }
  const wall: Box = { kind: 'house', x: 33, y: 37.6, w: 4, d: 4, h: 4 }
  b.boxes = [wall]
  b.paths = new Paths([wall])
  Object.assign(mate!, { x: 36, y: 40 })
  ready(b, thrower, enemies[0])
  assert.equal(
    thrower.mind.allies.some((a) => a.id === mate!.s.id),
    false,
  )
  assert.equal(considerKit(b, thrower), true)
})

test('v0.34.0 still holds a grenade when a seen teammate is near the burst', () => {
  const { b, thrower, mate, enemies } = lane('0.34.0', 2, 1)
  enemies[0].cover = { x: 36.4, y: 35 }
  Object.assign(mate!, { x: 34, y: 35, face: 0 })
  ready(b, thrower, enemies[0])
  assert.ok(thrower.mind.allies.some((a) => a.id === mate!.s.id))
  assert.equal(considerKit(b, thrower), false)
  assert.equal(thrower.frags, 1)
})
