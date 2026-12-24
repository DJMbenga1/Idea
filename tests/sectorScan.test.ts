import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Paths } from '../src/arena'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { lookAt } from '../src/judgment'
import { perceive } from '../src/perception'

function pair(rules: '0.33.0' | '0.34.0' = '0.34.0') {
  const setup = defaults(daylight)
  setup.teams[0].roster.length = 2
  setup.teams[1].roster.length = 1
  const b = new Battle(toPlan(setup, true), rules)
  b.boxes = []
  b.paths = new Paths([])
  const [a, c] = b.units.filter((u) => u.side === 0)
  Object.assign(a, { x: 20, y: 34, face: 0, moving: false })
  Object.assign(c, { x: 20, y: 37, face: 0, moving: false })
  const foe = b.units.find((u) => u.side === 1)!
  Object.assign(foe, { x: 80, y: 12 })
  a.mind.sweep = 0.4
  c.mind.sweep = 0.4
  return { b, a, c }
}

test('v0.34.0 gives neighbouring soldiers different look sectors', () => {
  const { b, a, c } = pair()
  perceive(b, a)
  perceive(b, c)
  const left = lookAt(b, a)!
  const right = lookAt(b, c)!
  assert.ok(a.mind.sector)
  assert.ok(c.mind.sector)
  assert.notEqual(a.mind.sector!.angle, c.mind.sector!.angle)
  assert.ok(Math.abs(left.y - a.y) > 0.05 || Math.abs(right.y - c.y) > 0.05)
})

test('stress shrinks a soldier’s owned sector', () => {
  const { b, a } = pair()
  a.stress = 0
  a.human.fear = 0
  lookAt(b, a)
  const calm = a.mind.sector!.half
  a.stress = 80
  a.human.fear = 50
  lookAt(b, a)
  assert.ok(a.mind.sector!.half < calm)
})

test('v0.33.0 still uses the old flank scan without an owned sector', () => {
  const { b, a } = pair('0.33.0')
  lookAt(b, a)
  assert.equal(a.mind.sector, undefined)
})

test('a quiet look stays inside the owned sector and can change without a metronome', () => {
  const { b, a } = pair()
  a.mind.scanStep = 1
  const first = lookAt(b, a)!
  const sector = a.mind.sector!
  const heading = (p: { x: number; y: number }) => Math.atan2(p.y - a.y, p.x - a.x)
  const ahead = 0
  assert.ok(Math.abs(heading(first) - ahead) <= sector.half + 0.02)
  b.tick += 20
  const second = lookAt(b, a)!
  assert.ok(Math.abs(heading(second) - ahead) <= a.mind.sector!.half + 0.02)
  assert.ok(heading(first) !== heading(second) || first.x !== second.x)
})
