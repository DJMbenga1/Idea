import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  advance,
  campaignPlan,
  createCompany,
  hire,
  loadCompany,
  offers,
  settle,
  type Company,
} from '../src/campaign'
import { arrange } from '../src/companyLife'
import { actingOn, personalWeights } from '../src/convictions'
import { needs, project } from '../src/endeavours'
import { malfunction } from '../src/handling'
import { evenings, lifeOf, newLife, shareTable } from '../src/lives'
import { issued, toggleIssue } from '../src/logistics'
import { campaignRules, soldier, type Rules } from '../src/model'
import { incomingRecall } from '../src/outlook'
import { Battle, hz, resume, type Outcome } from '../src/sim'
import { aidReach, careExchange, exchange, reputation, supportBias, weighReport } from '../src/social'
import { chooseWatch } from '../src/temperament'

function squad() {
  const c = createCompany(1990)
  c.funds = 200000
  for (const id of [2, 3, 4]) hire(c, id)
  for (const s of c.team) c.files[s.id].life = newLife(c, s)
  return c
}
function deploy(c: Company, ids = [0, 1, 2], rules: Rules = campaignRules, reserve = 0) {
  const team = ids.map((id) => c.team.find((s) => s.id === id)!)
  const plan = structuredClone(
    campaignPlan(c, offers(c)[0], team, { start: 'Advance', route: 'Center', reserve }),
  )
  c.battle = { plan, rules, commands: [], tick: 0 }
  const b = new Battle(plan, rules)
  b.tick = 5 * hz
  return b
}
function finish(c: Company, b: Battle, outcome: Outcome = 'Secured') {
  b.finish(outcome)
  settle(c, b)
  const settled = JSON.stringify(c)
  settle(c, b)
  assert.equal(JSON.stringify(c), settled)
}
function trust(c: Company, a: number, b: number, score: number) {
  const s = c.team.find((s) => s.id === a)!
  ;(s.trust ??= {})[b] = score
}
test('a private project belongs to a service history and advances once per day through distinct activities', () => {
  const c = createCompany(1990)
  const [a, b] = c.team
  const original = JSON.stringify(c)
  assert.deepEqual(lifeOf(c, a), lifeOf(c, a))
  assert.equal(JSON.stringify(c), original)
  assert.equal(new Set(Array.from({ length: 32 }, (_, i) => project(soldier(i)).title)).size, 21)
  assert.deepEqual(project(a), project({ ...a, name: 'Calls himself Max' }))
  a.restDay = true
  advance(c)
  const l = c.files[0].life!
  assert.equal(l.step, 1)
  assert(arrange(c, a.id, b.id, 'Share a meal', c.day))
  assert(!arrange(c, a.id, b.id, 'Share a meal', c.day))
  assert.equal(l.step, 2)
  const first = deploy(c, [0, 1])
  first.allies[0].helped = 1
  finish(c, first)
  assert.equal(l.step, 2)
  const before = l.rates.Purpose
  const again = deploy(c, [0, 1])
  again.allies[0].helped = 1
  finish(c, again)
  assert.equal(l.step, 3)
  assert.equal(l.rates.Purpose, before - 2)
  assert.equal(c.files[0].events.filter((e) => e.title.startsWith(project(a).title)).length, 3)
  assert.deepEqual(loadCompany(JSON.stringify(c)).files[0].life, l)
})
test('a debt follows its recipient, passes on after a death, and needs real help to settle', () => {
  const c = squad()
  const a = deploy(c, [0, 1])
  careExchange(a, a.allies[1], a.allies[0])
  finish(c, a)
  const l = c.files[0].life!
  assert.equal(l.vow?.peer, 1)
  const alone = deploy(c, [0, 2])
  assert.equal(alone.allies[0].reflection?.intentions?.vow, undefined)
  finish(c, alone)
  const b = deploy(c, [0, 1])
  const [u, v] = b.allies
  const old = new Battle(b.plan, '0.20.0')
  assert.equal(supportBias(u, 1) - supportBias(old.allies[0], 1), 5)
  assert(Math.abs(aidReach(u, v) - aidReach(old.allies[0], old.allies[1]) - 2) < 1e-8)
  v.dead = true
  finish(c, b)
  assert.deepEqual(l.vow, { kind: 'Carry it on', peer: 3, day: 3, forWhom: 1 })
  const next = deploy(c, [0, 3])
  careExchange(next, next.allies[0], next.allies[1])
  finish(c, next)
  assert.equal(l.vow, undefined)
  assert(l.log.some((e) => e.title.includes('Kept his word')))
})
test('friendly fire leaves a particular debt which cannot be paid to a substitute', () => {
  const c = squad()
  const a = deploy(c)
  a.allies[1].friendlyHits.push(0)
  finish(c, a)
  const l = c.files[0].life!
  assert.equal(l.vow?.kind, 'Make amends')
  const b = deploy(c)
  careExchange(b, b.allies[0], b.allies[2])
  finish(c, b)
  assert.equal(l.vow?.peer, 1)
  const d = deploy(c)
  exchange(d, d.allies[1], 0, 'Cover held', 'Stayed.')
  finish(c, d)
  assert.equal(l.vow, undefined)
})
test('a rumour travels two tables, cannot return as evidence and loses to personal experience', () => {
  const c = squad()
  const [a, b, d, e, f] = c.team
  trust(c, 2, 0, 88)
  trust(c, 3, 2, 88)
  trust(c, 4, 3, 88)
  const l = c.files[0].life!
  l.tales = [{ act: 'Cover lost', subject: 1, day: 1, via: [0], place: 'Mill', weight: 0 }]
  shareTable(c, a, d, 1)
  shareTable(c, d, e, 1)
  shareTable(c, e, f, 1)
  shareTable(c, d, a, 1)
  assert.deepEqual(l.tales[0].via, [0])
  const heard = c.files[3].life!.tales[0]
  assert.deepEqual(heard.via, [0, 2, 3])
  assert(heard.weight < 0)
  assert.equal(c.files[4].life!.tales.length, 0)
  assert.equal(c.files[3].tours.length, 0)
  const before = reputation(e, d.id)
  const next = deploy(c, [3, 1])
  const u = next.allies[0]
  const old = new Battle(next.plan, '0.20.0')
  assert.equal(u.mind.contacts.length, 0)
  assert.equal(u.reflection!.events.length, 0)
  weighReport(next, u, b.id, 42, 5)
  weighReport(old, old.allies[0], b.id, 42, 5)
  assert.equal(
    u.social!.reports.get(42)!.weight - old.allies[0].social!.reports.get(42)!.weight,
    heard.weight,
  )
  assert.equal(u.mind.contacts.length, 0)
  assert.equal(u.reflection!.events.at(-1)?.kind, 'Word of mouth')
  exchange(next, u, b.id, 'Report confirmed', 'By sight.', 4)
  finish(c, next)
  assert.equal(reputation(e, 2), before - 3)
  assert.deepEqual(c.files[3].life!.tales.find((t) => t.subject === 1)!.via, [3])
  assert(c.files[3].events.some((row) => row.title === 'Changed his mind'))
})
test('distrust, loyalty and the age of a story govern what someone believes', () => {
  const c = squad()
  const [a, b, d] = c.team
  c.files[0].life!.tales = [
    { act: 'Friendly fire', subject: b.id, day: 1, via: [0], place: 'Mill', weight: 0 },
  ]
  trust(c, 2, 0, 30)
  shareTable(c, a, d, 1)
  assert.equal(c.files[2].life!.tales.length, 0)
  trust(c, 2, 0, 53)
  d.bonds = { [b.id]: 95 }
  shareTable(c, a, d, 2)
  assert.equal(c.files[2].life!.tales.length, 0)
  trust(c, 2, 0, 90)
  d.bonds = {}
  shareTable(c, a, d, 14)
  assert.equal(c.files[2].life!.tales.length, 0)
})
test('a custom is born in the field, needs practice to spread and survives its founder', () => {
  const c = squad()
  const [s, v] = c.team
  const a = deploy(c, [0])
  a.rng = () => 0
  assert(malfunction(a, a.allies[0]))
  finish(c, a)
  const l = c.files[0].life!
  assert.equal(l.custom?.kind, 'Chalk mark')
  assert.equal(l.custom?.uses, 0)
  shareTable(c, s, v, c.day)
  assert(!lifeOf(c, v).custom)
  const b = deploy(c, [0])
  const old = new Battle(b.plan, '0.20.0')
  b.rng = old.rng = () => 0
  assert(malfunction(b, b.allies[0]) && malfunction(old, old.allies[0]))
  assert(Math.abs(old.allies[0].jam - b.allies[0].jam - 0.25) < 1e-9)
  finish(c, b)
  trust(c, 1, 0, 80)
  shareTable(c, s, v, c.day)
  assert.deepEqual(c.files[1].life!.custom?.line, [0, 1])
  const gun = issued(c, 0).find((i) => i.slot === 'Weapon')!
  const d = deploy(c, [0, 1])
  d.allies[0].dead = true
  finish(c, d)
  assert.equal(gun.formerOwners?.[0].id, 0)
  assert.equal(gun.holder, undefined)
  toggleIssue(c, 2, gun.id)
  assert.equal(gun.holder, 2)
  const carried = deploy(c, [2])
  carried.allies[0].shots = 3
  finish(c, carried)
  assert.deepEqual(c.files[2].life!.custom?.line, [0, 2])
  assert(c.files[2].life!.heirlooms?.includes(gun.id))
  assert.deepEqual(c.files[0].life!.custom?.line, [0])
})
test('an abandoned weapon leaves no keepsake and an unused reserve starts no custom', () => {
  const c = squad()
  const b = deploy(c, [0, 1], campaignRules, 1)
  const serial = b.allies[0].s.equipment!.serial
  b.allies[0].dead = true
  b.allies[1].jams = 2
  finish(c, b, 'Defeated')
  assert(!c.stores.items.some((i) => i.id === serial))
  assert.equal(c.files[1].life!.custom, undefined)
})
test('vows and customs only change available choices and do not disclose unseen teammates', () => {
  const c = squad()
  const l = c.files[0].life!
  l.vow = { kind: 'Return the favour', peer: 1, day: 1 }
  l.custom = { kind: 'Two taps', line: [2, 0], uses: 0, source: 'Bridge', day: 1 }
  l.focus = 'Company'
  l.wants.Company = 83
  const b = deploy(c, [0, 1])
  const u = b.allies[0]
  b.boxes = []
  u.trait = 'Methodical'
  u.social!.values.Empathy = 12
  u.social!.values.Cooperation = 20
  Object.assign(u, { x: 15, y: 35 })
  assert(!chooseWatch(b, u, false))
  u.mind.allies.push({ id: 1, name: 'Hayes', x: 19, y: 35, face: 0, busy: 'jam' })
  assert.equal(chooseWatch(b, u, false)?.ally, 1)
  const weights: Record<string, number> = {}
  personalWeights(u, 'Watch teammate', weights, 1)
  assert.equal(weights['Personal vow'], 15)
  assert.equal(weights['Preoccupied · Company'], 11)
  actingOn(b, u, 'Watch teammate', weights)
  assert.equal(u.reflection!.events[0].kind, 'Preoccupation')
  assert(!JSON.stringify(b.plan).includes('lastStep'))
})
test('an inherited breathing ritual shortens the interruption and old recordings ignore it', () => {
  const c = squad()
  c.files[0].life!.custom = { kind: 'Count to four', line: [1, 0], day: 1, source: 'Depot', uses: 0 }
  c.team[0].outlook = {
    strain: 20,
    traces: [
      {
        kind: 'Under fire',
        day: 1,
        map: 0,
        count: 1,
        strength: 32,
        detail: 'Burst',
        operation: 'Depot',
      },
    ],
  }
  const b = deploy(c, [0])
  const old = new Battle(b.plan, '0.20.0')
  old.tick = b.tick
  for (const run of [b, old]) incomingRecall(run, run.allies[0], true)
  assert(Math.abs((old.allies[0].duckUntil - old.time) * 0.8 - (b.allies[0].duckUntil - b.time)) < 1e-8)
  assert.equal(b.allies[0].reflection?.events[0].kind, 'Custom')
  assert(!old.allies[0].reflection!.events.some((e) => e.kind === 'Custom'))
})
test('an isolated operator develops a preoccupation, accumulates strain and can find company again', () => {
  const c = squad()
  const s = c.team[0]
  const l = c.files[0].life!
  l.wants = { Company: 91, Quiet: 0, Mastery: 0, Purpose: 0 }
  for (let i = 0; i < 3; i++) {
    c.day++
    evenings(c, [], new Set(), new Set([1, 2, 3, 4]), new Set())
  }
  assert.equal(l.focus, 'Company')
  assert.equal(l.breaks, 1)
  assert.equal(s.outlook?.strain, 7)
  const frozen = JSON.stringify(c)
  evenings(c, [], new Set(), new Set(), new Set())
  assert.equal(JSON.stringify(c), frozen)
  shareTable(c, s, c.team[1], c.day)
  c.day++
  shareTable(c, s, c.team[2], c.day)
  assert(!l.focus)
})
test('several weeks at base are reproducible after a save and do not converge on universal neglect', () => {
  const c = squad()
  const v = loadCompany(JSON.stringify(c))
  v.team.reverse()
  for (let day = 0; day < 24; day++) {
    c.day++
    v.day++
    for (const state of [c, v]) evenings(state, [], new Set(), new Set(), new Set())
  }
  for (const s of c.team) {
    const l = c.files[s.id].life!
    assert.deepEqual(l, v.files[s.id].life)
    assert(l.log.length <= 36)
    assert(needs.some((k) => l.wants[k] < 50))
    assert(l.breaks < 3)
  }
  assert(c.team.some((s) => c.files[s.id].life!.log.some((e) => e.title.startsWith('After supper'))))
})
test('recorded needs and practices are frozen, with no campaign mutations when replayed', () => {
  const c = squad()
  const l = c.files[0].life!
  l.custom = { kind: 'Second bearing', line: [1, 0], day: 1, source: 'Depot', uses: 1 }
  l.focus = 'Quiet'
  l.wants.Quiet = 88
  const b = deploy(c)
  b.tick = 0
  while (!b.outcome && b.tick < 12 * hz) b.step()
  l.wants.Quiet = 0
  c.team[1].name = 'Changed later'
  assert.equal(b.plan.team[0].intentions?.intensity, 88)
  assert.equal(b.plan.team[0].intentions?.custom?.via, 'Hayes → Voss')
  const json = JSON.stringify(c)
  const copy = resume(JSON.parse(JSON.stringify({ ...c.battle, tick: b.tick })), false)
  assert.deepEqual(copy.allies[0].reflection, b.allies[0].reflection)
  assert.deepEqual(copy.allies[0].mind.options, b.allies[0].mind.options)
  assert.equal(JSON.stringify(c), json)
})
test('a regular can be left out, reconcile, and grieve for a tablemate while away from the front', () => {
  const c = squad()
  const [a, b, d] = c.team
  const l = c.files[0].life!
  for (const day of [1, 1, 2]) shareTable(c, a, b, day)
  assert(!l.regular)
  shareTable(c, a, b, 3)
  assert.equal(lifeOf(c, a).regular?.peer, b.id)
  c.day = 7
  a.character!.Sensitivity = 95
  for (const s of [a, b, d])
    c.files[s.id].life!.wants = { Company: 90, Purpose: 0, Mastery: 0, Quiet: 0 }
  b.partner = d.id
  d.partner = b.id
  b.bonds = { [d.id]: 95 }
  d.bonds = { [b.id]: 95 }
  trust(c, b.id, d.id, 90)
  trust(c, d.id, b.id, 90)
  evenings(c, [], new Set(), new Set([3, 4]), new Set())
  const tension = a.history!.resentment[b.id]
  assert(tension > 0)
  assert(l.log.some((e) => e.title.startsWith('Left out')))
  shareTable(c, a, b, c.day)
  assert(a.history!.resentment[b.id] < tension)
  assert(l.log.some((e) => e.title === 'Back at the same table'))
  const battle = deploy(c, [1, 2])
  battle.allies[0].dead = true
  finish(c, battle)
  assert(a.outlook?.traces.some((t) => t.kind === 'Grief' && t.peer === b.id))
  assert(!l.regular)
  assert(l.log.some((e) => e.title.startsWith('An empty chair')))
  assert.equal(c.files[0].tours.length, 0)
})
test('someone seeking purpose can help a patient without claiming a field rescue', () => {
  const c = squad()
  const [a, b] = c.team
  b.days = 4
  const l = c.files[0].life!
  const other = c.files[1].life!
  l.wants = { Company: 0, Quiet: 0, Mastery: 0, Purpose: 90 }
  other.wants = { Company: 0, Quiet: 99, Mastery: 0, Purpose: 0 }
  c.day = 2
  const busy = new Set([2, 3, 4])
  evenings(c, [], new Set(), busy, new Set([1]))
  assert(l.log.some((e) => e.title === 'A small favour' && e.peer === b.id))
  assert(other.log.some((e) => e.peer === a.id && e.detail.includes('boots')))
  assert(l.wants.Purpose < 80)
  c.day++
  other.wants.Company = 95
  other.wants.Quiet = 0
  l.wants.Company = 95
  evenings(c, [], new Set(), busy, new Set([1]))
  assert(l.log.some((e) => e.title === 'A visit to the ward' && e.peer === b.id))
  assert.equal(c.files[0].tours.length, 0)
  assert.equal(c.files[1].tours.length, 0)
})
test('only the confidant can take up unfinished work, on a later day, in place of his own', () => {
  const c = squad()
  const [voss, hayes, cole] = c.team
  const plan = c.files[0].life!
  plan.step = 1
  shareTable(c, voss, hayes, c.day)
  assert.equal(plan.confidant, 1)
  assert(c.files[1].life!.log.some((e) => e.detail.includes(project(voss).reply)))
  const b = deploy(c, [0, 2])
  b.allies[0].dead = true
  finish(c, b)
  const inherited = loadCompany(JSON.stringify(c))
  const l = inherited.files[1].life!
  assert.deepEqual(l.unfinished, [{ owner: 0, day: 1, need: 'Purpose' }])
  assert(!inherited.files[2].life!.unfinished)
  l.wants = { Purpose: 95, Company: 0, Quiet: 0, Mastery: 0 }
  const successor = inherited.team.find((s) => s.id === hayes.id)!
  successor.outlook = { strain: 24, traces: [] }
  inherited.team.find((s) => s.id === cole.id)!.days = 4
  inherited.day++
  evenings(inherited, [], new Set(), new Set([2, 3, 4]), new Set())
  assert.equal(l.unfinished?.length, 0)
  assert.equal(successor.outlook.strain, 19)
  assert.equal(l.log.filter((e) => e.detail.includes(project(voss).memorial)).length, 1)
  assert.equal(inherited.files[0].life!.step, 2)
})
test('repeated suppers exhaust the personal pool before repeating a line', () => {
  const c = squad()
  for (const day of [1, 8, 15, 22, 29]) shareTable(c, c.team[0], c.team[1], day)
  const rows = c.files[0].life!.log.filter((e) => e.title.startsWith('After supper'))
  assert.equal(new Set(rows.map((e) => e.detail)).size, 5)
})
