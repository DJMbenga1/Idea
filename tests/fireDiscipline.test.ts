import assert from 'node:assert/strict'
import { test } from 'node:test'
import { distance, Paths, piece } from '../src/arena'
import { daylight } from '../src/environment'
import { waitForFooting } from '../src/fireDiscipline'
import { intention } from '../src/judgment'
import { campaignRules, type Rules } from '../src/model'
import { currentContact, maintain, perceive } from '../src/perception'
import { heldShot, occurred } from '../src/review'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { spacedStep } from '../src/spacing'

function approach(side = 0, rules: Rules = campaignRules) {
  const s = defaults(daylight)
  s.map = 0
  for (const team of s.teams) {
    team.roster.length = 2
    team.radio = 'Silent'
  }
  const b = new Battle(toPlan(s, true), rules)
  b.environment!.boxes = b.boxes = []
  b.environment!.changed()
  b.paths = new Paths([])
  b.tick = hz * 5
  for (const v of b.units) Object.assign(v, { x: 90, y: 62, post: undefined })
  const [u, mate] = b.units.filter((v) => v.side === side)
  const v = b.units.find((v) => v.side !== side)!
  const step = side ? -1 : 1
  Object.assign(u, {
    x: 50,
    y: 35,
    trait: 'Methodical',
    moving: true,
    velocity: { x: 2.3 * step, y: 0 },
    goal: { x: 50 + step * 10, y: 35 },
    advancing: true,
  })
  Object.assign(v, { x: 50 + step * 19, y: 35 })
  perceive(b, u)
  assert(u.target === v)
  u.nextThink = b.time + 5
  u.mind.readyAt = b.time
  u.aimed = 2
  u.cool = 0
  const tick = () => {
    b.tick++
    b.update(u)
  }
  return { b, u, v, mate, step, tick }
}

test('both teams pass up a running shot, brake normally and fire after settling', () => {
  for (const side of [0, 1]) {
    const { b, u, tick } = approach(side)
    const mag = u.mag
    tick()
    assert.equal(u.shots, 0)
    assert.equal(u.mag, mag)
    assert.equal(intention(b, u).title, 'Wait for a steadier shot')
    assert(heldShot(b) === u)
    assert(occurred(b, u, 'held shot'))
    u.advancing = false
    tick()
    assert(u.moving)
    while (u.moving && b.time < 6) tick()
    assert.equal(u.shots, 0)
    assert.equal(u.state, 'Steadying weapon')
    while (!u.shots && b.time < 6) tick()
    assert.equal(u.shots, 1)
    assert.equal(u.shotLog[0].moving, false)
    assert(!u.mind.firePause)
    const old = approach(side, '0.17.0')
    old.tick()
    assert.equal(old.u.shots, 1)
    assert(!heldShot(old.b))
  }
})

test('a pause does not authorize a shot across a teammate or preserve a lost sighting', () => {
  const { b, u, v, mate, step, tick } = approach()
  tick()
  u.advancing = false
  Object.assign(mate, { x: u.x + step * 4, y: u.y })
  for (let i = 0; i < hz / 2; i++) tick()
  assert.equal(u.shots, 0)
  assert.equal(u.state, 'Checking fire')
  v.x = u.x - 4
  maintain(b, u)
  tick()
  assert(!u.target && !u.mind.firePause)
  assert.equal(u.shots, 0)
})

test('range, temperament, a guard assignment and incoming fire change moving shot decisions', () => {
  for (const scene of ['close', 'bold', 'guard', 'threat', 'reckless', 'cautious']) {
    const { u, v, b } = approach()
    v.x = u.x + (scene === 'close' ? 8 : 16)
    if (scene === 'bold') u.trait = 'Assertive'
    if (scene === 'cautious') u.trait = 'Cautious'
    if (scene === 'guard') u.mind.team.covering = 0
    if (scene === 'threat') u.lastThreat = b.time
    if (scene === 'reckless') Object.assign(u.human, { response: { kind: 'Reckless attack' } })
    assert.equal(waitForFooting(b, u, v), scene === 'cautious', scene)
  }
})

test('faction marksman and support weapons use the same footing rules as their base models', () => {
  for (const model of [4, 5, 6, 7, 8, 9]) {
    const { u, v, b } = approach()
    u.s.gun = model
    v.x = u.x + 10
    assert.equal(waitForFooting(b, u, v), [5, 7, 9].includes(model))
  }
})

test('a visible shot at a close friend can interrupt a careful crossing on either team', () => {
  for (const side of [0, 1]) {
    const { b, u, v, mate, step } = approach(side)
    assert(waitForFooting(b, u, v))
    u.s.bonds = { [mate.s.id]: 90 }
    Object.assign(mate, { x: u.x + step * 8, y: u.y + 7 })
    v.lastShot = b.time
    v.face = Math.atan2(mate.y - v.y, mate.x - v.x)
    perceive(b, u)
    assert(currentContact(u)?.allyAtRisk)
    assert(!waitForFooting(b, u, v))
    mate.x = u.x - step * 10
    perceive(b, u)
    assert(!currentContact(u)?.allyAtRisk)
    assert(waitForFooting(b, u, v))
  }
})

test('a long unsupported crossing permits a short return burst but a covered mover can keep going', () => {
  const { b, u, v } = approach()
  assert(waitForFooting(b, u, v))
  b.tick += hz * 1.5
  u.mind.team.support = 0
  assert(waitForFooting(b, u, v))
  u.mind.team.support = undefined
  assert(!waitForFooting(b, u, v))
  const second = approach()
  second.u.lastThreat = second.b.time
  second.tick()
  assert.equal(second.u.shots, 1)
  assert.equal(second.u.burst, 0)
})

test('tight spacing lasts long enough to pass just the blocker, retaining the physical limit', () => {
  const { b, u, mate } = approach()
  // One short step is legal after waiting. Keep that clearance on the next tick.
  Object.assign(mate, { x: u.x + 1.3, y: u.y })
  const p = { x: u.x + 1.2, y: u.y }
  const next = () => spacedStep(b, u, p, distance(u, p), 0.05)
  u.mind.yieldSince = b.time - 0.3
  const first = next()
  assert(first)
  u.x = first.x
  u.mind.yieldSince = -1
  b.tick++
  const pass = next()
  assert(pass && pass.x > u.x)
  mate.x = u.x + 0.86
  const stop = next()
  assert(!stop || distance(stop, mate) >= 0.86)
  mate.x = u.x + 1.3
  b.tick += hz
  const expired = next()
  assert(!expired || expired.x <= u.x)
})

test('a soldier can accept an adjacent protected spot without moving the occupied waypoint', () => {
  for (const protectedSide of [true, false]) {
    const { b, u, mate } = approach()
    const box = piece({ shape: 'vertical', x: u.x + (protectedSide ? 1.5 : -1.5), y: u.y })
    b.boxes = [box]
    u.mind.shelter = box
    const stop = { x: u.x, y: u.y + 0.6 }
    u.cover = stop
    u.path = [stop]
    Object.assign(mate, { x: u.x, y: u.y + 0.87, moving: false })
    u.mind.yieldSince = b.time - 0.5
    const goal = { ...u.goal }
    spacedStep(b, u, stop, 0.6, 0.05)
    assert.equal(u.cover === stop, !protectedSide)
    assert.deepEqual(u.goal, goal)
    if (protectedSide) assert.equal(distance(u, u.cover), 0)
  }
})

test('a held shot is reviewable from the tick before it and remains deterministic on replay', () => {
  const s = defaults(daylight)
  s.map = 0
  // Keep the original crossing in each recorded ruleset. Taking shelter
  // under fire now changes which soldier gets the first open running shot.
  for (const [rules, soldier, deadline] of [
    ['0.21.0', 'Evan Hayes', 21],
    ['0.22.0', 'Karim Nasser', 41],
    ['0.26.0', 'Rafael Costa', 29],
    ['0.27.0', 'Rafael Costa', 31],
    ['0.30.0', 'Noah Cole', 58],
    [campaignRules, 'Moussa Traoré', 40],
  ] as const) {
    const b = new Battle(toPlan(rules === campaignRules ? { ...s, seed: 42825 } : s, true), rules)
    while (b.time < deadline && !b.outcome && !heldShot(b)) b.step()
    const actor = heldShot(b)
    assert(actor)
    assert.equal(actor.s.name, soldier)
    const copy = resume(
      JSON.parse(JSON.stringify({ plan: b.plan, commands: b.orders, tick: b.tick - 1, rules: b.rules })),
      false,
    )
    assert(!heldShot(copy))
    copy.step()
    assert.equal(heldShot(copy)?.s.id, actor.s.id)
    for (let i = 0; i < hz * 3; i++) {
      copy.step()
      b.step()
    }
    const state = (sim: Battle) =>
      sim.units.map((v) => [v.x, v.y, v.mind.passing, v.mind.firePause, v.state, v.mag, v.shots])
    assert.deepEqual(state(copy), state(b))
    assert.deepEqual(copy.events, b.events)
  }
})
