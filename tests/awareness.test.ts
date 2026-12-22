import { pairsReplay } from './fixtures'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Battle, hz, resume } from '../src/sim'
import { defaults, toPlan } from '../src/scenario'
import { Paths, sight, type Box } from '../src/arena'
import { currentContact, hear, maintain, observeFall, perceive, certainty } from '../src/perception'
import { masking, footRange } from '../src/evidence'
import { think } from '../src/tactics'
import { checkCover, shotHeight } from '../src/posture'
import { recordResponse } from '../src/psychology'
import { occurred, stops } from '../src/review'
import { decide } from '../src/judgment'
import { eyeHeight } from '../src/body'

function fixture() {
  const setup = defaults()
  setup.teams.forEach((s) => (s.roster.length = 2))
  setup.map = 0
  const b = new Battle(toPlan(setup))
  b.boxes = []
  b.paths = new Paths([])
  const [u, m, v, w] = b.units
  Object.assign(u, { x: 12, y: 32 })
  Object.assign(m, { x: 9, y: 39 })
  Object.assign(v, { x: 28, y: 32 })
  Object.assign(w, { x: 94, y: 67 })
  b.tick = hz
  return { b, u, m, v, w }
}
const house: Box = { kind: 'house', x: 16, y: 25, w: 3, d: 12, h: 3.5 }
const crate: Box = { kind: 'wood', x: 13, y: 30, w: 2, d: 4, h: 1.29 }
test('matching sound and delayed radio form one uncertain estimate before independent confirmation', () => {
  const { b, u, v } = fixture()
  b.boxes = [house]
  b.rng = () => 0.55
  hear(b, v)
  const c = currentContact(u)!
  const first = { ...c.trail[0] }
  b.tick += hz / 2
  u.message = { point: { x: v.x, y: v.y }, at: b.time, seen: b.time - 0.25, sender: 'Hayes' }
  perceive(b, u)
  assert.equal(u.mind.contacts.length, 1)
  assert.equal(u.mind.merged, 1)
  assert.equal(c.source, 'Radio')
  assert.equal(c.trail[0].time - c.trail[0].observed, 0.25)
  assert.equal(c.id, undefined)
  assert.equal(u.target, undefined)
  assert.ok(certainty(c, b.time) < 1)
  b.boxes = []
  b.tick += hz / 4
  perceive(b, u)
  assert.equal(currentContact(u), c)
  assert.equal(c.id, v.s.id)
  assert.equal(u.target, v)
  assert.deepEqual(
    c.trail.map((e) => e.source),
    ['Sight', 'Radio', 'Sound'],
  )
  assert.deepEqual(c.trail[2], first)
  assert.equal(
    c.priority,
    Object.values(c.reasons).reduce((x, y) => x + y, 0),
  )
})

test('reports cannot combine two visible people or downgrade an eyewitness', () => {
  const { b, u, v, w } = fixture()
  Object.assign(w, { x: v.x, y: v.y + 1.15 })
  perceive(b, u)
  b.tick++
  u.message = { point: { x: v.x, y: v.y }, at: b.time, seen: b.time - 1, sender: 'Hayes' }
  perceive(b, u)
  assert.equal(u.mind.contacts.length, 2)
  assert.deepEqual(
    u.mind.contacts.map((c) => c.id),
    [v.s.id, w.s.id],
  )
  assert.ok(u.mind.contacts.every((c) => c.source === 'Sight' && c.trail.length === 1 && c.visible))
})

test('only a witness removes a falling contact and an older message cannot restore it', () => {
  const { b, u, m, v } = fixture()
  Object.assign(m, { x: 10, y: 36 })
  perceive(b, u)
  perceive(b, m)
  const number = currentContact(u)!.number
  b.tick += 4
  m.face = Math.PI
  observeFall(b, u, v)
  observeFall(b, m, v)
  v.down = true
  assert.equal(u.mind.archive[0].reason, 'Saw fall')
  assert.equal(u.mind.archive[0].number, number)
  assert.equal(u.mind.responses[0].result, 'Saw fall')
  assert.equal(u.target, undefined)
  assert.equal(currentContact(u), undefined)
  assert.equal(m.mind.archive.length, 0)
  assert.equal(currentContact(m)?.visible, false)
  assert.equal(m.mind.sectors.length, 1)
  u.message = { point: { x: v.x, y: v.y }, at: b.time + 0.2, seen: 1, sender: 'Hayes' }
  b.tick += hz
  perceive(b, u)
  assert.equal(u.mind.contacts.length, 0)
  u.message = { point: { x: v.x, y: v.y }, at: b.time, seen: b.time - 0.25, sender: 'Hayes' }
  perceive(b, u)
  assert.equal(currentContact(u)?.source, 'Radio')
})
test('nearby fire masks footsteps behind the listener and sensitivity returns with time', () => {
  const { b, u, v, m } = fixture()
  Object.assign(v, { x: 6, y: 32, moving: true })
  Object.assign(m, { x: 13, y: 32 })
  const quiet = footRange(u, b.time)
  assert.ok(quiet > 6)
  hear(b, m)
  assert.ok(masking(u, b.time) > 0)
  assert.ok(footRange(u, b.time) < 6)
  perceive(b, u)
  assert.equal(currentContact(u), undefined)
  b.tick += 2 * hz
  assert.equal(footRange(u, b.time), quiet)
  perceive(b, u)
  assert.equal(currentContact(u)?.cue, 'Footsteps')
  assert.equal(u.target, undefined)
})

test('a momentary sight break preserves partial aim only after reacquisition', () => {
  for (const lapse of [0.25, 2]) {
    const { b, u } = fixture()
    b.order = 'Hold'
    u.mind.noPauseUntil = 100
    perceive(b, u)
    u.aimed = 0.6
    b.boxes = [house]
    b.tick++
    maintain(b, u)
    assert.equal(u.aimed, 0)
    assert.equal(u.target, undefined)
    b.tick += lapse * hz
    b.boxes = []
    perceive(b, u)
    assert.ok(u.target)
    assert.equal(u.shots, 0)
    const r = u.mind.responses[0]
    for (let i = 0; i < hz && b.time <= u.mind.readyAt + 0.075; i++) {
      b.tick++
      b.update(u)
      recordResponse(b, u)
      if (b.time < u.mind.readyAt) assert.equal(u.aimed, 0)
    }
    assert.ok(r.retained < 0.6)
    assert.equal(r.retained > 0, lapse < 1)
  }
})

test('a soldier cannot fire into a nearby obstacle just because their eyes clear it', () => {
  const { b, u, v } = fixture()
  b.boxes = [{ ...crate, h: 1.06 }]
  Object.assign(u, { stance: 'Crouching', target: v, aimed: 4, cool: 0, nextThink: Infinity })
  assert.ok(sight(b.boxes, b.map, u, v, eyeHeight(u, b.time), eyeHeight(v, b.time)))
  assert.equal(shotHeight(b, u, v), undefined)
  b.update(u)
  assert.equal(u.shots, 0)
  assert.equal(u.state, 'Raising weapon')
  think(b, u)
  assert.equal(u.stance, 'Standing')
  b.tick += hz / 2
  assert.ok(shotHeight(b, u, v))
})

test('a peek tests remembered ground, is interruptible and cannot see through a building', () => {
  const { b, u, v } = fixture()
  perceive(b, u)
  b.boxes = [crate]
  u.cover = { x: u.x, y: u.y }
  u.mind.shelter = crate
  u.stance = 'Crouching'
  b.tick++
  maintain(b, u)
  v.x = 99
  assert.equal(u.target, undefined)
  checkCover(b, u, true, false)
  b.tick += hz
  b.boxes = [house]
  checkCover(b, u, true, false)
  assert.equal(u.mind.peeks, 0)
  b.boxes = [crate]
  checkCover(b, u, true, false)
  assert.ok(u.mind.peekUntil > b.time)
  assert.equal(u.mind.peeks, 1)
  assert.equal(occurred(b, u, 'peek'), true)
  assert.equal(u.target, undefined)
  u.lastThreat = b.time
  checkCover(b, u, true, false)
  assert.equal(u.mind.peekUntil, 0)
})
test('plan continuity drops immediately with incoming fire', () => {
  const { b, u } = fixture()
  decide(b, u, false)
  b.tick += 5
  decide(b, u, false)
  assert.ok(u.mind.options[0].factors['Continue current plan'] > 0)
  u.lastThreat = b.time
  decide(b, u, false)
  assert.ok(u.mind.options.every((o) => !('Continue current plan' in o.factors)))
})
for (const [rules, seed] of [
  ['0.6.11', 42846],
  ['0.6.12', 42881],
] as const)
  test(
    rules +
      ' replay · event stepping finds the first matching tick and inspecting observations leaves replay identical',
    () => {
      const plan = pairsReplay(seed),
        b = new Battle(plan, rules)
      const seen = new Map<string, number>()
      while (!b.outcome) {
        b.step()
        const u = b.units[0]
        for (const s of stops) if (occurred(b, u, s) && !seen.has(s)) seen.set(s, b.tick)
        for (const v of b.units) {
          const m = v.mind
          assert.ok(m.archive.length <= 10)
          assert.ok(m.contacts.every((c) => c.trail.length <= 10))
          assert.equal(new Set(m.contacts.map((c) => c.number)).size, m.contacts.length)
        }
      }
      for (const key of [
        'radio',
        'request',
        'assist',
        'support',
        'bound',
        'report',
        'sighting',
        'cover',
        'peek',
        'aid',
        'wound',
        'shot',
      ] as const) {
        const tick = seen.get(key)!
        assert.ok(tick > 1, key)
        const r = resume({ plan, rules: b.rules, tick: tick - 1, commands: [] }, false)
        assert.ok(!occurred(r, r.units[0], key))
        r.step()
        assert.ok(occurred(r, r.units[0], key))
      }
      const r = resume({ plan, rules: b.rules, tick: seen.get('report')!, commands: [] }, false)
      while (!r.outcome) r.step()
      assert.deepEqual(
        r.units.map((v) => v.mind),
        b.units.map((v) => v.mind),
      )
    },
  )
