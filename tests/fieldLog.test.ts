import assert from 'node:assert/strict'
import { test } from 'node:test'
import { eventText, fieldLog } from '../src/fieldLog'
import type { Event, Unit } from '../src/sim'
import { injury, pressingWound, vitalSigns, woundNames } from '../src/unitText'

const event = (time: number, text: string, subject?: number): Event => ({
  time,
  text,
  subject,
  tone: 'neutral',
})
const texts = (events: Event[]) =>
  fieldLog(events).map((e) => e.text + (e.count > 1 ? ' ×' + e.count : ''))

test('field log merges repeats close together, including interleaved ones', () => {
  const events = [
    event(26, 'Cover cracked by the blast'),
    event(26, 'Fire started'),
    event(26.1, 'Cover cracked by the blast'),
    event(27, 'Fire started'),
    event(40, 'Cover cracked by the blast'),
  ]
  const before = structuredClone(events)
  assert.deepEqual(texts(events), [
    'Cover cracked by the blast ×2',
    'Fire started ×2',
    'Cover cracked by the blast',
  ])
  assert.deepEqual(events, before)
  assert.deepEqual(
    fieldLog(events).map((e) => e.time),
    [26, 26, 40],
  )
})

test('field log drops routine lines and capitalises each part', () => {
  assert.deepEqual(
    texts([
      event(1, 'Drak · Felt the wound · leg', 1),
      event(1, 'Voss · Opened door', 2),
      event(2, 'Hayes · Used Cole’s dressing', 3),
      event(2, 'Hayes · Applying dressing', 3),
      event(3, 'Drak · leg hit · Not yet felt', 1),
      event(4, 'Drak hit · Blast, lost left leg', 1),
    ]),
    ['Drak · Leg hit', 'Drak hit · Blast, lost left leg'],
  )
})

test('field log keeps the cause of death but not the state of the body', () => {
  assert.deepEqual(
    texts([
      event(1, 'Bosic down · Blast, lost left leg and right leg', 1),
      event(2, 'Bosic killed · Blood loss', 1),
      event(9, 'Orlov killed · Blast, limbs lost', 2),
      event(10, 'Cole killed · right arm hit · Friendly fire', 3),
      event(11, 'Red · Petric killed · Lost left arm', 4),
      event(12, 'Voss killed · torso hit', 5),
    ]),
    [
      'Bosic down · Blast',
      'Bosic killed · Blood loss',
      'Orlov killed · Blast',
      'Cole killed · Friendly fire',
      'Red · Petric killed',
      'Voss killed',
    ],
  )
})

test('field log drops a line that only told where a dead man was hit', () => {
  const events = [
    event(1, 'Red · Novak · left arm hit · Not yet felt', 1),
    event(2, 'Red · Novak · torso hit · Staggers', 1),
    event(3, 'Red · Novak · Crawling · lost left leg', 1),
    event(4, 'Red · Novak killed · head hit', 1),
    event(5, 'Red · Nasser · left arm hit · Not yet felt', 2),
  ]
  assert.deepEqual(texts(events), [
    'Red · Novak · Staggers',
    'Red · Novak · Crawling',
    'Red · Novak killed',
    'Red · Nasser · Left arm hit',
  ])
  assert.equal(fieldLog(events)[0].event, events[1])
})

test('field log drops care and burns of a man who later died, and keeps them for the living', () => {
  assert.deepEqual(
    texts([
      event(1, 'Gold · Hayes · Right lung dressed', 1),
      event(2, 'Gold · Hayes · Plate flash burn', 1),
      event(3, 'Gold · Hayes killed · Blast, limbs lost', 1),
      event(4, 'Gold · Cole · Right lung dressed', 2),
      event(5, 'Gold · Cole · Plate flash burn', 2),
    ]),
    [
      'Gold · Hayes killed · Blast',
      'Gold · Cole · Right lung dressed',
      'Gold · Cole · Plate flash burn',
    ],
  )
  assert.equal(
    eventText({ text: 'Gold · Cole killed · Blast, limbs lost' }),
    'Gold · Cole killed · Blast',
  )
  assert.equal(eventText({ text: 'Cole · left arm hit' }), 'Cole · Left arm hit')
})

test('only the living have wounds and vital signs on display', () => {
  const wound = { part: 'leg', limb: 'left leg', bleed: 1.2, severity: 0.5, care: 'open', control: true }
  const u = {
    s: {},
    blood: 71.6,
    pain: 5,
    stress: 12,
    conscious: 60,
    down: true,
    wounds: [wound],
    human: { shock: 0, fear: 55, exhaustion: 10 },
  } as unknown as Unit
  assert.deepEqual(vitalSigns(u), ['Blood 72%', 'Fear 55%'])
  assert.equal(woundNames(u), 'Left leg wound')
  assert.equal(injury(u), 'Left leg wound')
  assert.equal(pressingWound(u), 'Left leg wound · Needs a tourniquet')
  for (const out of [{ dead: true }, { evacuatedAt: 4 }, { human: { ...u.human, surrendered: true } }]) {
    const gone = { ...u, ...out } as Unit
    assert.deepEqual(vitalSigns(gone), [])
    assert.equal(woundNames(gone) + injury(gone) + pressingWound(gone), '')
  }
})
