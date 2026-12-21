import { test } from 'node:test'
import assert from 'node:assert/strict'
import { missions, soldier } from '../src/model'
import { Battle, hz } from '../src/sim'
import { wound, vitals } from '../src/physics'
import { pose, type Strike } from '../src/body'
import { assess, treat, condition, impairment } from '../src/care'
import { blocked, hear, react, turn } from '../src/tactics'
import { createCompany, settle } from '../src/campaign'

function scenario() {
  const b = new Battle({
    mission: missions(1, 0, 22)[0],
    team: [soldier(0), soldier(1)],
    route: 'Center',
    start: 'Hold',
    reserve: 0,
    elimination: true,
  })
  b.boxes = []
  for (const [i, u] of b.units.entries()) {
    u.x = i < 2 ? 12 : 92
    u.y = 15 + i
    u.cool = 0
  }
  b.rng = () => 0.5
  b.tick = hz
  return b
}
function strike(b: Battle, region: Omit<Strike, 't'>, energy = 1) {
  const [u, , enemy] = b.units
  b.fire(enemy, u)
  const shot = b.rounds.pop()!
  shot.energy = energy
  shot.x = u.x
  shot.y = u.y
  wound(b, u, shot, { ...region, t: 0.25 })
}
test('vest impact stops an aimed burst, winds the wearer and does not draw blood', () => {
  const b = scenario(),
    u = b.units[0]
  u.s.plates = true
  u.burst = 2
  u.aimed = 4
  strike(b, { part: 'torso', plate: 'front' })
  assert.equal(u.bleeding, 0)
  assert.equal(u.burst, 0)
  assert.equal(u.aimed, 0)
  assert.ok(u.plates.front < 1 && u.pain > 0)
  assert.equal(b.effects.at(-1)?.type, 'armor')
  b.update(u)
  assert.equal(u.state, 'Winded')
  assert.ok(u.stunnedUntil > b.time)
  assert.equal(u.shots, 0)
})
test('a wounded arm releases the grip while a leg hit buckles the knee', () => {
  const a = scenario(),
    b = scenario()
  const arm = a.units[0],
    leg = b.units[0]
  strike(a, { part: 'arm', limb: 'right arm' })
  strike(b, { part: 'leg', limb: 'left leg' })
  assert.ok(!arm.down && !leg.down)
  assert.equal(impairment(arm, 'leg'), 0)
  assert.ok(impairment(leg, 'leg') > 0)
  const first = pose(arm, a.time + 0.25)
  const second = pose(leg, b.time + 0.25)
  assert.ok(first.hip[2] > second.hip[2] + 0.2)
  assert.ok(first.limbs[1].hand[2] < first.shoulders[2] - 0.25)
  const pain = arm.pain
  vitals(a, arm, 1)
  assert.ok(arm.pain < pain && arm.blood < 100)
})
test('field dressing takes time and prevents further loss without healing damage', () => {
  const b = scenario(),
    u = b.units[0]
  strike(b, { part: 'arm', limb: 'left arm' })
  b.tick += 4 * hz
  assess(b, u)
  assert.equal(u.aid?.patient, u)
  const trauma = u.trauma
  assert.equal(treat(b, u, 1 / hz), true)
  assert.ok(u.bleeding > 0)
  for (let i = 0; i < hz * 6; i++) {
    b.tick++
    vitals(b, u, 1 / hz)
    treat(b, u, 1 / hz)
  }
  assert.equal(u.kit, false)
  assert.equal(u.bleeding, 0)
  assert.equal(u.trauma, trauma)
  assert.equal(condition(u), 'Bandaged')
  const blood = u.blood
  vitals(b, u, 10)
  assert.equal(u.blood, blood)
  assert.ok(blood < 100)
  strike(b, { part: 'arm', limb: 'right arm' }, 0.4)
  b.tick += hz * 4
  assess(b, u)
  assert.equal(u.aid, undefined)
  assert.ok(u.bleeding > 0)
})
test('near misses interrupt treatment and leave the dressing available', () => {
  const b = scenario(),
    u = b.units[0]
  strike(b, { part: 'leg', limb: 'right leg' })
  b.tick += hz * 4
  assess(b, u)
  assert.ok(treat(b, u, 0.5))
  react(b, u, b.units[2], 16)
  assert.equal(treat(b, u, 0.1), false)
  assert.equal(u.aid, undefined)
  assert.ok(u.kit && u.bleeding > 0)
  assert.equal(b.events.at(-1)?.text.endsWith('Treatment interrupted'), true)
})
test('teammates stabilize a casualty in reach without reviving them, then receive credit', () => {
  const b = scenario(),
    [u, helper] = b.units
  strike(b, { part: 'torso' })
  strike(b, { part: 'leg', limb: 'left leg' }, 0.25)
  assert.ok(u.down && !u.dead)
  for (let i = 0; i < 9 * hz; i++) b.step()
  assert.equal(condition(u), 'Stabilized')
  assert.equal(u.bleeding, 0)
  assert.ok(u.down && !u.dead)
  assert.equal(helper.helped, 1)
  assert.equal(u.shots, 0)
  assert.ok(!helper.kit)
  const c = createCompany()
  c.battle = { plan: b.plan, tick: b.tick, commands: [] }
  b.finish('Secured')
  settle(c, b)
  assert.equal(c.reports[0].results[1].rating, 7.4)
  assert.equal(c.team[0].injury, 'torso')
})
test('a wall stops aid, and a downed helper releases the patient for another volunteer', () => {
  const b = scenario(),
    [, m] = b.units
  strike(b, { part: 'torso' })
  strike(b, { part: 'leg', limb: 'left leg' }, 0.2)
  m.y = 20
  b.boxes = [{ kind: 'masonry', x: 11, y: 17, w: 10, d: 1, h: 3 }]
  b.tick += hz * 2
  assess(b, m)
  assert.equal(m.aid, undefined)
  b.boxes = []
  b.tick += hz
  assess(b, m)
  assert.ok(m.aid)
  const other = { ...m, s: soldier(4), aid: undefined, nextAid: 0 }
  b.units.push(other)
  assess(b, other)
  assert.equal(other.aid, undefined)
  m.down = true
  b.tick += hz
  assess(b, other)
  assert.ok(other.aid)
})
test('sound gives a rough location and turning takes time, with no target lock through a wall', () => {
  const b = scenario(),
    [u, , v] = b.units
  v.x = 3
  u.x = 24
  v.y = u.y
  b.boxes = [{ kind: 'house', x: 14, y: 13, d: 6, w: 4, h: 4 }]
  b.rng = () => 0.72
  hear(b, v)
  assert.equal(u.source, 'Sound')
  assert.notEqual(u.memory?.x, v.x)
  assert.equal(u.target, undefined)
  assert.equal(turn(u, u.memory, 1 / hz), false)
  assert.ok(Math.abs(u.face) < 0.3)
  for (let i = 0; i < 3 * hz; i++) b.step()
  assert.equal(u.shots, 0)
  assert.equal(u.target, undefined)
})
test('a standing shooter checks for a crouched teammate on a descending line of fire', () => {
  const b = scenario(),
    [u, m, v] = b.units
  m.y = v.y = u.y
  v.x = 33
  m.x = 29
  v.stance = 'Prone'
  m.stance = 'Crouching'
  assert.ok(blocked(b, u, v))
  m.y += 3
  assert.ok(!blocked(b, u, v))
  m.x = 55
  m.y = u.y
  assert.ok(!blocked(b, u, v))
})
