import assert from 'node:assert/strict'
import test from 'node:test'
import { airAt, fieldLights, flashAt, lampHeight, lightLimit, orbitRange } from '../src/fieldLight'
import { floorView } from '../src/floors'
import { campaignRules, type Conditions } from '../src/model'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'

const mill = (weather: Conditions['weather'] = 'Rain') =>
  new Battle(toPlan(defaults({ weather, light: 'Night' }), true), campaignRules)

test('practical lighting follows the visible floor and respects opaque cover', () => {
  const b = mill()
  const env = b.environment!
  const floors = floorView(b, 'Ground')
  const subject = { x: 36, y: 35 }
  const sample = () => fieldLights(env, floors, 3, subject)
  assert.equal(sample().length, 1)
  assert.equal(sample()[0].z, lampHeight)
  assert.equal(fieldLights(env, { ...floors, onFloor: () => false }, 3, subject).length, 0)
  env.boxes.push({ kind: 'stone', x: 37, y: 34, w: 0.5, d: 2, h: 2.2 })
  assert.deepEqual(sample(), [])
})

test('a parachute flare adds light only while burning and follows the wind', () => {
  const b = mill('Clear')
  const env = b.environment!
  const focus = { x: 5.5, y: 35.5 }
  const sources = (t: number) => fieldLights(env, floorView(b, 'Ground'), t, focus)
  env.flare = { ...focus, start: 0 }
  assert.deepEqual(sources(1.99), [])
  const lit = sources(2)[0]
  assert.equal(lit.z, 20)
  assert.ok(sources(3)[0].z < lit.z)
  assert.notEqual(sources(3)[0].x, lit.x)
  assert.deepEqual(sources(18), [])
  assert.deepEqual(sources(2)[0], lit)
})

test('fog shortens the background range and leaves sheltered cameras clear', () => {
  const point = { x: 12, y: 35 }
  const at = (weather: Conditions['weather']) => airAt(mill(weather).environment!, point, 0)!
  const fog = at('Fog')
  assert.ok(fog.near < orbitRange && fog.far > orbitRange)
  assert.ok(fog.far < at('Rain').far && at('Rain').far < at('Clear').far)
  const home = new Battle(
    toPlan({ ...defaults({ light: 'Day', weather: 'Fog' }), map: 0 }),
    campaignRules,
  ).environment!
  const { x, y } = home.homes[0]
  assert.equal(airAt(home, { x: x + 1, y: y + 1 }, 0), undefined)
})

test('replaying the rainy mill burst is deterministic and preserves the v0.9.7 engagement', () => {
  // This comparison covers the two camera releases with identical combat rules.
  const b = new Battle(mill().plan, '0.9.8')
  const old = new Battle(structuredClone(b.plan), '0.9.7')
  assert.equal(b.revision, old.revision)
  for (let i = 0; i < 547; i++) {
    b.step()
    old.step()
  }
  const shooter = b.units.find((u) => u.s.id === 1)!
  const shot = shooter.shotLog.at(-1)!
  assert.equal(shot.tick, 547)
  const floors = floorView(b, 'Ground')
  const sample = (time: number) => fieldLights(b.environment, floors, time, shooter)
  const flash = sample(b.time).find((p) => p.x === shot.muzzle.x)!
  assert.equal(flash.z, shot.muzzle.z)
  assert.ok(flashAt(shooter, b.time + 0.06) < flashAt(shooter, b.time))
  assert.equal(flashAt(shooter, b.time - 0.01), 0)
  assert.deepEqual(sample(b.time + 0.15), sample(b.time - 0.01))
  assert.deepEqual(
    fieldLights(b.environment, { ...floors, shown: [] }, b.time, shooter),
    sample(b.time + 0.15),
  )
  const burst = fieldLights(
    b.environment,
    { ...floors, shown: Array(10).fill(shooter) },
    b.time,
    shooter,
  )
  assert.equal(burst.length, lightLimit)
  assert.ok(sample(b.time).some((p) => p.x === flash.x))
  assert.deepEqual(b.events, old.events)
  assert.deepEqual(
    b.units.map((u) => u.shotLog),
    old.units.map((u) => u.shotLog),
  )
})
