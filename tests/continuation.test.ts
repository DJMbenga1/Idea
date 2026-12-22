import test from 'node:test'
import assert from 'node:assert/strict'
import { anatomy } from '../src/anatomy'
import { building, type Box } from '../src/arena'
import { collisionBody } from '../src/body'
import type { Fragment } from '../src/collapse'
import { contourEntry, vertices } from '../src/contours'
import { collide } from '../src/debris'
import { prismContact, sweepPrism } from '../src/prism'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { connectHouse, houseLoads } from '../src/structure'

test('contoured organs, head and trunk keep their section profiles on a posed body', () => {
  const u = new Battle(toPlan(defaults())).units[0]
  for (const stance of ['Standing', 'Crouching', 'Prone'] as const) {
    u.stance = stance
    const body = collisionBody(u, 2, true)
    const internal = anatomy(body)
    const shapes = new Set(
      [...body.volumes, ...internal].flatMap((v) =>
        'radii' in v.shape && v.shape.contour ? [v.shape.contour] : [],
      ),
    )
    assert.equal(shapes.size, 8)
    for (const shape of shapes) {
      for (const v of vertices(shape)) assert.ok(contourEntry(shape, v, [1, 0, 0]) < 1e-10, shape)
      assert.ok(contourEntry(shape, [-2, 0, 0], [1, 0, 0]) < 1.2)
      assert.equal(contourEntry(shape, [-2, 0, 1.2], [1, 0, 0]), Infinity)
    }
    assert.equal(internal.filter((v) => v.region.startsWith('Finger ')).length, 10)
    assert.equal(internal.filter((v) => v.region.startsWith('Toe ')).length, 10)
    assert.ok(internal.some((v) => v.region === 'Pancreas'))
  }
})

function lane(version: '0.6.7' | '0.6.8') {
  const s = defaults()
  for (const t of s.teams) t.roster.length = 1
  const b = new Battle(toPlan(s), version)
  b.boxes = []
  const [u, v] = b.units
  Object.assign(u, { x: 10, y: 35, target: v, nextThink: Infinity })
  Object.assign(v, { x: 50, y: 35, target: u, nextThink: Infinity })
  b.rng = () => 0.5
  b.fire(u, v)
  const r = Object.assign(b.rounds[0], { x: 44, y: 35, z: 1.3, vx: 800, vy: 0, vz: 0 })
  return { b, u, v, r }
}

test('one round reaches the arm then the vest, leaving a single accuracy credit and no duplicate energy', () => {
  const { b, u, v, r } = lane('0.6.8')
  assert.equal(b.fly(r), false)
  const [first, plate] = r.shot.contacts
  assert.deepEqual(
    r.shot.contacts.map((c) => c.result),
    ['Through', 'Stopped'],
  )
  assert.match(first.surface, /forearm/)
  assert.match(plate.surface, /front plate/)
  assert.ok(plate.seconds > first.seconds && plate.before <= first.after && plate.speed < first.speed)
  assert.equal(plate.after, 0)
  const [entry, stop] = r.shot.impacts!
  assert.equal(entry.strike.tissue?.track?.remainder, first.after)
  assert.equal(stop.strike.tissue, undefined)
  assert.equal(entry.strike.body, stop.strike.body)
  assert.ok(plate.meters - first.meters >= entry.strike.tissue!.depth - 1e-7)
  assert.deepEqual(
    v.wounds.map((w) => w.blunt),
    [false, true],
  )
  assert.equal(u.hits, 1)
})

test('an exhausted arm contact cannot change the plate behind it', () => {
  const { b, v, r } = lane('0.6.8')
  r.energy = 0.06
  assert.equal(b.fly(r), false)
  assert.equal(r.shot.impacts!.length, 1)
  assert.equal(r.shot.contacts[0].result, 'Hit')
  assert.equal(v.plates.front, 1)
  assert.equal(v.wounds.length, 1)
})

test('v0.6.7 still stops the same arm strike with the old shape model', () => {
  const { b, r, v } = lane('0.6.7')
  assert.equal(b.fly(r), false)
  assert.equal(r.shot.impact?.strike.body.detailed, false)
  assert.ok(r.shot.impact!.strike.tissue!.track!.remainder > 0)
  assert.equal(r.shot.contacts[0].result, 'Hit')
  assert.equal(v.plates.front, 1)
})

test('a replay between soldiers restores the traveling round and reveals the second wound only on arrival', () => {
  const plan = toPlan(defaults())
  const b = new Battle(plan, '0.6.11')
  while (!b.outcome && b.time < 13) b.step()
  const shot = b.units[3].shotLog[1]
  assert.deepEqual(
    shot.contacts.map((c) => c.result),
    ['Through', 'Penetrated', 'Hit'],
  )
  const [first, second] = shot.impacts!
  assert.notEqual(first.victim, second.victim)
  const copy = resume({ plan, rules: b.rules, commands: [], tick: b.tick - 1 }, false)
  const partial = copy.units[3].shotLog[1]
  assert.equal(partial.endTick, undefined)
  assert.deepEqual(partial.impacts, [first])
  assert.equal(copy.rounds.filter((r) => r.shot === partial).length, 1)
  copy.step()
  assert.deepEqual(partial, shot)
  assert.equal(b.units[3].hits, copy.units[3].hits)
})

test('a gap transfers demand round both corners and through connected roof strips, conserving weight', () => {
  const frame = connectHouse(building(0, 35, 20, 8, 6).shell!)
  frame.walls.North.health[0] = 0
  const snapshots = houseLoads(frame)
  const sum = (a: number[]) => a.reduce((x, v) => x + v, 0)
  assert.ok(snapshots.every((f) => sum(f.load) > 0))
  assert.ok(
    Math.abs(sum(snapshots.flatMap((f) => f.weights)) - sum(snapshots.flatMap((f) => f.load))) < 1e-9,
  )
  const [north, south, west, east] = snapshots
  assert.equal(north.load[0], 0)
  assert.ok(sum(west.load) > sum(east.load))
  frame.roof.dropped.add(0)
  const after = houseLoads(frame)
  assert.ok(sum(after[1].load) < sum(south.load))
  assert.ok(sum(after[0].weights) < sum(north.weights))
  for (const state of Object.values(frame.walls)) state.health.fill(0)
  assert.ok(houseLoads(frame).every((s) => s.load.every((v) => v === 0)))
})

test('an east wall opening overloads the north wall and its roof drop replays with settled debris', () => {
  const plan = toPlan({ ...defaults(), map: 0, seed: 42827 })
  const b = new Battle(plan, '0.6.11')
  while (!b.outcome && b.time < 52) b.step()
  const [gap, failure, roof] = b.collapses
  assert.equal(gap.area.face, 'East')
  assert.equal(failure.area.face, 'North')
  assert.equal(failure.cause, 'Support')
  assert.ok(failure.loads!.faces!.find((f) => f.face === 'East')!.load.some((n) => n > 0))
  assert.equal(roof.cause, 'Roof')
  assert.equal(roof.tick - failure.tick, 15)
  assert.ok(b.collapses.every((e) => e.contacts > 0 && e.settled))
  const copy = resume({ plan, rules: b.rules, commands: [], tick: failure.tick - 1 }, false)
  assert.equal(copy.collapses.length, 1)
  while (!copy.outcome && copy.tick < 52 * hz) copy.step()
  assert.deepEqual(copy.collapses, b.collapses)
  assert.deepEqual(copy.boxes, b.boxes)
})

function slab(x: number, y: number, angle = 0): Fragment {
  return {
    x,
    y,
    angle,
    z: 1,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    width: 0.7,
    depth: 0.18,
    mass: 1,
    bounced: false,
    resting: false,
  }
}

test('rotating a slab changes its contacts with another fragment and with a wall', () => {
  const a = slab(10, 10),
    b = slab(10, 10.26)
  const wall: Box = { kind: 'stone', x: 9, y: 10.2, w: 2, d: 0.03, h: 2 }
  assert.equal(prismContact(a, b), undefined)
  assert.equal(sweepPrism(a, 0, 0, wall), Infinity)
  const time = sweepPrism(a, 0, 3, wall)
  assert.ok(time > 0 && time < 0.2 / 3)
  a.angle = Math.PI / 2
  assert.ok(prismContact(a, b))
  assert.equal(sweepPrism(a, 0, 0, wall), 0)
  b.z += 0.3
  assert.equal(prismContact(a, b), undefined)
})

test('an edge strike spins a fragment, conserves momentum and cannot repeat on separation', () => {
  const b = new Battle(toPlan(defaults()))
  b.boxes = []
  const a = slab(10, 10),
    c = slab(10.33, 10.12)
  a.vy = 4
  assert.ok(collide(b, a, c) > 0)
  assert.ok(Math.abs(a.spin) + Math.abs(c.spin) > 0.01)
  assert.ok(Math.abs(a.vy + c.vy - 4) < 1e-8)
  assert.equal(collide(b, a, c), 0)
})
