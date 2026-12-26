import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Paths, distance, type Box } from '../src/arena'
import { protects } from '../src/cover'
import { daylight } from '../src/environment'
import { takeFire, underFire, coverStrike } from '../src/firePressure'
import { intention } from '../src/judgment'
import { campaignRules, type Rules } from '../src/model'
import { fieldEvent, occurred, underFireEvent } from '../src/review'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { sidestep, think } from '../src/tactics'

function lane(side = 0, gap = 1, rules: Rules = campaignRules) {
  const s = defaults(daylight)
  s.map = 0
  for (const team of s.teams) {
    team.roster.length = 2
    team.order = 'Advance'
    team.radio = 'Silent'
    for (const slot of team.roster) slot.level = 0
  }
  const b = new Battle(toPlan(s, true), rules)
  b.tick = hz * 5
  const sign = side ? -1 : 1
  const wall: Box = { kind: 'stone', x: side ? 49 - gap : 50 + gap, y: 33, w: 1, d: 4, h: 2 }
  const terrain = (boxes: Box[]) => {
    b.paths = new Paths(boxes)
    b.boxes = b.environment!.boxes = boxes
    b.environment!.changed()
  }
  terrain([wall])
  for (const v of b.units) Object.assign(v, { x: 50 - sign * 24, y: 63, post: undefined })
  const [u, mate] = b.units.filter((v) => v.side === side)
  const enemy = b.units.find((v) => v.side !== side)!
  Object.assign(u, {
    x: 50,
    y: 35,
    goal: { x: 50 + sign * 22, y: 35 },
    trait: 'Methodical',
    nextThink: 0,
    advancing: true,
  })
  const incoming = () => takeFire(b, u, side ? 0 : Math.PI, 'Incoming fire')
  const tick = () => {
    b.tick++
    b.update(u)
  }
  // The first round out of nowhere takes a moment to understand.
  const flinch = (low: 'Prone' | 'Crouching' = 'Prone') => {
    if (low === 'Prone') assert.notEqual(u.stance, low)
    for (let i = 0; i < hz && u.stance !== low; i++) tick()
    assert.equal(u.stance, low)
  }
  return { b, u, enemy, mate, wall, sign, incoming, terrain, tick, flinch }
}

test('on both teams a stopped bullet warns a nearby defender without locating the shooter', () => {
  for (const side of [0, 1]) {
    const { b, u, mate, enemy, wall, sign, tick, flinch } = lane(side)
    Object.assign(enemy, { x: 50 + sign * 22, y: 35 })
    Object.assign(mate, { x: u.x - sign * 3, y: 35 })
    b.fire(enemy, u)
    const r = b.rounds.at(-1)!
    Object.assign(r, { x: 50 + sign * 7, y: 35, z: 1.1, vx: -sign * 710, vy: 0, vz: 0, energy: 0.3 })
    const seen = u.mind.contacts.length
    assert(!b.fly(r))
    assert.equal(r.shot.contacts.at(-1)?.result, 'Stopped')
    assert.equal(u.mind.contacts.length, seen)
    assert.equal(underFire(b, u)?.source, 'Cover hit')
    assert(!underFire(b, mate))
    tick()
    // The wall is high enough to hide him on one knee.
    flinch('Crouching')
    assert(!u.target && !u.advancing)
    assert.equal(u.mind.shelter, wall)
    assert.equal(intention(b, u).title, 'Wait out fire')
    assert.equal(u.stance, 'Crouching')
    assert.equal(u.shots, 0)
  }
})

test('shots on another storey, friendly shots and a round already felt in passing do not add pressure', () => {
  for (const scene of ['upstairs', 'friendly', 'already passed', 'wrong side']) {
    const { b, u, enemy, mate, wall } = lane()
    b.fire(scene === 'friendly' ? mate : enemy, u)
    const r = b.rounds.at(-1)!
    Object.assign(r, { x: 52, y: 35, z: 1.1, vx: scene === 'wrong side' ? 700 : -700, vy: 0, vz: 0 })
    if (scene === 'upstairs') u.lift = 3.15
    if (scene === 'already passed') r.near.add(u)
    coverStrike(b, r, wall)
    assert(!underFire(b, u), scene)
  }
})

test('Hustle, a new objective and an obstructed shot cannot send a defender out during sustained fire', () => {
  for (const side of [0, 1]) {
    const { b, u, wall, incoming, enemy, tick } = lane(side)
    // Keep the far side quiet so the lull has no competing target.
    for (const v of b.units) if (v.side !== side) v.reserve = true
    u.preparation = { pace: 'Hustle', fire: 'Snap' }
    u.cover = { x: u.x, y: u.y }
    u.mind.shelter = wall
    u.mind.coverGoal = { x: 10, y: 10 }
    u.leaveAt = b.time - 1
    incoming()
    const first = underFire(b, u)!
    for (let i = 0; i < 5 * hz; i++) {
      if (i % hz === hz - 1) incoming()
      tick()
      sidestep(b, u, enemy)
      assert(u.cover && u.mind.shelter === wall)
      assert(!u.advancing && !u.moving)
      assert.equal(u.x, 50)
    }
    assert(b.time > first.until)
    const last = underFire(b, u)!
    assert(last.until > first.until)
    b.tick = Math.ceil(last.until * hz)
    assert(!underFire(b, u))
    think(b, u)
    assert(!u.advancing, 'nobody walks out the moment it goes quiet')
    const lull = b.time
    while (!u.advancing && b.time < lull + 25) tick()
    assert(u.advancing, 'resume the objective after a lull')
    assert(b.time > lull + 1)
  }
})

test('empty recruits reload behind the wall instead of following a stale route into fire', () => {
  for (const side of [0, 1]) {
    const { b, u, sign, incoming, tick } = lane(side)
    for (const v of b.units) if (v.side !== side) v.reserve = true
    u.inserted!.rounds = 0
    u.chamber = undefined
    const total = u.ammo
    u.cover = { x: u.x + sign * 5, y: 30 }
    u.path = [u.cover]
    incoming()
    tick()
    assert(u.reload > 0 && u.mind.refuge?.protected)
    assert.equal(intention(b, u).title, 'Reload in cover')
    for (let i = 0; i < hz * 5; i++) {
      if (i % hz === 0) incoming()
      tick()
      assert.equal(u.x, 50)
      assert.equal(u.y, 35)
      assert(!u.advancing && !u.moving)
    }
    assert(u.mag > 0 && u.reload === 0)
    assert.equal(u.mag + u.ammo, total)
    assert.equal(intention(b, u).title, 'Wait out fire')
  }
})

test('a recruit drops short of a long exposed crossing that a veteran can accept', () => {
  const result = [0, 18].map((ops) => {
    const { b, u, wall, incoming, tick, flinch } = lane(0, 6)
    // Isolate training from the embankment under the Karsk wall.
    Object.assign(b.environment!, { site: 1, banks: [] })
    wall.h = 1
    u.s.ops = ops
    incoming()
    tick()
    const f = structuredClone(underFire(b, u)!)
    if (!ops) flinch()
    return { u, f }
  })
  const [green, veteran] = result
  assert(green.f.until > veteran.f.until + 1 && green.f.lowUntil > veteran.f.lowUntil)
  assert(green.f.exposedLimit < veteran.f.exposedLimit)
  assert(!green.u.advancing && !green.u.cover)
  assert.equal(green.u.stance, 'Prone')
  assert.equal(green.u.mind.options[0].title, 'Get low')
  assert(veteran.u.cover && distance(veteran.u, veteran.u.cover) > 4)
  assert.equal(veteran.u.mind.options[0].title, 'Seek cover')
})

test('a pinned recruit can crawl to nearby shelter and must reconsider a breach or a change of bearing', () => {
  for (const lost of ['breach', 'flank']) {
    const { b, u, wall, terrain, incoming, tick } = lane(0, 2.6)
    u.stress = 60
    incoming()
    tick()
    assert(u.pinned && u.moving && u.cover && u.mind.shelter === wall)
    assert.equal(u.stance, 'Prone')
    assert(protects(b, wall, u.cover, underFire(b, u)!.bearing))
    assert(u.x > 50 && u.x < 50.02)
    if (lost === 'breach') terrain([])
    else takeFire(b, u, 0, 'Incoming fire')
    think(b, u)
    assert(!u.cover && !u.mind.shelter)
    assert.equal(u.mind.options[0].title, 'Get low')
  }
})

test('temperament affects patience and explicit withdrawal takes priority', () => {
  const { b, u, incoming } = lane()
  u.trait = 'Assertive'
  incoming()
  const bold = underFire(b, u)!
  u.mind.firePressure = undefined
  u.trait = 'Cautious'
  incoming()
  assert(underFire(b, u)!.until > bold.until)
  b.order = 'Withdraw'
  assert(!underFire(b, u))
})

test('observed fire interrupts an advance while the old rules do not create pressure events', () => {
  for (const rules of ['0.24.0', campaignRules] as const) {
    const { b, u, enemy, terrain, flinch } = lane(0, 1, rules)
    terrain([])
    Object.assign(enemy, { x: 68, y: 35, face: Math.PI, lastShot: b.time })
    think(b, u)
    assert(u.target === enemy)
    if (rules === '0.24.0') {
      assert(!underFire(b, u) && !underFireEvent(b))
    } else {
      assert.equal(underFire(b, u)?.source, 'Observed fire')
      assert(!u.advancing)
      assert(occurred(b, enemy, 'under fire'))
      flinch()
    }
  }
})

for (const rules of ['0.28.0', campaignRules] as const)
  test(
    'v' + rules + ' under fire is a field-wide replay event with a reproducible route to shelter',
    () => {
      const s = defaults(daylight)
      s.map = 0
      if (rules === campaignRules) s.seed = 42703
      const b = new Battle(toPlan(s, true), rules)
      while (!b.outcome && b.time < 25 && !underFireEvent(b)) b.step()
      const actor = underFireEvent(b)
      assert(actor && actor.cover && actor.mind.shelter)
      assert(fieldEvent('under fire') && occurred(b, b.units[0], 'under fire'))
      assert.equal(actor.mind.options[0].title, 'Seek cover')
      assert.equal(intention(b, actor).title, 'Seek cover')
      const start = distance(actor, actor.cover)
      const copy = resume(
        JSON.parse(
          JSON.stringify({ plan: b.plan, rules: b.rules, commands: b.orders, tick: b.tick - 1 }),
        ),
        false,
      )
      assert(!underFireEvent(copy))
      copy.step()
      assert.equal(underFireEvent(copy)?.s.id, actor.s.id)
      for (let i = 0; i < 2 * hz; i++) {
        b.step()
        copy.step()
        if (i === hz / 2 && rules === campaignRules) {
          assert.equal(intention(b, actor).title, 'Seek cover')
          assert(actor.cover && distance(actor, actor.cover) < start)
        }
      }
      const state = (sim: Battle) =>
        sim.units.map((u) => [u.x, u.y, u.shots, u.cover, u.mind.firePressure, u.stance, u.state])
      assert.deepEqual(state(b), state(copy))
    },
  )
