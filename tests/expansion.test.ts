import test from 'node:test'
import assert from 'node:assert/strict'
import { clear, distance, objective, type Point } from '../src/arena'
import { campaignPlan, createCompany, offers } from '../src/campaign'
import { deploymentStrip, fillPositions, patrolSurvey, placementError } from '../src/deployment'
import { smokePosition } from '../src/environment'
import { floorView } from '../src/floors'
import { campaignRules, type Plan } from '../src/model'
import { saveSector } from '../src/sector'
import { Battle, resume } from '../src/sim'
import { fieldSpec, missionTier, playable, terrainFor } from '../src/terrain'

function contract(map = 0, seed = 1986, rep = 0): Plan {
  const c = createCompany(seed)
  c.rep = rep
  return campaignPlan(
    c,
    offers(c).find((m) => m.map === map)!,
    c.team,
    { reserve: 0, route: 'Center', start: 'Balanced' },
  )
}
const xy = ({ x, y }: Point) => ({ x, y })

test('district, task, risk and company progress determine field size, independent of squad and weather', () => {
  const plan = contract()
  const m = { ...plan.mission, level: 0 }
  assert.equal(missionTier(m, 0), 1)
  assert.ok(missionTier({ ...m, level: 2 }, 0) > missionTier(m, 0))
  assert.ok(
    missionTier({ ...m, level: 1, stage: 2 }, 30) > missionTier({ ...m, level: 1, stage: 1 }, 30),
  )
  assert.ok(missionTier({ ...m, level: 2 }, 120) > missionTier({ ...m, level: 2 }, 0))
  const large = playable(contract(2, 1986, 120))
  assert.ok(large.area > 2 * playable(plan).area)
  assert.ok(large.zoom < playable(plan).zoom && playable(plan).zoom < 1)
  const sizes = [0, 1, 2, 3].map((map) => playable({ ...plan, mission: { ...m, map } }).area)
  assert.equal(new Set(sizes).size, 4)
})

test('a sector keeps its buildings, damage keys and relief when a later contract changes the boundary', () => {
  const small = contract(0)
  const original = terrainFor(small)
  const wide = terrainFor({ ...small, field: { ...small.field!, tier: 6 } })
  assert.deepEqual(wide.banks, original.banks)
  assert.deepEqual(
    wide.boxes.filter((o) => o.kind !== 'tree'),
    original.boxes.filter((o) => o.kind !== 'tree'),
  )
  assert.notDeepEqual(terrainFor(contract(0, 1987)), original)
  const b = new Battle(small, campaignRules)
  assert.equal(saveSector(b).inherited, false)
  const old = new Battle({ ...small, field: undefined }, campaignRules)
  assert.equal(saveSector(old).inherited, true)
  const migrated = terrainFor({ ...small, field: { ...small.field!, inherited: true } })
  const legacy = terrainFor({ ...small, field: undefined })
  assert.deepEqual(migrated.boxes.slice(0, legacy.boxes.length), legacy.boxes)
  assert.equal(old.bounds.area, 7000)
  assert.equal(old.leader!.x, 7)
})

test('seeded layouts have reachable starts and spaced patrols at all four sites', () => {
  for (const map of [0, 1, 2, 3]) {
    for (const tier of [1, 3, 6]) {
      const seed = 817 * map + 97 * tier
      const plan = contract(map, seed)
      plan.field = fieldSpec(seed, map, tier)
      plan.mission = { ...plan.mission, count: 14, rescue: false }
      const b = new Battle(plan, campaignRules)
      for (const u of b.units) {
        assert.ok(b.bounds.contains(u))
        assert.ok(clear(b.boxes, u, u, 0, 0.42))
        for (const defend of [false, true])
          assert.ok(
            b.paths.find(u, objective(defend)).length,
            'No path from ' + JSON.stringify(xy(u)) + ' on map ' + map + ' at tier ' + tier,
          )
      }
      const contacts = patrolSurvey(b, 2)
      assert.equal(contacts.length, 11)
      assert.ok(Math.max(...contacts.map((p) => p.y)) - Math.min(...contacts.map((p) => p.y)) > 25)
      for (const [i, p] of contacts.entries()) {
        assert.ok(p.x > 50)
        assert.ok(contacts.slice(i + 1).every((q) => distance(p, q) >= 5))
      }
    }
  }
})

test('manual placements survive a save and replay without changing enemy starts or consuming reserves', () => {
  const plan = contract(2)
  plan.reserve = 1
  const draft = new Battle(plan, campaignRules)
  const { left, top } = deploymentStrip(draft)
  const p = { x: left + 1, y: top + 2 }
  assert.equal(placementError(draft, p, []), undefined)
  assert.ok(placementError(draft, p, [p]))
  assert.ok(placementError(draft, { x: 50, y: 35 }, []))
  assert.ok(placementError(draft, { x: NaN, y: 40 }, []))
  plan.field!.positions = [p]
  const b = new Battle(plan, campaignRules)
  assert.deepEqual(xy(b.leader!), p)
  assert.equal(b.allies[1].reserve, true)
  assert.deepEqual(patrolSurvey(b, 2), patrolSurvey(draft, 2))
  const saved = JSON.parse(JSON.stringify({ plan, rules: campaignRules, tick: 90, commands: [] }))
  for (let i = 0; i < saved.tick; i++) b.step()
  const restored = resume(saved, false)
  assert.deepEqual(restored.units.map(xy), b.units.map(xy))
  assert.deepEqual(restored.events, b.events)
})

test('auto-fill respects hand placement and can move an operator out of an occupied slot', () => {
  const b = new Battle(contract(), campaignRules)
  const occupied = xy(b.allies[1])
  const filled = fillPositions(b, [occupied, undefined])
  assert.deepEqual(filled[0], occupied)
  assert.ok(filled[1] && distance(filled[1], occupied) >= 2)
  assert.equal(placementError(b, filled[1], [occupied]), undefined)
})

test('survey precision improves without sharing patrol coordinates with live observers', () => {
  const b = new Battle(contract(1), campaignRules)
  const exact = patrolSurvey(b, 2)
  const areas = patrolSurvey(b, 1)
  assert.deepEqual(patrolSurvey(b, 0), [])
  assert.ok(
    areas.length &&
      exact.every((p) => areas.some((q) => Math.abs(p.x - q.x) <= 10 && Math.abs(p.y - q.y) <= 10)),
  )
  assert.deepEqual(exact, b.units.filter((u) => u.side && !u.reserve).map(xy))
  assert.ok(floorView(b, 'Auto', undefined, undefined, true).shown.every((u) => !u.side))
  assert.ok(floorView(b, 'Auto').shown.some((u) => u.side))
  const rerolled = structuredClone(b.plan)
  rerolled.mission.seed += 123
  assert.notDeepEqual(patrolSurvey(new Battle(rerolled, campaignRules), 2), exact)
})

test('the extended margins accept flare orders, smoke and moving soldiers', () => {
  const plan = contract(3)
  plan.conditions = { light: 'Night', weather: 'Clear' }
  plan.field = fieldSpec(342, 3, 6)
  const p = { x: -22, y: -13 }
  plan.field.positions = [p, { x: -22, y: -9 }]
  const b = new Battle(plan, campaignRules)
  const env = b.environment!
  env.emit(p, 1)
  const [key] = env.smoke.keys()
  assert.deepEqual(xy(smokePosition(key, false, b.bounds)), { x: -21.5, y: -12.5 })
  assert.ok(env.smokeAt(p))
  assert.ok(!b.launchFlare(b.bounds.left - 1, 0))
  assert.ok(b.launchFlare(p.x, p.y))
  for (let i = 0; i < 90; i++) b.step()
  assert.ok(distance(b.leader!, p) > 0.1)
})
