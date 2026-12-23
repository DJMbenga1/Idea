import assert from 'node:assert/strict'
import test from 'node:test'
import { wornKit } from '../src/wardrobe'
import { animatedPose } from '../src/animation'
import { advance, createCompany, equip, loadCompany, offers, type Company } from '../src/campaign'
import { combatRole } from '../src/combatRoles'
import { factions, initialInfluence, type Faction } from '../src/factions'
import { kick, loadKg } from '../src/handling'
import {
  caliber,
  capacity,
  issued,
  kitProblem,
  outfitted,
  spec,
  toggleIssue,
  weight,
} from '../src/logistics'
import { listings, purchase } from '../src/market'
import { acceptsMagazine, campaignRules, soldierRole, standardWeapons, weapons } from '../src/model'
import { Battle, resume } from '../src/sim'

const network = { USA: 1, USSR: 2, Drevnik: 0 }
function lead(c: Company, side: Faction) {
  c.management.influence = { USA: 0.1, Drevnik: 0.1, USSR: 0.1, [side]: 0.8 }
}
function supported(side: Faction) {
  const c = createCompany(138)
  lead(c, side)
  c.management.arsenal[side] = 1
  return c
}

test('influence, quick issue and freight cannot bypass a faction’s paid work requirement', () => {
  const names = new Set<string>()
  for (const side of factions) {
    const n = network[side]
    const c = createCompany(99)
    lead(c, side)
    c.management.work[side] = 10
    const menu = listings(c, n, 'faction')
    assert.deepEqual(
      menu.map((o) => o.locked),
      [true, true, true, true],
    )
    assert.equal(menu.filter((o) => o.slot === 'Weapon').length, 2)
    const before = JSON.stringify(c)
    for (const o of menu) {
      names.add(spec(o).name)
      assert.equal(o.left, 0)
      assert.ok(
        [0, 1, 2, 3].every(
          (i) => !listings(c, i).some((item) => item.slot === o.slot && item.model === o.model),
        ),
      )
      purchase(c, n, o.key)
      purchase(c, n, o.key, true)
      if (o.slot === 'Weapon') equip(c, 0, o.model)
    }
    assert.equal(JSON.stringify(c), before)
    c.management.arsenal[side] = 0.4
    assert.deepEqual(
      listings(c, n, 'faction').map((o) => o.locked),
      [false, false, true, true],
    )
    assert.deepEqual(
      listings(c, n)
        .filter((o) => o.required)
        .map((o) => o.key),
      menu.slice(0, 2).map((o) => o.key),
    )
  }
  assert.equal(names.size, 12)
})

test('both rivals progressively raise quotes and cut daily stock while earned access persists', () => {
  for (const leader of factions) {
    const c = createCompany(434)
    c.management.arsenal = { USA: 1, Drevnik: 1, USSR: 1 }
    const rivals = factions.filter((s) => s !== leader)
    const supplies = () => rivals.map((s) => listings(c, network[s], 'faction'))
    const surplus = listings(c, 3)
    const normal = supplies()
    c.management.influence = { USA: 0.26, Drevnik: 0.26, USSR: 0.26, [leader]: 0.48 }
    const early = supplies()
    lead(c, leader)
    const late = supplies()
    for (const [n, items] of late.entries()) {
      for (const [i, o] of items.entries()) {
        assert.ok(normal[n][i].price < early[n][i].price && early[n][i].price < o.price)
        assert.ok(normal[n][i].left > early[n][i].left && early[n][i].left >= o.left)
        assert.equal(o.locked, false)
      }
      assert.deepEqual(
        listings(c, network[rivals[n]]).filter((o) => o.required),
        items,
      )
    }
    assert.deepEqual(listings(c, 3), surplus)
    c.management.influence = initialInfluence()
    assert.deepEqual(supplies(), normal)
    lead(c, leader)
    let withheld = 0
    for (c.day = 2; c.day <= 21; c.day++) {
      const local = listings(c, 0)
      assert.ok(
        local.filter((o) => ['Magazine', 'Dressing', 'Ammo'].includes(o.slot)).every((o) => o.left > 0),
      )
      const restricted = supplies().flat()
      c.management.influence = initialInfluence()
      const open = supplies().flat()
      withheld += restricted.filter((o, i) => !o.left && open[i].left).length
      lead(c, leader)
      assert.deepEqual(supplies().flat(), restricted)
    }
    assert.ok(withheld > 0)
  }
})

test('exclusive imports retain their quote, grade and shared stock across a change of sponsor', () => {
  const c = supported('USA')
  const o = listings(c, 1, 'faction')[3]
  purchase(c, 1, o.key, true)
  assert.equal(listings(c, 1).find((item) => item.key === o.key)!.left, o.left - 1)
  const charge = c.freight![0].items[0].price
  lead(c, 'Drevnik')
  const saved = loadCompany(JSON.stringify(c))
  advance(saved)
  const rifle = saved.stores.items.find((i) => i.slot === 'Weapon' && i.model === o.model)!
  assert.equal(saved.freight![0].items[0].price, charge)
  assert.deepEqual(rifle.issue, o.issue)
  assert.equal(spec(rifle).name, 'M21 · USA · Elite')
})

const planFor = (c: Company) => ({
  mission: offers(c)[0],
  team: c.team.map((s) => outfitted(c, s)),
  route: 'Center' as const,
  start: 'Advance' as const,
  reserve: 0,
})

test('all six exclusive weapons issue standard magazines and replay with the correct role and pose', () => {
  for (const side of factions) {
    const n = network[side]
    for (const index of [1, 3]) {
      const c = supported(side)
      const o = listings(c, n, 'faction')[index]
      const start = c.stores.items.length
      const rifle = purchase(c, n, o.key)!
      const mags = c.stores.items.slice(start + 1)
      assert.equal(mags.length, 3)
      for (const m of mags) {
        assert.equal(m.slot, 'Magazine')
        assert.ok(m.model < standardWeapons.length && acceptsMagazine(rifle.model, m.model))
        assert.equal(m.rounds, weapons[rifle.model].mag)
        assert.equal(caliber(rifle.model), caliber(m.model))
      }
      toggleIssue(c, 0, rifle.id)
      lead(c, side === 'USA' ? 'USSR' : 'USA')
      assert.equal(kitProblem(issued(c, 0)), '')
      const plan = planFor(loadCompany(JSON.stringify(c)))
      const b = resume(
        JSON.parse(JSON.stringify({ plan, commands: [], rules: campaignRules, tick: 1 })),
        false,
      )
      const u = b.allies[0]
      assert.equal(u.s.gun, o.model)
      assert.ok(combatRole(b, u))
      assert.equal(combatRole(b, u), soldierRole(u.s))
      assert.ok(animatedPose(b.terrain, u, 1).barrel(weapons[o.model].length).every(Number.isFinite))
      b.fire(u, b.units[2])
      assert.ok(Number.isFinite(b.rounds[0].shot.lateral))
    }
  }
})

test('specialist kit changes carried load, protection, sighted dispersion and recoil', () => {
  function using(side: Faction) {
    const c = supported(side)
    for (const o of listings(c, network[side], 'faction').filter((o) => o.slot !== 'Weapon')) {
      const gear = purchase(c, network[side], o.key)!
      toggleIssue(c, 0, gear.id)
      assert.equal(gear.holder, 0)
    }
    const items = issued(c, 0)
    const plan = planFor(c)
    const b = resume(
      JSON.parse(JSON.stringify({ plan, commands: [], rules: campaignRules, tick: 0 })),
      false,
    )
    const u = b.allies[0]
    assert.deepEqual(u.s.equipment?.variants, plan.team[0].equipment?.variants)
    assert.ok(Math.abs(loadKg(u) - weight(items)) < 1e-6)
    assert.equal(capacity(items), side === 'Drevnik' ? 26 : 22)
    return b
  }
  const local = using('Drevnik'),
    usa = using('USA'),
    soviet = using('USSR')
  assert.equal(local.allies[0].s.equipment?.vestGrade, 1)
  assert.equal(soviet.allies[0].s.equipment?.vestGrade, 3)
  assert.equal(usa.allies[0].s.equipment?.helmetGrade, 3)
  assert.equal(wornKit(usa.allies[0].s, 0).cover, 'covered')
  assert.equal(wornKit(local.allies[0].s, 0).pack, 'side')
  assert.notEqual(wornKit(local.allies[0].s, 0).vest, wornKit(soviet.allies[0].s, 0).vest)
  for (const b of [usa, local]) {
    const u = b.allies[0]
    b.rng = () => 0.7
    if (b === usa) u.mind.weapon = { mode: '4× optic', reason: '', burst: 1, optic: true, haste: 0 }
    b.fire(u, b.units[2])
  }
  assert.ok(Math.abs(usa.rounds[0].shot.lateral / local.rounds[0].shot.lateral - 0.75) < 1e-8)
  const plain = new Battle(planFor(createCompany(138)), campaignRules).allies[0]
  kick(plain)
  kick(soviet.allies[0])
  assert.ok(Math.abs(soviet.allies[0].rise / plain.rise - 0.65) < 1e-8)
})
