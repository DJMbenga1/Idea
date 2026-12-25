import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  districtNews,
  headlines,
  mergeLines,
  message,
  subject,
  tally,
  timeOfDeath,
} from '../src/brevity'

test('A squad report keeps changes and voices but drops the bookkeeping', () => {
  const heard = new Set<string>()
  const voss = headlines(
    [
      '00:33.90 · Self-aid',
      'leg · Dressed in the field · Rest and watch for swelling · 3 days',
      'Takes the lead · Advance priority +7.',
      'Outlook · Strain 0 → 22 · Grief · Hayes · Saw Hayes fall. “Come on, up you get.”',
      'Contact check · Trained · Last Light · 02 Apr 1986. Checked a fresh sound cue. Priority +9.',
      'Survivor’s guilt after losing Hayes',
      'Keeping score · Petric · Black Water · 8.3 to 7.7. “I think he was more pleased than I was.”',
    ],
    'Black Water',
    heard,
  )
  assert.deepEqual(voss, ['Saw Hayes fall. “Come on, up you get.”'])
  // Without his own account, the loss is still named.
  assert.deepEqual(headlines(['Survivor’s guilt after losing Hayes'], 'Black Water'), [
    'Survivor’s guilt after losing Hayes',
  ])
  // Another man never repeats the line the player has just read.
  assert.deepEqual(
    headlines(
      [
        'Outlook · Strain 1 → 9 · Grief · Hayes · Saw Hayes fall. “Come on, up you get.”',
        'Outlook · Strain 5 → 3 · War weariness · Met the reminder. Strength 30 → 23.',
        'Cole learned Contact check. Black Water · 02 Apr 1986. Prepared for deployment.',
      ],
      'Black Water',
      heard,
    ),
    ['Learned Contact check'],
  )
  const gains = ['Awarded · Field Service', 'Rifleman qualified', 'New field habit · Takes the lead']
  assert.deepEqual(headlines([...gains, 'Familiar voice · Noah Cole'], 'Iron Gate'), gains)
  assert.deepEqual(headlines(undefined, 'Iron Gate'), [])
})
test('The time of death comes from the casualty record', () => {
  assert.equal(timeOfDeath(['00:12.10 · Self-aid', '01:16.87 · Fatal injury']), '01:16')
  assert.equal(timeOfDeath(['02:09.00 · Died of blood loss']), '02:09')
  assert.equal(timeOfDeath(['Survivor’s guilt after losing Hayes']), undefined)
})
test('Returned equipment is counted without serial numbers', () => {
  assert.equal(
    tally(['AKM BR-00015', 'AKM magazine BR-00016', 'AKM magazine BR-00017']),
    'AKM · AKM magazine ×2',
  )
})
test('District news leaves out unchanged figures', () => {
  assert.equal(
    districtNews('Trust +4 · Supply 0 · Displaced -45 · Sources active for 1d after return'),
    'Trust +4 · Displaced -45',
  )
  assert.equal(districtNews(), '')
})
test('Repeated ledger lines merge within a day and keep their total', () => {
  const line = { day: 1, text: 'Atlantic Line · Ballistic vest', amount: -792 }
  assert.deepEqual(mergeLines([line, line, { ...line, day: 2 }]), [
    { ...line, amount: -1584, count: 2 },
    { ...line, day: 2, count: 1 },
  ])
  assert.equal(line.amount, -792)
})
test('Mail opens on the news', () => {
  assert.equal(subject('Medical referral — Jiho Park'), 'Medical referral · Jiho Park')
  assert.equal(
    message(
      'leg · 1 days off duty. leg needs Aggravated by another deployment Standard ward care is already paid. Permanent impairments stay on file.',
    ),
    'Leg · 1 day off duty.',
  )
  assert.equal(
    message(
      'Sector control unchanged. Field return $2,640 before payroll. 10 killed. Review individual performance and the battle replay.',
    ),
    'Field return $2,640 before payroll. 10 killed.',
  )
  // Only a man who is still recovering gets the warning.
  assert.equal(
    message(
      'Jiho Park can be assigned to the next operation. Residual injuries still affect performance. Rest for full recovery.',
    ),
    'Jiho Park can be assigned to the next operation. Light duty only. Another deployment can aggravate the wound.',
  )
  assert.equal(message('Voss lost 20 morale.'), 'Voss lost 20 morale.')
})
