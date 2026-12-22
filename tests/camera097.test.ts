import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCompany, loadPreviousCompany } from '../src/campaign'
import { boughs, canopyLight } from '../src/canopy'
import { trunkGeometry } from '../src/foliage'
import { scatter, type Chip } from '../src/impactArt'
import type { Impact } from '../src/physics'
import { defaults, toPlan } from '../src/scenario'
import { daylight } from '../src/environment'
import { Battle } from '../src/sim'
import { campaignRules, type Rules } from '../src/model'
import { wornKit } from '../src/wardrobe'
import { outfitted, toggleIssue } from '../src/logistics'

test('wind moves the crown and shade with the tape clock, without changing a tree or the combat stream', () => {
  const plan = toPlan({ ...defaults({ ...daylight, wind: 'East' }), map: 2 }, true)
  const battle = new Battle(plan, campaignRules)
  const control = new Battle(structuredClone(plan), campaignRules)
  const env = battle.environment!
  const tree = env.boxes.find((o) => o.kind === 'tree')!
  const saved = structuredClone(tree)
  const start = boughs(tree, env, 2.5)
  const moved = boughs(tree, env, 3)
  assert.notEqual(moved[0].x, start[0].x)
  assert.equal(moved[0].y, start[0].y)
  assert.deepEqual(boughs(tree, env, 2.5), start)
  assert.ok(canopyLight(env, { x: tree.x - 3, y: tree.y - 1 }, 2.5) < 1)
  assert.equal(canopyLight(env, { x: 0, y: 0 }, 2.5), 1)
  assert.deepEqual(tree, saved)
  assert.equal(battle.rng(), control.rng())
  const bark = trunkGeometry()
  for (const attribute of ['position', 'normal', 'color', 'uv']) {
    assert.equal(bark.attributes[attribute].count, bark.attributes.position.count)
    assert.ok(bark.attributes[attribute].array.every(Number.isFinite))
  }
  bark.dispose()
})

const wall: Impact = { x: 23, y: 34, z: 1.2, type: 'splinter', angle: Math.PI, face: 0, time: 4 }
function pieces(e: Impact, age: number, wet = 0) {
  const out: Chip[] = []
  scatter(3, e, e.time + age, wet, (p) => out.push(p))
  return out
}

test('chips scatter out of the struck face, settle permanently and rewind to the same flight', () => {
  const flight = pieces(wall, 0.18)
  assert.equal(flight.length, 16)
  assert.ok(flight.every((p) => p.kind === 'wood' && p.x > wall.x && p.z > 0))
  assert.deepEqual(pieces(wall, 12), pieces(wall, 90))
  assert.ok(pieces(wall, 12).every((p) => p.tilt === 0 && p.z < 0.02))
  assert.deepEqual(pieces(wall, -0.05), [])
  assert.deepEqual(pieces(wall, 0.18), flight)
})

test('wet ground throws spray, dry soil throws grit, and sparks and spray expire', () => {
  const ground: Impact = { ...wall, z: 0, type: 'dust', ground: true }
  assert.ok(pieces(ground, 0.02).every((p) => p.kind === 'grit'))
  assert.ok(pieces(ground, 0.02, 1).some((p) => p.kind === 'water'))
  assert.ok(pieces(ground, 2, 1).every((p) => p.kind === 'grit'))
  assert.deepEqual(pieces({ ...wall, type: 'spark' }, 0.34), [])
  assert.deepEqual(pieces({ ...wall, type: 'blood' }, 0.03), [])
})

test('issued helmets override personal headwear without changing the face or the saved issue', () => {
  const c = createCompany(82)
  const s = c.team[0]
  const plain = wornKit(outfitted(c, s), 0)
  const helmet = c.stores.items.find((i) => i.slot === 'Helmet')!
  toggleIssue(c, s.id, helmet.id)
  const saved = structuredClone(outfitted(c, s))
  const kit = wornKit(saved, 0)
  assert.equal(kit.cover, 'steel')
  assert.equal(kit.portrait, plain.portrait)
  assert.equal(kit.skin, plain.skin)
  toggleIssue(c, s.id, helmet.id)
  assert.deepEqual(wornKit(outfitted(c, s), 0), plain)
  assert.deepEqual(wornKit(saved, 0), kit)
})

test('older camera checkpoints retain trauma while combined checkpoints keep their own simulation', () => {
  for (const rules of ['0.9.5', '0.9.6'] as Rules[]) {
    const c = createCompany(429)
    c.battle = { rules, plan: toPlan(defaults(daylight), true), tick: 10, commands: [] }
    const combined = loadPreviousCompany(JSON.stringify(c)).battle!
    assert.equal(combined.rules, rules)
    assert.equal(new Battle(combined.plan, combined.rules).battlefieldTrauma, false)
    const previous = JSON.parse(JSON.stringify(c))
    delete previous.stores
    for (const s of previous.pool) delete s.appearance
    const old = loadPreviousCompany(JSON.stringify(previous))
    const camera = new Battle(old.battle!.plan, old.battle!.rules)
    assert.equal(camera.battlefieldTrauma, true)
    assert.equal(camera.revision, rules === '0.9.5' ? 22 : 25)
    assert.equal(loadPreviousCompany(JSON.stringify(old)).battle!.rules, camera.rules)
  }
})
