import test from 'node:test'
import assert from 'node:assert/strict'
import { settleTime } from '../src/fallContacts'
import { animatedPose, beginFall, changingAction, type Skeleton } from '../src/animation'
import { type Vec, pose } from '../src/body'
import { daylight } from '../src/environment'
import { locomotion, recordStride } from '../src/locomotion'
import { wound } from '../src/physics'
import { captureStep, displayPose } from '../src/playbackPose'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz } from '../src/sim'

const distance = (a: Vec, b: Vec) => Math.hypot(...a.map((x, i) => x - b[i]))
function runner() {
  const b = new Battle(toPlan(defaults(daylight)))
  b.boxes = []
  const u = b.units[0]
  Object.assign(u, {
    x: 10,
    y: 10,
    face: 0,
    heading: 0,
    travel: 0.31,
    slot: 0,
    moving: true,
    velocity: { x: 2.3, y: 0 },
  })
  for (b.tick = 1; b.tick <= 36; b.tick++) recordStride(u, b.time, 1 / hz)
  return { b, u }
}
const joints = (p: Skeleton) => [
  p.head,
  p.shoulders,
  p.hip,
  ...p.limbs.flatMap((l) => [l.boot, l.knee, l.hand, l.elbow]),
  p.barrel(0),
  p.barrel(1),
]

test('a turn leaves the support boot planted and braking settles the stride over multiple ticks', () => {
  const { b, u } = runner()
  const foot = () => {
    const [x, y] = animatedPose(0, u, b.time).limbs[1].boot
    return [
      u.x + x * Math.cos(u.face) - y * Math.sin(u.face),
      u.y + x * Math.sin(u.face) + y * Math.cos(u.face),
      0,
    ] as Vec
  }
  const planted = foot()
  b.tick++
  u.face = 0.34
  u.x += 0.05
  u.travel += 0.05
  recordStride(u, b.time, 1 / hz)
  assert.ok(distance(foot(), planted) < 1e-5)
  const moving = animatedPose(0, u, b.time)
  u.moving = false
  u.velocity.x = 0
  b.tick++
  recordStride(u, b.time, 1 / hz)
  assert.ok(locomotion(u, b.time).drive > 0.6)
  const braking = animatedPose(0, u, b.time)
  assert.ok(distance(moving.limbs[0].boot, braking.limbs[0].boot) < 0.1)
  for (let i = 0; i < 24; i++) recordStride(u, ++b.tick / hz, 1 / hz)
  assert.equal(locomotion(u, b.time).drive, 0)
})
test('a weak leg clears less ground while the other foot and the collision rig stay fixed', () => {
  const { b, u } = runner()
  const healthy = animatedPose(0, u, b.time)
  u.injuries.push('left leg')
  const raw = pose(u, b.time)
  const hurt = animatedPose(0, u, b.time)
  assert.ok(hurt.limbs[0].boot[2] < healthy.limbs[0].boot[2] - 0.05)
  assert.deepEqual(hurt.limbs[1].boot, healthy.limbs[1].boot)
  assert.deepEqual(pose(u, b.time).limbs, raw.limbs)
})
test('slow motion fills in root travel and uses the short arc across the angle wrap', () => {
  const { b, u } = runner()
  const then = b.time
  u.face = Math.PI - 0.015
  const before = animatedPose(b.terrain, u, then)
  captureStep(b, hz)
  u.x += 0.055
  u.travel += 0.055
  u.face = -Math.PI + 0.015
  b.tick++
  recordStride(u, b.time, 1 / hz)
  const now = animatedPose(b.terrain, u, b.time)
  const values: number[] = []
  for (let i = 0; i < 6; i++) {
    const at = then + i / (hz * 6)
    const p = displayPose(b.terrain, u, at)
    assert.equal(p, displayPose(b.terrain, u, at))
    assert.ok(Math.abs(p.angle - Math.PI) < 0.016)
    values.push(u.x + Math.cos(p.angle) * p.hip[0] - Math.sin(p.angle) * p.hip[1])
  }
  assert.ok(values.every((x, i) => !i || x > values[i - 1]))
  assert.ok(
    Math.abs(
      values[0] - (10 + Math.cos(before.angle) * before.hip[0] - Math.sin(before.angle) * before.hip[1]),
    ) < 1e-7,
  )
  assert.deepEqual(joints(displayPose(b.terrain, u, b.time)), joints(now))
  assert.deepEqual(joints(animatedPose(b.terrain, u, b.time)), joints(now))
})
test('a shot interrupts the running pose without straightening the body or dropping the rifle in one tick', () => {
  const { b, u } = runner()
  b.fire(b.units.at(-1)!, u)
  const round = b.rounds.pop()!
  const from = joints(animatedPose(b.terrain, u, b.time))
  wound(b, u, round, { t: 0, part: 'head' })
  assert.ok(u.down)
  const hit = joints(animatedPose(b.terrain, u, b.time))
  hit.forEach((v, i) => assert.ok(distance(v, from[i]) < 1e-7))
  const next = joints(animatedPose(b.terrain, u, b.time + 1 / hz))
  next.forEach((v, i) => assert.ok(distance(v, from[i]) < 0.12))
  assert.ok(next[0][0] > from[0][0])
})
test('a living casualty reaches with the sound arm and breathes after settling. Fatal falls remain still', () => {
  function fall(dead: boolean) {
    const { b, u } = runner()
    changingAction(b, u, 0.092)
    u.dead = dead
    u.fell = b.time
    u.wounds.push({
      part: 'arm',
      limb: 'right arm',
      angle: 0,
      time: b.time,
      bleed: 0.3,
      severity: 0.6,
      blunt: false,
      dressed: false,
    })
    beginFall(b, u)
    u.down = true
    return (t: number) => displayPose(b.terrain, u, b.time + t)
  }
  const hurt = fall(false),
    dead = fall(true)
  assert.ok(hurt(0.35).limbs[0].hand[2] < dead(0.35).limbs[0].hand[2] - 0.05)
  const settled = settleTime + 0.1,
    later = settleTime + 0.9
  assert.notDeepEqual(hurt(settled).shoulders, hurt(later).shoulders)
  assert.deepEqual(hurt(settled).limbs[0].boot, hurt(later).limbs[0].boot)
  assert.deepEqual(joints(dead(settled)), joints(dead(later)))
  const earlier = joints(hurt(0.24))
  hurt(2)
  assert.deepEqual(joints(hurt(0.24)), earlier)
})
