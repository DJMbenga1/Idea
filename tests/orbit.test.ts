import { animatedPose } from '../src/animation'
import { weapons } from '../src/model'
import assert from 'node:assert/strict'
import test from 'node:test'
import { OrthographicCamera, Vector3 } from 'three'
import { altitude, storey, type Box } from '../src/arena'
import { TrackingShot, type Camera } from '../src/camera'
import { daylight } from '../src/environment'
import { floorOf, floorView } from '../src/floors'
import { bearing, cutHeight, initialAngles, orbitCenter, orbitView, sweep, turn } from '../src/orbit'
import { plume } from '../src/orbitEffects'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz } from '../src/sim'
import { eject, flight, items, landings } from '../src/spent'

const battle = (map = 3) => new Battle(toPlan({ ...defaults(daylight), map }))
const center = { x: 34, y: 19, z: 1.05 }
const close = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-8, x + ' vs ' + y)

test('the orbit projection agrees with Three for every quadrant, floor and tilt limit', () => {
  for (const yaw of [0, 36, 90, 174, 225, 271, 359])
    for (const tilt of [16, 26, 68]) {
      const v = orbitView(center, { yaw, tilt }, 0)
      const c = new OrthographicCamera(-1, 1, 1, -1, 0.1, 500)
      c.position.set(v.x + v.sx * v.run * 150, v.z + v.rise * 150, v.y + v.sy * v.run * 150)
      c.lookAt(v.x, v.z, v.y)
      c.updateMatrixWorld()
      for (const p of [center, { x: 33, y: 19.4, z: storey }, { x: 35.6, y: 20, z: 0 }]) {
        const pixel = v.project(p.x, p.y, p.z)
        const model = new Vector3(p.x, p.z, p.y).project(c)
        close(pixel.x, model.x)
        close(pixel.y, -model.y)
      }
      const right = v.project(v.x + v.sy, v.y - v.sx, v.z)
      close(right.x, 1)
      close(right.y, 0)
      close(right.depth, 0)
    }
})

test('sweep pauses and rewinds on the tape clock, and manual input takes over without a jump', () => {
  const a = sweep(initialAngles(), 11)
  assert.equal(bearing(a, 11), 36)
  assert.equal(bearing(a, 1), 236)
  assert.equal(bearing(a, 11 + 22.5), 36)
  const m = turn(a, 13, 15, 500)
  assert.equal(bearing(m, 999), bearing(a, 13) + 15)
  assert.equal(m.tilt, 68)
  assert.equal(turn(m, 0, 0, -300).tilt, 16)
  const stopped = sweep(a, 18)
  assert.equal(bearing(stopped, 999), bearing(a, 18))
})

test('a cutaway only shortens obstacles that cover the subject from the current angle', () => {
  const wall: Box = { x: 33, y: 19.6, w: 2, d: 0.5, h: 3, base: 0, kind: 'stone' }
  const before = structuredClone(wall)
  const front = orbitView(center, { yaw: 0, tilt: 24 }, 0)
  assert.ok(cutHeight(wall, 0, front) < 1)
  assert.equal(cutHeight(wall, 0, orbitView(center, { yaw: 180, tilt: 24 }, 0)), wall.h)
  assert.equal(cutHeight({ ...wall, base: storey }, 0, front), wall.h)
  assert.equal(cutHeight({ ...wall, h: 0.24 }, 0, front), 0.24)
  assert.equal(cutHeight({ ...wall, x: 37 }, 0, front), wall.h)
  assert.deepEqual(wall, before)
})

test('orbit stays on Cole through a stair climb, including an upper floor cut and a camera reset', () => {
  const b = battle(0),
    u = b.units.find((u) => u.s.id === 2)!
  const shot = new TrackingShot(),
    cam: Camera = { x: 0, y: 0, zoom: 1 }
  const options = { angles: initialAngles(), lens: 1 }
  for (let i = 0; i < 550; i++) {
    b.step()
    if (i < 498) continue
    if (i === 498) assert.ok(u.stair)
    shot.frame(b, u, b.time, cam, 20, 'Orbit', true, options)
    assert.ok(floorView(b, floorOf(u), u).shown.includes(u))
    const p = cam.orbit!.project(u.x, u.y, altitude(b.terrain, u) + 1)
    assert.ok(Math.hypot(p.x, p.y) < 0.72)
  }
  assert.equal(u.lift, storey)
  assert.ok(cam.orbit!.z > storey)
  shot.frame(b, u, b.time, cam, 20, 'Follow', true)
  assert.equal(cam.orbit, undefined)
})

test('changing lens and subject on a paused frame centers the new soldier immediately', () => {
  const b = battle(),
    u = b.units[0],
    other = b.units.at(-1)!
  const cam: Camera = { x: 0, y: 0, zoom: 1 },
    shot = new TrackingShot()
  shot.frame(b, u, 0, cam, 20, 'Orbit', false, { angles: initialAngles(), lens: 1 })
  const wide = cam.orbit!.z
  shot.frame(b, u, 0, cam, 40, 'Orbit', false, { angles: initialAngles(), lens: 2 })
  assert.ok(cam.orbit!.z > wide + 0.28)
  shot.frame(b, other, 0, cam, 40, 'Orbit', false, { angles: initialAngles(), lens: 2 })
  close(cam.orbit!.x, orbitCenter(b, other, 0, 2).x)
})

test('muzzle particles remain at the firing site, drift with wind and expire', () => {
  const b = battle(),
    u = b.units.find((u) => u.s.id === 109)!
  while (b.tick < 334) b.step()
  const shot = u.shotLog[0],
    calm = { x: 0, y: 0 }
  const first = plume(shot, 0, calm, 4)
  close(first.x, shot.muzzle.x)
  close(first.y, shot.muzzle.y)
  close(first.z, shot.muzzle.z)
  const still = plume(shot, 0.5, calm, 4)
  u.x += 4
  u.face += 1.5
  assert.deepEqual(plume(shot, 0.5, calm, 4), still)
  close(plume(shot, 0.5, { x: 1, y: 0 }, 4).x - still.x, 0.225)
  assert.equal(plume(shot, 1.39, calm, 4).alpha, 0)
})

test('case and magazine sounds coincide with both visible contacts, once at any playback speed', () => {
  for (const magazine of [false, true]) {
    const b = battle(),
      u = b.units[0]
    Object.assign(u, { x: 46, y: 35, face: 0 })
    eject(b, u, magazine ? undefined : { x: 46.7, y: 35, z: 1.4 })
    const item = items(b)[0]
    const heard = []
    for (let i = 0; i < 2 * hz; i++) {
      const since = b.time
      b.tick++
      heard.push(...landings(b, since, u, u))
    }
    assert.deepEqual(landings(b, 0, u, u), heard)
    assert.equal(heard.length, 2)
    assert.deepEqual(
      heard.map((p) => p.bounce),
      [false, true],
    )
    for (const p of heard) {
      const at = flight(b.terrain, item, p.time)
      assert.ok(p.hard)
      assert.equal(p.magazine, magazine)
      close(p.x, at.x)
      close(p.y, at.y)
      close(p.z, altitude(b.terrain, at))
    }
    assert.equal(landings(b, 0, u, b.units.at(-1)).length, 0)
    assert.equal(landings(b, 0, { x: 1, y: 1 }).length, 0)
  }
})

test('sighting brings the eye and both hands to the rifle without shifting the muzzle', () => {
  const b = battle(),
    [u, v] = b.units
  u.target = v
  u.aimed = 0
  const loose = animatedPose(b.terrain, u, 1)
  u.aimed = 0.4
  const tight = animatedPose(b.terrain, u, 1)
  assert.ok(tight.head[1] > loose.head[1] + 0.05)
  assert.ok(tight.head[2] < loose.head[2] - 0.03)
  const length = weapons[u.s.gun].length
  const end = tight.barrel(length)
  loose.barrel(length).forEach((v, i) => close(v, end[i]))
  assert.deepEqual(tight.limbs[0].hand, tight.barrel(0.46, -0.057))
  assert.deepEqual(tight.limbs[1].hand, tight.barrel(0.256, -0.057))
  u.jam = 0.3
  assert.deepEqual(animatedPose(b.terrain, u, 1).head, loose.head)
})
