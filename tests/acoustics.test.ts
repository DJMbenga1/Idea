import assert from 'node:assert/strict'
import test from 'node:test'
import { rainNoise, soundPath, stepRange } from '../src/acoustics'
import { storey } from '../src/arena'
import { openDoor } from '../src/buildings'
import { daylight } from '../src/environment'
import { nearest, superseded } from '../src/evidence'
import { rememberArea, updateAreas } from '../src/memory'
import { perceive } from '../src/perception'
import { occurred } from '../src/review'
import { defaults, lifelineDrill, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { transmit } from '../src/team'

function village(rules?: '0.8.1') {
  return new Battle(toPlan({ ...defaults(daylight), map: 0 }), rules)
}
test('a window passes sound and an open door immediately removes the closed-door penalty', () => {
  const b = village(),
    env = b.environment!
  const across = (y: number) => soundPath(env, { x: 25, y }, { x: 29, y })
  const window = across(33.2),
    door = across(35),
    wall = across(31.75)
  assert.ok(!window.muffled && door.muffled && wall.muffled)
  assert.ok(window.quietCost < door.quietCost && door.quietCost < wall.quietCost)
  assert.ok(wall.shotCost > door.shotCost)
  const u = b.units[0]
  Object.assign(u, { x: 26.8, y: 35 })
  openDoor(b, u, { x: 27.35, y: 35 })
  assert.equal(across(35).quietCost, window.quietCost)
  assert.ok(!across(35).muffled)
})

test('sound crosses the stairs in either direction and loses range through a solid floor', () => {
  const env = village().environment!
  for (const x of [31.5, 35.5]) {
    const lower = { x, y: 33.3 },
      upper = { ...lower, lift: storey }
    const path = soundPath(env, lower, upper)
    assert.deepEqual(path, soundPath(env, upper, lower))
    assert.equal(path.muffled, x === 35.5)
    assert.equal(path.length, storey)
    assert.equal(path.quietCost > storey, x === 35.5)
  }
})

test('rain masks footsteps in the street and leaves a sheltered room quiet', () => {
  const b = village(),
    env = b.environment!,
    u = b.units[0]
  Object.assign(u, { x: 29, y: 35 })
  const dry = stepRange(env, u, b.time)
  env.conditions = { ...daylight, weather: 'Rain' }
  assert.equal(stepRange(env, u, b.time), dry)
  assert.ok(!rainNoise(env, u))
  assert.equal(soundPath(env, u, { x: 31, y: 35 }).quietCost, 2)
  Object.assign(u, { x: 25, y: 35 })
  assert.ok(rainNoise(env, u))
  assert.ok(stepRange(env, u, b.time) < dry)
  assert.ok(soundPath(env, u, { x: 23, y: 35 }).rain)
  env.conditions = { ...daylight, weather: 'Fog' }
  assert.equal(stepRange(env, u, b.time), dry)
})

test('moving footsteps carry through an opening and remain anonymous behind the listener', () => {
  function listen(wet: boolean, stance: 'Standing' | 'Prone') {
    const b = village(),
      u = b.units[0],
      v = b.units.find((x) => x.side)!
    if (wet) b.environment!.conditions = { ...daylight, weather: 'Rain' }
    Object.assign(u, { x: 24, y: 33.2, face: Math.PI })
    Object.assign(v, { x: 32, y: 33.2, moving: true, stance })
    perceive(b, u)
    return u
  }
  const listener = listen(false, 'Standing')
  assert.equal(listener.mind.heard[0]?.cue, 'Footsteps')
  assert.equal(listener.mind.contacts[0]?.source, 'Sound')
  assert.equal(listener.mind.contacts[0]?.id, undefined)
  assert.equal(listener.target, undefined)
  assert.equal(listen(true, 'Standing').mind.heard.length, 0)
  assert.equal(listen(false, 'Prone').mind.heard.length, 0)
})

test('only nearby opponents get a door estimate and playback never follows the opener', () => {
  for (const b of [village(), village('0.8.1')]) {
    const [listener, far] = b.allies,
      opener = b.units.find((u) => u.side)!
    Object.assign(listener, { x: 30, y: 35, face: 0 })
    Object.assign(far, { x: 80, y: 35 })
    Object.assign(opener, { x: 26.8, y: 35 })
    openDoor(b, opener, { x: 27.35, y: 35 })
    assert.equal(far.mind.heard.length, 0)
    assert.equal(opener.mind.heard.length, 0)
    if (b.rules === '0.8.1') {
      assert.equal(listener.mind.heard.length, 0)
      continue
    }
    const cue = listener.mind.heard[0]
    assert.equal(cue.cue, 'Door opening')
    assert.ok(cue.error > 0 && !('id' in cue))
    assert.equal(listener.mind.contacts[0].id, undefined)
    assert.equal(listener.target, undefined)
    assert.ok(occurred(b, listener, 'sound') && !occurred(b, opener, 'sound'))
    const saved = structuredClone(cue)
    opener.x += 4
    listener.x += 2
    assert.deepEqual(cue, saved)
    b.tick++
    assert.ok(!occurred(b, listener, 'sound'))
  }
})

test('a report of an upstairs sighting survives the radio delay without granting a visual fix below', () => {
  const b = village()
  const [sender, recipient] = b.allies
  const v = b.units.find((u) => u.side)!
  Object.assign(sender, { x: 33.1, y: 35, lift: storey, face: 0 })
  Object.assign(v, { x: 35, y: 35, lift: storey })
  Object.assign(recipient, { x: 34, y: 35 })
  sender.nextCall = 100
  perceive(b, sender)
  const c = sender.mind.contacts.find((t) => t.id === v.s.id)!
  assert.ok(c.visible && sender.memory?.lift === storey)
  const call = transmit(b, sender, c, 'Contact', [recipient])!
  assert.equal(call.point.lift, storey)
  assert.equal(c.trail[0].lift, storey)
  assert.equal(recipient.mind.contacts.length, 0)
  v.x = 31
  b.tick = Math.ceil(hz * call.recipients[0].expected)
  perceive(b, recipient)
  const heard = recipient.mind.contacts[0]
  assert.equal(heard.source, 'Radio')
  assert.equal(heard.id, undefined)
  assert.equal(heard.x, 35)
  assert.equal(heard.lift, storey)
  assert.equal(heard.trail[0].lift, storey)
  assert.equal(recipient.target, undefined)
  const below = { x: 35, y: 35, lift: 0 }
  assert.equal(nearest([heard], below, b.time, 3), undefined)
  recipient.mind.archive.push({ number: 3, point: below, at: b.time, trail: [], reason: 'Cleared' })
  assert.ok(!superseded(recipient, call.point, call.sent))
  assert.ok(superseded(recipient, below, call.sent))
  rememberArea(b, recipient, heard)
  recipient.mind.contacts = []
  updateAreas(b, recipient, 50)
  assert.equal(recipient.mind.sectors[0].lift, storey)
})

test('the Belov Mill listening stop and the next five seconds reproduce after a rewind', () => {
  const b = new Battle(toPlan(defaults(daylight)))
  const u = b.units[0]
  while (!b.outcome && !occurred(b, u, 'sound')) b.step()
  assert.equal(b.time, 13.15)
  assert.equal(u.mind.heard[0].cue, 'Gunfire')
  const tape = resume({ plan: b.plan, rules: b.rules, tick: b.tick - 1, commands: [] }, false)
  assert.ok(!occurred(tape, tape.units[0], 'sound'))
  tape.step()
  assert.ok(occurred(tape, tape.units[0], 'sound'))
  for (let i = 0; i < hz * 5; i++) {
    b.step()
    tape.step()
  }
  assert.deepEqual(
    tape.units.map((x) => x.mind.heard),
    b.units.map((x) => x.mind.heard),
  )
  assert.deepEqual(tape.events, b.events)
  assert.deepEqual(tape.signals, b.signals)
})

test('older Lifeline presets retain their seeds and v0.8.2 preserves the pickup tradeoff', () => {
  assert.equal(lifelineDrill().mission.seed, 734)
  for (const rules of ['0.8.0', '0.8.1'] as const)
    assert.equal(lifelineDrill(daylight, rules).mission.seed, 736)
  const b = new Battle(lifelineDrill(daylight))
  assert.ok(b.divert('South'))
  while (!b.outcome) b.step()
  assert.equal(b.outcome, 'Partial rescue')
  assert.equal(b.crew.filter((u) => u.evacuatedAt != null).length, 1)
})

test('Drava Pass brush shortens hearing and the ridge still muffles shots without vegetation', () => {
  const env = new Battle(toPlan({ ...defaults(daylight), map: 2 })).environment!
  const a = { x: 30, y: 35 },
    p = { x: 70, y: 35 }
  const dense = soundPath(env, a, p)
  env.foliage.fill(0)
  const bare = soundPath(env, a, p)
  assert.ok(dense.quietCost > bare.quietCost && dense.shotCost > bare.shotCost)
  assert.ok(!bare.muffled)
  const ridge = soundPath(env, { x: 32, y: 24 }, { x: 46, y: 24 })
  assert.ok(ridge.muffled && ridge.shotCost > ridge.length)
})

test('v0.8.1 keeps its original contact timing and does not generate new listening stops', () => {
  const plan = toPlan({ ...defaults({ light: 'Night', weather: 'Fog' }), map: 1 })
  const b = resume({ plan, rules: '0.8.1', commands: [], tick: 135 * hz }, false)
  assert.equal(b.tick, 1580)
  assert.equal(b.outcome, 'Defeated')
  assert.ok(b.units.every((u) => !u.mind.heard.length))
})
