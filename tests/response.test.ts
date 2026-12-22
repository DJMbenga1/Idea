import test from 'node:test'
import assert from 'node:assert/strict'
import { building } from '../src/arena'
import { castVolume, collisionBody, type Vec } from '../src/body'
import type { Fragment } from '../src/collapse'
import { collide } from '../src/debris'
import { displacement, deform } from '../src/deformation'
import { prismContact } from '../src/prism'
import { roofContact } from '../src/roof'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { connectHouse, houseLoads, wallLoads } from '../src/structure'
import { orient, rotate, solid } from '../src/tumble'

function lane(legacy = false) {
  const s = defaults()
  for (const t of s.teams) t.roster.length = 1
  const b = new Battle(toPlan(s), legacy ? '0.6.8' : undefined)
  const [u, v] = b.units
  b.boxes = []
  Object.assign(u, { x: 10, y: 35, target: v, nextThink: Infinity })
  Object.assign(v, { x: 50, y: 35, target: u, nextThink: Infinity })
  b.rng = () => 0.5
  b.fire(u, v)
  const r = Object.assign(b.rounds[0], { x: 44, y: 35, z: 1.3, vx: 800, vy: 0, vz: 0 })
  return { b, v, r }
}
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + ' vs ' + b)

test('a second cast sees the compressed region, then its original dimensions after recovery', () => {
  const { b, v, r } = lane()
  b.fly(r)
  const [arm, chest] = v.wounds
  assert.ok(arm.response && chest.blunt && chest.response)
  const response = arm.response
  close(displacement(response, 0), 0)
  close(displacement(response, response.rise), response.peak)
  assert.ok(response.peak > 0 && response.peak < response.length)
  const time = response.time + response.rise
  const body = collisionBody(v, time, true)
  const volume = body.volumes.find((x) => x.region === arm.region && x.limb === arm.limb)!
  const strain = volume.strains![0]
  const start = volume.center.map((x, i) => x - strain.axis[i]) as Vec
  const actual = castVolume(body, volume, start, strain.axis)
  const rest = castVolume(body, { ...volume, strains: undefined }, start, strain.axis)
  assert.ok(actual > rest && actual < Infinity)
  deform(deform(start, strain), strain, true).forEach((x, i) => close(x, start[i]))
  assert.ok(collisionBody(v, time + 1, true).volumes.every((x) => !x.strains))
  assert.ok(r.shot.impacts!.every((h) => h.strike.body.volumes.every((x) => !x.strains)))
})

function roofLane(legacy = false) {
  const { b, r } = lane(legacy)
  const house = building(b.map, 25, 35, 8, 6)
  b.boxes = [house]
  const roof = house.shell![0].roof!
  Object.assign(r, { x: 24, y: 33.5, z: house.base! + 4.2, vx: 0, vy: 0, vz: -60 })
  return { b, r, house, roof }
}

test('an intact roof takes tile then timber from outside, reversed after opening the house from inside', () => {
  const { b, r } = roofLane()
  assert.equal(b.fly(r), true)
  const [c] = r.shot.contacts
  assert.match(c.surface, /North roof · strip 2/)
  assert.equal(c.result, 'Penetrated')
  close(c.thickness!, 0.12)
  assert.deepEqual(
    c.material!.layers.map((l) => l.name),
    ['Tile', 'Timber'],
  )
  close(c.after + c.material!.layers.reduce((s, l) => s + l.absorbed, 0), c.before)
  const up = roofLane()
  connectHouse(up.house.shell!)
  up.b.boxes = up.house.shell!.slice(2)
  Object.assign(up.r, { z: up.house.base! + 3, vz: 60 })
  up.b.fly(up.r)
  assert.deepEqual(
    up.r.shot.contacts[0].material!.layers.map((l) => l.name),
    ['Timber', 'Tile'],
  )
})

test('a strip blocks during release, moves with the supports, then leaves an opening only in its own bay', () => {
  const { b, r, roof } = roofLane()
  const hit = () => roofContact(b.boxes, r, [0, 0, -2], 1)
  const top = hit()!
  roof.released.add(1)
  roof.North = roof.South = [0, 0.1, 0, 0]
  close(hit()!.t - top.t, 0.05)
  roof.dropped.add(1)
  assert.equal(hit(), undefined)
  r.x += 2
  assert.equal(hit()!.panel, 4)
})

test('a passage straddling a tick pays once, and an old checkpoint still ignores the roof', () => {
  const { b, r, house } = roofLane()
  Object.assign(r, { z: house.base! + 3.72, vz: -2 })
  for (let i = 0; i < 6; i++) b.fly(r)
  assert.equal(r.shot.contacts.length, 1)
  const old = roofLane(true)
  old.b.fly(old.r)
  assert.equal(old.r.shot.contacts.length, 0)
})

test('a grazing contact with the pitch reflects velocity across its sloping normal', () => {
  const { b, r, house } = roofLane()
  Object.assign(r, { z: house.base! + 3.7, vx: 40, vy: 0, vz: -3 })
  b.fly(r)
  assert.equal(r.shot.contacts[0].result, 'Deflected')
  assert.ok(r.vz > 0 && r.vy < 0 && r.energy < 0.5)
})

test('connected bending elements redistribute weight, conserve reactions and bend more over wider gaps', () => {
  const box = building(0, 25, 35, 14, 8)
  const frame = connectHouse(box.shell!)
  const wall = frame.walls.North
  wall.health[3] = 0
  const single = wallLoads(box.shell![0], wall, true)
  assert.ok(single.beam!.sag[3] > single.beam!.sag[2])
  close(single.beam!.slope[3], 0)
  wall.health[2] = wall.health[4] = 0
  const gap = wallLoads(box.shell![0], wall, true)
  assert.ok(gap.beam!.sag[3] > single.beam!.sag[3])
  assert.ok(gap.beam!.moment.some((x) => Math.abs(x) > 0.001))
  const rows = houseLoads(frame, true)
  assert.notDeepEqual(rows[0].load, houseLoads(frame)[0].load)
  const sum = (n: number[]) => n.reduce((a, b) => a + b, 0)
  close(sum(rows.flatMap((r) => r.weights)), sum(rows.flatMap((r) => r.load)))
  for (const row of rows) assert.ok(row.beam!.sag.every(Number.isFinite))
})

function piece(x: number, y: number, z: number): Fragment {
  const p = {
    x,
    y,
    z,
    width: 1,
    depth: 0.5,
    angle: 0,
    spin: 0,
    mass: 2,
    vx: 0,
    vy: 0,
    vz: 0,
    bounced: false,
    resting: false,
  }
  orient(p, 0, 0)
  return p
}
test('turning a fragment onto its end changes both the vertical and horizontal contact limits', () => {
  const a = piece(0, 0, 0),
    b = piece(0.7, 0, 0),
    c = piece(0, 0, 0.6)
  assert.ok(prismContact(a, b))
  assert.equal(prismContact(a, c), undefined)
  a.pitchRate = Math.PI / 2
  rotate(a, 1)
  close(solid(a).top, 1)
  assert.equal(prismContact(a, b), undefined)
  assert.ok(prismContact(a, c))
  a.spin = 2
  a.rollRate = 4
  for (let i = 0; i < 500; i++) rotate(a, 0.015)
  close(Math.hypot(...a.rotation!), 1)
})

test('off-center vertical contact transfers angular velocity on two axes without creating linear momentum', () => {
  const a = piece(0, 0, 0),
    c = piece(0.25, 0.15, 0.21)
  c.vz = -3
  const { b } = lane()
  assert.ok(collide(b, a, c) > 0)
  assert.ok(a.rollRate && a.pitchRate && c.rollRate && c.pitchRate)
  close(a.vz + c.vz, -3)
  assert.equal(collide(b, a, c), 0)
})

test('Karsk Valley replay records the struck pitch, contact angle, energy and layer order', () => {
  const plan = toPlan({ ...defaults(), map: 0, seed: 42833 })
  const b = new Battle(plan, '0.6.11')
  while (!b.outcome && b.tick < 2056) b.step()
  const shot = b.units[4].shotLog[21]
  const hit = shot.contacts[0]
  assert.equal(hit.roof?.face, 'South')
  assert.equal(hit.roof?.section, 3)
  assert.ok(hit.roof?.hole && hit.roof.hole.depth < hit.thickness!)
  assert.deepEqual(
    hit.material!.layers.map((l) => l.name),
    ['Timber', 'Tile'],
  )
  assert.equal(hit.result, 'Stopped')
  assert.ok(hit.incidence! > 0.16 && hit.incidence! < 0.17)
  close(
    hit.material!.layers.reduce((sum, l) => sum + l.absorbed, 0),
    hit.before,
  )
  assert.equal(hit.after, 0)
  assert.equal(shot.endTick, 2056)
})
