import assert from 'node:assert/strict'
import { test } from 'node:test'
import { animatedPose } from '../src/animation'
import { pose } from '../src/body'
import { filmEvents, highlights } from '../src/cinema'
import { daylight } from '../src/environment'
import { floorOf, floorView } from '../src/floors'
import { foliageCluster, grassClump } from '../src/foliage'
import { campaignRules, type RadioMode } from '../src/model'
import { pairedAngles, partnerFor, teammates } from '../src/partners'
import { defaults, toPlan } from '../src/scenario'
import { gesture, recordSignal, signals } from '../src/signals'
import { Battle, hz, resume } from '../src/sim'
import { exchange } from '../src/social'
import { featuredMark, tapeMarks } from '../src/tapes'

function battle(mode: RadioMode = 'Full') {
  const settings = defaults(daylight)
  settings.teams[0].radio = mode
  return new Battle(toPlan(settings, true), campaignRules)
}
function until(b: Battle, tick: number) {
  while (!b.outcome && b.tick < tick) b.step()
}

test('a listener has no signal, marker or acknowledgment before delivery', () => {
  const b = battle()
  const [leader, u] = b.allies
  until(b, 16)
  const [call] = signals(leader)
  assert.ok(!call.local && gesture(leader, b.time))
  assert.equal(signals(u).length, 0)
  assert.equal(gesture(u, b.time), undefined)
  assert.ok(!highlights(b, u.s.id, true).some((e) => e.label.startsWith('Order received')))
  assert.ok(u.squad.pending)
  const due = u.squad.pending.due
  // Delivery runs when this soldier next processes the inbox. The due
  // time is a lower bound, not the actual moment of acknowledgment.
  until(b, Math.ceil(due * hz))
  while (u.squad.pending && b.tick < 2 * hz) {
    assert.equal(signals(u).length, 0)
    b.step()
  }
  const [answer] = signals(u)
  assert.equal(answer.at, b.time)
  assert.equal(answer.at, u.squad.lastHeard)
  assert.ok(answer.at >= due)
  assert.equal(answer.sent, call.at)
  assert.ok(answer.at > call.at)
  assert.equal(answer.from, leader.s.id)
  const received = tapeMarks(b, u.s.id).find((e) => e.tick === b.tick && e.peer === leader.s.id)
  assert.ok(received?.label.startsWith('Order received'))
})

test('a silent formation signal uses the free hand, without moving the muzzle or collision rig', () => {
  const b = battle('Silent'),
    u = b.allies[0]
  until(b, 18)
  assert.ok(gesture(u, b.time)?.s.local)
  const before = pose(u, b.time)
  const rig = animatedPose(b.terrain, u, b.time)
  assert.ok(rig.limbs[0].hand[2] > rig.shoulders[2])
  assert.deepEqual(rig.limbs[1].hand, rig.barrel(0.256, -0.057))
  assert.deepEqual(before.limbs, pose(u, b.time).limbs)
  const muzzle = rig.barrel(1)
  u.lost = 'left arm'
  assert.equal(gesture(u, b.time), undefined)
  assert.deepEqual(animatedPose(b.terrain, u, b.time).barrel(1), muzzle)
  u.lost = undefined
  u.jam = 1
  assert.equal(gesture(u, b.time), undefined)
  u.jam = 0
  u.target = b.units.at(-1)
  assert.equal(gesture(u, b.time), undefined)
  u.target = undefined
  u.down = true
  assert.equal(gesture(u, b.time), undefined)
})

test('replaying the same frame restores two independent personal views and the same gesture', () => {
  const b = battle()
  until(b, 42)
  const [a, v] = b.allies
  const again = resume(
    { plan: structuredClone(b.plan), commands: [], tick: b.tick, rules: b.rules },
    false,
  )
  const [first, second] = again.allies
  assert.notEqual(second, v)
  assert.deepEqual(signals(second), signals(v))
  assert.deepEqual(
    animatedPose(b.terrain, v, b.time).limbs,
    animatedPose(again.terrain, second, again.time).limbs,
  )
  assert.deepEqual(filmEvents(b, a, true, v), filmEvents(again, first, true, second))
  assert.notEqual(pairedAngles(first).yaw, pairedAngles(second, true).yaw)
  const enemy = b.units.find((u) => u.side === 1)!
  a.mind.contacts.push({ ...a.mind.contacts[0], visible: true, id: enemy.s.id })
  assert.ok(floorView(b, floorOf(a), a).shown.includes(enemy))
  assert.ok(!floorView(b, floorOf(v), v).shown.includes(enemy))
})

test('teammate selection respects the recorded peer and assignment, including service number zero', () => {
  const b = battle()
  const [v, a, w] = b.allies
  a.s.partner = w.s.id
  assert.equal(partnerFor(b, a), w)
  assert.equal(partnerFor(b, a, 0), v)
  assert.equal(partnerFor(b, a, b.units.at(-1)!.s.id), w)
  assert.ok(teammates(b, a).every((p) => p !== a && p.side === a.side))
  w.reserve = true
  assert.notEqual(partnerFor(b, a), w)
  for (const p of teammates(b, a)) p.reserve = true
  assert.equal(partnerFor(b, a), undefined)
})

test('both personal exchanges survive a shared tick, a bookmark and a change of listener', () => {
  const b = battle()
  until(b, 52)
  const [a, v] = b.allies
  exchange(b, a, v.s.id, 'Reassured', 'Calmer', 2)
  exchange(b, v, a.s.id, 'Steadied teammate', 'Steady')
  const events = filmEvents(b, a, true, v)
  const exchangeEvents = events.filter((e) => e.tick === b.tick && e.peer != null)
  assert.deepEqual(
    exchangeEvents.map((e) => e.channel[0]),
    ['A', 'B'],
  )
  assert.ok(events.every((e, i) => !i || events[i - 1].tick <= e.tick))
  const marks = tapeMarks(b, v.s.id)
  const i = marks.findIndex((e) => e.label.startsWith('Steadied teammate'))
  assert.ok(i > 0)
  assert.equal(marks[i].peer, 0)
  assert.equal(featuredMark(marks, marks[i]), i)
  assert.equal(partnerFor(b, v, marks[i].peer), a)
})

test('routine updates do not retrigger the same signal, but a clarification does', () => {
  const b = battle(),
    v = b.allies[1]
  until(b, 43)
  const order = v.squad.order!
  const n = signals(v).length
  recordSignal(v, b.time + 1, order, false)
  assert.equal(signals(v).length, n)
  recordSignal(v, b.time + 2, { ...order, repeated: true }, false)
  assert.equal(signals(v).length, n + 1)
  assert.equal(signals(v).at(-1)!.repeated, true)
})

test('foliage has finite indexed geometry with reproducible shape and shading for both renderers', () => {
  for (const build of [grassClump, foliageCluster]) {
    const a = build(),
      b = build()
    const count = a.attributes.position.count
    assert.ok(a.index!.array.every((i) => i < count))
    for (const attr of ['position', 'normal', 'color', 'uv']) {
      assert.equal(a.attributes[attr].count, count)
      assert.ok(a.attributes[attr].array.every(Number.isFinite))
      assert.deepEqual(a.attributes[attr].array, b.attributes[attr].array)
    }
    a.dispose()
    b.dispose()
  }
})
