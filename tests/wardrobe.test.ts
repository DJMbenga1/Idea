import test from 'node:test'
import assert from 'node:assert/strict'
import { missions, soldier } from '../src/model'
import { Battle } from '../src/sim'
import { fieldKit } from '../src/wardrobe'
import { fabric, panel } from '../src/tailoring'

test('PMC kit follows the portrait across recruitment cycles, independently of client or armor', () => {
  const profiles = new Set<string>()
  for (let id = 0; id < 16; id++) {
    const s = soldier(id)
    const kit = fieldKit(s, 0)
    assert.ok(['patrol', 'bush', 'knit'].includes(kit.cover))
    profiles.add(JSON.stringify(kit))
    s.plates = true
    assert.deepEqual(fieldKit(s, 0), fieldKit(soldier(id + 16), 0))
  }
  assert.equal(profiles.size, 16)
  for (const mission of missions(1, 0, 112)) {
    const b = new Battle({
      mission,
      team: [soldier(0), soldier(1)],
      route: 'Center',
      start: 'Balanced',
      reserve: 0,
    })
    const covers = b.units.map((u) => fieldKit(u.s, u.side).cover)
    assert.deepEqual(covers.slice(0, 2), ['patrol', 'bush'])
    assert.deepEqual(
      covers.slice(2),
      Array(mission.count).fill(mission.enemy === 'USA' ? 'covered' : 'steel'),
    )
  }
})

test('cloth meshes have indexed geometry and stay on their canvas swatch in both renderers', () => {
  for (const name of ['joint', 'cap', 'peak', 'bush', 'knit'] as const) {
    const geometry = panel(fabric(name), 3)
    const { position, normal, uv } = geometry.attributes
    assert.ok(geometry.index?.count)
    assert.ok([...position.array, ...normal.array].every(Number.isFinite))
    assert.ok([...geometry.index.array].every((index) => index < position.count))
    for (let i = 0; i < uv.count; i++) {
      assert.ok(uv.getX(i) > 0.5 && uv.getX(i) < 1)
      assert.ok(uv.getY(i) > 0 && uv.getY(i) < 0.5)
    }
    geometry.dispose()
  }
})
