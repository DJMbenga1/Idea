import assert from 'node:assert/strict'
import { openYard } from '../src/annals'
import { test } from 'node:test'
import {
  advance,
  available,
  bankrupt,
  campaignPlan,
  createCompany,
  hire,
  loadCompany,
  offers,
  settle,
  strength,
  wages,
  type Company,
} from '../src/campaign'
import { memberById } from '../src/career'
import { openCase, reply } from '../src/management'
import { campaignRules, ready, type Rules } from '../src/model'
import { serviceBook } from '../src/serviceBook'
import { mediators, resolveChallenge, walkers } from '../src/mutiny'
import { Battle, hz, resume } from '../src/sim'
import { resisting, refuse } from '../src/resolve'
import { observeAllies } from '../src/temperament'
import { updateSquad } from '../src/squad'
import { grudge } from '../src/loyalties'

const reload = (c: Company) => loadCompany(JSON.stringify(c))
function hearing(seed = 1986, size = 3) {
  const c = createCompany(seed)
  // One grievance at a time. What an evening does to a dispute is tested in yard.test.ts.
  openYard(c).still = true
  for (let i = 2; i < size; i++) hire(c, i)
  reply(c, openCase(c, 'pay', 1)!.dispatch!.serial, 'promise')
  for (let i = 0; i < 7; i++) advance(c)
  assert(!c.challenges)
  return c
}
function dispute(seed = 1986, size = 3) {
  const c = hearing(seed, size)
  reply(c, openCase(c, 'review', 1)!.dispatch!.serial, 'refuse')
  advance(c)
  return c
}
function start(c: Company, rules: Rules = campaignRules) {
  const plan = structuredClone(
    campaignPlan(
      c,
      // A rescue brings its own casualties, and forbids leaving them.
      offers(c).find((m) => !m.rescue)!,
      c.team,
      {
        route: 'Center',
        start: 'Advance',
        reserve: 0,
        preparations: { 2: { pace: 'Hustle', fire: 'Snap' } },
      },
      rules,
    ),
  )
  c.battle = { plan, rules, commands: [], tick: 0 }
  return new Battle(plan, rules)
}
function settleOnce(c: Company, b: Battle) {
  if (!b.outcome) b.finish('Secured')
  settle(c, b)
  const saved = JSON.stringify(c)
  settle(c, b)
  assert.equal(JSON.stringify(c), saved)
}
function breach() {
  const c = createCompany(1990)
  c.funds = 300000
  for (const id of [2, 3]) hire(c, id)
  const b = start(c)
  b.tick = 5 * hz
  b.allies[2].friendlyHits.push(0)
  settleOnce(c, b)
  return c
}

test('a broken pay hearing spreads one friend per evening and can empty a company without a scripted departure', () => {
  const c = dispute()
  const p = c.challenges![0]
  assert.equal(p.due, c.day + 2)
  assert.deepEqual(
    p.members.map((m) => [m.id, m.via]),
    [
      [1, undefined],
      [0, 1],
    ],
  )
  assert.deepEqual(
    c.team.filter(ready).map((v) => v.id),
    [2],
  )
  assert.throws(() => start(c), /unavailable/)
  const wagesBefore = wages(c)
  const v = reload(c)
  v.team.reverse()
  advance(c)
  advance(v)
  assert.deepEqual(c.challenges, v.challenges)
  assert.deepEqual(
    p.members.map((m) => m.via),
    [undefined, 1, 0],
  )
  assert.equal(wages(c), wagesBefore)
  assert(!c.team.some(ready))
  const d = reload(c)
  advance(d)
  assert(!d.challenges)
  assert.equal(d.team.length, 0)
  assert.equal(d.deserted!.length, 3)
  assert.equal(d.fallen.length, 0)
  assert(!d.retired?.length)
  assert.equal(strength(d), 0)
  assert.equal(wages(d), 0)
  assert.equal(d.leader, -1)
  assert(d.stores.items.every((i) => i.holder == null))
  assert.equal(d.funds, c.funds - wagesBefore)
  assert(!bankrupt(d))
  const restored = reload(d)
  for (const s of restored.deserted!) {
    assert.equal(memberById(restored, s.id), s)
    assert.match(serviceBook(restored, s), /Deserted/)
    assert.equal(restored.files[s.id].dissent?.departure?.with.length, 2)
    assert(!restored.management.terms[s.id])
    assert(!restored.pool.some((v) => v.id === s.id))
  }
  const recruit = available(restored).find((v) => v.fee <= restored.funds)!
  hire(restored, recruit.id)
  assert.equal(restored.leader, recruit.id)
  assert.equal(strength(restored), 1)
  assert.equal(start(restored).allies[0].s.id, recruit.id)
})
test('a kept hearing prevents the dispute and a late settlement changes pay only once', () => {
  const c = hearing()
  reply(c, openCase(c, 'review', 1)!.dispatch!.serial, 'promote')
  advance(c)
  assert.equal(c.challenges, undefined)
  const v = dispute()
  advance(v)
  const before = wages(v)
  const p = v.challenges![0]
  assert(resolveChallenge(v, 1, 'Accept'))
  assert(!resolveChallenge(v, 1, 'Accept'))
  assert.equal(wages(v), before + p.raise!)
  assert(!v.challenges)
  assert(v.team.every(ready))
  advance(v)
  assert(!v.deserted)
})
test('a solitary deserter leaves a partner behind, with an empty position and no phantom equipment', () => {
  const c = dispute(1986, 4)
  const [voss, hayes] = c.team
  assert.deepEqual(walkers(c, c.challenges![0]), [hayes.id])
  advance(c)
  voss.partner = hayes.id
  hayes.partner = voss.id
  const morale = voss.morale
  advance(c)
  assert.deepEqual(
    c.deserted?.map((v) => v.id),
    [1],
  )
  assert(!voss.partner)
  assert.equal(hayes.partner, undefined)
  assert(voss.morale < morale)
  assert(c.files[0].life?.log.some((e) => e.title === 'Left behind'))
  assert(c.stores.items.some((i) => i.holder === 0))
  assert(!c.stores.items.some((i) => i.holder === 1))
})
test('a trusted outsider can bring back a supporter once, without clearing the original complaint', () => {
  const c = dispute(1998)
  const p = c.challenges![0]
  assert.deepEqual(
    mediators(c, p).map((x) => [x.s.id, x.returns]),
    [[2, [0]]],
  )
  assert(!resolveChallenge(c, p.origin, 'Mediate', 1))
  assert(resolveChallenge(c, 1, 'Mediate', 2))
  assert(!resolveChallenge(c, 1, 'Mediate', 2))
  assert(c.team[2].restDay)
  assert(ready(c.team[0]))
  assert.deepEqual(
    p.members.map((m) => m.id),
    [1],
  )
  advance(c)
  assert.deepEqual(
    p.members.map((m) => m.id),
    [1],
  )
  assert(resolveChallenge(c, 1, 'Accept'))
})
test('a severe refusal survives order cycling, silence, a saved checkpoint and the end of the old timer', () => {
  const c = breach()
  const b = start(c)
  const cole = b.allies[2]
  while (b.time < 3) b.step()
  assert(resisting(b, cole))
  assert.equal(cole.squad.refusal?.until, undefined)
  assert.equal(cole.preparation?.pace, 'Hustle')
  assert.equal(cole.preparation?.fire, 'Snap')
  const view = resume(JSON.parse(JSON.stringify({ ...c.battle, tick: b.tick })), false)
  assert.deepEqual(view.allies[2].squad.refusal, cole.squad.refusal)
  for (const order of ['Hold', 'Balanced', 'Advance'] as const) {
    b.pending = { order, due: b.tick }
    b.transmit()
    assert(resisting(b, cole))
  }
  b.tick = 12 * hz
  updateSquad(b, cole)
  assert.equal(b.mode(cole), 'Hold')
  assert.equal(cole.squad.status, 'Refusing')
  assert.equal(cole.reflection!.events.filter((e) => e.kind === 'Insubordination').length, 1)
  const legacy = new Battle(b.plan, '0.25.0')
  while (legacy.time < 8) legacy.step()
  assert.equal(legacy.mode(legacy.allies[2]), 'Advance')
  b.pending = { order: 'Withdraw', due: b.tick }
  b.transmit()
  b.tick += 4 * hz
  assert(!resisting(b, cole))
})
test('relieving the rejected commander ends the field standoff but leaves a record of it', () => {
  const c = breach(),
    b = start(c)
  const cole = b.allies[2]
  while (b.time < 2) b.step()
  assert(resisting(b, cole))
  cole.squad.pending = { from: 1, sent: 1, due: 1.75, formation: 'Line', interval: 3, misheard: false }
  updateSquad(b, cole)
  assert(!resisting(b, cole))
  assert.equal(cole.squad.commander, 1)
  assert(cole.reflection!.events.some((e) => e.kind === 'Insubordination'))
})
test('field defiance becomes a demand to relieve the leader. Accepting costs four days of availability and trust', () => {
  const c = breach(),
    b = start(c)
  while (b.time < 3) b.step()
  settleOnce(c, b)
  const p = c.challenges![0]
  assert.equal(p.against, 0)
  assert.equal(p.origin, 2)
  const leader = c.team[0]
  const before = leader.morale
  assert(!ready(c.team[2]))
  assert(resolveChallenge(c, 2, 'Accept'))
  assert.equal(leader.morale, before - 12)
  assert.equal(leader.stoodDown, 4)
  assert.notEqual(c.leader, 0)
  assert(!c.challenges)
  assert(grudge(c, c.team[2], 0))
  for (let i = 0; i < 4; i++) {
    assert(!ready(leader))
    advance(c)
  }
  assert(ready(leader))
})
test('only a visible break with the same commander can win a clique follower in the field', () => {
  const c = breach(),
    b = start(c)
  const [leader, ally, cole] = b.allies
  b.tick = hz
  assert(refuse(b, cole, leader.s.id, false))
  ally.reflection!.ties = {
    discipline: 10,
    peers: { 2: { name: 'Cole', day: 1, circle: true, loyalty: 7 } },
  }
  ally.social!.trust[0] = 50
  ally.social!.trust[2] = 80
  ally.stress = 32
  ally.mind.allies = []
  assert(!refuse(b, ally, 0, false))
  Object.assign(ally, { x: 14, y: 35, face: 0 })
  Object.assign(cole, { x: 15, y: 35 })
  observeAllies(b, ally, { range: 40, half: Math.PI })
  assert.equal(ally.mind.allies.find((v) => v.id === 2)?.rebelAgainst, 0)
  assert(!refuse(b, ally, 3, false))
  assert(refuse(b, ally, 0, false))
  assert.equal(ally.squad.refusal?.backing, 2)
  assert(ally.reflection!.events.some((v) => v.kind === 'Mutiny' && v.peer === 2))
  settleOnce(c, b)
  const p = c.challenges!.find((v) => v.origin === 2)!
  assert.equal(p.members.find((m) => m.id === 1)?.via, 2)
  assert(walkers(c, p).includes(1))
})
