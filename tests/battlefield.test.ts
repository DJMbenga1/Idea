import assert from 'node:assert/strict'
import test from 'node:test'
import { altitude, clear, distance, inside, sight, storey, type Point } from '../src/arena'
import { createCompany, loadCompany, offers, settle } from '../src/campaign'
import { onRubble } from '../src/collapse'
import { daylight, Environment, forecast } from '../src/environment'
import { currentRules, type Conditions, type Plan } from '../src/model'
import { moveUnit } from '../src/motion'
import { launchPoint, shotHeight } from '../src/posture'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'

const plan = (map = 0, conditions: Conditions = daylight) => toPlan({ ...defaults(), map, conditions })
const village = () => new Battle(plan())
const outside = { x: 25, y: 35 },
  hallway = { x: 29, y: 35 }

test('all doorways and upper rooms are reachable from both deployments', () => {
  for (const map of [0, 1, 2, 3]) {
    const b = new Battle(plan(map))
    assert.equal(b.rules, currentRules)
    for (const home of b.environment!.homes) {
      const destination = { x: home.x + home.w / 2, y: home.y + home.d / 2 }
      const stair = b.paths.stairs.find((s) => s.home === home)
      for (const u of [b.units[0], b.units.at(-1)!]) {
        assert.ok(b.paths.find(u, destination).length)
        if (!stair) continue
        const post = { ...destination, lift: storey }
        const up = b.paths.find(u, post),
          down = b.paths.find(post, u)
        assert.deepEqual(up.slice(-3), [stair.lower, stair.upper, post])
        assert.deepEqual(down.slice(0, 2), [stair.upper, stair.lower])
      }
    }
  }
})

test('closed doors screen a room until entry, while window sills block crawling and movement', () => {
  const b = village(),
    u = b.units[0]
  Object.assign(u, outside)
  assert.equal(sight(b.boxes, 0, u, hallway, 1.6, 1.6), false)
  assert.deepEqual(b.paths.find(u, hallway), [hallway])
  for (let i = 0; i < 100 && distance(u, hallway) > 0.1; i++) moveUnit(b, u, hallway, 1 / hz)
  assert.ok(distance(u, hallway) < 0.1)
  assert.equal(b.environment!.open.length, 1)
  assert.ok(sight(b.boxes, 0, outside, hallway, 1.6, 1.6))
  const a = { x: 25, y: 33.2 },
    c = { x: 29, y: 33.2 }
  assert.ok(sight(b.boxes, 0, a, c, 1.6, 1.6))
  assert.equal(sight(b.boxes, 0, a, c, 0.42, 0.42), false)
  assert.equal(sight(b.boxes, 0, a, c, 2.6, 2.6), false)
  assert.equal(clear(b.boxes, a, c, 0), false)
})

test('stairs take time, a floor separates rooms and the upper window supports fire both ways', () => {
  const b = village(),
    [u, v] = b.units
  const walk = (p: Point) => {
    u.path = b.paths.find(u, p)
    for (let i = 0; i < hz * 16 && (u.path.length || u.stair); i++) {
      moveUnit(b, u, u.path[0], 1 / hz)
      if (!u.path.length && !u.stair && distance(u, p) > 0.14) u.path = b.paths.find(u, p)
    }
    assert.ok(distance(u, p) < 0.15)
  }
  Object.assign(u, hallway)
  const post = { x: 35.85, y: 35, lift: storey }
  walk(post)
  assert.equal(altitude(0, u), storey)
  assert.ok(u.movingTime > 2.5)
  assert.equal(sight(b.boxes, 0, u, { x: u.x, y: u.y }, 1.6, 1.6), false)
  Object.assign(v, { x: 45, y: 35, face: Math.PI })
  u.face = 0
  assert.ok(launchPoint(b, u, v).z > storey)
  assert.ok(shotHeight(b, u, v))
  assert.ok(shotHeight(b, v, u))
  walk(hallway)
  assert.equal(altitude(0, u), 0)
})

test('wind advects smoke through an open door, never through a closed door, then it dissipates', () => {
  const env = new Environment(plan(), daylight)
  const p = { x: 26.5, y: 35.5 }
  env.emit(p, 5)
  env.spread()
  assert.equal(env.smoke.get(3527), undefined)
  const i = env.boxes.findIndex((o) => o.part === 'door' && inside(o, { x: 27.2, y: 35 }))
  assert.ok(i >= 0)
  env.boxes.splice(i, 1)
  env.changed()
  env.spread()
  assert.ok(env.smoke.get(3527)! > 0)
  assert.ok(env.smoke.get(3525)! > env.smoke.get(3527)!)
  assert.ok(env.visibility(outside, hallway, 1.6, 1.6, 0, []) < 0.5)
  for (let i = 0; i < 160; i++) env.spread()
  assert.equal(env.smoke.size, 0)
})

test('night, fading light, muzzle flashes, rain, fog and brush change what a squad can see', () => {
  const b = village(),
    u = b.units[0],
    env = b.environment!
  const a = { x: 3, y: 32 },
    p = { x: 22, y: 32 }
  const factor = (time = 0) => env.visibility(a, p, 1.6, 1.6, time, [u])
  const day = factor()
  env.conditions = { light: 'Dusk', weather: 'Clear' }
  assert.ok(factor(85) < factor(0))
  env.conditions = { light: 'Night', weather: 'Clear' }
  const dark = factor()
  Object.assign(u, p, { lastShot: 1 })
  assert.ok(dark < day && factor(1) > dark && factor(2) === dark)
  env.conditions = { light: 'Day', weather: 'Rain' }
  const rain = factor()
  assert.ok(env.pace(p) < 1)
  env.conditions = { light: 'Day', weather: 'Fog' }
  assert.ok(factor() < rain && rain < day)
  const forest = new Environment(plan(2), daylight)
  const hedge = forest.brush.find((o) => o.x > 20 && o.x < 80)!
  const end = { x: hedge.x + 2, y: hedge.y }
  assert.ok(forest.pace(hedge) < 1)
  assert.ok(
    forest.visibility(hedge, end, 0.42, 0.42, 0, []) < forest.visibility(hedge, end, 1.64, 1.64, 0, []),
  )
})

test('a shattered door leaves a permanent gap and slowing rubble without changing the original campaign replay', () => {
  const company = createCompany()
  const mission = offers(company)[0]
  const deployment: Plan = {
    team: structuredClone(company.team),
    mission,
    route: 'Center',
    reserve: 0,
    start: 'Balanced',
    conditions: forecast(mission),
  }
  company.battle = { plan: deployment, commands: [], tick: 0 }
  const b = new Battle(deployment)
  const u = b.units[0]
  for (let shot = 0; shot < 2; shot++) {
    b.fire(u, b.units.at(-1)!)
    const r = b.rounds.pop()!
    Object.assign(r, { ...outside, z: 1.5, vx: 800, vy: 0, vz: 0 })
    b.fly(r)
  }
  assert.ok(b.rubble.some((o) => o.part === 'door'))
  b.finish('Withdrawn')
  settle(company, b)
  const restored = loadCompany(JSON.stringify(company))
  const next = new Battle({ ...deployment, ruins: restored.ruins![0] })
  assert.ok(sight(next.boxes, 0, outside, hallway, 1.5, 1.5))
  assert.ok(onRubble(next, { x: 27.2, y: 35 }))
  const tape = resume(restored.reports[0].record, true)
  assert.equal(sight(tape.boxes, 0, outside, hallway, 1.5, 1.5), false)
  assert.equal(restored.ruins![1], undefined)
})

test('rewinding reproduces doors, smoke, floor changes and decisions without changing classic recordings', () => {
  const b = village()
  while (b.tick < 16 * hz) b.step()
  assert.ok(b.units.some((u) => u.lift))
  assert.ok(b.environment!.smoke.size)
  const replay = resume(
    JSON.parse(JSON.stringify({ plan: b.plan, rules: b.rules, commands: [], tick: b.tick })),
    false,
  )
  assert.deepEqual(replay.events, b.events)
  assert.deepEqual(replay.environment!.smoke, b.environment!.smoke)
  assert.deepEqual(
    replay.units.map((u) => [u.x, u.y, u.lift, u.shots]),
    b.units.map((u) => [u.x, u.y, u.lift, u.shots]),
  )
  assert.equal(new Battle(b.plan, '0.6.12').environment, undefined)
})
