import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, hz, resume } from '../src/sim'
import { defaults, toPlan } from '../src/scenario'
import { currentRules, missions, soldier, type Temperament } from '../src/model'
import { advance, createCompany, loadCompany, settle } from '../src/campaign'
import { assess, condition, impairment, treat } from '../src/care'
import { noticeCasualty, senses, perceive } from '../src/perception'
import { alarm, bond, breakingPoint, checkNerve, recover, tunnelVision } from '../src/human'
import { vitals } from '../src/physics'
import { pose } from '../src/body'
import { decide } from '../src/judgment'
import { occurred } from '../src/review'

function encounter(trait: Temperament = 'Protective', ops = 0) {
  const b = new Battle(toPlan(defaults()))
  b.tick = 4 * hz
  b.boxes = []
  const [u, mate, , , enemy] = b.units
  Object.assign(u, { x: 10, y: 14, trait, face: 0 })
  u.s.ops = ops
  u.s.stats.Composure = 13
  Object.assign(mate, { x: 14, y: 14, down: true, bleeding: 1, trauma: 1, fell: b.time })
  Object.assign(enemy, { x: 18, y: 14 })
  return { b, u, mate, enemy }
}
test('witnessing a friend fall once can stop a recruit, draw a veteran to help or provoke aggression', () => {
  for (const [trait, ops, kind] of [
    ['Cautious', 0, 'Frozen'],
    ['Cautious', 18, 'Wants to help'],
    ['Assertive', 18, 'Fighting back'],
    ['Protective', 0, 'Wants to help'],
  ] as const) {
    const { b, u, mate, enemy } = encounter(trait, ops)
    noticeCasualty(b, u, mate, true)
    assert.equal(u.human.response?.kind, kind)
    const fear = u.human.fear
    assert.ok(fear > 0 && u.human.adrenaline > 0)
    noticeCasualty(b, u, mate, true)
    assert.equal(u.human.fear, fear)
    assert.equal(u.target, undefined)
    b.tick += hz
    if (kind === 'Frozen') {
      b.update(u)
      assert.equal(u.state, 'Frozen')
      assert.equal(u.moving, false)
      b.fire(u, enemy)
      assert.equal(u.shots, 0)
      const rig = pose(u, b.time)
      assert.ok(rig.limbs.every((l) => l.hand[2] > rig.shoulders[2]))
      b.tick += hz * 4
      b.update(u)
      assert.equal(u.human.response, undefined)
      assert.equal(u.panickedUntil, 0)
    } else if (kind === 'Wants to help') {
      assess(b, u)
      assert.equal(u.aid?.patient, mate)
    } else {
      perceive(b, u)
      decide(b, u, true)
      assert.ok(
        u.mind.options.some((o) => o.title.startsWith('Engage') && o.factors['Fighting back'] > 0),
      )
    }
  }
})

test('a wall conceals a fallen friend and a less familiar teammate has less impact', () => {
  const { b, u, mate } = encounter()
  b.boxes = [{ x: 11, y: 10, w: 1, d: 10, kind: 'masonry', h: 3 }]
  noticeCasualty(b, u, mate, true)
  assert.equal(u.human.fear, 0)
  assert.equal(u.human.response, undefined)
  b.boxes = []
  u.s.buddy = -1
  noticeCasualty(b, u, mate)
  const other = encounter()
  noticeCasualty(other.b, other.u, other.mate)
  assert.ok(other.u.human.fear > u.human.fear)
  assert.equal(u.human.response, undefined)
})
test('blood loss raises shock, affects posture and alertness, and subsides gradually after aid', () => {
  const { b, u, mate } = encounter()
  Object.assign(mate, { down: false, trauma: 0.5, injury: 'arm', bleeding: 1.2 })
  mate.wounds.push({
    part: 'arm',
    limb: 'left arm',
    time: 0,
    severity: 0.5,
    bleed: 1.2,
    blunt: false,
    dressed: false,
    angle: 0,
  })
  const height = pose(mate, 0).hip[2]
  for (let i = 0; i < 16 * hz; i++) vitals(b, mate, 1 / hz)
  assert.ok(mate.human.shock > 25 && mate.conscious < 90 && mate.blood < 90)
  assert.ok(pose(mate, 0).hip[2] < height)
  mate.down = true
  b.tick += hz
  u.x = 13
  assess(b, u)
  const before = mate.human.shock
  assert.ok(treat(b, u, 10))
  const blood = mate.blood
  assert.equal(mate.human.shock, before)
  vitals(b, mate, 3)
  assert.ok(mate.human.shock < before && mate.human.shock > 0)
  assert.equal(mate.blood, blood)
  assert.equal(condition(mate), 'Stabilized')
  assert.ok(impairment(mate, 'arm') > 0 && mate.down)
})
test('tunnel vision excludes peripheral contacts and prolonged exposure lowers the breaking point', () => {
  const { b, u, enemy } = encounter()
  Object.assign(enemy, { x: 15, y: 24 })
  const normal = senses(u).half
  const threshold = breakingPoint(u)
  alarm(u, 95)
  assert.ok(tunnelVision(u) > 0 && senses(u).half < normal)
  for (let i = 0; i < 6; i++) perceive(b, u)
  assert.ok(!u.mind.contacts.some((c) => c.id === enemy.s.id && c.visible))
  u.lastThreat = b.time
  recover(b, u, 6)
  assert.ok(breakingPoint(u) < threshold)
  b.tick += 20 * hz
  recover(b, u, 20)
  assert.equal(tunnelVision(u), 0)
  for (let i = 0; i < 6; i++) perceive(b, u)
  assert.ok(u.mind.contacts.some((c) => c.id === enemy.s.id && c.visible))
})
test('a cornered soldier surrenders alive, leaves combat and triggers succession without a kill', () => {
  const { b, u, enemy } = encounter()
  for (const v of b.allies.slice(1)) v.x = 55
  u.s.morale = 12
  alarm(u, 100)
  u.stress = 100
  perceive(b, u)
  assert.equal(u.target, enemy)
  checkNerve(b, u)
  assert.equal(condition(u), 'Surrendered')
  assert.ok(u.down && !u.dead && !u.target)
  const rig = pose(u, b.time + 2)
  assert.ok(rig.limbs.every((l) => l.hand[2] > rig.head[2]))
  b.fire(enemy, u)
  assert.equal(enemy.shots, 0)
  b.step()
  assert.notEqual(b.leader, u)
  assert.equal(enemy.kills, 0)
  assert.equal(u.shots, 0)
})
test('sustained pressure triggers panic instead of surrender without visual confirmation', () => {
  const { b, u } = encounter('Methodical', 10)
  u.s.morale = 10
  alarm(u, 90)
  u.stress = 100
  checkNerve(b, u)
  assert.equal(u.human.response?.kind, 'Panicking')
  assert.ok(!u.down && u.panickedUntil > b.time)
})
test('bonds and residual limb injuries persist by ID across save, rest and reassignment', () => {
  const c = createCompany()
  const b = new Battle({
    mission: missions(1, 0, 22)[0],
    team: structuredClone(c.team),
    route: 'Center',
    start: 'Hold',
    reserve: 0,
  })
  const [u, v] = b.allies
  const strength = bond(b, u, v)
  u.injury = 'leg'
  u.wounds.push({
    part: 'leg',
    limb: 'left leg',
    time: 0,
    severity: 0.6,
    bleed: 1,
    blunt: false,
    dressed: true,
    angle: 0,
  })
  u.treatedBy = v.s.id
  c.battle = { plan: b.plan, rules: b.rules, commands: [], tick: 0 }
  b.finish('Secured')
  settle(c, b)
  const saved = loadCompany(JSON.stringify(c))
  advance(saved)
  assert.equal(saved.team[0].days, 0)
  const next = new Battle({ ...b.plan, team: [saved.team[1], soldier(4), saved.team[0]] })
  assert.ok(bond(next, next.units[2], next.units[0]) > strength)
  assert.ok(impairment(next.units[2], 'leg') > 0 && next.units[2].pain > 0)
  assert.equal(next.units[2].bleeding, 0)
  assert.equal(saved.reports[0].record.plan.team[0].bonds?.[1], strength)
  advance(saved)
  advance(saved)
  assert.equal(saved.team[0].recovery, undefined)
})
test('new rules replay a reaction at the same tick with no advance knowledge or legacy state', () => {
  const plan = toPlan({ ...defaults(), seed: 42841 })
  const b = new Battle(plan)
  assert.equal(b.rules, currentRules)
  const u = b.units[2]
  while (!b.outcome && !occurred(b, u, 'reaction')) b.step()
  assert.equal(u.human.response?.kind, 'Wants to help')
  const record = { plan, commands: [], tick: b.tick - 1, rules: b.rules }
  const copy = resume(record, false)
  assert.equal(copy.units[2].human.response, undefined)
  copy.step()
  assert.deepEqual(
    copy.units.map((v) => v.human),
    b.units.map((v) => v.human),
  )
  const legacy = resume({ ...record, rules: '0.6.11' }, false)
  assert.equal(legacy.revision, 11)
  assert.ok(legacy.units.every((v) => v.human.fear === 0 && !v.human.response))
})
test('a friend lost on deployment affects morale back at base and leaves the original replay intact', () => {
  const c = createCompany()
  const b = new Battle({
    mission: missions(1, 0, 22)[0],
    team: c.team,
    route: 'Center',
    start: 'Hold',
    reserve: 1,
  })
  c.battle = { plan: b.plan, rules: b.rules, commands: [], tick: 0 }
  b.allies[0].dead = b.allies[0].down = true
  const morale = c.team[1].morale
  b.finish('Defeated')
  settle(c, b)
  assert.equal(c.team[0].morale, morale - 15 + 3)
  assert.equal(c.team[0].bonds?.[0], undefined)
  assert.equal(c.reports[0].record.plan.team[1].bonds?.[0], 75)
  assert.ok(c.inbox.some((m) => m.title.includes('lost a close teammate')))
})
