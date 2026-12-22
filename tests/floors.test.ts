import assert from 'node:assert/strict'
import test from 'node:test'
import { storey, inside } from '../src/arena'
import { daylight, Environment, smokePosition } from '../src/environment'
import { floorView, nextFloor } from '../src/floors'
import { currentRules } from '../src/model'
import { occurred, terrainActor } from '../src/review'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume, type TerrainEvent } from '../src/sim'

const village = () => toPlan({ ...defaults(daylight), map: 0 })
const nightRain = { light: 'Night', weather: 'Rain' } as const

test('automatic floors follow the selected soldier without exposing contacts through a deck', () => {
  const b = new Battle(village())
  const [ground, upper] = b.allies
  const enemy = b.units.find((u) => u.side)!
  Object.assign(ground, { x: 30, y: 35 })
  Object.assign(upper, { x: 30, y: 35, lift: storey })
  Object.assign(enemy, { x: 31, y: 35, lift: storey })
  const house = b.paths.stairs.find((s) => inside(s.home, ground))!.home
  const below = floorView(b, 'Auto', ground, upper)
  assert.ok(!below.above.has(house) && below.shown.includes(ground))
  assert.ok(!below.shown.includes(upper) && !below.shown.includes(enemy))
  assert.equal(below.hidden.get(house), 1)
  const above = floorView(b, 'Auto', undefined, upper)
  assert.ok(above.above.has(house) && !above.shown.includes(ground))
  assert.ok(above.shown.includes(upper) && above.shown.includes(enemy))
  const manual = floorView(b, '2F', ground)
  assert.ok(manual.shown.includes(upper) && !manual.shown.includes(enemy))
  assert.ok(!floorView(b, 'Ground').shown.includes(upper))
  assert.equal(nextFloor(nextFloor(nextFloor('Auto'))), 'Auto')
  assert.ok(floorView(b, '2F').shown.includes(b.allies[3]))
  assert.equal(b.tick, 0)
})

test('rain and fog affect only the exposed portion of a sight line', () => {
  const env = new Environment(village(), daylight)
  const a = { x: 29, y: 35 },
    c = { x: 34, y: 35 },
    outside = { x: 24, y: 35 }
  const sight = (p: typeof a, q: typeof a) => env.visibility(p, q, 1.45, 1.45, 0, [])
  const insideClear = sight(a, c),
    crossingClear = sight(outside, c)
  for (const weather of ['Rain', 'Fog'] as const) {
    env.conditions = { ...daylight, weather }
    assert.equal(sight(a, c), insideClear)
    const ratio = sight(outside, c) / crossingClear
    assert.ok(ratio < 1 && ratio > (weather === 'Rain' ? 0.76 : 0.43))
  }
  const old = new Environment(village(), { ...daylight, weather: 'Rain' }, true)
  assert.ok(old.visibility(a, c, 1.45, 1.45, 0, []) < insideClear)
})

test('a missing roof strip lets rain reach only exposed rooms and the open stairwell', () => {
  const env = new Environment(village(), nightRain)
  const ground = { x: 31.5, y: 35.5 }
  const upper = { ...ground, lift: storey }
  const house = env.homes.find((h) => inside(h, ground))!
  assert.equal(env.pace(upper), 1)
  house.shell![0].roof!.dropped.add(2)
  env.changed()
  assert.ok(env.pace(upper) < 1)
  assert.equal(env.pace(ground), 1)
  assert.equal(env.pace({ ...upper, x: 35 }), 1)
  assert.ok(env.pace({ ...ground, y: 33.15 }) < 1)
  env.emit(upper, 10)
  env.emit(ground, 10)
  env.spread()
  const remaining = [0, 0]
  for (const [key, mass] of env.smoke) remaining[Number(smokePosition(key).lift >= storey)] += mass
  assert.ok(Math.abs(remaining[0] - 9.5) < 1e-6 && Math.abs(remaining[1] - 8.8) < 1e-6)
})

test('a single-storey roof blocks smoke in both directions until the matching strip falls', () => {
  const env = new Environment(village(), daylight)
  const h = env.homes.find((h) => h.d < 8)!
  const p = { x: h.x + h.w / 2 + 0.5, y: h.y + 2.5 }
  const above = { ...p, lift: storey }
  const ceiling = { ...p, lift: 1.6 }
  env.emit(ceiling, 10)
  env.spread()
  assert.equal(env.smokeAt(above), 0)
  env.smoke.clear()
  env.emit(above, 10)
  env.spread()
  assert.equal(env.smokeAt(ceiling), 0)
  h.shell![0].roof!.dropped.add(2)
  env.changed()
  env.spread()
  assert.ok(env.smokeAt(ceiling) > 0)
})

test('an upstairs smoke screen obscures a prone target on that floor and leaves the lower room clear', () => {
  const env = new Environment(village(), daylight)
  const lower = { x: 35.5, y: 35.5 },
    upper = { ...lower, lift: storey }
  const local = (p: typeof upper | typeof lower) =>
    env.visibility({ ...p, x: 33.5 }, p, 0.42, 0.42, 0, [])
  const before = local(upper),
    below = local(lower)
  env.emit(upper, 10)
  assert.ok(local(upper) < before * 0.5)
  assert.equal(local(lower), below)
  assert.equal(env.smokeAt(lower), 0)
})

test('smoke thrown from an upstairs window settles at street level', () => {
  const b = new Battle(village())
  const u = b.units[0]
  Object.assign(u, { x: 35.85, y: 35.5, lift: storey, face: 0, lastThreat: b.time, stress: 30 })
  b.environment!.update(b)
  const landing = { x: 38.85, y: 35.5 }
  assert.ok(b.environment!.smokeAt(landing) > 0)
  assert.equal(b.environment!.smokeAt({ ...landing, lift: storey }), 0)
  assert.equal(terrainActor(b, 'smoke'), u)
})

test('door, level and smoke review stops select the right actor after a rewind', () => {
  const b = new Battle(village())
  assert.equal(b.rules, currentRules)
  const stops: [TerrainEvent, number, string][] = [
    ['door', 8.25, 'Hayes'],
    ['floor change', 13.575, 'Cole'],
    ['smoke', 15.25, 'Costa'],
  ]
  for (const [stop, time, name] of stops) {
    while (!b.outcome && !occurred(b, b.units[0], stop)) b.step()
    const actor = terrainActor(b, stop)
    assert.ok(actor)
    assert.equal(b.time, time)
    assert.ok(b.name(actor).endsWith(name))
    if (stop === 'floor change') assert.equal(actor.lift, storey)
    const replay = resume({ rules: b.rules, plan: b.plan, tick: b.tick - 1, commands: [] }, false)
    assert.ok(!occurred(replay, replay.units[0], stop))
    replay.step()
    assert.equal(terrainActor(replay, stop)?.s.id, actor.s.id)
    assert.deepEqual(replay.events, b.events)
    assert.deepEqual(replay.environment!.smoke, b.environment!.smoke)
  }
})

test('a v0.8.0 replay retains the original rain, identification and smoke rules', () => {
  const plan = toPlan({ ...defaults({ light: 'Dusk', weather: 'Rain' }), map: 3 })
  const b = resume({ plan, rules: '0.8.0', commands: [], tick: 60 * hz }, false)
  assert.equal(b.revision, 16)
  assert.equal(b.tick, 2119)
  assert.equal(b.outcome, 'Defeated')
  assert.equal(new Battle(plan, '0.8.1').revision, 17)
  assert.equal(new Battle(plan, '0.8.2').revision, 18)
  assert.equal(new Battle(plan, '0.8.3').revision, 19)
  assert.equal(new Battle(plan).revision, 20)
})
