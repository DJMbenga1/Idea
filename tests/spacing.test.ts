import assert from 'node:assert/strict'
import { test } from 'node:test'
import { distance, Paths } from '../src/arena'
import { checkingFlank } from '../src/attention'
import { daylight } from '../src/environment'
import { intention } from '../src/judgment'
import { campaignRules, type Rules } from '../src/model'
import { moveUnit } from '../src/motion'
import { perceive } from '../src/perception'
import { fieldEvent, occurred, paceChange } from '../src/review'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { matchPace, spacedStep } from '../src/spacing'
import { turn } from '../src/tactics'
import { observeAllies } from '../src/temperament'

function file(side = 0, rules: Rules = campaignRules) {
  const s = defaults(daylight)
  s.map = 0
  const b = new Battle(toPlan(s, true), rules)
  b.environment!.boxes = b.boxes = []
  b.environment!.changed()
  b.paths = new Paths([])
  b.tick = hz * 5
  const [u, mate] = b.units.filter((v) => v.side === side)
  for (const v of b.units) Object.assign(v, { x: 90, y: 62 })
  const sign = side ? -1 : 1
  const p = { x: 50 + 10 * sign, y: 35 }
  Object.assign(u, {
    x: 50,
    y: 35,
    face: side ? Math.PI : 0,
    advancing: true,
    goal: p,
    path: [p],
    moving: true,
    velocity: { x: 2 * sign, y: 0 },
  })
  Object.assign(mate, { x: 50 + 2 * sign, y: 35, moving: true, velocity: { x: sign, y: 0 } })
  const scan = () => observeAllies(b, u, { half: 1.4, range: 30 })
  const pace = () => matchPace(b, u, p, distance(u, p), 2.5)
  const step = () => spacedStep(b, u, p, distance(u, p), 0.06)
  return { b, u, mate, sign, p, scan, pace, step }
}

test('both squads brake smoothly behind a slower teammate without leaving their assigned route', () => {
  for (const side of [0, 1]) {
    const { b, u, mate, p, scan, sign } = file(side)
    for (let i = 0; i < hz * 2; i++) {
      b.tick++
      scan()
      moveUnit(b, u, p, 1 / hz)
      assert.equal(u.y, 35)
      assert(u.velocity.x * sign > 0)
      if (i === 0) {
        assert(u.mind.pace && !u.mind.pace.crossing)
        assert(u.velocity.x * sign > 1.4 && u.velocity.x * sign < 2)
      }
      assert(distance(u, mate) >= 0.86)
      mate.x += sign / hz
    }
    assert(Math.abs(sign * u.velocity.x - 1) < 0.15)
    assert(u.path[0] === p && u.goal === p)
    assert.equal(u.mind.yieldSince, -1)
  }
})

test('a teammate behind, abreast, or pulling away does not steer an unobstructed approach', () => {
  for (const [dx, dy] of [
    [-1.1, 0],
    [0, 1.6],
    [2, 0],
  ]) {
    const { u, mate, step, scan, pace } = file()
    Object.assign(mate, { x: u.x + dx, y: u.y + dy, velocity: { x: 3, y: 0 } })
    scan()
    assert(!pace())
    assert.equal(step()?.y, u.y)
  }
  const old = file(0, '0.18.0')
  old.mate.x = old.u.x - 1.1
  assert.notEqual(old.step()?.y, old.u.y)
})

test('a stationary blocker ahead still merits a detour even with a nearer teammate behind', () => {
  const { b, u, mate, scan, step } = file()
  const rear = b.allies[2]
  Object.assign(rear, { x: u.x - 1.2, y: u.y })
  mate.moving = false
  mate.y += 0.45
  scan()
  const next = step()
  assert(next && next.y < u.y && next.x > u.x)
  assert(distance(mate, next) >= 1.43)
})

test('pace uses a short-lived observation, never live movement through a wall or across floors', () => {
  const { b, u, mate, scan, pace } = file()
  scan()
  const first = pace()
  assert(first)
  mate.velocity.x = 5
  mate.x += 6
  assert.deepEqual(pace(), first)
  b.tick += hz
  assert(!pace())
  mate.velocity.x = 1
  mate.x = u.x + 2
  b.boxes = [{ kind: 'stone', x: u.x + 0.9, y: u.y - 2, w: 0.2, d: 4, h: 3 }]
  scan()
  assert(!pace())
  b.boxes = []
  mate.lift = 3
  scan()
  assert(!pace())
})

test('at a simultaneous crossing one soldier yields, and a visible casualty takes priority', () => {
  const { b, u, mate, scan, pace } = file()
  Object.assign(mate, { y: u.y + 2, face: -Math.PI / 2, velocity: { x: 0, y: -2.5 } })
  u.velocity.x = 2.5
  scan()
  const crossing = pace()
  assert(crossing?.crossing && crossing.speed < 2)
  observeAllies(b, mate, { half: 1.4, range: 30 })
  const stop = { x: mate.x, y: mate.y - 10 }
  assert(!matchPace(b, mate, stop, 10, 2.5))
  u.bleeding = 0.2
  observeAllies(b, mate, { half: 1.4, range: 30 })
  assert(matchPace(b, mate, stop, 10, 2.5)?.crossing)
  mate.y = u.y - 0.6
  scan()
  assert(!pace())
})

test('caution, protectiveness and a close bond increase room, immediate danger cancels pacing', () => {
  const { b, u, scan, pace } = file()
  scan()
  u.mind.allies[0].bond = 0
  u.trait = 'Assertive'
  const bold = pace()!.speed
  u.trait = 'Cautious'
  assert(pace()!.speed < bold)
  u.trait = 'Methodical'
  const regular = pace()!.speed
  u.trait = 'Protective'
  assert(pace()!.speed < regular)
  u.trait = 'Methodical'
  u.mind.allies[0].bond = 90
  assert(pace()!.speed < regular)
  u.lastThreat = b.time
  assert(!pace())
  u.lastThreat = -6
  u.mind.team.support = 0
  assert(!pace())
})

test('unseen opponents block physical contact without becoming observations or blocking other floors', () => {
  const { b, u, mate, p } = file()
  mate.y = 62
  const enemy = b.units.find((v) => v.side !== u.side)!
  Object.assign(enemy, { x: u.x + 0.87, y: u.y })
  moveUnit(b, u, p, 1 / hz)
  assert.equal(u.x, 50)
  assert(!u.target && !u.mind.contacts.length)
  enemy.lift = 3
  moveUnit(b, u, p, 1 / hz)
  assert(u.x > 50)
})

test('backing into someone triggers a turn on both sides without identifying them by touch', () => {
  for (const side of [0, 1]) {
    const { b, u, mate, p, sign } = file(side)
    mate.y = 62
    const other = b.units.find((v) => v.side !== u.side)!
    Object.assign(other, { x: u.x + 0.87 * sign, y: u.y, face: u.face })
    u.face += Math.PI
    u.aimed = 0.8
    moveUnit(b, u, p, 1 / hz)
    const look = checkingFlank(b, u)
    assert(look && checkingFlank(b, other))
    assert.equal(u.aimed, 0)
    assert(!u.target && !other.target && !u.mind.contacts.length)
    const point = look.x
    other.x += sign
    assert.equal(look.x, point)
    for (let i = 0; i < hz; i++) turn(u, look, 1 / hz)
    perceive(b, u)
    assert(u.target === other)
  }
})

test('the field-wide replay stop finds sustained pacing and reconstructs the crossing from a save', () => {
  const s = defaults(daylight)
  s.map = 0
  const b = new Battle(toPlan(s, true), campaignRules)
  assert(fieldEvent('pace change'))
  while (b.time < 15 && !paceChange(b)) b.step()
  const mover = paceChange(b)
  assert(mover)
  assert.equal(intention(b, mover).title, 'Match pace')
  assert(occurred(b, b.units[0], 'pace change'))
  const copy = resume(
    JSON.parse(JSON.stringify({ plan: b.plan, commands: b.orders, tick: b.tick - 1, rules: b.rules })),
    false,
  )
  assert(!paceChange(copy))
  copy.step()
  assert.equal(paceChange(copy)?.s.id, mover.s.id)
  const snapshot = (battle: Battle) =>
    battle.units.map((u) => [u.x, u.y, u.velocity, u.state, u.mind.pace])
  while (b.time < 15 && !paceChange(b)?.mind.pace?.crossing) {
    b.step()
    copy.step()
  }
  assert(paceChange(b)?.mind.pace?.crossing)
  assert.deepEqual(snapshot(copy), snapshot(b))
  assert.deepEqual(copy.events, b.events)
})
