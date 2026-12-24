import { test } from 'node:test'
import assert from 'node:assert/strict'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { contactCall, offerCover } from '../src/team'
import { beginReload } from '../src/feed'
import { hearVoices } from '../src/hearing'
import { speak } from '../src/voice'
import { lookAt } from '../src/judgment'
import { perceive } from '../src/perception'

function battle(radio: 'Full' | 'Silent' = 'Full') {
  const setup = defaults(daylight)
  setup.teams[0].radio = radio
  setup.teams[0].roster.length = 2
  setup.teams[1].roster.length = 1
  return new Battle(toPlan(setup, true), '0.34.0')
}

test('silent soldiers shout Contact without sending a radio signal', () => {
  const b = battle('Silent')
  const u = b.units[0]
  contactCall(b, u, {
    number: 1,
    x: 40,
    y: 35,
    source: 'Sight',
    cue: 'Firing this way',
    visible: true,
    at: 0,
    expires: 8,
    precision: 1,
    strength: 1,
    priority: 80,
    reasons: {},
    trail: [],
    recognition: 0,
    recognizedAt: 0,
    cued: false,
    vx: 0,
    vy: 0,
  })
  assert.equal(b.voices.at(-1)?.line, 'contact')
  assert.equal(b.signals.length, 0)
})

test('a reload is shouted and a nearby teammate can hear it', () => {
  const b = battle()
  const [u, mate] = [b.units[0], b.units[1]]
  Object.assign(u, { x: 20, y: 35 })
  Object.assign(mate, { x: 24, y: 35, nextThink: 0 })
  beginReload(b, u, 2)
  assert.equal(b.voices.at(-1)?.line, 'reloading')
  b.tick = 12
  hearVoices(b, mate)
  assert.equal(mate.mind.heardVoice?.line, 'reloading')
})

test('v0.33.0 silent contact still sends neither radio nor a contact shout', () => {
  const setup = defaults(daylight)
  setup.teams[0].radio = 'Silent'
  const b = new Battle(toPlan(setup, true), '0.33.0')
  contactCall(b, b.units[0], {
    number: 1,
    x: 40,
    y: 35,
    source: 'Sight',
    cue: 'Standing',
    visible: true,
    at: 0,
    expires: 8,
    precision: 1,
    strength: 1,
    priority: 80,
    reasons: {},
    trail: [],
    recognition: 0,
    recognizedAt: 0,
    cued: false,
    vx: 0,
    vy: 0,
  })
  assert.equal(
    b.voices.some((v) => v.line === 'contact'),
    false,
  )
  assert.equal(b.signals.length, 0)
})

test('a covering shout is local talk, not a hidden position', () => {
  const b = battle()
  const u = b.units[0]
  speak(b, u, 'covering')
  assert.equal(b.voices.at(-1)?.line, 'covering')
  assert.equal(b.voices.at(-1)?.id, u.s.id)
})

test('silent covering is a shout and a held lane, with no radio signal', () => {
  const setup = defaults(daylight)
  setup.teams[0].radio = 'Silent'
  setup.teams[0].roster.length = 2
  setup.teams[1].roster.length = 1
  const b = new Battle(toPlan(setup, true), '0.34.0')
  const [u, mate, foe] = [b.units[0], b.units[1], b.units.find((v) => v.side === 1)!]
  Object.assign(u, { x: 20, y: 35, lastShot: 1, nextThink: 0, nextCall: Infinity })
  Object.assign(mate, { x: 22, y: 38, nextThink: 0 })
  Object.assign(foe, { x: 38, y: 35 })
  b.tick = 40
  perceive(b, u)
  u.lastShot = b.time
  offerCover(b, u)
  assert.equal(b.signals.length, 0)
  assert.equal(b.voices.at(-1)?.line, 'covering')
  assert.ok(u.mind.team.voiceUntil > b.time)
})

test('a heard covering shout does not pull the eyes off a live contact', () => {
  const b = battle()
  const [u, mate, foe] = [b.units[0], b.units[1], b.units.find((v) => v.side === 1)!]
  Object.assign(u, { x: 20, y: 35, nextThink: 0 })
  Object.assign(mate, { x: 24, y: 35, nextThink: 0 })
  Object.assign(foe, { x: 40, y: 35 })
  b.tick = 40
  perceive(b, mate)
  mate.mind.heardVoice = {
    line: 'covering',
    x: u.x,
    y: u.y,
    at: b.time,
    until: b.time + 1.8,
    ally: true,
    from: u.s.id,
  }
  const look = lookAt(b, mate)
  assert.ok(look)
  assert.notEqual(look?.x, u.x)
})

test('an enemy covering shout turns the head toward the sound estimate', () => {
  const { b, c } = (() => {
    const setup = defaults(daylight)
    setup.teams[0].roster.length = 2
    setup.teams[1].roster.length = 1
    const battle = new Battle(toPlan(setup, true), '0.34.0')
    return { b: battle, c: battle.units[0] }
  })()
  const foe = b.units.find((u) => u.side === 1)!
  Object.assign(c, { x: 24, y: 35, face: Math.PI, nextThink: 0 })
  Object.assign(foe, { x: 24, y: 48 })
  speak(b, foe, 'covering')
  b.tick = 12
  hearVoices(b, c)
  const look = lookAt(b, c)
  assert.ok(c.mind.heard[0])
  assert.ok(look)
  assert.equal(look?.x, c.mind.heard[0].x)
  assert.equal(look?.y, c.mind.heard[0].y)
  assert.notEqual(look?.x === foe.x && look?.y === foe.y, true)
})
