import assert from 'node:assert/strict'
import test from 'node:test'
import { Paths } from '../src/arena'
import { daylight } from '../src/environment'
import { decide } from '../src/judgment'
import { campaignRules, type Rules } from '../src/model'
import { hear, maintain, observeFall, perceive } from '../src/perception'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'

function range(gun: number, rules: Rules = campaignRules) {
  const setup = defaults(daylight)
  for (const team of setup.teams) {
    team.roster.length = 2
    team.radio = 'Silent'
  }
  setup.map = 0
  Object.assign(setup.teams[0].roster[0], { gun, trait: 'Methodical' })
  const b = new Battle(toPlan(setup, true), rules)
  b.boxes = []
  b.paths = new Paths([])
  b.tick = hz
  b.rng = () => 0.5
  const [u, mate, enemy, far] = b.units
  Object.assign(u, { x: 12, y: 32 })
  Object.assign(mate, { x: 14, y: 39 })
  Object.assign(enemy, { x: 30, y: 32 })
  Object.assign(far, { x: 95, y: 67 })
  return { b, u, mate, enemy, far }
}

function burst(rules: Rules = campaignRules) {
  const f = range(3, rules)
  const { b, u, enemy } = f
  b.order = 'Hold'
  enemy.lastShot = b.time
  perceive(b, u)
  assert.equal(u.target, enemy)
  Object.assign(u, { aimed: 3, cool: 0, nextThink: 5 })
  u.mind.readyAt = 0
  b.update(u)
  assert.equal(u.shots, 1)
  return f
}

test('a braced gunner suppresses an active shooter, finishing only a short burst at the last sighting', () => {
  const { b, u, enemy } = burst()
  assert.equal(u.burst, 6)
  const last = { x: enemy.x, y: enemy.y }
  enemy.x = 95
  for (let i = 0; i < hz; i++) {
    b.tick++
    b.update(u)
  }
  assert.equal(u.target, undefined)
  assert.equal(u.shots, 4)
  assert.equal(u.mag, 36)
  assert.equal(u.suppression, undefined)
  for (const r of b.rounds.slice(1)) {
    assert.equal(r.intended, undefined)
    assert.equal(r.shot.aim.x, last.x)
    assert.equal(r.shot.aim.y, last.y)
  }
  const old = burst('0.10.0')
  assert.equal(old.u.burst, 4)
  old.enemy.x = 95
  maintain(old.b, old.u)
  assert.equal(old.u.suppression, undefined)
  assert.equal(old.u.burst, 0)
})

test('crossing teammates, obstacles, pinning and a witnessed fall stop suppression', () => {
  for (const reason of ['mate', 'wall', 'pinned', 'fall']) {
    const { b, u, enemy, mate } = burst()
    if (reason === 'fall') observeFall(b, u, enemy)
    enemy.x = 95
    if (reason === 'mate') Object.assign(mate, { x: 17, y: 32 })
    if (reason === 'wall') b.boxes.push({ kind: 'house', x: 17, y: 27, w: 4, d: 9, h: 4 })
    if (reason === 'pinned') u.pinned = true
    for (let i = 0; i < 20; i++) {
      b.tick++
      b.update(u)
    }
    assert.equal(u.shots, 1, reason)
    assert.equal(u.suppression, undefined, reason)
  }
})

test('a sound without a visual fix never starts area fire', () => {
  const { b, u, enemy } = range(3)
  b.order = 'Hold'
  b.boxes.push({ kind: 'house', x: 17, y: 27, w: 4, d: 9, h: 4 })
  hear(b, enemy)
  assert.ok(u.mind.contacts.some((c) => c.source === 'Sound'))
  for (let i = 0; i < 2 * hz; i++) {
    b.tick++
    b.update(u)
  }
  assert.equal(u.shots, 0)
})

test('marksmen leave space for advancing teammates and rejoin when separated, alone or urgently needed', () => {
  const { b, u, mate } = range(2)
  mate.moving = true
  decide(b, u, true)
  assert.equal(u.mind.options[0].title, 'Overwatch')
  assert.equal(u.advancing, false)
  mate.x = 28
  decide(b, u, true)
  assert.ok(u.advancing)
  mate.x = 14
  mate.down = true
  decide(b, u, true)
  assert.ok(u.advancing)
  mate.down = false
  b.progress[1] = 3
  decide(b, u, true)
  assert.ok(u.advancing)
  b.progress[1] = 0
  b.order = 'Advance'
  decide(b, u, true)
  assert.ok(u.advancing)
})

test('marksmen select a visible support gun over a slightly nearer rifleman', () => {
  for (const gun of [0, 2]) {
    const { b, u, enemy, far } = range(gun)
    Object.assign(enemy, { x: 22, y: 30 })
    Object.assign(far, { x: 31, y: 36 })
    far.s.gun = 3
    enemy.s.gun = 0
    perceive(b, u)
    assert.equal(u.target?.s.id, (gun === 2 ? far : enemy).s.id)
  }
})

test('assault troops press a clear approach but respect Hold, nearby threats and Guard', () => {
  for (const gun of [0, 1, 2, 3]) {
    const { b, u, enemy } = range(gun)
    perceive(b, u)
    decide(b, u, true)
    assert.equal(u.advancing, gun === 1, String(gun))
    if (gun !== 1) continue
    b.order = 'Hold'
    decide(b, u, true)
    assert.equal(u.advancing, false)
    b.order = 'Balanced'
    u.s.role = 'Guard'
    decide(b, u, true)
    assert.equal(u.advancing, false)
    u.s.role = 'Flexible'
    enemy.x = 19
    perceive(b, u)
    decide(b, u, true)
    assert.equal(u.advancing, false)
  }
})

test('on a clear approach the assault soldier takes the lead and the marksman follows', () => {
  const { b, u, mate, enemy } = range(1)
  mate.s.gun = 2
  enemy.x = 95
  Object.assign(mate, { x: u.x, y: u.y + 4 })
  for (let i = 0; i < hz; i++) b.step()
  assert.ok(u.assaulting)
  for (let i = 0; i < 2 * hz; i++) b.step()
  assert.ok(u.x > mate.x + 4)
  assert.equal(u.assaulting, false)
  assert.ok(mate.mind.journal.some((entry) => entry.title === 'Overwatch'))
})

test('combat roles reproduce the same movement, shots and decisions from a campaign record', () => {
  const b = new Battle(toPlan(defaults(daylight), true), campaignRules)
  while (b.tick < 14 * hz && !b.outcome) b.step()
  assert.ok(b.units.some((u) => u.shots > 0))
  const copy = resume(
    JSON.parse(JSON.stringify({ plan: b.plan, tick: b.tick, rules: b.rules, commands: b.orders })),
    false,
  )
  const state = (battle: Battle) =>
    battle.units.map((u) => [u.x, u.y, u.mind.options, u.shotLog, u.suppression])
  assert.deepEqual(state(copy), state(b))
  assert.equal(copy.rng(), b.rng())
})
