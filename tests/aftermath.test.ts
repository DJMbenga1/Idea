import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, hz, resume } from '../src/sim'
import { medicDrill, toPlan } from '../src/scenario'
import { missions } from '../src/model'
import { assess, condition, treat } from '../src/care'
import { occurred } from '../src/review'
import { distance } from '../src/arena'
import { recordService, service } from '../src/history'
import { familiarity, learn } from '../src/cooperation'
import { react } from '../src/tactics'
import { bond, breakingPoint, checkNerve } from '../src/human'
import { perceive } from '../src/perception'
import {
  advance,
  createCompany,
  secureReturn,
  releaseCost,
  releasePrisoner,
  counsel,
  counsellingCost,
  settle,
  loadCompany,
  strength,
  type Company,
} from '../src/campaign'

function mission(c: Company) {
  const b = new Battle({
    mission: missions(1, 0, 22)[0],
    team: structuredClone(c.team),
    route: 'Center',
    start: 'Hold',
    reserve: 0,
  })
  c.battle = { plan: b.plan, rules: b.rules, commands: [], tick: 0 }
  return b
}

test('v0.7.1 medic drill replays a rescue, interruption and second pickup with identical timing and voices', () => {
  const plan = toPlan(medicDrill())
  const b = new Battle(plan, '0.7.1')
  const medic = b.units[5]
  assert.ok(medic.medic)
  assert.equal(medic.sparesMedical, 2)
  const stops: number[] = []
  let before = 0
  while (!b.outcome && !medic.evacuations) {
    const patient = medic.drag?.patient
    const point = patient && { x: patient.x, y: patient.y }
    b.step()
    if (occurred(b, medic, 'evacuation')) stops.push(b.time)
    if (medic.drag?.linked) {
      const p = medic.drag.patient
      assert.equal(p.draggedBy, medic)
      assert.ok(distance(p, medic) <= 1.041 && p.down && !p.bleeding)
      if (point) assert.ok(distance(p, point) < 0.15)
      if (!before) before = b.tick - 1
    }
  }
  assert.deepEqual(stops, [45.95, 51.5, 54.925])
  assert.ok(b.events.some((e) => e.text.includes('Evacuation interrupted')))
  assert.equal(medic.sparesMedical, 1)
  const p = b.units.find((v) => v.evacuatedAt != null)!
  assert.equal(condition(p), 'Evacuated')
  assert.equal(p.draggedBy, undefined)
  const copy = resume({ plan, commands: [], tick: before, rules: b.rules }, false)
  assert.equal(copy.units[5].drag?.linked, false)
  assert.ok(!copy.units.some((v) => v.evacuatedAt != null))
  while (!copy.outcome && copy.tick < b.tick) copy.step()
  assert.deepEqual(copy.voices, b.voices)
  assert.ok(b.voices.some((v) => v.line === 'drag') && b.voices.some((v) => v.line === 'safe'))
  assert.equal(copy.units[5].evacuations, 1)
})

test('medics work faster and spend exactly three dressings while earlier rules retain one', () => {
  const plan = toPlan(medicDrill())
  const current = new Battle(plan)
  const old = new Battle(plan, '0.7.0')
  function bandage(b: Battle) {
    const u = b.allies[1]
    b.tick += hz * 8
    u.bleeding = 1
    assess(b, u)
    const duration = u.aid?.duration
    treat(b, u, 10)
    return duration
  }
  assert.equal(old.revision, 12)
  assert.ok(!old.allies[1].medic)
  assert.equal(bandage(current), bandage(old)! * 0.65)
  assert.equal(bandage(old), undefined)
  assert.ok(bandage(current) && bandage(current))
  assert.equal(bandage(current), undefined)
  assert.deepEqual(old.voices, [])
})

test('witnessed loss, repeated exposure and counselling carry through saves without undoing permanent changes', () => {
  const c = createCompany()
  const [s, mate] = c.team
  const first = mission(c)
  const [u, v] = first.allies
  const baseline = breakingPoint(u)
  u.mind.witnessed.add(mate.id)
  v.down = v.dead = true
  u.trauma = 0.9
  u.breakdowns = 1
  first.finish('Secured')
  settle(c, first)
  assert.equal(s.history?.guilt, 30)
  assert.equal(s.history?.ptsd, false)
  assert.equal(s.history?.lastLoss, mate.name)
  assert.equal(c.reports[0].record.plan.team[0].history, undefined)
  const second = mission(c)
  second.allies[0].trauma = 1
  second.allies[0].breakdowns = 1
  second.finish('Secured')
  settle(c, second)
  const saved = loadCompany(JSON.stringify(c))
  const survivor = saved.team[0]
  assert.ok(survivor.history?.ptsd && survivor.history.shift)
  const third = mission(saved)
  const operator = third.allies[0]
  assert.equal(operator.trait, survivor.temperament)
  assert.ok(breakingPoint(operator) < baseline && operator.human.fear > 0)
  operator.aimed = 1
  react(third, operator, third.units[1], 5)
  assert.equal(operator.aimed, 0)
  third.tick += 5 * hz
  react(third, operator, third.units[1], 5)
  assert.equal(third.events.filter((e) => e.text.includes('Trauma reminder')).length, 1)
  delete saved.battle
  const money = saved.funds
  counsel(saved, s.id)
  counsel(saved, s.id)
  assert.equal(saved.funds, money - counsellingCost)
  assert.equal(survivor.history.guilt, 10)
  for (let i = 0; i < 30; i++) advance(saved)
  assert.ok(!survivor.history.ptsd && !survivor.history.trauma && !survivor.history.guilt)
  assert.equal(survivor.temperament, operator.trait)
  assert.notEqual(survivor.temperament, survivor.history.shift.from)
})
test('resentment is personal, affects trust and eases after a rescue', () => {
  const c = createCompany()
  const b = mission(c)
  const [u, v] = b.allies
  const [s, other] = c.team
  const id = other.id
  learn(u, id, 1, false)
  learn(u, id, 4, false)
  assert.match(recordService(s, u, b.allies, 1, false).join(), /Rivalry/)
  const later = mission(c)
  const [a, mate] = later.allies
  assert.ok(familiarity(a, id) < 0 && familiarity(mate, s.id) === 0)
  assert.ok(bond(later, a, mate) < bond(later, mate, a))
  a.treatedBy = id
  assert.match(recordService(s, a, later.allies, 2, false).join(), /Reconciled/)
  assert.equal(service(s).resentment[id], undefined)
  v.friendlyHits.push(s.id)
  recordService(other, v, b.allies, 3, false)
  assert.equal(service(other).resentment[s.id], 40)
})

function capture() {
  const c = createCompany()
  const b = mission(c)
  const [u, v, enemy] = b.units
  b.tick = 4 * hz
  b.boxes = []
  Object.assign(u, { x: 10, y: 14, face: 0, stress: 100 })
  u.human.fear = 100
  u.s.morale = 10
  Object.assign(v, { x: 60, y: 14 })
  Object.assign(enemy, { x: 16, y: 14 })
  perceive(b, u)
  checkNerve(b, u)
  assert.ok(u.human.surrendered)
  assert.equal(b.voices.at(-1)?.line, 'surrender')
  b.finish('Defeated')
  settle(c, b)
  assert.equal(c.team.length, 1)
  assert.equal(strength(c), 2)
  assert.equal(c.captives?.[0].soldier.id, u.s.id)
  assert.equal(c.leader, v.s.id)
  return loadCompany(JSON.stringify(c))
}
test('a surrendered operator can be exchanged only with the holding group', () => {
  const c = capture()
  const b = mission(c)
  const enemy = b.units.find((v) => v.side)!
  enemy.down = enemy.human.surrendered = true
  b.finish('Secured')
  settle(c, b)
  const prisoner = c.prisoners![0]
  const money = c.funds
  const id = c.captives![0].soldier.id
  const army = prisoner.army
  prisoner.army = army === 'USA' ? 'USSR' : 'USA'
  secureReturn(c, id, prisoner.id)
  assert.equal(c.captives?.length, 1)
  prisoner.army = army
  secureReturn(c, id, prisoner.id)
  assert.equal(c.prisoners?.length, 0)
  assert.equal(c.captives?.length, 0)
  assert.equal(c.funds, money)
  assert.ok(c.team.some((s) => s.id === id && s.history?.trauma))
})
test('paid return is charged once, voluntary and scheduled releases restore the correct rosters', () => {
  const c = capture()
  const money = c.funds
  secureReturn(c, 0)
  secureReturn(c, 0)
  assert.equal(c.funds, money - releaseCost)
  const d = capture()
  d.prisoners = ['aa', 'bb'].map((id) => ({ name: id, army: 'USA', id, since: 1 }))
  releasePrisoner(d, 'aa')
  assert.equal(d.prisoners.length, 1)
  while (d.day < 7) advance(d)
  assert.equal(d.team.length, 2)
  assert.equal(d.prisoners.length, 1)
  advance(d)
  assert.equal(d.prisoners.length, 0)
})
test('evacuation shortens medical leave and records credit without changing the replay plan', () => {
  const c = createCompany()
  c.team[1].medic = true
  const b = mission(c)
  const [u, v] = b.allies
  Object.assign(u, { down: true, injury: 'leg', evacuatedAt: 10, treatedBy: v.s.id })
  v.evacuations = 1
  b.finish('Secured')
  settle(c, b)
  assert.equal(c.team[0].days, 2)
  assert.match(c.reports[0].results[1].notes!.join(), /Medical evacuations/)
  assert.ok(c.reports[0].record.plan.team[1].medic)
  assert.equal(c.team[1].history?.rescues, 1)
  const next = mission(c)
  next.allies[1].evacuations = 1
  next.finish('Secured')
  settle(c, next)
  assert.equal(c.team[1].history?.shift?.reason, 'Repeated rescues')
  assert.equal(c.reports[0].record.plan.team[1].history?.rescues, 1)
})

test('ordinary campaign contracts produce captives on either side without scripted injuries', () => {
  for (const [seed, slot] of [
    [6, 2],
    [7, 3],
  ]) {
    const c = createCompany()
    const b = new Battle({
      mission: missions(1, 0, seed)[slot],
      team: structuredClone(c.team),
      start: 'Advance',
      route: 'Center',
      reserve: 0,
    })
    c.battle = { plan: b.plan, rules: b.rules, commands: [], tick: 0 }
    while (!b.outcome) b.step()
    settle(c, b)
    if (slot === 2) assert.equal(c.captives?.[0].soldier.name, 'Marek Voss')
    else assert.equal(c.prisoners?.[0].name, 'Ivo Petric')
    const previous = new Battle(b.plan, '0.7.0')
    while (!previous.outcome) previous.step()
    assert.ok(previous.units.every((u) => !u.human.surrendered))
    assert.equal(previous.voices.length, 0)
  }
})
