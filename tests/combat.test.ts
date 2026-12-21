import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle, hz, resume } from '../src/sim'
import { soldier, missions, type Plan } from '../src/model'
import { createCompany, settle } from '../src/campaign'
import { bodyHit, pose } from '../src/body'
import { arena, sight, Paths, clear } from '../src/arena'
import { think, react } from '../src/tactics'
import { wound, vitals } from '../src/physics'

function setup(n = 2, map = 0): Plan {
  const team = (first: number) => Array.from({ length: n }, (_, i) => soldier(first + i))
  return {
    team: team(0),
    route: 'Center',
    start: 'Balanced',
    reserve: 0,
    mission: { ...missions(1, 0, 102)[0], map, count: n },
    adversary: { team: team(8), route: 'North', start: 'Advance' },
    elimination: true,
  }
}
test('independent rosters, succession and deterministic replay of a 12-on-12 match', () => {
  const p = setup(12, 3)
  p.adversary!.team[0].plates = true
  p.adversary!.team[0].gun = 2
  const b = new Battle(p)
  const red = b.oppositionLeader!
  assert.equal(b.mode(red), 'Advance')
  assert.equal(red.s.gun, 2)
  assert.ok(red.s.plates)
  assert.equal(b.units.length, 24)
  while (!b.outcome) b.step()
  assert.deepEqual(b.progress, [0, 0])
  const replay = resume(
    { plan: structuredClone(p), tick: Math.max(b.tick - 120, 0), commands: [] },
    false,
  )
  while (!replay.outcome) replay.step()
  assert.deepEqual(replay.events, b.events)
  assert.deepEqual(
    replay.units.map((u) => [u.blood, u.kills, u.shots]),
    b.units.map((u) => [u.blood, u.kills, u.shots]),
  )
  const changed = new Battle(setup(3))
  changed.units[0].down = changed.units[3].down = true
  changed.units[2].s.stats.Leadership = changed.units[4].s.stats.Leadership = 20
  changed.step()
  assert.equal(changed.leader, changed.units[2])
  assert.equal(changed.oppositionLeader, changed.units[4])
})
test('mill walls block sight, paths use the doors and higher ground obscures the pass', () => {
  const boxes = arena(3),
    a = { x: 37, y: 30 },
    b = { x: 43, y: 30 }
  assert.equal(sight(boxes, 3, a, b, 1.6, 1.6), false)
  assert.ok(sight(boxes, 3, { x: 35, y: 35 }, { x: 65, y: 35 }, 1.6, 1.6))
  const path = new Paths(boxes).find(a, b)
  assert.deepEqual(path.at(-1), b)
  let prev = a
  for (const p of path) {
    assert.ok(clear(boxes, prev, p, 0, 0.37))
    prev = p
  }
  const left = { x: 15, y: 24 },
    right = { x: 62, y: 24 }
  assert.ok(sight([], 0, left, right, 1.6, 1.6))
  assert.equal(sight([], 2, left, right, 1.6, 1.6), false)
})
test('the same horizontal shot misses a lowered head and legs have a side', () => {
  const u = new Battle(setup()).units[0]
  const height = pose(u, 0).head[2]
  const shot = () => bodyHit(u, 0, [-2, 0, height], [4, 0, 0], 1)
  assert.equal(shot()?.part, 'head')
  assert.equal(bodyHit(u, 0, [-2, -0.16, 0.29], [4, 0, 0], 1)?.limb, 'left leg')
  u.stance = 'Crouching'
  assert.equal(shot(), undefined)
  u.stance = 'Prone'
  assert.equal(shot(), undefined)
  assert.ok(pose(u, 0).head[2] < 0.5)
})
test('nearby teammates receive a delayed last known position and forget it', () => {
  const b = new Battle(setup())
  b.boxes = []
  const [u, m, v, w] = b.units
  w.down = true
  Object.assign(u, { x: 16, y: 20 })
  Object.assign(m, { x: 12, y: 18 })
  Object.assign(v, { x: 34, y: 20 })
  think(b, u)
  assert.equal(u.target, v)
  assert.ok(m.message && m.message.at > b.time)
  assert.equal(m.memory, undefined)
  v.x = 98
  b.tick = hz
  think(b, m)
  assert.equal(m.source, 'Radio')
  assert.deepEqual(m.memory, { x: 34, y: 20 })
  assert.equal(m.target, undefined)
  b.tick = hz * 13
  think(b, m)
  assert.equal(m.memory, undefined)
  react(b, m, v, 99)
  assert.equal(m.source, 'Sound')
  think(b, m)
  assert.ok(m.pinned)
  assert.equal(m.stance, 'Prone')
  b.tick = Math.ceil(hz * m.panickedUntil)
  think(b, m)
  assert.equal(m.panickedUntil, 0)
  assert.ok(m.stress < 60)
})
test('jams delay fire, empty magazines reload, and ammunition can be shared', () => {
  const b = new Battle(setup())
  const [u, m, v] = b.units
  b.rng = () => 0
  b.boxes = []
  Object.assign(u, { target: v, cool: 0, aimed: 5, nextThink: Infinity })
  Object.assign(v, { x: 32, y: u.y })
  b.update(u)
  assert.equal(u.jams, 1)
  assert.equal(u.shots, 0)
  assert.ok(u.jam > 0)
  u.fault = undefined
  u.jam = 0
  u.spares = []
  u.inserted!.rounds = 0
  Object.assign(u, { chamber: undefined })
  m.spares.length = 2
  const passed = m.spares[0]
  think(b, u)
  assert.equal(u.ammo, 30)
  assert.equal(m.ammo, 30)
  for (let i = 0; i < 4 * hz && !u.chamber; i++) b.update(u)
  assert.equal(u.inserted, passed)
  assert.equal(u.chamber?.source, passed.id)
  assert.equal(u.mag, 30)
  assert.equal(u.ammo, 0)
})
test('glancing impacts deflect while a weakened crate breaks and opens a path', () => {
  const b = new Battle(setup(1))
  const [u, v] = b.units
  b.fire(u, v)
  const r = b.rounds[0]
  Object.assign(r, { x: 10, y: 29, z: 1, vx: 700, vy: 100, vz: 0 })
  b.boxes = [{ kind: 'stone', x: 14, y: 30, w: 10, d: 1, h: 2 }]
  assert.ok(b.fly(r))
  assert.ok(r.vy < 0 && r.energy < 0.4)
  assert.equal(b.effects[0].type, 'spark')
  const box = { kind: 'wood' as const, x: 14, y: 28, w: 2, d: 2, h: 2, integrity: 0.3 }
  b.boxes = [box]
  b.fire(u, v)
  const second = b.rounds[1]
  Object.assign(second, { x: 10, y: 29, z: 1, vx: 700, vy: 0, vz: 0 })
  b.rounds = [second]
  b.step()
  assert.ok(second.pierced.has(box))
  assert.ok(second.energy > 0.68 && second.energy < 0.72)
  assert.equal(second.shot.contacts[0].material?.strength, 0.64)
  assert.equal(b.rubble.length, 1)
  assert.equal(b.boxes.length, 0)
  assert.equal(b.paths.boxes.length, 0)
})
function casualty() {
  const p = setup()
  delete p.adversary
  const b = new Battle(p)
  const [u, , v] = b.units
  b.fire(v, u)
  u.injuries.push('left leg')
  wound(b, u, b.rounds[0], { part: 'leg', limb: 'left leg', t: 0.5 })
  assert.ok(u.down && !u.dead)
  assert.equal(u.lost, 'left leg')
  assert.equal(b.effects[0].limb, u.lost)
  return b
}
test('a survivor with limb loss enters the retired roster exactly once', () => {
  const b = casualty()
  const c = createCompany()
  c.battle = { plan: b.plan, tick: 0, commands: [] }
  b.finish('Secured')
  settle(c, b)
  settle(c, b)
  assert.equal(c.team.length, 1)
  assert.equal(c.fallen.length, 0)
  assert.equal(c.retired?.length, 1)
  assert.equal(c.retired?.[0].injury, 'Lost left leg')
})
test('blood loss after incapacitation causes one death and one credited kill', () => {
  const b = casualty()
  const [u, , v] = b.units
  for (let i = 0; i < 30 * hz; i++) vitals(b, u, 1 / hz)
  assert.ok(u.dead && u.blood < 35)
  assert.equal(v.kills, 1)
  assert.equal(b.events.filter((e) => e.text.includes('Blood loss')).length, 1)
})

test('playground placements are physical, reset on replay and cannot obstruct deployment', () => {
  const plan = setup(1, 3)
  const preset = arena(3)
  plan.placements = [
    { shape: 'vertical', x: 35, y: 35 },
    { shape: 'crate', x: 35, y: 35 },
    { shape: 'horizontal', x: 6, y: 35 },
    { shape: 'crate', x: 50, y: 35 },
  ]
  const b = new Battle(plan)
  assert.equal(b.boxes.length, preset.length + 1)
  const a = { x: 33, y: 35 },
    end = { x: 37, y: 35 }
  assert.ok(clear(preset, a, end, 0))
  assert.equal(clear(b.boxes, a, end, 0), false)
  b.boxes.pop()
  const second = new Battle(plan)
  assert.equal(clear(second.boxes, a, end, 0), false)
})
