import test from 'node:test'
import assert from 'node:assert/strict'
import { building, type Box } from '../src/arena'
import { connectHouse, loadSnapshot } from '../src/structure'
import { channel, openings, shapeChannel } from '../src/channels'
import { transport, advanceFluid, type Flow } from '../src/fluid'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { planSplit, splitPieces } from '../src/fragmentation'
import { orient, solid } from '../src/tumble'
import type { Collapse, Fragment } from '../src/collapse'
import { Vector3 } from 'three'
import { roofContact } from '../src/roof'

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b)
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
function setup(old = false) {
  const s = defaults()
  for (const t of s.teams) t.roster.length = 1
  const b = new Battle(toPlan(s), old ? '0.6.10' : undefined)
  const [u, v] = b.units
  Object.assign(u, { x: 10, y: 35, target: v, nextThink: Infinity })
  Object.assign(v, { x: 50, y: 35, target: u, nextThink: Infinity })
  b.boxes = []
  b.rng = () => 0.5
  b.fire(u, v)
  const r = Object.assign(b.rounds.pop()!, { x: 44, y: 35, z: 1.3, vx: 800, vy: 0, vz: 0 })
  return { b, v, r }
}

test('the narrow section between two tears is still solid off axis', () => {
  const c = shapeChannel(channel([0, 0, 0], [1, 0, 0], 0.02), [0.03, 0.004, 0.03], 1.4, 0)
  const along = openings([c], [-1, 0, 0], [1, 0, 0], 0, 3)
  close(along[0].start, 1)
  close(along[0].end, 2)
  const separate = openings([c], [0, 0.016, 0], [1, 0, 0], 0, 1)
  assert.equal(separate.length, 2)
  assert.ok(separate[0].end < 0.5 && separate[1].start > 0.5)
  assert.deepEqual(openings([c], [0, 0.09, 0], [1, 0, 0], 0, 1), [])
})

test('the live flow budget changes with stance and movement but never edits the original channel', () => {
  const { b, r, v } = setup()
  b.fly(r)
  const hit = r.shot.impacts![0]
  const c = hit.strike.response!.channel!
  const snapshot = structuredClone(c)
  assert.ok(new Set(c.profile?.radii).size > 3)
  const w = v.wounds.find((w) => w.flow)!
  const f = w.flow!
  for (let tick = 0; tick < 80; tick++) {
    if (tick === 28) v.stance = 'Prone'
    v.moving = tick % 10 < 4
    advanceFluid(v, tick / hz, 1 / hz, 0.01)
  }
  close(
    v.wounds.reduce((s, w) => s + (w.flow?.lost ?? 0), 0),
    0.8,
  )
  assert.ok(f.drained > 0 && sum(f.retained) > 0)
  close(f.lost, sum(f.retained) + f.drained)
  const drained = f.drained
  w.dressed = true
  advanceFluid(v, 3, 1 / hz, 0)
  close(f.drained, drained)
  assert.deepEqual(c, snapshot)
  const old = setup(true)
  old.b.fly(old.r)
  assert.equal(old.v.wounds[0].response!.channel!.profile, undefined)
  assert.equal(old.v.wounds[0].flow, undefined)
})

test('reversing gravity reverses the fluid gradient and high flux cannot overdraw a compartment', () => {
  const fresh = (): Flow => ({
    source: [0, 1, 0],
    retained: [0.3, 0.3, 0.3],
    capacity: [1, 1, 1],
    lost: 0.9,
    drained: 0,
    through: false,
  })
  const a = fresh(),
    b = fresh()
  transport(a, 0, 1, 0.02, false, true)
  transport(b, 0, -1, 0.02, false, true)
  assert.ok(a.retained[0] > a.retained[2] && b.retained[0] < b.retained[2])
  transport(a, 0.3, -1, 10, true, false)
  assert.ok(a.retained.every((q) => q >= 0))
  close(sum(a.retained) + a.drained, a.lost)
})

function roofRange(energy: number) {
  const { b, r } = setup()
  const house = building(b.map, 25, 35, 8, 6)
  b.boxes = [house]
  Object.assign(r, { x: 24, y: 33.5, z: house.base! + 4.2, vx: 0, vy: 0, vz: -60, energy })
  b.fly(r)
  return { house, b, r, hole: r.shot.contacts[0].roof!.hole! }
}
test('roof cracks follow the tile plane and only crossed tile loses resistance', () => {
  const { b, house, r, hole } = roofRange(1)
  assert.ok(hole.profile && hole.cracks?.length)
  const crack = hole.cracks[0]
  const x = 24 + crack.axis[0] * crack.length * 0.8
  const y = 33.5 + crack.axis[1] * crack.length * 0.8
  const cast = (x: number, y: number) =>
    roofContact(b.boxes, { ...r, x, y, z: house.base! + 4.2, roofPass: undefined }, [0, 0, -2], 1)
  const cracked = cast(x, y)!,
    intact = cast(24.65, 33.5)!
  assert.ok(cracked.cracked > 0)
  assert.ok(cracked.path[0].resistance < intact.path[0].resistance)
  close(cracked.path.at(-1)!.resistance, intact.path.at(-1)!.resistance)
  assert.equal(cast(24, 33.5), undefined)
  assert.notEqual(hole.radius, roofRange(0.11).hole.radius)
})
test('a bore ending in the backing cannot crack the untouched outer tile', () => {
  const { b, r } = setup()
  const house = building(b.map, 25, 35, 8, 6)
  b.boxes = [house]
  Object.assign(r, { x: 24, y: 33.5, z: house.base! + 3, vx: 0, vy: 0, vz: 60, energy: 0.03 })
  b.fly(r)
  const c = r.shot.contacts[0]
  assert.equal(c.result, 'Stopped')
  assert.equal(c.roof!.hole!.cracks!.length, 0)
})

test('a midspan fracture cuts shear and bending, shedding an unsupported length without singular reactions', () => {
  const wall: Box = { kind: 'masonry', x: 10, y: 10, w: 18, d: 0.65, h: 2.85 }
  wall.structure = {
    x: 10,
    y: 10,
    w: 18,
    d: 0.65,
    base: 0,
    health: [1, 0, 0, 0, 1, 1, 1, 1, 1],
    marks: [],
  }
  const old = loadSnapshot(wall, true, true)
  assert.ok(sum(old.load) > 1.8)
  const now = loadSnapshot(wall, true, true, true)
  assert.deepEqual(now.beam!.fractures!.map((f) => f.span).sort(), [0, 3])
  for (const f of now.beam!.fractures!) {
    assert.equal(now.beam!.demand[f.span], 0)
    assert.ok(f.demand > f.limit)
  }
  close(sum(now.load), 0)
  close(sum(now.weights), 0)
  assert.deepEqual(now.beam!.attached, [true, false, false, false, true, true, true, true, true])
  for (const i of [1, 2, 3]) {
    close(now.beam!.moment[i], 0)
    close(now.beam!.demand[i], 0)
  }
  assert.ok(now.load.every(Number.isFinite))
  assert.equal(old.beam!.fractures, undefined)
  assert.equal(loadSnapshot(wall, true, true, true).beam!.fractures!.length, 2)
})

test('severed eaves can still transfer load across the roof until their strips fall', () => {
  const boxes = building(0, 25, 35, 16, 12).shell!
  const frame = connectHouse(boxes)
  frame.walls.North.health.fill(0, 1, 3)
  const result = loadSnapshot(boxes[0], true, true, true)
  assert.equal(result.beam!.fractures!.length, 2)
  close(sum(result.faces!.flatMap((f) => f.load)), sum(result.faces!.flatMap((f) => f.weights)))
  assert.ok(sum(result.faces!.find((f) => f.face === 'South')!.load) > 1)
  frame.roof.dropped.add(1)
  frame.roof.dropped.add(2)
  const unloaded = loadSnapshot(boxes[0], true, true, true)
  close(sum(unloaded.faces!.flatMap((f) => f.load)), 0)
})

test('secondary fragments conserve mass and linear momentum and inherit paid passages', () => {
  const { r } = setup()
  const p: Fragment = {
    x: 1,
    y: 2,
    z: 3,
    angle: 0.8,
    width: 0.48,
    depth: 0.27,
    mass: 3,
    spin: 1,
    vx: 1,
    vy: 2,
    vz: -3,
    bounced: false,
    resting: false,
  }
  orient(p, 1, 2)
  const event: Collapse = {
    fragments: [p],
    cause: 'Impact',
    area: { x: 1, y: 2, h: 3, w: 2, d: 0.65, kind: 'masonry' },
    contacts: 0,
    strikes: [],
    section: 0,
    tick: 2,
    source: { tick: 2, shooter: 1, shot: 1, contact: 0 },
  }
  const arm = new Vector3(0.1, 0.03, 0)
  assert.equal(planSplit(event, p, arm, 0.01), undefined)
  const split = planSplit(event, p, arm, 0.8)!
  assert.ok(split)
  assert.equal(planSplit(event, p, arm, 0.8), undefined)
  r.fragmentPass = new Set([p])
  splitPieces([{ p, event, piece: 0 }], [r])
  assert.equal(event.fragments.length, 2)
  assert.equal(event.splits, 1)
  close(sum(event.fragments.map((q) => q.mass)), p.mass)
  for (const key of ['vx', 'vy', 'vz'] as const)
    close(sum(event.fragments.map((q) => q.mass * q[key])), p.mass * p[key])
  for (const q of event.fragments) {
    assert.ok(r.fragmentPass.has(q) && !q.resting)
    assert.ok(solid(q).top > q.z)
  }
})

test('the Belov Mill shot splits loose brick once per parent and reproduces the pieces after a rewind', () => {
  const plan = toPlan({ ...defaults(), map: 3, seed: 42822 })
  const b = new Battle(plan, '0.6.11')
  while (!b.outcome && b.tick < 2927) b.step()
  const shot = b.units[2].shotLog[29]
  const parts = shot.contacts.filter((c) => c.fragment?.split)
  assert.ok(parts.length > 0)
  const event = b.collapses[0]
  assert.equal(event.fragments.length, 16 + event.splits!)
  const copy = resume({ plan, commands: [], tick: 2926, rules: '0.6.11' }, false)
  copy.step()
  assert.deepEqual(copy.collapses, b.collapses)
  assert.deepEqual(copy.units[2].shotLog[29].contacts, shot.contacts)
})
