import test from 'node:test'
import assert from 'node:assert/strict'
import { openYard } from '../src/annals'
import { clear, distance, Paths, radius, type Point } from '../src/arena'
import { advance, campaignPlan, createCompany, offers } from '../src/campaign'
import { deploymentStrip, patrolSurvey, placementError } from '../src/deployment'
import { aftermath, clearanceTeam } from '../src/frontline'
import { decide } from '../src/judgment'
import {
  circleBrief,
  circleRole,
  fairCircles,
  planOperation,
  routeAssignments,
  type Operation,
} from '../src/missionRoute'
import { campaignRules, soldier, type Mission } from '../src/model'
import { orders, updateObjective } from '../src/operations'
import {
  accessBlocked,
  currentStop,
  deadlineWarning,
  inObjective,
  routeHint,
  routeProgress,
  shortcutAvailable,
} from '../src/routeBattle'
import { defaults, fieldExercise, toPlan } from '../src/scenario'
import { saveSector } from '../src/sector'
import { hearWord } from '../src/posts'
import { Battle, hz, limit, resume, tick, type Unit } from '../src/sim'
import { onRoute } from '../src/siteTerrain'
import { terrainFor } from '../src/terrain'
import { fieldImpact } from '../src/world'
import signedPatrols from './signedPatrols.json' with { type: 'json' }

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

// Long enough for word of the next stage to have reached every guard.
function told(b: Battle) {
  b.tick += 30 * hz
  hearWord(b)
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
      for (const u of b.units) assert.ok(clear(b.boxes, u.goal, b.center, 0, 0.42))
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

test('new routes keep defence circles off the patrol edge and assault circles out of spawn', () => {
  const types = (Object.keys(orders) as (keyof typeof orders)[]).filter((t) => t !== 'Search and rescue')
  for (const task of types) {
    for (const map of [0, 3]) {
      const p = draft(task, { map, site: 1, level: 2 }, 90 + map)
      const b = new Battle(p)
      assert.equal(p.operation!.revision, 4)
      assert.ok(fairCircles(p.operation!.revision))
      const role = circleRole(p)
      assert.equal(role, orders[task].defend ? 'defend' : 'attack')
      const mid = (b.bounds.left + b.bounds.right) / 2
      assert.ok(Math.abs(p.operation!.stops[0].x - mid) <= 16)
      for (const stop of p.operation!.stops) {
        const east = b.bounds.right - stop.x
        if (role === 'defend') {
          assert.ok(stop.x <= mid + 8, task + ' defence circle drifted east')
          assert.ok(east >= 36, task + ' defence circle sits by the patrol')
          assert.ok(patrolSurvey(b, 2).every((v) => distance(v, stop) >= 26))
        } else if (stop.work !== 'extract' && stop.work !== 'deliver') {
          assert.ok(east >= 18, task + ' assault circle sits on the spawn strip')
        }
      }
    }
  }
})

test('circle briefings name the contest, defence and assault rules', () => {
  const c = createCompany(1)
  const capture = campaignPlan(
    c,
    offers(c).find((m) => !m.task && !m.defend)!,
    c.team,
    standing,
  )
  assert.equal(circleRole(capture), 'contest')
  assert.equal(circleBrief(capture), 'Hold the middle circle alone, or defeat the other team.')
  const defence = draft('Facility protection')
  assert.equal(circleBrief(defence), 'Hold each circle. The patrol wins after 12s alone.')
  const assault = draft('Reconnaissance')
  assert.equal(
    circleBrief(assault),
    'The patrol holds the circles. Clear each stop. They win by stopping the squad.',
  )
})

test('an assault patrol holding a circle does not take the mission, while defence still falls', () => {
  const assault = routed('Reconnaissance')
  occupy(
    assault,
    12,
    assault.units.find((u) => u.side)!,
  )
  assert.equal(assault.outcome, undefined)
  const defence = routed('Facility protection')
  occupy(
    defence,
    12,
    defence.units.find((u) => u.side)!,
  )
  assert.equal(defence.outcome, 'Defeated')
  const signed = draft('Reconnaissance')
  signed.operation!.revision = 3
  const old = new Battle(signed)
  occupy(
    old,
    12,
    old.units.find((u) => u.side)!,
  )
  assert.equal(old.outcome, 'Defeated')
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
    b.tick = b.plan.operation!.limit * hz - 1
    b.step()
    assert.equal(b.outcome, undefined)
  }
})

test('an early checkpoint opens the shortcut, a late one forces the diversion and reserves respond', () => {
  for (const late of [true, false]) {
    const b = routed('Convoy escort', 1)
    const { stops, bypassBy } = b.plan.operation!
    const snapshot = structuredClone(b.plan.operation)
    const end = bypassBy! + (late ? 1 / hz : 0)
    b.tick = Math.round((end - stops[0].seconds) * hz)
    assert.equal(shortcutAvailable(b), !late)
    assert.match(routeHint(b), late ? /Next B/ : /Skip B/)
    b.war!.command(b, 1 / hz)
    assert.ok(b.units.at(-1)!.reserve)
    occupy(b, stops[0].seconds - 1 / hz, b.units[0])
    assert.equal(shortcutAvailable(b), !late)
    assert.match(routeHint(b), late ? /Next B/ : /Finish A in 1s/)
    occupy(b, 1 / hz, b.units[0])
    assert.equal(shortcutAvailable(b), false)
    assert.equal(b.leg, late ? 1 : 2)
    assert.deepEqual(b.center, xy(stops[b.leg]))
    assert.ok(b.allies.every((u) => !u.reserve && distance(u.goal, b.center) < radius))
    // The patrol hears of it later, and its reserve is sent for after that.
    const tick = b.tick
    told(b)
    assert.ok(b.units.every((u) => u.reserve || distance(u.goal, b.center) < radius))
    assert.ok(b.war!.reliefAt! > tick / hz)
    b.tick = tick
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

test('a soldier in a sealed room cannot collect film, load buses or arm charges through the wall', () => {
  for (const task of ['Recovery', 'Evacuation', 'Demolition raid'] as const) {
    const p = draft(task, { level: 0, count: 2 })
    p.start = 'Hold'
    const b = new Battle(p)
    const u = b.allies[0]
    for (const other of b.units) if (other !== u) other.down = true
    const room = task === 'Recovery' ? { x: 53.5, y: 48.5 } : { x: 43, y: 18.5 }
    Object.assign(u, room)
    assert.ok(distance(u, b.center) < radius)
    assert.ok(b.paths.find(u, b.center).some((q) => distance(q, b.center) > radius))
    assert.ok(accessBlocked(b))
    const seconds = currentStop(b).seconds
    for (let i = 0; i < seconds * hz; i++) b.step()
    assert.equal(u.travel, 0)
    assert.equal(b.leg, 0)
    assert.deepEqual(b.progress, [0, 0])
    assert.equal(b.war!.current.alone[0], 0)
    assert.equal(b.carrier, undefined)
    assert.equal(b.raiders, undefined)
    Object.assign(u, b.center)
    assert.equal(accessBlocked(b), false)
    for (let i = 0; i < seconds * hz; i++) b.step()
    assert.ok(b.leg > 0)
  }
})

test('operators taking refuge cannot secure a checkpoint until they regroup', () => {
  for (const kind of ['Broken', 'Fleeing'] as const) {
    const b = routed('Evacuation')
    const u = b.allies[0]
    for (const other of b.units) if (other !== u) other.down = true
    Object.assign(u, b.center)
    u.human.response = { kind, at: 0, until: 2 / hz, detail: 'Under fire' }
    b.step()
    assert.ok(inObjective(b, u))
    assert.equal(b.progress[0], 0)
    assert.equal(b.war!.current.alone[0], 0)
    b.step()
    assert.ok(b.progress[0] > 0)
    assert.equal(b.war!.current.alone[0], 1 / hz)
  }
})

test('only an accessible patrol contests a checkpoint and only an accessible operator can clear a road', () => {
  const b = new Battle(
    draft('Evacuation', {
      level: 0,
      count: 2,
      front: {
        day: 1,
        posture: 'Patrolling',
        reliefAt: 14,
        reason: 'Recent fighting',
        closedThrough: 4,
      },
    }),
  )
  const [u, , enemy] = b.units
  const room = { x: 43, y: 18.5 }
  Object.assign(u, room)
  assert.equal(clearanceTeam(b), undefined)
  Object.assign(u, b.center)
  assert.equal(clearanceTeam(b), u)
  Object.assign(enemy, room)
  b.step()
  assert.equal(b.war!.current.contested, 0)
  assert.ok(b.progress[0] > 0)
  Object.assign(enemy, { x: b.center.x + 1, y: b.center.y })
  b.step()
  assert.equal(b.war!.current.contested, 1 / hz)
  assert.equal(b.progress[0], 0)
})

test('checkpoint access follows short detours when a door opens or the terrain changes', () => {
  const b = routed('Recovery')
  const u = b.allies[0]
  b.center = { x: 50, y: 35 }
  Object.assign(u, { x: 56, y: 35 })
  // A crate blocks the direct path. The only short detour runs through the door.
  b.boxes = [
    { kind: 'wood', x: 51.5, y: 34, w: 1, d: 2, h: 1 },
    { kind: 'house', part: 'wall', x: 54, y: 25, w: 0.4, d: 7, h: 3 },
    { kind: 'house', part: 'wall', x: 54, y: 35, w: 0.4, d: 10, h: 3 },
    { kind: 'wood', part: 'door', x: 54, y: 32, w: 0.4, d: 3, h: 2.35 },
  ]
  b.paths = new Paths(b.boxes)
  assert.equal(inObjective(b, u), false)
  b.boxes.pop()
  assert.ok(!clear(b.boxes, u, b.center, 0.1))
  assert.equal(inObjective(b, u), true)
  u.x = 58.9
  assert.equal(inObjective(b, u), false)
  u.x = 56
  b.boxes[2].y = 32
  b.paths = new Paths(b.boxes)
  assert.equal(inObjective(b, u), false)
  b.boxes[2].y = 35
  b.paths = new Paths(b.boxes)
  assert.equal(inObjective(b, u), true)
  b.center = { x: 52, y: 42 }
  assert.ok(distance(u, b.center) < radius)
  assert.equal(inObjective(b, u), false)
})

test('signed checkpoints from previous releases retain circular control behind a wall', () => {
  const p = draft('Recovery', { level: 0, count: 2 })
  for (const revision of [undefined, 2] as const) {
    p.operation!.revision = revision
    const b = new Battle(p)
    const u = b.allies[0]
    Object.assign(u, { x: 53.5, y: 48.5 })
    assert.equal(accessBlocked(b), false)
    assert.equal(inObjective(b, u), true)
    b.step()
    assert.ok(b.progress[0] > 0)
  }
})

test('a dropped case needs a clear reach and every new recovery gets its own station call', () => {
  const plan = draft('Recovery')
  plan.team.push(soldier(2))
  const b = new Battle(plan)
  const [first, second, third] = b.allies
  Object.assign(first, b.center)
  occupy(b, 5, first)
  first.down = true
  occupy(b, 1)
  const { x, y } = b.center
  Object.assign(second, { x: x - 2, y })
  b.boxes.push({ kind: 'house', part: 'wall', x: x - 1.2, y: y - 2, w: 0.4, d: 4, h: 3 })
  assert.match(routeHint(b), /blocked/)
  occupy(b, 3, second)
  assert.equal(b.carrier, undefined)
  assert.equal(b.progress[0], 0)
  Object.assign(second, b.center)
  occupy(b, 3, second)
  assert.equal(b.carrier, second)
  Object.assign(second, b.center)
  occupy(b, 1, second)
  second.down = true
  occupy(b, 1)
  Object.assign(third, b.center)
  occupy(b, 1, third)
  occupy(b, 1)
  occupy(b, 3, third)
  assert.equal(b.carrier, third)
  occupy(b, 1, third)
  const stations = b.fieldCalls.filter((call) => call.cue === 'Securing')
  assert.deepEqual(
    stations.map((call) => call.zone),
    ['A', 'F', 'B', 'F', 'B'],
  )
  assert.notDeepEqual(stations[1].target, stations[3].target)
})

test('Advance still reaches the handoff after the last round, even if the carrier falls', () => {
  for (const drop of [false, true]) {
    const b = new Battle(draft('Recovery', { level: 0, count: 2 }))
    const [carrier, mate] = b.allies
    for (const u of b.units) {
      if (u.side) u.down = true
      else {
        u.chamber = undefined
        u.inserted!.rounds = 0
        u.spares = []
      }
    }
    Object.assign(carrier, b.center)
    Object.assign(mate, { x: b.center.x - 4, y: b.center.y })
    occupy(b, 5, carrier)
    assert.equal(b.carrier, carrier)
    assert.ok(b.center.x < carrier.x)
    if (drop) carrier.down = true
    b.order = 'Hold'
    for (let i = 0; i < 2 * hz; i++) b.step()
    assert.ok(b.allies.every((u) => !u.travel))
    assert.equal(!!b.droppedFilm, drop)
    assert.ok(b.command('Advance'))
    while (!b.outcome && b.time < 300) b.step()
    assert.equal(b.outcome, 'Secured')
    assert.equal(b.carrier, drop ? mate : carrier)
    assert.ok(b.allies.every((u) => !u.shots && !u.ammo && !u.mag))
  }
})

test('an empty weapon still stops an advance under fire and on previously signed routes', () => {
  const p = draft('VIP protection')
  for (const archived of [false, true]) {
    if (archived) delete p.operation!.revision
    const b = new Battle(p)
    const [leader] = b.allies
    leader.chamber = undefined
    leader.inserted!.rounds = 0
    leader.spares = []
    leader.lastThreat = b.time
    decide(b, leader, false)
    assert.ok(!leader.advancing)
    b.tick += 4 * hz
    decide(b, leader, false)
    assert.equal(leader.advancing, !archived)
  }
})

test('a raid squad rounds the wall and reaches transport before extraction expires', () => {
  const b = new Battle(draft('Demolition raid', { level: 0, count: 2 }, 12))
  for (const u of b.units) if (u.side) u.down = true
  while (!b.outcome && b.time < 300) b.step()
  assert.equal(b.outcome, 'Secured')
  assert.ok(b.raiders?.some((u) => distance(u, b.center) <= radius))
  assert.ok(b.time <= b.extractBy!)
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

test('checkpoint defenders avoid positions isolated from the bus by a wall', () => {
  const b = new Battle(draft('Evacuation', {}, 1339))
  const stop = b.plan.operation!.stops[1]
  const guard = b.units.find((u) => u.side)!
  const slot = [
    { x: stop.x + 3, y: stop.y - 4 },
    { x: stop.x + 3, y: stop.y + 4 },
    { x: stop.x - 3, y: stop.y - 4 },
    { x: stop.x - 3, y: stop.y + 4 },
    { x: stop.x + 4, y: stop.y },
    { x: stop.x - 4, y: stop.y },
  ].find(
    (p) => b.bounds.contains(p, 1) && clear(b.boxes, p, p, 0, 0.45) && clear(b.boxes, p, stop, 0, 0.45),
  )
  assert.ok(slot)
  // The slot itself is open, but the wall cuts it off from the bus.
  b.boxes.push({
    kind: 'masonry',
    x: (stop.x + slot.x) / 2 - 0.3,
    y: Math.min(stop.y, slot.y) - 0.4,
    w: 0.6,
    d: Math.abs(slot.y - stop.y) + 0.8,
    h: 2.5,
  })
  if (Math.abs(slot.y - stop.y) < 1)
    Object.assign(b.boxes.at(-1)!, {
      x: Math.min(stop.x, slot.x) - 0.4,
      y: stop.y - 0.3,
      w: Math.abs(slot.x - stop.x) + 0.8,
      d: 0.6,
    })
  assert.ok(clear(b.boxes, slot, slot, 0, 0.45))
  assert.ok(!clear(b.boxes, slot, stop, 0, 0.45))
  occupy(b, 7, b.allies[0])
  assert.deepEqual(b.center, xy(stop))
  assert.notDeepEqual(guard.goal, slot)
  told(b)
  assert.ok(b.units.every((u) => clear(b.boxes, u.goal, b.center, 0, 0.45)))
})

test('starting a countdown between whole seconds agrees with the radio and never adds a second', () => {
  const b = routed('Supply drop')
  b.tick = 3
  occupy(b, 10, b.allies[0])
  const flight = b.plan.operation!.flightSeconds!
  assert.equal(routeHint(b), 'Cargo lands in ' + flight + 's')
  occupy(b, flight - 1 / hz)
  assert.equal(routeHint(b), 'Cargo lands in 1s')
  occupy(b, 1 / hz)
  assert.match(routeHint(b), /Cargo down/)

  const d = routed('Demolition raid', 0)
  d.tick = 13 * hz + 1
  occupy(d, 8, d.allies[0])
  const ride = d.plan.operation!.extractionSeconds!
  assert.ok(routeHint(d).endsWith('Transport leaves in ' + ride + 's'))
  assert.ok(d.events.some((e) => e.text === 'Transport leaving in ' + ride + 's'))
  occupy(d, ride - 4)
  occupy(d, 4, d.allies[0])
  assert.equal(d.outcome, 'Secured')
})

test('neither squad is shown at full progress a tick before finishing a checkpoint', () => {
  const b = routed('Evacuation')
  const u = b.allies[0]
  occupy(b, 7 - 1 / hz, u)
  assert.equal(routeProgress(b, 0), '6.9')
  occupy(b, 1 / hz)
  assert.equal(routeProgress(b, 0), '0.0')
  const enemy = b.units.find((v) => v.side)!
  occupy(b, 12 - 1 / hz, enemy)
  assert.equal(routeProgress(b, 1), '11.9')
  occupy(b, 1 / hz, enemy)
  assert.equal(routeProgress(b, 1), '12.0')
  assert.equal(b.outcome, 'Defeated')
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

test('a late start preserves cargo delivery and gives raiders their full extraction window', () => {
  const drop = routed('Supply drop')
  drop.tick = (drop.plan.operation!.limit + 60) * hz
  occupy(drop, 10, drop.allies[0])
  assert.equal(deadlineWarning(drop), undefined)
  occupy(drop, drop.plan.operation!.flightSeconds! + 7, drop.allies[0])
  assert.equal(drop.outcome, 'Secured')

  const raid = routed('Demolition raid', 0)
  raid.tick = (raid.plan.operation!.limit + 60) * hz
  occupy(raid, 8, raid.allies[0])
  const window = raid.plan.operation!.extractionSeconds!
  assert.equal(raid.extractBy, raid.time + window)
  occupy(raid, window)
  assert.equal(raid.outcome, 'Timed out')
})

test('cargo and transport warnings allow a hold that finishes on the last tick', () => {
  for (const late of [false, true]) {
    const b = new Battle(draft('Supply drop'), '0.21.0')
    const flight = b.plan.operation!.flightSeconds!
    b.tick = (b.duration - 10 - flight - 7) * hz + Number(late)
    occupy(b, 10, b.allies[0])
    assert.equal(!!deadlineWarning(b), late)
    assert.match(routeHint(b), /Cargo lands/)
    occupy(b, flight + 7, b.allies[0])
    assert.equal(b.outcome, late ? 'Timed out' : 'Secured')
    assert.equal(deadlineWarning(b), undefined)

    const d = routed('Demolition raid', 0)
    occupy(d, 8, d.allies[0])
    occupy(d, d.plan.operation!.extractionSeconds! - 4 + Number(late) / hz)
    assert.equal(!!deadlineWarning(d), late)
    occupy(d, 4, d.allies[0])
    assert.equal(d.outcome, late ? 'Timed out' : 'Secured')
  }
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
  assert.equal(routeProgress(b, 0), '5.0')
  assert.equal(b.outcome, undefined)
  occupy(b, 1 / hz, u, enemy)
  assert.equal(b.leg, 2)
  assert.equal(b.fieldCalls.at(-1)?.cue, 'Missed')
  assert.equal(b.progress[0], 0)
  occupy(b, west - 5)
  occupy(b, 5, u)
  assert.equal(b.outcome, 'Secured')
})

test('a missed hold only redirects to C when a second chance is still possible', () => {
  for (const level of [0, 2]) {
    const b = routed('Road interception', level)
    const [east, west] = b.plan.operation!.traffic!.travel
    occupy(b, 5, b.allies[0])
    occupy(b, east - 5)
    assert.equal(deadlineWarning(b), undefined)
    occupy(b, 1 / hz)
    assert.match(deadlineWarning(b)!, level ? /Too late to stop/ : /Move to C/)
    occupy(b, 5 - 1 / hz)
    assert.equal(deadlineWarning(b), undefined)
    assert.equal(b.outcome, level ? 'Timed out' : undefined)
    if (!level) {
      occupy(b, west, b.allies[0])
      assert.equal(b.outcome, 'Secured')
    }

    const late = new Battle(draft('Road interception', { level }), '0.21.0')
    late.tick = (late.duration - 5 - east - (level ? west : 0)) * hz + 1
    occupy(late, 5, late.allies[0])
    assert.match(deadlineWarning(late)!, /after mission ends/)
  }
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
    assert.equal(!!deadlineWarning(b), late)
    occupy(b, 4, u)
    assert.equal(b.outcome, late ? 'Timed out' : 'Secured')
  }
})

test('the recording warning excludes quiet gaps and broadcasts past the mission limit', () => {
  const b = new Battle(draft('Signal hunt', { level: 0 }), '0.21.0')
  const { delay, gap, length } = b.plan.operation!.signal!
  b.tick = (b.duration - 5 - delay - length - gap - 4) * hz
  occupy(b, 5, b.allies[0])
  assert.equal(deadlineWarning(b), undefined)
  occupy(b, delay + 1 / hz)
  assert.match(deadlineWarning(b)!, /airtime/)
  assert.match(routeHint(b), /On air/)
  occupy(b, b.duration - b.time, b.allies[0])
  assert.equal(b.outcome, 'Timed out')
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
  setup.seed = 22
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

test('v0.21.0 replay of a long standoff reaches the signed deadline from deployment or a paused save', () => {
  const setup = defaults()
  for (const squad of setup.teams) {
    squad.roster.length = 1
    squad.order = 'Hold'
  }
  const plan = fieldExercise(toPlan(setup, true), 6, 0, 'Road interception')
  const record = { plan, commands: [], tick: 0, rules: '0.21.0' as const }
  const b = new Battle(plan, record.rules)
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
    assert.equal(b.timed, false)
    assert.equal(new Battle(p, '0.21.0').duration, p.operation!.limit)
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

// Keep the original victories and mixed patrol recordings as replay fixtures.
// Squad AI changes who arrives first, so also test live wins under current rules.
const patrolWins = [
  [1, 4, 'Demolition raid'],
  [1, 6, 'Supply drop'],
  [2, 12, 'Signal hunt'],
  [3, 11, 'Road interception'],
] as const
for (const [rules, cases] of [
  [
    '0.10.0',
    [
      [1, 4, 'Demolition raid'],
      [2, 7, 'Supply drop'],
      [3, 12, 'Signal hunt'],
      [5, 8, 'Road interception'],
    ],
  ],
  ['0.12.2', patrolWins],
  [
    '0.26.0',
    [
      [1, 4, 'Demolition raid'],
      [2, 7, 'Supply drop'],
      [2, 12, 'Signal hunt'],
      [3, 11, 'Road interception'],
    ],
  ],
  [
    '0.40.0',
    [
      [1, 4, 'Demolition raid'],
      [2, 10, 'Supply drop'],
      [8, 13, 'Signal hunt'],
      [3, 11, 'Road interception'],
    ],
  ],
  [
    campaignRules,
    [
      [1, 4, 'Demolition raid'],
      [4, 5, 'Supply drop'],
      [15, 8, 'Signal hunt'],
      [2, 11, 'Road interception'],
    ],
  ],
] as const) {
  test(`v${rules} opening squads win timed contracts and replay through the final checkpoint`, () => {
    for (const [seed, day, task] of cases) {
      const c = createCompany(seed)
      // These wins were recorded before the annals. Keep the evenings they grew from.
      openYard(c).still = true
      while (c.day < day) advance(c)
      // These orders were signed on the calendar before 0.40.0, on ground without a survey.
      // Contracts with no signed copy come from today's register instead. On the older route the
      // patrol takes the landing zone before the squad can walk there, and careful men no
      // longer reach the old station before it signs off.
      const today = !(`${seed}/${day}` in signedPatrols)
      const m = today
        ? offers(c).find((o) => o.task === task && !o.level)!
        : (signedPatrols[`${seed}/${day}` as keyof typeof signedPatrols] as Mission)
      assert.equal(m.task, task)
      const p = campaignPlan(c, m, c.team, standing, rules)
      if (rules === '0.10.0') delete p.operation!.revision
      const a = p.operation!.stops[0]
      p.field.positions = [
        { x: 15, y: a.y - 2 },
        { x: 15, y: a.y + 2 },
      ]
      const b = new Battle(p, rules)
      for (const [i, point] of p.field.positions.entries()) {
        assert.equal(placementError(b, point, p.field.positions.slice(0, i)), undefined, task)
      }
      while (!b.outcome && b.time < 300) b.step()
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
