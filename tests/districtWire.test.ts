import assert from 'node:assert/strict'
import test from 'node:test'
import { wireEntries } from '../src/districtWire'
import { startWorld, policyText } from '../src/world'

test('the district wire trims repeats without changing saved dispatches', () => {
  const w = startWorld({}, 9)
  w.dispatches = [
    { day: 9, from: 'Radio Drevnik', text: policyText(w) },
    { day: 9, map: 1, from: 'Station canteen', text: 'We found shelter for 45 residents.' },
    {
      day: 9,
      map: 1,
      from: 'VOLNA 009/4377',
      text: 'Sawmill · Trust +4 · Supply 0 · Displaced -45 · Enemy supply line cut · Sources active for 1d after return',
    },
    { day: 8, map: 2, from: 'CEDAR', text: 'Northstar reports the supply road open.' },
    { day: 8, map: 2, from: 'CEDAR', text: 'Northstar reports the supply road open.' },
    { day: 4, from: 'Radio Drevnik', text: policyText(w) },
  ]
  const saved = structuredClone(w)
  assert.deepEqual(wireEntries(w), [
    {
      day: 9,
      map: 1,
      from: 'Station canteen',
      text: 'We found shelter for 45 residents.',
      count: 1,
    },
    {
      day: 9,
      map: 1,
      from: undefined,
      text: 'Sawmill · Trust +4 · Enemy supply line cut',
      count: 1,
    },
    { day: 8, map: 2, from: undefined, text: 'Northstar reports the supply road open.', count: 2 },
    { day: 4, map: undefined, from: undefined, text: policyText(w), count: 1 },
  ])
  assert.deepEqual(w, saved)
})
