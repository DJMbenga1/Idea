import { test } from 'node:test'
import assert from 'node:assert/strict'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { speak } from '../src/voice'
import { hearVoices } from '../src/hearing'
import { think } from '../src/tactics'

function pair(rules: '0.33.0' | '0.34.0' = '0.34.0') {
  const setup = defaults(daylight)
  setup.teams[0].roster.length = 2
  setup.teams[1].roster.length = 1
  const b = new Battle(toPlan(setup, true), rules)
  const [a, c] = [b.units[0], b.units[1]]
  Object.assign(a, { x: 20, y: 35, nextThink: 0 })
  Object.assign(c, { x: 24, y: 35, nextThink: 0 })
  return { b, a, c }
}

test('v0.34.0 lets a nearby teammate hear a medic shout and look toward it', () => {
  const { b, a, c } = pair()
  speak(b, a, 'medic')
  for (let i = 0; i < 8; i++) b.step()
  hearVoices(b, c)
  assert.ok(c.mind.heardVoice)
  assert.equal(c.mind.heardVoice?.line, 'medic')
  assert.ok(c.mind.journal.some((e) => e.title.startsWith('Heard')))
})

test('v0.33.0 still treats voice as playback only', () => {
  const { b, a, c } = pair('0.33.0')
  speak(b, a, 'medic')
  for (let i = 0; i < 8; i++) b.step()
  hearVoices(b, c)
  think(b, c)
  assert.equal(c.mind.heardVoice, undefined)
  assert.equal(
    c.mind.journal.some((e) => e.title.startsWith('Heard')),
    false,
  )
})

test('an enemy shout creates a sound estimate without identifying the speaker', () => {
  const { b, c } = pair()
  const foe = b.units.find((u) => u.side === 1)!
  Object.assign(c, { x: 24, y: 35, face: Math.PI })
  Object.assign(foe, { x: 24, y: 48 })
  speak(b, foe, 'panic')
  b.tick = 12
  hearVoices(b, c)
  const contact = c.mind.contacts.find((x) => x.source === 'Sound')
  assert.ok(c.mind.heardVoice)
  assert.ok(contact)
  assert.equal(contact?.id, undefined)
})
