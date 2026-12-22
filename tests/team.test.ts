import { pairsReplay } from './fixtures'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Battle, hz, resume } from '../src/sim'
import { defaults, toPlan } from '../src/scenario'
import { currentContact, perceive } from '../src/perception'
import { clear, distance, Paths } from '../src/arena'
import { finishResponse } from '../src/psychology'
import {
  considerSupport,
  offerCover,
  commitSupport,
  updateTeam,
  transmit,
  contactCall,
} from '../src/team'
import { decide } from '../src/judgment'
import { spacedStep } from '../src/spacing'
import { occurred } from '../src/review'

function fixture() {
  const setup = defaults()
  setup.map = 0
  setup.teams.forEach((t) => (t.roster.length = 2))
  const b = new Battle(toPlan(setup))
  b.boxes = []
  b.paths = new Paths([])
  b.tick = hz
  const [a, m, v, w] = b.units
  Object.assign(a, { x: 11, y: 30 })
  Object.assign(m, { x: 11, y: 35 })
  Object.assign(v, { x: 29, y: 30 })
  Object.assign(w, { x: 98, y: 60 })
  // Start with two independently confirmed sightings.
  a.nextCall = m.nextCall = Infinity
  perceive(b, a)
  perceive(b, m)
  assert.equal(a.target, v)
  assert.equal(m.target, v)
  return { a, m, v, b, c: currentContact(a)! }
}

test('the listener processes the transmitted position and reports a separate outcome', () => {
  const { b, a, m, c, v } = fixture()
  const call = transmit(b, a, c, 'Contact', [m])!
  const r = call.recipients[0]
  assert.equal(r.arrived, undefined)
  assert.deepEqual(m.mind.team.log, [])
  const initial = { ...call.point }
  v.x = c.x = 30
  b.tick += hz
  perceive(b, m)
  assert.deepEqual(initial, call.point)
  assert.equal(r.result, 'Already visible')
  assert.equal(r.track, currentContact(m)?.number)
  assert.equal(m.mind.team.lastRadio, b.time)
  assert.deepEqual(m.mind.team.log, [call.id])
  assert.equal('id' in call.point, false)
})

test('radio silence and reports only are independent, with full service for older plans', () => {
  const { b, a, m, v, c } = fixture()
  b.plan.radio = ['Silent', 'Reports']
  a.nextCall = v.nextCall = 0
  contactCall(b, a, c)
  a.lastShot = b.time
  offerCover(b, a)
  assert.equal(b.signals.length, 0)
  b.plan.radio[0] = 'Reports'
  contactCall(b, a, c)
  offerCover(b, a)
  assert.deepEqual(
    b.signals.map((c) => c.kind),
    ['Contact'],
  )
  delete b.plan.radio
  offerCover(b, a)
  assert.equal(b.signals.at(-1)?.kind, 'Cover')
  assert.equal(b.signals.at(-1)?.recipients[0].to, m.s.id)
  assert.ok(!b.signals.some((c) => c.recipients.some((r) => r.to === v.s.id)))
})

test('recent reports suppress repeats while renewed fire can prompt an update', () => {
  const { b, a, c } = fixture()
  a.nextCall = 0
  contactCall(b, a, c)
  b.tick += 4 * hz
  contactCall(b, a, c)
  assert.equal(a.mind.team.withheld, 1)
  assert.equal(b.signals.length, 1)
  c.cue = 'Firing'
  b.tick += hz
  contactCall(b, a, c)
  assert.equal(b.signals.length, 2)
})

test('a nearby shot alone cannot unlock support, a targeted call can', () => {
  const { b, a, m } = fixture()
  a.lastShot = b.time
  offerCover(b, a)
  decide(b, m, true)
  const advance = () => m.mind.options.find((o) => o.title === 'Advance')!
  assert.equal(advance().factors['Supporting fire'], 0)
  assert.ok(!occurred(b, m, 'support'))
  b.tick += hz
  perceive(b, m)
  decide(b, m, true)
  assert.ok(occurred(b, m, 'support'))
  assert.ok(advance().factors['Supporting fire'] > 0)
  const r = b.signals[0].recipients[0]
  assert.equal(r.replyAt, undefined)
  b.tick += hz
  perceive(b, a)
  assert.equal(r.replyAt, b.time)
  assert.ok(r.replyAt > r.arrived!)
})

test('cover offers require local evidence and permit a soldier to refuse', () => {
  for (const reason of [
    'No matching threat',
    'Hold orders',
    'Incoming fire',
    'Wounded',
    'Weapon unavailable',
  ]) {
    const { b, a, m } = fixture()
    a.lastShot = b.time
    offerCover(b, a)
    b.tick += hz
    perceive(b, m)
    if (reason === 'Hold orders') b.order = 'Hold'
    if (reason === 'Incoming fire') m.lastThreat = b.time
    if (reason === 'Wounded') m.woundTime = b.time
    if (reason === 'Weapon unavailable') m.reload = 1
    const local = reason === 'No matching threat' ? undefined : currentContact(m)
    assert.equal(considerSupport(b, m, local), undefined)
    const r = b.signals[0].recipients[0]
    assert.equal(r.result, 'Staying')
    assert.equal(r.reason, reason)
    assert.equal(m.mind.team.support, undefined)
    assert.equal(occurred(b, m, 'bound'), false)
  }
})

test('a broken promise reaches the mover after a delay without leaking hidden state', () => {
  const { b, a, m } = fixture()
  a.lastShot = b.time
  offerCover(b, a)
  b.tick += hz
  perceive(b, m)
  const call = considerSupport(b, m, currentContact(m))!
  commitSupport(b, m, 'Advance')
  assert.equal(m.mind.team.support, call.id)
  a.jam = 1
  updateTeam(b, a)
  assert.equal(call.endReason, 'Weapon jam')
  assert.equal(call.recalled, undefined)
  assert.equal(considerSupport(b, m, currentContact(m)), call)
  b.tick += hz
  perceive(b, m)
  assert.equal(call.recalled, b.time)
  assert.equal(call.recipients[0].stopReason, 'Support withdrawn')
  assert.equal(m.mind.team.support, undefined)
})

test('an offer recalled before the next scan never starts a move', () => {
  const { b, a, m } = fixture()
  a.lastShot = b.time
  offerCover(b, a)
  a.target = undefined
  updateTeam(b, a)
  b.tick += hz
  perceive(b, m)
  decide(b, m, true)
  assert.equal(b.signals[0].recipients[0].result, 'Interrupted')
  assert.equal(m.mind.team.support, undefined)
  assert.equal(m.mind.team.lastMove, -1)
})
test('a response ending on its first tick still has a valid timeline origin', () => {
  const { b, a } = fixture()
  finishResponse(b, a, 'Down')
  const r = a.mind.responses[0]
  assert.equal(r.at, r.end)
  assert.equal(r.steps.length, 1)
  assert.equal(r.steps[0].at, r.at)
  assert.deepEqual(r.phases, {})
})
test('a teammate on the last waypoint cannot be walked through or pushed aside', () => {
  const { b, a, m } = fixture()
  m.x = a.x + 1.44
  m.y = a.y
  const pos = { x: m.x, y: m.y }
  a.goal = { ...pos }
  a.path = [a.goal]
  const q = spacedStep(b, a, a.goal, distance(a, a.goal), 0.1)
  assert.equal(q, undefined)
  assert.equal(distance(a, a.goal), 0)
  assert.equal(distance(m, pos), 0)
  assert.equal(a.path.length, 0)
})
test('crowded corners remain passable and teammates keep space across the depot', () => {
  const b = new Battle(pairsReplay(42826, 1))
  const u = b.units[4]
  let waited = false
  while (!b.outcome && b.time < 26) {
    b.step()
    for (const v of b.units) {
      if (v.down) continue
      if (v.mind.yieldSince >= 0) {
        waited = true
        assert.ok(b.time - v.mind.yieldSince < 2)
      }
      for (const w of b.units)
        if (w.side === v.side && w !== v && !w.down) assert.ok(distance(w, v) > 0.7)
      assert.ok(clear(b.boxes, v, v, 0, 0.37))
    }
  }
  assert.ok(waited)
  assert.ok(u.y < 44, 'Costa reached the north side of the blocked corner')
})
test('reconstructing an in-flight call reproduces replies, tracks, movement and interruptions', () => {
  const plan = pairsReplay(42835),
    b = new Battle(plan)
  while (!b.outcome && !occurred(b, b.units[0], 'bound')) b.step()
  assert.ok(!b.outcome)
  const id = b.units[0].mind.team.support!
  const call = b.signals[id]
  const r = call.recipients[0]
  assert.equal(r.result, 'Moving')
  const mid = resume({ plan, tick: Math.round((call.sent + 0.1) * hz), commands: [] }, false)
  assert.equal(mid.signals[id].recipients[0].arrived, undefined)
  while (!b.outcome) b.step()
  while (!mid.outcome) mid.step()
  assert.ok(r.progress! > 1)
  assert.ok(r.stopped! > r.arrived!)
  assert.deepEqual(b.signals, mid.signals)
  assert.deepEqual(b.events, mid.events)
  assert.ok(b.units.every((v) => v.mind.team.log.length <= 80))
})

test('a teammate in a different sector cannot promise useful support', () => {
  const { b, a, m } = fixture()
  a.lastShot = b.time
  offerCover(b, a)
  b.tick += hz
  perceive(b, m)
  const other = { ...currentContact(m)!, y: 52 }
  assert.equal(considerSupport(b, m, other), undefined)
  assert.equal(b.signals[0].recipients[0].reason, 'No matching threat')
  assert.equal(m.mind.team.support, undefined)
})

test('an unseen casualty cannot recall an offer, a witnessed fall cancels it locally', () => {
  const { b, a, m } = fixture()
  a.lastShot = b.time
  offerCover(b, a)
  b.tick += hz
  perceive(b, m)
  const c = currentContact(m)
  const call = considerSupport(b, m, c)!
  commitSupport(b, m, 'Advance')
  a.down = true
  updateTeam(b, a)
  assert.equal(call.endReason, 'Down')
  assert.equal(call.recalled, undefined)
  assert.equal(considerSupport(b, m, c), call)
  m.mind.witnessed.add(a.s.id)
  assert.equal(considerSupport(b, m, c), undefined)
  assert.equal(call.recipients[0].stopReason, 'Covering teammate down')
})

test('changing a single radio setting persists in the plan without disabling personal perception', () => {
  const s = defaults()
  s.teams[0].radio = 'Silent'
  s.teams[1].radio = 'Reports'
  const plan = JSON.parse(JSON.stringify(toPlan(s)))
  const b = new Battle(plan)
  while (!b.outcome && b.time < 30) b.step()
  assert.deepEqual(plan.radio, ['Silent', 'Reports'])
  assert.ok(b.signals.length > 0)
  assert.ok(
    b.signals.every(
      (c) => c.kind === 'Contact' && b.units.some((v) => v.side === 1 && v.s.id === c.from),
    ),
  )
  assert.ok(b.allies.every((v) => !v.mind.team.log.length))
  assert.ok(b.allies.some((v) => v.mind.lastSeen >= 0 && v.shots > 0))
})
