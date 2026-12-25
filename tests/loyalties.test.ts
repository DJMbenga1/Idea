import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  advance,
  createCompany,
  hire,
  offers,
  campaignPlan,
  settle,
  loadCompany,
  type Company,
} from '../src/campaign'
import { arrange } from '../src/companyLife'
import { shareTable } from '../src/lives'
import { circles, grudge, loyalties, nightfall, regroup, ties } from '../src/loyalties'
import { campaignRules, type Rules } from '../src/model'
import { Battle, hz, resume } from '../src/sim'
import { careExchange, exchange, supportBias, weighReport } from '../src/social'
import { refuse, resisting, rivalry } from '../src/resolve'
import { updateSquad } from '../src/squad'
import { decide } from '../src/judgment'
import { triageScore } from '../src/triage'
import { assess } from '../src/care'

function company(seed = 1990) {
  const c = createCompany(seed)
  c.funds = 300000
  for (const id of [2, 3, 4]) hire(c, id)
  return c
}
function start(c: Company, ids = [0, 1, 2, 3], rules: Rules = campaignRules) {
  const plan = structuredClone(
    campaignPlan(
      c,
      // A rescue brings its own casualties, and forbids leaving them.
      offers(c).find((m) => !m.rescue)!,
      ids.map((id) => c.team.find((v) => v.id === id)!),
      { start: 'Advance', route: 'Center', reserve: 0 },
      rules,
    ),
  )
  c.battle = { plan, rules, commands: [], tick: 0 }
  return new Battle(plan, rules)
}
function finish(c: Company, b: Battle) {
  if (!b.tick) b.tick = 5 * hz
  b.finish('Secured')
  settle(c, b)
  const snapshot = JSON.stringify(c)
  settle(c, b)
  assert.equal(JSON.stringify(c), snapshot)
}
function fired() {
  const c = company()
  const b = start(c)
  b.allies[2].friendlyHits.push(0)
  careExchange(b, b.allies[1], b.allies[3])
  finish(c, b)
  return c
}
function bond(c: Company, x: number, y: number, day: number) {
  const [a, b] = [x, y].map((id) => c.team.find((v) => v.id === id)!)
  shareTable(c, a, b, day)
  shareTable(c, a, b, day + 1)
}

test('friendship needs all three links, permits overlapping cliques and loses an absent member', () => {
  const c = company()
  const a = c.team[0],
    b = c.team[1]
  bond(c, 0, 1, 1)
  bond(c, 1, 2, 3)
  regroup(c, 4)
  assert.deepEqual(circles(c, a), [])
  bond(c, 0, 2, 5)
  bond(c, 2, 3, 7)
  bond(c, 2, 4, 9)
  bond(c, 3, 4, 11)
  regroup(c, 12)
  assert.deepEqual(circles(c, c.team[2]), [
    [0, 1, 2],
    [2, 3, 4],
  ])
  assert.deepEqual(circles(c, a), [[0, 1, 2]])
  const state = loadCompany(JSON.stringify(c))
  const s = state.team[0]
  assert.deepEqual(circles(state, s), circles(c, a))
  const snapshot = JSON.stringify(state)
  const draft = loyalties(state, s, [s, state.team[1], state.team[3]])
  assert(draft?.peers[1].circle)
  assert(!draft.peers[2] && !draft.peers[3])
  assert.equal(JSON.stringify(state), snapshot)
  c.team = c.team.filter((s) => s !== b)
  regroup(c, 13)
  assert.equal(circles(c, a).length, 0)
  assert(c.files[a.id].life!.log.some((e) => e.title.includes('clique breaks')))
})
test('free evenings form cliques without player selection and time apart erodes them', () => {
  const c = company(1986)
  for (let i = 0; i < 14; i++) advance(c)
  assert(c.team.some((s) => circles(c, s).length))
  assert(c.team.some((s) => c.files[s.id].life!.log.some((e) => e.title.startsWith('A third chair'))))
  const v = loadCompany(JSON.stringify(c))
  v.team.reverse()
  for (let i = 15; i < 46; i++) {
    for (const x of [c, v]) {
      x.day = i + 1
      nightfall(x, i)
    }
  }
  for (const s of c.team) {
    assert.deepEqual(circles(c, s), [])
    assert.deepEqual(c.files[s.id].loyalties, v.files[s.id].loyalties)
  }
})
test('v0.23.0 · a personal grievance changes one understood order, the leader hears later and the replay preserves both decisions', () => {
  const c = fired()
  const [leader, , cole] = c.team
  assert.equal(grudge(c, cole, leader.id)?.cause, 'Friendly fire')
  assert(!grudge(c, leader, cole.id))
  const b = start(c, [0, 1, 2, 3], '0.23.0'),
    old = new Battle(b.plan, '0.22.0')
  const u = b.allies[2],
    l = b.allies[0]
  assert(!u.squad.refusal)
  while (b.time < 3) {
    b.step()
    old.step()
  }
  const stop = u.reflection!.events.find((e) => e.kind === 'Refused order')!
  const heard = l.reflection!.events.find((e) => e.kind === 'Refusal heard')!
  assert(stop.time > 0 && heard.time > stop.time)
  assert.equal(stop.peer, leader.id)
  assert.equal(heard.peer, cole.id)
  assert.equal(b.mode(u), 'Hold')
  assert.equal(b.mode(b.allies[1]), 'Advance')
  assert.equal(old.mode(old.allies[2]), 'Advance')
  assert.equal(u.advancing, false)
  assert(!u.squad.order)
  assert(
    l.squad.listeners.some((v) => v.id === cole.id && v.reply === 'Declined') ||
      l.squad.history.some((e) => e.title.includes('refused')),
  )
  const view = resume(JSON.parse(JSON.stringify({ ...c.battle, tick: b.tick })), false)
  assert.deepEqual(view.allies[2].reflection, u.reflection)
  assert.equal(view.mode(view.allies[2]), 'Hold')
  while (b.time < 8) b.step()
  assert.equal(b.mode(u), 'Advance')
  assert.equal(u.reflection!.events.filter((e) => e.kind === 'Refused order').length, 1)
  finish(c, b)
  assert.equal(grudge(c, leader, cole.id)?.cause, 'Walked away')
  assert(c.files[2].tours.at(-1)?.reflection?.events.some((e) => e.kind === 'Refused order'))
  const record = c.reports[0].record
  const before = grudge(c, cole, leader.id)!.heat
  assert(arrange(c, 2, 0, 'Clear the air', c.day))
  assert((grudge(c, cole, leader.id)?.heat ?? 0) < before)
  assert.equal(record.plan.team[2].ties?.peers[0].heat, before)
  const replay = resume(JSON.parse(JSON.stringify({ ...record, tick: hz * 3 })), false)
  assert.deepEqual(replay.allies[2].reflection, view.allies[2].reflection)
})
test('v0.23.0 · a new command ends a refusal, mishearing and radio silence never create a report', () => {
  const c = fired()
  const b = start(c, [0, 1, 2, 3], '0.23.0'),
    u = b.allies[2],
    l = b.allies[0]
  b.tick = hz * 2
  const msg = {
    from: l.s.id,
    formation: 'Wedge' as const,
    sent: 1,
    due: 1.1,
    interval: 3,
    misheard: true,
  }
  u.squad.pending = msg
  updateSquad(b, u)
  assert.equal(u.squad.status, 'Unclear')
  assert(!resisting(b, u))
  b.plan.radio = ['Silent', 'Silent']
  u.squad.pending = { ...msg, misheard: false }
  updateSquad(b, u)
  assert(resisting(b, u))
  assert(!l.squad.replies.some((r) => r.declined))
  b.pending = { order: 'Hold', due: b.tick }
  b.transmit()
  assert(!resisting(b, u))
  assert.equal(u.squad.status, 'Assembling')
  assert(!refuse(b, u, l.s.id, true))
})
test('standing orders, casualty commitments, pressure and a visible friend affect the decision independently', () => {
  const c = fired(),
    b = start(c)
  const u = b.allies[2]
  const p = u.reflection!.ties!
  p.peers[0].heat = 25
  u.social!.trust[0] = 45
  u.stress = 15
  b.order = 'Balanced'
  assert(!refuse(b, u, 0, false))
  u.stress = 35
  assert(!refuse(b, u, 0, false))
  p.peers[1] = { name: 'Hayes', day: 1, circle: true }
  u.mind.allies.push({ id: 1, name: 'Hayes', x: 16, y: 30, face: 0 })
  assert(!refuse(b, u, 0, false))
  u.mind.allies[0].stopping = true
  u.mind.team.duty = 1
  assert(!refuse(b, u, 0, false))
  u.mind.team.duty = undefined
  assert(refuse(b, u, 0, false))
  assert.match(u.reflection!.events.at(-1)!.detail, /Hayes/)
})
test('supper can spread a grievance one step, but shared friends can defend the accused instead', () => {
  const c = fired()
  const [a, , source, listener, other] = c.team
  listener.bonds = { [source.id]: 85 }
  other.bonds = { [listener.id]: 85 }
  shareTable(c, source, listener, c.day)
  const g = grudge(c, listener, a.id)!
  assert.equal(g.cause, 'Took sides')
  assert.equal(g.friend, source.id)
  assert(!listener.history?.resentment[a.id])
  const before = g.heat
  shareTable(c, source, listener, c.day + 1)
  assert.equal(g.heat, before)
  shareTable(c, listener, other, c.day + 2)
  assert(!grudge(c, other, a.id))
  other.bonds = { [source.id]: 90, [a.id]: 90 }
  other.character!.Cooperation = 85
  const prior = grudge(c, source, a.id)!.heat
  shareTable(c, source, other, c.day + 3)
  assert(!grudge(c, other, a.id))
  assert(grudge(c, source, a.id)!.heat < prior)
  assert(c.files[other.id].life!.log.some((e) => e.title === 'Caught between friends'))
})
test('an apology can leave hard feelings, a real rescue carries more weight', () => {
  const c = fired()
  const a = c.team[2]
  const before = grudge(c, a, 0)!.heat
  assert(arrange(c, a.id, 0, 'Clear the air', c.day))
  assert(grudge(c, a, 0)!.heat < before)
  assert(!arrange(c, a.id, 0, 'Clear the air', c.day))
  const b = start(c, [0, 2])
  careExchange(b, b.allies[0], b.allies[1])
  finish(c, b)
  assert(!grudge(c, a, 0))
  assert(ties(c, a)?.ties[0].rescued)
  assert(c.files[2].life!.log.some((e) => e.title === 'Let it go · Voss'))
})
test('a clique changes attention to a real report and support tolerance, never sight or prior rules', () => {
  const c = company()
  bond(c, 0, 1, 1)
  bond(c, 0, 2, 3)
  bond(c, 1, 2, 5)
  regroup(c, 6)
  const b = start(c),
    old = new Battle(b.plan, '0.22.0')
  const u = b.allies[2],
    was = old.allies[2]
  assert.equal(supportBias(u, 0) - supportBias(was, 0), 4)
  assert.equal(supportBias(u, 3), supportBias(was, 3))
  weighReport(b, u, 0, 4, 2)
  weighReport(old, was, 0, 4, 2)
  assert.equal(u.social!.reports.get(4)!.weight - was.social!.reports.get(4)!.weight, 4)
  assert.equal(u.mind.contacts.length, 0)
  assert(u.reflection!.events.some((e) => e.kind === 'Clique'))
})
test('competition needs two shared ratings, responds to a rival in sight and ends when he gives aid', () => {
  const c = company()
  c.files[2].traits.ambition = 19
  for (const day of [1, 2]) {
    const b = start(c, [2, 3])
    finish(c, b)
    if (day === 1) assert(!ties(c, c.team[2])?.contest)
  }
  const r = ties(c, c.team[2])!.contest!
  assert.equal(r.peer, 3)
  const b = start(c, [2, 3]),
    u = b.allies[0]
  u.mind.allies = []
  assert(!rivalry(u))
  Object.assign(u, { x: 15, y: 35, goal: { x: 60, y: 35 } })
  u.mind.allies.push({
    id: 3,
    name: 'Petric',
    x: 21,
    y: 35,
    face: 0,
    stride: { x: 1, y: 0, at: b.time },
  })
  assert.equal(rivalry(u)?.id, 3)
  decide(b, u, false)
  assert(u.mind.options.some((v) => v.factors.Rivalry))
  u.mind.allies[0].stride!.x = -1
  assert(!rivalry(u))
  careExchange(b, b.allies[1], u)
  finish(c, b)
  assert(!ties(c, c.team[2])!.contest)
})
test('loyalty can break a triage tie without bypassing discovery, a direct priority or imminent death', () => {
  const c = fired(),
    b = start(c, [3, 1, 2]),
    [u, v, w] = b.allies
  assert.match(u.reflection!.ties!.peers[1].reason!, /saved me/)
  b.tick = 5 * hz
  for (const casualty of [v, w])
    Object.assign(casualty, { down: true, x: 16, y: 32, bleeding: 1, blood: 70, fell: 1 })
  const score = () => triageScore(b, u, v, 3) - triageScore(b, u, w, 3)
  assert(score() > 0)
  b.priority = w.s.id
  assert(score() < 0)
  b.priority = null
  w.blood = 43
  assert(score() < 0)
  u.mind.witnessed.clear()
  u.squad.casualties.clear()
  assess(b, u)
  assert(!u.drag && !u.aid)
})
test('old checkpoints keep their original evening rules and never gain a retroactive quarrel', () => {
  const c = company()
  const b = start(c, [0, 2], '0.21.0')
  b.allies[1].friendlyHits.push(0)
  finish(c, b)
  assert(c.team.every((v) => !ties(c, v)))
})
test('an old file can retain a specific injury, without inventing a grievance or putting one in the old replay', () => {
  const c = company()
  const b = start(c, [0, 1, 2], '0.21.0')
  b.allies[2].friendlyHits.push(0)
  finish(c, b)
  const old = JSON.stringify(c.reports)
  const v = loadCompany(JSON.stringify(c))
  assert.equal(grudge(v, v.team[2], 0)?.cause, 'Friendly fire')
  assert.equal(grudge(v, v.team[2], 1), undefined)
  assert.equal(JSON.stringify(v.reports), old)
  const copy = loadCompany(JSON.stringify(v))
  assert.deepEqual(copy.files[2].loyalties, v.files[2].loyalties)
})
test('a dropped promise of cover can become a grudge and change how much weight a voice carries', () => {
  const c = company()
  const b = start(c, [0, 2])
  exchange(b, b.allies[1], 0, 'Cover lost', 'Pulled off the crossing.', -4)
  finish(c, b)
  const soldier = c.team[2]
  assert.equal(grudge(c, soldier, 0)?.cause, 'Broken cover')
  const run = start(c, [0, 2])
  const u = run.allies[1]
  const previous = new Battle(run.plan, '0.22.0')
  for (const r of [run, previous]) weighReport(r, r.allies[1], 0, 3, 0)
  assert(u.social!.reports.get(3)!.weight < previous.allies[1].social!.reports.get(3)!.weight)
  assert(u.reflection!.events.some((e) => e.kind === 'Grudge'))
  assert.equal(u.mind.contacts.length, 0)
})

test('incoming fire recalls a broken promise of cover by the same leader', () => {
  const c = company()
  const b = start(c, [3, 1])
  const u = b.allies[1]
  const leader = { name: 'Petric', day: 1, heat: 34, incident: 'Broken cover' as const }
  u.reflection!.ties = { discipline: 18, peers: { 3: leader } }
  u.social!.trust[3] = 52
  b.tick = 20 * hz
  u.stress = 17
  assert(!refuse(b, u, 3, false))
  u.lastThreat = b.time - 0.1
  u.reflection!.ties.peers[3] = { ...leader, incident: 'Friction' }
  assert(!refuse(b, u, 3, false))
  u.reflection!.ties.peers[3] = leader
  assert(refuse(b, u, 3, false))
  assert.match(u.reflection!.events.at(-1)!.detail, /gun went quiet/)
})
