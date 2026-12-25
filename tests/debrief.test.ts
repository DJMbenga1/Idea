import { openYard } from '../src/annals'
import { millRules } from './fixtures'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advance, createCompany, hire, loadCompany, offers, settle, type Company } from '../src/campaign'
import { canReview, concerns, progress, review } from '../src/debrief'
import { participant } from '../src/cooperation'
import { daylight } from '../src/environment'
import { witness } from '../src/human'
import { memoryOf, strength, type Habit, type MemoryKind } from '../src/impressions'
import { campaignRules, type Plan, type Rules } from '../src/model'
import type { Contact } from '../src/perception'
import { occurred } from '../src/review'
import { defaults, member, toPlan } from '../src/scenario'
import { serviceBook } from '../src/serviceBook'
import { Battle, hz, resume } from '../src/sim'
import {
  aidReach,
  careExchange,
  disposition,
  exchange,
  nearbySupport,
  supportResult,
} from '../src/social'

function deploy(c: Company, reserve = 0, rules: Rules = campaignRules) {
  const plan: Plan = {
    mission: offers(c)[0],
    team: structuredClone(c.team),
    route: 'Center',
    start: 'Advance',
    conditions: daylight,
    reserve,
  }
  const b = new Battle(plan, rules)
  c.battle = { plan, rules: b.rules, tick: 0, commands: [] }
  return b
}
function win(c: Company, b = deploy(c)) {
  b.finish('Secured')
  settle(c, b)
}
function replayMill(incident?: MemoryKind, face = 3, habit?: Habit, rules: Rules = millRules) {
  const setup = defaults(daylight),
    slot = setup.teams[0].roster[0]
  slot.character = { ...disposition(member(slot, 0)), Initiative: 50 }
  slot.rememberFace = face
  if (incident !== 'Witnessed loss') slot.memory = incident
  slot.habit = habit
  const b = new Battle(toPlan(setup, true), rules)
  while (b.tick < 293 && !b.outcome) b.step()
  return b
}

test('one verified call from Petric changes Voss’s choice at 7.325 seconds, while an identical memory of someone else does not', () => {
  const neutral = replayMill(),
    known = replayMill('Verified call'),
    wrong = replayMill('Verified call', 1)
  const choice = (b: Battle) => b.allies[0].mind.options[0]
  assert.equal(choice(neutral).title, 'Advance')
  assert.equal(choice(known).title, 'Check contact')
  assert.equal(choice(known).factors['Verified call'], 7)
  assert.deepEqual(choice(neutral), choice(wrong))
  assert.equal(known.allies[0].target, undefined)
  assert.equal(known.allies[0].shots, 0)
  assert.equal(known.allies[0].s.trust?.[1], neutral.allies[0].s.trust?.[1])
  assert.equal(occurred(known, known.allies[0], 'memory'), true)
  assert.equal(occurred(wrong, wrong.allies[0], 'memory'), false)
})

test('memory and habit stops can coincide, rewind and replay with their scores and never affect legacy battles', () => {
  const b = replayMill('Verified call', 3, 'Checks reports')
  assert.ok(occurred(b, b.allies[0], 'memory') && occurred(b, b.allies[0], 'habit'))
  const plan = structuredClone(b.plan)
  while (b.tick < 400 && !b.outcome) b.step()
  const r = resume({ plan, tick: b.tick, commands: [], rules: b.rules }, false)
  const states = (f: Battle) =>
    f.units.map((u) => [u.impressions, u.social?.events, u.mind.options, u.x, u.y])
  assert.deepEqual(states(r), states(b))
  assert.deepEqual(b.plan, plan)
  assert.equal(b.allies[0].social?.events.filter((e) => e.kind === 'Remembered').length, 1)
  const old = replayMill('Verified call', 3, 'Checks reports', '0.9.1')
  assert.equal(old.allies[0].impressions, undefined)
  assert.deepEqual(old.allies[0].mind.options, replayMill().allies[0].mind.options)
})

test('a colleague can be reliable on the radio yet unreliable for cover and renew only one memory', () => {
  const c = createCompany(1988),
    b = deploy(c),
    [u] = b.allies
  exchange(b, u, 1, 'Report confirmed', 'Spotted.')
  supportResult(b, u, 1, false)
  win(c, b)
  const other = c.team[1]
  assert.deepEqual(other.recollections, [])
  const saved = loadCompany(JSON.stringify(c))
  const second = deploy(saved)
  const v = second.allies[0]
  assert.equal(memoryOf(v, 1, 'Radio')?.kind, 'Verified call')
  assert.equal(memoryOf(v, 1, 'Cover')?.kind, 'Lost cover')
  supportResult(second, v, 1, true)
  win(saved, second)
  assert.equal(saved.team[0].recollections?.length, 2)
  assert.equal(saved.team[0].recollections?.find((m) => m.kind === 'Verified call')?.left, 2)
  assert.equal(saved.team[0].recollections?.find((m) => m.kind === 'Kept cover')?.left, 4)
  assert.equal(saved.reports[0].record.plan.team[0].recollections?.[0].kind, 'Lost cover')
  assert.equal(saved.files[0].tours[0].exchanges?.[1].kind, 'Cover lost')
})

test('time apart, reserve duty and swapping slots cannot transfer or consume another person’s memory', () => {
  const c = createCompany(1988)
  const b = deploy(c)
  exchange(b, b.allies[0], 1, 'Report confirmed', 'Confirmed.')
  win(c, b)
  advance(c)
  win(c, deploy(c, 1))
  assert.equal(c.team[0].recollections?.[0].left, 3)
  c.team.reverse()
  for (let i = 2; i >= 0; i--) {
    const next = deploy(c),
      voss = next.allies[1]
    assert.equal(memoryOf(voss, 1, 'Radio')?.left, i + 1)
    win(c, next)
    assert.equal(c.team[1].recollections?.[0]?.left ?? 0, i)
  }
  assert.equal(c.files[0].tours[0].exchanges?.[0].text, 'Confirmed.')
})

test('a memory of lost cover can change an actual choice between available teammates, with its source recorded', () => {
  const c = createCompany(1988)
  const b = deploy(c)
  supportResult(b, b.allies[0], 1, false)
  win(c, b)
  hire(c, 2)
  const service = c.team[0]
  service.bonds = {}
  service.trust = { 1: 50, 2: 50 }
  const next = deploy(c),
    [u, a, d] = next.allies
  next.boxes = []
  Object.assign(u, { x: 10, y: 32 })
  Object.assign(a, { x: 10, y: 31 })
  Object.assign(d, { x: 10, y: 33 })
  const choose = () => participant(next, u, { x: 30, y: 30 } as Contact, true)?.mate
  assert.equal(choose(), d)
  assert.equal(u.social?.events.find((e) => e.kind === 'Remembered')?.sourceDay, 1)
  d.pinned = true
  assert.equal(choose(), a)
  win(c, next)
  assert.match(serviceBook(c, service), /href="#d1">Original incident/)
})

test('coaching needs evidence, completes on another day and records a durable choice', () => {
  const c = createCompany(1988),
    f = c.files[0],
    s = c.team[0]
  const b = deploy(c)
  exchange(b, b.allies[0], 1, 'Report confirmed', 'Yes.')
  exchange(b, b.allies[0], 1, 'Report confirmed', 'Again.')
  win(c, b)
  assert.equal(progress(f, 'Checks reports'), 1)
  assert.ok(canReview(s, f))
  review(c, 0, 1, 'Takes the lead')
  assert.equal(f.tours[0].review?.feedback, undefined)
  review(c, 0, 1, 'Checks reports')
  review(c, 0, 1, 'Checks reports')
  assert.equal(progress(f, 'Checks reports'), 2)
  assert.equal(s.habit, undefined)
  assert.equal(canReview(s, f), false)
  const next = deploy(c)
  exchange(next, next.allies[0], 1, 'Report confirmed', 'Seen.')
  win(c, next)
  assert.equal(s.habit, 'Checks reports')
  assert.equal(f.emphasis, undefined)
  assert.equal(c.reports[0].record.plan.team[0].habit, undefined)
  assert.equal(loadCompany(JSON.stringify(c)).team[0].habit, s.habit)
  assert.match(serviceBook(c, s), /Coached · Checks reports/)
})

test('a difficult conversation competes with coaching, softens strain once and cannot change the past', () => {
  const c = createCompany(1988),
    s = c.team[0],
    f = c.files[0]
  // Left to themselves they might settle it, or make it worse, the same night.
  openYard(c).still = true
  const b = deploy(c)
  b.allies[0].friendlyHits.push(1)
  b.allies[0].hold = 4
  win(c, b)
  const memory = concerns(s, f.tours[0])[0]
  const before = JSON.stringify(c.reports)
  assert.equal(strength(memory), -14)
  review(c, 0, 1, memory)
  review(c, 0, 1, 'Takes the lead')
  review(c, 0, 1, memory)
  assert.equal(strength(memory), -7)
  assert.equal(progress(f, 'Takes the lead'), 1)
  assert.equal(s.history?.resentment[1], 32)
  assert.equal(JSON.stringify(c.reports), before)
  assert.equal(f.events.filter((e) => e.title.startsWith('Discussed')).length, 1)
})

test('feedback is blocked during a battle and a stale request cannot affect a newer operation', () => {
  const c = createCompany(1988)
  const b = deploy(c)
  b.allies[0].hold = 4
  win(c, b)
  const next = deploy(c)
  review(c, 0, 1, 'Takes the lead')
  next.allies[0].hold = 4
  win(c, next)
  review(c, 0, 1, 'Takes the lead')
  assert.equal(c.team[0].habit, undefined)
  assert.equal(progress(c.files[0], 'Takes the lead'), 2)
  review(c, 0, 2, 'Takes the lead')
  assert.equal(c.team[0].habit, 'Takes the lead')
})

test('rescue gratitude extends the willingness to help only for the rescuer', () => {
  const c = createCompany(1988)
  const b = deploy(c)
  careExchange(b, b.allies[1], b.allies[0])
  win(c, b)
  const next = deploy(c),
    [u, v] = next.allies
  const before = aidReach(u, v)
  assert.equal(memoryOf(u, 1, 'Rescue')?.kind, 'Lifesaver')
  assert.equal(memoryOf(v, 0, 'Rescue'), undefined)
  u.impressions!.memories = []
  assert.equal(before - aidReach(u, v), 2)
})

test('the same familiar voice amplifies reassurance on a later deployment', () => {
  const c = createCompany(1988),
    b = deploy(c)
  exchange(b, b.allies[0], 1, 'Reassured', 'With you.')
  win(c, b)
  function comfort(memory: boolean) {
    const next = deploy(structuredClone(c)),
      [u, v] = next.allies
    next.boxes = []
    next.tick = hz * 5
    Object.assign(u, { stress: 54, x: 7, y: 32 })
    Object.assign(v, { x: 8, y: 32 })
    if (!memory) u.impressions!.memories = []
    nearbySupport(next, u)
    return u.stress
  }
  assert.equal(comfort(false) - comfort(true), 4)
})

test('only a witnessed loss of a close friend resurfaces on seeing a later casualty, once per battle', () => {
  const c = createCompany(1988)
  hire(c, 2)
  const b = deploy(c)
  b.allies[0].mind.witnessed.add(1)
  b.allies[1].dead = b.allies[1].down = true
  win(c, b)
  const next = deploy(c),
    [u, v] = next.allies
  assert.equal(memoryOf(u, 1, 'Loss')?.kind, 'Witnessed loss')
  assert.equal(memoryOf(v, 1, 'Loss'), undefined)
  witness(next, u, v, false)
  assert.equal(u.impressions!.recalled.size, 0)
  witness(next, u, v, true)
  witness(next, u, v, true)
  assert.equal(u.social?.events.filter((e) => e.kind === 'Remembered').length, 1)
})

test('0.9.1 imports only documented exchanges and leaves the old plan intact', () => {
  const c = createCompany(1988)
  const first = deploy(c, 0, '0.9.1')
  supportResult(first, first.allies[0], 1, true)
  win(c, first)
  assert.equal(c.team[0].recollections, undefined)
  const raw = JSON.stringify(c)
  const saved = loadCompany(raw)
  assert.equal(saved.team[0].recollections?.[0].kind, 'Kept cover')
  assert.equal(saved.team[1].recollections, undefined)
  assert.deepEqual(saved.reports, JSON.parse(raw).reports)
  assert.deepEqual(loadCompany(JSON.stringify(saved)), saved)
})
