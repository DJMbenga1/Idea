import test from 'node:test'
import assert from 'node:assert/strict'
import { clear, distance, radius, type Point } from '../src/arena'
import { advance, campaignPlan, createCompany, offers } from '../src/campaign'
import { deploymentStrip, patrolSurvey, placementError } from '../src/deployment'
import { aftermath } from '../src/frontline'
import { planOperation, routeAssignments, type Operation } from '../src/missionRoute'
import { campaignRules, type Mission } from '../src/model'
import { orders, updateObjective } from '../src/operations'
import { currentStop, routeHint } from '../src/routeBattle'
import { defaults, fieldExercise, toPlan } from '../src/scenario'
import { saveSector } from '../src/sector'
import { Battle, hz, limit, resume, tick, type Unit } from '../src/sim'
import { onRoute } from '../src/siteTerrain'
import { terrainFor } from '../src/terrain'
import { fieldImpact } from '../src/world'

const standing = { start: 'Advance', route: 'Center', reserve: 0 } as const
function draft(task: Operation['task'], changes: Partial<Mission> = {}, seed = 1337) {
  const c = createCompany(seed)
  const m = { ...offers(c)[0], task, defend: orders[task].defend, count: 4, level: 2, ...changes }
  return campaignPlan(c, m, c.team, standing)
}
const xy = ({ x, y }: Point) => ({ x, y })
const routed = (task: Operation['task'], level = 2) => new Battle(draft(task, { level }))
// Present the named units to the same objective clock the live simulation uses.
// Full battles below also cover movement, combat, radio and save reconstruction.
function occupy(b: Battle, seconds: number, ...units: Unit[]) {
  for (let i = 0; i < Math.round(seconds * hz) && !b.outcome; i++) {
    b.tick++
    updateObjective(b, units, 1 / hz)
  }
}

test('the campaign surveys separated, accessible stops on all sixteen battlefields', () => {
  const types = (Object.keys(orders) as (keyof typeof orders)[]).filter((t) => t !== 'Search and rescue')
  for (let map = 0; map < 4; map++)
    for (const site of [0, 1, 2, 3] as const) {
      const p = draft(types[(4 * map + site) % types.length], { map, site }, 41 * map + site)
      const b = new Battle(p)
      const { stops } = p.operation!
      assert.equal(stops.length, 3)
      assert.deepEqual(xy(stops[0]), b.center)
      assert.ok(b.center.x - radius - deploymentStrip(b).right >= 20)
      assert.ok(patrolSurvey(b, 2).every((v) => distance(v, b.center) >= 26))
      for (const [i, s] of stops.entries()) {
        assert.ok(b.bounds.contains(s, radius))
        assert.ok(clear(b.boxes, s, s, 0, 0.55))
        assert.ok(stops.slice(0, i).every((q) => distance(q, s) >= 28))
        for (const start of i ? [stops[i - 1]] : b.units) assert.ok(b.paths.find(start, s).length)
      }
      assert.deepEqual(
        planOperation({ ...p, team: p.team.slice(1), route: 'North', start: 'Hold' }),
        p.operation,
      )
    }
})

test('routes adapt to site, mission seed and complexity without changing a signed plan', () => {
  const p = draft('Facility protection', { site: 2, level: 1, stage: 1 })
  const second = draft('Facility protection', { site: 2, level: 1, stage: 2 })
  assert.ok(p.operation!.bypassBy)
  assert.equal(second.operation!.bypassBy, undefined)
  assert.notDeepEqual(
    p.operation!.stops,
    draft('Facility protection', { site: 1, level: 1, stage: 1 }).operation!.stops,
  )
  assert.notDeepEqual(
    p.operation!.stops,
    planOperation({ ...p, mission: { ...p.mission, seed: p.mission.seed + 77 } })!.stops,
  )
  const old = new Battle({ ...p, operation: undefined })
  assert.equal(old.center.x, 27)
  assert.equal(old.duration, 60)
  const c = createCompany(29)
  assert.ok(!campaignPlan(c, offers(c)[0], c.team, standing).operation)
  assert.ok(!planOperation({ ...p, mission: { ...p.mission, rescue: true, task: 'Search and rescue' } }))
})

test('a few steps, an eliminated patrol and waiting out a defense cannot finish a route', () => {
  for (const task of ['Village defense', 'Facility protection'] as const) {
    const b = routed(task)
    for (const u of b.units)
      if (u.side) {
        u.down = true
        u.reserve = false
      }
    b.order = 'Hold'
    Object.assign(b.units[0], { x: 19, y: b.center.y })
    b.step()
    assert.equal(b.outcome, undefined)
    assert.equal(b.progress[0], 0)
    const first = b.center
    occupy(b, currentStop(b).seconds, b.units[0])
    assert.equal(b.leg, 1)
    assert.ok(distance(first, b.center) >= 28)
    assert.equal(b.progress[0], 0)
    assert.equal(b.outcome, undefined)
    b.tick = b.duration * hz - 1
    b.step()
    assert.equal(b.outcome, 'Timed out')
  }
})

test('an early checkpoint opens the shortcut, a late one forces the diversion and reserves respond', () => {
  for (const late of [true, false]) {
    const b = routed('Convoy escort', 1)
    const { stops, bypassBy } = b.plan.operation!
    const snapshot = structuredClone(b.plan.operation)
    const end = bypassBy! + (late ? 1 / hz : 0)
    b.tick = Math.round((end - stops[0].seconds) * hz)
    b.war!.command(b, 1 / hz)
    assert.ok(b.units.at(-1)!.reserve)
    occupy(b, stops[0].seconds, b.units[0])
    assert.equal(b.leg, late ? 1 : 2)
    assert.deepEqual(b.center, xy(stops[b.leg]))
    assert.ok(b.units.every((u) => !u.reserve && distance(u.goal, b.center) < radius))
    assert.equal(b.war!.current.zone, late ? 'B' : 'C')
    if (late) occupy(b, stops[1].seconds, b.units[0])
    occupy(b, stops[2].seconds, b.units[0])
    assert.equal(b.outcome, 'Secured')
    assert.equal(aftermath(b), undefined)
    assert.deepEqual(b.plan.operation, snapshot)
    assert.equal(b.fieldCalls.at(-1)?.zone, 'C')
    assert.deepEqual(b.fieldCalls.at(-1)?.target, [b.center.x, b.center.y])
  }
})

test('scouts can record under contest, pinned operators cannot work and repairs decay', () => {
  const b = routed('Reconnaissance')
  const [u, v, enemy] = b.units
  u.pinned = true
  occupy(b, 2, u, enemy)
  assert.equal(b.progress[0], 0)
  occupy(b, 6, v, enemy)
  assert.equal(b.leg, 1)
  assert.equal(saveSector(b).flank, undefined)
  const f = routed('Facility protection')
  occupy(f, 4, f.units[0])
  occupy(f, 2, f.units[0], f.units[2])
  assert.ok(Math.abs(f.progress[0] - 6) < 1e-7)
  occupy(f, 12, f.units[2])
  assert.equal(f.outcome, 'Defeated')
})

test('village breaches accumulate across checkpoints and the envoy needs the original leader', () => {
  const b = routed('Village defense')
  occupy(b, 8, b.units[2])
  occupy(b, 6, b.units[1])
  assert.equal(b.leg, 1)
  occupy(b, 4, b.units[2])
  assert.equal(b.outcome, 'Defeated')
  const v = routed('VIP protection')
  occupy(v, 10, v.units[1])
  assert.equal(v.progress[0], 0)
  occupy(v, 5, v.units[0])
  assert.equal(v.leg, 1)
  v.units[0].down = true
  occupy(v, 1, v.units[1])
  assert.equal(v.outcome, 'Defeated')
})

test('film changes hands only at the dropped case and only the carrier can deliver it', () => {
  const b = routed('Recovery')
  const [u, v] = b.allies
  Object.assign(u, b.center)
  occupy(b, 5, u)
  assert.equal(b.carrier, u)
  const destination = b.center
  u.down = true
  occupy(b, 1, v)
  assert.equal(b.war!.current.zone, 'F')
  assert.deepEqual(b.center, xy(u))
  assert.equal(b.progress[0], 0)
  Object.assign(v, b.center)
  occupy(b, 3, v)
  assert.equal(b.carrier, v)
  assert.deepEqual(b.center, destination)
  occupy(b, currentStop(b).seconds, v)
  assert.ok(b.center.x < destination.x)
  // A teammate already at the handoff cannot turn in someone else's case.
  u.down = false
  occupy(b, 5, u)
  assert.equal(b.progress[0], 0)
  occupy(b, 5, v)
  assert.equal(b.outcome, 'Secured')
})

test('boarding resets under attack and only completed pickups count for relief', () => {
  const b = routed('Evacuation'),
    u = b.units[0]
  occupy(b, 7, u)
  occupy(b, 5, u)
  occupy(b, 1, u, b.units[2])
  assert.equal(b.leg, 1)
  assert.equal(b.progress[0], 0)
  occupy(b, 7, u)
  const c = createCompany(100)
  const r = c.world.regions[b.map]
  r.displaced = 400
  fieldImpact(c, b.plan.mission, 'Withdrawn', 0, b.leg)
  assert.equal(r.displaced, 240)
  occupy(b, 7, u)
  assert.equal(b.leg, 3)
  assert.equal(b.outcome, 'Secured')
})

test('the aircraft gates cargo pickup and missing transport ends a raid early', () => {
  const b = routed('Supply drop')
  occupy(b, 5, b.units[0])
  occupy(b, 5, b.units[0])
  assert.match(routeHint(b), /Cargo lands/)
  occupy(b, b.plan.operation!.flightSeconds!, b.units[0])
  assert.equal(b.progress[0], 0)
  assert.equal(b.fieldCalls.at(-1)?.cue, 'Landed')
  occupy(b, 7, b.units[0])
  assert.equal(b.outcome, 'Secured')
  const d = routed('Demolition raid', 0)
  occupy(d, 8, d.units[0])
  assert.match(routeHint(d), /Transport/)
  occupy(d, d.plan.operation!.extractionSeconds!)
  assert.equal(d.outcome, 'Timed out')
  assert.ok(d.time < d.duration)
})

test('extraction requires a surviving member of the raiding party, even with someone waiting at transport', () => {
  for (const down of [false, true]) {
    const b = routed('Demolition raid', 0)
    const [raider, guard] = b.allies
    occupy(b, 8, raider)
    assert.ok(b.center.x - radius > deploymentStrip(b).right)
    raider.down = down
    occupy(b, 4, guard)
    assert.equal(b.progress[0], 0)
    assert.equal(b.outcome, down ? 'Defeated' : undefined)
    if (!down) {
      occupy(b, 4, guard, raider)
      assert.equal(b.outcome, 'Secured')
    }
  }
  const signed = draft('Demolition raid', { level: 0 })
  delete signed.operation!.requireRaider
  const old = new Battle(signed)
  occupy(old, 8, old.allies[0])
  occupy(old, 4, old.allies[1])
  assert.equal(old.outcome, 'Secured')
})

test('roadblocks follow the main road in all districts, including a blocked western approach', () => {
  for (let map = 0; map < 4; map++) {
    for (const site of [0, 1, 2, 3] as const) {
      const plan = draft('Road interception', { map, site, seed: 8740, level: 0 }, 20)
      const { land } = terrainFor(plan)
      const [lookout, east, west] = plan.operation!.stops
      assert.ok(east.x - west.x >= 28)
      for (const stop of [east, west]) {
        assert.ok(distance(lookout, stop) >= 28)
        if (land)
          assert.ok(
            onRoute(
              { roads: land.roads.slice(0, 1), rails: [], plots: [] },
              { ...stop, w: 0, d: 0 },
              0.75,
            ),
          )
        else assert.equal(stop.y, 35)
      }
    }
  }
})

test('a blocked mill road moves the intercept along the road before using open ground', () => {
  const base = toPlan({ ...defaults(), map: 3, seed: 64786 })
  const p = fieldExercise(base, 1, 0, 'Road interception')
  const [lookout, east, west] = p.operation!.stops
  assert.equal(east.y, 35)
  assert.equal(west.y, 35)
  assert.ok(east.x - west.x >= 28)
  assert.ok(west.x - radius > deploymentStrip(new Battle(p)).right)
  assert.ok(distance(lookout, east) >= 28 && distance(lookout, west) >= 28)
  const { boxes } = terrainFor(p)
  for (const roadblock of [east, west]) assert.ok(clear(boxes, roadblock, roadblock, 0, 1.4))
})

test('dispatch and signal contracts start in week two and earn local intelligence only on success', () => {
  const c = createCompany(1)
  while (c.day < 8) {
    assert.ok(offers(c).every((m) => m.task !== 'Road interception' && m.task !== 'Signal hunt'))
    advance(c)
  }
  for (const [task, days] of [
    ['Road interception', 4],
    ['Signal hunt', 6],
  ] as const) {
    const company = createCompany(42)
    const m = { ...offers(company)[0], task }
    const district = company.world.regions[m.map]
    district.intel = 0
    fieldImpact(company, m, 'Timed out', 0, 0)
    assert.equal(district.intel, 0)
    fieldImpact(company, m, 'Secured', 0, 1)
    advance(company)
    assert.equal(district.intel, days)
  }
})

test('the car must be stopped at arrival, with a second chance after a contested roadblock', () => {
  const b = routed('Road interception', 0)
  const [u, , enemy] = b.units
  const [east, west] = b.plan.operation!.traffic!.travel
  occupy(b, 5, u)
  assert.match(routeHint(b), /Car arrives/)
  occupy(b, east - 1 / hz, u)
  assert.equal(b.progress[0], 12)
  assert.equal(b.outcome, undefined)
  occupy(b, 1 / hz, u, enemy)
  assert.equal(b.leg, 2)
  assert.equal(b.fieldCalls.at(-1)?.cue, 'Missed')
  assert.equal(b.progress[0], 0)
  occupy(b, west - 5)
  occupy(b, 5, u)
  assert.equal(b.outcome, 'Secured')
})

test('major interceptions require both roadblocks and end on the first escape', () => {
  for (const miss of [1, 2, 0]) {
    const b = routed('Road interception')
    const u = b.allies[0]
    const [east, west] = b.plan.operation!.traffic!.travel
    occupy(b, 5, u)
    occupy(b, east, ...(miss === 1 ? [] : [u]))
    if (miss !== 1) {
      assert.equal(b.outcome, undefined)
      assert.equal(b.fieldCalls.at(-1)?.cue, 'NextCar')
      occupy(b, west - 5)
      occupy(b, 5 - (miss ? 1 / hz : 0), u)
      occupy(b, 1 / hz)
    }
    assert.equal(b.outcome, miss ? 'Timed out' : 'Secured')
    assert.equal(b.leg, miss || 2)
  }
})

test('a contested signal can be recorded only on air, and the last burst is a hard deadline', () => {
  for (const late of [false, true]) {
    const b = routed('Signal hunt', 0)
    const [u, , enemy] = b.units
    const { delay, gap, length } = b.plan.operation!.signal!
    occupy(b, 5, u)
    occupy(b, delay, u)
    assert.equal(b.progress[0], 0)
    assert.match(routeHint(b), /On air/)
    occupy(b, length, u, enemy)
    assert.ok(Math.abs(b.progress[0] - 8) < 1e-7)
    assert.match(routeHint(b), /Burst 2\/3 in/)
    occupy(b, gap, u)
    u.pinned = true
    occupy(b, length, u)
    u.pinned = false
    occupy(b, gap, u)
    assert.ok(Math.abs(b.progress[0] - 8) < 1e-7)
    assert.equal(b.fieldCalls.filter((c) => c.cue === 'Burst').length, 3)
    occupy(b, length - 4 + (late ? 1 / hz : 0))
    occupy(b, 4, u)
    assert.equal(b.outcome, late ? 'Timed out' : 'Secured')
  }
})

test('Playground surveys still reach every stop when a tree covers the first grid point', () => {
  for (const [map, site, tier, seed] of [
    [2, 2, 6, 29],
    [3, 1, 6, 100],
    [1, 3, 4, 125],
  ] as const) {
    const base = toPlan({ ...defaults(), map, seed })
    const p = fieldExercise(base, tier, site, 'Road interception')
    const b = new Battle(p)
    const stops = p.operation!.stops
    assert.equal(stops.length, 3)
    assert.ok(stops[0].x - radius - deploymentStrip(b).right >= 20)
    assert.ok(b.units.every((u) => b.paths.find(u, stops[0]).length))
    for (const [i, stop] of stops.entries()) {
      assert.ok(clear(b.boxes, stop, stop, 0, 0.55))
      if (i > 0) assert.ok(b.paths.find(stops[i - 1], stop).length)
    }
    assert.deepEqual(planOperation(JSON.parse(JSON.stringify(p))), p.operation)
  }
})

test('the Playground finds gaps between custom barricades that fall between survey rows', () => {
  const setup = defaults()
  setup.map = 3
  setup.seed = 7
  setup.placements = [2, 11, 20, 29, 38, 47, 56, 65].map((y) => ({ x: 5, y, shape: 'vertical' }))
  setup.placements.push({ x: 8, y: 68, shape: 'vertical' })
  const base = toPlan(setup)
  const p = fieldExercise(base, 1, 0, 'Road interception')
  const b = new Battle(p)
  assert.equal(terrainFor(p).boxes.length, terrainFor({ ...p, placements: [] }).boxes.length + 9)
  assert.ok(b.paths.find({ x: 0, y: 35 }, b.center).length)
  assert.equal(p.operation!.stops.length, 3)
  assert.ok(p.operation!.stops.slice(1).every((stop) => stop.landmark === 'Road'))
})

test('resolving a long standoff reaches the signed deadline from deployment or a paused save', () => {
  const setup = defaults()
  for (const squad of setup.teams) {
    squad.roster.length = 1
    squad.order = 'Hold'
  }
  const plan = fieldExercise(toPlan(setup, true), 6, 0, 'Road interception')
  const record = { plan, commands: [], tick: 0, rules: campaignRules }
  const b = new Battle(plan)
  assert.ok(b.duration > limit)
  const resolve = (battle: Battle) => {
    const frames = battle.remainingTicks
    for (let i = 0; i < frames && !battle.outcome; i++) tick(battle, record)
    assert.equal(battle.outcome, 'Timed out')
    assert.equal(battle.time, battle.duration)
    assert.equal(battle.remainingTicks, 0)
  }
  resolve(b)
  const resumed = resume({ ...record, tick: limit * hz }, false)
  assert.equal(resumed.outcome, undefined)
  assert.equal(resumed.remainingTicks, (b.duration - limit) * hz)
  resolve(resumed)
  assert.deepEqual(resumed.events, b.events)
})

test('Playground exercises use campaign routes and win conditions without altering classic scenarios', () => {
  const setup = defaults()
  setup.objective = 2
  const base = toPlan(setup)
  const standard = fieldExercise(base, 4, 1)
  assert.equal(standard.operation, undefined)
  assert.equal(standard.elimination, true)
  for (const task of routeAssignments) {
    const p = fieldExercise(base, 6, 1, task)
    assert.equal(p.elimination, false)
    assert.equal(p.mission.task, task)
    assert.equal(p.operation!.stops.length, 3)
    assert.deepEqual(p.operation, planOperation(p))
    const b = new Battle(p)
    assert.deepEqual(b.center, xy(p.operation!.stops[0]))
    assert.equal(b.duration, p.operation!.limit)
    assert.ok(b.units.every((u) => !u.reserve))
    b.finish('Timed out')
    assert.equal(b.playgroundResult, 'Red wins')
  }
  assert.equal(base.field, undefined)
  assert.equal(base.mission.task, undefined)
  const local = fieldExercise(base, 1, 2, 'Road interception')
  assert.equal(local.operation!.traffic!.twoCars, false)
  const fresh = fieldExercise(toPlan({ ...setup, seed: 3333 }), 1, 2, 'Road interception')
  assert.notDeepEqual(local.operation!.stops, fresh.operation!.stops)
  const classic = new Battle(standard)
  classic.finish('Timed out')
  assert.equal(classic.playgroundResult, 'Draw')
})

// Keep the original four victories as replay fixtures. Squad AI changes who
// reaches a checkpoint first, so also exercise live wins under current rules.
for (const [rules, cases] of [
  [
    '0.10.0',
    [
      [1, 4, 'Demolition raid'],
      [2, 7, 'Supply drop'],
      [1, 11, 'Signal hunt'],
      [1, 13, 'Road interception'],
    ],
  ],
  [
    campaignRules,
    [
      [1, 4, 'Demolition raid'],
      [1, 6, 'Supply drop'],
      [3, 12, 'Signal hunt'],
      [3, 11, 'Road interception'],
    ],
  ],
] as const) {
  test(`v${rules} opening squads win timed contracts and replay through the final checkpoint`, () => {
    for (const [seed, day, task] of cases) {
      const c = createCompany(seed)
      while (c.day < day) advance(c)
      const m = offers(c).find((m) => m.task === task && !m.level)!
      const p = campaignPlan(c, m, c.team, standing)
      const a = p.operation!.stops[0]
      p.field.positions = [
        { x: 15, y: a.y - 2 },
        { x: 15, y: a.y + 2 },
      ]
      const b = new Battle(p, rules)
      for (const [i, point] of p.field.positions.entries()) {
        assert.equal(placementError(b, point, p.field.positions.slice(0, i)), undefined, task)
      }
      while (!b.outcome && b.time < b.duration) b.step()
      assert.equal(b.outcome, 'Secured', task)
      assert.ok(b.war!.phases.length >= 2)
      const replay = resume(
        JSON.parse(JSON.stringify({ plan: p, rules, commands: [], tick: b.tick })),
        false,
      )
      assert.equal(replay.outcome, b.outcome)
      assert.deepEqual(replay.events, b.events)
      assert.deepEqual(replay.fieldCalls, b.fieldCalls)
      assert.deepEqual(replay.war!.phases, b.war!.phases)
    }
  })
}
