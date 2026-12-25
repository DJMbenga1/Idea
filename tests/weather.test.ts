import assert from 'node:assert/strict'
import test from 'node:test'
import { soundPath, stepRange } from '../src/acoustics'
import { inside, storey } from '../src/arena'
import { createCompany, offers } from '../src/campaign'
import { daylight, forecast, smokePosition } from '../src/environment'
import { clock, type Conditions } from '../src/model'
import { occurred } from '../src/review'
import { defaults, lifelineDrill, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { forecastText, frontMix, frontPosition, intensity, windNames, winds } from '../src/weather'

const approaching: Conditions = { ...daylight, wind: 'East', front: { weather: 'Rain', start: 5 } }
const village = (conditions: Conditions) => toPlan({ ...defaults(conditions), map: 0 })
const west = { x: 4.5, y: 35.5 },
  east = { x: 94.5, y: 35.5 }
function close(a: number, b: number) {
  assert.ok(Math.abs(a - b) < 1e-9, a + ' != ' + b)
}

test('the front enters from upwind and the marker tracks the local midpoint', () => {
  for (const wind of windNames) {
    const { x, y } = winds[wind]
    const up = { x: 50 - 50 * x, y: 35 - 35 * y },
      down = { x: 50 + 50 * x, y: 35 + 35 * y }
    assert.equal(frontMix(wind, up, 0), 0)
    assert.equal(frontMix(wind, down, 20), 1)
    assert.equal(frontPosition(wind, -1), undefined)
    assert.equal(frontPosition(wind, 21), undefined)
    if (wind === 'Calm') {
      assert.equal(frontMix(wind, west, 5), 0.25)
      assert.equal(frontMix(wind, east, 5), 0.25)
      assert.equal(frontPosition(wind, 5), undefined)
      continue
    }
    assert.equal(frontMix(wind, up, 4), 1)
    assert.equal(frontMix(wind, down, 16), 0)
    for (const t of [2, 6, 10, 14, 18]) {
      const q = frontPosition(wind, t)!
      close(frontMix(wind, { x: 100 * q, y: 70 * q }, t), 0.5)
    }
  }
})

test('fog gives way to rain continuously and a clearing front restores dry ground', () => {
  const p = { x: 50, y: 35 }
  const fog: Conditions = { ...approaching, weather: 'Fog' }
  const clearing: Conditions = { ...approaching, weather: 'Rain', front: { weather: 'Clear', start: 5 } }
  const env = new Battle(village(clearing)).environment!
  for (const t of [5, 13, 14, 15, 16, 17, 25]) {
    const wet = intensity(fog, 'East', p, t, 'Rain')
    close(wet + intensity(fog, 'East', p, t, 'Fog'), 1)
    env.time = t
    close(env.rain(p), 1 - wet)
  }
  assert.equal(env.localWeather(p), 'Clear')
  assert.equal(env.exposedRain(p), 0)
})

test('drifting smoke favors the chosen direction and diffuses evenly in calm air', () => {
  for (const wind of windNames) {
    const env = new Battle(village({ ...daylight, wind })).environment!
    env.emit(west, 10)
    env.spread()
    const mass = [...env.smoke].reduce((total, [key, m]) => {
      const p = smokePosition(key)
      if (p.lift === 0 && (p.x !== west.x || p.y !== west.y)) {
        const vector = winds[wind]
        const favored = (p.x - west.x) * vector.x + (p.y - west.y) * vector.y > 0
        close(m, 9.5 * (favored ? 0.23 : 0.095))
      }
      return total + m
    }, 0)
    assert.equal(env.smoke.size, 6)
    close(mass, 9.5)
  }
})

test('one rain front changes movement, hearing and smoke loss on only the wet side', () => {
  const b = new Battle(village(approaching)),
    env = b.environment!,
    u = b.units[0]
  env.time = 15
  env.foliage.fill(0)
  assert.equal(env.localWeather(west), 'Rain')
  assert.equal(env.localWeather(east), 'Clear')
  assert.equal(env.localWeather({ x: 50, y: 35 }), 'Clear → Rain 50%')
  assert.equal(env.pace(west), 0.87)
  assert.equal(env.pace(east), 1)
  Object.assign(u, east)
  const dry = stepRange(env, u, env.time)
  Object.assign(u, west)
  close(stepRange(env, u, env.time), dry * 0.68)
  const wetPath = soundPath(env, west, { ...west, x: 8.5 })
  const dryPath = soundPath(env, east, { ...east, x: 98.5 })
  assert.ok(wetPath.rain && !dryPath.rain)
  assert.ok(wetPath.quietCost > dryPath.quietCost && wetPath.shotCost > dryPath.shotCost)
  env.emit(west, 10)
  env.emit(east, 10)
  env.spread()
  const total = [0, 0]
  for (const [k, m] of env.smoke) total[Number(smokePosition(k).x > 50)] += m
  close(total[0], 8.8)
  close(total[1], 9.5)
})

test('roof damage exposes upstairs and open stairs to passing rain while the deck protects downstairs', () => {
  const env = new Battle(village(approaching)).environment!
  const ground = { x: 31.5, y: 35.5 },
    upper = { ...ground, lift: storey }
  const home = env.homes.find((h) => inside(h, ground))!
  env.time = 15
  assert.equal(env.rain(upper), 1)
  assert.equal(env.exposedRain(upper), 0)
  home.shell![0].roof!.dropped.add(2)
  env.changed()
  assert.equal(env.exposedRain(upper), 1)
  assert.equal(env.exposedRain(ground), 0)
  assert.equal(env.exposedRain({ ...ground, y: 33.15 }), 1)
})

test('both observers see the same fog along the exposed portion of a crossing sight line', () => {
  const env = new Battle(village({ ...approaching, front: { weather: 'Fog', start: 5 } })).environment!
  env.foliage.fill(0)
  const a = { x: 1, y: 4 },
    b = { x: 99, y: 4 }
  const sight = (time: number) => env.visibility(a, b, 1.5, 1.5, time, [])
  close(sight(5), 1)
  close(sight(15), 2 / (1 + 1 / 0.43))
  close(sight(15), env.visibility(b, a, 1.5, 1.5, 15, []))
  close(sight(25), 0.43)
})

test('resuming halfway through a fog front reproduces all three playback stops and the same battle', () => {
  const plan = village({ ...approaching, front: { weather: 'Fog', start: 5 } })
  const b = new Battle(plan)
  while (b.tick < 15 * hz && !b.outcome) b.step()
  assert.ok(occurred(b, b.units[0], 'weather change'))
  const record = { rules: b.rules, plan, tick: b.tick, commands: [] }
  const restored = resume(JSON.parse(JSON.stringify(record)), false)
  assert.equal(restored.environment!.time, 15)
  assert.ok(occurred(restored, restored.units[0], 'weather change'))
  for (const battle of [b, restored]) {
    battle.step()
    assert.ok(!occurred(battle, battle.units[0], 'weather change'))
    while (!battle.outcome && battle.time <= battle.duration) battle.step()
    assert.deepEqual(
      battle.events.filter((e) => e.text.startsWith('Weather')).map((e) => e.time),
      [5, 15, 25],
    )
    assert.equal(battle.outcome, 'Secured')
    assert.equal(battle.time, 31.2)
    assert.equal(battle.plan.conditions!.weather, 'Clear')
  }
  assert.deepEqual(restored.events, b.events)
  assert.deepEqual(restored.environment!.smoke, b.environment!.smoke)
  assert.deepEqual(
    restored.units.map((u) => u.mind.heard),
    b.units.map((u) => u.mind.heard),
  )
})

test('earlier versions retain seed wind, steady conditions and their rescue drill', () => {
  const plan = village({ ...approaching, wind: 'North' })
  for (const version of ['0.8.0', '0.8.1', '0.8.2'] as const) {
    const env = new Battle(plan, version).environment!
    assert.deepEqual(env.conditions, daylight)
    assert.equal(env.wind, 'West')
    assert.equal(lifelineDrill(daylight, version).mission.seed, version === '0.8.2' ? 743 : 736)
  }
  assert.equal(new Battle(plan).environment!.wind, 'North')
  assert.equal(new Battle(village(daylight)).environment!.wind, 'West')
  assert.equal(new Battle(lifelineDrill(daylight)).environment!.wind, 'East')
})

test('campaign briefings give repeatable wind and distinct weather for each transition', () => {
  const m = offers(createCompany())[0]
  for (const sky of [undefined, 1] as const) {
    const conditions = Array.from({ length: 80 }, (_, seed) => {
      const mission = { ...m, seed, sky }
      const c = forecast(mission)
      assert.deepEqual(c, forecast(mission))
      if (c.front) {
        assert.notEqual(c.weather, c.front.weather)
        const { start } = c.front
        assert.ok(
          forecastText(c, seed).includes(
            c.front.weather + ' at ' + (start > 60 ? clock(start) : start + 's'),
          ),
        )
        // Orders signed before 0.40.0 keep the front that crosses at the start.
        assert.ok(sky ? start >= 40 && start <= 110 : start === 5 || start === 10)
      }
      return c
    })
    assert.ok(conditions.some((c) => !c.front) && conditions.some((c) => c.front))
    assert.deepEqual(new Set(conditions.map((c) => c.wind)), new Set(windNames))
  }
})
