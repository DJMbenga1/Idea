import test from 'node:test'
import assert from 'node:assert/strict'
import { building } from '../src/arena'
import { channel, openings } from '../src/channels'
import type { Collapse, Fragment } from '../src/collapse'
import { bodyHit, collisionBody, type Vec } from '../src/body'
import { traceAnatomy } from '../src/anatomy'
import { permanentTrack, responseAt } from '../src/deformation'
import { advanceRounds, wound } from '../src/physics'
import { connectHouse, loadSnapshot } from '../src/structure'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume, type Round } from '../src/sim'
import { orient, rotate } from '../src/tumble'

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b)
function setup(old = false) {
  const s = defaults()
  for (const t of s.teams) t.roster.length = 1
  const b = new Battle(toPlan(s), old ? '0.6.9' : undefined)
  const [u, v] = b.units
  Object.assign(u, { x: 10, y: 35, target: v, nextThink: Infinity })
  Object.assign(v, { x: 50, y: 35, target: u, nextThink: Infinity })
  b.boxes = []
  b.rng = () => 0.5
  b.fire(u, v)
  const template = b.rounds.pop()!
  function round(values: Partial<Round> = {}): Round {
    const shot = structuredClone(template.shot)
    return {
      ...template,
      shot,
      near: new Set(),
      pierced: new Set(),
      x: 44,
      y: 35,
      z: 1.3,
      vx: 800,
      vy: 0,
      vz: 0,
      ...values,
    }
  }
  return { b, u, v, round }
}

test('overlapping finite channels remove only the union of the missing material', () => {
  const a = channel([0, 0, 0], [0.3, 0, 0], 0.01),
    b = channel([0.2, 0, 0], [0.2, 0, 0], 0.01)
  const [s] = openings([a, b], [-1, 0, 0], [1, 0, 0], 0, 2)
  close(s.start, 1)
  close(s.end, 1.4)
  const [cross] = openings([a], [0.1, -0.5, 0], [0, 1, 0], 0, 1)
  close(cross.end - cross.start, 0.02)
  assert.equal(openings([a], [0.31, -0.5, 0], [0, 1, 0], 0, 1).length, 0)
})

test('a permanent channel outlives compression, follows the limb, and stops at the actual travel distance', () => {
  const { b, v, round } = setup()
  const r = round({ energy: 0.055 })
  b.fly(r)
  const { strike } = r.shot.impacts![0]
  const c = strike.response!.channel!
  close(c.length, strike.tissue!.track!.traveled)
  assert.ok(c.length < strike.tissue!.depth)
  assert.equal(strike.body.volumes[strike.index].channels, undefined)
  const body = collisionBody(v, b.time + 1, true)
  const host = body.volumes.find((x) => x.region === strike.region && x.limb === strike.limb)!
  assert.equal(host.strains, undefined)
  assert.deepEqual(host.channels, [c])
  v.stance = 'Prone'
  const posed = collisionBody(v, b.time + 2, true)
  assert.deepEqual(
    posed.volumes.find((x) => x.region === host.region && x.limb === host.limb)!.channels,
    [c],
  )
  assert.ok(posed.volumes.filter((x) => x.limb !== host.limb).every((x) => !x.channels))
  // The original snapshot has no channel. Reconstruct an identical pose
  // to isolate the difference in the energy paid along the track.
  const copy = structuredClone(strike)
  copy.body.volumes[copy.index].channels = [c]
  const after = traceAnatomy(copy, 1).track
  assert.equal(after.layers[0].kind, 'Channel')
  close(after.layers[0].end, c.length)
  close(after.layers[0].absorbed, 0)
  assert.ok(after.remainder > traceAnatomy(strike, 1).track.remainder)
})

test('a repeated ray sees missing material but a nearby ray still meets intact tissue', () => {
  const { v } = setup()
  const a: Vec = [-1, 0, 1.3],
    d: Vec = [2, 0, 0]
  const hit = bodyHit(v, 0, a, d, 1, true)!
  const vol = hit.body.volumes[hit.index]
  assert.ok('radii' in vol.shape)
  const before = traceAnatomy(hit, 3)
  hit.tissue = before
  const response = responseAt(hit, 0, 0)
  const c = permanentTrack(hit)!
  vol.channels = [c]
  const repeated = traceAnatomy(hit, 1)
  close(repeated.track.remainder, 1)
  close(repeated.track.trauma + repeated.track.bleeding, 0)
  vol.channels = [{ ...c, origin: [c.origin[0], c.origin[1] + 0.15, c.origin[2]] }]
  close(traceAnatomy(hit, 3).track.remainder, before.track.remainder)
  assert.ok(response.peak > 0)
})

function houseRange(old = false) {
  const { b, round } = setup(old)
  const house = building(b.map, 25, 35, 8, 6)
  b.boxes = [house]
  const shot = (x = 24, energy = 1, z = 4.2) =>
    round({ x, y: 33.5, z: house.base! + z, vx: 0, vy: 0, vz: -60, energy })
  return { b, house, shot, roof: house.shell![0].roof! }
}
test('the next round in the same tick can pass through the exact roof puncture, while adjacent tile survives', () => {
  const { b, roof, shot } = houseRange()
  const first = shot(),
    second = shot(24, 1, 4.3),
    next = shot(24.05)
  advanceRounds(b, [second, first, next], 1 / hz)
  assert.equal(first.shot.contacts[0].result, 'Penetrated')
  close(first.shot.contacts[0].roof!.hole!.depth, 0.12)
  assert.equal(second.shot.contacts.length, 0)
  assert.equal(next.shot.contacts[0].roof!.hole!.number, 2)
  assert.equal(roof.holes!.get(2)!.length, 2)
  assert.equal(first.shot.contacts[0].roof!.hole!.number, 1)
})

test('a blind bore leaves its backing, and a subsequent penetration finishes the opening', () => {
  const { b, shot } = houseRange()
  const stop = shot(24, 0.11)
  b.fly(stop)
  const contact = stop.shot.contacts[0]
  assert.equal(contact.result, 'Stopped')
  const depth = contact.roof!.hole!.depth
  assert.ok(depth > 0 && depth < 0.12)
  const drill = shot()
  b.fly(drill)
  close(drill.shot.contacts[0].thickness! + depth, 0.12)
  const through = shot()
  b.fly(through)
  assert.deepEqual(through.shot.contacts, [])
})

test('a roof deflection does not drill a hole, and the last patch keeps its solid roof', () => {
  const { b, shot, house, roof } = houseRange()
  const skim = Object.assign(shot(), { z: house.base! + 3.7, vx: 40, vz: -3 })
  b.fly(skim)
  assert.equal(skim.shot.contacts[0].result, 'Deflected')
  assert.equal(roof.holes, undefined)
  const old = houseRange(true)
  const attempts = [old.shot(), old.shot()]
  for (const r of attempts) old.b.fly(r)
  assert.ok(attempts.every((r) => r.shot.contacts[0].result === 'Penetrated'))
  assert.equal(old.roof.holes, undefined)
})

test('a loaded header yields once, redistributes reaction and retains a bend after unloading', () => {
  const box = building(0, 25, 35, 14, 8).shell!
  const frame = connectHouse(box)
  frame.walls.North.health[3] = 0
  const elastic = loadSnapshot(box[0], true)
  assert.equal(elastic.beam!.plasticRotation, undefined)
  const first = loadSnapshot(box[0], true, true)
  const copy = structuredClone(first)
  assert.notDeepEqual(first.load, elastic.load)
  assert.ok(first.beam!.plasticRotation!.some((x) => Math.abs(x) > 0.001))
  assert.deepEqual(loadSnapshot(box[0], true, true), first)
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
  close(sum(first.faces!.flatMap((w) => w.weights)), sum(first.faces!.flatMap((w) => w.load)))
  frame.roof.dropped.add(3)
  const lighter = loadSnapshot(box[0], true, true)
  assert.ok(lighter.beam!.sag[3] < first.beam!.sag[3])
  frame.walls.North.health.fill(1)
  const rest = loadSnapshot(box[0], true, true)
  assert.ok(rest.beam!.sag.some((y) => Math.abs(y) > 1e-6))
  close(sum(rest.faces!.flatMap((w) => w.load)), 0)
  assert.deepEqual(first, copy)
})

function debrisRange(old = false) {
  const { b, round } = setup(old)
  const p: Fragment = {
    x: 25,
    y: 35,
    z: 1,
    width: 0.5,
    depth: 0.4,
    mass: 3,
    angle: 0,
    spin: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    resting: true,
    bounced: true,
  }
  orient(p, 0, 0)
  const event: Collapse = {
    tick: 0,
    source: { tick: 0, shooter: 0, shot: 0, contact: 0 },
    area: { kind: 'masonry', x: 24, y: 35, w: 2, d: 0.6, h: 2 },
    section: 0,
    cause: 'Impact',
    fragments: [p],
    settled: 1,
    contacts: 0,
    strikes: [],
  }
  b.collapses = [event]
  b.tick = 10
  const shot = (z = 1.18) => round({ x: 22, y: 35.06, z, vx: 240 })
  return { b, p, event, shot }
}

test('a shot into a settled fragment wakes the pile and transfers linear and angular momentum', () => {
  const { b, p, event, shot } = debrisRange()
  const r = shot()
  b.fly(r)
  const c = r.shot.contacts[0]
  assert.equal(c.material!.layers[0].name, 'Brick')
  assert.equal(c.fragment!.resting, true)
  assert.ok(!p.resting && p.vx > 0 && p.spin && p.pitchRate)
  assert.equal(event.settled, undefined)
  close(c.fragment!.impulse, p.mass * Math.hypot(p.vx, p.vy, p.vz))
  close(c.before - c.after, c.material!.layers[0].absorbed)
  assert.equal(event.shotHits, 1)
})

test('a rotating fragment can intercept a shot above its former top and one passage is billed only once', () => {
  const { b, p, shot } = debrisRange()
  const high = shot(1.33)
  b.fly(high)
  assert.equal(high.shot.contacts.length, 0)
  p.pitchRate = Math.PI / 2
  rotate(p, 1)
  p.pitchRate = 0
  const r = shot(1.33)
  Object.assign(r, { x: 24.86, vx: 7 })
  b.fly(r)
  assert.equal(r.shot.contacts[0].result, 'Penetrated')
  b.fly(r)
  assert.equal(r.shot.contacts.length, 1)
  const old = debrisRange(true)
  const legacy = old.shot()
  old.b.fly(legacy)
  assert.deepEqual(legacy.shot.contacts, [])
})

test('a round following an open channel spends no energy and cannot inflict a second wound', () => {
  const { b, v, u, round } = setup()
  const hit = bodyHit(v, 0, [-1, 0, 1.3], [2, 0, 0], 1, true)!
  const before = traceAnatomy(hit, 3)
  hit.tissue = before
  const channel = permanentTrack(hit)!
  hit.body.volumes[hit.index].channels = [channel]
  hit.plate = undefined
  const r = round()
  wound(b, v, r, hit)
  assert.equal(r.shot.contacts[0].result, 'Through')
  close(r.shot.contacts[0].after, r.shot.contacts[0].before)
  assert.equal(v.wounds.length, 0)
  assert.equal(v.trauma, 0)
  assert.equal(u.hits, 0)
})

test('legacy 0.6.9 keeps elastic joints and transient strain only', () => {
  const { b, v, round } = setup(true)
  b.fly(round())
  assert.ok(v.wounds.length > 0 && v.wounds.every((w) => w.response && !w.response.channel))
  const walls = building(b.map, 25, 35, 14, 8).shell!
  const frame = connectHouse(walls)
  frame.walls.North.health[3] = 0
  const elastic = loadSnapshot(walls[0], true)
  assert.ok(elastic.beam && !elastic.beam.plasticRotation)
  assert.equal(frame.walls.North.hinges, undefined)
})

test('the first obstruction wins between a bullet, loose debris and a standing wall', () => {
  const { b, shot, event } = debrisRange()
  b.boxes = [{ kind: 'masonry', x: 23, y: 33, w: 0.7, d: 4, h: 2.5, integrity: 3.25 }]
  const r = shot()
  b.fly(r)
  assert.equal(r.shot.contacts[0].surface, 'masonry')
  assert.equal(r.shot.contacts[0].result, 'Stopped')
  assert.equal(event.shotHits, undefined)
  assert.ok(event.fragments[0].resting)
})

test('a later projectile in the same flight queue sees the new channel without editing the first review', () => {
  const { b, round } = setup()
  const first = round(),
    second = round()
  advanceRounds(b, [first, second], 1 / hz)
  const original = first.shot.impacts![0].strike
  const repeat = second.shot.impacts![0].strike
  assert.ok(original.response?.channel)
  assert.ok(original.tissue!.track!.layers.every((l) => l.kind !== 'Channel'))
  assert.ok(repeat.tissue!.track!.layers.some((l) => l.kind === 'Channel'))
  assert.ok(second.shot.contacts[0].after > first.shot.contacts[0].after)
})

test('a moving fragment can enter the path during a flight step', () => {
  const { b, p, event, shot } = debrisRange()
  Object.assign(p, { y: 34.76, vy: 20, resting: false })
  event.settled = undefined
  const r = shot()
  b.fly(r)
  assert.equal(r.shot.contacts[0].fragment?.resting, false)
  assert.ok(r.shot.contacts[0].fragment!.impulse > 0)
})

test('Belov Mill produces the same two debris contacts on replay and retains the source collapse', () => {
  const plan = toPlan({ ...defaults(), map: 3, seed: 42822 })
  const b = new Battle(plan, '0.6.10')
  while (!b.outcome && b.tick < 2927) b.step()
  const contacts = b.units[2].shotLog[29].contacts.filter((c) => c.fragment)
  assert.deepEqual(
    contacts.map((c) => [c.fragment!.piece, c.result]),
    [
      [10, 'Penetrated'],
      [2, 'Stopped'],
    ],
  )
  assert.ok(contacts[1].before <= contacts[0].after)
  const event = b.collapses[0]
  assert.equal(event.shotHits, 2)
  assert.ok(event.loads!.beam!.plasticRotation?.some(Boolean))
  const copy = resume({ plan, commands: [], tick: 2926, rules: '0.6.10' }, false)
  assert.equal(copy.collapses[0].shotHits, undefined)
  copy.step()
  assert.deepEqual(copy.units[2].shotLog[29].contacts, b.units[2].shotLog[29].contacts)
  assert.deepEqual(copy.collapses, b.collapses)
})
