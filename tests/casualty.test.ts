import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { Casualties, major, takes } from '../src/casualty'
import type { Wound } from '../src/care'
import type { Battle, Unit } from '../src/sim'

const wound = (over: Partial<Wound> = {}): Wound => ({
  part: 'arm',
  time: 1,
  severity: 0.2,
  bleed: 0.2,
  blunt: false,
  dressed: false,
  angle: 0,
  ...over,
})
const man = (id: number, over: Record<string, unknown> = {}) =>
  ({
    s: { id },
    side: 0,
    wounds: [],
    down: false,
    dead: false,
    conscious: 80,
    ...over,
  }) as unknown as Unit
const battle = (units: Unit[], time = 1) => ({ units, time }) as unknown as Battle
const kinds = (cues: { clip: string }[]) => cues.map((c) => c.clip.split('-')[0])

test('light wounds draw a short cry and severe ones an agony scream', () => {
  const light = man(1, { wounds: [wound()] })
  const bad = man(2, { wounds: [wound({ severity: 0.8, limb: 'leftArm' as never })] })
  assert.deepEqual(kinds(new Casualties().cues(battle([light, bad]), 0.9)), ['yelp', 'agony'])
  assert.equal(major(wound({ severed: true })), true)
  assert.equal(major(wound({ severity: 0.9, blunt: true })), false)
})

test('the dead and unconscious stay silent, and injury sounds follow the gore setting', () => {
  const dead = man(1, { dead: true, wounds: [wound({ severed: true })] })
  const out = man(2, { conscious: 0, wounds: [wound({ severity: 0.8 })] })
  assert.deepEqual(new Casualties().cues(battle([dead, out]), 0.9), [])
  const gore = new Casualties().cues(battle([dead]), 0.9, undefined, true)
  assert.deepEqual(kinds(gore), ['sever', 'spatter'])
  assert.ok(gore.every((c) => !c.vocal))
})

test('an unfelt wound is silent until the man notices it', () => {
  const u = man(1, { wounds: [wound({ severity: 0.8, noticed: false })] })
  const sounds = new Casualties()
  assert.deepEqual(sounds.cues(battle([u]), 0.9), [])
  Object.assign(u.wounds[0], { noticed: true, feltAt: 3 })
  assert.deepEqual(kinds(sounds.cues(battle([u], 3), 2.9)), ['agony'])
})

test('long screams are rationed and a man finishes his cry before the next', () => {
  const units = [1, 2, 3, 4].map((id) => man(id, { wounds: [wound({ severity: 0.8 })] }))
  const sounds = new Casualties()
  assert.deepEqual(kinds(sounds.cues(battle(units), 0.9)), ['agony', 'agony', 'scream', 'scream'])
  units[0].wounds.push(wound({ time: 2, severity: 0.8 }))
  assert.deepEqual(sounds.cues(battle(units, 2), 1.9), [])
})

test('a downed man moans later, and hidden enemies are not given away', () => {
  const u = man(1, { down: true, fell: 1, wounds: [wound({ severity: 0.8 })] })
  const sounds = new Casualties()
  sounds.cues(battle([u]), 0.9)
  const later = []
  for (let time = 1.5; time < 30; time += 0.5) later.push(...sounds.cues(battle([u], time), time - 0.5))
  assert.ok(later.length >= 2 && later.every((c) => c.clip.startsWith('moan')))
  const watcher = man(9, { side: 1, mind: { contacts: [] } })
  assert.deepEqual(new Casualties().cues(battle([u]), 0.9, watcher, true), [])
})

test('every clip a cue can name is bundled', () => {
  const names = Object.entries(takes).flatMap(([kind, n]) =>
    Array.from({ length: n }, (_, i) => kind + '-' + (i + 1)),
  )
  for (const name of [...names, 'choke', 'skull', 'spatter'])
    assert.ok(existsSync(new URL('../src/sfx/' + name + '.mp3', import.meta.url)), name)
})
