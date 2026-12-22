import assert from 'node:assert/strict'
import test from 'node:test'
import { inside, storey } from '../src/arena'
import { daylight } from '../src/environment'
import { drift, flareAge, flareAt, flareEvent, flareLight } from '../src/flare'
import { groundPoint, projectedRow } from '../src/flareView'
import type { Conditions, RecordBattle } from '../src/model'
import { occurred } from '../src/review'
import { defaults, lifelineDrill, toPlan, triageDrill } from '../src/scenario'
import { Battle, hz, resume, tick } from '../src/sim'
import { windNames, winds } from '../src/weather'

const night: Conditions = { light: 'Night', weather: 'Clear', wind: 'Calm' }
const village = (conditions = night) => toPlan({ ...defaults(conditions), map: 0 })
const p = { x: 5.5, y: 35.5 }
const overhead = { ...p, start: 0 }
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b)

test('one valid dusk or night launch per live battle, with no changes to daytime or archived games', () => {
  for (const old of ['0.8.0', '0.8.1', '0.8.2', '0.8.3'] as const) {
    const b = new Battle(village(), old)
    assert.ok(!b.launchFlare(50, 35))
    assert.equal(b.environment!.flare, undefined)
    assert.equal(b.orders.length, 0)
  }
  assert.ok(!new Battle(village(daylight)).canFlare)
  assert.ok(!new Battle({ ...triageDrill(), conditions: night }).canFlare)
  assert.ok(new Battle(lifelineDrill(night)).canFlare)
  const b = new Battle(village({ ...night, light: 'Dusk' }))
  const count = b.events.length
  for (const [x, y] of [
    [-1, 20],
    [42, 71],
    [101, 30],
    [50, -0.01],
    [NaN, 0],
    [0, Infinity],
  ]) {
    assert.ok(!b.launchFlare(x, y))
  }
  assert.equal(b.orders.length, 0)
  assert.equal(b.events.length, count)
  assert.ok(b.launchFlare(100, 70))
  assert.ok(!b.launchFlare(50, 35))
  assert.deepEqual(b.orders, [{ order: 'Flare', tick: 0, x: 100, y: 70 }])
  const done = new Battle(village())
  done.finish('Withdrawn')
  assert.ok(!done.launchFlare(50, 35))
})

test('the canopy descends, drifts freely beyond the map and fades before burnout', () => {
  for (const wind of windNames) {
    const target = { x: 1, y: 69, start: 7.025 }
    assert.equal(flareAt(target, wind, 9), undefined)
    const start = flareAt(target, wind, 9.025)!
    const half = flareAt(target, wind, 17.025)!
    const last = flareAt(target, wind, 25)!
    const vector = winds[wind]
    assert.deepEqual(drift(target, wind, 16), { x: 1 + 16 * vector.x, y: 69 + 16 * vector.y })
    assert.equal(start.x, 1)
    assert.equal(start.y, 69)
    assert.equal(half.x, 1 + 8 * vector.x)
    assert.equal(half.y, 69 + 8 * vector.y)
    assert.ok(start.altitude > half.altitude && half.altitude > last.altitude)
    assert.ok(last.power > 0 && last.power < 0.01)
    assert.equal(flareAt(target, wind, 25.025), undefined)
    assert.equal(flareAge(target, 25.025), 18)
    assert.equal(flareEvent(target, 9.025), 'Flare ignited')
    assert.equal(flareEvent(target, 9.05), undefined)
  }
})

test('local illumination increases sight for both sides only while a flare burns', () => {
  const b = new Battle(village()),
    env = b.environment!
  const other = { x: 11.5, y: 35.5 }
  const sight = (t: number) => env.visibility(other, p, 1.5, 1.5, t, [])
  const back = (t: number) => env.visibility(p, other, 1.5, 1.5, t, [])
  const before = sight(0),
    beforeBack = back(0)
  assert.ok(b.launchFlare(p.x, p.y))
  assert.equal(sight(1.975), before)
  near(env.illumination(p, 2, []), 1)
  assert.ok(sight(2) > before && back(2) > beforeBack)
  assert.equal(env.illumination({ x: 95, y: 35 }, 2, []), env.ambient(2))
  assert.equal(sight(18), before)
  assert.equal(back(18), beforeBack)
})

test('smoke and passing weather weaken the light at the point of exposure', () => {
  const env = new Battle(village()).environment!
  const light = (time: number) => flareLight(env, p, flareAt(overhead, 'Calm', time)!)
  near(light(3), 1)
  env.emit(p, 5)
  near(light(3), 0.15)
  env.smoke.clear()
  env.conditions = { ...night, front: { weather: 'Fog', start: 5 } }
  near(light(5), 1)
  near(light(15), 1 - 0.55 / 2)
  env.conditions = { ...night, weather: 'Rain' }
  near(light(5), 0.78)
})

test('the roof, upper deck and open stairwell each block or admit overhead light', () => {
  const env = new Battle(village()).environment!
  const ground = { x: 31.5, y: 35.5 },
    upper = { ...ground, lift: storey }
  const home = env.homes.find((h) => inside(h, ground))!
  const source = flareAt({ ...ground, start: 0 }, 'Calm', 3)!
  assert.equal(flareLight(env, upper, source), 0)
  home.shell![0].roof!.dropped.add(2)
  env.changed()
  near(flareLight(env, upper, source), 1)
  assert.equal(flareLight(env, ground, source), 0)
  const stair = { ...ground, y: 33.15 }
  near(flareLight(env, stair, { ...source, ...stair }), 1)
  // A slanting ray still encounters the neighboring intact roof strip.
  assert.equal(flareLight(env, upper, { ...source, x: 44 }), 0)
})

test('a standing tree shadows the far side without concealing a target underneath the canopy', () => {
  const env = new Battle(village()).environment!
  const source = flareAt({ ...overhead, x: 20 }, 'Calm', 3)!
  const bright = flareLight(env, p, source)
  assert.ok(bright > 0)
  env.boxes.push({ x: 6, y: 35, w: 1, d: 1, h: 7, kind: 'tree' })
  assert.equal(flareLight(env, p, source), 0)
  near(flareLight(env, p, { ...source, x: p.x }), 1)
})

test('screen placement follows the terrain on the four maps', () => {
  for (let map = 0; map < 4; map++) {
    for (const target of [
      { x: 39, y: 24 },
      { x: 43, y: 39 },
      { x: 50, y: 35 },
      { x: 58, y: 27 },
    ]) {
      const result = groundPoint({ map }, target.x, projectedRow({ map }, target))
      assert.equal(result.x, target.x)
      assert.equal(Math.round(result.y), target.y)
    }
  }
})

test('same-tick orders survive a checkpoint, rewind and report replay with an active weather front', () => {
  const plan = village({ ...night, wind: 'East', front: { weather: 'Fog', start: 5 } })
  const b = new Battle(plan)
  for (let i = 0; i < 7 * hz + 1; i++) b.step()
  assert.ok(b.command('Hold'))
  assert.ok(b.launchFlare(50, 35))
  const record: RecordBattle = JSON.parse(
    JSON.stringify({ plan, rules: b.rules, commands: b.orders, tick: b.tick }),
  )
  const restored = resume(record, false)
  assert.deepEqual(restored.environment!.flare, b.environment!.flare)
  assert.deepEqual(restored.orders, b.orders)
  const replay = resume(record, true)
  const rewound = resume({ ...record, tick: record.tick - 1 }, false)
  assert.ok(rewound.canFlare)
  for (const battle of [b, restored, replay, rewound]) {
    const times = []
    while (!battle.outcome && battle.time <= battle.duration) {
      tick(battle, record)
      if (occurred(battle, battle.units[0], 'flare')) times.push(battle.time)
    }
    assert.deepEqual(times, [9.025, 17.025, 25.025])
    assert.deepEqual(battle.orders, record.commands)
    assert.deepEqual(battle.events, b.events)
    assert.equal(battle.tick, b.tick)
    assert.equal(battle.outcome, b.outcome)
  }
})
