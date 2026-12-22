import assert from 'node:assert/strict'
import test from 'node:test'
import { type Box, storey } from '../src/arena'
import { facePanels } from '../src/coverFaces'
import { bracken } from '../src/foliage'
import { leafLift } from '../src/groundMotion'
import { winds } from '../src/weather'

const wall: Box = { x: 20, y: 15, w: 8, d: 0.65, h: 2.85, kind: 'masonry' }
function panels(o: Box, h = o.h, reverse = false) {
  const result: { x: number; end: number; u: number; v: number; du: number; dv: number }[] = []
  facePanels(o, h, true, reverse, (x, end, u, v, du, dv) => result.push({ x, end, u, v, du, dv }))
  return result
}
test('lowering a wall for the camera crops the paint without changing course heights', () => {
  const full = panels(wall)
  assert.equal(full.length, 3)
  assert.equal(full.at(-1)?.end, wall.w)
  for (const [i, p] of panels(wall, 0.84).entries()) {
    assert.equal(p.u, full[i].u)
    assert.equal(p.du, full[i].du)
    assert.ok(Math.abs(p.dv / 0.84 - full[i].dv / wall.h) < 1e-8)
    assert.ok(p.u + p.du <= 1 + 1e-8)
  }
  const lintel = panels({ ...wall, part: 'lintel', kind: 'house', h: storey - 2.35 })[0]
  assert.ok(lintel.v > 0.7 && lintel.v + lintel.dv < 1)
})
test('destroyed cover reveals the same part of each texture from either side', () => {
  for (const o of [wall, { ...wall, w: 2, d: 2, h: 1.29, kind: 'wood' as const }]) {
    const structure = { ...o, base: 0, marks: [], health: [0, 1] }
    const after = { ...o, x: o.x + 1, w: o.w - 1, structure }
    for (const reverse of [true, false]) {
      const start = panels(o, o.h, reverse)[0]
      const piece = panels(after, o.h, reverse)[0]
      assert.ok(Math.abs(start.u + start.du / start.end - piece.u) < 1e-8)
      assert.ok(Math.abs(start.end - piece.end - 1) < 1e-8)
      assert.ok(Math.abs(start.u + start.du - piece.u - piece.du) < 1e-8)
    }
  }
})
test('bracken produces repeatable finite leaflets with valid normals and indices', () => {
  const a = bracken(),
    b = bracken()
  const { position, normal, color } = a.attributes
  assert.deepEqual(position.array, b.attributes.position.array)
  assert.equal(color.count, position.count)
  assert.ok([...a.index!.array].every((n) => n < position.count))
  for (let i = 0; i < position.count; i++) {
    assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 1e-5)
  }
  a.dispose()
  b.dispose()
})
test('boot strikes lift dry leaves with the wind and rewind without leaving new debris', () => {
  const step = { x: 2, y: 3, side: 0, angle: 0, foot: 1, time: 4, wet: 0 }
  const at = (age: number) => leafLift(step, step.time + age, winds.East, 1)
  assert.equal(at(-0.02), undefined)
  assert.equal(at(0)?.z, 0)
  const peak = at(0.17)!
  assert.ok(peak.z > 0)
  assert.ok(peak.x > leafLift(step, 4.17, winds.West, 1)!.x)
  assert.equal(at(1)?.z, 0)
  assert.deepEqual(at(1), at(1.5))
  assert.equal(at(3), undefined)
  assert.equal(leafLift({ ...step, wet: 1 }, 4.17, winds.East, 1), undefined)
  assert.deepEqual(at(0.17), peak)
})
