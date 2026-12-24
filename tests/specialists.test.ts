import assert from 'node:assert/strict'
import test from 'node:test'
import { clear } from '../src/arena'
import { createCompany, loadCompany, offers, settle } from '../src/campaign'
import { nominate } from '../src/career'
import { assess, cancelAid, treat } from '../src/care'
import { loadKg } from '../src/handling'
import { chargeKg, issued, outfitted, toggleIssue, weight, type Slot } from '../src/logistics'
import { listings, purchase } from '../src/market'
import { campaignRules, role, type Rules } from '../src/model'
import { breachDrill, toPlan, triageDrill } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'

function practice(rules: Rules = campaignRules, shape: 'vertical' | 'crate' = 'vertical') {
  const setup = breachDrill()
  if (shape === 'crate') setup.placements![0].shape = shape
  return new Battle(toPlan(setup, true), rules)
}
function play(b: Battle, ticks: number) {
  for (let i = 0; i < ticks && !b.outcome; i++) b.step()
}

test('breach charges clear a physical route and replay without generating gunshots', () => {
  for (const shape of ['vertical', 'crate'] as const) {
    const b = practice(campaignRules, shape)
    const [u] = b.allies
    const kg = loadKg(u)
    const a = { x: 12, y: 35 },
      end = { x: 16, y: 35 }
    assert.equal(u.charges, 2)
    assert.equal(clear(b.boxes, a, end, 0, 0.38), false)
    play(b, hz)
    assert.ok(u.breach)
    assert.equal(u.charges, 2)
    const copy = resume(
      JSON.parse(JSON.stringify({ plan: b.plan, rules: b.rules, tick: b.tick, commands: [] })),
      false,
    )
    for (const battle of [b, copy]) {
      play(battle, hz)
      const [actor] = battle.allies
      assert.equal(actor.charges, 1)
      assert.ok(Math.abs(kg - loadKg(actor) - chargeKg) < 1e-8)
      assert.equal(actor.shots, 0)
      assert.equal(battle.rubble.length, 1)
      assert.equal(battle.rubble[0].charge, true)
      assert.ok(clear(battle.boxes, a, end, 0, 0.38))
      assert.deepEqual(battle.paths.find(a, end), [end])
    }
    assert.deepEqual(b.rubble, copy.rubble)
    assert.deepEqual(b.boxes, copy.boxes)
    assert.equal(b.rng(), copy.rng())
    play(b, 12 * hz)
    assert.ok(u.x > 14)
  }
})

test('orders, danger, crossing teammates and missing supplies prevent a breach', () => {
  for (const why of ['hold', 'threat', 'friend', 'empty', 'unassigned']) {
    const b = practice()
    const [u, other] = b.units
    if (why === 'empty') u.charges = 0
    if (why === 'unassigned') u.s.demolition = false
    play(b, 20)
    if (why === 'hold') b.order = 'Hold'
    if (why === 'threat') u.lastThreat = b.time
    if (why === 'friend') Object.assign(other, { side: 0, x: 12, y: 35, nextThink: 10 })
    const count = u.charges
    for (let i = 0; i < 50; i++) {
      b.tick++
      b.update(u)
    }
    assert.equal(u.breach, undefined, why)
    assert.equal(u.charges, count, why)
    assert.equal(b.rubble.length, 0, why)
  }
  const old = practice('0.10.1')
  play(old, 2 * hz)
  assert.equal(old.allies[0].charges, 0)
  assert.equal(old.rubble.length, 0)
})

test('trauma bag improves treatment, still needs a dressing and survives repeated use', () => {
  const old = new Battle(triageDrill(), '0.10.1')
  const b = new Battle(triageDrill(), campaignRules)
  old.step()
  b.step()
  const [medic, , urgent] = b.allies
  assert.equal(old.allies[0].traumaBag, false)
  assert.equal(medic.traumaBag, true)
  assert.equal(medic.aid?.patient, urgent)
  const plain = new Battle(triageDrill(), campaignRules)
  plain.allies[0].traumaBag = false
  plain.step()
  assert.equal(medic.aid!.duration, plain.allies[0].aid!.duration * 0.75)
  assert.ok(medic.aid!.duration < old.allies[0].aid!.duration)
  play(b, 60 * hz)
  assert.equal(medic.helped, 2)
  assert.equal(medic.traumaBag, true)
  assert.equal(medic.sparesMedical, 0)
  assert.ok(medic.kit)
  const missing = new Battle(triageDrill(), campaignRules)
  for (const unit of missing.allies) {
    unit.kit = false
    unit.sparesMedical = 0
  }
  missing.step()
  assert.equal(missing.allies[0].aid, undefined)
})

test('campaign specialists require real issue, consume only completed actions and survive save and check-in', () => {
  let c = createCompany(12)
  const [a, m] = c.team
  const stock = c.stores.items.length
  nominate(c, a.id, 'medic')
  nominate(c, a.id, 'demolition')
  nominate(c, m.id, 'medic')
  assert.equal(a.medic, false)
  assert.equal(role(a, c.leader), 'Leader · Demolition')
  assert.equal(role(m, c.leader), 'Field medic')
  assert.equal(c.stores.items.length, stock)
  const buy = (slot: Slot, id: number) => {
    const offer = listings(c, 0).find((o) => o.slot === slot)!
    const item = purchase(c, 0, offer.key)!
    toggleIssue(c, id, item.id)
    return item
  }
  buy('Charge', a.id)
  buy('Charge', a.id)
  assert.equal(buy('Charge', a.id).holder, undefined)
  const bag = buy('Trauma bag', m.id)
  c = loadCompany(JSON.stringify(c))
  const plan = {
    ...practice().plan,
    mission: { ...offers(c)[0], map: 0, count: 1, defend: false },
    team: c.team.map((s) => outfitted(c, s)),
    adversary: undefined,
    reserve: 1,
  }
  c.battle = { plan, commands: [], rules: campaignRules, tick: 0 }
  const b = new Battle(plan, campaignRules)
  const [demo, medic] = b.allies
  assert.equal(medic.traumaBag, true)
  assert.equal(demo.charges, 2)
  for (const u of b.allies) assert.ok(Math.abs(loadKg(u) - weight(issued(c, u.s.id))) < 1e-8)
  nominate(c, a.id, 'medic')
  assert.ok(c.team[0].demolition)
  play(b, 2 * hz)
  assert.equal(demo.charges, 1)
  Object.assign(medic, { reserve: false, x: demo.x, y: demo.y + 1, nextAid: 0 })
  Object.assign(demo, { down: true, bleeding: 1, fell: 0 })
  medic.squad.casualties.set(demo.s.id, b.time)
  assess(b, medic)
  assert.ok(medic.aid)
  cancelAid(b, medic)
  assert.ok(medic.kit)
  medic.nextAid = 0
  assess(b, medic)
  treat(b, medic, 6)
  assert.equal(medic.kit, false)
  b.finish('Secured')
  settle(c, b)
  assert.equal(c.reports[0].supplies?.chargesUsed, 1)
  assert.equal(c.reports[0].supplies?.used, 1)
  assert.equal(issued(c, a.id).filter((i) => i.slot === 'Charge').length, 1)
  assert.ok(issued(c, m.id).some((i) => i.id === bag.id))
})

test('only a ready charge takes priority over the quiet approach to cover', () => {
  for (const equipped of [true, false]) {
    const b = practice()
    const u = b.allies[0]
    if (!equipped) u.charges = 0
    play(b, hz / 2)
    assert.equal(!!u.breach, equipped)
    assert.equal(!!u.cover, !equipped)
    if (equipped) {
      u.lastThreat = b.time
      b.step()
      assert.equal(u.breach, undefined)
      assert.equal(u.charges, 2)
    }
  }
})
