import { openYard } from '../src/annals'
import { millRules } from './fixtures'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advance, createCompany, hire, loadCompany, offers, settle, type Company } from '../src/campaign'
import { changeFocus } from '../src/career'
import { answer, checkPromises } from '../src/conversations'
import { trust } from '../src/squad'
import { breakingPoint } from '../src/human'
import { service } from '../src/history'
import { buddy, participant } from '../src/cooperation'
import { daylight } from '../src/environment'
import { assignPair, coaching, studyPairs } from '../src/growth'
import { campaignRules, type Plan } from '../src/model'
import type { Contact } from '../src/perception'
import { defaults, toPlan } from '../src/scenario'
import { serviceBook } from '../src/serviceBook'
import { Battle, hz, resume } from '../src/sim'
import {
  affinity,
  careExchange,
  confidenceIn,
  confirmReport,
  disposition,
  exchange,
  nearbySupport,
  reputation,
  weighReport,
} from '../src/social'

function deploy(c: Company, reserve = 0) {
  const plan: Plan = {
    mission: offers(c)[0],
    team: structuredClone(c.team),
    route: 'Center',
    start: 'Advance',
    conditions: daylight,
    reserve,
  }
  const b = new Battle(plan, campaignRules)
  c.battle = { plan, rules: b.rules, tick: 0, commands: [] }
  return b
}
function win(c: Company, b = deploy(c)) {
  b.finish('Secured')
  settle(c, b)
}

// Exact trust after one exchange. An evening in the yard would move it further.
function settled(seed: number) {
  const c = createCompany(seed)
  openYard(c).still = true
  return c
}
test('upgrading a 0.9.0 company creates stable assessments without rewriting a mission in progress', () => {
  const c = createCompany(1988)
  for (const s of [...c.pool, ...c.team]) {
    delete s.character
    delete c.files[s.id].growth
  }
  deploy(c)
  c.battle!.rules = '0.9.0'
  const old = JSON.stringify(c)
  const loaded = loadCompany(old)
  assert.deepEqual(loaded.team[0].character, createCompany(1988).team[0].character)
  assert.deepEqual(loaded.files[0].growth?.initial, loaded.team[0].character)
  assert.notDeepEqual(loaded.team[1].character, loaded.team[0].character)
  assert.deepEqual(loaded.battle, JSON.parse(old).battle)
  assert.equal(resume(loaded.battle!, false).allies[0].social, undefined)
  assert.deepEqual(loadCompany(JSON.stringify(loaded)).team, loaded.team)
})

test('changing only initiative on the same mill encounter changes the first move under contact', () => {
  const plan = toPlan(defaults(daylight), true)
  function first(initiative: number) {
    const p = structuredClone(plan)
    p.team[0].character = { ...disposition(p.team[0]), Initiative: initiative }
    const b = new Battle(p, millRules)
    while (!b.outcome && b.tick < 293) b.step()
    const u = b.allies[0]
    return { action: u.mind.options[0].title, x: u.x, shots: u.shots }
  }
  const low = first(5),
    high = first(95)
  assert.equal(low.action, 'Seek cover')
  assert.equal(high.action, 'Advance')
  assert.notEqual(low.x, high.x)
  assert.equal(low.shots + high.shots, 0)
})

test('v0.9.1 · changing only how much Voss trusts Hayes changes his decision, partner choice and the result at the mill', () => {
  function mill(confidence: number) {
    const setup = defaults(daylight)
    setup.teams[0].roster[0].confidence = confidence
    const b = new Battle(toPlan(setup, true), '0.9.1')
    while (!b.outcome && b.tick < 293) b.step()
    const u = b.allies[0]
    const decision = u.mind.options[0].title
    while (!b.outcome) b.step()
    return [
      decision,
      u.social!.events.some((e) => e.kind === 'Partner chosen' && e.peer === 1),
      b.outcome,
    ]
  }
  assert.deepEqual(mill(5), ['Check contact', false, 'Defeated'])
  assert.deepEqual(mill(95), ['Advance', true, 'Secured'])
})

test('replaying a real engagement restores the same exchanges, decisions and confidence without editing the plan', () => {
  const setup = defaults(daylight)
  setup.teams[0].roster[0].confidence = 95
  const plan = toPlan(setup, true)
  const snapshot = structuredClone(plan)
  const b = new Battle(plan, millRules)
  while (!b.outcome && b.tick < 500) b.step()
  const rewind = resume({ plan, commands: [], tick: b.tick, rules: b.rules }, false)
  const states = (fight: Battle) => fight.units.map((u) => [u.x, u.stress, u.social, u.mind.options])
  assert.deepEqual(states(b), states(rewind))
  assert.ok(b.allies.some((u) => u.social?.events.some((e) => e.kind === 'Steadied teammate')))
  assert.deepEqual(plan, snapshot)
})

test('speech and the spread of panic respect distance, floor, obstacles, trust and cooldowns', () => {
  const c = createCompany(1988),
    b = deploy(c)
  const [u, v] = b.allies
  b.tick = 5 * hz
  b.boxes = []
  Object.assign(u, { x: 7, y: 32, stress: 48 })
  Object.assign(v, { x: 8, y: 32, stress: 0, lift: 3.15 })
  v.social!.values.Empathy = 90
  function observe() {
    b.tick += hz
    nearbySupport(b, u)
  }
  observe()
  v.lift = 0
  v.x = 24
  observe()
  v.x = 10
  b.boxes = [{ x: 8.5, y: 32, w: 1, d: 4, h: 3, kind: 'stone' }]
  observe()
  b.boxes = []
  u.social!.trust[1] = 10
  observe()
  assert.equal(u.stress, 48)
  u.social!.trust[1] = 65
  observe()
  assert.ok(u.stress < 48)
  assert.equal(confidenceIn(u, 1), 68)
  assert.equal(confidenceIn(v, 0), 65)
  assert.equal(u.social!.events[0].kind, 'Reassured')
  assert.equal(v.social!.events[0].kind, 'Steadied teammate')
  u.stress = 48
  observe()
  assert.equal(u.stress, 48)
  v.panickedUntil = b.time + 4
  observe()
  const fear = u.human.fear
  assert.ok(fear > 0)
  observe()
  assert.equal(u.human.fear, fear)
  assert.equal(u.social!.events.filter((e) => e.kind === 'Caught panic').length, 1)
})

test('fresh, independently verified reports earn limited trust from the observer alone', () => {
  const c = settled(1988),
    b = deploy(c)
  const [u, v] = b.allies
  b.tick = 10 * hz
  weighReport(b, u, 1, 10, b.time - 6)
  confirmReport(b, u, [10])
  assert.equal(confidenceIn(u, 1), 65)
  for (let n = 1; n <= 3; n++) {
    weighReport(b, u, 1, n, b.time - 1)
    assert.equal(u.target, undefined)
    confirmReport(b, u, [n])
    confirmReport(b, u, [n])
  }
  assert.equal(confidenceIn(u, 1), 73)
  assert.equal(trust(u, 1), confidenceIn(u, 1))
  assert.equal(confidenceIn(v, 0), 65)
  assert.equal(reputation(c.team[0], 1), 65)
  win(c, b)
  assert.equal(reputation(c.team[0], 1), 73)
  assert.equal(c.files[0].growth?.practice['Report confirmed'], 1)
  assert.equal(reputation(c.reports[0].record.plan.team[0], 1), 65)
})

test('trust can outweigh a habitual pairing but cannot make a pinned teammate available', () => {
  const c = createCompany(1988)
  hire(c, 2)
  c.team[0].trust = { 1: 5, 2: 95 }
  const b = deploy(c),
    [u, v, w] = b.allies
  b.boxes = []
  Object.assign(u, { x: 10, y: 32 })
  Object.assign(v, { x: 10, y: 31 })
  Object.assign(w, { x: 10, y: 33 })
  const choose = () => participant(b, u, { x: 30, y: 30 } as Contact, true)?.mate
  assert.equal(buddy(b, u), v)
  assert.equal(choose(), w)
  assert.equal(u.social!.events.at(-1)?.kind, 'Partner chosen')
  w.pinned = true
  assert.equal(choose(), v)
})

test('partnerships follow service numbers through reassignment, command order and a death', () => {
  const c = createCompany(1988)
  hire(c, 2)
  assignPair(c, 0, 2)
  assignPair(c, 0, 1)
  c.team.reverse()
  assert.equal(c.team[0].partner, undefined)
  const b = deploy(c)
  const [, vossPartner, voss] = b.allies
  assert.equal(buddy(b, voss), vossPartner)
  assert.equal(buddy(b, vossPartner), voss)
  assert.equal(b.plan.team[2].buddy, undefined)
  vossPartner.dead = vossPartner.down = true
  win(c, b)
  assert.equal(c.team.find((s) => s.id === 0)!.partner, undefined)
  assert.equal(c.fallen[0].partner, undefined)
  assert.equal(
    affinity(
      c.team.find((s) => s.id === 0)!,
      1,
    ),
    75,
  )
  assert.ok(c.files[0].events.some((e) => e.title.includes('Lost a friend')))
})

test('teaching needs healthy partners at base and a skill advantage, then improves learning and repairs a rivalry', () => {
  const c = settled(1988),
    [mentor, pupil] = c.team
  assignPair(c, 0, 1)
  service(pupil).resentment[0] = 40
  pupil.trust = { 0: 26 }
  changeFocus(pupil, c.files[1], 'Leadership')
  pupil.training = true
  assert.ok(coaching(c, pupil)!.bonus > 0)
  assert.equal(studyPairs(c, [0]).size, 0)
  assert.equal(studyPairs(c, [1]).size, 0)
  mentor.days = 1
  assert.equal(studyPairs(c, []).size, 0)
  mentor.days = 0
  mentor.stats.Leadership = 11
  assert.equal(studyPairs(c, []).size, 0)
  mentor.stats.Leadership = 17
  const solo = structuredClone(c)
  assignPair(solo, 0)
  advance(c)
  advance(solo)
  assert.ok(pupil.progress > solo.team[1].progress)
  for (let i = 1; i < 4; i++) advance(c)
  assert.equal(c.files[1].growth?.sessions[0], 4)
  assert.equal(pupil.history?.resentment[0], 20)
  assert.equal(reputation(pupil, 0), 34)
  assert.equal(mentor.stats.Leadership, 18)
  assert.ok(c.files[1].events.some((e) => e.title.includes('Reconciled')))
})

test('field lessons count distinct deployments, change the next battle and remain in the service book', () => {
  const c = createCompany(1988)
  const initial = c.team[0].character!.Empathy
  for (let i = 0; i < 3; i++) {
    const b = deploy(c),
      [u] = b.allies
    for (let count = 0; count < 2; count++) exchange(b, u, 1, 'Steadied teammate', 'Stay with me.')
    win(c, b)
    assert.equal(c.files[0].growth!.practice['Steadied teammate'], i + 1)
  }
  // Three deployments also unlock Voss's separate Commander qualification.
  assert.equal(c.files[0].events.find((e) => e.title === 'A steady voice')?.delta, 1)
  assert.equal(c.files[0].events.find((e) => e.title === 'Commander qualified')?.delta, 1)
  assert.equal(c.team[0].stats.Leadership, 19)
  const next = deploy(c).allies[0]
  assert.equal(next.social?.values.Empathy, initial + 6)
  assert.equal(c.reports.at(-1)!.record.plan.team[0].character?.Empathy, initial)
  assert.match(serviceBook(c, c.team[0]), /Stay with me/)
  assert.match(serviceBook(c, c.team[0]), /A steady voice/)
})
test('aid and friendly fire change the recipient’s confidence in opposite directions across save and reload', () => {
  const c = settled(1988)
  const b = deploy(c)
  careExchange(b, b.allies[0], b.allies[1])
  win(c, b)
  assert.match(serviceBook(c, c.team[1]), /Marek Voss stopped his bleeding/)
  assert.equal(reputation(c.team[1], 0), 77)
  const next = deploy(c)
  next.allies[1].friendlyHits.push(0)
  win(c, next)
  const saved = loadCompany(JSON.stringify(c))
  assert.equal(reputation(saved.team[1], 0), 49)
  assert.equal(reputation(saved.team[0], 1), 65)
  assert.ok(saved.team[1].history!.resentment[0] >= 25)
  assert.equal(saved.files[1].tours[0].exchanges?.[0].kind, 'Received aid')
})

test('a request arises from a real interaction and a promise needs both assignment and deployment', () => {
  const c = createCompany(1988)
  win(c)
  const b = deploy(c)
  careExchange(b, b.allies[0], b.allies[1])
  win(c, b)
  const f = c.files[1]
  assert.equal(f.request?.kind, 'Partner')
  assert.match(f.request!.quote, /Voss/)
  const declined = structuredClone(c)
  answer(declined, 1, false)
  assert.equal(declined.files[1].request, undefined)
  assert.equal(declined.team[1].morale, c.team[1].morale)
  answer(c, 1, true)
  const broken = loadCompany(JSON.stringify(c))
  assignPair(c, 1, 0)
  win(c, deploy(c, 1))
  assert.equal(f.request?.promised, true)
  win(c)
  assert.equal(f.request, undefined)
  assert.ok(f.events.some((e) => e.title === 'Promise kept'))
  assert.deepEqual(c.team[1].promiseEffect, { nerve: 3, deployments: 2 })
  win(c, deploy(c, 1))
  assert.equal(c.team[1].promiseEffect?.deployments, 2)
  const effect = deploy(c)
  const baseline = structuredClone(effect.plan)
  delete baseline.team[1].promiseEffect
  assert.equal(
    breakingPoint(effect.allies[1]) - breakingPoint(new Battle(baseline, campaignRules).allies[1]),
    3,
  )
  win(c, effect)
  assert.equal(c.team[1].promiseEffect?.deployments, 1)
  win(c)
  assert.equal(c.team[1].promiseEffect, undefined)
  assert.equal(c.reports[1].record.plan.team[1].promiseEffect?.deployments, 2)
  const soldier = broken.team[1]
  soldier.morale = 75
  for (let i = 0; i < 4; i++) advance(broken)
  assert.equal(broken.files[1].request, undefined)
  assert.ok(soldier.morale < 75 + 12)
  assert.deepEqual(soldier.promiseEffect, { nerve: -4, deployments: 2 })
  assert.ok(broken.files[1].events.some((e) => e.title === 'Promise broken'))
})

test('study, command, separation and rest promises check the actual duty that day', () => {
  const c = createCompany(1988)
  const f = c.files[0],
    s = c.team[0]
  for (const kind of ['Study', 'Lead', 'Space', 'Rest'] as const) {
    f.request = {
      kind,
      terms: '',
      quote: '',
      raised: 1,
      deadline: 5,
      promised: true,
      skill: 'Leadership',
      peer: 1,
    }
    s.training = true
    assert.deepEqual(checkPromises(c, kind === 'Study' || kind === 'Rest' ? [] : [1, 0]), [])
    if (kind === 'Study') s.focus = 'Leadership'
    if (kind === 'Rest') s.training = false
    assert.match(checkPromises(c, kind === 'Study' || kind === 'Rest' ? [] : [0])[0], /promise kept/)
    assert.equal(f.request, undefined)
  }
})
