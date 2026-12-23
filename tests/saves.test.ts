import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import {
  advance,
  campaignPlan,
  normalizeCompanyName,
  createCompany,
  companyNameLimit,
  offers,
  renameSoldier,
  hire,
  settle,
} from '../src/campaign'
import { daylight } from '../src/environment'
import { readPlayground, writePlayground } from '../src/playgroundSave'
import { defaults, breachDrill } from '../src/scenario'
import { serviceBook } from '../src/serviceBook'
import { campaignRules, last, soldierNameLimit, type Plan } from '../src/model'
import { Battle, hz, resume } from '../src/sim'
import { readSlot, slots, writeSlot } from '../src/saves'

const regular = slots(false)
const veteran = slots(true)
function storage(t: TestContext) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const files = new Map<string, string>()
  const device = {
    getItem(name: string) {
      return files.get(name) ?? null
    },
    setItem(name: string, raw: string) {
      files.set(name, raw)
    },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: device, configurable: true })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  return device
}

test('an empty menu has no continue or manual save, while an old company is readable without overwriting its slot', (t) => {
  const device = storage(t)
  const { auto, manual, previous } = regular
  assert.deepEqual(readSlot(auto, previous), {})
  assert.deepEqual(readSlot(manual), {})
  assert.equal(device.getItem(auto), null)
  const old = JSON.stringify(createCompany(102))
  device.setItem(previous, old)
  assert.equal(readSlot(auto, previous).company?.seed, 102)
  assert.equal(device.getItem(auto), null)
  assert.ok(writeSlot(auto, createCompany(14)))
  assert.equal(readSlot(auto, previous).company?.seed, 14)
  assert.equal(device.getItem(previous), old)
})

test('autosave advances independently, and a new company leaves the manual and Veteran saves alone', (t) => {
  storage(t)
  const c = createCompany(1990)
  assert.ok(writeSlot(regular.manual, c))
  advance(c)
  assert.ok(writeSlot(regular.auto, c))
  assert.equal(readSlot(regular.auto).company?.day, 2)
  assert.equal(readSlot(regular.manual).company?.day, 1)
  assert.ok(writeSlot(veteran.manual, createCompany(202)))
  assert.ok(writeSlot(veteran.auto, createCompany(303)))
  assert.ok(writeSlot(regular.auto, createCompany(138)))
  assert.equal(readSlot(regular.manual).company?.seed, 1990)
  assert.equal(readSlot(veteran.auto).company?.seed, 303)
  assert.equal(readSlot(veteran.manual).company?.seed, 202)
})

test('loading a mid-battle save restores positions and the order issued on the paused frame', (t) => {
  storage(t)
  const c = createCompany(1986)
  const plan: Plan = {
    mission: offers(c)[0],
    team: c.team,
    reserve: 0,
    route: 'Center',
    start: 'Balanced',
  }
  const b = new Battle(plan, campaignRules)
  for (let n = 0; n < 2 * hz; n++) b.step()
  assert.ok(b.command('Hold'))
  c.battle = { rules: b.rules, plan: b.plan, commands: b.orders, tick: b.tick }
  assert.ok(writeSlot(regular.manual, c))
  const record = readSlot(regular.manual).company!.battle!
  const restored = resume(record, false)
  assert.equal(restored.tick, b.tick)
  assert.deepEqual(restored.orders, b.orders)
  assert.deepEqual(restored.pending, b.pending)
  const positions = (battle: Battle) => battle.units.map((u) => [u.x, u.y])
  assert.deepEqual(positions(restored), positions(b))
  for (let n = 0; n < 3 * hz; n++) {
    b.step()
    restored.step()
  }
  assert.deepEqual(positions(restored), positions(b))
  assert.equal(restored.order, 'Hold')
})

test('corrupt or truncated combined saves do not silently fall back to an older company', (t) => {
  const device = storage(t)
  assert.ok(writeSlot(regular.previous, createCompany()))
  for (const raw of [
    '',
    'null',
    '{"team":',
    '{}',
    JSON.stringify({ ...createCompany(), battle: { tick: -1 } }),
  ]) {
    device.setItem(regular.auto, raw)
    assert.deepEqual(readSlot(regular.auto, regular.previous), { error: 'damaged' })
    assert.equal(device.getItem(regular.auto), raw)
  }
})

test('full or disabled storage reports failure without deleting the last good save', (t) => {
  const device = storage(t)
  const c = createCompany(31)
  assert.ok(writeSlot(regular.manual, c))
  device.setItem = () => {
    throw new Error('Storage full')
  }
  assert.equal(writeSlot(regular.manual, createCompany(71)), false)
  assert.equal(readSlot(regular.manual).company?.seed, 31)
  device.getItem = () => {
    throw new Error('Blocked')
  }
  assert.deepEqual(readSlot(regular.auto, regular.previous), { error: 'unavailable' })
})

test('company names stay independent across saves, including names that resemble old recruits', (t) => {
  storage(t)
  const c = createCompany(123, '  Mira   & Sons <West>  ')
  assert.equal(c.companyName, 'Mira & Sons <West>')
  assert.equal(normalizeCompanyName('  '), '')
  assert.equal(normalizeCompanyName('Z'.repeat(64)).length, companyNameLimit)
  assert.ok(writeSlot(regular.manual, c))
  c.companyName = 'Nora Security'
  assert.ok(writeSlot(regular.auto, c))
  const restored = readSlot(regular.manual).company!
  assert.equal(restored.companyName, 'Mira & Sons <West>')
  assert.equal(readSlot(regular.auto).company?.companyName, 'Nora Security')
  const record = serviceBook(restored, restored.team[0])
  assert.match(record, /Mira &amp; Sons &lt;West&gt; \/ Service record/)
  assert.ok(!record.includes('<West>'))
  assert.deepEqual(offers(restored), offers(c))
})

test('a pre-naming company resumes without rewriting the original file', (t) => {
  const device = storage(t)
  const old = createCompany(79)
  Reflect.deleteProperty(old, 'companyName')
  old.pool[1].origin = 'Vardania'
  old.world.dispatches[0].from = 'Radio Vardania'
  old.files[0].events[0].title = 'Founded Blackridge'
  old.world.dispatches[1].from = 'Blackridge'
  const raw = JSON.stringify(old)
  device.setItem(regular.previous, raw)
  const c = readSlot(regular.auto, regular.previous).company!
  assert.equal(c.companyName, 'Field Services Ltd')
  assert.equal(c.files[0].events[0].title, 'Founded the company')
  assert.equal(c.world.dispatches[1].from, 'HQ')
  assert.equal(c.world.dispatches[0].from, 'Radio Drevnik')
  assert.equal(c.pool[1].origin, 'Drevnik')
  assert.equal(device.getItem(regular.previous), raw)
  assert.equal(device.getItem(regular.auto), null)
})

test('Vardania preview saves retain government influence, contracts and player-entered names', (t) => {
  const device = storage(t)
  const c = createCompany(42, 'Vardania Security')
  c.standing.Drevnik = 3
  c.management.work.Drevnik = 6
  c.management.influence = { USA: 0.12, USSR: 0.18, Drevnik: 0.7 }
  c.control[0] = 'Drevnik'
  const mission = offers(c).find((m) => m.client === 'Drevnik')!
  c.battle = {
    plan: { mission, team: c.team, start: 'Advance', reserve: 0, route: 'Center' },
    tick: 0,
    rules: campaignRules,
    commands: [],
  }
  device.setItem(regular.auto, JSON.stringify(c).replaceAll('Drevnik', 'Vardania'))
  const d = readSlot(regular.auto).company!
  assert.deepEqual(d.management.influence, c.management.influence)
  assert.deepEqual(d.management.work, c.management.work)
  assert.deepEqual(d.standing, c.standing)
  assert.equal(d.companyName, c.companyName)
  assert.equal(d.control[0], 'Drevnik')
  assert.equal(d.battle!.plan.mission.client, 'Drevnik')
})

test('renaming changes just the selected operator and leaves earlier saves alone', (t) => {
  storage(t)
  const c = createCompany(123)
  const before = structuredClone(c)
  assert.ok(writeSlot(regular.manual, c))
  renameSoldier(c, 0, '   ')
  renameSoldier(c, -1, 'Unknown')
  assert.deepEqual(c, before)
  renameSoldier(c, 0, '  Mira   <West> & Co  ')
  assert.deepEqual(c.team[0], { ...before.team[0], name: 'Mira <West> & Co' })
  assert.deepEqual(c.team[1], before.team[1])
  assert.deepEqual(c.files, before.files)
  renameSoldier(c, 1, 'K'.repeat(80))
  assert.equal(c.team[1].name.length, soldierNameLimit)
  assert.ok(writeSlot(regular.auto, c))
  const restored = readSlot(regular.auto).company!
  assert.deepEqual(restored.team, c.team)
  assert.match(serviceBook(restored, restored.team[0]), /Mira &lt;West&gt; &amp; Co/)
  assert.deepEqual(readSlot(regular.manual).company?.team, before.team)
})

test('a named applicant keeps their identity through hiring, deployment and replay', (t) => {
  storage(t)
  const c = createCompany(1986)
  const id = c.pool[0].id
  renameSoldier(c, id, 'Anja Blackridge')
  hire(c, id)
  const plan = campaignPlan(c, offers(c)[0], c.team, {
    reserve: 0,
    route: 'Center',
    start: 'Balanced',
  })
  c.battle = { plan, rules: campaignRules, commands: [], tick: 0 }
  renameSoldier(c, id, 'Mid-battle change')
  const battle = resume(c.battle, false)
  assert.equal(battle.allies.find((u) => u.s.id === id)?.s.name, 'Anja Blackridge')
  battle.finish('Secured')
  settle(c, battle)
  assert.equal(c.team.find((s) => s.id === id)?.name, 'Anja Blackridge')
  renameSoldier(c, id, 'Rook')
  assert.ok(writeSlot(regular.auto, c))
  const restored = readSlot(regular.auto).company!
  const recruit = restored.team.find((s) => s.id === id)!
  assert.equal(last(recruit), 'Rook')
  assert.equal(recruit.ops, 1)
  assert.ok(restored.ledger.some((v) => v.text === 'Signed Anja Blackridge'))
  const report = restored.reports[0]
  assert.equal(report.results.find((v) => v.id === id)?.name, 'Anja Blackridge')
  assert.equal(resume(report.record, true).allies.find((u) => u.s.id === id)?.s.name, 'Anja Blackridge')
})

test('Playground saves restore the chosen rules, custom names and cover independently of campaign slots', (t) => {
  const device = storage(t)
  const setup = breachDrill()
  setup.teams[0].roster[0].name = 'Hawk'
  for (const simulation of ['0.6.11', '0.7.3', '0.9.5-visual', campaignRules] as const) {
    const config = { ...setup, simulation }
    assert.ok(writePlayground(config))
    assert.deepEqual(readPlayground(), { setup: config })
  }
  assert.equal(device.getItem(regular.auto), null)
  assert.equal(device.getItem(regular.manual), null)
})

test('older Playground setups keep their teams and use supported defaults for missing settings', (t) => {
  const device = storage(t)
  const setup = defaults()
  setup.seed = 23
  setup.teams[1].roster[0].name = 'Rook'
  for (const simulation of [undefined, '0.9.0', 'unsupported']) {
    device.setItem('blackridge.playground.v2', JSON.stringify({ ...setup, simulation }))
    assert.deepEqual(readPlayground(), { setup: { ...setup, conditions: daylight } })
  }
})

test('invalid Playground data falls back to a playable setup without overwriting the original', (t) => {
  const device = storage(t)
  const key = 'blackridge.playground.v2'
  const setup = defaults()
  const [gold, red] = setup.teams
  for (const raw of [
    '{',
    '{}',
    'null',
    JSON.stringify({ ...setup, map: 24 }),
    JSON.stringify({ ...setup, site: null }),
    JSON.stringify({ ...setup, teams: [] }),
    JSON.stringify({ ...setup, placements: [null] }),
    JSON.stringify({ ...setup, conditions: { light: 'Day', weather: 'Rain', wind: 'invalid' } }),
    JSON.stringify({ ...setup, teams: [{ ...gold, roster: [] }, red] }),
    JSON.stringify({ ...setup, teams: [{ ...gold, force: 'Unknown' }, red] }),
    JSON.stringify({ ...setup, teams: [{ ...gold, roster: [{ ...gold.roster[0], habit: '?' }] }, red] }),
  ]) {
    device.setItem(key, raw)
    const restored = readPlayground()
    assert.ok(restored.warning)
    assert.deepEqual(restored.setup, defaults(daylight))
    assert.equal(device.getItem(key), raw)
  }
  device.setItem = () => {
    throw Error('Storage full')
  }
  assert.equal(writePlayground(setup), false)
  device.getItem = () => {
    throw Error('Storage blocked')
  }
  assert.ok(readPlayground().warning)
})

test('a damaged service history does not offer a broken Continue or replace the save', (t) => {
  const device = storage(t)
  const c = createCompany(23)
  Reflect.deleteProperty(c.files[0], 'tours')
  const raw = JSON.stringify(c)
  device.setItem(regular.auto, raw)
  assert.deepEqual(readSlot(regular.auto), { error: 'damaged' })
  assert.equal(device.getItem(regular.auto), raw)
})
