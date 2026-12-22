import test from 'node:test'
import assert from 'node:assert/strict'
import { animatedPose, localFloor } from '../src/animation'
import { type Vec, pose } from '../src/body'
import { closeZoom, framing, TrackingShot } from '../src/camera'
import { changeStance } from '../src/care'
import { highlights } from '../src/cinema'
import { daylight } from '../src/environment'
import { cameraScale } from '../src/figures'
import { weapons } from '../src/model'
import { wound } from '../src/physics'
import { defaults, toPlan } from '../src/scenario'
import { saveSector } from '../src/sector'
import { Battle } from '../src/sim'

const battle = () => new Battle(toPlan(defaults(daylight)))
const length = (a: Vec, b: Vec) => Math.hypot(...a.map((x, i) => x - b[i]))

test('the 1986 camera keeps its raster when the desktop grows or the inspector narrows the frame', () => {
  const raster = (w: number, h: number) => {
    const scale = cameraScale(w, h)
    return [Math.floor(w * scale), Math.floor(h * scale)]
  }
  assert.deepEqual(raster(1280, 720), [352, 198])
  assert.deepEqual(raster(3840, 2160), [352, 198])
  assert.deepEqual(raster(800, 960), [240, 288])
})

test('a planted boot stays in place as the root advances, both grips follow the swaying rifle', () => {
  const b = battle(),
    u = b.units[0]
  Object.assign(u, { moving: true, velocity: { x: 2, y: 0 }, travel: 0.1 })
  const a = animatedPose(0, u, 1)
  u.travel += 0.1
  u.x += 0.1
  const p = animatedPose(0, u, 1.05)
  assert.ok(Math.abs(a.limbs[1].boot[0] - p.limbs[1].boot[0] - 0.1) < 1e-7)
  assert.deepEqual(p.limbs[0].hand, p.barrel(0.46, -0.057))
  assert.deepEqual(p.limbs[1].hand, p.barrel(0.256, -0.057))
  assert.notDeepEqual(p.barrel(1), pose(u, 1.05).barrel(1))
  const before = structuredClone(p.limbs)
  changeStance(u, 'Crouching', 1.05)
  assert.deepEqual(animatedPose(0, u, 1.05).limbs, before)
})

test('slope IK places both soles on the ridge and the spine stays extended going prone', () => {
  const u = battle().units[0]
  Object.assign(u, { x: 33, y: 24 })
  const p = animatedPose(2, u, 0)
  const floor = localFloor(2, u)
  assert.notEqual(p.limbs[0].boot[2], p.limbs[1].boot[2])
  for (const l of p.limbs) assert.ok(Math.abs(l.boot[2] - floor(l.boot) - 0.091) < 1e-7)
  changeStance(u, 'Prone', 1)
  const mid = animatedPose(2, u, 1.19)
  assert.ok(length(mid.hip, mid.shoulders) > 0.48)
  assert.ok(mid.head[2] > 0.5 && mid.head[2] < p.head[2])
})

function fall(direction: number) {
  const b = battle()
  const u = b.units[0]
  b.fire(b.units.at(-1)!, u)
  const r = b.rounds.pop()!
  r.vx = direction
  r.vy = 0
  wound(b, u, r, { t: 0, part: 'head' })
  assert.ok(u.down)
  return u
}

test('falls respond to impact direction, constrain bones and weapon, and reproduce after a rewind', () => {
  const u = fall(-1)
  const sample = (time: number) => {
    const p = animatedPose(3, u, time)
    return {
      head: p.head,
      hip: p.hip,
      limbs: p.limbs,
      stock: p.barrel(0),
      tip: p.barrel(weapons[u.s.gun].length),
    }
  }
  const control = pose(u, 0.25)
  const early = structuredClone(sample(0.25))
  assert.ok(early.head[0] < animatedPose(3, fall(1), 0.25).head[0])
  const end = structuredClone(sample(2))
  assert.ok(end.head[2] >= 0.133 && end.head[2] < 0.4)
  for (const l of end.limbs) {
    assert.ok(Math.abs(length(l.thigh, l.knee) - 0.438) < 0.025)
    assert.ok(Math.abs(length(l.elbow, l.hand) - 0.334) < 0.025)
    assert.ok(l.boot[2] >= 0.09)
  }
  assert.ok(Math.abs(length(end.tip, end.stock) - weapons[u.s.gun].length) < 0.005)
  assert.deepEqual(sample(0.25), early)
  assert.deepEqual(sample(6), end)
  assert.deepEqual(pose(u, 0.25).limbs, control.limbs)
})

test('tracking holds a paused frame, cuts on a switch and finds the selected shooter’s event', () => {
  const b = battle()
  const [a, c] = b.units
  const cam = { x: 0, y: 0, zoom: 1 }
  const shot = new TrackingShot(),
    lens = closeZoom(1280, 600)
  shot.frame(b, a, 0, cam, lens)
  const prior = { ...cam }
  shot.frame(b, a, 0, cam, lens)
  assert.deepEqual(cam, prior)
  shot.frame(b, c, 0, cam, lens)
  assert.equal(cam.y, framing(b, c, 0, 1, true).y)
  assert.notEqual(cam.y, prior.y)
  b.fire(a, b.units.at(-1)!)
  assert.equal(highlights(b, a.s.id)[0].tick, b.tick)
  assert.equal(highlights(b, c.s.id).length, 0)
})

test('ground strikes persist in a bounded sector copy without editing deployment or saving airborne dust', () => {
  const b = battle()
  const dust = { x: 24, y: 35, z: 0, angle: 1, type: 'dust' as const, time: 0 }
  b.effects.push(dust, { ...dust, x: 15, ground: true })
  const sector = JSON.parse(JSON.stringify(saveSector(b)))
  assert.deepEqual(sector.divots, [[15, 35, 1]])
  const next = new Battle({ ...b.plan, sector })
  for (let i = 1; i <= 180; i++) next.effects.push({ ...dust, ground: true, angle: i })
  const marks = saveSector(next).divots!
  assert.equal(marks.length, 160)
  assert.equal(marks.at(-1)![2], 180)
  assert.deepEqual(sector.divots, [[15, 35, 1]])
  assert.equal(b.plan.sector, undefined)
})

test('close framing moves up to the weapon, contact fits a distant opponent while paused', () => {
  const b = battle(),
    u = b.units[0],
    v = b.units.at(-1)!
  u.target = v
  const cam = { x: 0, y: 0, zoom: 1 },
    shot = new TrackingShot()
  shot.frame(b, u, 0, cam, 18)
  const follow = { ...cam }
  shot.frame(b, u, 0, cam, 18, 'Close')
  assert.ok(cam.zoom > follow.zoom && cam.y < follow.y)
  shot.frame(b, u, 0, cam, 18, 'Contact')
  for (const soldier of [u, v]) assert.ok(Math.abs(soldier.x - cam.x) * cam.zoom < 50)
})
