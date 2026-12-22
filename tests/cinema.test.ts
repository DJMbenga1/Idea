import assert from 'node:assert/strict'
import test from 'node:test'
import { animatedPose, beginFall } from '../src/animation'
import { altitude, storey, type Box } from '../src/arena'
import { TrackingShot } from '../src/camera'
import { changeStance } from '../src/care'
import { highlights } from '../src/cinema'
import { Cloth } from '../src/cloth'
import { reflection } from '../src/echo'
import { daylight } from '../src/environment'
import { fallContacts } from '../src/fallContacts'
import { advanceReload, beginReload } from '../src/feed'
import { weapons } from '../src/model'
import { note } from '../src/psychology'
import { defaults, toPlan } from '../src/scenario'
import { saveSector } from '../src/sector'
import { Battle } from '../src/sim'
import { eject, flight, items } from '../src/spent'

const battle = () => new Battle(toPlan(defaults(daylight)))
const wall = (x: number): Box => ({ x, y: 7, w: 0.13, d: 6, h: 3, base: 0, kind: 'stone' })

test('the torso, limbs and falling rifle are stopped by a thin wall even after the scene changes', () => {
  const sample = (blocked: boolean) => {
    const b = battle(),
      u = b.units[0]
    Object.assign(u, { x: 10, y: 10, face: 0, velocity: { x: 3, y: 0 } })
    b.boxes = blocked ? [wall(11.36)] : []
    beginFall(b, u)
    u.down = true
    b.boxes.length = 0
    const at = (t: number) => {
      const rig = animatedPose(b.terrain, u, t)
      return [
        rig.head,
        rig.hip,
        rig.shoulders,
        ...rig.limbs.flatMap((l) => [l.boot, l.hand, l.elbow, l.knee]),
        rig.barrel(0),
        rig.barrel(weapons[u.s.gun].length),
      ]
    }
    const first = structuredClone(at(0.35))
    const max = Math.max(
      ...Array.from({ length: 60 }, (_, i) => Math.max(...at((i + 1) / 40).map((p) => p[0]))),
    )
    assert.deepEqual(at(0.35), first)
    return max
  }
  assert.ok(sample(false) > 1.36)
  assert.ok(sample(true) < 1.36)
})

test('fall contacts respect cover height, full destruction and nearby bodies in a rotated frame', () => {
  const b = battle(),
    [u, v] = b.units
  Object.assign(u, { x: 10, y: 10, face: Math.PI / 2 })
  b.boxes = [{ ...wall(10.8), h: 0.6, base: altitude(b.terrain, u) }]
  const hit = fallContacts(b, u)!
  assert.equal(hit([0, -0.75, 1], 0.1), undefined)
  assert.ok(hit([0, -0.75, 0.3], 0.1)![1] > 0)
  assert.ok(hit([0, -0.85, 0.64], 0.1)![2] > 0)
  b.boxes[0].integrity = 0
  assert.equal(fallContacts(b, u)?.([0, -0.75, 0.3], 0.1), undefined)
  Object.assign(v, { x: 10.8, y: 10, face: 0 })
  const body = fallContacts(b, u)!
  v.x += 6
  assert.ok(body([0, -0.74, 1.1], 0.15))
  assert.equal(fallContacts(b, u)?.([0, -0.74, 1.1], 0.15), undefined)
})

test('ascending and descending boots plant on a tread and meet the next cycle continuously', () => {
  const u = battle().units[0]
  u.moving = true
  u.face = 0
  const lower = { x: 10, y: 10, lift: 0 },
    upper = { x: 12.5, y: 10, lift: storey }
  for (const [from, to] of [
    [lower, upper],
    [upper, lower],
  ]) {
    const foot = (progress: number) => {
      u.stair = { from, to, progress }
      u.x = from.x + progress * (to.x - from.x)
      u.lift = from.lift + progress * (to.lift - from.lift)
      const boot = animatedPose(0, u, 1).limbs[1].boot
      return [boot[0] + u.x, boot[2] + u.lift]
    }
    for (const [t1, t2] of [
      [0.04, 0.06],
      [0.199999, 0.200001],
    ]) {
      const a = foot(t1),
        b = foot(t2)
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6)
    }
  }
})

test('a prone order during a kneel starts at the current bend and weapon position', () => {
  const u = battle().units[0]
  changeStance(u, 'Crouching', 1)
  const mid = animatedPose(0, u, 1.09)
  changeStance(u, 'Prone', 1.09)
  const start = animatedPose(0, u, 1.09)
  assert.deepEqual(start.limbs, mid.limbs)
  assert.deepEqual(start.barrel(0.4), mid.barrel(0.4))
  assert.ok(animatedPose(0, u, 1.6).head[2] < 0.55)
})

test('skinning flexes the fabric without moving the weave or accumulating pose errors', () => {
  for (const leg of [false, true]) {
    const cloth = new Cloth(leg, true)
    const data = (name: string) => Array.from(cloth.geometry.getAttribute(name).array)
    const uv = data('uv')
    const straight = () => cloth.bend([0, 0, 0.87], [0, 0, 0.43], [0, 0, 0])
    straight()
    const initial = data('position')
    cloth.bend([0, 0, 0.87], [0, 0, 0.43], [0.43, 0, 0.43])
    assert.notDeepEqual(data('position'), initial)
    assert.ok(data('normal').every(Number.isFinite))
    assert.deepEqual(data('uv'), uv)
    straight()
    assert.deepEqual(data('position'), initial)
    cloth.geometry.dispose()
  }
})

test('reflections follow the shortest intact wall path at the listener height', () => {
  const env = battle().environment!
  const ear = { x: 10, y: 10 }
  const source = { ...ear, z: altitude(env, ear) + 1.4 }
  env.boxes.splice(0, env.boxes.length, wall(16), wall(14))
  const echo = () => reflection(env, source, ear)
  const first = echo()!
  assert.equal(first.x, 14)
  assert.ok(Math.abs(first.delay - 8 / 343) < 1e-7)
  env.boxes[1].integrity = 0
  assert.equal(echo()!.x, 16)
  env.boxes[0].h = 0.1
  assert.equal(echo(), undefined)
})

test('the personal tape retains early cues and Contact never frames a hidden opponent', () => {
  const b = battle(),
    u = b.units[0]
  note(b, u, 'Sound', 'Gunfire', 'Estimate')
  for (let i = 0; i < 185; i++) note(b, u, 'Action', 'Move', '')
  assert.equal(u.mind.journal.length, 180)
  assert.ok(highlights(b, u.s.id, true).some((e) => e.label === 'Sound · Gunfire'))
  assert.ok(!highlights(b, u.s.id).some((e) => e.label === 'Sound · Gunfire'))
  const camera = new TrackingShot(),
    cam = { x: 0, y: 0, zoom: 1 }
  u.target = b.units.at(-1)
  camera.frame(b, u, 0, cam, 18, 'Contact', true)
  assert.ok(Math.abs(cam.x - u.x) < 1)
  camera.frame(b, u, 0, cam, 18, 'Contact')
  assert.ok(Math.abs(cam.x - u.x) > 5)
})

test('brass bounces, empty magazines drop, partial magazines stay in the kit and sector history is bounded', () => {
  const b = battle(),
    u = b.units[0]
  u.lift = storey
  b.fire(u, b.units.at(-1)!)
  const e = items(b)[0]
  assert.equal(e.magazine, false)
  const sample = (t: number) => flight(b.terrain, e, t)
  const p = sample(e.impact + 0.08)
  assert.ok(p.z > altitude(b.terrain, { ...p, lift: storey }))
  const rest = sample(1.5)
  assert.deepEqual(rest, sample(3))
  assert.equal(rest.z, altitude(b.terrain, { ...rest, lift: storey }))
  assert.ok(beginReload(b, u, 3))
  advanceReload(b, u, 3)
  assert.equal(items(b).length, 1)
  u.inserted!.rounds = 0
  assert.ok(beginReload(b, u, 3))
  advanceReload(b, u, 1)
  assert.equal(items(b).length, 2)
  assert.equal(items(b)[1].magazine, true)
  const sector = JSON.parse(JSON.stringify(saveSector(b)))
  const next = new Battle({ ...b.plan, sector })
  assert.deepEqual(saveSector(next).spent, sector.spent)
  for (let i = 0; i < 200; i++) eject(next, next.units[0], { x: 11, y: 10, z: 1.4 })
  assert.equal(saveSector(next).spent!.length, 192)
  assert.equal(sector.spent.length, 2)
  assert.equal(sector.spent[0][2], storey)
})

test('both grips track the casualty shoulders as the rescuer turns', () => {
  const b = battle(),
    [u, p] = b.units
  const pickup = { x: 10, y: 10 },
    exit = { x: 5, y: 10 }
  Object.assign(u, { ...pickup, stance: 'Crouching' })
  u.drag = { patient: p, pickup, exit, linked: true, lastMove: 4 }
  p.down = true
  p.draggedBy = u
  for (const angle of [0, 0.93, 2.42]) {
    u.face = p.face = angle
    p.x = u.x + 1.04 * Math.cos(angle)
    p.y = u.y + 1.04 * Math.sin(angle)
    const helper = animatedPose(0, u, 4)
    const patient = animatedPose(0, p, 4)
    for (const [i, { hand }] of helper.limbs.entries()) {
      const shoulder = patient.limbs[i].shoulder
      assert.ok(
        Math.hypot(hand[0] - 1.04 - shoulder[0], hand[1] - shoulder[1], hand[2] - shoulder[2]) < 1e-6,
      )
    }
  }
})

test('Cinema indexes flare and weather changes only after the event has occurred', () => {
  const b = new Battle(
    toPlan(
      defaults({ light: 'Night', weather: 'Clear', wind: 'East', front: { weather: 'Rain', start: 5 } }),
    ),
  )
  assert.ok(b.launchFlare(28, 35))
  const cues = () =>
    highlights(b, b.units[0].s.id, true).filter((e) => /^(Flare|Weather) /.test(e.label))
  assert.deepEqual(cues(), [])
  while (b.time < 5) b.step()
  assert.deepEqual(cues(), [
    { tick: 80, label: 'Flare ignited' },
    { tick: 200, label: 'Weather changing · Clear to Rain' },
  ])
})
