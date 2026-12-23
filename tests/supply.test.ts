import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, createCompany, equip, loadCompany, offers, type Company } from '../src/campaign'
import { creditJob, factions, initialInfluence, type Faction } from '../src/factions'
import { kick } from '../src/handling'
import { addAsset, outfitted, repair, spec, toggleIssue, type Issue } from '../src/logistics'
import { listings, purchase, supplyTerms } from '../src/market'
import { campaignRules, type Plan } from '../src/model'
import { wound } from '../src/physics'
import { Battle, resume } from '../src/sim'

const network = { USA: 1, USSR: 2, Drevnik: 0 }
function support(c: Company, side: Faction) {
  c.management.influence = { USA: 0.1, USSR: 0.1, Drevnik: 0.1, [side]: 0.8 }
}
test('new goods are cheaper and more plentiful at mobilisation with no automatic allegiance', () => {
  const c = createCompany(53)
  for (const n of [0, 1, 2]) {
    assert.equal(supplyTerms(c, n), undefined)
    for (const offer of listings(c, n)) {
      assert.ok(offer.left >= 2)
      assert.equal(offer.price, Math.round(spec(offer).price * 0.88))
      assert.equal(offer.issue, undefined)
    }
  }
  c.management.influence = { USA: 0.45, USSR: 0.44, Drevnik: 0.11 }
  assert.equal(supplyTerms(c, 1), undefined)
})

test('paid jobs direct extra stock, upgrades and discounts to the leading supplier only', () => {
  for (const side of factions) {
    const c = createCompany(109)
    const n = network[side]
    const m = offers(c).find((m) => m.client === side)!
    const old = [0, 1, 2, 3].map((k) => listings(c, k))
    creditJob(c.management.influence, m, m.pay, 1)
    const first = listings(c, n)
    assert.equal(supplyTerms(c, n)?.issue.grade, 1)
    assert.ok(first[0].price < old[n][0].price)
    assert.ok(first[0].left > old[n][0].left)
    for (let i = 0; i < 6; i++) creditJob(c.management.influence, m, m.pay, 2)
    const strong = listings(c, n)
    assert.ok(strong[0].price < first[0].price)
    assert.ok(strong[0].left > first[0].left)
    assert.ok(strong.some((o) => o.issue?.grade === 2 && o.slot === 'Weapon'))
    for (const k of [0, 1, 2]) {
      if (k === n) continue
      const rival = listings(c, k)
      assert.ok(rival.every((o, i) => o.price > old[k][i].price && o.left < old[k][i].left))
    }
    assert.deepEqual(listings(c, 3), old[3])
    for (let day = 2; day <= 21; day++) {
      c.day = day
      assert.ok(listings(c, n).every((o) => o.left > 0))
    }
  }
})

test('domestic Civil Guard equipment is issued immediately and persists after switching sides', () => {
  const c = createCompany(83)
  support(c, 'Drevnik')
  const offer = listings(c, 0).find((o) => o.slot === 'Weapon' && o.model === 1)!
  const before = c.funds
  const gun = purchase(c, 0, offer.key)!
  assert.equal(c.funds, before - offer.price)
  assert.equal(c.freight?.length ?? 0, 0)
  assert.equal(listings(c, 0).find((o) => o.key === offer.key)!.left, offer.left - 1)
  toggleIssue(c, 0, gun.id)
  support(c, 'USSR')
  assert.ok(!listings(c, 0).some((o) => o.slot === 'Weapon'))
  assert.ok(listings(c, 2).some((o) => o.issue?.faction === 'USSR'))
  const saved = loadCompany(JSON.stringify(c))
  assert.deepEqual(outfitted(saved, saved.team[0]).equipment?.weaponTuning, { spread: 10, recoil: 10 })
  assert.match(spec(gun).name, /Drevnik · Elite/)
  assert.equal(purchase(saved, 0, offer.key), undefined)
})

test('freight locks the ordered grade and price through a new allegiance, receipt and repair', () => {
  const c = createCompany(64)
  support(c, 'USA')
  const o = listings(c, 1)[0]
  purchase(c, 1, o.key, true)
  assert.deepEqual(c.freight![0].items[0].issue, { faction: 'USA', grade: 2 })
  c.management.influence = initialInfluence()
  const saved = loadCompany(JSON.stringify(c))
  const funds = saved.funds
  advance(saved)
  const gun = saved.stores.items.find((i) => i.source.includes('AL-001') && i.slot === 'Weapon')!
  assert.equal(saved.freight![0].state, 'Received')
  assert.ok(saved.funds <= funds)
  assert.equal(saved.freight![0].items[0].price, Math.round(o.price * 0.8))
  gun.condition = 40
  repair(saved, gun.id)
  assert.equal(gun.condition, 100)
  assert.deepEqual(gun.issue, { faction: 'USA', grade: 2 })
  toggleIssue(saved, 0, gun.id)
  const plan: Plan = {
    team: saved.team.map((s) => outfitted(saved, s)),
    mission: offers(saved)[0],
    route: 'Center',
    start: 'Advance',
    reserve: 0,
  }
  delete gun.issue
  const tape = JSON.parse(JSON.stringify({ plan, commands: [], rules: campaignRules, tick: 0 }))
  assert.deepEqual(resume(tape, false).allies[0].s.equipment?.weaponTuning, { spread: 16, recoil: 0 })
})

function equipped(issue?: Issue) {
  const c = createCompany(199)
  const gun = c.stores.items.find((i) => i.holder === 0 && i.slot === 'Weapon')!
  gun.issue = issue
  for (const slot of ['Helmet', 'Vest'] as const) addAsset(c, slot, 'test', 0, 0).issue = issue
  return new Battle(
    {
      team: c.team.map((s) => outfitted(c, s)),
      mission: offers(c)[0],
      route: 'Center',
      start: 'Advance',
      reserve: 0,
    },
    campaignRules,
  )
}
test('same combat rolls give US rifles tighter groups and Soviet rifles less recoil', () => {
  const base = equipped()
  const usa = equipped({ faction: 'USA', grade: 2 })
  const ussr = equipped({ faction: 'USSR', grade: 2 })
  for (const b of [base, usa, ussr]) {
    b.rng = () => 0.7
    b.fire(b.allies[0], b.units[2])
  }
  assert.ok(Math.abs(usa.rounds[0].shot.lateral / base.rounds[0].shot.lateral - 0.84) < 1e-8)
  for (const b of [base, ussr]) kick(b.allies[0])
  assert.ok(ussr.allies[0].rise < base.allies[0].rise)
})

test('sponsored plates and helmets absorb more impact with identical condition', () => {
  for (const part of ['head', 'torso'] as const) {
    const hits = [equipped(), equipped({ faction: 'Drevnik', grade: 2 })].map((b) => {
      const u = b.allies[0]
      b.fire(b.units[2], u)
      const round = b.rounds.pop()!
      round.energy = part === 'head' ? 1 : 1.4
      wound(b, u, round, { part, t: 0.25, plate: part === 'torso' ? 'front' : undefined })
      return round.shot.contacts[0].after
    })
    assert.ok(hits[1] < hits[0], part)
  }
})

test('quick issue takes a local government vest before ordering a foreign import', () => {
  const c = createCompany(88)
  advance(c)
  support(c, 'Drevnik')
  const vest = listings(c, 0).find((o) => o.slot === 'Vest')!
  const before = c.funds
  equip(c, 0, -1)
  assert.equal(c.funds, before - vest.price)
  assert.equal(outfitted(c, c.team[0]).equipment?.vestGrade, 2)
  assert.equal(c.freight?.length ?? 0, 0)
})
