import assert from 'node:assert/strict'
import test from 'node:test'
import type { Wound } from '../src/care'
import { highlights, impacts } from '../src/cinema'
import { fate, history, mergeRepeats, woundLine } from '../src/fate'
import type { Battle, Unit } from '../src/sim'

const voss = { s: { id: 1, name: 'Marek Voss' }, side: 0 }
const battle = { revision: 63, units: [voss] } as unknown as Battle
const soldier = (state: object) =>
  ({
    s: { id: 2, name: 'Milan Drak' },
    fell: 0,
    blood: 80,
    bleeding: 0,
    wounds: [],
    human: {},
    ...state,
  }) as unknown as Unit

test('a killed soldier is described by the time and cause alone', () => {
  const shot = soldier({ dead: true, down: true, fell: 26, deathAt: 26, attacker: voss })
  assert.deepEqual(fate(battle, shot), { title: 'Killed', line: '00:26.00 · Hit by Voss' })
  const bled = soldier({ dead: true, down: true, fell: 26, deathAt: 40, blood: 30, attacker: voss })
  assert.equal(fate(battle, bled).line, '00:40.00 · Blood loss')
  // Old replays have no record of the moment or the shooter.
  assert.equal(fate(battle, soldier({ dead: true, down: true })).line, '')
})

test('the living out of the fight keep what is still true', () => {
  const held = soldier({ down: true, fell: 12, human: { surrendered: true, guard: 1 } })
  assert.deepEqual(fate(battle, held), { title: 'Detained', line: 'Since 00:12.00 · Guarded by Voss' })
  const out = soldier({ down: true, fell: 12, evacuatedAt: 30 })
  assert.deepEqual(fate(battle, out), { title: 'Evacuated', line: '00:30.00' })
})

const torn = 'Blast tore left leg. Shock and fear rose. Stress 45.'
const entry = (time: number, kind: string, title: string, detail = '') => ({ time, kind, title, detail })

test('a journal drops the damage a blast did once the man is dead', () => {
  const journal = [
    entry(12, 'Judgment', 'Blast', torn),
    entry(20, 'Judgment', 'Hesitated', 'Slow to commit.'),
    entry(26, 'Judgment', 'Blast', torn),
    entry(26, 'Action', 'Under fire'),
    entry(26, 'Decision', 'Killed'),
  ]
  const read = (u: Unit) => history(u).map((e) => [e.time, e.title, e.detail])
  assert.deepEqual(read(soldier({ dead: true, down: true, deathAt: 26, mind: { journal } })), [
    [12, 'Blast', ''],
    [20, 'Hesitated', 'Slow to commit.'],
    [26, 'Killed', ''],
  ])
  const alive = soldier({ mind: { journal: [entry(12, 'Judgment', 'Blast', torn)] } })
  assert.deepEqual(read(alive), [[12, 'Blast', 'Blast tore left leg.']])
})

test('the film index of a dead man has his hits and his death, once each', () => {
  const hit = (time: number, limb: string, severed = false) => ({
    time,
    limb,
    part: 'leg',
    severity: 0.5,
    severed,
  })
  const wounds = [hit(10, 'left leg', true), hit(10, 'right arm'), hit(26, 'left arm', true)]
  const state = { down: true, wounds, shotLog: [], mind: { journal: [entry(26, 'Decision', 'Killed')] } }
  const film = (u: Unit) => {
    const b = {
      units: [u],
      events: [],
      weaponEvents: [],
      plan: { mission: {} },
    } as unknown as Battle
    return [highlights(b, 2, true).map((e) => e.label), impacts(b).map((e) => e.label)]
  }
  assert.deepEqual(film(soldier({ ...state, dead: true, deathAt: 26 })), [
    ['Hit', 'Killed'],
    ['Hit', 'Killed'],
  ])
  assert.deepEqual(film(soldier({ ...state, fell: 26, mind: { journal: [] } })), [
    ['Hit · Left leg', 'Hit · Right arm', 'Hit · Left arm', 'Down'],
    ['Amputation · Left leg', 'Amputation · Left arm'],
  ])
})

test('a wound reads as place, severity and the care it needs', () => {
  const wound = {
    part: 'leg',
    limb: 'left leg',
    severity: 0.5,
    bleed: 0.4,
    blunt: false,
    dressed: false,
  }
  const line = (w: object, down = false) =>
    woundLine(battle, { ...wound, ...w } as unknown as Wound, down)
  assert.equal(line({}), 'Left leg · Moderate wound · Needs care')
  assert.equal(line({ dressed: true }), 'Left leg · Moderate wound · Dressed')
  assert.equal(line({ severity: 0.1, bleed: 0.1, noticed: false }), 'Left leg · Graze · Not yet felt')
  assert.equal(
    line({ severity: 0.1, bleed: 0.1, noticed: false }, true),
    'Left leg · Graze · Needs care',
  )
})

test('identical neighbouring entries become one with a count', () => {
  assert.deepEqual(
    mergeRepeats(['a', 'a', 'b', 'a'], (s) => s),
    [
      { item: 'a', count: 2 },
      { item: 'b', count: 1 },
      { item: 'a', count: 1 },
    ],
  )
})
