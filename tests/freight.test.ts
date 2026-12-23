import test from 'node:test'
import assert from 'node:assert/strict'
import { createCompany, loadCompany, advance, settle, offers, type Company } from '../src/campaign'
import {
  arrival,
  clearance,
  openFreight,
  reserved,
  invoice,
  forwardingFee,
  refund,
  arrivals,
} from '../src/freight'
import { listings, purchase, quotes } from '../src/market'
import { addAsset, outfitted } from '../src/logistics'
import { active, fits, options, reply, stored, storage } from '../src/management'
import { Battle } from '../src/sim'
import { campaignRules, type Plan } from '../src/model'

const fresh = () => createCompany(1986)
const reload = (c: Company) => loadCompany(JSON.stringify(c))
function order(c: Company, network = 1, index = 0) {
  const o = listings(c, network)[index]
  assert.ok(o.left)
  purchase(c, network, o.key, true)
  return o
}
function dispatchFor(c: Company, id: string) {
  const m = c.inbox.find((m) => m.dispatch?.manifest === id)!
  assert.ok(m)
  return m
}

test('Friday mobilisation and separate air and rail timetables repeat weekly', () => {
  for (const start of [1, 8, 15]) {
    const eta = (day: number) =>
      Array.from({ length: 7 }, (_, n) => arrival(start + n, day === 0 ? 'USA' : 'USSR') - start)
    assert.deepEqual(eta(0), [1, 4, 4, 4, 6, 6, 8])
    assert.deepEqual(eta(1), [2, 2, 5, 5, 5, 7, 7])
  }
})
test('prepaid imports consolidate and reserve real depot slots, delivery creates one set of serials', () => {
  const c = fresh(),
    price = c.funds,
    count = c.stores.items.length
  const o = order(c)
  const ammo = order(c, 1, 4)
  const f = openFreight(c)[0]
  assert.equal(openFreight(c).length, 1)
  assert.equal(f.items.length, 2)
  assert.equal(price - c.funds, Math.round(0.8 * o.price) + Math.round(0.8 * ammo.price))
  assert.equal(listings(c, 1)[0].left, o.left - 1)
  assert.equal(c.stores.items.length, count)
  assert.equal(c.stores.loose['5.56×45'], 0)
  assert.equal(reserved(c), 4)
  while (stored(c) + reserved(c) < storage(c)) addAsset(c, 'Dressing', 'Test')
  assert.equal(fits(c, 'Dressing'), false)
  assert.equal(fits(c, 'Ammo'), true)
  const d = reload(c)
  advance(d)
  assert.equal(stored(d), storage(d))
  assert.equal(reserved(d), 0)
  assert.equal(d.stores.loose['5.56×45'], 60)
  assert.equal(d.stores.items.filter((i) => i.source.includes(f.id)).length, 4)
  assert.equal(d.inbox.filter((m) => m.title.includes(f.id)).length, 1)
  arrivals(d, () => assert.fail('duplicate arrival'))
  assert.equal(d.stores.loose['5.56×45'], 60)
  assert.equal(d.freight![0].state, 'Received')
  d.day += 14
  arrivals(d, () => assert.fail())
  assert.deepEqual(d.freight, [])
})
test('after mobilisation imported orders always wait, local goods are still issued on the spot', () => {
  const c = fresh()
  advance(c)
  const o = listings(c, 1).find((v) => v.left)!
  const left = c.stores.items.length
  assert.deepEqual(quotes(c, 1, o.price), [{ price: o.price, delivery: 5 }])
  purchase(c, 1, o.key)
  assert.equal(c.stores.items.length, left)
  assert.equal(openFreight(c)[0].arrival, 5)
  const local = listings(c, 0)[0],
    money = c.funds
  purchase(c, 0, local.key, true)
  assert.equal(c.funds, money)
  purchase(c, 0, local.key)
  assert.equal(c.stores.loose['7.62×39'], 240)
  assert.equal(c.funds, money - local.price)
})
test('actual rival payment in transit triggers a hold once, unpaid withdrawal leaves the route open', () => {
  for (const outcome of ['Secured', 'Withdrawn'] as const) {
    const c = fresh()
    order(c)
    const mission = offers(c).find((m) => m.client === 'USSR' && m.level === 0)!
    const plan: Plan = {
      mission,
      team: c.team.map((s) => outfitted(c, s)),
      route: 'Center',
      reserve: 0,
      start: 'Advance',
    }
    c.battle = { plan, commands: [], tick: 0, rules: campaignRules }
    const b = new Battle(plan, campaignRules)
    b.finish(outcome)
    settle(c, b)
    const f = c.freight![0]
    assert.equal(f.state, outcome === 'Secured' ? 'Held' : 'Received')
    if (outcome === 'Secured') assert.match(f.reason!, /in transit/)
    const snapshot = JSON.stringify(c)
    settle(c, b)
    assert.equal(JSON.stringify(c), snapshot)
  }
})
test('clearance considers gate ownership, retainer expiry, influence and liaison standing', () => {
  const c = fresh()
  c.control[1] = 'USA'
  assert.match(clearance(c, 'USSR'), /Lesna Depot/)
  c.control[1] = 'USSR'
  c.management.retainer = { client: 'USA', until: c.day + 1 }
  assert.match(clearance(c, 'USSR'), /exclusive/)
  c.day++
  assert.equal(clearance(c, 'USSR'), '')
  c.standing.USSR = -2
  assert.match(clearance(c, 'USSR'), /standing/)
  c.standing.USSR = 0
  c.management.work.USA = 4
  assert.equal(clearance(c, 'USSR'), '')
  c.management.influence = { USA: 0.57, Drevnik: 0.18, USSR: 0.25 }
  assert.match(clearance(c, 'USSR'), /influence/)
})
test('two independent holds, escort and neutral forwarding change standing and charge exactly once', () => {
  const c = fresh()
  order(c, 1)
  order(c, 2)
  c.control = { 0: 'USSR', 1: 'USA' }
  advance(c)
  advance(c)
  const d = reload(c)
  const [rail, air] = openFreight(d)
  assert.equal(rail.state, 'Held')
  assert.equal(air.state, 'Held')
  const m = dispatchFor(d, air.id)
  assert.deepEqual(
    options(d, m).map((o) => o.key),
    ['declare', 'reroute', 'return'],
  )
  const funds = d.funds
  d.funds = 0
  reply(d, m.dispatch!.serial, 'reroute')
  assert.ok(active(m))
  d.funds = funds
  reply(d, m.dispatch!.serial, 'reroute')
  reply(d, m.dispatch!.serial, 'reroute')
  assert.equal(d.funds, funds - forwardingFee(air))
  assert.equal(air.arrival, d.day + 2)
  const second = dispatchFor(d, rail.id)
  reply(d, second.dispatch!.serial, 'declare')
  assert.equal(d.standing.USA, -1)
  assert.equal(rail.arrival, d.day + 1)
  assert.equal(reserved(d), 8)
  advance(d)
  assert.equal(reserved(d), 4)
  advance(d)
  assert.equal(reserved(d), 0)
  assert.ok(d.freight!.every((f) => f.state === 'Received'))
})
test('silence returns the order for partial credit and releases the depot, including after a reload', () => {
  const c = fresh()
  const old = c.stores.items.length
  c.control[0] = 'USSR'
  order(c)
  advance(c)
  advance(c)
  const d = reload(c),
    f = d.freight![0]
  advance(d)
  const m = dispatchFor(d, f.id)
  assert.ok(!active(m))
  assert.equal(f.state, 'Returned')
  assert.equal(reserved(d), 0)
  assert.equal(d.stores.items.length, old)
  assert.equal(refund(f), Math.floor(0.8 * invoice(f)))
  assert.equal(d.ledger.filter((v) => v.text.includes(f.id) && v.amount === refund(f)).length, 1)
  const money = d.funds
  reply(d, m.dispatch!.serial, 'return')
  assert.equal(d.funds, money)
})
