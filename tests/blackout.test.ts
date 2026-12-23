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
import { requisition, warning } from '../src/civilDefence'
import { active, options, reply } from '../src/management'
import { Battle, hz, resume } from '../src/sim'
import { assignments } from '../src/world'
import { campaignRules, type Plan } from '../src/model'
import { Environment, forecast } from '../src/environment'
import { filmEvents } from '../src/cinema'
import { floorView } from '../src/floors'
import { fieldLights } from '../src/fieldLight'
import { broadcast } from '../src/shortwave'
import { lifeline } from '../src/lifeline'

const reload = (c: Company) => loadCompany(JSON.stringify(c))
const file = (c: Company, choice: string) => reply(c, requisition(c)!.dispatch!.serial, choice)
function plan(c: Company): Plan {
  const mission = offers(c).find((m) => m.blackout)!
  return {
    team: structuredClone(c.team),
    mission,
    conditions: forecast(mission),
    start: 'Hold',
    route: 'Center',
    reserve: 0,
  }
}

test('the first night affects only the ordinary Belov contract and adds an Orna notice', () => {
  const c = createCompany(83)
  assert.equal(c.inbox[0].dispatch?.kind, 'pay')
  assert.equal(requisition(c)?.dispatch?.due, 2)
  const list = offers(c)
  assert.equal(list.filter((m) => m.blackout).length, 1)
  const m = list.find((m) => m.blackout)!
  assert.equal(m.location, 'Belov Mill')
  assert.equal(m.level, 0)
  assert.equal(forecast(m).light, 'Night')
  const withoutForecast = new Battle({ ...plan(c), conditions: undefined }, campaignRules)
  assert.equal(withoutForecast.environment!.conditions.light, 'Night')
  assert.equal(lifeline(1, c.seed, 0).blackout, undefined)
  for (const old of assignments(c)) {
    const fresh = list.find((m) => m.map === old.map)!
    const { blackout, ...other } = fresh
    assert.deepEqual(other, old)
    assert.deepEqual(forecast(fresh), {
      ...forecast(old),
      light: blackout ? 'Night' : forecast(old).light,
    })
  }
  assert.match(broadcast(c, 'Orna').text, /Belov Mill goes dark/)
  assert.equal(broadcast(c, 'USA').notice, undefined)
  assert.equal(broadcast(c, 'USSR').notice, undefined)
})

test('the alert schedule reaches all sectors, with one warning every three to five days', () => {
  const c = createCompany(149)
  const sectors = new Set<number>()
  let prior = 0
  c.funds = 1000000
  for (; c.day <= 160; advance(c)) {
    const w = warning(c)
    assert.equal(offers(c).filter((m) => m.blackout).length, w ? 1 : 0)
    if (!w) continue
    if (prior) assert.ok(c.day - prior >= 3 && c.day - prior <= 5)
    prior = c.day
    sectors.add(w.map)
    assert.match(broadcast(c, 'Orna').text, new RegExp(w.location))
    if (w.yard) continue
    assert.ok(active(requisition(c)!))
    file(c, 'field')
    const p = plan(c)
    assert.equal(p.mission.blackout?.circuit, 'Hall')
    const env = new Environment(p, p.conditions!)
    env.cutPower('Hall')
    assert.ok(env.lights[0]?.home)
    assert.equal(new Set(env.lights.map((l) => l.home)).size, 1)
    // The one building on standby can still lose its roof and lamps.
    env.lights[0].home!.shell![0].roof!.dropped.add(0)
    env.changed()
    assert.equal(env.lights.length, 0)
  }
  assert.equal(sectors.size, 4)
})

test('one generator, one ledger entry, no overdraft or reassignment, including across saves', () => {
  const c = createCompany(2)
  const serial = requisition(c)!.dispatch!.serial
  c.funds = 89
  file(c, 'field')
  assert.ok(active(requisition(c)!))
  assert.equal(c.funds, 89)
  c.funds = 400
  file(c, 'ward')
  assert.ok(active(requisition(c)!))
  file(c, 'field')
  const d = reload(c)
  assert.equal(d.inbox.filter((m) => m.dispatch?.kind === 'blackout').length, 1)
  reply(d, serial, 'shelter')
  assert.equal(d.funds, 310)
  assert.equal(d.ledger.filter((e) => e.amount === -90).length, 1)
  assert.equal(plan(d).mission.blackout?.circuit, 'Yard')
  advance(d)
  assert.equal(d.rep, 0)
  assert.equal(broadcast(d, 'Orna').notice, 'lamps')
  assert.ok(!offers(d).some((m) => m.blackout))
})

test('shelter power takes effect at dawn after a deployment, independent of paid work', () => {
  const c = createCompany(86)
  file(c, 'shelter')
  assert.equal(c.rep, 0)
  assert.equal(c.funds, 7820)
  assert.equal(plan(c).mission.blackout?.circuit, 'Off')
  const p = plan(c)
  c.battle = { plan: p, rules: campaignRules, commands: [], tick: 0 }
  const b = new Battle(p, campaignRules)
  b.finish('Withdrawn')
  settle(c, b)
  settle(c, b)
  assert.equal(c.rep, 3)
  assert.equal(c.day, 2)
  assert.deepEqual(c.management.work, { USA: 0, USSR: 0, Vardania: 0 })
  assert.equal(broadcast(reload(c), 'Orna').notice, 'thanks')
  assert.ok(c.inbox.some((m) => m.title.startsWith('All clear') && m.body.includes('+3')))
  advance(c)
  assert.equal(c.rep, 3)
  assert.equal(broadcast(c, 'Orna').notice, undefined)
})

test('the second shift clears patients through the normal medical process, once', () => {
  const c = createCompany(21)
  const [a, b] = c.team
  assert.ok(options(c, requisition(c)!).find((o) => o.key === 'ward')?.block)
  a.days = 2
  b.days = 4
  a.injury = b.injury = 'Arm wound'
  const funds = c.funds - payroll(c) - 120
  file(c, 'ward')
  advance(c)
  assert.equal(c.funds, funds)
  assert.equal(a.days, 0)
  assert.equal(a.injury, '')
  assert.equal(b.days, 2)
  assert.ok(c.inbox.some((m) => m.title.includes('cleared for duty')))
  advance(c)
  assert.equal(b.days, 1)
})

test('a silent or explicit refusal saves fuel and closes the request without affecting standing', () => {
  for (const silent of [false, true]) {
    const c = createCompany(34)
    const m = requisition(c)!
    const cost = payroll(c)
    if (!silent) file(c, 'hold')
    advance(c)
    reply(c, m.dispatch!.serial, 'shelter')
    assert.ok(!active(m))
    assert.equal(c.funds, 8000 - cost)
    assert.equal(c.rep, 0)
    assert.deepEqual(c.standing, { USA: 0, USSR: 0, Vardania: 0 })
  }
})

test('blackout changes AI visibility and field lights on the same tick, preserving flares and replay events', () => {
  const c = createCompany(88)
  const p = plan(c)
  p.conditions = { light: 'Night', weather: 'Clear' }
  const order = p.mission.blackout!
  const record = { plan: p, rules: campaignRules, commands: [], tick: order.cut * hz - 1 }
  const b = resume(record, false)
  assert.equal(b.tick, record.tick)
  const env = b.environment!
  const target = { x: 38, y: 35 }
  const from = { x: 36, y: 35 }
  const lights = () => fieldLights(env, floorView(b, 'Auto'), b.time, from)
  const sight = () => env.visibility(from, target, 1.6, 1.25, b.time, [])
  const lit = sight()
  assert.ok(lights().some((v) => v.color === 0xffa34e))
  const cues = (b: Battle) =>
    filmEvents(b, b.allies[0], true, b.allies[1])
      .filter((e) => /^(Blackout|Air warning)/.test(e.label))
      .map((e) => e.tick)
  assert.deepEqual(cues(b), [order.siren * hz])
  b.step()
  assert.equal(env.lights.length, 0)
  assert.ok(!lights().some((v) => v.color === 0xffa34e))
  assert.ok(sight() < lit)
  assert.deepEqual(cues(b), [order.siren * hz, order.cut * hz])
  const again = resume({ ...record, tick: b.tick }, false)
  assert.deepEqual(again.events, b.events)
  assert.equal(again.environment!.lights.length, 0)
  assert.ok(resume(record, true).environment!.lights.length > 0)
  assert.ok(b.launchFlare(38, 35))
  assert.ok(env.illumination(target, b.time + 2, []) > env.ambient(b.time + 2))
})

test('backed yard lamps survive, old plans do not acquire a power cut on load', () => {
  const c = createCompany(42)
  file(c, 'field')
  const p = plan(c)
  const tick = hz * p.mission.blackout!.cut
  const b = resume({ plan: p, rules: campaignRules, commands: [], tick }, false)
  assert.equal(b.environment!.lights.length, 2)
  assert.deepEqual(b.environment!.lights, b.environment!.yard)
  delete p.mission.blackout
  c.inbox = c.inbox.filter((m) => m.dispatch?.kind !== 'blackout')
  c.battle = { plan: p, rules: campaignRules, tick, commands: [] }
  const old = reload(c)
  assert.equal(requisition(old), undefined)
  const legacy = resume(old.battle!, false)
  assert.ok(legacy.environment!.lights.length > 2)
  assert.ok(!legacy.events.some((e) => e.text.startsWith('Blackout')))
  delete c.battle
  const migrated = reload(reload(c))
  assert.equal(migrated.inbox.filter((m) => m.dispatch?.kind === 'blackout').length, 1)
  migrated.battle = { plan: plan(migrated), rules: campaignRules, tick: 0, commands: [] }
  file(migrated, 'shelter')
  assert.ok(active(requisition(migrated)!))
})

test('a second-day detail only loses power in the alerted district, while shelter orders stay open everywhere', () => {
  for (const map of [1, 3]) {
    const c = createCompany(73)
    c.world.commitment = { due: c.day, client: 'USSR', map, name: 'Birch', task: 'Facility protection' }
    file(c, 'shelter')
    const list = offers(c)
    assert.equal(list.length, 1)
    assert.equal(list[0].stage, 2)
    assert.equal(list[0].map, map)
    assert.equal(!!list[0].blackout, map === warning(c)!.map)
    assert.equal(requisition(c)?.dispatch?.choice, 'shelter')
    advance(c)
    assert.equal(c.rep, 3)
    assert.equal(broadcast(c, 'Orna').notice, 'thanks')
  }
})
