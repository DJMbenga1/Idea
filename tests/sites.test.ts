import assert from 'node:assert/strict'
import test from 'node:test'
import { clear, objective, elevation, type Box } from '../src/arena'
import { campaignPlan, createCompany, loadCompany, offers, settle, type Company } from '../src/campaign'
import { campaignRules, type Mission, type Plan } from '../src/model'
import { groundPoint, projectedRow } from '../src/groundProjection'
import { deploymentStrip, placementError } from '../src/deployment'
import { defaults, fieldExercise, toPlan } from '../src/scenario'
import { Battle, resume } from '../src/sim'
import { missionSite, siteKey, sites, type Site } from '../src/sites'
import { onRoute } from '../src/siteTerrain'
import { terrainFor } from '../src/terrain'

const orders = { start: 'Balanced', reserve: 0, route: 'Center' } as const
const draft = (c: Company, m: Mission) => campaignPlan(c, m, c.team, orders)
const structures = (boxes: Box[]) => boxes.filter((b) => b.kind !== 'tree')
const variants = [1, 2, 3] as const

test('campaign orders use every surveyed site in each district and do not reroll during review', () => {
  const c = createCompany(55)
  const found = sites.map(() => new Set<Site>())
  for (let day = 1; day <= 96; day++) {
    c.day = day
    const jobs = offers(c)
    assert.deepEqual(offers(c), jobs)
    for (const m of jobs) {
      assert.ok(sites[m.map][m.site])
      found[m.map].add(m.site)
      // Only the opening orders use the original, hand-made battlefields.
      assert.equal(m.site === 0, day === 1 && !m.level)
      assert.ok(m.site ? m.ground! >= 1 && m.ground! <= 4 : m.ground === undefined)
    }
  }
  assert.deepEqual(
    found.map((s) => s.size),
    [6, 5, 5, 6],
  )
  const m = offers(c)[0]
  for (const [task, preferred] of [
    ['Convoy escort', 1],
    ['Village defense', 2],
    ['Reconnaissance', 5],
  ] as const) {
    let matches = 0
    for (let seed = 1; seed <= 500; seed++)
      if (missionSite(c, { ...m, seed, task }) === preferred) matches++
    assert.ok(matches > 150, task + ' preferred site count ' + matches)
  }
})

test('regional layouts change with site and company but remain stable through growth and weather', () => {
  // Districts drawn before the surveys. Campaign orders now carry a ground number.
  for (const signed of offers(createCompany(72))) {
    const m = { ...signed, ground: undefined }
    const c = createCompany(72)
    const forms = new Set<string>()
    for (const site of variants) {
      const p = draft(c, { ...m, site })
      const small = terrainFor({ ...p, field: { ...p.field, tier: 1 } })
      const wide = terrainFor({
        ...p,
        conditions: { light: 'Night', weather: 'Fog' },
        field: { ...p.field, tier: 6 },
      })
      assert.deepEqual(small.banks, wide.banks)
      assert.deepEqual(small.land, wide.land)
      assert.deepEqual(structures(small.boxes), structures(wide.boxes))
      assert.notDeepEqual(small.land, terrainFor(draft(createCompany(73), { ...m, site })).land)
      assert.ok(small.boxes.every((o) => !onRoute(small.land!, o)))
      assert.ok(small.boxes.some((o) => o.shell))
      if (m.map === 0) assert.ok(small.land!.plots.length)
      if (m.map === 1) assert.equal(small.land!.rails.length, [0, 4, 2, 1][site])
      if (m.map === 1 && site === 3) assert.ok(small.boxes.some((o) => o.kind === 'masonry'))
      if (m.map === 2) {
        assert.ok(small.banks!.some((b) => b[4] > 2))
        const terrain = { map: m.map, site, banks: small.banks }
        for (let x = 0; x <= 100; x += 5)
          for (let y = 0; y <= 70; y += 2) {
            const row = y - elevation(terrain, x, y)
            assert.ok(Math.abs(groundPoint(terrain, x, row).y - y) < 0.1)
          }
      }
      if (m.map === 3) assert.ok(small.boxes.some((o) => o.kind === (site === 1 ? 'wood' : 'masonry')))
      forms.add(JSON.stringify(structures(small.boxes)))
    }
    assert.equal(forms.size, 3)
  }
})

test('Drava placement and flare clicks find the visible ground when ridges overlap', () => {
  for (const [seed, x, y] of [
    [2, -1, -10], // Alternating height estimates previously left the cursor five metres away.
    [16, 0, 83], // A second point behind this crest projects to the very same row.
    [15, -13, 96], // The southern deployment boundary slopes upwards.
    [5, 113, 82], // The east ridge is outside deployment but inside the flare map.
  ]) {
    const setup = { ...defaults(), map: 2, seed }
    const b = new Battle(fieldExercise(toPlan(setup, true), 6))
    const row = projectedRow(b.terrain, { x, y })
    const point = groundPoint(b.terrain, x, row, b.bounds)
    assert.ok(Math.abs(point.y - y) < 0.01)
    if (x <= deploymentStrip(b).right) assert.equal(placementError(b, point, []), undefined)
    for (const offset of [-0.1, 0.1]) {
      const nearby = groundPoint(b.terrain, x, row + offset, b.bounds)
      assert.ok(Math.abs(projectedRow(b.terrain, nearby) - row - offset) < 0.002)
    }
  }
})

test('every new site has open beacons, two-way access to both stops and reachable opposing starts', () => {
  for (const site of variants)
    for (const m of offers(createCompany(900 + site))) {
      const c = createCompany(900 + site)
      const p = draft(c, {
        ...m,
        site,
        ground: undefined,
        count: 12,
        rescue: false,
        task: 'Convoy escort',
        defend: true,
      })
      const b = new Battle(p, campaignRules)
      const label = sites[m.map][site][0]
      for (const x of [12, 20, 21, 22, 23, 24])
        for (const y of [24, 29, 32, 35, 37, 39, 43, 46]) {
          const point = { x, y }
          assert.ok(clear(b.boxes, point, point, 0, 0.55), label)
        }
      for (const stop of [objective(true), objective(false), { x: 50, y: 16 }, { x: 50, y: 54 }]) {
        for (const unit of b.units) assert.ok(b.paths.find(unit, stop).length, label)
      }
    }
})

function play(c: Company, p: Plan, outcome: 'Timed out' | 'Secured') {
  c.battle = { plan: p, rules: campaignRules, commands: [], tick: 0 }
  const b = new Battle(p, campaignRules)
  const door = b.boxes.find((o) => o.part === 'door')!
  b.environment!.open.push(door)
  b.finish(outcome)
  settle(c, b)
  return loadCompany(JSON.stringify(c))
}

test('linked orders keep their site and opened doors after a save, unrelated sites keep their own damage', () => {
  const c = createCompany(123)
  const m = { ...offers(c).find((m) => m.stage === 1)!, site: 2 as const }
  const p = draft(c, m)
  const saved = play(c, p, 'Secured')
  const [second] = offers(saved)
  assert.equal(second.site, m.site)
  assert.equal(second.ground, m.ground)
  const next = draft(saved, second)
  assert.equal(next.field.seed, p.field.seed)
  assert.equal(new Battle(next, campaignRules).environment!.open.length, 1)
  const other = draft(saved, { ...second, site: 1 })
  assert.notEqual(other.field.seed, p.field.seed)
  assert.equal(other.sector, undefined)
  assert.equal(other.ruins, undefined)
  assert.equal(new Battle(other, campaignRules).environment!.open.length, 0)
  assert.equal(siteKey({ ...m, site: undefined }), m.map)
  assert.equal(terrainFor({ ...p, field: undefined }).land, undefined)
})

test('road clearance returns to the actual blocked site and saved missions reconstruct the survey', () => {
  const c = createCompany(667)
  const m = { ...offers(c).find((m) => m.map === 0)!, site: 3 as const }
  const p = draft(c, m)
  const saved = play(c, p, 'Timed out')
  const job = offers(saved).find((v) => v.map === m.map)!
  assert.ok(job.front?.closedThrough)
  assert.equal(job.site, 3)
  assert.equal(job.ground, m.ground)
  const fresh = missionSite(saved, { ...job, front: undefined, task: 'Village defense' })
  assert.notEqual(fresh, 3)
  const original = new Battle(p, campaignRules)
  for (let i = 0; i < 45; i++) original.step()
  const replay = resume(
    JSON.parse(JSON.stringify({ plan: p, rules: campaignRules, tick: 45, commands: [] })),
    false,
  )
  assert.deepEqual(replay.environment!.land, original.environment!.land)
  assert.deepEqual(
    replay.units.map(({ x, y }) => [x, y]),
    original.units.map(({ x, y }) => [x, y]),
  )
})
