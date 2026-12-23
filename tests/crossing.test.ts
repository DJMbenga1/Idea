import test from 'node:test'
import assert from 'node:assert/strict'
import { daylight } from '../src/environment'
import { campaignRules } from '../src/model'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { lane } from './coverLane'
import { decide, intention } from '../src/judgment'
import { perceive, currentContact } from '../src/perception'
import { interruptSupport, transmit, updateTeam } from '../src/team'
import { crossingEvent, fieldEvent, occurred } from '../src/review'
import { distance } from '../src/arena'
import { protects } from '../src/cover'
import { waitForFire } from '../src/crossing'

test('Lesna Depot waits for a new burst and crosses under the second shot', () => {
  const setup = defaults(daylight)
  setup.map = 1
  setup.seed = 42979
  const b = new Battle(toPlan(setup, true), campaignRules)
  while (!b.outcome && b.time < 20) b.step()
  const call = b.signals.find((c) => c.kind === 'Cover' && c.recipients[0].readyAt != null)!
  const r = call.recipients[0]
  assert(r.waited && r.readyAt && r.departed && r.heardAtDeparture && r.replyAt && r.stopped)
  assert(r.waited < r.readyAt && r.readyAt <= r.heardAtDeparture && r.heardAtDeparture < r.departed)
  assert(r.departed < r.replyAt)
  assert.equal(r.result, 'Moving')
  assert.equal(r.stopReason, 'Covering fire stopped')
  assert(r.stopped > r.heard! + 1 && !r.completedAt)
  assert(r.destination?.sheltered)
  const guard = b.units.find((u) => u.s.id === call.from)!
  const pair = guard.shotLog.filter((s) => s.coverCall === call.id && s.target === 'Last sighting')
  assert.equal(pair.length, 2)
  assert.equal(pair[0].tick / hz, r.heardAtDeparture)
  assert(pair[1].tick / hz > r.departed && pair[1].tick / hz < r.stopped)
})

// Delay processing the first shot and offer long
// enough that this initial round is stale by the time the offer is processed.
function lateOffer(side = 0) {
  const setup = lane(side)
  const { b, guard, mover, tick } = setup
  while (!guard.shots && b.time < 8) tick()
  const call = b.signals[guard.mind.team.covering!]
  const r = call.recipients[0]
  b.tick = Math.ceil((r.expected + 0.4) * hz)
  perceive(b, mover)
  decide(b, mover, true)
  updateTeam(b, mover)
  assert.equal(mover.mind.team.crossing?.kind, 'Wait for fire')
  assert.equal(r.result, undefined)
  assert.equal(r.stopped, undefined)
  assert(!mover.advancing)
  return { ...setup, call, r }
}

for (const side of [0, 1]) {
  test('side ' + side + ' waits at the wall until a real follow-up shot, then reacts to it', () => {
    const { b, guard, mover, enemy, start, r, call } = lateOffer(side)
    assert.equal(intention(b, mover).title, 'Wait for fire')
    assert(protects(b, start, mover, call.point))
    assert.equal(r.heard, call.sent)
    b.fire(guard, enemy)
    assert.equal(r.heard, b.time)
    decide(b, mover, true)
    assert(!r.departed)
    b.tick += Math.ceil(0.3 * hz)
    perceive(b, mover)
    decide(b, mover, true)
    updateTeam(b, mover)
    assert.equal(r.result, 'Moving')
    assert.equal(r.departed, b.time)
    assert.equal(r.heardAtDeparture, r.heard)
    assert(!mover.mind.team.crossing)
  })
}

test('only audible fire on the assigned lane releases the waiting soldier', () => {
  const { b, guard, mover, enemy, call, r } = lateOffer()
  enemy.y += 12
  b.fire(guard, enemy)
  assert(guard.shotLog.at(-1)!.coverCall == null && r.heard === call.sent)
  enemy.y -= 12
  mover.stunnedUntil = b.time + 0.1
  b.fire(guard, enemy)
  assert.equal(guard.shotLog.at(-1)!.coverCall, call.id)
  assert.equal(r.heard, call.sent)
  b.tick += hz / 2
  assert(waitForFire(b, mover, call))
})

test('a recruit needs longer to react and a cautious mover wants fresher support', () => {
  const { b, guard, mover, enemy, call } = lateOffer()
  b.fire(guard, enemy)
  b.tick += 5
  mover.trait = 'Assertive'
  mover.s.ops = 0
  assert(waitForFire(b, mover, call))
  mover.s.ops = 18
  assert(!waitForFire(b, mover, call))
  b.tick += hz / 2
  assert(!waitForFire(b, mover, call))
  mover.trait = 'Cautious'
  assert(waitForFire(b, mover, call))
})

test('a silent offer times out without fabricating a departure, arrival or return duty', () => {
  const { b, mover, r } = lateOffer()
  b.tick = Math.ceil(mover.mind.team.crossing!.until * hz)
  updateTeam(b, mover)
  assert.equal(r.result, 'Staying')
  assert.equal(r.reason, 'No covering fire')
  assert.equal(r.decided, b.time)
  assert(!r.departed && !r.completedAt && !r.stopped && !r.trail)
  assert(!mover.mind.team.returnTo && mover.mind.team.support == null)
  assert(mover.cover && distance(mover, mover.cover) < 0.2)
})

test('waiting for an answer keeps the current shelter and still yields to an emergency', () => {
  const { b, mover, guard, start } = lane()
  const q = transmit(b, mover, currentContact(mover)!, 'Request', [guard], 'Move')!
  mover.mind.team.requesting = q.id
  mover.leaveAt = b.time - 1
  decide(b, mover, true)
  assert.equal(mover.mind.team.crossing?.call, q.id)
  assert.equal(mover.mind.shelter, start)
  assert(!mover.advancing)
  mover.pinned = true
  decide(b, mover, true)
  assert(!mover.mind.team.crossing)
})

function halfway() {
  const setup = lane()
  const { b, mover, guard, tick } = setup
  while (b.time < 9 && mover.mind.team.support == null) tick()
  const call = b.signals[guard.mind.team.covering!],
    r = call.recipients[0]
  assert.equal(r.result, 'Moving')
  assert(r.destination?.sheltered)
  Object.assign(mover, { x: 52.5, y: 35.9, cover: undefined, moving: true })
  mover.s.ops = 12
  return { ...setup, call, r }
}

test('the same witnessed loss can send a cautious soldier back or an assertive one ahead', () => {
  for (const trait of ['Cautious', 'Assertive'] as const) {
    const { b, mover, guard, call, r } = halfway()
    mover.trait = trait
    mover.mind.witnessed.add(guard.s.id)
    updateTeam(b, mover)
    assert.equal(r.stopReason, 'Covering teammate down')
    const t = mover.mind.team
    assert(!t.leg && t.support == null && !r.completedAt)
    assert.equal(t.crossing?.kind, 'Cover lost')
    assert.deepEqual(mover.cover, trait === 'Cautious' ? r.departure : r.destination!.point)
    assert(t.crossing?.box && protects(b, t.crossing.box, t.crossing.point, call.point))
    decide(b, mover, true)
    assert.equal(mover.mind.options[0].title, 'Seek cover')
    assert.equal(intention(b, mover).title, 'Cover lost')
  }
})

test('a distant wall can screen a prone soldier without a long dash back across the lane', () => {
  const { b, mover, guard, terrain, start, next, box, call } = halfway()
  Object.assign(mover, { x: 54.4, y: 36 })
  terrain(box, start, { ...next, x: 58, h: 2.4 })
  mover.mind.witnessed.add(guard.s.id)
  updateTeam(b, mover)
  decide(b, mover, true)
  assert.equal(mover.mind.team.crossing?.call, call.id)
  assert.equal(mover.mind.options[0].title, 'Get low')
  assert(!mover.advancing && !mover.cover)
})

test('a jam is private until the radio recall arrives', () => {
  const { b, guard, mover, r, call } = halfway()
  guard.jam = 2
  updateTeam(b, guard)
  updateTeam(b, mover)
  assert.equal(call.endReason, 'Weapon jam')
  assert(!r.stopped)
  assert.equal(mover.mind.team.support, call.id)
  b.tick += Math.ceil(0.8 * hz)
  perceive(b, mover)
  assert.equal(call.recalled, b.time)
  assert.equal(r.stopReason, 'Support withdrawn')
  assert.equal(mover.mind.team.crossing?.kind, 'Cover lost')
})

test('an unseen loss allows a burst pause, then silence makes the mover get low if all shelter is gone', () => {
  const { b, guard, mover, r, call, terrain } = halfway()
  terrain()
  guard.down = true
  interruptSupport(b, guard, 'Down')
  b.tick += Math.ceil(0.5 * hz)
  updateTeam(b, mover)
  assert.equal(mover.mind.team.support, call.id)
  b.tick += Math.ceil(1.5 * hz)
  updateTeam(b, mover)
  assert.equal(r.stopReason, 'Covering fire stopped')
  assert(!call.recalled && !r.completedAt)
  decide(b, mover, true)
  assert.equal(mover.mind.options[0].title, 'Get low')
  assert(!mover.advancing && !mover.cover && !mover.mind.team.leg)
})

test('the two crossing stops select the right soldier and survive replay', () => {
  const s = defaults(daylight)
  Object.assign(s, { map: 0, seed: 42822 })
  const b = new Battle(toPlan(s, true), campaignRules)
  const decisions = []
  for (const stop of ['wait for fire', 'cover lost'] as const) {
    while (!b.outcome && b.time < 45 && !crossingEvent(b, stop)) b.step()
    const actor = crossingEvent(b, stop)
    assert(actor && fieldEvent(stop) && occurred(b, b.units.at(-1)!, stop), stop)
    assert.equal(intention(b, actor).title.toLowerCase(), stop)
    decisions.push({
      stop,
      tick: b.tick,
      actor: actor.s.id,
      action: structuredClone(actor.mind.team.crossing),
    })
  }
  const copy = resume(
    JSON.parse(
      JSON.stringify({ plan: b.plan, commands: b.orders, tick: decisions[0].tick - 1, rules: b.rules }),
    ),
    false,
  )
  for (const { stop, tick, actor, action } of decisions) {
    while (copy.tick < tick) copy.step()
    const unit = crossingEvent(copy, stop)!
    assert.equal(unit.s.id, actor)
    assert.deepEqual(unit.mind.team.crossing, action)
  }
  assert.deepEqual(copy.signals, b.signals)
})
