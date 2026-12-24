import test from 'node:test'
import assert from 'node:assert/strict'
import {
  advance,
  createCompany,
  equip,
  hire,
  loadCompany,
  offers,
  secureReturn,
  settle,
  type Company,
} from '../src/campaign'
import { campaignRules, type Plan } from '../src/model'
import { Battle, resume } from '../src/sim'
import {
  addAsset,
  issued,
  kitProblem,
  loadRounds,
  outfitted,
  repair,
  repairCost,
  roundCount,
  toggleIssue,
  topUp,
  weight,
  type Slot,
} from '../src/logistics'
import { listings, purchase, sell } from '../src/market'
import { kick, loadKg, malfunction } from '../src/handling'
import { advanceReload, beginReload, shareMagazine } from '../src/feed'
import { radioMode } from '../src/team'
import { wound } from '../src/physics'

const item = (c: Company, slot: Slot, id = 0) => issued(c, id).find((i) => i.slot === slot)!
function deploy(c: Company, reserve = 0) {
  const plan: Plan = {
    mission: offers(c)[0],
    reserve,
    route: 'Center',
    start: 'Advance',
    team: structuredClone(c.team.map((s) => outfitted(c, s))),
  }
  c.battle = { plan, rules: campaignRules, commands: [], tick: 0 }
  return new Battle(plan, campaignRules)
}

test('migration converts personal weapons once, preserving the active kit, archives and unissued spares', () => {
  const old = createCompany(12)
  const s = old.team[0]
  s.gun = 1
  s.guns = [0, 1, 2]
  s.plates = true
  s.medic = true
  old.battle = {
    plan: { team: old.team, route: 'North', reserve: 0, mission: offers(old)[0], start: 'Hold' },
    rules: '0.9.4',
    commands: [],
    tick: 0,
  }
  const c = loadCompany(JSON.stringify({ ...old, stores: undefined }))
  assert.deepEqual(c.battle, old.battle)
  assert.equal(resume(c.battle!, false).allies[0].inserted?.id, 'G01-A')
  assert.equal(item(c, 'Weapon').model, 1)
  assert.ok(item(c, 'Vest'))
  assert.equal(issued(c, 0).filter((i) => i.slot === 'Dressing').length, 3)
  assert.equal(c.stores.items.filter((i) => i.slot === 'Weapon' && i.holder == null).length, 2)
  assert.deepEqual(loadCompany(JSON.stringify(c)).stores, c.stores)
  assert.equal(c.funds, old.funds)
})

test('physical issue is exclusive, caliber aware, capacity limited and locked in the field', () => {
  const c = createCompany(33)
  hire(c, 2)
  assert.equal(new Set(c.stores.items.map((i) => i.id)).size, c.stores.items.length)
  const ak = item(c, 'Weapon')
  toggleIssue(c, 1, ak.id)
  assert.equal(ak.holder, 0)
  toggleIssue(c, 0, ak.id)
  assert.equal(kitProblem(issued(c, 0)), 'No weapon')
  assert.equal(roundCount(issued(c, 0)), 0)
  equip(c, 1, 1)
  const foreign = item(c, 'Magazine', 1)
  toggleIssue(c, 1, ak.id)
  assert.equal(ak.holder, 1)
  toggleIssue(c, 1, foreign.id)
  assert.equal(foreign.holder, undefined)
  assert.equal(roundCount(issued(c, 1)), 150)
  equip(c, 0, 0)
  equip(c, 0, -1)
  const pack = item(c, 'Pack')
  toggleIssue(c, 0, pack.id)
  assert.equal(pack.holder, 0)
  toggleIssue(c, 0, item(c, 'Vest').id)
  toggleIssue(c, 0, pack.id)
  assert.equal(pack.holder, undefined)
  const mag = item(c, 'Magazine')
  loadRounds(c, mag.id, true)
  assert.equal(mag.rounds, 0)
  assert.equal(c.stores.loose['7.62×39'], 210)
  c.stores.loose['7.62×39'] = 7
  topUp(c, 0)
  assert.equal(mag.rounds, 7)
  const b = deploy(c)
  assert.ok(Math.abs(weight(issued(c, 0)) - loadKg(b.allies[0])) < 1e-6)
  const before = structuredClone(c)
  toggleIssue(c, 0, mag.id)
  loadRounds(c, mag.id, true)
  purchase(c, 0, listings(c, 0)[0].key)
  sell(c, pack.id)
  assert.deepEqual(c, before)
})

test('dealer quotes survive reload, run out, expire and reflect standing. Sales return loaded rounds', () => {
  const c = createCompany(91)
  const quote = listings(c, 1)[0]
  for (let i = 0; i < quote.left; i++) assert.ok(purchase(c, 1, quote.key))
  assert.equal(listings(loadCompany(JSON.stringify(c)), 1)[0].left, 0)
  const funds = c.funds
  purchase(c, 1, quote.key)
  assert.equal(c.funds, funds)
  const mag = c.stores.items.find((i) => i.slot === 'Magazine' && i.model === 1)!
  sell(c, mag.id)
  sell(c, mag.id)
  assert.equal(c.stores.loose['5.56×45'], 30)
  advance(c)
  const next = listings(c, 1)
  const count = c.stores.items.length
  purchase(c, 1, quote.key)
  assert.equal(c.stores.items.length, count)
  c.standing.USA = 4
  assert.ok(listings(c, 1)[0].price < next[0].price)
  c.funds = 0
  purchase(c, 0, listings(c, 0)[0].key)
  assert.equal(c.funds, 0)
  assert.equal(c.stores.loose['7.62×39'], 180)
})

test('battle snapshots isolate the chamber, armor, dressings and condition from repairs and replay', () => {
  const c = createCompany(71)
  equip(c, 0, -1)
  c.team[0].medic = true
  const gun = item(c, 'Weapon')
  const standby = structuredClone(issued(c, 1))
  const b = deploy(c, 1)
  const u = b.allies[0]
  assert.equal(u.sparesMedical, 0)
  u.kit = false
  u.armor.front[4] = 0.4
  u.blockedRound = u.chamber
  u.chamber = undefined
  b.outcome = 'Withdrawn'
  settle(c, b)
  assert.deepEqual(issued(c, 1), standby)
  assert.equal(c.reports[0].supplies?.used, 1)
  assert.equal(item(c, 'Dressing'), undefined)
  assert.equal(roundCount(issued(c, 0)), 150)
  assert.equal(gun.condition, 99)
  const vest = item(c, 'Vest')
  assert.equal(vest.condition, 40)
  assert.equal(outfitted(c, c.team[0]).equipment!.armor!.front[4], 0.4)
  const record = c.reports[0].record
  assert.equal(record.plan.team[0].equipment!.armor!.front[4], 1)
  const cost = repairCost(vest)
  c.funds = cost - 1
  repair(c, vest.id)
  assert.equal(vest.condition, 40)
  c.funds = cost
  repair(c, vest.id)
  assert.equal(c.funds, 0)
  assert.equal(vest.armor!.front[4], 1)
  assert.equal(resume(record, true).allies[0].inserted!.rounds, 29)
})

test('capture loses carried gear but a magazine already passed to a survivor comes back', () => {
  const c = createCompany(73)
  const serial = item(c, 'Weapon').id
  const b = deploy(c)
  const [a, v] = b.allies
  v.spares = []
  v.inserted!.rounds = 0
  v.chamber = undefined
  v.x = a.x
  v.y = a.y
  shareMagazine(b, v)
  const passed = v.spares[0].id
  a.down = a.human.surrendered = true
  b.outcome = 'Defeated'
  settle(c, b)
  assert.equal(c.stores.items.find((i) => i.id === passed)?.rounds, 30)
  assert.equal(c.stores.items.find((i) => i.id === passed)?.holder, undefined)
  assert.ok(c.reports[0].supplies?.lost.some((line) => line.includes(serial)))
  assert.ok(!c.stores.items.some((i) => i.id === serial))
  secureReturn(c, 0)
  assert.equal(kitProblem(issued(c, 0)), 'No weapon')
  assert.equal(c.team.find((s) => s.id === 0)!.guns.length, 0)
})

test('securing a sector recovers dropped magazines, casualty equipment and a worn enemy weapon once', () => {
  const c = createCompany(90)
  const b = deploy(c)
  const [u, v, enemy] = b.units
  const empty = u.inserted!.id
  u.inserted!.rounds = 0
  u.shots = 29
  assert.ok(beginReload(b, u, 2))
  advanceReload(b, u, 2)
  v.down = v.dead = enemy.down = enemy.dead = true
  b.outcome = 'Secured'
  settle(c, b)
  const sheet = c.reports[0].supplies!
  assert.equal(sheet.spent, 29)
  assert.equal(c.reports[0].cost, 0)
  assert.ok(sheet.recovered.some((line) => line.includes(empty)))
  assert.equal(c.stores.items.find((i) => i.id === empty)?.rounds, 0)
  assert.equal(c.stores.loose['7.62×39'], 181)
  assert.equal(issued(c, 1).length, 0)
  assert.ok(
    c.stores.items.some((i) => i.source.startsWith('Day ') && i.slot === 'Weapon' && i.condition < 100),
  )
  const copy = structuredClone(c.stores)
  settle(c, b)
  assert.deepEqual(c.stores, copy)
})

test('radios, brakes, helmets and worn rifles affect the simulated unit', () => {
  const c = createCompany(199)
  toggleIssue(c, 0, item(c, 'Radio').id)
  for (const slot of ['Brake', 'Helmet'] as const) addAsset(c, slot, 'Test', 0, 0)
  item(c, 'Weapon').condition = 20
  const b = deploy(c)
  const [a, v, enemy] = b.units
  assert.equal(radioMode(b, a), 'Silent')
  assert.equal(radioMode(b, v), 'Full')
  kick(a)
  kick(v)
  assert.ok(a.rise < v.rise)
  b.rng = () => 0.03
  assert.equal(malfunction(b, a), true)
  assert.equal(malfunction(b, v), false)
  b.fire(enemy, a)
  const shot = b.rounds.pop()!
  shot.energy = 1
  wound(b, a, shot, { part: 'head', t: 0.25 })
  assert.equal(a.helmet, 65)
  assert.equal(shot.shot.contacts[0].after, 0.72)
})

test('an actual operation replays exactly from the saved kit and charges rounds once', () => {
  const c = createCompany(1988)
  loadRounds(c, item(c, 'Magazine').id, true)
  const b = deploy(c)
  const start = roundCount(c.stores.items)
  const pistolStart = c.stores.items
    .filter((i) => i.slot === 'Sidearm magazine')
    .reduce((n, i) => n + i.rounds, 0)
  while (!b.outcome) b.step()
  const snapshot = JSON.stringify(b.plan)
  settle(c, b)
  const r = c.reports[0]
  const replay = resume(loadCompany(JSON.stringify(c)).reports[0].record, false)
  assert.equal(replay.outcome, b.outcome)
  assert.equal(JSON.stringify(replay.plan), snapshot)
  assert.deepEqual(replay.weaponEvents, b.weaponEvents)
  assert.deepEqual(
    replay.allies.map((u) => u.shots),
    b.allies.map((u) => u.shots),
  )
  assert.equal(
    r.supplies!.spent,
    b.allies.reduce((n, u) => n + u.shots + u.duds, 0),
  )
  if (!r.supplies!.lost.length)
    assert.equal(
      roundCount(c.stores.items.filter((i) => !i.source.startsWith('Day '))) +
        c.stores.items
          .filter((i) => i.slot === 'Sidearm magazine' && !i.source.startsWith('Day '))
          .reduce((n, i) => n + i.rounds, 0) +
        r.supplies!.spent,
      start + pistolStart,
    )
})

test('legacy prisoners retain their purchases in stores and need fresh issue on release', () => {
  const old = createCompany(141)
  const s = old.team.pop()!
  s.gun = 3
  s.guns = [0, 3]
  old.captives = [{ soldier: s, by: 'USA', since: 1, returnDay: 7 }]
  const c = loadCompany(JSON.stringify({ ...old, stores: undefined }))
  const weapon = c.stores.items.find((i) => i.slot === 'Weapon' && i.model === 3)!
  assert.equal(weapon.holder, undefined)
  secureReturn(c, 1)
  assert.equal(issued(c, 1).length, 0)
  toggleIssue(c, 1, weapon.id)
  assert.equal(roundCount(issued(c, 1)), 200)
  assert.equal(
    c.stores.items.filter((i) => i.holder == null && i.slot === 'Magazine' && i.model === 0).length,
    5,
  )
  assert.equal(weapon.holder, 1)
})

test('a limited surplus lot has a repair bill and a worn weapon cannot be issued twice', () => {
  const c = createCompany(37)
  const offer = listings(c, 3).find((o) => o.slot === 'Weapon' && o.left)!
  const i = purchase(c, 3, offer.key)!
  assert.ok(repairCost(i) > 0)
  assert.equal(purchase(c, 3, offer.key), undefined)
  toggleIssue(c, 1, i.id)
  toggleIssue(c, 0, i.id)
  assert.equal(i.holder, 1)
  i.condition = 0
  assert.equal(kitProblem(issued(c, 1)), 'Repair weapon')
  repair(c, i.id)
  assert.equal(kitProblem(issued(c, 1)), '')
  for (const m of issued(c, 1)) loadRounds(c, m.id, true)
  assert.equal(kitProblem(issued(c, 1)), 'No loaded magazine')
})

test('converting an existing Barracks roster preserves the morning watch through issue and deployment', () => {
  const c = createCompany(156)
  const [s, v] = c.team
  s.sleep = { day: 1, debt: 3, cover: v.id }
  v.sleep = { day: 1, debt: 1 }
  const copy = loadCompany(JSON.stringify({ ...c, stores: undefined }))
  assert.deepEqual(copy.team[0].sleep, s.sleep)
  const b = deploy(copy)
  assert.equal(b.allies[0].s.sleep?.cover, v.id)
  assert.ok(b.allies[0].s.equipment?.magazines.length)
  b.finish('Secured')
  settle(copy, b)
  assert.equal(copy.files[0].nights?.at(-1)?.before, 3)
  assert.equal(copy.team[0].sleep?.cover, undefined)
  assert.equal(copy.reports[0].record.plan.team[0].sleep?.cover, v.id)
  assert.deepEqual(copy.reports[0].record.plan.team[0].equipment, b.plan.team[0].equipment)
})
