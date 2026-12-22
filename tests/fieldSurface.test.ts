import assert from 'node:assert/strict'
import test from 'node:test'
import { elevation } from '../src/arena'
import { daylight } from '../src/environment'
import { bootprints } from '../src/footfalls'
import { strikes, kickup, trample } from '../src/groundMotion'
import { orbitView } from '../src/orbit'
import { rainField, reflectionSlope, wetness, type Drop } from '../src/precipitation'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'

const shower = () =>
  new Battle(toPlan({ ...defaults({ ...daylight, weather: 'Rain', wind: 'East' }), map: 3 }))
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + ' vs ' + b)

test('a reflected point on the ground lines up with the mirrored soldier at any orbit angle', () => {
  assert.deepEqual(reflectionSlope(), { x: 0, y: 1 })
  for (const yaw of [0, 45, 130, 270])
    for (const tilt of [16, 26, 68]) {
      const view = orbitView({ x: 21, y: 32, z: 1.3 }, { yaw, tilt }, 0)
      const d = reflectionSlope(view)
      const plane = view.project(22 + 1.7 * d.x, 33 + 1.7 * d.y, 0)
      const mirrored = view.project(22, 33, -1.7)
      close(plane.x, mirrored.x)
      close(plane.y, mirrored.y)
    }
})

test('a receding front leaves water that drains progressively and rewinds exactly', () => {
  const env = shower().environment!
  env.conditions.front = { weather: 'Clear', start: 5 }
  const west = { x: 1, y: 35 },
    east = { x: 99, y: 35 }
  close(wetness(env, west, 0), 1)
  const damp = wetness(env, west, 12)
  assert.ok(0 < damp && damp < wetness(env, east, 12))
  assert.ok(wetness(env, west, 19) < damp)
  close(wetness(env, east, 44), 0)
  close(wetness(env, west, 12), damp)
})

test('wind pushes each streak to its own ripple, independently of the camera and the seek order', () => {
  const env = shower().environment!
  const drops = (time: number, extra = 0, surface = false) => {
    const out: Drop[] = []
    rainField(env, time, { left: 2 - extra, top: 2, right: 4, bottom: 4 }, (p) => out.push(p), surface)
    return out
  }
  const frame = drops(3)
  const d = frame.find((p) => p.age < -0.04)!
  assert.ok(d)
  const next = drops(3.02, 1).find((q) => q.length === d.length)!
  close(next.z, d.z - d.speed * 0.02)
  close(next.x, d.x + 0.23 * d.speed * 0.02)
  close(next.y, d.y)
  const impact = drops(3 - d.age + 0.01, 0, true).find((q) => q.length === d.length)!
  close(impact.x, d.x - 0.23 * d.speed * d.age)
  close(impact.z, elevation(env, impact.x, impact.y))
  close(impact.age, 0.01)
  assert.deepEqual(
    drops(3, 0, true),
    frame.filter((p) => p.age >= 0),
  )
  assert.deepEqual(drops(3), frame)
  env.conditions.weather = 'Clear'
  assert.deepEqual(drops(3), [])
})

test('intact roofs exclude drops and ground splashes', () => {
  const env = shower().environment!
  const home = env.homes[0]
  assert.ok(home)
  const left = Math.ceil(home.x),
    top = Math.ceil(home.y)
  assert.ok(left + 1 < home.x + home.w && top + 1 < home.y + home.d)
  rainField(env, 5, { left, top, right: left + 1, bottom: top + 1 }, () =>
    assert.fail('rain beneath roof'),
  )
})

test('the personal feed hides hostile boot spray and grass movement, and the bent clumps recover', () => {
  const b = shower()
  while (b.time < 4 && !b.outcome) b.step()
  const marks = bootprints(b)
  const p = marks.at(-1)!
  assert.ok(p)
  const observer = b.units.find((u) => u.side !== p.side)!
  assert.ok(observer)
  assert.ok(strikes(b, p.time + 0.05).includes(p))
  assert.ok(!strikes(b, p.time + 0.05, observer).includes(p))
  close(trample([p], p.x, p.y, p.time + 2.4), 0)
  assert.ok(trample([p], p.x, p.y, p.time + 0.05) > 0.93)
  const spray = (age: number) => {
    const out: number[][] = []
    kickup(b, p, p.time + age, (x, y, z, r, wet) => {
      assert.ok(wet && z > elevation(b.terrain, x, y))
      out.push([x, y, z, r])
    })
    return out
  }
  const first = spray(0.05)
  assert.ok(first.length > 0)
  assert.deepEqual(spray(-0.1), [])
  assert.deepEqual(spray(0.5), [])
  assert.deepEqual(spray(0.05), first)
})
