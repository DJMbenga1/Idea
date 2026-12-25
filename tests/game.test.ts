import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle, hz, limit, tick, resume } from '../src/sim'
import { listings } from '../src/market'
import { enlist } from '../src/career'
import {
  advance,
  createCompany,
  loadCompany,
  develop,
  equip,
  hire,
  payroll,
  settle,
} from '../src/campaign'
import { finalCap, missions, soldier, type Plan, type RecordBattle } from '../src/model'
import { clear, arena, Paths } from '../src/arena'

function plan(level = 0, size = 2): Plan {
  return {
    team: Array.from({ length: size }, (_, i) => soldier(i)),
    start: 'Balanced',
    route: 'Center',
    reserve: 0,
    mission: missions(1, 0, 875)[level],
  }
}
function run(b: Battle) {
  while (!b.outcome && b.tick < limit * hz) b.step()
  return b
}
test('orders depend on leadership and do not allow direct control', () => {
  const p = plan(0, 3)
  p.reserve = 1
  const b = new Battle(p)
  assert.equal(b.command('Reinforce'), true)
  assert.equal(b.command('Hold'), false)
  b.step()
  assert.ok(b.allies[2].reserve)
  while (b.pending) b.step()
  assert.equal(b.allies[2].reserve, false)
  const t = b.tick
  b.command('Withdraw')
  run(b)
  assert.equal(b.outcome, 'Withdrawn')
  assert.ok(b.tick - t > hz)
})
test('stored commands restore mid-order and replay the same hits and outcome', () => {
  const b = new Battle(plan(2, 5))
  for (let i = 0; i < 80; i++) b.step()
  assert.ok(b.command('Hold'))
  const checkpoint: RecordBattle = structuredClone({ plan: b.plan, commands: b.orders, tick: b.tick })
  const restored = resume(checkpoint, false)
  assert.deepEqual(restored.pending, b.pending)
  for (const battle of [b, restored]) {
    for (let i = 0; i < 140; i++) battle.step()
    battle.command('Advance')
    run(battle)
  }
  const record = JSON.parse(JSON.stringify({ plan: b.plan, commands: b.orders, tick: b.tick }))
  const replay = resume(record, true)
  while (!replay.outcome) tick(replay, record)
  for (const copy of [restored, replay]) {
    assert.deepEqual(copy.events, b.events)
    assert.equal(copy.tick, b.tick)
    assert.deepEqual(
      copy.units.map((u) => [u.trauma, u.shots, u.hits, u.dead]),
      b.units.map((u) => [u.trauma, u.shots, u.hits, u.dead]),
    )
  }
})
test('a projectile crosses gaps between ticks, loses energy in wood and stops on stone', () => {
  function hit(kind: 'wood' | 'stone' | undefined) {
    const b = new Battle(plan())
    const [shooter, target] = b.allies
    b.boxes = kind ? [{ x: 12, y: 34, w: 1, d: 2, h: 2, kind }] : []
    Object.assign(shooter, { x: 7, y: 35 })
    Object.assign(target, { x: 18, y: 35 })
    b.fire(shooter, target)
    const round = b.rounds[0]
    Object.assign(round, { vx: 700, vy: 0, vz: 0, z: 1.2 })
    assert.equal(b.fly(round), kind !== 'stone')
    assert.equal(round.shot.contacts.at(-1)?.result, kind === 'stone' ? 'Stopped' : 'Through')
    assert.equal(shooter.kills, 0, 'friendly fire never counts as a kill')
    return target.trauma
  }
  assert.equal(hit('stone'), 0)
  assert.ok(hit('wood') > 0 && hit('wood') < hit(undefined))
})
test('no path clips an expanded building footprint', () => {
  for (let m = 0; m < 3; m++) {
    const boxes = arena(m),
      paths = new Paths(boxes)
    for (const b of boxes.filter((b) => b.kind === 'house')) {
      const a = { x: b.x - 1, y: b.y + 2 },
        goal = { x: b.x + b.w + 1, y: a.y }
      const route = paths.find(a, goal)
      assert.deepEqual(route.at(-1), goal)
      let prev = a
      for (const next of route) {
        assert.ok(clear(boxes, prev, next, 0, 0.37))
        prev = next
      }
    }
  }
})
test('campaign settlement charges once, preserves skills and rotates injured operators out', () => {
  const c = createCompany(),
    p = plan()
  c.battle = { plan: p, tick: 0, commands: [] }
  const b = new Battle(p)
  c.team[0].progress = 50
  Object.assign(b.units[0], { injury: 'arm', shots: 5 })
  b.units[1].dead = true
  b.finish('Secured')
  settle(c, b)
  assert.equal(c.day, 2)
  assert.equal(c.team.length, 1)
  assert.equal(c.fallen[0].name, 'Evan Hayes')
  assert.equal(c.team[0].stats.Marksmanship, 16)
  assert.equal(c.team[0].days, 1)
  assert.equal(c.funds, 8000 + p.mission.pay - 95 - payroll(c))
  settle(c, b)
  assert.equal(c.reports.length, 1)
  assert.equal(c.reports[0].record.plan.team[0].stats.Marksmanship, 15)
  advance(c)
  assert.equal(c.team[0].days, 0)
})
test('equipment and recruitment transactions respect ownership, funds and veteran gates', () => {
  const c = createCompany()
  hire(c, 5)
  assert.equal(c.team.length, 2)
  hire(c, 2)
  hire(c, 2)
  assert.equal(c.team.length, 3)
  const rifle = listings(c, 1).find((o) => o.slot === 'Weapon' && o.model === 1)!
  const vest = listings(c, 1).find((o) => o.slot === 'Vest')!
  equip(c, 0, 1)
  equip(c, 0, 0)
  equip(c, 0, 1)
  assert.equal(c.funds, 8000 - c.team[2].fee - rifle.price)
  c.funds = vest.price - 1
  equip(c, 1, -1)
  assert.equal(c.team[1].plates, false)
  assert.equal(c.funds, vest.price - 1)
  c.team[0].training = true
  for (let i = 0; i < 4; i++) advance(c)
  assert.equal(c.team[0].stats.Marksmanship, 16)
  assert.equal(c.pool.length, 4)
  c.team[0].stats.Marksmanship = 20
  assert.equal(develop(c.team[0], 50), undefined)
})
test('defense denies a capture until the time limit', () => {
  const b = new Battle(plan(1))
  b.units.forEach((u) => {
    u.nextThink = Infinity
    u.goal = { x: u.x, y: u.y }
  })
  run(b)
  assert.equal(b.outcome, 'Secured')
  assert.equal(b.time, 60)
})
test('maximum engagement finishes on each map with all units in bounds', () => {
  for (const route of ['North', 'Center', 'South'] as const) {
    const p = plan(2, 12)
    p.mission = missions(route === 'North' ? 1 : route === 'Center' ? 2 : 3, 120, 42)[2]
    // The largest patrol any order can send, met at the end of the campaign.
    p.mission.count = finalCap
    p.route = route
    const b = run(new Battle(p))
    assert.equal(b.units.length, 26)
    assert.ok(b.outcome)
    for (const u of b.units) {
      assert.ok(u.x > 0 && u.x < 100 && u.y > 0 && u.y < 70)
      assert.ok(!u.reserve && u.mag >= 0 && u.ammo >= 0)
    }
  }
})

test('updated personnel names carry through existing contracts, saved mail and replay plans', () => {
  const c = createCompany()
  for (const id of [3, 9, 14, 19, 25, 30]) {
    const recruit = c.pool.find((s) => s.id === id) ?? soldier(id)
    c.pool = c.pool.filter((s) => s.id !== id)
    enlist(c, recruit)
    c.team.push(recruit)
    c.next = id + 1
  }
  c.battle = { plan: { ...plan(), team: c.team }, commands: [], tick: 42 }
  c.inbox[0].body = 'Medical check complete. Sean Ryan can be assigned to the next operation.'
  c.ledger[0].text = 'Signed Andrej Petric'
  const names = c.team.slice(2).map((s) => s.name.split(' ')[0])
  assert.deepEqual(names, ['Andrej', 'Moussa', 'Sean', 'Stefan', 'Idrissa', 'Patrick'])
  const legacy = ['Anja', 'Amina', 'Nora', 'Mira', 'Awa', 'Maeve']
  const saved = names.reduce(
    (json, name, i) => json.replaceAll(name + ' ', legacy[i] + ' '),
    JSON.stringify(c),
  )
  assert.deepEqual(loadCompany(saved), c)
  assert.deepEqual(loadCompany(JSON.stringify(c)), c)
})
