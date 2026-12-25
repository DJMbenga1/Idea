import { millRules } from './fixtures'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hasRelationship } from '../src/career'
import { assignPair } from '../src/growth'
import {
  createCompany,
  loadCompany,
  advance,
  offers,
  hire,
  renameSoldier,
  settle,
  type Company,
} from '../src/campaign'
import { arrange, options, offDuty, together } from '../src/companyLife'
import { participant } from '../src/cooperation'
import { daylight } from '../src/environment'
import { service } from '../src/history'
import { radioLink, routine } from '../src/links'
import { campaignRules, type Plan, type Rules } from '../src/model'
import type { Contact } from '../src/perception'
import { occurred } from '../src/review'
import { defaults, toPlan, type Slot } from '../src/scenario'
import { serviceBook } from '../src/serviceBook'
import { Battle, hz, resume } from '../src/sim'
import {
  callDelay,
  exchange,
  nearbySupport,
  reputation,
  returnFavour,
  supportResult,
} from '../src/social'
import { contactCall } from '../src/team'

function deploy(c: Company, reserve = 0, rules: Rules = campaignRules) {
  const plan: Plan = {
    mission: offers(c)[0],
    team: structuredClone(c.team),
    route: 'Center',
    start: 'Advance',
    conditions: daylight,
    reserve,
  }
  c.battle = { plan, rules, tick: 0, commands: [] }
  return new Battle(plan, rules)
}
function win(c: Company, b = deploy(c)) {
  b.finish('Secured')
  settle(c, b)
}
test('a meeting changes both files, persists, uses one company slot and rejects stale requests', () => {
  const c = createCompany(83)
  hire(c, 2)
  arrange(c, 0, 0, 'Share a meal', 1)
  arrange(c, 0, 3, 'Share a meal', 1)
  arrange(c, 0, 1, 'Clear the air', 1)
  assert.equal(c.encounters, undefined)
  arrange(c, 0, 1, 'Rehearse calls', 1)
  arrange(c, 1, 2, 'Watch each other', 1)
  const saved = loadCompany(JSON.stringify(c))
  assert.equal(saved.encounters?.length, 1)
  assert.ok(together(saved.encounters![0], 1, 0))
  for (const s of saved.team.slice(0, 2)) {
    assert.match(serviceBook(saved, s), /Radio rehearsal/)
    assert.equal(s.links?.[1 - s.id].plan?.left, 3)
  }
  advance(saved)
  arrange(saved, 1, 0, 'Watch each other', 2)
  arrange(saved, 1, 2, 'Watch each other', 1)
  assert.equal(saved.encounters?.filter((e) => e.arranged).length, 1)
  arrange(saved, 1, 2, 'Watch each other', 2)
  assert.equal(saved.team[1].links?.[2].plan?.kind, 'Buddy check')
  assert.equal(saved.team[1].links?.[0].plan?.kind, 'Short calls')
})
test('the game refuses to arrange meetings during battles, medical drills or insolvency', () => {
  const c = createCompany(23)
  const s = c.team[0]
  s.days = 1
  arrange(c, 0, 1, 'Rehearse calls', 1)
  s.days = 0
  c.funds = -1
  arrange(c, 0, 1, 'Watch each other', 1)
  c.funds = 2000
  deploy(c)
  arrange(c, 0, 1, 'Share a meal', 1)
  assert.equal(c.encounters, undefined)
})
test('a hospital visit requires an available visitor, recognises his friend and leaves recovery to medical staff', () => {
  const c = createCompany(23)
  const [s, v] = c.team
  v.days = 3
  v.morale = 76
  s.training = true
  assert.equal(offDuty(c, []), undefined)
  s.training = false
  assert.equal(offDuty(c, [0]), undefined)
  assert.equal(offDuty(c, [1]), undefined)
  const saved = loadCompany(JSON.stringify(c))
  saved.team.reverse()
  const visit = offDuty(c, [])
  assert.equal(visit?.title, 'Infirmary visit')
  assert.equal(visit?.a, s.id)
  assert.deepEqual(visit, offDuty(saved, []))
  assert.equal(v.morale, 81)
  assert.equal(v.days, 3)
  assert.equal(offDuty(c, []), undefined)
})
test('a trusted colleague can put in a good word but cannot transfer his knowledge or field experience', () => {
  const c = createCompany(1988)
  hire(c, 2)
  const [a, b, v] = c.team
  a.links = { [v.id]: { proof: 2 } }
  a.trust = { [v.id]: 75 }
  const prior = reputation(b, v.id)
  const e = offDuty(c, [v.id])
  assert.equal(e?.vouchedFor, v.id)
  assert.ok(reputation(b, v.id) > prior)
  assert.equal(b.links, undefined)
  assert.equal(b.recollections, undefined)
  assert.equal(reputation(v, b.id), 50)
  assert.equal(
    c.files[v.id].events.some((row) => row.title.includes('A good word')),
    false,
  )
  c.day += 5
  assert.notEqual(offDuty(c, [v.id])?.vouchedFor, v.id)
})
test('a lost exchange can start a dispute, mediation eases it and real cooperation can rebuild the relationship', () => {
  const c = createCompany(1988)
  const [a, b] = c.team
  b.character!.Empathy = b.character!.Cooperation = 25
  const battle = deploy(c)
  supportResult(battle, battle.allies[0], 1, false)
  win(c, battle)
  assert.equal(a.links?.[1].plan?.kind, 'Friction')
  advance(c)
  assert.match(c.encounters!.at(-1)!.title, /argument/)
  assert.equal(b.links?.[0].plan?.kind, 'Friction')
  assert.ok(options(c, a, b).actions[0].reason)
  arrange(c, 1, 0, 'Clear the air', c.day)
  assert.equal(a.links?.[1].plan, undefined)
  assert.equal(b.links?.[0].plan, undefined)
  const next = deploy(c)
  supportResult(next, next.allies[0], 1, true)
  win(c, next)
  for (let i = 0; i < 3; i++) advance(c)
  assert.equal(c.encounters!.at(-1)!.title, 'A second chance')
})
test('a deep grudge survives one talk without forcing forgiveness on either soldier', () => {
  const c = createCompany(1988)
  const [a, b] = c.team
  service(a).resentment[b.id] = 63
  a.links = { [b.id]: { proof: 1, plan: routine('Friction', 1) } }
  arrange(c, b.id, a.id, 'Clear the air', c.day)
  assert.ok(a.history!.resentment[b.id] >= 25)
  assert.equal(b.history?.resentment[0], undefined)
  assert.equal(a.links[1].plan?.kind, 'Friction')
  assert.match(c.encounters![0].result, /Still at odds/)
})
test('a shared loss brings surviving friends together with a specific name and different grief', () => {
  const c = createCompany(1988)
  hire(c, 2)
  const [a, b, v] = c.team
  a.bonds![2] = 70
  b.bonds![2] = 65
  const battle = deploy(c)
  const lost = battle.allies[2]
  lost.dead = lost.down = true
  win(c, battle)
  service(a).guilt = 25
  service(b).guilt = 16
  const e = offDuty(c, [])
  assert.equal(e?.title, 'An empty chair')
  assert.ok(e?.context.includes(v.name))
  assert.ok(a.history!.guilt < 25 && b.history!.guilt < 16)
  assert.equal(e?.a === 2 || e?.b === 2, false)
})
test('only shared field time consumes a routine, and a casualty cannot pass his place to another soldier', () => {
  const c = createCompany(1988)
  arrange(c, 0, 1, 'Rehearse calls', 1)
  const old = deploy(c, 1)
  win(c, old)
  assert.equal(c.team[0].links![1].plan?.left, 3)
  c.team.reverse()
  const both = deploy(c)
  const plan = JSON.stringify(both.plan)
  win(c, both)
  assert.equal(c.team[0].links![0].plan?.left, 2)
  assert.equal(JSON.stringify(c.reports[0].record.plan), plan)
  const last = deploy(c)
  last.allies[0].dead = last.allies[0].down = true
  win(c, last)
  hire(c, 2)
  assert.equal(c.team[0].links?.[1], undefined)
  assert.equal(c.team[0].links?.[2], undefined)
  assert.equal(c.encounters?.[0].b, 1)
})
test('reliable help earns recognition once per operation in only one direction and a betrayal costs a step', () => {
  const c = createCompany(1988)
  for (let n = 1; n <= 3; n++) {
    const b = deploy(c)
    for (let i = 0; i < 2; i++) exchange(b, b.allies[0], 1, 'Report confirmed', 'Confirmed.')
    win(c, b)
    assert.equal(c.team[0].links?.[1].proof, n)
    assert.equal(c.team[1].links?.[0], undefined)
  }
  assert.equal(radioLink(c.team[0].links?.[1]), 'Familiar voice')
  const b = deploy(c)
  assert.equal(callDelay(b.allies[0], 1, 1), 0.88)
  assert.equal(callDelay(b.allies[1], 0, 1), 1)
  b.allies[0].friendlyHits.push(1)
  win(c, b)
  assert.equal(c.team[0].links?.[1].proof, 2)
  assert.equal(radioLink(c.team[0].links?.[1]), 'Friction')
})
test('short calls change one listener’s queued report, never creating a contact early or breaking radio silence', () => {
  const c = createCompany(1988)
  hire(c, 2)
  arrange(c, 0, 1, 'Rehearse calls', 1)
  const b = deploy(c)
  const [a, v, t] = b.allies
  Object.assign(v, { x: a.x + 1, y: a.y })
  Object.assign(t, { x: a.x - 1, y: a.y })
  const contact = { number: 9, x: a.x + 30, y: a.y, cue: 'Firing' } as Contact
  b.plan.radio = ['Silent', 'Full']
  contactCall(b, a, contact)
  assert.equal(b.signals.length, 0)
  b.plan.radio[0] = 'Full'
  // Without the radio he shouted instead, and that takes a breath too.
  a.nextCall = 0
  contactCall(b, a, contact)
  assert.ok(v.message!.at < t.message!.at)
  assert.equal(v.message!.seen, t.message!.seen)
  assert.deepEqual(v.message!.point, t.message!.point)
  assert.equal(v.mind.contacts.length, 0)
  assert.equal(v.social!.events.length, 0)
})
test('a buddy check catches earlier distress at a real cost, needs line of sight, and honours cooldown', () => {
  const c = createCompany(1988)
  arrange(c, 0, 1, 'Watch each other', 1)
  const b = deploy(c),
    [a, v] = b.allies
  b.tick = 5 * hz
  Object.assign(a, { x: 7, y: 32, stress: 24 })
  Object.assign(v, { x: 10, y: 32, stress: 0, cool: 0 })
  v.social!.values.Empathy = 50
  b.boxes = [{ x: 8.5, y: 32, w: 1, d: 4, h: 3, kind: 'stone' }]
  nearbySupport(b, a)
  assert.equal(a.stress, 24)
  b.boxes = []
  b.tick += hz
  nearbySupport(b, a)
  assert.ok(a.stress < 24)
  assert.equal(v.cool, 0.45)
  assert.ok(occurred(b, v, 'bond'))
  assert.ok(occurred(b, a, 'bond'))
  a.stress = 24
  b.tick += hz
  nearbySupport(b, a)
  assert.equal(a.stress, 24)
})
test('a soldier can return a favour by offering cover, but still rules out an unavailable colleague', () => {
  const c = createCompany(1988)
  hire(c, 2)
  const b = deploy(c)
  const [u, a, d] = b.allies
  b.boxes = []
  Object.assign(u, { x: 10, y: 32 })
  Object.assign(a, { x: 10, y: 31 })
  Object.assign(d, { x: 10, y: 33 })
  u.social!.values.Empathy = 95
  u.social!.trust[1] = 50
  const choose = () => participant(b, u, { x: 30, y: 30 } as Contact, false)?.mate
  assert.equal(choose(), a)
  exchange(b, u, d.s.id, 'Reassured', 'Stay steady.')
  assert.equal(choose(), d)
  d.pinned = true
  assert.equal(choose(), a)
  d.pinned = false
  returnFavour(b, u, d)
  assert.equal(choose(), a)
  assert.ok(occurred(b, u, 'bond'))
})
// Use the original Relationships preset. The v0.9.5 knee injury takes
// Petric out of action before the scheduled check-in at 9.60 s.
function mill(kind?: Slot['routine'], rules: Rules = '0.9.3') {
  const setup = defaults(daylight)
  Object.assign(setup.teams[0].roster[0], { rememberFace: 3, routine: kind })
  const plan = toPlan(setup, true),
    b = new Battle(plan, rules)
  while (!b.outcome && b.tick < 10 * hz) b.step()
  return b
}
test('Petric receives an earlier check-in at Belov Mill, fully replayable without altering 0.9.2', () => {
  const b = mill('Buddy check')
  const [voss, , , petric] = b.allies
  assert.ok(voss.social!.events.some((e) => e.kind === 'Buddy check' && e.peer === petric.s.id))
  const replay = resume({ rules: b.rules, plan: b.plan, tick: b.tick, commands: [] }, false)
  assert.deepEqual(replay.allies[0].social!.events, voss.social!.events)
  const old = mill('Buddy check', '0.9.2'),
    plain = mill()
  assert.equal(old.revision, 23)
  assert.deepEqual(old.allies[0].social!.events, plain.allies[0].social!.events)
  assert.ok(plain.allies[0].social!.events.every((e) => e.kind !== 'Buddy check'))
  assert.ok(petric.stress < plain.allies[3].stress || petric.human.fear < plain.allies[3].human.fear)
})
test('a buddy check never targets an incapacitated teammate in the combined rules', () => {
  const b = mill('Buddy check', millRules)
  const [voss, , , petric] = b.allies
  assert.ok(petric.down && petric.wounds.some((w) => w.severed))
  assert.ok(voss.social!.links?.[petric.s.id])
  assert.ok(!voss.social!.events.some((e) => e.kind === 'Buddy check' && e.peer === petric.s.id))
})
test('the first real use of a routine stays on the original conversation after repeated operations', () => {
  const c = createCompany(1988)
  arrange(c, 0, 1, 'Rehearse calls', 1)
  const b = deploy(c)
  b.tick = 8 * hz
  exchange(b, b.allies[0], 1, 'Short calls', 'Recognised Hayes.')
  b.tick = 5 * hz
  exchange(b, b.allies[1], 0, 'Short calls', 'Recognised Voss.')
  win(c, b)
  const first = c.encounters?.[0].field!
  assert.equal(first.id, 1)
  assert.equal(first.time, 5)
  assert.equal(first.name, c.reports[0].record.plan.mission.name)
  const next = deploy(c)
  exchange(next, next.allies[0], 1, 'Short calls', 'Later.')
  win(c, next)
  win(c)
  assert.equal(c.team[0].links?.[1]?.plan, undefined)
  const saved = loadCompany(JSON.stringify(c))
  assert.deepEqual(saved.encounters?.[0].field, first)
})
test('switching the simulation to 0.9.2 keeps old habits and memories and suppresses off-duty routines', () => {
  const setup = defaults(daylight)
  const a = setup.teams[0].roster[0]
  a.habit = 'Checks reports'
  a.memory = 'Verified call'
  a.rememberFace = 3
  a.routine = 'Short calls'
  const plan = toPlan(setup, '0.9.2')
  assert.equal(plan.team[0].links, undefined)
  assert.equal(plan.team[0].habit, a.habit)
  assert.equal(plan.team[0].recollections?.[0].peer, 3)
  const b = new Battle(plan, '0.9.2')
  assert.equal(b.allies[0].social?.links, undefined)
  assert.equal(b.allies[0].impressions?.habit, a.habit)
})

test('former partners retain their links after renaming, even with duplicate callsigns', () => {
  const c = createCompany(83)
  hire(c, 2)
  renameSoldier(c, 2, 'Kite')
  assignPair(c, 0, 2)
  assignPair(c, 0)
  renameSoldier(c, 2, 'Rook')
  renameSoldier(c, 1, 'Kite')
  const restored = loadCompany(JSON.stringify(c))
  const file = restored.files[0]
  assert.ok(hasRelationship(file, restored.team[2]))
  assert.ok(!hasRelationship(file, restored.team[1]))
  assert.equal(file.events.at(-1)!.title, 'Partnership ended · Kite')
  renameSoldier(restored, 1, 'Rook')
  assert.ok(!hasRelationship(file, restored.team[1]))
})

test('legacy partnership entries still identify the original operator after a rename', () => {
  const c = createCompany(83)
  hire(c, 2)
  c.files[0].events.push({ day: 1, kind: 'Relationship', title: 'Partnered with Noah Cole', detail: '' })
  renameSoldier(c, 2, 'Kite')
  renameSoldier(c, 1, 'Noah Cole')
  assert.ok(hasRelationship(c.files[0], c.team[2]))
  assert.ok(!hasRelationship(c.files[0], c.team[1]))
})
