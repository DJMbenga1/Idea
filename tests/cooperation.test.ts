import { campaignRules, type Rules } from '../src/model'
import { pairsReplay } from './fixtures'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Battle, hz, resume } from '../src/sim'
import { defaults, pair, promote, resize, slot, teammate, toPlan } from '../src/scenario'
import { Paths, distance } from '../src/arena'
import { currentContact, perceive } from '../src/perception'
import { decide, lookAt } from '../src/judgment'
import { requestCover, transmit, considerSupport, updateTeam, commitSupport } from '../src/team'
import {
  activeCall,
  originCall,
  participant,
  buddy,
  learn,
  recall,
  caution,
  planLeg,
  xy,
} from '../src/cooperation'
import { occurred } from '../src/review'

// Two potential guards at the same distance. Keep the second in reserve
// except in tests of partner selection.
function sector(rules?: Rules) {
  const s = defaults()
  s.teams[0].roster.length = 3
  s.teams[1].roster.length = 1
  s.map = 0
  const b = new Battle(toPlan(s), rules)
  b.boxes = []
  b.paths = new Paths([])
  b.tick = 2 * hz
  const [u, g, other, v] = b.units
  Object.assign(u, { x: 12, y: 34 })
  Object.assign(g, { x: 12, y: 30 })
  Object.assign(other, { x: 12, y: 38, reserve: true })
  Object.assign(v, { x: 28, y: 34 })
  u.nextCall = g.nextCall = Infinity
  perceive(b, u)
  perceive(b, g)
  const c = currentContact(u)!
  assert.equal(g.target, v)
  assert.equal(u.target, v)
  return { b, u, g, other, v, c }
}

test('partner changes stay mutual through promotion, removal, addition and a saved setup', () => {
  const s = defaults(),
    team = s.teams[0]
  let r = pair(team.roster, 0, 3)
  const partners = () => r.map((_, i) => teammate(r, i))
  assert.deepEqual(partners(), [3, 2, 1, 0])
  r = promote(r, 2)
  assert.deepEqual(partners(), [2, 3, 0, 1])
  r = resize(r)
  assert.deepEqual(partners(), [2, -1, 0])
  r = resize(r, slot(3, 0))
  assert.deepEqual(partners(), [2, -1, 0, -1])
  r = pair(r, 1, 0)
  assert.deepEqual(partners(), [1, 0, -1, -1])
  r = pair(r, 1, -1)
  assert.deepEqual(partners(), [-1, -1, -1, -1])
  team.roster = pair(r, 1, 2)
  team.roster[2].role = 'Guard'
  const b = new Battle(toPlan(JSON.parse(JSON.stringify(s))))
  assert.equal(buddy(b, b.units[1]), b.units[2])
  assert.equal(b.units[2].s.role, 'Guard')
  assert.equal(buddy(b, b.units[0]), undefined)
})

test('role and recent reports can override pairing, but a missed reply affects only its listener', () => {
  const { b, u, g, other, c } = sector()
  other.reserve = false
  other.s.gun = g.s.gun
  const choose = () => participant(b, u, c, true)!.mate
  assert.equal(choose(), g)
  g.s.role = 'Mover'
  other.s.role = 'Guard'
  assert.equal(choose(), other)
  assert.equal(participant(b, u, c, false)!.mate, g)
  g.s.role = other.s.role = 'Flexible'
  recall(u, other.s.id).last = { ...xy(c), time: b.time }
  assert.equal(choose(), other)
  learn(u, other.s.id, b.time, false)
  assert.equal(choose(), g)
  assert.equal(other.mind.team.mates.size, 0)
  b.tick += 6 * hz
  assert.equal(choose(), g)
})

test('a request can follow a radio report across a wall without reading private readiness', () => {
  const { b, u, g, c } = sector()
  b.boxes = [{ x: 10, y: 32, w: 6, d: 1, h: 3, kind: 'stone' }]
  assert.equal(participant(b, u, c, true), undefined)
  recall(u, g.s.id).last = { ...xy(c), time: b.time }
  g.reload = 1
  assert.equal(participant(b, u, c, true)?.mate, g)
  assert.equal(participant(b, u, c, false), undefined)
  b.tick += 5 * hz
  assert.equal(participant(b, u, c, true), undefined)
})

test('a request can turn the guard toward the sector but cannot create a contact through a wall', () => {
  const { b, u, g, c } = sector()
  b.boxes = [{ x: 17, y: 26, w: 2, d: 14, h: 3, kind: 'stone' }]
  g.trait = 'Watchful'
  g.mind.contacts = []
  g.target = undefined
  g.mind.primary = 0
  const q = transmit(b, u, c, 'Request', [g], 'Move')!
  u.mind.team.requesting = q.id
  assert.equal(g.mind.team.requests.length, 0)
  b.tick += hz / 2
  perceive(b, g)
  decide(b, g, true)
  assert.equal(q.response, undefined)
  assert.equal(q.recipients[0].checking, b.time)
  assert.equal(g.mind.contacts.length, 0)
  assert.equal(g.target, undefined)
  assert.equal(g.mind.options[0].title, 'Check request')
  b.tick += Math.round(hz / 3)
  assert.deepEqual(lookAt(b, g), q.point)
  b.tick += hz
  perceive(b, g)
  considerSupport(b, g)
  const r = q.recipients[0]
  assert.equal(r.reason, 'No visual confirmation')
  assert.equal(r.replyAt, undefined)
  assert.equal(u.mind.team.mates.size, 0)
  b.tick += hz / 2
  perceive(b, u)
  assert.equal(u.mind.team.requesting, undefined)
  assert.equal(u.mind.team.mates.get(g.s.id)?.missed, 1)
  assert.equal(r.replyAt, b.time)
  assert.equal(g.shots, 0)
})

test('an honest decline when the guard cannot see the target leaves trust and resentment untouched', () => {
  const { b, u, g, c } = sector(campaignRules)
  b.boxes = [{ x: 17, y: 26, w: 2, d: 14, h: 3, kind: 'stone' }]
  g.trait = 'Watchful'
  g.mind.contacts = []
  g.target = undefined
  g.mind.primary = 0
  const q = transmit(b, u, c, 'Request', [g], 'Move')!
  u.mind.team.requesting = q.id
  b.tick += hz / 2
  perceive(b, g)
  decide(b, g, true)
  b.tick += hz
  perceive(b, g)
  considerSupport(b, g)
  b.tick += hz / 2
  perceive(b, u)
  assert.equal(q.recipients[0].reason, 'No visual confirmation')
  assert.equal(u.mind.team.requesting, undefined)
  assert.equal(u.mind.team.mates.get(g.s.id)?.missed, 0)
  assert.ok(u.mind.team.mates.get(g.s.id)!.busyUntil > b.time)
  assert.equal(u.social!.trust[g.s.id], undefined)
})

test('a late decline does not double count a timed-out request', () => {
  const { b, u, g, c } = sector()
  const q = transmit(b, u, c, 'Request', [g], 'Move')!
  u.mind.team.requesting = q.id
  b.tick += 3 * hz
  updateTeam(b, u)
  assert.equal(q.recipients[0].timedOut, b.time)
  perceive(b, g)
  considerSupport(b, g, currentContact(g))
  assert.equal(q.recipients[0].reason, 'Too late')
  b.tick += hz
  perceive(b, u)
  assert.equal(u.mind.team.mates.get(g.s.id)?.missed, 1)
})

test('higher priority first aid wins a simultaneous pair of requests without granting both', () => {
  const { b, u, g, other, c } = sector()
  other.reserve = false
  const first = transmit(b, u, c, 'Request', [g], 'Move')!
  const second = transmit(b, other, c, 'Request', [g], 'Aid')!
  b.tick += hz / 2
  perceive(b, g)
  considerSupport(b, g, currentContact(g))
  assert.equal(first.recipients[0].reason, 'Already committed')
  assert.equal(second.recipients[0].result, 'Agreed')
  assert.equal(activeCall(b, second).id, g.mind.team.covering)
  assert.equal(originCall(b, activeCall(b, second)), second)
  assert.equal(activeCall(b, second).task, 'Aid')
})

for (const task of ['Aid', 'Reload'] as const)
  test(task + ' support requires a round trip and ends with a delayed update', () => {
    const { b, u, g, c } = sector()
    if (task === 'Reload') u.reload = 3
    else u.aid = { patient: u, stop: xy(u), duration: 3, elapsed: 0, started: true }
    requestCover(b, u, c)
    const q = b.signals[0]
    const snapshot = structuredClone(q.candidates)
    assert.equal(q.task, task)
    assert.equal(occurred(b, u, 'request'), true)
    assert.equal(u.mind.team.duty, undefined)
    b.tick += hz / 2
    perceive(b, g)
    considerSupport(b, g, currentContact(g))
    const offer = activeCall(b, q)
    assert.equal(offer.kind, 'Cover')
    assert.equal(offer.recipients[0].arrived, undefined)
    assert.equal(u.mind.team.duty, undefined)
    b.tick += hz
    perceive(b, u)
    considerSupport(b, u, currentContact(u))
    assert.equal(offer.recipients[0].result, 'Assisted')
    assert.equal(occurred(b, u, 'assist'), true)
    assert.equal(u.mind.team.duty, offer.id)
    assert.equal(u.mind.team.support, undefined)
    assert.equal(offer.recipients[0].trail, undefined)
    b.tick++
    updateTeam(b, u)
    assert.ok(offer.recipients[0].supportedTime! > 0)
    u.reload = 0
    u.aid = undefined
    u.kit = false
    updateTeam(b, u)
    assert.equal(offer.recipients[0].completedAt, b.time)
    assert.equal(u.mind.team.duty, undefined)
    assert.equal(g.mind.team.covering, offer.id)
    b.tick += hz
    perceive(b, g)
    assert.equal(offer.recipients[0].closeHeard, b.time)
    assert.equal(offer.endReason, 'Teammate ready')
    assert.deepEqual(q.candidates, snapshot)
  })

test('ending a reload before the offer arrives declines the obsolete assignment', () => {
  const { b, u, g, c } = sector()
  const call = transmit(b, g, c, 'Cover', [u], 'Reload')!
  b.tick += hz
  perceive(b, u)
  considerSupport(b, u, currentContact(u))
  assert.equal(call.recipients[0].reason, 'Task changed')
  assert.equal(u.mind.team.duty, undefined)
})

test('a short route offsets from the guard’s firing lane and incoming fire changes direction preference', () => {
  const { b, u, g, c } = sector()
  g.y = 30
  const call = transmit(b, g, { ...c, y: 30 }, 'Cover', [u], 'Move')!
  u.goal = { x: 25, y: 23 }
  const route = planLeg(b, u, call)!
  assert.equal(route.crossing, false)
  assert.ok(route.point.y > 31)
  assert.ok(route.length <= 6.4)
  assert.ok(distance(u, route.point) > 1)
  b.tick += hz
  perceive(b, u)
  considerSupport(b, u, currentContact(u))
  commitSupport(b, u, 'Advance')
  const stop = u.mind.team.leg!.point
  u.lastThreat = b.time
  updateTeam(b, u)
  assert.equal(call.recipients[0].stopReason, 'Incoming fire')
  assert.ok(caution(u, b.time, stop) > 0)
  assert.equal(caution(u, b.time, { x: 2 * u.x - stop.x, y: 2 * u.y - stop.y }), 0)
  assert.equal(caution(u, b.time + 10, stop), 0)
  assert.equal(caution(g, b.time, stop), 0)
})

test('brief occlusion suspends effective support, reacquisition resumes it and a long loss ends it', () => {
  const { b, u, g, v } = sector()
  const c = currentContact(g)!
  const call = transmit(b, g, c, 'Cover', [u], 'Move')!
  g.mind.team.covering = call.id
  b.tick += hz
  perceive(b, u)
  considerSupport(b, u, currentContact(u))
  commitSupport(b, u, 'Advance')
  const r = call.recipients[0]
  u.travel += 0.25
  updateTeam(b, u)
  assert.equal(r.activeDistance, 0.25)
  g.target = undefined
  c.lastLost = b.time
  c.visible = false
  updateTeam(b, g)
  assert.equal(g.mind.team.covering, call.id)
  u.travel += 0.5
  updateTeam(b, u)
  assert.equal(r.progress, 0.75)
  assert.equal(r.activeDistance, 0.25)
  b.tick += 4
  g.target = v
  c.visible = true
  updateTeam(b, g)
  assert.equal(call.tracking![0].regained, b.time)
  u.travel += 0.25
  updateTeam(b, u)
  assert.equal(r.activeDistance, 0.5)
  g.target = undefined
  c.lastLost = b.time
  c.visible = false
  b.tick += 2 * hz
  updateTeam(b, g)
  assert.equal(call.endReason, 'Lost sight')
  assert.equal(u.mind.team.support, call.id)
})

test('a supported move, completion, and reciprocal offer replay in order without future information', () => {
  const plan = pairsReplay(42847)
  const b = new Battle(plan, '0.6.11'),
    u = b.units[4]
  while (!b.outcome && !occurred(b, u, 'handoff')) b.step()
  assert.ok(!b.outcome)
  const handoff = b.signals[u.mind.team.covering!]
  const offer = b.signals[handoff.returnedFor!]
  const r = offer.recipients[0],
    q = originCall(b, offer)
  assert.equal(q.kind, 'Request')
  assert.ok(q.candidates!.length > 0)
  assert.equal(q.candidates![0].id, offer.from)
  assert.equal(handoff.recipients[0].to, offer.from)
  assert.ok(r.activeDistance! > 3 && r.activeDistance! <= r.progress!)
  assert.ok(r.completedAt! < handoff.sent)
  const copy = resume({ plan, rules: b.rules, tick: Math.round(q.sent * hz), commands: [] }, false)
  assert.equal(copy.signals[q.id].response, undefined)
  assert.equal(copy.signals[offer.id], undefined)
  while (copy.tick < b.tick) copy.step()
  assert.deepEqual(copy.signals, b.signals)
})

test('in the valley a former guard can accept a return offer and head for shelter', () => {
  const b = new Battle(pairsReplay(42846, 0), '0.6.11')
  while (!b.outcome && b.time < 40) b.step()
  const returned = b.signals.find((c) => c.returnedFor != null && c.recipients[0].result === 'Moving')!
  const prior = b.signals[returned.returnedFor!]
  assert.equal(prior.from, returned.recipients[0].to)
  assert.equal(prior.recipients[0].to, returned.from)
  assert.ok(returned.recipients[0].activeDistance! > 1)
  assert.ok(returned.recipients[0].destination)
})

test('crossed requests resolve by role, then time, even with two soldiers from the same side of different pairs', () => {
  for (const preferMover of [false, true]) {
    const { b, u, g, c } = sector()
    g.slot = 2
    if (preferMover) {
      g.s.role = 'Mover'
      u.s.role = 'Guard'
    }
    const first = transmit(b, u, c, 'Request', [g], 'Move')!
    u.mind.team.requesting = first.id
    b.tick += 2
    const second = transmit(b, g, currentContact(g)!, 'Request', [u], 'Move')!
    g.mind.team.requesting = second.id
    b.tick += hz / 2
    for (const v of [g, u]) {
      perceive(b, v)
      considerSupport(b, v, currentContact(v))
    }
    const accepted = preferMover ? second : first
    const declined = preferMover ? first : second
    assert.equal(declined.recipients[0].reason, 'Waiting for my own support')
    assert.equal(accepted.recipients[0].result, 'Agreed')
    assert.equal(b.signals.filter((c) => c.kind === 'Cover').length, 1)
  }
})
