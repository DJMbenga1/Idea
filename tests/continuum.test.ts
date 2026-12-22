import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { channel, shapeChannel } from '../src/channels'
import { initialFlow, transport } from '../src/fluid'
import { loadSnapshot } from '../src/structure'
import { detachedLengths } from '../src/rupture'
import type { Box } from '../src/arena'
import { checkSupport, settleStructures, type Collapse, type Fragment } from '../src/collapse'
import { planSplit, splitPieces } from '../src/fragmentation'
import { orient, solid, footprintLocal, thickness } from '../src/tumble'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + ' vs ' + b)
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

function fluid(radius = 0.006, through = false) {
  const c = shapeChannel(channel([0, 0, 0], [1, 0, 0], 0.006), [0.006, radius, 0.006, 0.006], 1, 0.3)
  return initialFlow(
    c,
    {
      traveled: 1,
      remainder: 0,
      trauma: 0,
      bleeding: 1,
      layers: [
        { start: 0, end: 0.4, name: 'Tissue', kind: 'Tissue', absorbed: 0.2 },
        { start: 0.4, end: 1, name: 'Organ', kind: 'Organ', absorbed: 0.5 },
      ],
    },
    through,
    true,
  )
}
test('local material boundaries and bore width govern storage and transport', () => {
  const a = fluid(),
    b = fluid(0.002)
  assert.ok(a.path!.edges.includes(0.4))
  close(sum(a.source), 1)
  assert.ok(b.capacity[0] < a.capacity[0])
  for (const f of [a, b]) {
    f.retained[0] = f.lost = 1
    transport(f, 0, 0, 0.01, false, true)
    close(sum(f.retained), 1)
  }
  assert.ok(b.retained[0] > a.retained[0])
})
test('a dressed track seals, movement loosens the clot and only free volume drains', () => {
  const f = fluid(0.006, true)
  for (let i = 0; i < 400; i++) transport(f, 0.01, 1, 0.025, false, true)
  const clotted = sum(f.path!.bound)
  assert.ok(clotted > 0 && f.path!.seal > 0.12)
  close(f.drained, 0)
  for (let i = 0; i < 400; i++) transport(f, 0, -1, 0.025, true, false)
  assert.ok(f.drained > 0 && sum(f.path!.bound) < clotted)
  assert.ok(f.retained.every((q, i) => q >= f.path!.bound[i] - 1e-12))
  close(sum(f.retained) + f.drained, f.lost)
})
test('a closed tip retains fluid while the exit of a through track drains', () => {
  const closed = fluid(),
    open = fluid(0.006, true)
  for (const f of [closed, open]) {
    f.retained[f.retained.length - 1] = f.lost = 1
    transport(f, 0, 0, 0.01, false, false)
  }
  assert.ok(open.drained > closed.drained)
})
function mill(mark = 0): Box {
  const area = { x: 10, y: 30, w: 18, d: 0.65, h: 2.85 }
  return {
    ...area,
    kind: 'masonry',
    structure: {
      ...area,
      base: 2,
      health: [1, 1, 1, 0, 0, 0, 1, 1, 1],
      marks: mark ? [{ x: 10 + mark, y: 30, height: 2.73, section: 2 }] : [],
    },
  }
}
test('a strike high on a header shifts the cut and changes the detached length', () => {
  const length = (mark: number) => {
    const b = loadSnapshot(mill(mark), true, true, 'localized').beam!
    const [l] = detachedLengths(b)
    assert.ok(b.fractures!.every((f) => f.at! > 0 && f.at! < 1 && b.demand[f.span] === 0))
    if (mark) assert.ok(Math.abs(l.start - mark) < 0.02)
    return l.end - l.start
  }
  assert.ok(length(5.4) > length(6.3))
  const legacy = loadSnapshot(mill(), true, true, true)
  assert.ok(legacy.beam!.fractures!.every((f) => f.at == null))
})
test('a disconnected header becomes one falling body and cannot be released twice', () => {
  const b = new Battle(toPlan(defaults())),
    box = mill()
  b.boxes = []
  const trigger = { tick: 0, shooter: 0, shot: 0, contact: 0 }
  checkSupport(b, box, 4, trigger)
  checkSupport(b, box, 4, trigger)
  assert.equal(b.collapses.length, 1)
  const event = b.collapses[0]
  assert.equal(event.cause, 'Header')
  const piece = event.fragments[0],
    z = piece.z
  const [length] = detachedLengths(event.loads!.beam!)
  close(piece.width, length.end - length.start)
  close(piece.x, 10 + (length.start + length.end) / 2)
  const target = b.units[0]
  Object.assign(target, { x: piece.x - 1.9, y: piece.y, stance: 'Standing', balance: 1 })
  for (let i = 0; i < 80; i++) {
    b.tick++
    settleStructures(b, 1 / hz)
  }
  assert.ok(piece.z < z && piece.resting)
  assert.equal(event.strikes[0]?.unit, target.s.id)
})
function volume(p: Fragment) {
  const v = footprintLocal(p)
  return (
    (thickness(p) *
      sum(
        v.map(([x, y], i) => {
          const [a, b] = v[(i + 1) % v.length]
          return x * b - y * a
        }),
      )) /
    2
  )
}
test('repeated oblique cuts preserve volume, mass and momentum beyond two generations', () => {
  const p: Fragment = {
    x: 2,
    y: 3,
    z: 4,
    width: 0.8,
    depth: 0.46,
    mass: 9,
    vx: 0.2,
    vy: 1,
    vz: -1,
    angle: 0.4,
    spin: 2,
    resting: false,
    bounced: false,
  }
  orient(p, 1, 1)
  const event: Collapse = {
    area: mill(),
    tick: 0,
    source: { tick: 0, shooter: 0, shot: 0, contact: 0 },
    cause: 'Impact',
    section: 0,
    fragments: [p],
    strikes: [],
    contacts: 0,
  }
  for (let i = 0; i < 4; i++) {
    const part = event.fragments[0],
      arm = new Vector3(0.01, 0.025, 0)
    assert.equal(planSplit(event, part, arm, 0.001, true), undefined)
    assert.ok(planSplit(event, part, arm, 1, true)?.cut)
    splitPieces([{ event, p: part, piece: 0 }], [])
    close(sum(event.fragments.map(volume)), volume(p))
    close(sum(event.fragments.map((f) => f.mass)), p.mass)
    for (const key of ['vx', 'vy', 'vz'] as const)
      close(sum(event.fragments.map((f) => f.mass * f[key])), p.mass * p[key])
    assert.ok(
      event.fragments.every((f) => solid(f).points.length === 2 * f.sectionShape!.vertices.length),
    )
  }
  assert.equal(event.fragments[0].generation, 4)
  assert.equal(planSplit(event, { ...p, mass: 0.2 }, new Vector3(), 2, true), undefined)
})
test('rewinding a two-piece impact restores the same cuts, flow and physical fragments', () => {
  const plan = toPlan({ ...defaults(), map: 3, seed: 42822 })
  const b = new Battle(plan, '0.6.12')
  while (!b.outcome && b.tick < 2673) b.step()
  const contacts = b.units[6].shotLog[34].contacts.filter((c) => c.fragment?.split?.cut)
  assert.equal(contacts.length, 2)
  const copy = resume({ plan, rules: b.rules, tick: 2671, commands: [] }, false)
  copy.step()
  copy.step()
  assert.deepEqual(copy.collapses, b.collapses)
  assert.deepEqual(
    copy.units.map((u) => u.wounds),
    b.units.map((u) => u.wounds),
  )
})
