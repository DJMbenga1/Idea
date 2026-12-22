import assert from 'node:assert/strict'
import test from 'node:test'
import { animatedPose, beginFall } from '../src/animation'
import { altitude, type Box } from '../src/arena'
import { autoFrame, TrackingShot } from '../src/camera'
import { highlights } from '../src/cinema'
import { reflections } from '../src/echo'
import { daylight } from '../src/environment'
import { flybys, onRoute, recordFix, recordFlyby, route, startlePose } from '../src/experience'
import { sampleContacts, trackContacts } from '../src/fallContacts'

import { defaults, toPlan } from '../src/scenario'
import { flex, sling } from '../src/webbing'
import { footfall, bootprints } from '../src/footfalls'
import { Battle, hz, resume } from '../src/sim'

const battle = () => new Battle(toPlan(defaults(daylight)))
const wall = (x: number): Box => ({ x, y: 5, w: 0.2, d: 10, h: 3, base: 0, kind: 'stone' })
const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 0.00001, actual + ' != ' + expected)

test('a route starts at deployment, follows changes of floor and can be picked on the return leg', () => {
  const u = battle().units[0]
  const start = route(u)[0]
  assert.equal(start.tick, 0)
  assert.equal(start.distance, 0)
  const { x, y } = start
  Object.assign(u, { x: x + 4, lift: 3 })
  recordFix(u, 10)
  recordFix(u, 10)
  assert.equal(route(u).length, 2)
  assert.equal(route(u)[1].distance, 5)
  assert.equal(onRoute(route(u), { x: x + 2, y: y + 1 })!.tick, 5)
  Object.assign(u, { x, lift: 0 })
  recordFix(u, 20)
  assert.equal(onRoute(route(u), { x: x + 2, y: y + 1 })!.tick, 15)
  assert.equal(route(u).at(-1)!.distance, 10)
  assert.equal(onRoute([], { x, y }), undefined)
})

test('the two near misses at the mill rebuild on the right ticks without disclosing the source', () => {
  const b = battle()
  const player = b.units[1]
  while (b.tick < 342) b.step()
  const earlier = resume({ plan: b.plan, rules: b.rules, commands: [], tick: 335 }, false)
  const copy = earlier.units[1]
  assert.deepEqual(flybys(copy), [])
  assert.ok(route(copy).every((p) => p.tick <= 335))
  assert.equal(flybys(player).length, 2)
  assert.deepEqual(
    highlights(b, player.s.id, true).filter((e) => e.label.startsWith('Near miss')),
    [
      { tick: 336, label: 'Near miss · Left' },
      { tick: 342, label: 'Near miss · Right' },
    ],
  )
  earlier.step()
  assert.equal(flybys(copy).length, 1)
  assert.equal(flybys(copy)[0].fast, true)
  assert.ok(!('from' in flybys(copy)[0]))
  while (earlier.tick < b.tick) earlier.step()
  assert.deepEqual(route(copy), route(player))
  assert.deepEqual(flybys(copy), flybys(player))
  assert.deepEqual(earlier.events, b.events)
})

test('a near miss bends the upper body away after a short latency and both hands stay on the weapon', () => {
  const u = battle().units[0]
  u.face = 0
  const steady = animatedPose(0, u, 1.18)
  recordFlyby(u, 1, { x: u.x, y: u.y + 0.45, z: 1.35 }, 1.6, 0.45, 700)
  assert.equal(startlePose(u, 1.025), undefined)
  const reaction = animatedPose(0, u, 1.18)
  assert.ok(reaction.head[1] < steady.head[1] - 0.05)
  assert.ok(reaction.head[2] < steady.head[2])
  assert.deepEqual(reaction.limbs[0].hand, reaction.barrel(0.46, -0.057))
  assert.deepEqual(reaction.limbs[1].hand, reaction.barrel(0.256, -0.057))
  assert.equal(startlePose(u, 1.58), undefined)
  recordFlyby(u, 2, { x: u.x, y: u.y - 0.45, z: 1.35 }, 1.6, 0.45, 240)
  assert.ok(startlePose(u, 2.18)!.lean > 0)
  assert.equal(flybys(u)[1].fast, false)
  recordFlyby(u, 3, { x: u.x, y: u.y, z: 2.35 }, 1.6, 0.75, 700)
  assert.equal(flybys(u).at(-1)!.side, 'Overhead')
  assert.equal(startlePose(u, 3.18)!.lean, 0)
})

test('Auto holds on the selected soldier through shots and falls and freezes exactly when paused', () => {
  const b = battle(),
    u = b.units[0]
  const camera = new TrackingShot(),
    cam = { x: 0, y: 0, zoom: 1 }
  u.target = b.units.at(-1)!
  camera.frame(b, u, 0, cam, 17, 'Auto', true)
  const before = cam.zoom
  u.lastShot = 0.75
  camera.frame(b, u, 0.8, cam, 17, 'Auto', true)
  assert.ok(cam.zoom > before * 1.3)
  assert.ok(Math.abs(cam.x - u.x) < 1)
  const paused = { ...cam }
  camera.frame(b, u, 0.8, cam, 17, 'Auto', true)
  assert.deepEqual(cam, paused)
  u.down = true
  assert.equal(autoFrame(u, 0.8).tight, 0)
  u.down = false
  u.reload = 1.5
  assert.ok(autoFrame(u, 3).tight > 0)
})

test('a wall can disappear during a fall without editing contact in earlier frames', () => {
  function simulate(remove: boolean) {
    const b = battle(),
      u = b.units[0]
    Object.assign(u, { x: 10, y: 10, face: 0, velocity: { x: 3, y: 0 } })
    b.boxes = [wall(11.36)]
    beginFall(b, u)
    u.down = true
    const stock = (t: number) => animatedPose(b.terrain, u, t).barrel(0)
    const before = stock(0.025)
    if (remove) b.boxes = []
    for (b.tick = 1; b.tick <= 2 * hz; b.tick++) sampleContacts(b)
    const result = stock(0.42)
    assert.deepEqual(stock(0.025), before)
    assert.deepEqual(stock(0.42), result)
    return result[0]
  }
  assert.ok(simulate(true) > 1.36)
  assert.ok(simulate(false) < 1.36)
})

test('a moving bystander obstructs only the portion of a fall they actually occupy', () => {
  const b = battle(),
    [u, v] = b.units
  b.boxes = []
  Object.assign(u, { x: 10, y: 10, face: 0 })
  const at = trackContacts(b, u)
  Object.assign(v, { x: 10.75, y: 10, face: 0 })
  b.tick = 2
  sampleContacts(b)
  v.x += 5
  b.tick = 4
  sampleContacts(b)
  const contact = (t: number) => at(t)?.([0.74, 0, 1.1], 0.15)
  assert.ok(!contact(0.025))
  assert.ok(contact(0.05))
  assert.ok(!contact(0.1))
})

test('single and double wall paths use full travel distance and reject occluded faces', () => {
  const env = battle().environment!
  const listener = { x: 10, y: 10 },
    source = { ...listener, z: altitude(env, listener) + 1.4 }
  env.boxes = [wall(14), wall(4.8)]
  const echoes = () => reflections(env, source, listener)
  const paths = echoes()
  assert.deepEqual(
    paths.map((p) => p.bounces),
    [1, 1, 2],
  )
  near(paths[0].delay, 8 / 343)
  near(paths[1].delay, 10 / 343)
  near(paths[2].delay, 18 / 343)
  assert.ok(paths[2].gain < paths[1].gain)
  const barrier = wall(12)
  env.boxes.push(barrier)
  assert.ok(echoes().every((e) => e.x !== 14))
  near(echoes()[2].delay, 14 / 343)
  barrier.part = 'lintel'
  barrier.base = 2.1
  near(echoes()[0].delay, 8 / 343)
  env.boxes = []
  assert.deepEqual(echoes(), [])
})

test('the sling holds both swivels, keeps its length under recoil and falls clear of the ground', () => {
  const u = battle().units[0]
  Object.assign(u, { lastShot: 1, moving: true, velocity: { x: 3, y: 0 } })
  const curve = (height: number, t: number) =>
    sling([0, 0, height], [0.61, 0, height], () => 0, flex(u, t))
  const high = curve(1.3, 1)
  assert.deepEqual(high[0], [0, 0, 1.3])
  assert.deepEqual(high.at(-1), [0.61, 0, 1.3])
  assert.notDeepEqual(high, curve(1.3, 1.08))
  const low = curve(0.05, 1)
  assert.ok(low.every((p) => p[2] >= 0.01))
  for (const path of [low, high, curve(1.3, 1.08)]) {
    const actual = path
      .slice(1)
      .reduce((n, p, i) => n + Math.hypot(...p.map((x, j) => x - path[i][j])), 0)
    assert.ok(Math.abs(actual - 0.86) < 0.005)
  }
})

test('each planted boot leaves one weather-dependent print, with no prints climbing or crawling', () => {
  const b = new Battle(toPlan(defaults({ weather: 'Rain', light: 'Day' })))
  const u = b.units[0]
  Object.assign(u, { x: 4, y: 10, face: 0, heading: 0, slot: 0, travel: 0.74 })
  footfall(b, u, 0.1)
  u.travel += 0.05
  footfall(b, u, 0.05)
  assert.equal(bootprints(b).length, 1)
  assert.equal(bootprints(b)[0].wet, 1)
  u.travel = 1.49
  footfall(b, u, 0.1)
  assert.equal(bootprints(b)[1].foot, -bootprints(b)[0].foot)
  u.lift = 3.15
  footfall(b, u, 0.1)
  u.lift = 0
  u.stance = 'Prone'
  footfall(b, u, 0.1)
  assert.equal(bootprints(b).length, 2)
})
