import assert from 'node:assert/strict'
import test from 'node:test'
import type { Box } from '../src/arena'
import { facePanels, spallGeometry } from '../src/coverFaces'
import { coping, fixtures, scars, verge } from '../src/wallDetail'
import { splitSection } from '../src/destruction'

function wall(): Box {
  const bounds = { x: 19, y: 12, w: 0.65, d: 7 }
  return {
    ...bounds,
    h: 2.85,
    kind: 'masonry',
    structure: { ...bounds, base: 0, health: [1, 1, 1, 1], marks: [] },
  }
}
function attached(o: Box, sign = -1) {
  const list: Parameters<Parameters<typeof fixtures>[2]>[] = []
  fixtures(o, sign, (...args) => list.push(args))
  return list
}
function stones(o: Box) {
  const list: Parameters<Parameters<typeof verge>[1]>[] = []
  verge(o, (...args) => list.push(args))
  return list
}

test('a breach leaves the original cap joints and texture scale on both surviving wall segments', () => {
  const o = wall()
  const slabs = (o: Box) => {
    const result: { left: number; right: number; u: number; rate: number; flip: boolean }[] = []
    coping(o, (axis, a, b, u, width, flip) => {
      assert.equal(axis, false)
      assert.ok(u >= 0 && u + width <= 1.000001)
      result.push({ left: o.y + a, right: o.y + b, u, rate: width / (b - a), flip })
    })
    return result
  }
  const before = slabs(o)
  const { survivors } = splitSection(o, 1)
  assert.equal(survivors.length, 2)
  for (const part of survivors) {
    const after = slabs(part)
    assert.equal(after[0].left, part.y)
    assert.equal(after.at(-1)?.right, part.y + part.d)
    for (const piece of after) {
      const orig = before.find((p) => p.left <= piece.left + 1e-7 && p.right >= piece.right - 1e-7)!
      assert.equal(orig.flip, piece.flip)
      assert.ok(Math.abs(orig.rate - piece.rate) < 1e-6)
      assert.ok(Math.abs(piece.u - orig.u - (piece.left - orig.left) * orig.rate) < 1e-6)
    }
  }
})
test('the cabinet is on the outer face and a destroyed support removes only its own hardware and debris', () => {
  const o = wall()
  const gear = attached(o)
  const rubble = stones(o)
  assert.ok(gear.some(([kind]) => kind === 'fuse'))
  assert.ok(!attached(o, 1).some(([kind]) => kind === 'fuse'))
  const [rest] = splitSection(o, 0).survivors
  assert.deepEqual(
    attached(rest),
    gear.filter(([, , y]) => y >= rest.y),
  )
  assert.deepEqual(
    stones(rest),
    rubble.filter(([, y]) => y >= rest.y),
  )
  assert.ok(stones(rest).length > 0)
})
test('exterior fittings stay clear of doorways, upstairs walls and the inside of a house', () => {
  const o: Box = { kind: 'house', part: 'wall', x: 9, y: 8, w: 0.42, d: 3, h: 3.15, face: 'East' }
  assert.ok(attached(o, 1).some(([kind]) => kind === 'address'))
  assert.deepEqual(attached(o), [])
  assert.ok(stones(o).every(([x]) => x >= o.x + o.w))
  for (const part of [
    { ...o, part: 'door' as const },
    { ...o, upper: true },
  ]) {
    assert.deepEqual(attached(part, 1), [])
    assert.deepEqual(stones(part), [])
  }
})
test('the plaster layer lines up across the sill and adjoining wall in both viewing directions', () => {
  const o: Box = { kind: 'house', part: 'wall', x: 9, y: 8, w: 0.42, d: 1.2, h: 3.15, face: 'West' }
  for (const reverse of [false, true]) {
    let end = 0,
      start = 0
    facePanels(o, o.h, false, reverse, (_a, _b, u, _v, du) => (end = u + du))
    facePanels(
      { ...o, part: 'sill', y: o.y + o.d, d: 0.35 },
      0.86,
      false,
      reverse,
      (_a, _b, u) => (start = u),
    )
    assert.ok(Math.abs(end - start) < 1e-6)
  }
})
test('impacts stay on the struck plane, disappear on a cutaway and rewind without changing the wall', () => {
  const o = wall()
  o.structure!.marks = [
    { x: o.x, y: 12.55, height: 1, section: 0 },
    { x: o.x + 0.24, y: 14.5, height: o.h, section: 1 },
    { x: o.x + 0.31, y: 19, height: 0.5, section: 3 },
  ]
  const marks = (h: number) => {
    const hits: Parameters<Parameters<typeof scars>[2]>[] = []
    scars(o, h, (...args) => hits.push(args))
    return hits
  }
  const snapshot = structuredClone(o)
  const full = marks(o.h)
  assert.deepEqual(
    full.map((v) => v[0]),
    ['x', 'top', 'y'],
  )
  assert.deepEqual(marks(0.75), [full[2]])
  assert.deepEqual(marks(o.h), full)
  assert.deepEqual(o, snapshot)
  o.structure!.health[0] = 0
  assert.deepEqual(marks(o.h), full.slice(1))
})
test('spalled edges have valid indices, nondegenerate normals and a raised rim around the core', () => {
  const g = spallGeometry()
  const { position, normal, color, uv } = g.attributes
  assert.equal(position.count, color.count)
  assert.equal(position.count, uv.count)
  assert.ok([...g.index!.array].every((i) => i >= 0 && i < position.count))
  for (let i = 0; i < position.count; i++) {
    assert.ok(Math.hypot(position.getX(i), position.getY(i)) <= 1)
    assert.ok(normal.getZ(i) > 0)
  }
  assert.ok(position.getZ(2) > position.getZ(0))
  g.dispose()
})
