import test from 'node:test'
import assert from 'node:assert/strict'
import { clear, distance, objective, type Point } from '../src/arena'
import { campaignPlan, createCompany, offers } from '../src/campaign'
import { deploymentStrip, fillPositions, patrolSurvey, placementError } from '../src/deployment'
import { daylight, Environment, smokePosition } from '../src/environment'
import { floorView } from '../src/floors'
import { campaignRules, type Plan } from '../src/model'
import { defaults, fieldExercise, toPlan } from '../src/scenario'
import { onRoute } from '../src/siteTerrain'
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
  assert.ok(floorView(b, 'Ground', undefined, { squadView: true }).shown.every((u) => !u.side))
  assert.ok(floorView(b, 'Ground').shown.some((u) => u.side))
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

test('all sixteen expanded sites add traversable flanks and cover around the signed structures', () => {
  const base = contract()
  for (let map = 0; map < 4; map++) {
    for (const site of [0, 1, 2, 3] as const) {
      const mission = { ...base.mission, map, site }
      const old = { ...base, mission, field: fieldSpec(1986, map, 1, false, site, '0.22.0') }
      const local = { ...base, mission, field: fieldSpec(1986, map, 1, false, site) }
      const major = { ...local, field: { ...local.field, tier: 6 } }
      assert.equal(old.field.expanded, undefined)
      assert.ok(playable(local).area > playable(old).area * 1.7)
      assert.ok(playable(major).area > playable(local).area * 2)
      // An edge crate can sit outside the old patrol but inside the
      // full district. Compare against every previously visible structure.
      const original = terrainFor({ ...old, field: { ...old.field, tier: 6 } })
      const current = terrainFor(local)
      const far = terrainFor(major)
      const fixed = (s: typeof original) => s.boxes.filter((o) => o.kind !== 'tree')
      const retained = fixed(original)
      assert.deepEqual(fixed(current).slice(0, retained.length), retained)
      assert.deepEqual(fixed(current), fixed(far))
      assert.deepEqual(current.land, far.land)
      assert.deepEqual(current.banks, far.banks)
      assert.ok(far.boxes.length > current.boxes.length)
      const additions = fixed(current).slice(retained.length)
      assert.ok(additions.length >= 10)
      assert.ok(additions.every((o) => !onRoute(current.land!, o)))
      assert.ok(
        current.boxes.every(
          (o) =>
            playable(local).contains(o, 2) &&
            playable(local).contains({ x: o.x + o.w, y: o.y + o.d }, 2),
        ),
      )
      for (const road of current.land!.roads.slice(-2)) {
        assert.ok(road.path[0].x < 0 && road.path.at(-1)!.x > 100)
        for (let i = 1; i < road.path.length; i++) {
          assert.ok(clear(current.boxes, road.path[i - 1], road.path[i], 0, 0.55))
        }
      }
    }
  }
})

test('legacy plans and original layout keep their dimensions while new objectives reach the outskirts', () => {
  const base = toPlan({ ...defaults(), map: 2 }, true)
  const classic = fieldExercise(base, 6, 0, undefined, '0.22.0')
  assert.equal(playable(base).area, 100 * 70)
  assert.equal(playable(classic).area, 160 * 128)
  assert.equal(terrainFor(classic).land, undefined)
  for (const task of ['Convoy escort', 'Reconnaissance'] as const) {
    // The surveyed fields that follow are larger again.
    const wide = playable(fieldExercise(base, 6, 1, task))
    assert.equal(wide.area, 250 * 198)
    const plan = fieldExercise(base, 6, 1, task, '0.39.0')
    const bounds = playable(plan)
    assert.equal(bounds.area, 220 * 168)
    const stops = plan.operation!.stops
    const destination = stops.at(-1)!
    if (task === 'Reconnaissance') assert.ok(destination.x >= bounds.right - 42)
    else {
      assert.ok(destination.x <= (bounds.left + bounds.right) / 2 + 8)
      assert.ok(bounds.right - destination.x >= 36)
    }
    const b = new Battle(plan, '0.39.0')
    assert.ok(b.paths.find(stops.at(-2)!, destination).length)
    assert.equal(b.timed, false)
  }
})

test('an old sector keeps its open door and damaged roof on the expanded map', () => {
  const base = toPlan({ ...defaults(), map: 1 }, true)
  const old = fieldExercise(base, 1, 0, undefined, '0.22.0')
  const b = new Battle(old, '0.22.0')
  const door = b.boxes.find((o) => o.part === 'door')!
  b.environment!.open.push(door)
  const home = b.environment!.homes[1]
  home.shell![0].roof!.released.add(2)
  const sector = JSON.parse(JSON.stringify(saveSector(b)))
  const current = new Environment({ ...fieldExercise(base, 6), sector }, daylight)
  assert.deepEqual(current.open.map(xy), [xy(door)])
  assert.deepEqual(xy(current.homes[1]), xy(home))
  assert.ok(current.homes[1].shell![0].roof!.released.has(2))
})
