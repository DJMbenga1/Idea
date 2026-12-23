import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  advance,
  createCompany,
  hire,
  settle,
  campaignPlan,
  loadCompany,
  offers,
  type Company,
} from '../src/campaign'
import { arrange } from '../src/companyLife'
import { concerns, review } from '../src/debrief'
import { dangerous } from '../src/friendlyFire'
import { grudge, ties } from '../src/loyalties'
import { reputation } from '../src/social'
import { campaignRules, ready, type Rules } from '../src/model'
import { Battle, hz, resume } from '../src/sim'
import { serviceBook } from '../src/serviceBook'

function company(seed = 2006) {
  const c = createCompany(seed)
  c.funds = 300000
  hire(c, 2)
  return c
}
function deploy(
  c: Company,
  start: 'Balanced' | 'Advance' | 'Hold' = 'Balanced',
  rules: Rules = campaignRules,
) {
  const plan = structuredClone(
    campaignPlan(c, offers(c)[0], c.team, { route: 'Center', start, reserve: 0 }, rules),
  )
  c.battle = { plan, rules, commands: [], tick: 0 }
  return new Battle(plan, rules)
}
function finish(c: Company, b: Battle) {
  if (!b.outcome) b.finish('Secured')
  settle(c, b)
  const saved = JSON.stringify(c)
  settle(c, b)
  assert.equal(JSON.stringify(c), saved)
}
// Supply only the initial accidents. No direct writes to trust, anger,
// clique membership or combat intent in this history.
function hit(c: Company, rules: Rules = campaignRules) {
  const b = deploy(c, 'Balanced', rules)
  b.tick = 4 * hz
  b.allies[1].friendlyHits.push(2)
  finish(c, b)
}
const reload = (c: Company) => loadCompany(JSON.stringify(c))
const memory = (c: Company) => ties(c, c.team[1])!.ties[2].fire!
function dispute(seed = 2006, rules: Rules = campaignRules) {
  const c = company(seed)
  hit(c, rules)
  hit(c, rules)
  for (let i = 0; i < 7; i++) advance(c)
  assert(dangerous(c, c.team[1], c.team[2]))
  return reload(c)
}

test('one accident can be forgiven at once when the shooter comes to help', () => {
  const c = company()
  const b = deploy(c)
  b.tick = 4 * hz
  const [, v, u] = b.allies
  v.friendlyHits.push(u.s.id)
  v.treatedBy = u.s.id
  finish(c, b)
  const d = reload(c)
  assert.equal(memory(d).forgiven, 1)
  assert.equal(memory(d).last, 'Accidental hit')
  assert.equal(memory(d).accidents, 1)
  assert(!grudge(d, d.team[1], 2))
  assert(!d.team[1].recollections?.some((m) => m.kind === 'Friendly fire'))
  assert(!ties(d, d.team[0])?.ties[2]?.fire)
  assert.match(serviceBook(d, d.team[1]), /Forgiven/)
  hit(d)
  assert.equal(memory(d).accidents, 2)
  assert.equal(memory(d).first, 1)
  assert(!memory(d).forgiven)
  assert(grudge(d, d.team[1], 2))
})

test('the same hit can fester or fade. Review and a meeting can prevent a feud without changing the past', () => {
  const c = company(1986)
  hit(c)
  const first = grudge(c, c.team[1], 2)!.heat
  const d = reload(c)
  const prior = JSON.stringify(d.reports)
  const s = d.team[1]
  const issue = concerns(s, d.files[1].tours[0])[0]
  review(d, 1, 1, issue)
  assert(grudge(d, s, 2)!.heat < first)
  const encounter = arrange(d, 2, 1, 'Clear the air', d.day)!
  assert.match(encounter.context, /Accidental hit/)
  assert(!arrange(d, 1, 2, 'Clear the air', d.day))
  assert.equal(JSON.stringify(d.reports), prior)
  for (let i = 0; i < 7; i++) {
    advance(c)
    advance(d)
  }
  assert(grudge(c, c.team[1], 2)!.heat > first)
  assert(memory(c).brooded)
  assert(!dangerous(c, c.team[1], c.team[2]))
  assert(memory(d).forgiven)
  assert(!grudge(d, s, 2))
  assert.equal(memory(d).origin, memory(c).origin)
})

test('a feud can be defused before deployment and the earlier briefing stays frozen', () => {
  const c = dispute()
  const [w, a, v] = c.team
  const plan = structuredClone(
    campaignPlan(c, offers(c)[0], c.team, { route: 'Center', start: 'Advance', reserve: 0 }),
  )
  assert(plan.team[1].ties?.peers[2].feud)
  assert(!plan.team[0].ties?.peers[2]?.feud)
  assert(arrange(c, a.id, v.id, 'Clear the air', c.day))
  assert(!dangerous(c, a, v))
  assert(!deploy(c).allies[1].reflection?.ties?.peers[2]?.feud)
  assert(plan.team[1].ties?.peers[2].feud)
  assert.equal(w.id, 0)
})

test('v0.28.0 Iron Gate · the same feud stays quiet or turns violent according to the actual deployment', () => {
  const rules = '0.28.0'
  const c = dispute(2006, rules)
  const normal = deploy(reload(c), 'Advance', rules)
  while (!normal.outcome && normal.time < 60) normal.step()
  assert(!normal.allies.some((u) => u.feud?.outcome === 'Fired'))
  const original = deploy(c, 'Advance', rules)
  const plan = c.battle!.plan
  plan.field!.positions = original.allies.map((u) => ({ x: u.x, y: u.y - (u.s.id === 2 ? 1 : 0) }))
  const b = new Battle(plan, rules)
  assert.equal(b.plan.mission.name, 'Iron Gate')
  while (!b.outcome && b.time < 34.75) b.step()
  const [, a, v] = b.allies
  assert.equal(a.feud?.outcome, 'Fired')
  assert.equal(a.feud.hit, true)
  assert.deepEqual(a.feud.witnesses, [])
  assert.equal(v.injury, 'torso')
  assert(v.friendlyHits.includes(a.s.id))
  assert.equal(a.shotLog.filter((r) => r.deliberate != null).length, 1)
  const copy = resume(JSON.parse(JSON.stringify({ ...c.battle, tick: b.tick })), false)
  assert.deepEqual(
    copy.allies.map((u) => u.feud),
    b.allies.map((u) => u.feud),
  )
  assert.deepEqual(copy.events, b.events)
  finish(c, b)
  assert.equal(c.team[1].stoodDown, 4)
  assert(!ready(c.team[1]))
  assert.equal(ties(c, c.team[2])!.ties[1].fire!.last, 'Deliberate hit')
  assert.equal(memory(c).accidents, 2)
  assert.equal(memory(c).attacks, 0)
  assert.equal(c.inbox.filter((m) => m.title.startsWith('Deliberate fire')).length, 1)
  assert(!JSON.stringify(c.reports[0].results).includes('by mistake'))
  assert.doesNotMatch(serviceBook(c, c.team[0]), /Witnessed attack/)
})

test('Iron Gate · Cole stops when Hayes falls silent and the same feud stays quiet', () => {
  const c = dispute()
  const original = deploy(c, 'Advance')
  const plan = c.battle!.plan
  plan.field!.positions = original.allies.map((u) => ({ x: u.x, y: u.y - (u.s.id === 2 ? 1 : 0) }))
  const b = new Battle(plan, campaignRules)
  assert(b.allies[1].reflection?.ties?.peers[2]?.feud)
  while (!b.outcome && b.time < 34.75) b.step()
  const move = b.signals.find((c) => c.kind === 'Cover' && c.from === 1 && c.recipients[0].to === 2)!
  assert.equal(move.recipients[0].stopReason, 'Covering fire stopped')
  assert(!move.recipients[0].completedAt)
  assert(!b.allies.some((u) => u.feud?.outcome === 'Fired'))
  const copy = resume(JSON.parse(JSON.stringify({ ...c.battle, tick: b.tick })), false)
  assert.deepEqual(copy.events, b.events)
  assert.deepEqual(copy.signals, b.signals)
})

// Isolate the normal shot, armor and casualty pipeline in a clear lane.
// Keep the same history and weapon. No damage or outcome is injected.
function lane(c: Company, rules: Rules = campaignRules) {
  const b = deploy(c, 'Hold', rules)
  const [w, u, v] = b.allies
  Object.assign(u, { x: 11, y: 35, face: 0, stress: 32, lastThreat: 0, nextThink: 0 })
  Object.assign(v, { x: 16, y: 35, face: 0, nextThink: 6 })
  Object.assign(w, { x: 11, y: 30, face: 0, nextThink: 6 })
  return b
}
function run(b: Battle) {
  while (!b.outcome && b.time < 4) b.step()
}
test('a deliberate miss is still an attack and a witness remembers the shooter', () => {
  const c = dispute()
  const b = lane(c)
  const [w, u, v] = b.allies
  Object.assign(w, { x: 10, y: 36, face: 0 })
  const prior = reputation(c.team[0], 1)
  while (!b.outcome && b.time < 4) {
    // Keep the barrel off line without changing the intent or the impact.
    u.drift = 0.42
    b.step()
  }
  assert.equal(u.feud?.outcome, 'Fired')
  assert(!u.feud.hit)
  assert.deepEqual(u.feud.witnesses, [w.s.id])
  assert(!v.friendlyHits.includes(u.s.id))
  finish(c, b)
  assert.equal(ties(c, c.team[2])!.ties[1].fire!.last, 'Deliberate shot missed')
  assert(reputation(c.team[0], 1) < prior)
  assert.match(serviceBook(c, c.team[0]), /Witnessed attack/)
  assert.match(serviceBook(c, c.team[1]), /shot missed/)
})

test('deliberate fire can kill a teammate permanently without rewarding a hit or kill', () => {
  const c = dispute()
  const b = lane(c)
  const [, u, v] = b.allies
  const rounds = u.mag
  run(b)
  assert.equal(u.mag, rounds - 1)
  assert.equal(u.feud?.peer, v.s.id)
  assert.equal(u.feud?.hit, true)
  assert(v.dead && v.deliberateWound)
  assert.equal(u.hits, 0)
  assert.equal(u.kills, 0)
  finish(c, b)
  const d = reload(c)
  assert(d.fallen.some((s) => s.id === 2))
  assert(!d.team.some((s) => s.id === 2))
  assert(d.inbox.some((m) => m.body.includes('Killed him.')))
  assert.match(
    serviceBook(
      d,
      d.fallen.find((s) => s.id === 2)!,
    ),
    /Targeted by Hayes/,
  )
})
test('a crossing teammate, a lost target and a downed target each stop the shot', () => {
  const c = dispute()
  for (const obstacle of ['crossing', 'lost', 'down', 'reserve', 'quiet', 'jam']) {
    const b = lane(reload(c))
    const [w, u, v] = b.allies
    if (obstacle === 'quiet') Object.assign(u, { stress: 0, lastThreat: -6 })
    else {
      while (!u.feud && b.time < 2) b.step()
      assert(u.feud)
      if (obstacle === 'crossing') Object.assign(w, { x: 13, y: 35 })
      if (obstacle === 'lost') v.x = 45
      if (obstacle === 'down') v.down = true
      if (obstacle === 'reserve') v.reserve = true
      if (obstacle === 'jam') u.jam = 1
    }
    run(b)
    assert.equal(u.feud?.outcome, obstacle === 'quiet' ? undefined : 'Stopped', obstacle)
    assert.equal(u.shotLog.filter((r) => r.deliberate != null).length, 0)
  }
})
test('a disciplined soldier can let a hated teammate pass. Pressure does not roll the decision again', () => {
  const c = dispute()
  const a = c.team[1]
  a.character!.Cooperation = 100
  a.character!.Empathy = 100
  a.character!.Initiative = 0
  a.stats.Composure = 20
  c.files[1].traits.professionalism = 20
  const b = lane(c)
  const u = b.allies[1]
  u.stress = 0
  while (!u.feud && b.time < 2) b.step()
  assert.equal(u.feud?.outcome, 'Stopped')
  assert(u.reflection?.events.some((e) => e.kind === 'Lowered weapon' && e.peer === 2))
  u.stress = 38
  u.friendlyHits.push(2)
  run(b)
  assert.equal(u.shots, 0)
})
test('v0.27.0 checkpoints retain their old friendly fire and never gain an intentional shot', () => {
  const c = company()
  hit(c, '0.27.0')
  assert(!ties(c, c.team[1])?.ties[2].fire)
  const oldReport = JSON.stringify(c.reports)
  const d = reload(c)
  assert.equal(memory(d).last, 'Accidental hit')
  assert.equal(memory(d).day, 1)
  assert.equal(memory(d).attacks, 0)
  assert.deepEqual(memory(reload(d)), memory(d))
  assert.equal(JSON.stringify(d.reports), oldReport)
  assert.deepEqual(d.team[1].trust, c.team[1].trust)
  const b = lane(dispute(), '0.27.0')
  run(b)
  assert(!b.allies[1].feud)
  assert.equal(b.allies[1].shots, 0)
})
