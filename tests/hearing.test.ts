import { test } from 'node:test'
import assert from 'node:assert/strict'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { speak } from '../src/voice'
import { hearVoices } from '../src/hearing'
import { think } from '../src/tactics'
import { lookAt } from '../src/judgment'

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

test('a covering soldier keeps the lane when the first cover call is id 0', () => {
  const { b, c } = pair()
  c.mind.team.covering = 0
  b.signals.push({
    id: 0,
    kind: 'Cover',
    task: 'Move',
    from: c.s.id,
    origin: { x: c.x, y: c.y },
    point: { x: 40, y: 35 },
    track: 1,
    sent: 0,
    until: 8,
    recipients: [{ to: b.units[0].s.id }],
    fire: { rounds: 0, area: 0, last: -1, focus: 1, budget: 6 },
  } as never)
  c.mind.heardVoice = {
    line: 'moving',
    x: 22,
    y: 40,
    at: 0,
    until: 4,
    ally: true,
    from: b.units[0].s.id,
  }
  const look = lookAt(b, c)
  assert.ok(look)
  assert.equal(look?.x, 40)
})
