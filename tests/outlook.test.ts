import { millRules } from './fixtures'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { listener, rest, talk } from '../src/aftercare'
import {
  advance,
  counsel,
  counsellingCost,
  createCompany,
  hire,
  loadCompany,
  offers,
  payroll,
  settle,
  type Company,
} from '../src/campaign'
import { arrange } from '../src/companyLife'
import { daylight } from '../src/environment'
import { shiftCharacter } from '../src/growth'
import { service } from '../src/history'
import { breakingPoint } from '../src/human'
import { campaignRules, ready, type Plan, type Rules, type Soldier } from '../src/model'
import {
  casualtyRecall,
  incomingRecall,
  nerveCost,
  observePressure,
  reassurance,
  secondThoughts,
  strongest,
  type Pattern,
} from '../src/outlook'
import { occurred } from '../src/review'
import { defaults, toPlan } from '../src/scenario'
import { schedule, timetable } from '../src/school'
import { serviceBook } from '../src/serviceBook'
import { Battle, hz, resume } from '../src/sim'
import { exchange, nearbySupport, reputation, weighReport } from '../src/social'

function remember(s: Soldier, kind: Pattern, peer?: number, strain = 30) {
  s.outlook ??= { strain, traces: [] }
  s.outlook.traces.push({
    kind,
    peer,
    name: peer === 1 ? 'Hayes' : undefined,
    operation: 'Nightjar',
    day: 1,
    map: 1,
    strength: 60,
    count: 1,
    detail: 'An earlier operation.',
  })
}
function deploy(c: Company, reserve = 0, rules: Rules = campaignRules) {
  const plan: Plan = {
    team: structuredClone(c.team),
    mission: offers(c)[0],
    conditions: daylight,
    start: 'Advance',
    route: 'Center',
    reserve,
  }
  c.battle = { plan, tick: 0, rules, commands: [] }
  const b = new Battle(plan, rules)
  b.tick = 5 * hz
  return b
}
function win(c: Company, b: Battle) {
  b.finish('Secured')
  settle(c, b)
}
test('pressure records exposure over time, a single peak, and no stress in uncommitted reserves', () => {
  const c = createCompany(1988),
    b = deploy(c, 1),
    [s, v] = b.allies
  for (const u of [s, v]) {
    u.pinned = true
    u.stress = 58
    observePressure(u, 3.5)
    u.stress = 12
    observePressure(u, 1)
  }
  const before = structuredClone(b.plan)
  win(c, b)
  const r = c.files[0].tours[0].reflection!
  assert.equal(r.peak, 58)
  assert.equal(r.pinned, 4.5)
  assert.ok(r.after > 0)
  assert.equal(c.files[1].tours.length, 0)
  assert.equal(c.team[1].outlook, undefined)
  assert.equal(strongest(c.team[0], 'Under fire')?.day, 1)
  assert.deepEqual(c.reports[0].record.plan, before)
  const saved = loadCompany(JSON.stringify(c))
  assert.deepEqual(saved.files[0].tours[0].reflection, r)
  assert.deepEqual(saved.team[0].outlook, c.team[0].outlook)
})
test('same exposure produces individual strain, scoped to each observer and clamped to a game scale', () => {
  const c = createCompany(1988)
  for (const [i, s] of c.team.entries()) {
    s.character!.Sensitivity = i ? 15 : 85
    c.files[s.id].traits.coping = i ? 19 : 4
  }
  const b = deploy(c)
  for (const u of b.allies) {
    u.stress = 80
    observePressure(u, 5)
  }
  win(c, b)
  const [high, low] = c.team
  assert.ok(high.outlook!.strain > low.outlook!.strain)
  assert.ok(high.outlook!.strain <= 100)
})
test('repeated exposure can change initiative, while character drift stays inside original limits', () => {
  const c = createCompany(1988),
    s = c.team[0],
    f = c.files[0]
  const start = s.character!.Initiative
  for (let i = 0; i < 2; i++) {
    const b = deploy(c)
    b.allies[0].reflection!.pinned = 4
    win(c, b)
  }
  assert.equal(s.character!.Initiative, start - 1)
  assert.equal(strongest(s, 'Under fire')!.count, 2)
  assert.match(serviceBook(c, s), /Repeated exposure to fire/)
  shiftCharacter(s, f, c.day, 'Initiative', -100, 'test')
  assert.equal(s.character!.Initiative, Math.max(5, start - 18))
})
test('a return to the same ground is harder and a safe encounter weakens the association', () => {
  const run = (here: boolean) => {
    const c = createCompany(1988)
    const s = c.team[0]
    remember(s, 'Under fire')
    s.outlook!.traces[0].map = here ? offers(c)[0].map : -1
    const b = deploy(c),
      u = b.allies[0]
    u.aimed = 0.4
    incomingRecall(b, u, false)
    assert.equal(u.aimed, 0.4)
    incomingRecall(b, u, true)
    assert.equal(u.aimed, 0)
    const until = u.duckUntil
    incomingRecall(b, u, true)
    assert.equal(u.reflection!.events.length, 1)
    win(c, b)
    assert.equal(strongest(s, 'Under fire')!.strength, 53)
    assert.deepEqual(c.files[0].tours[0].reflection!.events, u.reflection!.events)
    return until
  }
  assert.ok(run(true) > run(false))
})
test('isolation waits for a real absence of visible support, with one reaction per operation', () => {
  const c = createCompany(1988)
  remember(c.team[0], 'Isolation')
  const b = deploy(c),
    [u, v] = b.allies
  b.boxes = []
  Object.assign(u, { x: 8, y: 32 })
  Object.assign(v, { x: 10, y: 32 })
  incomingRecall(b, u, true)
  assert.equal(u.reflection!.events.length, 0)
  v.x = 33
  incomingRecall(b, u, true)
  assert.equal(u.reflection!.events[0].kind, 'Isolation')
  const fear = u.human.fear
  incomingRecall(b, u, true)
  assert.equal(u.human.fear, fear)
})
test('the same loss can prompt protectiveness or withdrawal only on seeing another casualty', () => {
  const run = (empathy: number) => {
    const c = createCompany(1988)
    hire(c, 2)
    c.team[0].character!.Empathy = empathy
    c.team[0].bonds = { 1: 80 }
    const b = deploy(c)
    b.allies[1].dead = true
    b.allies[0].mind.witnessed.add(1)
    b.allies[0].reflection!.saw.add(1)
    win(c, b)
    assert.equal(strongest(c.team[0], 'Grief')?.name, 'Hayes')
    assert.equal(strongest(c.team[1], 'Grief'), undefined)
    const next = deploy(c),
      [u, v] = next.allies
    u.kit = true
    v.bleeding = 1
    casualtyRecall(next, u, v, false)
    assert.equal(u.reflection!.events.length, 0)
    const before = u.human.fear
    casualtyRecall(next, u, v, true)
    assert.match(u.reflection!.events[0].detail, /Hayes/)
    return { help: u.reflection!.patient === v.s.id, fear: u.human.fear - before }
  }
  assert.equal(run(90).help, true)
  const shaken = run(12)
  assert.ok(!shaken.help && shaken.fear > 0)
})
test('a first kill is processed at debrief, never as live knowledge or hesitation at close range', () => {
  const c = createCompany(1988)
  const b = deploy(c),
    u = b.allies[0]
  u.kills = 1
  assert.equal(u.s.outlook, undefined)
  win(c, b)
  assert.equal(strongest(c.team[0], 'Second thoughts')?.day, 1)
  assert.ok(!c.reports[0].record.plan.team[0].outlook)
  const next = deploy(c),
    a = next.allies[0],
    target = { x: a.x + 18, y: a.y }
  assert.equal(secondThoughts(next, a, { x: a.x + 4, y: a.y }), 0)
  a.lastThreat = next.time
  assert.equal(secondThoughts(next, a, target), 0)
  next.tick += 2 * hz
  assert.ok(secondThoughts(next, a, target) > 0)
  assert.equal(secondThoughts(next, a, target), 0)
})
test('friendly fire leaves different memories for shooter and casualty', () => {
  const c = createCompany(1988)
  const b = deploy(c)
  b.allies[1].friendlyHits.push(0)
  win(c, b)
  assert.ok(strongest(c.team[0], 'Second thoughts'))
  assert.equal(c.team[0].history!.guilt, 15)
  assert.ok(strongest(c.team[1], 'Doubt', 0))
  assert.equal(strongest(c.team[0], 'Doubt', 1), undefined)
})
test('doubt follows a named soldier, and only a reliable exchange with that person repairs it', () => {
  const c = createCompany(1988)
  hire(c, 2)
  const [s, v, other] = c.team
  s.trust = { [v.id]: 50, [other.id]: 50 }
  remember(s, 'Doubt', v.id)
  const b = deploy(c),
    u = b.allies[0]
  weighReport(b, u, v.id, 1, b.time)
  weighReport(b, u, other.id, 2, b.time)
  assert.ok(u.social!.reports.get(1)!.weight < u.social!.reports.get(2)!.weight)
  assert.equal(u.mind.contacts.length, 0)
  exchange(b, u, other.id, 'Cover held', 'Followed through.')
  win(c, b)
  assert.equal(strongest(s, 'Doubt')!.strength, 60)
  const next = deploy(c)
  exchange(next, next.allies[0], v.id, 'Report confirmed', 'Checked.')
  win(c, next)
  assert.equal(strongest(s, 'Doubt')!.strength, 42)
})
test('a remembered helper offers earlier reassurance, subject to local speech and current trust', () => {
  const c = createCompany(1988)
  const b = deploy(c)
  exchange(b, b.allies[0], 1, 'Received aid', 'Dressed wound.')
  win(c, b)
  assert.ok(strongest(c.team[0], 'Safe hands', 1))
  const n = deploy(c),
    [u, v] = n.allies
  n.boxes = []
  u.stress = 35
  Object.assign(u, { x: 7, y: 32 })
  Object.assign(v, { x: 25, y: 32 })
  nearbySupport(n, u)
  assert.equal(u.stress, 35)
  v.x = 10
  n.tick += hz
  nearbySupport(n, u)
  assert.ok(u.stress < 35)
  assert.equal(u.reflection!.events[0].kind, 'Safe hands')
  u.social!.trust[1] = 20
  assert.equal(reassurance(u, 1), 0)
})
test('regrouping can build confidence alongside a setback and buffer another burst', () => {
  const c = createCompany(1988)
  const b = deploy(c),
    u = b.allies[0]
  u.breakdowns = 1
  u.ralliedAt = 3
  win(c, b)
  assert.ok(strongest(c.team[0], 'Self-belief'))
  assert.ok(c.team[0].setback)
  const n = deploy(c),
    a = n.allies[0]
  a.stress = 30
  incomingRecall(n, a, true)
  assert.ok(a.stress < 30)
  assert.ok(a.reflection!.events.some((e) => e.kind === 'Self-belief'))
})
test('strain reduces nerve, old rules ignore it, and a checkpoint remains immutable', () => {
  const c = createCompany(1988)
  remember(c.team[0], 'Isolation', undefined, 80)
  const old = deploy(c, 0, '0.9.4'),
    b = deploy(c),
    u = b.allies[0]
  assert.equal(nerveCost(u), 8)
  assert.equal(breakingPoint(old.allies[0]) - breakingPoint(u), 8)
  assert.equal(old.allies[0].reflection, undefined)
  c.team[0].outlook!.strain = 0
  assert.equal(nerveCost(u), 8)
})
test('protected rest lasts a single day, pauses both sides of a class, and leaves the plan intact', () => {
  const c = createCompany(1988),
    [s, v] = c.team
  remember(v, 'Isolation', undefined, 65)
  const wages = payroll(c)
  schedule(c, s.id, { drill: 'Contact check', mentor: 1, pace: 'Standard' })
  assert.equal(payroll(c), wages + 50)
  rest(c, v.id)
  assert.equal(ready(v), false)
  assert.equal(payroll(c), wages)
  assert.equal(timetable(c).length, 0)
  advance(c)
  assert.equal(ready(v), true)
  assert.ok(v.outlook!.strain <= 51)
  assert.equal(payroll(c), wages + 50)
  assert.equal(c.files[1].school, undefined)
  assert.match(serviceBook(c, v), /Protected rest/)
})
test('protected rest pauses attribute training including charges and keeps a rest promise', () => {
  const c = createCompany(1988),
    s = c.team[0]
  const wages = payroll(c)
  c.files[0].request = {
    kind: 'Rest',
    terms: 'Rest',
    quote: 'Rest',
    raised: 1,
    deadline: 4,
    promised: true,
  }
  s.training = true
  const progress = s.progress
  rest(c, s.id)
  assert.equal(payroll(c), wages)
  advance(c)
  assert.equal(s.progress, progress)
  assert.ok(s.training)
  assert.equal(c.files[0].request, undefined)
  assert.equal(payroll(c), wages + 40)
})
test('counselling is billed once, eases active burdens, and preserves helpful associations', () => {
  const c = createCompany(1988),
    s = c.team[0]
  service(s)
  remember(s, 'Isolation')
  remember(s, 'Safe hands', 1)
  const funds = c.funds
  counsel(c, 0)
  counsel(c, 0)
  assert.equal(c.funds, funds - counsellingCost)
  assert.equal(s.outlook!.strain, 16)
  assert.equal(strongest(s, 'Safe hands')!.strength, 60)
  assert.equal(strongest(s, 'Isolation')!.strength, 48)
})
test('peer support consumes the shared off-duty slot, records both sides and cannot be spammed', () => {
  const c = createCompany(1988),
    [s, v] = c.team
  remember(s, 'Doubt', 1)
  const before = reputation(s, v.id)
  talk(c, 0, 1, c.day - 1)
  assert.equal(c.encounters, undefined)
  talk(c, 0, 1, c.day)
  assert.ok(s.outlook!.strain < 30)
  assert.ok(reputation(s, 1) > before)
  assert.ok(strongest(s, 'Doubt')!.strength < 60)
  assert.match(serviceBook(c, v), /Talking it through at base/)
  arrange(c, 0, 1, 'Share a meal', c.day)
  talk(c, 0, 1, c.day)
  assert.equal(c.encounters!.length, 1)
  advance(c)
  assert.ok(listener(c, s, v).reason)
})
test('a warm listener eases more strain, and curiosity presses a private man', () => {
  const c = createCompany(1988)
  const [s, warm, curious] = [...c.team, ...c.pool]
  hire(c, warm.id)
  hire(c, curious.id)
  remember(s, 'Under fire')
  s.identity = {
    facets: { Warmth: 30, Candor: 40, Pride: 40, Steadfastness: 50, Curiosity: 40 },
    values: ['Privacy', 'Craft'],
    likes: ['maps', 'rain'],
    dislike: 'cards',
  }
  warm.identity = {
    facets: { Warmth: 78, Candor: 40, Pride: 30, Steadfastness: 50, Curiosity: 40 },
    values: ['Fellowship', 'Loyalty'],
    likes: ['maps', 'cards'],
    dislike: 'chess',
  }
  curious.identity = {
    facets: { Warmth: 40, Candor: 50, Pride: 40, Steadfastness: 50, Curiosity: 80 },
    values: ['Courage', 'Fairness'],
    likes: ['chess', 'cooking'],
    dislike: 'maps',
  }
  s.trust = { [warm.id]: 60, [curious.id]: 60 }
  warm.character!.Empathy = 50
  curious.character!.Empathy = 50
  s.bonds = { [warm.id]: 40, [curious.id]: 40 }
  assert.ok(listener(c, s, warm).relief > listener(c, s, curious).relief)
})

test('declining to talk gives no free trust or relief and a battle locks recovery choices', () => {
  const c = createCompany(1988),
    [s, v] = c.team
  remember(s, 'Under fire')
  s.trust = { 1: 20 }
  assert.equal(listener(c, s, v).ready, false)
  talk(c, 0, 1, c.day)
  assert.equal(s.outlook!.strain, 30)
  assert.equal(reputation(s, 1), 20)
  assert.match(c.encounters![0].title, /Not ready/)
  service(s)
  deploy(c)
  rest(c, 0)
  counsel(c, 0)
  assert.equal(s.restDay, undefined)
  assert.equal(s.outlook!.strain, 30)
})
function mill(doubt: boolean, rules: Rules = millRules) {
  const setup = defaults(daylight)
  Object.assign(setup.teams[0].roster[0], { outlook: doubt ? 'Doubt' : undefined, rememberFace: 3 })
  const b = new Battle(toPlan(setup, true), rules)
  while (!b.outcome && b.tick < 293) b.step()
  return b
}
test('Belov Mill changes an actual choice at 7.325 s, deterministically, with v0.9.4 preserved', () => {
  const plain = mill(false),
    doubt = mill(true),
    old = mill(true, '0.9.4')
  assert.equal(plain.allies[0].mind.options[0].title, 'Check contact')
  assert.equal(doubt.allies[0].mind.options[0].title, 'Advance')
  assert.ok(occurred(doubt, doubt.allies[0], 'reminder'))
  assert.equal(old.revision, 25)
  assert.deepEqual(old.allies[0].mind.options, plain.allies[0].mind.options)
  const replay = resume({ rules: doubt.rules, plan: doubt.plan, tick: doubt.tick, commands: [] }, false)
  assert.deepEqual(replay.allies[0].reflection, doubt.allies[0].reflection)
  assert.deepEqual(replay.allies[0].mind.options, doubt.allies[0].mind.options)
})
test('news of a close death reaches a friend at base without creating an eyewitness memory or a tour', () => {
  const c = createCompany(1988)
  const [s, v] = c.team
  const b = deploy(c, 1)
  b.allies[0].dead = true
  win(c, b)
  const grief = strongest(v, 'Grief', s.id)
  assert.ok(grief)
  assert.match(grief.detail, /at base/)
  assert.equal(c.files[v.id].tours.length, 0)
  assert.equal(v.history?.guilt ?? 0, 0)
  assert.ok(v.outlook!.strain > 0)
  counsel(c, v.id)
  assert.equal(v.outlook!.strain, 0)
  assert.equal(v.history?.counselledDay, c.day)
})
test('a discussion can target one of several memories, even after a save and reload', () => {
  const c = createCompany(1988)
  remember(c.team[0], 'Isolation')
  remember(c.team[0], 'Doubt', 1)
  const saved = loadCompany(JSON.stringify(c))
  talk(saved, 0, 1, saved.day, strongest(c.team[0], 'Isolation'))
  assert.equal(strongest(saved.team[0], 'Doubt')!.strength, 60)
  assert.ok(strongest(saved.team[0], 'Isolation')!.strength < 60)
})
test('captivity creates an isolation response on return while time in detention is not rest', () => {
  const c = createCompany(1988)
  const b = deploy(c)
  b.allies[1].down = b.allies[1].human.surrendered = true
  b.finish('Withdrawn')
  settle(c, b)
  const v = c.captives![0].soldier
  assert.ok(strongest(v, 'Isolation'))
  const strain = v.outlook!.strain
  advance(c)
  assert.equal(v.outlook!.strain, strain)
})
test('the previous Playground simulation retains prepared drills and leaves new associations out of the plan', () => {
  const setup = defaults(daylight)
  Object.assign(setup.teams[0].roster[0], { drill: 'First aid', outlook: 'Under fire', proficiency: 2 })
  const plan = toPlan(setup, '0.9.4')
  assert.equal(plan.team[0].outlook, undefined)
  assert.equal(plan.team[0].prepared?.[0].level, 2)
  assert.equal(toPlan(setup, true).team[0].outlook?.traces[0].map, plan.mission.map)
})
