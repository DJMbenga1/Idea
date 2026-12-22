import assert from 'node:assert/strict'
import test from 'node:test'
import { elevation, inside, sight, storey } from '../src/arena'
import { openDoor } from '../src/buildings'
import { createCompany, loadCompany, offers, settle } from '../src/campaign'
import { assess, treat } from '../src/care'
import { flightPieces, fragmentContact, strikeFragment } from '../src/debrisFlight'
import { damageCover, integrityAt } from '../src/destruction'
import { daylight, Environment } from '../src/environment'
import { currentRules, type Plan } from '../src/model'
import { defaults, lifelineDrill, toPlan, triageDrill } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { solid } from '../src/tumble'

const field = (map = 0) => toPlan({ ...defaults(daylight), map })
function copy(b: Battle) {
  return resume(
    JSON.parse(JSON.stringify({ plan: b.plan, rules: b.rules, tick: b.tick, commands: b.orders })),
    false,
  )
}

test('new approach banks occlude a low sight line without changing archived terrain', () => {
  for (const [map, x, y] of [
    [0, 19, 37],
    [1, 26, 32],
    [3, 15, 29],
  ]) {
    const env = new Environment(field(map), daylight)
    assert.ok(elevation(env, x, y) > 1.4)
    assert.equal(elevation(map, x, y), 0)
    const a = { x: x - 7, y },
      c = { x: x + 7, y }
    assert.ok(sight([], map, a, c, 1, 1))
    assert.ok(!sight([], env, a, c, 1, 1))
    assert.ok(sight([], env, a, c, 3, 3))
  }
})

test('smoke rises at the stairs, stays beneath a solid deck and can obscure upstairs fire', () => {
  const env = new Environment(field(), daylight)
  const stairs = { x: 31.5, y: 33.5 },
    slab = { x: 35.5, y: 35.5 }
  for (const p of [stairs, slab]) env.emit(p, 100)
  for (let i = 0; i < 3; i++) env.spread()
  assert.ok(env.smokeAt({ ...stairs, lift: storey }) > 0)
  assert.equal(env.smokeAt({ ...slab, lift: storey }), 0)
  const upper = { ...slab, lift: storey }
  const factor = () => env.visibility({ ...upper, x: 33 }, upper, 1.5, 1.5, 0, [])
  const before = factor()
  env.emit(upper, 5)
  assert.ok(factor() < before)
  assert.ok(env.smokeAt(upper) > 0)
})

test('partition doors block light, and roof loss disables room lighting', () => {
  const b = new Battle(field())
  const env = b.environment!
  env.conditions = { weather: 'Clear', light: 'Night' }
  const u = b.units[0]
  Object.assign(u, { x: 31, y: 35.8, lift: storey })
  const p = { x: 31, y: 37.4, lift: storey }
  const light = () => env.illumination(p, 5, [])
  const dark = light()
  openDoor(b, u, p)
  assert.ok(env.open[0].upper)
  assert.ok(light() > dark)
  const house = env.homes.find((o) => inside(o, p))!
  house.shell![0].roof!.dropped.add(2)
  env.changed()
  assert.equal(light(), env.ambient(5))
  assert.ok(!env.lights.some((lamp) => lamp.home === house))
})

test('balanced squads prefer an available guard and leave the medic free', () => {
  const plan = field()
  plan.team[1].role = 'Guard'
  plan.team[2].medic = true
  const b = new Battle(plan)
  assert.ok(b.allies[1].post?.lift)
  assert.equal(b.allies[2].post, undefined)
  assert.ok(b.allies[2].medic)
  assert.equal(
    new Battle({ ...plan, start: 'Hold' }).allies.some((u) => u.post),
    false,
  )
})

test('a medic cannot treat through the deck and can bring a patient down from the back room', () => {
  const b = new Battle(field())
  b.tick = 4 * hz
  const [u, p] = b.units
  Object.assign(u, { x: 34, y: 37.7, medic: true })
  Object.assign(p, { x: 34, y: 37.7, lift: storey, down: true, bleeding: 0.8, trauma: 1, fell: 0 })
  u.mind.witnessed.add(p.s.id)
  assess(b, u)
  assert.equal(u.aid?.patient, p)
  assert.equal(treat(b, u, 1 / hz), false)
  assert.equal(u.aid?.elapsed, 0)
  let descent = false
  for (let i = 0; i < 55 * hz && p.evacuatedAt == null; i++) {
    b.tick++
    b.update(u)
    if (u.drag?.linked && u.stair) {
      descent = true
      assert.equal(p.lift, u.lift)
    }
  }
  assert.ok(b.environment!.open.some((o) => o.upper))
  assert.ok(p.pressureAt && p.treatedAt && p.pressureAt < p.treatedAt)
  assert.ok(descent)
  assert.equal(p.lift, 0)
  assert.equal(p.evacuatedBy, u.s.id)
})

test('Lifeline, triage, pickup orders, treatment and handoffs run under the living rules', () => {
  for (const plan of [lifelineDrill(daylight), { ...triageDrill(), conditions: daylight }]) {
    const b = new Battle(plan)
    assert.equal(b.rules, currentRules)
    assert.equal(b.physicsRevision, 12)
    assert.ok(b.environment)
    if (b.crew.length) {
      assert.ok(b.prioritize(b.crew[0].s.id))
      assert.ok(b.divert('South'))
      assert.ok(b.divert('Center'))
      assert.ok(b.prioritize(null))
    }
    while (!b.outcome && b.time < b.duration) b.step()
    assert.equal(b.outcome, 'Secured')
    const patients = b.allies.filter((v) => v.evacuatedAt != null)
    assert.equal(patients.length, 2)
    assert.ok(patients.every((p) => p.pressureAt && p.treatedAt && p.evacuatedBy != null))
    const replay = copy(b)
    assert.deepEqual(replay.orders, b.orders)
    assert.deepEqual(replay.events, b.events)
    assert.deepEqual(
      replay.units.map((u) => u.human),
      b.units.map((u) => u.human),
    )
  }
})

test('campaign JSON preserves partial damage, opened doors, roof holes and physical debris independently from the tape', () => {
  const c = createCompany()
  const plan: Plan = {
    team: structuredClone(c.team),
    mission: offers(c)[0],
    route: 'Center',
    start: 'Balanced',
    reserve: 0,
    conditions: daylight,
  }
  c.battle = { plan, commands: [], tick: 0, rules: currentRules }
  const b = new Battle(plan)
  const u = b.units[0]
  Object.assign(u, { x: 26.8, y: 35 })
  openDoor(b, u, { x: 27.35, y: 35 })
  const wall = b.boxes.find((o) => o.face === 'North' && o.upper)!
  const point = { x: wall.x + 0.2, y: wall.y + 0.1, z: 4.2 }
  damageCover(b.map, wall, point, 0.4)
  const integrity = integrityAt(wall, point)
  const roof = wall.roof!
  roof.holes = new Map([[0, [{ origin: [1, 1, 0], axis: [0, 0, 1], radius: 0.1, length: 0.2 }]]])
  // Breach the middle of a long exterior wall, preserving the damaged end.
  for (let i = 0; i < 12 && !b.collapses.length; i++) {
    b.fire(u, b.units.at(-1)!)
    const r = b.rounds.pop()!
    Object.assign(r, { x: wall.x + wall.w / 2, y: wall.y - 1, z: 4.2, vx: 0, vy: 800, vz: 0 })
    b.fly(r)
  }
  assert.ok(b.collapses.length)
  b.finish('Withdrawn')
  settle(c, b)
  const restored = loadCompany(JSON.stringify(c))
  const nextPlan = { ...plan, ruins: restored.ruins![0], sector: restored.sectors![0] }
  const before = JSON.stringify(nextPlan)
  const next = new Battle(nextPlan)
  assert.equal(next.environment!.open.length, 1)
  const end = next.boxes.find((o) => o.face === 'North' && o.upper && inside(o, point))!
  assert.equal(integrityAt(end, point), integrity)
  assert.deepEqual(end.roof!.holes, roof.holes)
  assert.ok(end.roof!.dropped.size)
  assert.equal(next.collapses.length, 0)
  const pieces = flightPieces(next)
  assert.ok(pieces.length && pieces.every((f) => f.p.resting && f.fall < 0))
  const center = solid(pieces[0].p).center
  next.fire(next.units[0], next.units.at(-1)!)
  const round = next.rounds.pop()!
  Object.assign(round, { x: center.x - 1, y: center.y, z: center.z, vx: 800, vy: 0, vz: 0 })
  const hit = fragmentContact(pieces, round, [2, 0, 0], 1 / hz, 0, 1)!
  assert.ok(hit)
  strikeFragment(round, hit, 1)
  assert.ok(!hit.p.resting)
  damageCover(next.map, end, point, 0.2)
  assert.equal(JSON.stringify(nextPlan), before)
  const replay = resume(restored.reports[0].record, true)
  assert.equal(replay.environment!.open.length, 0)
  assert.equal(replay.debris.length, 0)
  assert.equal(replay.boxes.find((o) => o.face === 'North' && o.upper)!.structure, undefined)
})
