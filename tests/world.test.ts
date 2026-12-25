import { factions, groups } from '../src/factions'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  advance,
  createCompany,
  loadCompany,
  offers,
  payroll,
  settle,
  type Company,
} from '../src/campaign'
import { campaignRules, soldier, type Mission, type Plan, type Rules } from '../src/model'
import { orders, type Task } from '../src/operations'
import { listings } from '../src/market'
import { fieldImpact, recruitSource, sourceCost } from '../src/world'
import { Battle, resume, type Outcome } from '../src/sim'
import { cable, gridRef, stations } from '../src/liaison'
import { lifeline } from '../src/lifeline'

function plan(mission: Mission): Plan {
  return { team: [0, 1, 2, 3].map(soldier), start: 'Advance', reserve: 0, route: 'Center', mission }
}
function play(c: Company, m: Mission, outcome: Outcome) {
  const p = { ...plan(m), team: c.team }
  c.battle = { plan: p, rules: campaignRules, tick: 0, commands: [] }
  const b = new Battle(p, campaignRules)
  b.finish(outcome)
  settle(c, b)
  return b
}

test('rest alone moves the front, rivals, politics, population and economy deterministically', () => {
  let c = createCompany(1337)
  const other = createCompany(1337)
  const start = structuredClone(c.world)
  const tasks = new Set<Task>()
  const flags = new Set()
  for (let i = 0; i < 30; i++) {
    const jobs = offers(c)
    assert.equal(new Set(jobs.map((m) => m.map)).size, 4)
    assert.equal(new Set(jobs.map((m) => m.task ?? m.name)).size, 4)
    assert.deepEqual(new Set(jobs.map((m) => m.client)), new Set(factions))
    assert.ok(jobs.some((m) => !m.level && m.count <= 3))
    for (const m of jobs) if (m.task) tasks.add(m.task)
    advance(c)
    advance(other)
    if (i % 4 === 2) c = loadCompany(JSON.stringify(c))
    assert.deepEqual(c.world, other.world)
    assert.deepEqual(c.control, other.control)
    assert.deepEqual(offers(c), offers(other))
    flags.add(JSON.stringify(c.control))
  }
  assert.ok(flags.size > 2)
  assert.equal(tasks.size, Object.keys(orders).length)
  for (const v of c.world.rivals) assert.equal(v.wins + v.losses, 30)
  assert.ok(c.world.dispatches.length <= 48)
  assert.notEqual(c.world.guard, start.guard)
  assert.ok(
    c.world.regions.some(
      (r, i) => r.displaced !== start.regions[i].displaced && r.supply !== start.regions[i].supply,
    ),
  )
  assert.deepEqual(c.standing, { USA: 0, USSR: 0, Drevnik: 0 })
})

test('all three clients target the occupying proxy at a rival foreign checkpoint', () => {
  const c = createCompany(1337)
  for (let day = 1; day <= 7; day++) {
    c.control = {}
    const open = offers(c)
    for (const holder of ['USA', 'USSR'] as const) {
      for (const m of open) c.control[m.map] = holder
      for (const m of offers(c)) {
        if (m.client === holder) assert.equal(m.enemy, open.find((job) => job.map === m.map)!.enemy)
        else assert.equal(groups[m.enemy].backer, holder)
      }
    }
    advance(c)
  }
})

test('all three liaison offices issue distinct orders with stable map references', () => {
  const c = createCompany(1337)
  assert.deepEqual([0, 1, 2, 3].map(gridRef), ['3477', '4377', '4373', '3473'])
  const seen = new Set<string>()
  for (let day = 1; day <= 500; day++) {
    const jobs = offers(c)
    const ids = [...jobs, lifeline(day, c.seed)].map(cable)
    assert.equal(new Set(ids).size, ids.length)
    for (const m of jobs) {
      assert.equal(
        cable(m),
        stations[m.client].call + ' ' + String(day).padStart(3, '0') + '/' + gridRef(m.map),
      )
      if (!m.task) continue
      const { story } = orders[m.task]
      // A shortage or a head count may follow the client's own account.
      assert.ok(story[m.client].some((text) => m.story.startsWith(text)))
      assert.equal(new Set(Object.values(story).flat()).size, 9)
      seen.add(m.client + m.task)
    }
    advance(c)
  }
  assert.equal(seen.size, 3 * Object.keys(orders).length)
  const senders = new Set(c.world.dispatches.map((entry) => entry.from))
  for (const name of ['CEDAR', 'VOLNA', 'Radio Drevnik']) assert.ok(senders.has(name))
})

test('a field return can be traced to its original telex after the next day and reload', () => {
  const c = createCompany(1337)
  const job = offers(c).find((m) => m.name === 'Sawmill')!
  play(c, job, 'Secured')
  const restored = loadCompany(JSON.stringify(c))
  const filed = restored.world.dispatches.find((entry) => entry.from === 'VOLNA 001/3473')
  assert.equal(filed?.day, 1)
  assert.equal(filed?.map, job.map)
  assert.ok(filed?.text.includes(job.name))
  assert.equal(cable(restored.reports[0].record.plan.mission), filed?.from)
})

test('old company keeps control and existing mission plans during migration', () => {
  const c = createCompany(22)
  c.day = 16
  c.control[2] = 'USSR'
  c.battle = { plan: plan(lifeline(16, 22)), tick: 33, commands: [] }
  const saved = loadCompany(JSON.stringify({ ...c, world: undefined }))
  assert.equal(saved.world.regions[2].pressure, -70)
  assert.equal(saved.control[2], 'USSR')
  assert.deepEqual(saved.battle, JSON.parse(JSON.stringify(c.battle)))
  assert.deepEqual(saved.world, loadCompany(JSON.stringify(saved)).world)
})

test('a source costs once, affects a larger deployment, then expires after five days', () => {
  const c = createCompany(42)
  const job = offers(c).find((m) => m.stage === 1)!
  const cost = sourceCost(c.world.regions[job.map])
  recruitSource(c, job.map)
  recruitSource(c, job.map)
  assert.equal(c.funds, 8000 - cost)
  assert.equal(c.ledger[0].amount, -cost)
  const next = offers(c).find((m) => m.map === job.map)!
  assert.equal(next.count, job.count - 1)
  assert.equal(next.pay, job.pay)
  for (let i = 0; i < 5; i++) advance(c)
  assert.equal(c.world.regions[job.map].intel, 0)
  c.funds = 0
  recruitSource(c, job.map)
  assert.equal(c.world.regions[job.map].intel, 0)
})

test('regional shortages change quotes and generate relief work', () => {
  const c = createCompany(892)
  advance(c)
  const r = c.world.regions[3]
  r.supply = 100
  const cheap = listings(c, 0)
  const normal = offers(c).find((m) => m.map === 3)!
  r.supply = 0
  const crisis = offers(c).find((m) => m.map === 3)!
  assert.ok(listings(c, 0)[0].price > cheap[0].price)
  assert.ok(crisis.pay > normal.pay)
  assert.equal(crisis.task, 'Convoy escort')
})

test('two deployments pay separately, survive a reload and can be broken by resting', () => {
  const c = createCompany(1337)
  const m = offers(c).find((m) => m.stage === 1)!
  const wages = payroll(c)
  const b = play(c, m, 'Secured')
  assert.equal(c.day, 2)
  const { objective } = c.reports[0]
  assert.equal(c.funds, 8000 + m.pay + objective!.pay - wages)
  const saved = JSON.stringify(c)
  settle(c, b)
  assert.equal(JSON.stringify(c), saved)
  const restored = loadCompany(saved)
  // The second day leads the register but leaves the other three choices open.
  const [job] = offers(restored)
  assert.equal(offers(restored).length, 4)
  assert.deepEqual(new Set(offers(restored).map((o) => o.client)), new Set(factions))
  assert.equal(offers(restored).filter((o) => o.stage === 2).length, 1)
  assert.equal(job.client, m.client)
  assert.equal(job.map, m.map)
  assert.equal(job.name, m.name)
  assert.equal(job.stage, 2)
  assert.equal(job.task, m.next)
  assert.notEqual(job.task, m.task)
  assert.notEqual(job.seed, m.seed)
  play(restored, job, 'Secured')
  assert.equal(restored.day, 3)
  assert.equal(restored.reports[0].income, job.pay + (restored.reports[0].objective?.pay ?? 0))
  assert.equal(offers(restored).length, 4)
  assert.ok(!restored.world.commitment)
  advance(c)
  assert.equal(c.standing[m.client], 1)
  assert.ok(!c.world.commitment)
  assert.equal(offers(c).length, 4)
})

test('local trust, displacement, intelligence and damage depend on the field result', () => {
  const c = createCompany(99)
  const m = { ...offers(c)[1], task: 'Reconnaissance' as const }
  const failed = structuredClone(c)
  const damaged = structuredClone(c)
  fieldImpact(c, m, 'Secured', 0)
  fieldImpact(damaged, m, 'Secured', 5)
  fieldImpact(failed, m, 'Withdrawn', 0)
  const r = c.world.regions[m.map]
  assert.ok(r.trust > damaged.world.regions[m.map].trust)
  assert.ok(r.displaced < failed.world.regions[m.map].displaced)
  assert.ok(r.supply > failed.world.regions[m.map].supply)
  assert.equal(c.control[m.map], undefined)
  assert.match(c.world.dispatches[0].text, /shelter for 45 residents/)
  assert.match(damaged.world.dispatches[0].text, /beds for 55 more people/)
  assert.match(failed.world.dispatches[0].text, /beds for 160 more people/)
  advance(c)
  assert.equal(r.intel, 7)
})

function operation(task: Task, route: Plan['route'] = 'Center', rules: Rules = campaignRules) {
  const m = {
    ...offers(createCompany(1337))[0],
    task,
    defend: orders[task].defend,
    rescue: task === 'Search and rescue',
  }
  return new Battle({ ...plan(m), route }, rules)
}
test('checkpoint moves, convoy and recovery run in opposite directions and replay exactly', () => {
  // Under 0.18.0 and 0.37.0 the patrol overruns A after the column moves on the center route.
  // Exercise both endings and preserve the original successful convoy recording.
  for (const [task, route, rules, outcome] of [
    ['Convoy escort', 'Center', '0.17.0', 'Secured'],
    ['Convoy escort', 'Center', '0.18.0', 'Defeated'],
    ['Convoy escort', 'Center', '0.31.0', 'Secured'],
    ['Convoy escort', 'Center', '0.33.0', 'Defeated'],
    ['Convoy escort', 'Center', '0.38.0', 'Defeated'],
    ['Convoy escort', 'Center', '0.39.0', 'Defeated'],
    // Nobody forgets the convoy after a fire or a quiet spell any more.
    ['Convoy escort', 'Center', campaignRules, 'Secured'],
    ['Convoy escort', 'North', '0.38.0', 'Secured'],
    ['Convoy escort', 'North', campaignRules, 'Secured'],
    ['Recovery', 'Center', campaignRules, 'Secured'],
  ] as const) {
    const b = operation(task, route, rules)
    const first = b.center.x
    while (!b.outcome) b.step()
    assert.equal(b.outcome, outcome, `${task} · ${route} · ${rules}`)
    assert.equal(b.leg, 1)
    assert.equal(b.center.x > first, task === 'Convoy escort')
    const copy = resume(
      JSON.parse(JSON.stringify({ rules: b.rules, plan: b.plan, tick: b.tick, commands: b.orders })),
      false,
    )
    assert.deepEqual(copy.events, b.events)
    assert.equal(copy.outcome, b.outcome)
    assert.deepEqual(copy.center, b.center)
  }
})
test('village incursions accumulate, facilities reset, and VIP loss ends the defense', () => {
  for (const task of ['Village defense', 'Facility protection'] as const) {
    const b = operation(task)
    b.progress[1] = 8
    b.step()
    assert.equal(b.progress[1], task === 'Village defense' ? 8 : 0)
  }
  const b = operation('VIP protection')
  b.units[0].down = true
  b.step()
  assert.equal(b.outcome, 'Defeated')
})
test('evacuation and recon still require the objective when the enemy is gone', () => {
  for (const task of ['Evacuation', 'Reconnaissance'] as const) {
    const b = operation(task)
    for (const v of b.units) if (v.side) v.down = true
    b.step()
    assert.ok(!b.outcome)
    while (!b.outcome) b.step()
    assert.equal(b.outcome, 'Secured')
    if (task === 'Evacuation') assert.equal(b.leg, 3)
  }
})
test('repeatable rescue leaves the one-off Lifeline record intact', () => {
  const c = createCompany(1337)
  play(c, lifeline(c.day, c.seed), 'Withdrawn')
  const archive = c.lifeline
  const m = { ...offers(c)[0], task: 'Search and rescue' as const, rescue: true, defend: false }
  const b = play(c, m, 'Withdrawn')
  assert.equal(b.crew.length, 2)
  assert.equal(c.lifeline, archive)
  assert.equal(c.reports[0].record.plan.mission.task, 'Search and rescue')
})

test('buses already clear shelter families even after a withdrawal without payment', () => {
  const c = createCompany(1337)
  const mission = { ...offers(c)[0], task: 'Evacuation' as const, defend: true }
  const b = new Battle({ ...plan(mission), team: c.team }, campaignRules)
  c.battle = { plan: b.plan, rules: b.rules, tick: 0, commands: [] }
  b.leg = 2
  b.finish('Withdrawn')
  const before = c.world.regions[0].displaced
  settle(c, b)
  assert.equal(c.reports[0].income, 0)
  assert.equal(c.reports[0].reason, 'Two buses reached the shelters.')
  assert.ok(
    c.world.dispatches.some(
      (entry) => entry.from === 'Parish hall' && entry.text.includes('160 residents'),
    ),
  )
  assert.match(c.reports[0].impact!, /Buses clear 2\/3/)
  assert.ok(c.world.regions[0].displaced < before)
})
