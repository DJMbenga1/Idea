import test from 'node:test'
import assert from 'node:assert/strict'
import {
  fileSections,
  isMilestone,
  outlookNotes,
  plain,
  runs,
  said,
  tourNotes,
  deathNote,
  type Standing,
} from '../src/fileNotes'
import type { Entry, Tour } from '../src/career'

const pages = (at: Standing, deployed = true) => fileSections(at, deployed).flatMap((g) => g.pages)

test('a closed file drops pages that only serve a working soldier', () => {
  for (const at of ['Fallen', 'Retired', 'Deserted'] as const)
    for (const page of ['Kit', 'Development', 'Outlook', 'Debrief', 'Medical', 'Contract'] as const)
      assert.ok(!pages(at).includes(page), at + ' ' + page)
  assert.ok(pages('Fallen').includes('Career') && pages('Fallen').includes('Journal'))
  assert.equal(pages('Serving').length, 14)
  assert.deepEqual(pages('Candidate', false), ['Profile', 'Kit', 'Personality', 'Mind', 'Journal', 'Contract'])
  assert.ok(pages('Serving', false).includes('Debrief'))
})

test('a captive keeps his medical page while his release is being weighed', () => {
  assert.ok(pages('Captive').includes('Medical'))
  for (const page of ['Kit', 'Development', 'Contract'] as const)
    assert.ok(!pages('Captive').includes(page), page)
})

test('the outlook record keeps his words and drops the working', () => {
  assert.equal(
    said('Hollow Pine · 15 Mar 1986. “Hold on.” “I’ve got this side.” No covering fire. Advance −6.'),
    '“Hold on.” “I’ve got this side.”',
  )
  assert.equal(said('6 h owed. Recognition delay +0.220 s.'), '6 h owed.')
  assert.deepEqual(
    outlookNotes([
      'Loss of Hayes · Sensitivity +2.',
      'More hesitant after the loss · Initiative -1.',
      'Under fire · Met the reminder and came through safely. Strength 33 → 21.',
      'Grief · Hayes · Saw Hayes fall. “Come on, up you get.”',
      'Guilt 0 → 15 after wounding Cole.',
    ]),
    ['Grief · Hayes · Saw Hayes fall. “Come on, up you get.”', 'Guilt 0 → 15 after wounding Cole.'],
  )
})

test('the dead have no care plan', () => {
  const t = {
    notes: [
      '00:26.07 · Fatal injury',
      'leg · Left open in the field · Treat the infection, then finish wound care · 18 days',
      'Awarded · Lifesaver',
      'Road reopened · $90',
    ],
  } as Tour
  assert.deepEqual(tourNotes(t, true), ['Road reopened · $90'])
  assert.equal(deathNote(t), 'Fatal injury at 00:26')
  assert.equal(tourNotes(t, false)[1], 'Leg · Left open in the field')
})

test('stored notes read without simulation values', () => {
  assert.equal(
    plain('“Give me cover.” No covering fire. Advance −6, shelter +6.'),
    '“Give me cover.” No covering fire.',
  )
  assert.equal(plain('Takes the lead · Advance priority +7.'), 'Takes the lead')
  assert.equal(
    plain('Petric reported a contact. Trust 56% · search priority +5. Still needs visual confirmation.'),
    'Petric reported a contact. Still needs visual confirmation.',
  )
  assert.equal(plain('“Low and steady.” Stress −13, fear −16. Trust +3.'), '“Low and steady.” Trust +3.')
  assert.equal(plain('6 h owed. Recognition delay +0.220 s. Response 0.343 → 0.563 s.'), '6 h owed.')
  assert.equal(plain('Strength 7 → 0.'), 'Strength 7 → 0.')
})

test('runs merge neighbours only and milestones skip routine entries', () => {
  assert.deepEqual(
    runs(['a', 'a', 'b', 'a'], (v) => v).map((r) => r.count),
    [2, 1, 1],
  )
  const e = (kind: Entry['kind'], title: string) => ({ day: 1, detail: '', kind, title })
  assert.ok(isMilestone(e('Promotion', 'Promoted to Corporal')))
  assert.ok(isMilestone(e('Medical', 'Scar · leg')) && !isMilestone(e('Medical', 'Scar · leg'), true))
  assert.ok(!isMilestone(e('Service', 'Deployment 10')) && !isMilestone(e('Medical', 'leg')))
})

test('stored grudge scores stay out of the file', () => {
  assert.equal(
    plain('Friction. “He calls it a difference.” Grudge 15/100.'),
    'Friction. “He calls it a difference.”',
  )
  assert.equal(plain('Time apart. “We talked.” Grudge 15 → 0.'), 'Time apart. “We talked.”')
})
