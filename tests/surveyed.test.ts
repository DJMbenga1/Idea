import test from 'node:test'
import assert from 'node:assert/strict'
import { clear, distance, Paths, radius, sight } from '../src/arena'
import { judgeBonus } from '../src/bonus'
import { inWater } from '../src/battlefield'
import { advance, campaignPlan, createCompany, offers, settle } from '../src/campaign'
import { deploymentStrip } from '../src/deployment'
import { planRecovery, recoveryLimit } from '../src/lifeline'
import {
  march,
  overrunSeconds,
  patrolOverruns,
  routeAssignments,
  type Assignment,
} from '../src/missionRoute'
import { campaignRules, quote, type Mission, type Plan } from '../src/model'
import { searching } from '../src/momentum'
import {
  currentStop,
  deadlineWarning,
  envoyEscort,
  graceLeft,
  routeProgress,
  routeShare,
} from '../src/routeBattle'
import { defaults, fieldExercise, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import type { Site } from '../src/sites'
import { patrolStance, stanceNote } from '../src/stance'
import { playable, terrainFor } from '../src/terrain'

const day = { light: 'Day', weather: 'Clear' } as const
const every: Site[] = [1, 2, 3, 4, 5]
function exercise(map: number, site: Site, seed: number, task?: Assignment, tier = 3) {
  return fieldExercise(toPlan({ ...defaults(day), map, seed }, true), tier, site, task)
}
// A contract against a generated patrol, without the Playground's second team.
function contract(task: Mission['task'], seed: number, extra: Partial<Mission> = {}, map = 0): Plan {
  const p = exercise(map, 1, seed, task === 'Search and rescue' ? undefined : (task as Assignment))
  const { adversary: _, ...plan } = p
  return { ...plan, mission: { ...plan.mission, task, count: 4, ...extra } }
}
const run = (b: Battle, seconds: number) => {
  for (let i = 0; i < seconds * hz && !b.outcome; i++) b.step()
}

test('surveyed fields are larger, differ by seed and stay the same for one seed', () => {
  for (const map of [0, 1, 2, 3]) {
    const now = exercise(map, 1, 5)
    const before = fieldExercise(
      toPlan({ ...defaults(day), map, seed: 5 }, true),
      3,
      1,
      undefined,
      '0.39.0',
    )
    assert.ok(playable(now).area > playable(before).area * 1.2)
    const prints = new Set(
      [5, 6, 7, 8].map((seed) => JSON.stringify(terrainFor(exercise(map, 1, seed)).boxes.slice(0, 40))),
    )
    assert.equal(prints.size, 4)
    assert.deepEqual(terrainFor(exercise(map, 1, 5)), terrainFor(exercise(map, 1, 5)))
  }
})

test('every surveyed site has named, reachable landmarks and an open start', () => {
  for (const map of [0, 1, 2, 3])
    for (const site of every) {
      const plan = exercise(map, site, 70 + map * 5 + site)
      const { boxes, land } = terrainFor(plan)
      const bounds = playable(plan)
      const paths = new Paths(boxes, undefined, undefined, { water: land!.water })
      const start = { x: 12, y: 35 }
      assert.ok(clear(boxes, start, start, 0, 0.5), `${map}/${site} start`)
      const inside = land!.places!.filter((p) => bounds.contains(p, 8))
      assert.ok(inside.length >= 4, `${map}/${site} has ${inside.length} landmarks`)
      for (const p of inside) assert.ok(paths.find(start, p).length, `${map}/${site} ${p.name}`)
      assert.equal(new Set(land!.places!.map((p) => p.name)).size, land!.places!.length)
    }
})

test('a river can always be crossed on foot without wading', () => {
  let rivers = 0
  for (const map of [0, 1, 2, 3])
    for (let seed = 1; seed < 9; seed++) {
      const { boxes, land } = terrainFor(exercise(map, 4, seed))
      if (!land!.water?.length) continue
      rivers++
      const bounds = playable(exercise(map, 4, seed))
      const far = land!.places!.filter((p) => p.x > 60 && bounds.contains(p, 8))
      const paths = new Paths(boxes, undefined, undefined, { water: land!.water })
      for (const p of far) {
        const route = paths.find({ x: 12, y: 35 }, p)
        assert.ok(route.length)
        assert.ok(route.every((q) => !inWater(land, q)))
      }
    }
  assert.ok(rivers >= 6, `only ${rivers} rivers`)
})

test('deadlines on every route leave time for the walk and the work', () => {
  for (const [i, task] of routeAssignments.entries())
    for (let n = 0; n < 8; n++) {
      const plan = exercise(n % 4, every[(n + i) % 5], 400 + n * 17 + i, task, 1 + (n % 6))
      const op = plan.operation!
      assert.equal(op.revision, 5)
      const walk = op.stops.map((p, j) => march(distance(p, op.stops[j - 1] ?? { x: 12, y: 35 })))
      if (op.bypassBy) assert.ok(op.bypassBy >= walk[0] + op.stops[0].seconds + 10)
      if (op.traffic) {
        assert.ok(op.traffic.travel[0] >= walk[1] + op.stops[1].seconds + 8)
        assert.ok(op.traffic.travel[1] >= walk[2] + op.stops[2].seconds + 8)
      }
      if (op.extractionSeconds) assert.ok(op.extractionSeconds >= walk.at(-1)! + 15)
      if (op.signal) {
        const { count, length, delay } = op.signal
        assert.ok(delay >= walk.at(-1)!)
        assert.ok(count * length >= op.stops.at(-1)!.seconds * 2)
      }
      for (const [j, p] of op.stops.entries())
        for (const q of op.stops.slice(j + 1)) assert.ok(distance(p, q) >= 28)
    }
})

test('defenders reach the first circle before the patrol and nobody starts in sight', () => {
  for (const task of ['Convoy escort', 'Village defense', 'Facility protection', 'Evacuation'] as const)
    for (let seed = 1; seed < 7; seed++) {
      const b = new Battle(contract(task, seed * 31, { defend: true }, seed % 4), campaignRules)
      const squad = b.allies.filter((u) => !u.reserve)
      const patrol = b.units.filter((u) => u.side && !u.reserve)
      const near = Math.min(...squad.map((u) => distance(u, b.center)))
      const far = Math.min(...patrol.map((u) => distance(u, b.center)))
      assert.ok(far > near + 15, `${task} ${seed}: ${near.toFixed()} against ${far.toFixed()}`)
      assert.ok(patrol.every((u) => squad.every((v) => distance(u, v) > 50)))
      assert.ok(squad.every((u) => u.x <= deploymentStrip(b).right))
    }
})

test('a patrol cannot overrun a stop before the squad could have reached it', () => {
  const b = new Battle(contract('Village defense', 9, { defend: true }), campaignRules)
  assert.ok(patrolOverruns(b.plan))
  const wait = graceLeft(b)
  assert.ok(wait > 12)
  for (const u of b.allies) u.stunnedUntil = Infinity
  const patrol = b.units.filter((u) => u.side)
  for (const u of patrol) {
    Object.assign(u, { x: b.center.x, y: b.center.y, goal: { ...b.center }, nextThink: Infinity })
  }
  const kept = b.allies
  for (const u of kept) {
    u.x = b.bounds.left + 3
    u.nextThink = Infinity
  }
  while (b.time < wait - 0.5) b.step()
  assert.equal(b.progress[1], 0)
  run(b, 4)
  assert.ok(b.progress[1] > 0)
  assert.match(deadlineWarning(b)!, /Patrol holds A/)
  assert.ok(+routeProgress(b, 1) <= overrunSeconds)
  while (!b.outcome && b.time < wait + overrunSeconds + 3) b.step()
  assert.equal(b.outcome, 'Defeated')
  assert.ok(b.time >= wait + overrunSeconds - 0.5)
})

test('a short contest pauses the work instead of wiping it out', () => {
  const b = new Battle(contract('Evacuation', 12, { defend: true }), campaignRules)
  for (const u of b.units) u.nextThink = Infinity
  const [ally] = b.allies
  Object.assign(ally, { x: b.center.x, y: b.center.y, goal: { ...b.center } })
  b.progress[0] = 6
  const rival = b.units.find((u) => u.side)!
  Object.assign(rival, { x: b.center.x + 3, y: b.center.y, goal: { x: b.center.x + 3, y: b.center.y } })
  b.step()
  assert.equal(b.progress[0], 6)
  // Pinned men do not dispute the ground.
  rival.pinned = true
  rival.stress = 100
  b.step()
  assert.ok(b.progress[0] >= 6)
})

test('unfinished routes pay for the stages that were completed', () => {
  const b = new Battle(contract('Evacuation', 12, { defend: true }), campaignRules)
  assert.equal(routeShare(b), 0)
  b.worked = 2
  b.outcome = 'Defeated'
  assert.equal(routeShare(b), 0.6)
  b.outcome = 'Withdrawn'
  assert.equal(routeShare(b), 0.3)
  b.outcome = 'Secured'
  assert.equal(routeShare(b), 1)
  const old = new Battle({ ...b.plan, operation: { ...b.plan.operation!, revision: 4 } }, campaignRules)
  old.worked = 2
  old.outcome = 'Defeated'
  assert.equal(routeShare(old), 0)
})

test('a deputy takes over the envoy once and the second loss ends the job', () => {
  const b = new Battle(contract('VIP protection', 15, { defend: true }), campaignRules)
  const [leader] = b.units
  leader.down = true
  b.step()
  assert.equal(b.outcome, undefined)
  const deputy = envoyEscort(b)
  assert.notEqual(deputy, leader)
  b.outcome = 'Secured'
  assert.equal(routeShare(b), 0.8)
  b.outcome = undefined
  deputy.down = true
  b.step()
  assert.equal(b.outcome, 'Defeated')
})

test('a rescue needs no medic, moves the crew every time and allows for the walk', () => {
  const spots = new Set<string>()
  for (let seed = 1; seed < 5; seed++) {
    const plan = contract('Search and rescue', seed * 7, { rescue: true, defend: false, count: 0 })
    plan.recovery = planRecovery(plan)
    assert.ok(plan.recovery)
    spots.add(plan.recovery.beacons.map((p) => Math.round(p.x)).join())
    assert.ok(recoveryLimit(plan) > 90)
    const b = new Battle(plan, campaignRules)
    assert.ok(b.allies.every((u) => !u.traumaBag))
    run(b, recoveryLimit(plan) + 1)
    assert.equal(b.outcome, 'Secured', `seed ${seed}`)
    assert.ok(b.time < recoveryLimit(plan) - 15)
  }
  assert.ok(spots.size >= 3)
})

test('a man who runs from a fire goes back to his job', () => {
  for (const rules of ['0.40.0', campaignRules] as const) {
    const b = new Battle(contract('Recovery', 21, { count: 1 }), rules)
    const u = b.allies[0]
    const goal = u.goal
    b.ordnance.fires.push({
      x: u.x + 0.4,
      y: u.y,
      radius: 2,
      until: b.time + 6,
      fuel: 1,
      start: b.time,
    } as (typeof b.ordnance.fires)[number])
    b.step()
    // From v0.41.0 the legs decide before any plan does.
    assert.equal(!!u.escape, rules === '0.40.0')
    assert.equal(u.goal, goal)
    run(b, 9)
    assert.equal(u.escape, undefined)
    assert.ok(b.ordnance.fires.every((f) => distance(u, f) > f.radius))
    assert.ok(distance(u.goal, b.center) < radius + 6)
  }
})

test('patrol plans differ between contracts and replay from the saved plan', () => {
  const seen = new Set<string>()
  for (let seed = 1; seed < 30; seed++) {
    const plan = contract('Demolition raid', seed * 13, { defend: false, seed: seed * 7717 })
    seen.add(patrolStance(plan)!)
    assert.ok(stanceNote(plan))
  }
  assert.deepEqual([...seen].sort(), ['Ambush', 'Screen', 'Strongpoint', 'Sweep'])
  const plan = contract('Demolition raid', 77, { defend: false })
  const b = new Battle(plan, campaignRules)
  run(b, 30)
  const copy = resume(
    JSON.parse(JSON.stringify({ rules: b.rules, plan: b.plan, tick: b.tick, commands: b.orders })),
    false,
  )
  assert.deepEqual(copy.events, b.events)
  assert.deepEqual(
    copy.units.map((u) => [u.x, u.y, u.shots]),
    b.units.map((u) => [u.x, u.y, u.shots]),
  )
})

test('guards who share a circle without seeing each other begin to search it', () => {
  const b = new Battle(contract('Convoy escort', 5, { defend: true, count: 1 }), '0.40.0')
  assert.equal(searching(b), false)
  b.lull.standoff = b.time - 9
  assert.equal(searching(b), true)
  assert.equal(currentStop(b).name, 'Form column')
  assert.ok(sight(b.boxes, b.terrain, b.center, { x: b.center.x + 0.5, y: b.center.y }, 1.5, 1.5))
})

test('the ledger pays finished stages, softens the loss and never counts them as a win', () => {
  const settled = (worked: number) => {
    const c = createCompany(61)
    const m = offers(c).find((o) => o.level && !o.rescue)!
    const mission: Mission = { ...m, task: 'Evacuation', defend: true, site: 1, ground: 1 }
    c.rep = 40
    const plan = campaignPlan(c, mission, c.team.slice(0, 4), {
      reserve: 0,
      route: 'Center',
      start: 'Advance',
    })
    const b = new Battle(plan, campaignRules)
    c.battle = { rules: b.rules, plan, tick: 0, commands: [] }
    b.worked = worked
    const { rep, victories } = c
    const influence = { ...c.management.influence }
    b.finish('Defeated')
    settle(c, b)
    assert.equal(c.victories, victories)
    assert.deepEqual(c.management.influence, influence)
    return { report: c.reports[0], lost: rep - c.rep, pay: mission.pay }
  }
  const none = settled(0),
    two = settled(2)
  assert.equal(none.report.income, 0)
  assert.equal(none.report.share, undefined)
  assert.equal(none.lost, 4)
  assert.equal(two.report.share, 0.6)
  assert.ok(Math.abs(two.report.income - two.pay * 0.6) <= 5)
  assert.equal(two.lost, 2)
})

test('orders signed before the surveys play back shot for shot', () => {
  // Recorded on v0.39.0. One extra random draw anywhere would change these.
  for (const [map, site, tier, rules, task, seconds, expected] of [
    [0, 3, 6, '0.24.0', undefined, 30, '1200,,8,3,808'],
    [3, 1, 5, '0.39.0', undefined, 40, '1506,Secured,11,1,719'],
    [0, 1, 3, '0.39.0', 'Convoy escort', 40, '1600,,28,3,561'],
    [2, 1, 2, '0.39.0', 'Signal hunt', 40, '1600,,8,2,810'],
  ] as const) {
    const plan = fieldExercise(
      toPlan({ ...defaults(day), map, seed: 41 + map }, true),
      tier,
      site,
      task,
      rules,
    )
    const b = new Battle(plan, rules)
    run(b, seconds)
    const sum = (f: (u: Battle['units'][number]) => number) => b.units.reduce((n, u) => n + f(u), 0)
    assert.equal(
      [
        b.tick,
        b.outcome,
        sum((u) => u.shots),
        sum((u) => u.hits),
        Math.round(sum((u) => u.x + u.y)),
      ].join(),
      expected,
      `${rules} ${task}`,
    )
  }
})

test('rivers never cover a road, a railway, a pickup or a starting position', () => {
  for (const map of [0, 1, 2, 3])
    for (let seed = 1; seed < 25; seed++) {
      const plan = exercise(map, 4, seed)
      const { land } = terrainFor(plan)
      if (!land!.water?.length) continue
      for (const road of land!.roads)
        for (const p of road.path) assert.ok(!inWater(land, p), `${map}/${seed} road`)
      const wide = exercise(map, 4, seed, undefined, 6)
      const survey = terrainFor(wide).land!
      const { left, right } = playable(wide)
      for (const y of survey.rails ?? [])
        for (let x = left; x < right; x += 1.5)
          assert.ok(
            !inWater(survey, { x, y }) || survey.bridges!.some((o) => x >= o.x && x <= o.x + o.w),
            `${map}/${seed} rail`,
          )
      for (const y of [24, 35, 46]) assert.ok(!inWater(land, { x: 12, y }), `${map}/${seed} pickup`)
      assert.ok(!inWater(land, { x: 50, y: 35 }))
      if (seed > 8) continue
      const route = (['North', 'Center', 'South'] as const)[seed % 3]
      const b = new Battle({ ...plan, route }, campaignRules)
      for (const u of b.units) if (!u.reserve) assert.ok(!inWater(land, u), `${map}/${seed} ${u.s.name}`)
    }
})

test('a relief force goes to the circle and not to the place where it appears', () => {
  const plan = contract('Facility protection', 5, { defend: true, count: 2 })
  const b = new Battle({ ...plan, relief: true }, campaignRules)
  const waiting = b.allies.slice(-2)
  for (const u of waiting) u.reserve = true
  for (const u of b.allies) if (!u.reserve) u.down = true
  b.war!.deploy(b, 0, 'Taking over')
  for (const u of waiting) {
    assert.ok(!u.reserve)
    assert.ok(distance(u.goal, b.center) < 1)
  }
})

test('a patrol that has broken off cannot win on its way out, and the work speeds up', () => {
  const b = new Battle(contract('Evacuation', 12, { defend: true }), campaignRules)
  for (const u of b.units) u.nextThink = Infinity
  const [ally] = b.allies
  b.war!.routed = true
  b.graceUntil = 0
  const patrol = b.units.filter((u) => u.side)
  for (const u of patrol) Object.assign(u, { x: b.center.x, y: b.center.y, goal: { ...b.center } })
  b.step()
  assert.equal(b.progress[1], 0)
  for (const u of patrol) Object.assign(u, { reserve: true, state: 'Withdrawn' })
  Object.assign(ally, { x: b.center.x, y: b.center.y, goal: { ...b.center } })
  const before = b.progress[0]
  b.step()
  const { seconds } = b.plan.operation!.stops[0]
  assert.ok(Math.abs(b.progress[0] - before - (2 / hz) * (12 / seconds)) < 1e-6)
})

test('the warning allows for a half hold and a second chance at the road', () => {
  const b = new Battle(contract('Road interception', 3, { defend: false }), campaignRules)
  b.leg = 1
  const { traffic, stops } = b.plan.operation!
  b.center = { ...stops[1] }
  const start = b.war!.current.start
  b.tick = hz * (start + traffic!.travel[0] - stops[1].seconds * 0.6)
  assert.doesNotMatch(deadlineWarning(b) ?? '', /Too late/)
  b.tick = hz * (start + traffic!.travel[0] - 0.2)
  assert.match(deadlineWarning(b) ?? '', /Move to C/)
})

test('a broken crate does not cost the side goal for leaving buildings alone', () => {
  const plan = contract('Recovery', 21)
  plan.mission.bonus = { kind: 'Leave it standing', pay: 500 }
  const b = new Battle(plan, campaignRules)
  b.outcome = 'Secured'
  const crate = {
    kind: 'wood',
    x: 1,
    y: 1,
    w: 2,
    d: 2,
    h: 1,
    tick: 1,
    shooter: 0,
    shot: 1,
    contact: 1,
  } as const
  b.rubble.push(crate, { ...crate, part: 'door' })
  assert.equal(judgeBonus(b)!.met, true)
  b.rubble.push({ ...crate, kind: 'stone' })
  assert.equal(judgeBonus(b)!.met, false)
})

test('a quoted fee always matches the job, also after an agreed second day', () => {
  let checked = 0
  for (let seed = 1; seed < 13; seed++) {
    const c = createCompany(seed * 311)
    for (let day = 0; day < 8; day++) {
      for (const m of offers(c)) {
        if (m.task || m.rescue || m.finale || m.twist || m.day === 1) continue
        checked++
        assert.ok(
          Math.abs(m.pay - m.adjustment - quote(m.level, (m.estimate ?? m.count) + Number(!!m.guided))) <
            1200,
          m.name,
        )
      }
      const m = offers(c).find((o) => o.stage === 1)
      if (m) {
        const plan = campaignPlan(c, m, c.team.slice(0, 2), {
          reserve: 0,
          route: 'Center',
          start: 'Advance',
        })
        const b = new Battle(plan, campaignRules)
        c.battle = { rules: b.rules, plan, tick: 0, commands: [] }
        b.finish('Secured')
        settle(c, b)
      } else advance(c)
    }
  }
  assert.ok(checked > 10)
})

test('a soldier whose next leg grazes a wall finds another way', () => {
  // Hayes took this corner a hand's breadth early and stood there for the rest of the job.
  const plan = contract('Search and rescue', 308, { rescue: true, defend: false, count: 0 })
  plan.recovery = planRecovery(plan)
  const b = new Battle(plan, campaignRules)
  run(b, recoveryLimit(plan) + 1)
  assert.equal(b.outcome, 'Secured')
})
