import assert from 'node:assert/strict'
import test from 'node:test'
import { Paths } from '../src/arena'
import { campaignPlan, createCompany, offers } from '../src/campaign'
import { daylight } from '../src/environment'
import { campaignRules, type Preparation } from '../src/model'
import { moveUnit } from '../src/motion'
import { perceive } from '../src/perception'
import { applyReadiness, defaults, fieldExercise, toPlan } from '../src/scenario'
import { Battle, hz, limit, resume } from '../src/sim'

function duel(objective = 0) {
  const setup = defaults(daylight)
  setup.objective = objective
  for (const squad of setup.teams) {
    squad.roster.length = 1
    squad.order = 'Hold'
  }
  return toPlan(setup, true)
}

test('capture and elimination cross the old deadline, with an 18s uninterrupted claim for capture', () => {
  for (const objective of [0, 2]) {
    const plan = duel(objective)
    const b = new Battle(plan, campaignRules)
    const legacy = new Battle(plan, '0.21.0')
    for (const battle of [b, legacy]) {
      battle.tick = limit * hz - 1
      battle.step()
    }
    assert.equal(legacy.outcome, 'Timed out')
    assert.equal(b.outcome, undefined)
    assert.equal(b.timed, false)
    assert.equal(legacy.captureSeconds, 12)
    // Hold both units in place to isolate the capture clock.
    b.update = () => {}
    Object.assign(b.allies[0], b.center)
    for (let i = 0; i < 18 * hz - 1; i++) b.step()
    assert.equal(b.outcome, undefined)
    b.step()
    if (objective === 2) {
      assert.equal(b.outcome, undefined)
      b.units[1].down = true
      b.step()
    }
    assert.equal(b.outcome, 'Secured')
  }
})

test('a long standoff resumes beyond the signed route budget and still accepts orders', () => {
  const plan = fieldExercise(duel(), 6, 0, 'Road interception')
  const b = new Battle(plan, campaignRules)
  const at = (plan.operation!.limit + 10) * hz
  while (b.tick < at && !b.outcome) b.step()
  assert.equal(b.outcome, undefined)
  assert.equal(b.leg, 0)
  assert.ok(b.command('Advance'))
  const copy = resume(
    JSON.parse(JSON.stringify({ plan, rules: b.rules, commands: b.orders, tick: at })),
    false,
  )
  assert.equal(copy.tick, at)
  assert.deepEqual(copy.pending, b.pending)
  for (const battle of [b, copy]) {
    for (let i = 0; i < 5 * hz; i++) battle.step()
    assert.equal(battle.order, 'Advance')
    assert.equal(battle.outcome, undefined)
  }
  assert.deepEqual(copy.events, b.events)
})

test('orders follow service numbers through a leader change, reserves, save and replay', () => {
  const c = createCompany(18)
  const [first, second] = c.team
  const preparations: Record<number, Preparation> = {
    [first.id]: { pace: 'Conserve', fire: 'Deliberate' },
    [second.id]: { pace: 'Hustle', fire: 'Snap' },
    554: { pace: 'Normal', fire: 'Snap' },
  }
  const plan = campaignPlan(c, offers(c)[0], [second, first], {
    start: 'Advance',
    route: 'Center',
    reserve: 1,
    preparations,
  })
  assert.equal(plan.preparations![554], undefined)
  preparations[first.id].fire = 'Snap'
  const b = new Battle(plan)
  assert.equal(b.allies[0].preparation?.pace, 'Hustle')
  assert.equal(b.allies[1].reserve, true)
  assert.equal(b.allies[1].preparation?.fire, 'Deliberate')
  assert.ok(b.units.filter((u) => u.side).every((u) => !u.preparation))
  assert.ok(new Battle(plan, '0.21.0').units.every((u) => !u.preparation))
  assert.ok(b.command('Reinforce'))
  for (let i = 0; i < hz * 8; i++) b.step()
  assert.equal(b.allies[1].reserve, false)
  const copy = resume(
    JSON.parse(JSON.stringify({ plan, rules: b.rules, commands: b.orders, tick: b.tick })),
    false,
  )
  const state = (battle: Battle) =>
    battle.allies.map((u) => [u.preparation, u.x, u.y, u.fatigue, u.shots])
  assert.deepEqual(state(copy), state(b))
  assert.ok(
    !campaignPlan(c, plan.mission, c.team, { start: 'Advance', route: 'Center', reserve: 0 })
      .preparations,
  )
})

function prepared(pace: Preparation['pace'], fire: Preparation['fire']) {
  const p = duel()
  p.mission.map = 0
  const b = new Battle({ ...p, preparations: { [p.team[0].id]: { pace, fire } } }, campaignRules)
  b.environment!.boxes = b.boxes = []
  b.environment!.changed()
  b.paths = new Paths([])
  const [u, v] = b.units
  Object.assign(u, { x: 20, y: 35, face: 0, post: undefined, nextThink: 100, cool: 0 })
  Object.assign(v, { x: 37, y: 35, post: undefined })
  b.tick = hz * 5
  return { b, u, v }
}

test('pace trades travel speed for fatigue per metre', () => {
  function march(pace: Preparation['pace']) {
    const { b, u } = prepared(pace, 'Adaptive')
    const before = u.fatigue
    for (let i = 0; i < hz * 2; i++) {
      b.tick++
      moveUnit(b, u, { x: 40, y: 35 }, 1 / hz)
    }
    return { distance: u.travel, cost: (u.fatigue - before) / u.travel }
  }
  const slow = march('Conserve'),
    normal = march('Normal'),
    fast = march('Hustle')
  assert.ok(slow.distance < normal.distance && normal.distance < fast.distance)
  assert.ok(slow.cost < normal.cost && normal.cost < fast.cost)
})

test('direct fire orders change aiming time, spread and burst size', () => {
  function engage(fire: Preparation['fire']) {
    const { b, u, v } = prepared('Normal', fire)
    perceive(b, u)
    assert.equal(u.target?.s.id, v.s.id)
    u.mind.readyAt = b.time
    b.rng = () => 0.65
    while (!u.shots && b.time < 8) {
      b.tick++
      b.update(u)
    }
    assert.equal(u.shots, 1)
    return { time: b.time, spread: Math.abs(u.shotLog[0].lateral), burst: u.burst }
  }
  const careful = engage('Deliberate'),
    normal = engage('Adaptive'),
    snap = engage('Snap')
  assert.equal(careful.burst, 0)
  assert.ok(normal.burst > 0)
  assert.ok(snap.time < normal.time && normal.time < careful.time)
  assert.ok(careful.spread < normal.spread && normal.spread < snap.spread)
})

test('defense still rewards a successful hold and a late withdrawal remains possible', () => {
  const defense = new Battle(duel(1), campaignRules)
  defense.tick = 60 * hz - 1
  defense.step()
  assert.equal(defense.outcome, 'Secured')
  const c = createCompany(31)
  const b = new Battle(
    campaignPlan(c, offers(c)[0], c.team, { start: 'Hold', route: 'Center', reserve: 0 }),
  )
  b.tick = 300 * hz
  assert.ok(b.command('Withdraw'))
  while (!b.outcome && b.time < 320) b.step()
  assert.equal(b.outcome, 'Withdrawn')
})

test('Playground can compare both sets of orders without changing earlier simulations', () => {
  const setup = defaults(daylight)
  setup.teams[0].roster[0].preparation = { pace: 'Normal', fire: 'Deliberate' }
  setup.teams[1].roster[0].preparation = { pace: 'Conserve', fire: 'Snap' }
  const plan = toPlan(setup, true)
  applyReadiness(setup, plan)
  const b = new Battle(plan, campaignRules)
  assert.equal(b.units[0].preparation?.fire, 'Deliberate')
  assert.equal(b.units.find((u) => u.side)?.preparation?.fire, 'Snap')
  assert.ok(!new Battle(plan, '0.21.0').units.some((u) => u.preparation))
})

test('desktop replays and standalone previews keep the rules used at signing', () => {
  const base = duel()
  for (const rules of ['0.22.0', '0.23.0'] as const) {
    const plan = fieldExercise(base, 1, 0, undefined, rules)
    const desktop = resume({ rules, plan, tick: 0, commands: [] }, false)
    assert.equal(desktop.rules, rules)
    assert.ok(desktop.timed)
    assert.equal(desktop.captureSeconds, 12)
    assert.equal(plan.field!.expanded, undefined)
    const preview =
      rules === '0.22.0'
        ? {
            ...plan,
            preparations: { [base.team[0].id]: { pace: 'Conserve', fire: 'Snap' } as Preparation },
          }
        : fieldExercise(base, 1, 0, undefined, '0.23.0-wide')
    const restored = resume({ rules, plan: preview, tick: 0, commands: [] }, false)
    assert.equal(restored.revision, 46)
    assert.equal(restored.timed, false)
    assert.equal(restored.captureSeconds, 18)
    if (rules === '0.22.0') assert.equal(restored.leader!.preparation?.fire, 'Snap')
    else assert.ok(restored.bounds.width > desktop.bounds.width)
  }
})
