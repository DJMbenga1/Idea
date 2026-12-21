import test from 'node:test'
import assert from 'node:assert/strict'
import { anatomy, traceAnatomy } from '../src/anatomy'
import { building, elevation } from '../src/arena'
import { bodyHit, collisionBody, type Vec } from '../src/body'
import {
  checkSupport,
  removeSection,
  settleStructures,
  type Fragment,
  type Collapse,
} from '../src/collapse'
import { collide } from '../src/debris'
import { damageCover } from '../src/destruction'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz } from '../src/sim'
import { wallLoads } from '../src/structure'

const close = (n: number, expected: number) =>
  assert.ok(Math.abs(n - expected) < 1e-8, `${n} vs ${expected}`)
const battle = () => new Battle(toPlan(defaults()))

test('named organ volumes follow the animated torso and head through all stances', () => {
  const u = battle().units[0]
  for (const stance of ['Standing', 'Crouching', 'Prone'] as const) {
    u.stance = stance
    const body = collisionBody(u, 3)
    const parts = anatomy(body)
    assert.equal(new Set(parts.filter((v) => v.region.includes(' rib ')).map((v) => v.region)).size, 24)
    const organs = parts.filter((v) => v.kind === 'Organ')
    assert.equal(organs.length, 9)
    for (const v of organs) {
      const start = v.center.map((x, i) => x - body.front[i]) as Vec
      const hit = bodyHit(u, 3, start, body.front.map((x) => 2 * x) as Vec, 1)!
      const { track } = traceAnatomy(hit, 1)
      assert.ok(
        track.layers.some((l) => l.name === v.region),
        stance + ' ' + v.region,
      )
      assert.ok(track.trauma > 0 && track.bleeding > 0)
      const shallow = traceAnatomy(hit, 0.001).track
      assert.deepEqual(
        shallow.layers.map((l) => l.kind),
        ['Tissue'],
      )
      assert.equal(shallow.remainder, 0)
      close(shallow.trauma + shallow.bleeding, 0)
    }
  }
})

test('a skull has two walls around the brain and can stop a path before it reaches the interior', () => {
  const u = battle().units[0]
  const body = collisionBody(u, 3)
  const brain = anatomy(body).find((v) => v.region === 'Brain')!
  const start = brain.center.map((x, i) => x - body.front[i]) as Vec
  const hit = bodyHit(u, 3, start, body.front.map((x) => 2 * x) as Vec, 1)!
  const { track, depth } = traceAnatomy(hit, 1)
  assert.deepEqual(
    track.layers.map((l) => l.name),
    ['Soft tissue', 'Skull', 'Brain', 'Skull', 'Soft tissue'],
  )
  close(track.traveled, depth)
  const [skin, skull] = track.layers
  const stopped = traceAnatomy(hit, skin.absorbed + skull.absorbed / 2)
  assert.equal(stopped.track.bleeding, 0)
  assert.equal(stopped.track.layers.length, 2)
  close(stopped.track.traveled, (skull.start + skull.end) / 2)
})

test('the two forearm bones and both lower leg bones move with each limb and respect limb loss', () => {
  const u = battle().units[0]
  const bones = () =>
    anatomy(collisionBody(u, 3))
      .filter((v) => v.limb === 'left arm' || v.limb === 'left leg')
      .map((v) => v.region)
  for (const name of ['Radius', 'Ulna', 'Tibia', 'Fibula']) assert.ok(bones().includes(name))
  u.lost = 'left arm'
  assert.ok(!bones().includes('Radius') && !bones().includes('Ulna'))
  assert.ok(bones().includes('Humerus') && bones().includes('Tibia'))
})

test('a wall carries the complete transferred weight, including beyond adjacent bays', () => {
  const wall = building(0, 24, 30, 10, 6).shell![0]
  damageCover(0, wall, { x: 24, y: wall.y, z: 1 }, 5)
  const s = wall.structure!
  const snapshot = wallLoads(wall, s)
  const { load, weights } = snapshot
  assert.ok(load[0] > 0 && load[0] < load[1])
  close(load[0], load[4])
  close(load[1], load[3])
  assert.equal(load[2], 0)
  close(
    load.reduce((a, v) => a + v, 0),
    weights[2],
  )
  assert.ok(wallLoads({ ...wall, h: wall.h * 1.2 }, s).load[1] > load[1])
  s.health[1] = 0.3
  assert.ok(wallLoads(wall, s).load[3] > load[3])
  assert.equal(snapshot.capacity[1], 1)
})

test('dropping a roof strip relieves a queued overload before the delayed collapse', () => {
  const b = battle()
  const wall = building(b.map, 24, 30, 8, 6).shell![0]
  b.boxes = [wall]
  const { fallen, survivors } = damageCover(b.map, wall, { x: 21, y: wall.y, z: 1 }, 5)!
  wall.structure!.health[1] = 0.47
  removeSection(b, wall, survivors!)
  checkSupport(b, wall, 0, { tick: 0, shooter: 0, shot: 0, contact: 0 }, fallen)
  const job = b.unstable.find((j) => 'wall' in j)!
  assert.ok(job.due > 15)
  assert.ok(b.collapses[0].loads!.load[1] > 0.47)
  while (b.tick <= job.due) {
    b.tick++
    settleStructures(b, 1 / hz)
  }
  assert.deepEqual(
    b.collapses.map((e) => e.cause),
    ['Impact', 'Roof'],
  )
  assert.equal(b.unstable.length, 0)
  assert.ok(b.collapses[1].loads!.load[1] < 0.47)
  assert.equal(wall.structure!.health[1], 0.47)
})

function piece(x: number, vx: number, mass: number): Fragment {
  return {
    x,
    y: 24,
    z: 2,
    width: 0.4,
    depth: 0.4,
    mass,
    vx,
    vy: 0,
    vz: 0,
    angle: 0,
    spin: 0,
    bounced: false,
    resting: false,
  }
}
test('unequal fragments exchange momentum and lose energy only on approach', () => {
  const b = battle()
  b.boxes = []
  const a = piece(23, 4, 2),
    c = piece(23.24, -1, 3)
  assert.ok(collide(b, a, c) > 0)
  close(a.mass * a.vx + c.mass * c.vx, 5)
  assert.ok(a.mass * a.vx ** 2 + c.mass * c.vx ** 2 < 35)
  assert.ok(c.vx > a.vx)
  assert.equal(collide(b, a, c), 0)
})

test('a standing partition blocks fragment contact even if their contact radii overlap', () => {
  const b = battle()
  b.boxes = [{ kind: 'masonry', x: 23.1, y: 23, w: 0.08, d: 2, h: 4 }]
  const a = piece(23, 4, 2),
    c = piece(23.24, -1, 3)
  assert.equal(collide(b, a, c), 0)
  assert.equal(a.vx, 4)
  assert.equal(c.vx, -1)
})

test('a later fall dislodges a resting piece and the combined pile goes back to sleep', () => {
  const b = battle()
  b.boxes = []
  const lower = piece(23, 0, 2),
    upper = piece(23, 0, 3)
  lower.z = elevation(b.map, lower.x, lower.y)
  lower.resting = true
  upper.z = lower.z + 0.36
  upper.vz = -6
  const fall = (p: Fragment): Collapse => ({
    fragments: [p],
    contacts: 0,
    area: { x: 23, y: 24, w: 2, d: 0.65, h: 2.85, kind: 'masonry' },
    tick: 0,
    section: 0,
    cause: 'Impact',
    strikes: [],
    source: { tick: 0, shooter: 0, shot: 0, contact: 0 },
  })
  const old = fall(lower),
    next = fall(upper)
  old.settled = 0
  b.collapses.push(old, next)
  b.tick++
  settleStructures(b, 1 / hz)
  assert.ok(old.contacts && next.contacts)
  assert.equal(old.settled, undefined)
  assert.equal(lower.resting, false)
  for (let i = 0; i < 2 * hz; i++) {
    b.tick++
    settleStructures(b, 1 / hz)
  }
  assert.ok(old.settled && next.settled)
  const snapshot = structuredClone(b.collapses)
  b.tick++
  settleStructures(b, 1 / hz)
  assert.deepEqual(b.collapses, snapshot)
})
