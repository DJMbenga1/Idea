import { millRules } from './fixtures'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rest } from '../src/aftercare'
import { morningResponse, sleepDelay } from '../src/alertness'
import { advance, createCompany, loadCompany, offers, settle } from '../src/campaign'
import { options } from '../src/companyLife'
import { daylight } from '../src/environment'
import { service } from '../src/history'
import { campaignRules, ready, type Soldier, type Rules } from '../src/model'
import { debt, recordNight, relief, takeShift } from '../src/nights'
import type { Contact } from '../src/perception'
import { occurred } from '../src/review'
import { defaults, toPlan } from '../src/scenario'
import { serviceBook } from '../src/serviceBook'
import { Battle, hz, resume } from '../src/sim'
import { reputation } from '../src/social'

function remember(s: Soldier) {
  s.outlook = {
    strain: 16,
    traces: [
      {
        kind: 'Grief',
        peer: 7,
        name: 'Kovac',
        day: 1,
        operation: 'Nightjar',
        map: 2,
        count: 1,
        strength: 65,
        detail: 'Lost a friend.',
      },
    ],
  }
}
function pair() {
  const c = createCompany(1990)
  const [a, b] = c.team
  a.partner = b.id
  b.partner = a.id
  a.sleep = { debt: 5, day: 1 }
  return { c, a, b }
}
test('the same loss costs two people different amounts of sleep and can return on the second night', () => {
  const c = createCompany(1990)
  const [a, b] = c.team
  remember(a)
  remember(b)
  a.character!.Sensitivity = 85
  b.character!.Sensitivity = 25
  c.files[0].traits.coping = 4
  c.files[1].traits.coping = 18
  advance(c)
  assert.ok(debt(a) > debt(b))
  assert.equal(c.files[0].nights?.[0].pattern, 'Early')
  assert.match(c.files[0].nights![0].cause, /Kovac · Nightjar/)
  advance(c)
  const second = c.files[0].nights![1]
  assert.match(second.cause, /Second night/)
  assert.equal(second.origin, 1)
  assert.match(second.quote, /Kovac/)
  assert.notEqual(second.quote, c.files[0].nights![0].quote)
  assert.ok(debt(a) <= 8)
  assert.equal(c.files[0].tours.length, 0)
})
test('protected rest breaks a disturbed night and clears up to seven hours without erasing the loss', () => {
  const { c, a } = pair()
  a.sleep!.debt = 8
  remember(a)
  rest(c, 0)
  assert.equal(ready(a), false)
  advance(c)
  assert.equal(debt(a), 1)
  assert.equal(a.outlook!.traces[0].kind, 'Grief')
  assert.equal(c.files[0].nights![0].lost, 0)
  assert.match(c.files[0].nights![0].quote, /my pack/)
  assert.equal(ready(a), true)
  assert.equal(sleepDelay(a), 0)
})
test('the morning belongs to the day it ends on, and detailed history stays out of the plan', () => {
  const { c, a } = pair()
  advance(c)
  const f = c.files[0]
  recordNight(a, f, c.day, false, false)
  assert.equal(f.mornings?.count, 1)
  assert.equal(debt(a), 2)
  for (let i = 0; i < 17; i++) advance(c)
  assert.equal(f.nights?.length, 14)
  assert.equal(f.mornings?.count, 18)
  assert.equal(f.nights?.at(-1)?.day, c.day)
  assert.ok(!('nights' in a))
  const copy = loadCompany(JSON.stringify(c))
  assert.deepEqual(copy.files[0].nights, f.nights)
  assert.match(serviceBook(c, a), /of 18 mornings tired/)
})
test('training takes away recovery time even on a quiet day', () => {
  const { c, a, b } = pair()
  b.sleep = { debt: 5, day: 1 }
  b.training = true
  advance(c)
  assert.equal(debt(a), 2)
  assert.equal(debt(b), 4)
})
test('a volunteer incurs a cost, changes both files and uses the same meeting as off-duty activity', () => {
  const { c, a, b } = pair()
  const prior = reputation(a, 1)
  assert.equal(relief(c, a)?.kind, 'Partner')
  takeShift(c, 0, 1, c.day)
  assert.equal(debt(a), 3)
  assert.equal(debt(b), 1)
  assert.equal(a.sleep?.cover, 1)
  assert.equal(reputation(a, 1), prior + 2)
  assert.ok(options(c, a, b).blocked)
  for (const v of [a, b]) assert.match(c.files[v.id].events.at(-1)!.title, /morning watch/)
  const frozen = JSON.stringify(c)
  takeShift(c, 0, 1, c.day)
  assert.equal(JSON.stringify(c), frozen)
  advance(c)
  assert.equal(a.sleep?.cover, undefined)
  assert.ok(options(c, a, b).blocked)
})
test('a returning favour remembers the prior shift and cannot bypass the cooldown', () => {
  const { c, a, b } = pair()
  takeShift(c, 0, 1, c.day)
  advance(c)
  b.sleep = { debt: 4, day: c.day }
  const offer = relief(c, b)!
  assert.equal(offer.v, a)
  assert.match(offer.line, /14 Mar/)
  assert.ok(offer.blocked)
})
test('trust is mutual, and exhausted, injured or resentful volunteers are unavailable', () => {
  for (const change of [
    (s: Soldier) => (s.trust = { 0: 20 }),
    (s: Soldier) => (s.sleep = { day: 1, debt: 2 }),
    (s: Soldier) => (s.days = 1),
    (s: Soldier) => (service(s).resentment[0] = 35),
    (s: Soldier) => (s.outlook = { strain: 40, traces: [] }),
  ]) {
    const { c, a, b } = pair()
    change(b)
    assert.equal(relief(c, a), undefined)
    takeShift(c, 0, 1, c.day)
    assert.equal(debt(a), 5)
  }
})
test('shift offers cannot be accepted for the wrong day, the wrong peer or after launch', () => {
  const { c, a } = pair()
  takeShift(c, 0, 1, 0)
  takeShift(c, 0, 8, c.day)
  assert.equal(debt(a), 5)
  c.battle = {
    plan: {
      mission: offers(c)[0],
      team: structuredClone(c.team),
      start: 'Advance',
      route: 'Center',
      reserve: 0,
    },
    tick: 0,
    rules: campaignRules,
    commands: [],
  }
  takeShift(c, 0, 1, c.day)
  assert.equal(debt(a), 5)
})
function fight(rules: Rules = campaignRules) {
  const { c, a } = pair()
  a.sleep!.cover = 1
  const plan = {
    mission: offers(c)[0],
    team: structuredClone(c.team),
    start: 'Advance' as const,
    route: 'Center' as const,
    reserve: 0,
  }
  const b = new Battle(plan, rules)
  const [u, v] = b.allies
  v.x = u.x + 0.1
  v.y = u.y
  b.tick = hz
  const contact = { visible: true, cued: false, id: 42 } as Contact
  v.mind.contacts.push({ ...contact })
  return { b, u, v, c, contact, plan }
}
test('a watch partner can only prompt on a shared, visible contact at speaking distance', () => {
  const { b, u, v, contact } = fight()
  assert.equal(morningResponse(b, u, { ...contact, visible: false }, 0.4), 0.4)
  const result = morningResponse(b, u, contact, 0.4)
  assert.ok(Math.abs(result - 0.49) < 1e-8)
  assert.equal(u.reflection?.events[0].kind, 'Watch partner')
  assert.equal(u.reflection?.events[0].peer, v.s.id)
  assert.equal(u.mind.contacts.length, 0)
  assert.ok(occurred(b, u, 'reminder'))
})
test('the volunteer cannot help across floors, at range, while pinned or with a different sighting', () => {
  for (const issue of ['floor', 'distance', 'pinned', 'different', 'unseen', 'reserve', 'down']) {
    const { b, u, v, contact } = fight()
    if (issue === 'floor') v.lift = 2
    if (issue === 'distance') v.x += 11
    if (issue === 'pinned') v.pinned = true
    if (issue === 'different') v.mind.contacts[0].id = 43
    if (issue === 'unseen') v.mind.contacts[0].visible = false
    if (issue === 'reserve') v.reserve = true
    if (issue === 'down') v.down = true
    morningResponse(b, u, contact, 0.4)
    assert.equal(u.reflection?.events[0].kind, 'Sleep loss', issue)
  }
})
test('warning halves a lapse, exhaustion can cause one more after 25 seconds, and no more', () => {
  const { b, u, contact } = fight()
  delete u.s.sleep!.cover
  assert.ok(Math.abs(morningResponse(b, u, { ...contact, cued: true }, 0.4) - 0.495) < 1e-8)
  b.tick += hz * 24
  assert.equal(morningResponse(b, u, contact, 0.4), 0.4)
  b.tick += hz
  assert.ok(morningResponse(b, u, contact, 0.4) > 0.4)
  b.tick += hz * 50
  assert.equal(morningResponse(b, u, contact, 0.4), 0.4)
  assert.equal(u.reflection!.events.length, 2)
})
test('older battles and legacy companies gain no invented sleep history', () => {
  const { b, u, contact, plan, c } = fight('0.9.5')
  assert.equal(b.revision, 26)
  assert.equal(morningResponse(b, u, contact, 0.4), 0.4)
  c.battle = { plan, tick: 0, rules: '0.9.5', commands: [] }
  b.finish('Secured')
  settle(c, b)
  assert.equal(c.files[0].nights, undefined)
  const saved = loadCompany(JSON.stringify(c))
  advance(saved)
  assert.equal(saved.files[0].nights!.length, 1)
})
test('v0.9.5 Playground retains previous experiences but neither sleep nor a volunteer', () => {
  const setup = defaults(daylight)
  Object.assign(setup.teams[0].roster[0], {
    outlook: 'Under fire',
    drill: 'Contact check',
    debt: 7,
    watch: true,
  })
  const plan = toPlan(setup, '0.9.5')
  assert.equal(plan.team[0].sleep, undefined)
  assert.equal(plan.team[0].outlook?.traces[0].kind, 'Under fire')
  assert.equal(plan.team[0].prepared![0].drill, 'Contact check')
})
test('first contact at Belov Mill is delayed 0.22 s and replays from the original immutable plan', () => {
  const setup = defaults(daylight)
  setup.seed = 42825
  const plain = new Battle(toPlan(setup, true), millRules)
  setup.teams[0].roster[0].debt = 6
  const plan = toPlan(setup, true)
  const before = structuredClone(plan)
  const b = new Battle(plan, millRules)
  while (!b.outcome && b.time < 16.125) {
    b.step()
    plain.step()
  }
  const voss = b.allies[0]
  assert.ok(occurred(b, voss, 'reminder'))
  assert.ok(Math.abs(voss.mind.readyAt - plain.allies[0].mind.readyAt - 0.22) < 1e-8)
  assert.deepEqual(plan, before)
  const replay = resume(
    { rules: millRules, plan: JSON.parse(JSON.stringify(plan)), tick: b.tick, commands: [] },
    false,
  )
  assert.deepEqual(replay.allies[0].reflection, voss.reflection)
})
