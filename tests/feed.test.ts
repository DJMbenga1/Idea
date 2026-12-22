import assert from 'node:assert/strict'
import test from 'node:test'
import { pose, collisionBody } from '../src/body'
import { advanceClearance, advanceReload, beginReload, shareMagazine } from '../src/feed'
import { loadKg, malfunction } from '../src/handling'
import { weapons } from '../src/model'
import { occurred } from '../src/review'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'

function range() {
  const setup = defaults()
  setup.teams[0].roster[1].gun = setup.teams[0].roster[0].gun
  const b = new Battle(toPlan(setup))
  b.rng = () => 0.5
  b.boxes = []
  const [u, other, , , v] = b.units
  u.target = v
  u.nextThink = Infinity
  return { b, u, v, other }
}

test('an early reload preserves the chamber, magazine identity and weight through every phase', () => {
  const { b, u, v } = range()
  const capacity = weapons[u.s.gun].mag
  assert.equal(u.mag, capacity)
  assert.equal(u.inserted?.rounds, capacity - 1)
  for (let i = 0; i < capacity - 6; i++) b.fire(u, v)
  const mass = loadKg(u)
  const retained = u.chamber!
  const old = u.inserted!
  assert.deepEqual(retained, { source: 'G01-A', number: 25 })
  assert.equal(old.rounds, 5)
  assert.ok(beginReload(b, u, 3))
  assert.ok(!beginReload(b, u, 3))
  advanceReload(b, u, 1)
  assert.ok(!u.inserted)
  assert.ok(u.spares.includes(old))
  assert.equal(u.mag, 1)
  assert.equal(loadKg(u), mass)
  b.fire(u, v)
  assert.equal(u.shots, 24)
  u.stunnedUntil = 1
  b.update(u)
  assert.equal(u.reload, 2)
  assert.equal(u.chamber, retained)
  u.stunnedUntil = -1
  advanceReload(b, u, 1)
  assert.equal(u.swap?.phase, 'Finishing')
  b.fire(u, v)
  assert.equal(u.shots, 24)
  advanceReload(b, u, 1)
  assert.equal(loadKg(u), mass)
  assert.equal(u.mag, capacity + 1)
  assert.equal(u.chamber, retained)
  b.fire(u, v)
  const first = u.shotLog.at(-1)!.feed
  assert.equal(first.round, retained)
  assert.equal(first.load, mass)
  assert.equal(first.inserted, 'G01-B')
  assert.equal(first.rounds, capacity)
  b.fire(u, v)
  assert.deepEqual(u.shotLog.at(-1)!.feed.round, { source: 'G01-B', number: 1 })
  assert.equal(old.rounds, 5)
  assert.equal(first.rounds, capacity)
  assert.equal(u.mag + u.ammo + u.shots, 5 * capacity)
  assert.deepEqual(
    b.weaponEvents.map((e) => e.kind),
    ['Reload', 'Stowed', 'Inserted', 'Ready'],
  )
})

test('an empty reload drops only the empty shell and cannot fire before chambering', () => {
  const { b, u, v } = range()
  while (u.chamber) b.fire(u, v)
  assert.equal(u.mag, 0)
  const mass = loadKg(u)
  assert.ok(beginReload(b, u, 3))
  advanceReload(b, u, 1)
  assert.ok(Math.abs(mass - loadKg(u) - 0.18) < 1e-8)
  assert.equal(b.weaponEvents.at(-1)?.kind, 'Dropped')
  advanceReload(b, u, 1)
  assert.equal(u.mag, 30)
  assert.equal(u.chamber, undefined)
  b.fire(u, v)
  assert.equal(u.shots, 30)
  advanceReload(b, u, 1)
  assert.deepEqual(u.chamber, { source: 'G01-B', number: 1 })
  assert.equal(u.inserted?.rounds, 29)
  assert.equal(u.mag + u.ammo + u.shots, 150)
})

test('a blocked retained cartridge is retried, a dud is discarded, and neither emits a shot', () => {
  const { b, u, v } = range()
  b.fire(u, v)
  const retained = u.chamber!
  beginReload(b, u, 3)
  advanceReload(b, u, 3)
  const mass = loadKg(u)
  u.heat = 1
  b.rng = () => 0.02
  assert.ok(malfunction(b, u))
  assert.equal(u.blockedRound, retained)
  assert.equal(u.chamber, undefined)
  assert.ok(!malfunction(b, u))
  assert.ok(!beginReload(b, u, 3))
  b.fire(u, v)
  assert.equal(u.shots, 1)
  assert.equal(loadKg(u), mass)
  advanceClearance(b, u, 10)
  assert.equal(u.chamber, retained)
  assert.equal(u.inserted?.rounds, 30)
  b.rng = () => 0
  assert.ok(malfunction(b, u))
  assert.equal(u.duds, 1)
  assert.equal(u.mag, 30)
  assert.ok(loadKg(u) < mass)
  advanceClearance(b, u, 10)
  assert.deepEqual(u.chamber, { source: 'G01-B', number: 1 })
  assert.equal(u.inserted?.rounds, 29)
  assert.equal(b.rounds.length, 1)
  assert.equal(u.shotLog.length, 1)
  assert.equal(u.mag + u.ammo + u.shots + u.duds, 150)
})

test('a shared partial keeps its original cartridge numbers and cannot be passed twice', () => {
  const { b, u, v, other } = range()
  while (u.chamber) b.fire(u, v)
  u.spares = []
  other.target = v
  other.y = u.y
  for (let i = 0; i < 9; i++) b.fire(other, v)
  beginReload(b, other, 3)
  advanceReload(b, other, 1)
  shareMagazine(b, u)
  assert.equal(u.ammo, 0)
  advanceReload(b, other, 2)
  other.spares = other.spares.filter((m) => m.id === 'G02-A')
  const partial = other.spares[0]
  const sum = loadKg(u) + loadKg(other)
  shareMagazine(b, u)
  shareMagazine(b, u)
  assert.deepEqual(u.spares, [partial])
  assert.equal(other.spares.length, 0)
  assert.ok(Math.abs(sum - loadKg(u) - loadKg(other)) < 1e-8)
  assert.equal(b.weaponEvents.filter((e) => e.kind === 'Passed').length, 1)
  beginReload(b, u, 3)
  advanceReload(b, u, 3)
  b.fire(u, v)
  assert.deepEqual(u.shotLog.at(-1)!.feed.round, { source: 'G02-A', number: 11 })
  assert.deepEqual(other.chamber, { source: 'G02-A', number: 10 })
})

test('rewinding two overlapping feed jams restores each blocked cartridge at its own tick', () => {
  const plan = toPlan({ ...defaults(), map: 0, seed: 42836 })
  const b = new Battle(plan, '0.6.11')
  while (!b.outcome && b.weaponEvents.length < 4) b.step()
  const [jam, second] = b.weaponEvents
  assert.equal(jam.kind, 'Feed jam')
  assert.equal(second.kind, 'Feed jam')
  const copy = resume({ plan, rules: b.rules, tick: jam.tick - 1, commands: [] }, false)
  assert.equal(copy.weaponEvents.length, 0)
  copy.step()
  assert.ok(occurred(copy, copy.units[7], 'malfunction'))
  assert.deepEqual(copy.weaponEvents, [jam])
  while (!copy.outcome && copy.tick < second.tick) copy.step()
  assert.deepEqual(copy.units[3].blockedRound, { source: 'G04-A', number: 1 })
  assert.deepEqual(copy.units[2].blockedRound, { source: 'G03-A', number: 9 })
  while (!copy.outcome && copy.tick < b.tick) copy.step()
  assert.deepEqual(copy.weaponEvents, b.weaponEvents)
  assert.equal(jam.tick / hz, 11.475)
})

test('v0.6.7 replay · a rewind during a misfire or reload never borrows later cartridges or events', () => {
  const plan = toPlan({ ...defaults(), map: 0, seed: 42834 })
  const b = new Battle(plan, '0.6.7')
  while (!b.outcome) b.step()
  const misfire = b.weaponEvents.find((e) => e.kind === 'Misfire')!
  const reload = b.weaponEvents.find((e) => e.kind === 'Reload' && e.retained)!
  const at = (tick: number) => resume({ plan, rules: '0.6.7', tick, commands: [] }, false)
  const copy = at(misfire.tick - 1)
  assert.equal(copy.weaponEvents.length, 0)
  copy.step()
  assert.equal(copy.units[2].duds, 1)
  assert.deepEqual(copy.weaponEvents, [misfire])
  while (!copy.outcome && copy.tick < reload.tick) copy.step()
  assert.ok(occurred(copy, copy.units[7], 'reload'))
  const u = copy.units[2]
  while (u.swap?.phase === 'Removing') copy.step()
  const middle = at(copy.tick)
  assert.deepEqual(middle.weaponEvents, copy.weaponEvents)
  assert.equal(middle.units[2].inserted, undefined)
  assert.deepEqual(middle.units[2].chamber, { source: 'G03-A', number: 37 })
  assert.equal(middle.units[2].shots, 35)
  while (!middle.outcome) middle.step()
  assert.deepEqual(middle.weaponEvents, b.weaponEvents)
  assert.deepEqual(middle.units[2].shotLog, b.units[2].shotLog)
  assert.equal(middle.units[2].shotLog[35].feed.inserted, 'G03-B')
  assert.equal(middle.units[2].shotLog[35].feed.round.number, 37)
})

test('the support hand and collision volume move with the reload clock, even while prone', () => {
  const { b, u, v } = range()
  u.stance = 'Prone'
  b.fire(u, v)
  beginReload(b, u, 3)
  advanceReload(b, u, 1)
  const well = pose(u, 1).limbs[0].hand
  advanceReload(b, u, 0.5)
  const middle = pose(u, 1)
  const hand = middle.limbs[0].hand
  assert.ok(well[0] - hand[0] > 0.35)
  assert.ok(middle.barrel(weapons[u.s.gun].length)[2] > 0)
  assert.deepEqual(pose(u, 3).limbs[0].hand, hand)
  const volume = collisionBody(u, 1).volumes.find((v) => v.region === 'hand' && v.limb === 'left arm')
  assert.deepEqual(volume?.center, hand)
  advanceReload(b, u, 0.5)
  assert.deepEqual(pose(u, 1).limbs[0].hand, well)
})
