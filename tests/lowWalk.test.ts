import test from 'node:test'
import assert from 'node:assert/strict'
import { animatedPose, beginFall, gait, localFloor } from '../src/animation'
import type { Vec } from '../src/body'
import { cinemaZoom, closeZoom, fieldZoom, lensRange, TrackingShot } from '../src/camera'
import { composition } from '../src/director'
import { daylight } from '../src/environment'
import { settleTime } from '../src/fallContacts'
import { recordStride } from '../src/locomotion'
import { staysLow } from '../src/lowWalk'
import { campaignRules, type Rules } from '../src/model'
import { reveal } from '../src/reveal'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz } from '../src/sim'

const plan = () => toPlan(defaults(daylight))
const length = (a: Vec, b: Vec) => Math.hypot(...a.map((x, i) => x - b[i]))

function mover(speed: number, stance: 'Standing' | 'Crouching' = 'Standing') {
  const b = new Battle(plan())
  b.boxes = []
  const u = b.units[0]
  Object.assign(u, { x: 10, y: 10, face: 0, heading: 0, travel: 0, slot: 0, moving: true, stance })
  u.velocity = { x: speed, y: 0 }
  const step = () => {
    u.x += speed / hz
    u.travel += speed / hz
    b.tick++
    recordStride(u, b.time, 1 / hz)
  }
  for (let i = 0; i < hz; i++) step()
  return { b, u, step }
}

test('fine detail fades in and the closest lens still leaves the feed coarse', () => {
  assert.equal(reveal(5, 8, 20), 0)
  assert.equal(reveal(20, 8, 20), 1)
  let last = 0
  for (let a = 8; a <= 20; a += 0.1) {
    const now = reveal(a, 8, 20)
    assert.ok(now >= last && now - last < 0.02)
    last = now
  }
  const b = new Battle(plan())
  const u = b.units[0]
  for (const [w, h] of [
    [1280, 600],
    [2560, 1300],
    [700, 900],
  ]) {
    const cam = { x: 0, y: 0, zoom: 1 }
    new TrackingShot().frame(b, u, 0, cam, closeZoom(w, h) * 1.13 * lensRange[1], 'Close')
    assert.ok(cam.zoom <= cinemaZoom)
  }
  const cut = { subject: u, at: 0, label: '', zoom: 40 }
  assert.ok(composition(b, cut as Parameters<typeof composition>[1]).zoom <= fieldZoom)
})

test('a runner takes longer steps than a walker and a change of pace never spins the legs', () => {
  const walk = mover(1.5),
    run = mover(4.4)
  assert.ok(gait(run.u).cycle > gait(walk.u).cycle * 1.6)
  assert.ok(gait(run.u).duty < 0.4 && gait(walk.u).duty === 0.5)
  let before = gait(walk.u).phase
  for (let i = 0; i < 40; i++) {
    walk.u.velocity.x = 1.5 + i * 0.07
    walk.step()
    const now = gait(walk.u).phase
    assert.ok(now > before && now - before < 0.06)
    before = now
  }
})

test('a planted boot does not slide at a walk, a run or bent low, and legs keep their length', () => {
  for (const [speed, stance] of [
    [1.5, 'Standing'],
    [3, 'Standing'],
    [4.5, 'Standing'],
    [1.8, 'Crouching'],
  ] as const) {
    const { b, u, step } = mover(speed, stance)
    let planted = 0
    for (let i = 0; i < 60; i++) {
      const down = [0, 1].map((k) => (gait(u).phase + (k ? 0 : 0.5)) % 1)
      const from = animatedPose(0, u, b.time)
      const x = u.x
      step()
      const to = animatedPose(0, u, b.time)
      for (const k of [0, 1]) {
        const l = to.limbs[k]
        assert.ok(length(l.thigh, l.knee) < 0.46 && length(l.knee, l.boot) < 0.46)
        const share = gait(u).duty
        if (down[k] > share - 0.12 || down[k] < 0.02) continue
        planted++
        assert.ok(Math.abs(from.limbs[k].boot[0] + x - l.boot[0] - u.x) < 0.004)
      }
    }
    assert.ok(planted > 15)
  }
})

test('a crouched walk is bent forward and well below standing height', () => {
  const low = mover(1.6, 'Crouching'),
    tall = mover(1.6)
  const a = animatedPose(0, low.u, low.b.time),
    c = animatedPose(0, tall.u, tall.b.time)
  assert.ok(a.head[2] < c.head[2] - 0.3)
  assert.ok(a.shoulders[0] - a.hip[0] > c.shoulders[0] - c.hip[0] + 0.15)
  // Not a kneel. Both knees stay clear of the ground.
  for (const l of a.limbs) assert.ok(l.knee[2] > 0.15)
})

test('fallen men come to rest on the ground with knees bent the right way', () => {
  for (const [i, angle] of [0, 1, 2, 3, 4, 5].entries()) {
    const { b, u } = mover(i % 2 ? 4 : 0.5, i > 3 ? 'Crouching' : 'Standing')
    u.dead = true
    u.fell = b.time
    u.wounds.push({
      part: 'torso',
      angle,
      time: b.time,
      bleed: 1,
      severity: 0.9,
      blunt: false,
      dressed: false,
      entry: i === 2 ? undefined : 1,
    })
    beginFall(b, u)
    u.down = true
    const at = (t: number) => structuredClone({ ...animatedPose(0, u, b.time + t), barrel: 0 })
    const early = at(0.3)
    const end = at(settleTime)
    const floor = localFloor(0, u)
    assert.ok(end.shoulders[2] - floor(end.shoulders) < 0.3)
    assert.ok(end.hip[2] - floor(end.hip) < 0.3)
    const before = at(settleTime - 0.05)
    for (const [k, l] of end.limbs.entries()) {
      assert.ok(length(l.boot, before.limbs[k].boot) < 0.02)
      assert.ok(Math.abs(length(l.thigh, l.knee) - 0.438) < 0.03)
    }
    // Slow motion glides. Two frames 2 ms apart are never identical mid-fall.
    assert.notDeepEqual(at(0.3), at(0.302))
    assert.deepEqual(at(0.3), early)
    assert.deepEqual(at(9), end)
  }
})

test('men near a known enemy move bent low from v0.42.0, and older battles keep their stances', () => {
  const share = (rules: Rules) => {
    let low = 0,
      all = 0
    for (const seed of [42822, 42848, 43809]) {
      const p = plan()
      p.mission.seed = seed
      const b = new Battle(p, rules)
      while (!b.outcome && b.time < 60) {
        b.step()
        for (const u of b.units) {
          if (u.down || u.reserve || !u.moving || !u.mind.contacts.length) continue
          all++
          low += +(u.stance === 'Crouching')
        }
      }
    }
    return low / all
  }
  assert.ok(share(campaignRules) > share('0.41.0') * 1.4)
  const b = new Battle(plan(), '0.41.0')
  b.units[0].lastThreat = b.time
  assert.equal(staysLow(b, b.units[0]), false)
  const now = new Battle(plan(), campaignRules)
  const u = now.units[0]
  Object.assign(u, { lastThreat: now.time, cover: undefined, path: [{ x: u.x + 6, y: u.y }] })
  assert.equal(staysLow(now, u), true)
  u.fatigue = 95
  assert.equal(staysLow(now, u), false)
})
