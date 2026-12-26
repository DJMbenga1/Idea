import assert from 'node:assert/strict'
import { test } from 'node:test'
import { distance, Paths } from '../src/arena'
import { checkingFlank, considerFlank } from '../src/attention'
import { gaze, headPose } from '../src/body'
import { assess, changeStance } from '../src/care'
import { daylight } from '../src/environment'
import { intention } from '../src/judgment'
import { campaignRules, type Rules } from '../src/model'
import { moveUnit } from '../src/motion'
import { maintain, noticeCasualty, perceive, senses } from '../src/perception'
import { occurred } from '../src/review'
import { defaults, perimeterDrill, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { think, turn } from '../src/tactics'
import { observeAllies } from '../src/temperament'

function patrol(side = 0, rules: Rules = campaignRules) {
  const s = defaults(daylight)
  s.map = 0
  for (const team of s.teams) {
    team.roster.length = 2
    team.radio = 'Silent'
    team.order = 'Hold'
  }
  const b = new Battle(toPlan(s, true), rules)
  b.environment!.boxes = b.boxes = []
  b.environment!.changed()
  b.paths = new Paths([])
  b.tick = 5 * hz
  for (const v of b.units) Object.assign(v, { x: 90, y: 64, post: undefined })
  const [u, mate] = b.units.filter((v) => v.side === side)
  const [rear, front] = b.units.filter((v) => v.side !== side)
  const step = side ? -1 : 1
  Object.assign(u, { x: 50, y: 35, trait: 'Watchful', goal: { x: 50, y: 35 } })
  Object.assign(rear, { x: 50 - step * 2, y: 35 })
  return { b, u, mate, rear, front, step }
}

test('both sides must turn to identify someone two metres behind them', () => {
  for (const side of [0, 1]) {
    const { b, u, rear, mate, step } = patrol(side)
    Object.assign(mate, { x: u.x - step, y: u.y - 1, reload: 2 })
    perceive(b, u)
    assert(!u.target)
    assert(!u.mind.contacts.length)
    assert(!u.mind.allies.length)
    for (let i = 0; i < hz; i++) turn(u, rear, 1 / hz)
    perceive(b, u)
    assert.equal(u.target, rear)
    assert.equal(u.mind.allies[0]?.busy, 'reload')
    u.face += Math.PI
    maintain(b, u)
    assert(!u.target)
    assert(!u.mind.contacts[0].visible)
    const old = patrol(side, '0.16.0')
    perceive(old.b, old.u)
    assert.equal(old.u.target, old.rear)
  }
})

function distracted(side = 0) {
  const scene = patrol(side)
  const { b, u, rear, front, step } = scene
  Object.assign(front, { x: u.x + step * 15, y: u.y })
  rear.x = u.x - step * 4
  perceive(b, u)
  assert.equal(u.target, front)
  u.aimed = 0.55
  b.tick += hz
  rear.moving = true
  perceive(b, u)
  rear.moving = false
  return scene
}

test('nearby footsteps can interrupt a distant fixation, but require a physical turn and fresh aim', () => {
  for (const side of [0, 1]) {
    const { b, u, rear, front } = distracted(side)
    const noise = u.mind.contacts.find((c) => c.source === 'Sound')
    assert.equal(noise?.cue, 'Footsteps')
    assert.equal(noise?.id, undefined)
    assert.equal(u.target, front)
    considerFlank(b, u)
    assert(!checkingFlank(b, u))
    b.tick += hz / 2
    considerFlank(b, u)
    const check = checkingFlank(b, u)
    assert(check)
    assert.equal(intention(b, u).title, 'Check flank')
    assert.equal(u.aimed, 0)
    const snapshot = { ...check }
    rear.y += 0.6
    assert.deepEqual(checkingFlank(b, u), snapshot)
    assert.equal(u.target, front)
    const initial = u.face
    b.tick++
    b.update(u)
    assert(Math.abs(u.face - initial) < 0.2)
    assert.equal(u.shots, 0)
    while (b.time < 8 && u.target !== rear) {
      b.tick++
      b.update(u)
    }
    assert.equal(u.target?.s.id, rear.s.id)
    assert(!checkingFlank(b, u))
    assert(b.time < u.mind.readyAt)
    assert.equal(u.shots, 0)
    assert.equal(u.aimed, 0)
  }
})

test('the same uncertain sound competes with temperament, close danger and squad duties', () => {
  for (const priority of ['assertive', 'close', 'pinned', 'duty', 'busy', 'stale']) {
    const { b, u, front, step } = distracted()
    const noise = u.mind.contacts.find((c) => c.source === 'Sound')!
    Object.assign(noise, { x: u.x - 4, y: u.y })
    b.tick += hz / 2
    if (priority === 'assertive') u.trait = 'Assertive'
    if (priority === 'close') front.x = u.x + 6 * step
    if (priority === 'pinned') u.pinned = true
    if (priority === 'duty') u.mind.team.duty = 0
    if (priority === 'busy') u.reload = 2
    if (priority === 'stale') b.tick += 2 * hz
    considerFlank(b, u)
    assert(!checkingFlank(b, u), priority)
    assert.equal(u.aimed, 0.55)
  }
})

test('a running glance moves sight before the barrel and firing waits for alignment', () => {
  const { b, u, rear } = patrol()
  u.moving = true
  const point = { x: u.x, y: u.y + 8 }
  u.path = [{ x: u.x + 10, y: u.y }]
  for (let i = 0; i < hz; i++) turn(u, point, 1 / hz, true)
  assert(Math.abs(gaze(u) - Math.PI / 2) < 0.01)
  assert(u.face < 0.8)
  assert.equal(headPose(u, b.time).scan, gaze(u) - u.face)
  Object.assign(rear, { x: u.x - 1.7, y: u.y + 0.3 })
  perceive(b, u)
  assert.equal(u.target, rear)
  assert(!turn(u, rear, 1 / hz))
  for (let i = 0; i < hz; i++) turn(u, rear, 1 / hz)
  assert(turn(u, rear, 1 / hz))
  assert(Math.abs(gaze(u) - u.face) < 0.01)
})

test('soldiers backpedal more slowly and brake instead of changing speed instantly', () => {
  for (const side of [0, 1]) {
    const walk = (back: boolean) => {
      const { b, u, rear, step } = patrol(side)
      // Measure braking on clear ground. The patrol normally has an
      // opponent two metres behind, close enough to stop a backpedal.
      rear.y += 4
      const dest = { x: u.x + step * (back ? -10 : 10), y: u.y }
      for (let i = 0; i < hz; i++) moveUnit(b, u, dest, 1 / hz)
      const speed = Math.hypot(u.velocity.x, u.velocity.y)
      moveUnit(b, u, undefined, 1 / hz)
      assert(Math.hypot(u.velocity.x, u.velocity.y) < speed)
      assert(Math.hypot(u.velocity.x, u.velocity.y) > 0)
      return distance(u, b.center)
    }
    const forward = walk(false),
      backward = walk(true)
    assert(backward > 0.9 && backward < forward * 0.75)
  }
})

test('a routine scan lets a stance settle while pinning fire can interrupt it immediately', () => {
  const { b, u } = patrol()
  changeStance(u, 'Crouching', b.time, b.terrain)
  b.tick += 5
  think(b, u)
  assert.equal(u.stance, 'Crouching')
  b.tick += hz
  think(b, u)
  assert.equal(u.stance, 'Standing')
  u.stress = 62
  b.tick++
  think(b, u)
  assert.equal(u.stance, 'Prone')
})

test('the glance replay stop lands on the same tick after reloading without changing the patrol', () => {
  const b = new Battle(perimeterDrill(), campaignRules)
  const u = b.allies[0]
  while (!b.outcome && b.time < 6 && !occurred(b, u, 'glance')) b.step()
  assert(occurred(b, u, 'glance'))
  assert(Math.abs(gaze(u) - u.face) >= 0.58)
  const copy = resume(
    JSON.parse(JSON.stringify({ plan: b.plan, commands: b.orders, rules: b.rules, tick: b.tick - 1 })),
    false,
  )
  const observer = copy.allies[0]
  assert(!occurred(copy, observer, 'glance'))
  copy.step()
  assert(occurred(copy, observer, 'glance'))
  function snapshot(sim: Battle) {
    return sim.units.map((v) => [v.x, v.y, v.face, gaze(v), v.stance, v.shots, v.mind.glanceAt])
  }
  assert.deepEqual(snapshot(copy), snapshot(b))
  for (let i = 0; i < hz; i++) {
    copy.step()
    b.step()
  }
  assert.deepEqual(snapshot(copy), snapshot(b))
  const previous = new Battle(perimeterDrill(), '0.16.0')
  while (previous.tick < b.tick) {
    previous.step()
    assert(!occurred(previous, previous.allies[0], 'glance'))
  }
})

test('hearing a close friend fall behind you raises alarm but confirming a death takes sight', () => {
  for (const side of [0, 1]) {
    const { b, u, mate, step } = patrol(side)
    Object.assign(mate, { x: u.x - step * 2, y: u.y, down: true, dead: true })
    // He has already knelt beside him once.
    mate.pronounced = { by: u.s.id, at: b.time }
    u.s.bonds = { [mate.s.id]: 90 }
    noticeCasualty(b, u, mate)
    assert(!u.mind.witnessed.has(mate.s.id))
    noticeCasualty(b, u, mate, true)
    assert(u.mind.witnessed.has(mate.s.id))
    assert(u.stress > 0)
    assert.equal(u.human.losses, undefined)
    u.face += Math.PI
    noticeCasualty(b, u, mate)
    assert.deepEqual(u.human.losses, [mate.s.id])
  }
})

test('looking over a shoulder does not redirect a visible rifle', () => {
  for (const aligned of [true, false]) {
    const { b, u, front } = patrol()
    Object.assign(front, { x: u.x + 8, y: u.y, face: Math.PI + (aligned ? 0 : 0.8), lastShot: b.time })
    front.mind.headTurn = aligned ? 0.8 : -0.8
    perceive(b, u)
    const c = u.mind.contacts.find((c) => c.id === front.s.id)
    assert.equal(c?.cue, aligned ? 'Firing this way' : 'Firing')
  }
})

test('a protective guard only weighs a vulnerable teammate they can actually see', () => {
  for (const situation of ['reloading', 'ready', 'out of view']) {
    const { b, u, mate } = distracted()
    u.trait = 'Protective'
    // A quiet footfall at the edge of hearing, just outside the guard's view.
    const noise = u.mind.contacts.find((c) => c.source === 'Sound')!
    Object.assign(noise, { x: u.x - 1, y: u.y + 6 })
    Object.assign(mate, {
      x: u.x + (situation === 'out of view' ? -2 : 2),
      y: u.y + 3,
      reload: situation === 'ready' ? 0 : 1,
    })
    b.tick += hz / 2
    observeAllies(b, u, senses(u))
    considerFlank(b, u)
    assert.equal(!!checkingFlank(b, u), situation === 'reloading', situation)
  }
})

test('a nearby but unobserved casualty needs discovery or a report before aid starts', () => {
  for (const side of [0, 1]) {
    const { b, u, mate, step } = patrol(side)
    Object.assign(mate, { x: u.x - 2 * step, y: u.y, down: true, bleeding: 1, fell: b.time - 1 })
    Object.assign(u, { kit: true, medic: true, nextAid: 0 })
    noticeCasualty(b, u, mate)
    assess(b, u)
    const treating = () => u.aid?.patient.s.id
    assert(!u.drag)
    assert.equal(treating(), undefined)
    b.tick += hz
    u.squad.casualties.set(mate.s.id, b.time)
    assess(b, u)
    assert.equal(treating(), mate.s.id)
  }
})
