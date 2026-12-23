import { groups } from '../src/factions'
import test from 'node:test'
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { advance, createCompany, loadCompany, offers, settle, type Company } from '../src/campaign'
import { campaignRules, missions, type Plan, type Mission } from '../src/model'
import { addAsset } from '../src/logistics'
import { Battle, resume, type Outcome } from '../src/sim'
import { openCase, options, reply } from '../src/management'
import {
  band,
  broadcast,
  fieldNote,
  hasWire,
  headline,
  listen,
  localSpot,
  onAir,
  outlook,
  patrol,
  reception,
  sourceFor,
  stations,
  strengthLabel,
  type Station,
} from '../src/shortwave'
import lines from '../src/shortwave/bulletins.json'
import { lifeline } from '../src/lifeline'

function assign(c: Company, station: Station) {
  listen(c, stations[station].frequency, offers(c))
}
const reload = (c: Company) => loadCompany(JSON.stringify(c))
function start(c: Company, m: Mission) {
  const plan: Plan = {
    mission: m,
    team: structuredClone(c.team),
    route: 'Center',
    start: 'Advance',
    reserve: 0,
  }
  c.battle = { plan, rules: campaignRules, commands: [], tick: 0 }
  return new Battle(plan, campaignRules)
}
test('three stations have separate capture windows, complete voice reels and distinct opening reports', () => {
  const c = createCompany(61)
  for (const station of band) {
    const center = stations[station].frequency
    for (const off of [-2, 0, 2]) assert.equal(reception(center + off).station, station)
    for (const off of [-3, 3]) assert.equal(reception(center + off).station, undefined)
    assert.equal(reception(center).strength, 1)
    for (const line of Object.keys(lines[station])) {
      const mp3 = new URL('../src/shortwave/' + station + '-' + line + '.mp3', import.meta.url)
      assert.ok(statSync(mp3).size > 4000)
    }
  }
  assert.equal(new Set(band.map((station) => broadcast(c, station).text)).size, 3)
  assert.equal(headline(c), 'crossing')
  listen(c, 6019, offers(c))
  assert.equal(onAir(c), undefined)
})
test('one watch per day survives save and reload and never counts as a paid job', () => {
  for (const station of ['USA', 'USSR'] as const) {
    const c = createCompany(86),
      before = offers(c)
    assign(c, station)
    const d = reload(c)
    assign(d, 'Orna')
    assert.equal(onAir(d), station)
    assert.deepEqual(offers(d), before)
    assert.deepEqual(d.management.work, { USA: 0, USSR: 0, Vardania: 0 })
    assert.deepEqual(d.standing, c.standing)
    assert.equal(d.funds, c.funds)
    assert.equal(
      offers(d).filter((m) => sourceFor(d, m)).length,
      before.filter((m) => m.client === station).length,
    )
    for (const m of before) assert.equal(sourceFor(d, m), m.client === station ? station : undefined)
    advance(d)
    assert.equal(onAir(d), undefined)
    assign(d, 'Orna')
    assert.equal(onAir(d), 'Orna')
    assert.equal(sourceFor(d, before[0]), undefined)
  }
})
test('reported lanes, manpower, equipment and initial positions agree with the actual battle and replay', () => {
  const c = createCompany(771)
  const lanes = new Set()
  const actual = new Set()
  for (const day of [1, 2, 3, 4, 5]) {
    c.day = day
    for (const m of offers(c)) {
      const b = start(c, m)
      const enemy = b.units.filter((u) => u.side)
      lanes.add(m.patrol)
      if (m.level) actual.add(m.count - m.estimate!)
      assert.equal(enemy.length, m.count)
      assert.equal(strengthLabel(m, 'Orna'), String(m.count))
      assert.ok(m.level ? strengthLabel(m).includes('–') : m.count === 2)
      const y = enemy[0].y + ((Math.min(6, m.count) - 1) * 4.25) / 2
      assert.equal(y, m.patrol === 'North' ? 24 : m.patrol === 'South' ? 46 : 35)
      const note = fieldNote(m)
      assert.match(note, new RegExp(m.patrol!))
      if (m.level) assert.ok(note.includes(groups[m.enemy].backer === 'USA' ? 'M14' : 'RPK'))
      for (const u of enemy) assert.ok(note.includes(['AKM', 'CAR-15', 'M14', 'RPK'][u.s.gun]))
      if (m.level === 2)
        assert.ok(note.includes(enemy.filter((u) => u.s.plates).length + ' in body armour'))
      const replay = resume(reload(c).battle!, false)
      assert.deepEqual(
        replay.units.map((u) => [u.x, u.y]),
        b.units.map((u) => [u.x, u.y]),
      )
      delete c.battle
    }
  }
  assert.equal(lanes.size, 3)
  assert.ok(actual.size > 1)
})
test('fixed rescue and legacy plans retain their original approach and supply', () => {
  const c = createCompany(515)
  const rescue = lifeline(c.day, c.seed)
  assert.deepEqual(patrol(rescue), rescue)
  assign(c, 'Orna')
  assert.equal(sourceFor(c, rescue), undefined)
  const old = missions(1, 0, c.seed)[0]
  assert.equal(old.patrol, undefined)
  const b = start(c, old)
  assert.equal(b.units.filter((u) => u.side)[0].y, 35 - 4.25 / 2)
})
test('only the district watch covers the local road and forecasts, and its circuit costs money once', () => {
  const c = createCompany(62)
  const list = offers(c),
    road = localSpot(c, list)
  const plain = list.map((m) => outlook(c, m))
  assign(c, 'Orna')
  assert.equal(list.filter((m) => sourceFor(c, m)).length, 1)
  assert.equal(sourceFor(c, road), 'Orna')
  assert.ok(list.every((m, i) => outlook(c, m) !== plain[i]))
  const mail = openCase(c, 'weather')!
  const serial = mail.dispatch!.serial
  assert.ok(options(c, mail).find((o) => o.key === 'donate')?.block)
  const funds = c.funds
  reply(c, serial, 'donate')
  assert.ok(openCase(c, 'weather'))
  reply(c, serial, 'lease')
  reply(c, serial, 'lease')
  assert.equal(c.funds, funds - 120)
  const d = reload(c)
  for (let n = 1; n <= 4; n++) {
    advance(d)
    assign(d, 'USSR')
    assert.ok(hasWire(d))
    assert.ok(offers(d).every((m) => !outlook(d, m).includes('departure')))
  }
  advance(d)
  assert.ok(!hasWire(d))
  assert.equal(d.inbox.filter((m) => m.title.includes('last transmission')).length, 1)
})
test('a donated field set must be unassigned and on hand, and a declined offer stays closed', () => {
  const c = createCompany(47)
  assign(c, 'Orna')
  const serial = openCase(c, 'weather')!.dispatch!.serial
  const radio = addAsset(c, 'Radio', 'Depot')
  const personal = c.stores.items.filter((i) => i.slot === 'Radio' && i.holder != null)
  const copy = reload(c)
  reply(c, serial, 'donate')
  assert.ok(!c.stores.items.includes(radio))
  assert.ok(personal.every((i) => c.stores.items.includes(i)))
  assert.equal(c.management.wireUntil, c.day + 15)
  reply(copy, serial, 'pass')
  advance(copy)
  assign(copy, 'Orna')
  assert.equal(openCase(copy, 'weather'), undefined)
  assert.ok(!hasWire(copy))
})
test('yesterday’s result drives competing stories while replays and resting cannot fabricate a new battle', () => {
  for (const outcome of ['Secured', 'Defeated', 'Withdrawn', 'Timed out'] as Outcome[]) {
    const c = createCompany(89)
    assign(c, 'USA')
    const m = offers(c)[0]
    const b = start(c, m)
    b.finish(outcome)
    settle(c, b)
    assert.equal(c.reports[0].source, 'USA')
    assert.equal(
      headline(c),
      outcome === 'Secured' ? 'west' : outcome === 'Timed out' ? 'disputed' : 'east',
    )
    const text = broadcast(c, 'Orna').text
    settle(c, b)
    assert.equal(broadcast(reload(c), 'Orna').text, text)
    advance(c)
    assert.ok(['quiet', 'night'].includes(headline(c)))
  }
})
test('a live deployment freezes the receiver and the day cannot be claimed from stale listings', () => {
  const c = createCompany(87)
  const list = offers(c)
  advance(c)
  listen(c, 6005, list)
  assert.equal(onAir(c), undefined)
  start(c, offers(c)[0])
  assign(c, 'Orna')
  assert.equal(onAir(c), undefined)
})

test('the news desk follows prisoners, detainees, successive gains and delayed freight', () => {
  const c = createCompany(86)
  const victory = () => {
    const b = start(
      c,
      offers(c).find((m) => m.client === 'USA')!,
    )
    b.finish('Secured')
    settle(c, b)
  }
  victory()
  victory()
  assert.equal(headline(c), 'westAgain')
  c.prisoners = [{ name: 'Test', army: 'USSR', since: 2, id: 'p1' }]
  assert.equal(headline(c), 'prisoners')
  c.captives = [{ soldier: c.team[1], by: 'USSR', since: 2, returnDay: 8 }]
  assert.equal(headline(c), 'detainees')
  c.day++
  c.freight = [
    { id: 'AL-003', client: 'USA', state: 'Held', ordered: 3, arrival: 4, items: [], foreignJobs: 0 },
  ]
  assert.equal(headline(c), 'freight')
})
