import assert from 'node:assert/strict'
import test from 'node:test'
import { storey, type Box } from '../src/arena'
import { directSun, SunMap } from '../src/daylight'
import { doorLeaves, startDoor } from '../src/doorMotion'
import { develop } from '../src/fieldLens'
import { orbitRange } from '../src/fieldLight'
import { campaignRules } from '../src/model'
import { initialAngles, orbitView } from '../src/orbit'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'

const view = orbitView({ x: 35, y: 35, z: 1 }, initialAngles(), 0)
const village = () =>
  new Battle(toPlan({ ...defaults({ weather: 'Clear', light: 'Day' }), map: 0 }, true), campaignRules)
const entry: Box = {
  kind: 'wood',
  part: 'door',
  face: 'East',
  base: 0,
  x: 36.7,
  y: 34,
  w: 0.16,
  d: 2,
  h: 2.35,
}

test('a moving door turns about both jambs away from the approach and seeks to the same angle', () => {
  const door = { ...entry }
  startDoor(door, 4, { x: 36, y: 35 })
  const at = (t: number) => doorLeaves(door, true, t)
  const [a, b] = at(4.08)
  for (const leaf of [a, b]) {
    assert.ok(leaf.cx > 36.78 && leaf.cx < 37.28)
    assert.ok(Math.abs(leaf.cx - leaf.ux / 2 - 36.78) < 1e-8)
  }
  assert.equal(a.cy - a.uy / 2, 34)
  assert.equal(b.cy - b.uy / 2, 36)
  assert.deepEqual(at(4), doorLeaves(door, false, 4))
  assert.deepEqual(at(5), at(18))
  assert.deepEqual(at(4.08), [a, b])
  const upstairs = { ...door, w: 2, d: 0.22, upper: true }
  startDoor(upstairs, 1, { x: 37, y: 35 })
  assert.ok(doorLeaves(upstairs, true, 2).every((p) => p.cy < 34))
  // Restored sectors have no new opening animation on frame one.
  assert.deepEqual(doorLeaves(entry, true, 0), doorLeaves(entry, true, 100))
})

test('a doorway admits the sun as it opens, and the deck shields the floor below a roof breach', () => {
  const b = village(),
    env = b.environment!,
    sun = new SunMap()
  const door = env.boxes.find(
    (o) => o.part === 'door' && o.face === 'East' && o.x > 36 && o.x < 37 && o.y === 34,
  )!
  const sample = (t: number) => {
    sun.update(view, env, env.boxes, t)
    return sun.visibility(35.8, 34.54, 0.02)
  }
  assert.equal(sample(0), 0)
  env.boxes.splice(env.boxes.indexOf(door), 1)
  env.open.push(door)
  startDoor(door, 1, { x: 36.2, y: 35 })
  assert.equal(sample(1), 0)
  assert.equal(sample(2), 1)
  assert.equal(sample(1), 0)
  const room = env.homes[0]
  const upper = () => sun.visibility(29.55, 34.2, storey + 0.05)
  assert.equal(upper(), 0)
  room.shell![0].roof!.dropped.add(2)
  sample(2)
  assert.equal(upper(), 1)
  assert.equal(sun.visibility(29.55, 34.2, 0.05), 0)
})

test('light follows actual cover height, survives a pan and returns through a missing section', () => {
  const sun = new SunMap()
  const wall: Box = { ...entry, kind: 'stone', h: 1.35 }
  sun.update(view, 0, [wall], 0)
  const sample = () => sun.visibility(36, 34.64, 0)
  assert.equal(sample(), 0)
  assert.equal(sun.visibility(36, 34.64, 1), 1)
  sun.update(orbitView({ x: 36.36, y: 33.5, z: 1.4 }, { yaw: 230, tilt: 57 }, 1), 0, [wall], 1)
  assert.equal(sample(), 0)
  sun.update(view, 0, [{ ...wall, integrity: 0 }], 2)
  assert.equal(sample(), 1)
})

test('a canopy sways on the tape clock and direct sun softens with weather and disappears at night', () => {
  const sun = new SunMap()
  const tree: Box = { kind: 'tree', base: 0, x: 35, y: 35, w: 0.4, d: 0.4, h: 3.2 }
  const env = village().environment!
  const sample = (t: number) => {
    sun.update(view, env, [tree], t)
    return sun.heights.slice()
  }
  const a = sample(2)
  assert.notDeepEqual(sample(3), a)
  assert.deepEqual(sample(2), a)
  assert.equal(directSun(env, view, 0), 1)
  env.conditions = { light: 'Day', weather: 'Rain' }
  assert.ok(directSun(env, view, 0) < 0.25)
  env.conditions = { light: 'Night', weather: 'Clear' }
  assert.equal(directSun(env, view, 0), 0)
})

test('the lens holds a near silhouette sharp and softens only out-of-focus neighbours', () => {
  const depth = new Float32Array(81).fill(-orbitRange - 4)
  const data = new Uint8ClampedArray(81 * 4).fill(255)
  const frame = { data, width: 9, height: 9 } as ImageData
  const lens = { view, sun: new SunMap(), strength: 0 }
  data.fill(0, 0, 4)
  data.fill(0, 4 * 40, 4 * 40 + 3)
  depth[40] = -orbitRange
  develop(frame, new Uint8ClampedArray(data.length), depth, 4, 4, lens)
  assert.equal(data[40 * 4], 0)
  assert.equal(data[41 * 4], 255)
  assert.equal(data[3], 0)
  depth[40] = -orbitRange - 4
  develop(frame, new Uint8ClampedArray(data.length), depth, 4, 4, lens)
  assert.ok(data[40 * 4] > 0 && data[40 * 4] < 255)
  assert.ok(data[41 * 4] < 255)
})
