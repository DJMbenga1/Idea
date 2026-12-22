import { solid } from '../src/tumble'
import test from 'node:test'
import assert from 'node:assert/strict'
import { building, clear, foundation, type Box } from '../src/arena'
import { damageCover } from '../src/destruction'
import { onRubble, settleStructures } from '../src/collapse'
import { Battle, hz, resume } from '../src/sim'
import { defaults, toPlan } from '../src/scenario'
import { occurred } from '../src/review'
import { moveUnit } from '../src/motion'
import { bodyHit, tissuePath } from '../src/body'
import { resist } from '../src/material'

function range() {
  const s = defaults()
  for (const t of s.teams) t.roster.length = 1
  const b = new Battle(toPlan(s))
  const [u, v] = b.units
  Object.assign(u, { x: 10, y: 32, target: v, nextThink: Infinity })
  Object.assign(v, { x: 50, y: 32, target: u, nextThink: Infinity })
  const wall: Box = { x: 20, y: 31, w: 0.65, d: 8, h: 2.85, kind: 'masonry', integrity: 3.25 }
  b.boxes = [wall]
  b.rng = () => 0.5
  const weaken = (y: number, health: number) =>
    damageCover(b.map, wall, { x: 20, y, z: 0.55 }, (1 - health) * 3.25)
  function fire(y = 32) {
    b.fire(u, v)
    const r = b.rounds.pop()!
    Object.assign(r, { x: 17, y, z: 1.2, vx: 800, vy: 0, vz: 0 })
    b.fly(r)
    return r.shot
  }
  function advance(ticks: number) {
    for (let i = 0; i < ticks; i++) {
      b.tick++
      settleStructures(b, 1 / hz)
    }
  }
  return { b, u, v, wall, weaken, fire, advance }
}

test('load propagates with a delay through weak sections and stops at a sound section', () => {
  const { b, wall, weaken, fire, advance, v } = range()
  weaken(32, 0.05)
  weaken(34, 0.3)
  weaken(36, 0.27)
  v.cover = { x: 21.5, y: 34 }
  v.mind.shelter = wall
  const shot = fire()
  const snapshot = structuredClone(shot)
  const sectionOpen = (y: number) => clear(b.boxes, { x: 18, y }, { x: 22, y }, 0, 0.38)
  assert.ok(sectionOpen(32) && !sectionOpen(34))
  assert.equal(b.unstable.length, 1)
  advance(b.unstable[0].due - 1)
  assert.ok(v.mind.shelter && !sectionOpen(34))
  advance(1)
  assert.equal(v.cover, undefined)
  assert.ok(sectionOpen(34) && !sectionOpen(36))
  assert.ok(occurred(b, v, 'collapse'))
  assert.ok(!occurred(b, v, 'breach'))
  advance(2 * hz)
  assert.ok(sectionOpen(36) && !sectionOpen(38))
  assert.deepEqual(
    b.collapses.map((e) => [e.section, e.cause]),
    [
      [0, 'Impact'],
      [1, 'Support'],
      [2, 'Support'],
    ],
  )
  assert.equal(b.rubble.length, 1)
  assert.ok(b.collapses.every((e) => e.source.shot === 0 && e.settled != null))
  assert.deepEqual(shot, snapshot)
  assert.equal(wall.structure?.marks.length, 4)
  assert.deepEqual(wall.structure?.health, [0, 0, 0, 1])
})

test('a direct hit beating a scheduled collapse cannot spawn duplicate debris or lose an adjacent section', () => {
  const { b, weaken, fire, advance } = range()
  weaken(32, 0.05)
  weaken(34, 0.12)
  fire()
  assert.ok(b.unstable.length)
  advance(1)
  fire(34)
  advance(2 * hz)
  assert.equal(b.collapses.length, 2)
  assert.ok(b.collapses.every((e) => e.cause === 'Impact'))
  assert.deepEqual(
    b.collapses.map((e) => e.source.shot),
    [0, 1],
  )
  assert.equal(b.unstable.length, 0)
  assert.equal(b.boxes[0].d, 4)
})

test('losing both eaves releases one roof strip and leaves adjacent roof supports in place', () => {
  const { b, u, v, advance } = range()
  const house = building(b.map, 25, 35, 8, 6)
  b.boxes = [house]
  for (const box of house.shell!.slice(0, 2)) damageCover(b.map, box, { x: 24, y: box.y, z: 0.45 }, 2.35)
  b.fire(u, v)
  const r = b.rounds.pop()!
  Object.assign(r, { x: 24, y: 30, z: 1.45, vx: 0, vy: 800, vz: 0 })
  b.fly(r)
  assert.deepEqual(
    b.rubble.map((r) => r.face),
    ['North', 'South'],
  )
  assert.equal(b.unstable.length, 1)
  advance(14)
  assert.equal(b.collapses.length, 2)
  advance(1)
  const roof = b.collapses[2]
  assert.equal(roof.cause, 'Roof')
  assert.equal(roof.section, 1)
  assert.equal(roof.area.w, 2)
  const piece = roof.fragments[5]
  const { vz } = piece
  const z = solid(piece).center.z
  advance(1)
  assert.ok(Math.abs(solid(piece).center.z - (z + vz / hz - 4.905 / hz ** 2)) < 1e-8)
  assert.ok(Math.abs(piece.vz - (vz - 9.81 / hz)) < 1e-8)
  advance(2 * hz)
  assert.ok(roof.fragments.every((p) => p.resting && p.z >= 0))
  assert.deepEqual([...house.shell![0].roof!.released], [1])
  assert.equal(roof.area.base, foundation(b.map, house))
})

test('falling debris staggers only bodies in its path and settled fragments slow movement', () => {
  const { b, v, fire, weaken, advance } = range()
  weaken(32, 0.05)
  fire()
  const event = b.collapses[0]
  const piece = event.fragments[0]
  Object.assign(piece, { x: v.x, y: v.y, z: 2.5, vx: 0, vy: 0, vz: 0, mass: 6 })
  event.fragments = [piece, { ...piece }]
  v.balance = 1
  advance(19)
  assert.equal(event.strikes.length, 1)
  assert.equal(event.strikes[0].unit, v.s.id)
  assert.ok(v.balance < 1 && v.stunnedUntil > b.time && v.pain > 0)
  assert.equal(v.wounds.length, 0)
  assert.equal(v.bleeding, 0)
  assert.equal(b.units[0].hits, 0)
  advance(hz)
  assert.ok(onRubble(b, v))
  const q = { x: v.x + 8, y: v.y }
  v.balance = 1
  const control = range()
  for (let i = 0; i < 10; i++) {
    moveUnit(b, v, q, 1 / hz)
    moveUnit(control.b, control.v, q, 1 / hz)
  }
  assert.ok(v.x > 50 && v.x < control.v.x)
})

test('debris cannot fly through an intact wall or change the combat random stream', () => {
  const { b, v, fire, weaken, advance } = range()
  weaken(32, 0.05)
  fire()
  const event = b.collapses[0]
  const p = event.fragments[0]
  Object.assign(p, { x: 21, y: 32, z: 1.45, vx: 8, vy: 0, vz: 0 })
  event.fragments = [p]
  b.boxes.push({ x: 21.5, y: 31, w: 0.2, d: 2, h: 2, kind: 'masonry' })
  Object.assign(v, { x: 22, y: 32 })
  b.rng = () => {
    throw Error('Combat RNG used')
  }
  advance(hz * 2)
  assert.equal(event.strikes.length, 0)
  assert.ok(p.resting && p.x < 21.5)
})

test('a v0.6.6 replay before the roof falls keeps the original shot immutable and reproduces the settled roof', () => {
  const plan = toPlan({ ...defaults(), map: 0, seed: 42828 })
  const b = new Battle(plan, '0.6.6')
  while (!b.outcome && b.collapses.length < 2) b.step()
  const roof = b.collapses[1]
  assert.equal(roof.cause, 'Roof')
  assert.equal(roof.tick - roof.source.tick, 15)
  const copy = resume({ plan, rules: '0.6.6', tick: roof.tick - 1, commands: [] }, false)
  assert.equal(copy.collapses.length, 1)
  assert.equal(copy.unstable.length, 1)
  copy.step()
  assert.deepEqual(copy.collapses, b.collapses)
  for (let i = 0; i < 2 * hz; i++) {
    b.step()
    copy.step()
  }
  assert.ok(roof.settled)
  assert.deepEqual(copy.collapses, b.collapses)
  assert.deepEqual(copy.boxes, b.boxes)
  assert.deepEqual(copy.rubble, b.rubble)
})

test('v0.6.5 records retain the original rules and results after resuming', () => {
  const plan = toPlan(defaults())
  const legacy = resume({ plan, tick: 1300, commands: [], rules: '0.6.5' }, false)
  while (!legacy.outcome) legacy.step()
  assert.equal(legacy.time, 52.5)
  assert.deepEqual(
    legacy.units.map((u) => u.shots),
    [14, 5, 3, 5, 22, 4, 20, 8],
  )
  assert.equal(legacy.rubble.length, 6)
  assert.equal(legacy.collapses.length, 0)
  assert.equal(legacy.unstable.length, 0)
})

test('old chips affect only nearby entry material and a stopped round can end partway through a layer', () => {
  const { wall, b, weaken } = range()
  weaken(32, 0.7)
  const path = [
    { name: 'Brick', length: 0.1, resistance: 3 },
    { name: 'Infill', length: 0.45, resistance: 2 },
    { name: 'Brick', length: 0.1, resistance: 3 },
  ]
  const strike = (x: number, y: number, z: number) =>
    resist(wall, { x, y, z }, 0.52, 1, 1, path).material
  const direct = strike(20, 32, 0.55)
  const fresh = strike(20, 32, 1)
  assert.equal(direct.chipping, 0.22)
  assert.equal(fresh.chipping, 0)
  assert.equal(strike(20.65, 32, 0.55).chipping, 0)
  assert.ok(direct.layers[0].cost < fresh.layers[0].cost)
  assert.equal(direct.layers[1].cost, fresh.layers[1].cost)
  assert.ok(direct.layers[1].traveled > fresh.layers[1].traveled)
  assert.ok(direct.layers[1].traveled < direct.layers[1].length)
  assert.equal(direct.layers[2].traveled, 0)
  assert.equal(foundation(b.map, wall), 0)
})

test('a central and an edge strike on the same head take different paths through the collision volumes', () => {
  const { u } = range()
  const hit = bodyHit(u, 1, [0, 0, 2], [0, 0, -2], 1)!
  const skull = hit.body.volumes.find((v) => v.region === 'skull')!
  assert.ok('radii' in skull.shape)
  const [x, y, z] = skull.center
  const cast = (offset: number) => tissuePath(bodyHit(u, 1, [x + 1, y + offset, z], [-2, 0, 0], 1)!)
  const center = cast(0),
    edge = cast(skull.shape.radii[1] * 0.995)
  assert.equal(center.bone, 'skull')
  assert.ok(center.depth > 0.2 && !center.graze)
  assert.ok(edge.depth > 0 && edge.depth < 0.045 && edge.graze)
  assert.equal(edge.bone, undefined)
})

test('a fragment resting on high cover falls again if the supporting cover is removed', () => {
  const { b, fire, weaken, advance } = range()
  weaken(32, 0.05)
  fire()
  const event = b.collapses[0]
  const p = event.fragments[0]
  const shelf: Box = { x: 24, y: 31, w: 2, d: 2, h: 1.2, kind: 'wood' }
  b.boxes.push(shelf)
  Object.assign(p, { x: 25, y: 32, z: 2.6, vx: 0, vy: 0, vz: 0 })
  event.fragments = [p]
  advance(hz * 2)
  assert.ok(event.settled && p.resting)
  assert.equal(p.z, shelf.h)
  assert.equal(onRubble(b, p), false)
  b.boxes.splice(b.boxes.indexOf(shelf), 1)
  b.dirty = true
  advance(1)
  assert.equal(event.settled, undefined)
  assert.ok(!p.resting && p.z < shelf.h)
  advance(hz)
  assert.equal(p.z, 0)
  assert.ok(onRubble(b, p))
})

for (const [rules, seconds, prior, shot] of [
  ['0.6.11', 73.925, 4, 31],
  ['0.6.12', 52.825, 3, 17],
] as const)
  test(
    rules +
      ' · an exposed mill section buckles after the triggering shot and the whole sequence replays',
    () => {
      const plan = toPlan({ ...defaults(), seed: 42822 })
      const b = new Battle(plan, rules)
      while (!b.outcome && !b.collapses.some((e) => e.cause === 'Support')) b.step()
      const failure = b.collapses.at(-1)!
      assert.equal(failure.cause, 'Support')
      assert.equal(failure.tick / hz, seconds)
      const copy = resume({ plan, rules, commands: [], tick: b.tick - 1 }, false)
      assert.equal(copy.collapses.length, prior)
      assert.ok(copy.unstable.some((j) => j.due === b.tick))
      assert.ok(!occurred(copy, copy.units[0], 'collapse'))
      copy.step()
      assert.ok(occurred(copy, copy.units[0], 'collapse'))
      assert.ok(!occurred(copy, copy.units[0], 'breach'))
      assert.deepEqual(copy.collapses, b.collapses)
      assert.deepEqual(copy.boxes, b.boxes)
      assert.ok(failure.support!.before < failure.support!.load)
      assert.equal(failure.source.shot, shot)
    },
  )

test('v0.6.7 replay · a second wall gives way before the first roof drops and both piles settle on replay', () => {
  const plan = toPlan({ ...defaults(), map: 0, seed: 42830 })
  const b = new Battle(plan, '0.6.7')
  while (!b.outcome && b.collapses.length < 3) b.step()
  const roof = b.collapses[2]
  assert.equal(roof.cause, 'Roof')
  assert.equal(roof.tick - roof.source.tick, 15)
  const copy = resume({ plan, rules: '0.6.7', tick: roof.tick - 1, commands: [] }, false)
  assert.equal(copy.collapses.length, 2)
  assert.equal(copy.unstable.length, 2)
  copy.step()
  assert.deepEqual(copy.collapses, b.collapses)
  for (let i = 0; i < 2 * hz; i++) {
    b.step()
    copy.step()
  }
  assert.deepEqual(
    b.collapses.map((e) => [e.cause, e.section]),
    [
      ['Impact', 2],
      ['Support', 3],
      ['Roof', 2],
      ['Roof', 3],
    ],
  )
  assert.ok(b.collapses.every((e) => e.settled && e.contacts > 0))
  assert.deepEqual(copy.collapses, b.collapses)
  assert.deepEqual(copy.boxes, b.boxes)
  assert.deepEqual(copy.rubble, b.rubble)
})
