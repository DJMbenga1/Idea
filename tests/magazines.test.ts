import { loadKg } from '../src/handling'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createCompany, loadCompany, offers, settle } from '../src/campaign'
import { addAsset, issued, toggleIssue, outfitted } from '../src/logistics'
import { shareMagazine, beginReload, advanceReload, cycle } from '../src/feed'
import { campaignRules, type Plan } from '../src/model'
import { Battle, resume } from '../src/sim'

test('the 7.62 RPK and AKM retain both sizes of box but refuse the M14 magazine', () => {
  const c = createCompany(7)
  const long = addAsset(c, 'Magazine', 'Test', 3, undefined, 100, 40)
  const foreign = addAsset(c, 'Magazine', 'Test', 2, undefined, 100, 20)
  const gun = addAsset(c, 'Weapon', 'Test', 3)
  toggleIssue(c, 0, long.id)
  toggleIssue(c, 0, foreign.id)
  assert.equal(long.holder, 0)
  assert.equal(foreign.holder, undefined)
  const snapshot = outfitted(c, c.team[0])
  assert.equal(snapshot.equipment!.magazines[0].capacity, 40)
  toggleIssue(c, 0, gun.id)
  assert.equal(gun.holder, 0)
  assert.equal(issued(c, 0).filter((i) => i.slot === 'Magazine').length, 6)
  assert.equal(long.holder, 0)
})
test('new field rules pass a partially loaded RPK box to an AKM and keep cartridge numbers', () => {
  const c = createCompany(10)
  c.team[1].gun = 3
  const plan: Plan = {
    mission: offers(c)[0],
    team: c.team,
    route: 'Center',
    reserve: 0,
    start: 'Advance',
  }
  for (const rules of ['0.9.8', campaignRules] as const) {
    const b = new Battle(plan, rules)
    const [u, v] = b.allies
    assert.equal(v.mag, rules === '0.9.8' ? 45 : 40)
    assert.equal(v.chamber!.number, 1)
    cycle(v)
    assert.equal(v.chamber!.number, 2)
    u.inserted!.rounds = 0
    u.chamber = undefined
    u.spares = []
    v.spares = v.spares.slice(0, 1)
    v.spares[0].rounds = 32
    const total = loadKg(u) + loadKg(v)
    shareMagazine(b, u)
    assert.ok(Math.abs(total - loadKg(u) - loadKg(v)) < 1e-8)
    if (rules === '0.9.8') {
      assert.equal(u.ammo, 0)
      continue
    }
    assert.equal(u.ammo, 32)
    assert.ok(beginReload(b, u, 2))
    advanceReload(b, u, 2)
    assert.deepEqual(u.chamber, { source: 'G02-B', number: 9 })
    assert.equal(u.inserted?.capacity, 40)
  }
})
test('legacy surplus rounds survive reload and old field recordings keep their original capacity through check-in', () => {
  const c = createCompany(19)
  toggleIssue(c, 0, addAsset(c, 'Weapon', 'Test', 3).id)
  const old = addAsset(c, 'Magazine', 'Test', 3, 0, 100, 45)
  const loose = c.stores.loose['7.62×39']
  const reload = () => loadCompany(JSON.stringify(c))
  const d = reload()
  assert.equal(d.stores.loose['7.62×39'], loose + 5)
  assert.deepEqual(loadCompany(JSON.stringify(d)).stores, d.stores)
  const team = c.team.map((s) => outfitted(c, s))
  for (const s of team) for (const m of s.equipment!.magazines) delete m.capacity
  c.battle = {
    plan: { team, mission: offers(c)[0], route: 'Center', reserve: 0, start: 'Advance' },
    rules: '0.9.8',
    tick: 0,
    commands: [],
  }
  const loaded = reload()
  assert.equal(loaded.stores.loose['7.62×39'], loose)
  const b = resume(loaded.battle!, false)
  assert.equal(b.allies[0].mag, 45)
  b.finish('Withdrawn')
  settle(loaded, b)
  assert.equal(loaded.stores.items.find((i) => i.id === old.id)!.rounds, 40)
  assert.equal(loaded.stores.loose['7.62×39'], loose + 5)
  assert.equal(resume(loaded.reports[0].record, false).allies[0].mag, 45)
})
