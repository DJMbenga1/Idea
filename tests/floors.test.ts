import assert from 'node:assert/strict'
import test from 'node:test'
import { storey, inside } from '../src/arena'
import { daylight, Environment, smokePosition } from '../src/environment'
import { floorOf, floors, floorView, nextFloor } from '../src/floors'
import { currentRules } from '../src/model'
import { occurred, terrainActor } from '../src/review'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume, type TerrainEvent } from '../src/sim'

const village = () => toPlan({ ...defaults(daylight), map: 0 })
const nightRain = { light: 'Night', weather: 'Rain' } as const

test('one switch opens every house at the same level and never hides a man without a marker', () => {
  const b = new Battle(village())
  const [ground, upper] = b.allies
  const enemy = b.units.find((u) => u.side)!
  Object.assign(ground, { x: 30, y: 35 })
  Object.assign(upper, { x: 30, y: 35, lift: storey })
  Object.assign(enemy, { x: 31, y: 35, lift: storey })
  const homes = b.paths.stairs.map((s) => s.home)
  const below = floorView(b, 'Ground', ground)
  assert.equal(below.above.size, 0)
  assert.ok(below.shown.includes(ground) && !below.shown.includes(upper))
  // A contact this observer can't see is not given away by a marker either.
  assert.ok(below.away.includes(upper) && !below.away.includes(enemy) && !below.shown.includes(enemy))
  const above = floorView(b, '2F')
  assert.ok(homes.every((h) => above.above.has(h)))
  assert.ok(above.shown.includes(upper) && above.shown.includes(enemy) && !above.shown.includes(ground))
  assert.ok(above.away.includes(ground))
  assert.ok(above.shown.includes(b.allies[3]))
  // Who stands where, or is selected, never changes which houses are open.
  Object.assign(upper, { lift: 0 })
  assert.equal(floorView(b, 'Ground').above.size, 0)
  assert.ok(homes.every((h) => floorView(b, '2F').above.has(h)))
  assert.deepEqual([...floors], ['Ground', '2F'])
  assert.equal(nextFloor(nextFloor('Ground')), 'Ground')
  assert.deepEqual([floorOf(ground), floorOf({ x: 0, y: 0, lift: storey })], ['Ground', '2F'])
  assert.equal(b.tick, 0)
})

test('a raised floor covers the ground behind the house on the map but not in the orbit view', () => {
  const b = new Battle(village())
  const { home } = b.paths.stairs[0]
  const u = b.allies[0]
  Object.assign(u, { x: home.x + home.w / 2, y: home.y - 1, lift: 0 })
  assert.ok(floorView(b, 'Ground', undefined, { flat: true }).shown.includes(u))
  const map = floorView(b, '2F', undefined, { flat: true })
  assert.ok(map.away.includes(u) && !map.shown.includes(u))
  assert.ok(floorView(b, '2F').shown.includes(u))
  u.y = home.y + home.d + 1
  assert.ok(floorView(b, '2F', undefined, { flat: true }).shown.includes(u))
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
