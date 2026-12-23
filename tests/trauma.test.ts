import { millRules } from './fixtures'
import test from 'node:test'
import assert from 'node:assert/strict'
import { altitude, elevation } from '../src/arena'
import { collisionBody, type Strike } from '../src/body'
import { bootprints, footfall } from '../src/footfalls'
import { impactFrame, orbitCenter } from '../src/orbit'
import { land, surfaceMark, droplets } from '../src/spatter'
import { injuryName, type Wound } from '../src/care'
import { daylight } from '../src/environment'
import { campaignRules, type Rules } from '../src/model'
import { wound, vitals } from '../src/physics'
import { defaults, toPlan } from '../src/scenario'
import { saveSector } from '../src/sector'
import { Battle, hz, resume } from '../src/sim'
import {
  flightAt,
  injuryEffect,
  pools,
  poolSize,
  recordPool,
  releases,
  remains,
  sprays,
  seepage,
  traumaCues,
} from '../src/trauma'

const fight = (rules: Rules = campaignRules) => new Battle(toPlan(defaults(daylight), true), rules)
const leg: Strike = { part: 'leg', region: 'knee', limb: 'left leg', t: 0.5 }
function strike(b: Battle, hit: Strike, energy = 1) {
  const u = b.allies[0]
  const enemy = b.units.find((v) => v.side !== u.side)!
  b.fire(enemy, u)
  const r = b.rounds.pop()!
  Object.assign(r, { x: u.x, y: u.y, z: altitude(b.terrain, u) + 1.2, energy })
  wound(b, u, r, hit)
  return u.wounds.at(-1)!
}

test('the mill cut is rebuilt on seek and the same earlier tape retains its knee injury', () => {
  const b = fight(millRules)
  while (b.tick < 365) b.step()
  const cues = traumaCues(b)
  assert.deepEqual(
    cues.map((e) => [e.id, e.time, e.effect, e.limb]),
    [[3, 8.55, 'Amputation', 'left leg']],
  )
  const record = { plan: structuredClone(b.plan), tick: b.tick, rules: b.rules, commands: [] }
  const rewind = resume(record, false)
  assert.deepEqual(releases(rewind), releases(b))
  assert.deepEqual(sprays(rewind), sprays(b))
  assert.deepEqual(pools(rewind), pools(b))
  assert.deepEqual(droplets(rewind, sprays(rewind)[0]), droplets(b, sprays(b)[0]))
  assert.equal(rewind.rng(), b.rng())
  const earlier = resume({ ...record, tick: 341 }, false)
  assert.deepEqual([releases(earlier), sprays(earlier), pools(earlier)], [[], [], []])
  const original = resume({ ...record, rules: '0.9.1' }, false)
  assert.equal(original.allies[3].wounds[0].region, 'knee')
  assert.equal(original.allies[3].down, false)
  assert.equal(releases(original).length, 0)
})

test('a severed segment lands on terrain, stays behind, and cannot appear twice', () => {
  const b = fight(),
    u = b.allies[0]
  b.boxes = []
  u.x = 42
  u.y = 34
  const w = strike(b, leg)
  assert.equal(injuryEffect(w), 'Amputation')
  assert.ok(u.down && u.bleeding > 2)
  const part = releases(b)[0]
  const first = flightAt(part, 0),
    later = flightAt(part, 8)
  assert.notDeepEqual(later, first)
  for (const [x, y, z] of [later.start, later.end]) {
    const height = z - elevation(b.terrain, x, y)
    assert.ok(height >= 0.08 && height <= 0.105, String(height))
  }
  const length = ({ start, end }: typeof later) => Math.hypot(...start.map((v, i) => v - end[i]))
  assert.ok(Math.abs(length(first) - length(later)) < 0.003)
  u.x += 7
  u.face += 1.7
  assert.deepEqual(flightAt(part, 9), later)
  strike(b, leg)
  assert.equal(releases(b).length, 1)
  strike(b, { part: 'arm', limb: 'right arm', region: 'elbow', t: 0.5 })
  const volumes = collisionBody(u, 0).volumes
  assert.equal(releases(b).length, 2)
  assert.ok(!volumes.some((v) => v.limb === 'left leg' && v.region === 'shin'))
  assert.ok(!volumes.some((v) => v.limb === 'right arm' && v.region === 'hand'))
  assert.ok(volumes.some((v) => v.limb === 'right leg' && v.region === 'shin'))
})

test('dragging leaves distinct pools and treatment freezes the last one. A sector saves only settled remains', () => {
  const b = fight(),
    u = b.allies[0]
  strike(b, leg)
  recordPool(b, u)
  b.tick = 2 * hz
  u.y += 0.4
  recordPool(b, u)
  const [a, c] = pools(b)
  assert.equal(a.until, 2)
  assert.ok(poolSize(a, 2) > poolSize(a, 0))
  assert.equal(poolSize(a, 2), poolSize(a, 12))
  assert.equal(c.y, u.y)
  b.tick += hz
  u.treatedAt = b.time
  recordPool(b, u)
  assert.equal(poolSize(c, 3), poolSize(c, 7))
  const sector = JSON.parse(JSON.stringify(saveSector(b)))
  assert.equal(sector.blood.length, 3)
  assert.equal(sector.blood[0][0], sector.remains[0].start[0])
  assert.equal(sector.remains.length, 1)
  assert.ok(!('frames' in sector.remains[0]))
  assert.equal(sector.remains[0].kind, 'left leg')
  const next = new Battle({ ...b.plan, sector }, campaignRules)
  assert.deepEqual(remains(next), { remains: sector.remains, blood: sector.blood })
  assert.equal(releases(next).length, 0)
  sector.remains = Array(38).fill(sector.remains[0])
  sector.blood = Array(102).fill(sector.blood[0])
  const capped = remains(next)
  assert.equal(capped.remains?.length, 32)
  assert.equal(capped.blood?.length, 96)
})

test('a hot plate stop causes pain and smoke without penetrating or drawing blood', () => {
  const impact = (rules: Rules) => {
    const b = fight(rules)
    const u = b.allies[0]
    u.s.plates = true
    const w = strike(b, { part: 'torso', region: 'chest', plate: 'front', t: 0.5 }, 0.48)
    return { b, u, w }
  }
  const { b, w, u } = impact(campaignRules)
  const old = impact('0.9.1')
  assert.ok(w.blunt && w.burn)
  assert.ok(u.pain > old.u.pain)
  assert.equal(old.w.burn, undefined)
  assert.equal(injuryName(w), 'Plate flash burn')
  assert.equal(injuryEffect(w), 'Flash burn')
  assert.equal(u.bleeding, 0)
  assert.equal(droplets(b, sprays(b)[0]).length, 0)
  assert.equal(releases(b).length, 0)
})

test('wound region, depth and organ track distinguish severe trauma from a glancing hit', () => {
  const b = fight()
  const w = strike(b, { part: 'head', region: 'skull', t: 0.5 })
  assert.equal(injuryEffect(w), 'Open skull')
  assert.equal(releases(b)[0].kind, 'helmet')
  assert.equal(injuryEffect({ ...w, region: 'neck' }), undefined)
  assert.equal(injuryEffect({ ...w, severity: 0.08, organs: ['Brain'] }), undefined)
  assert.equal(injuryEffect({ ...w, part: 'torso', organs: ['Left lung'] }), 'Open chest')
  const gut: Wound = { ...w, part: 'abdomen', region: 'abdomen', severity: 0.65, organs: ['Bowel'] }
  assert.equal(injuryEffect(gut), 'Evisceration')
  assert.equal(injuryEffect({ ...gut, organs: [] }), undefined)
  const other = fight(),
    v = other.allies[0]
  v.wounds.push(gut)
  v.trauma = gut.severity
  other.tick = hz
  vitals(other, v, 1 / hz)
  assert.ok(v.down && !v.dead)
})

test('spatter hits the first face along its arc, runs down it and disappears when it breaks', () => {
  const b = fight()
  const z = elevation(b.terrain, 30, 29)
  const spray = {
    x: 30,
    y: 29,
    z: z + 1.2,
    angle: 0,
    time: 0,
    seed: 7,
    blood: true,
    burn: 0,
    side: 0,
    lift: 0,
    strength: 1,
  }
  const near = { kind: 'wood' as const, x: 30.4, y: 28.5, w: 0.16, d: 1, h: 1.5, base: z, integrity: 1 }
  const far = { ...near, x: 30.72 }
  const left = land(b, spray, 2, 0, 0, [far, near])
  assert.equal(left.surface?.face, 'west')
  assert.equal(left.x, near.x)
  assert.ok(Math.abs(left.duration - 0.2) < 1e-6)
  const drop = { ...left, dx: 2, dy: 0, dz: 0, r: 0.03, color: '#620505', delay: 0 }
  const initial = surfaceMark(drop, 0)!,
    later = surfaceMark(drop, 7)!
  assert.ok(later.z < initial.z && later.rz > initial.rz)
  assert.ok(Math.abs(later.z + later.rz - initial.z - initial.rz) < 1e-6)
  assert.ok(later.z - later.rz >= z)
  near.integrity = 0
  assert.equal(surfaceMark(drop, 7), undefined)
  const crate = { ...far, x: 30.1, w: 1.1, h: 0.56 }
  assert.equal(land(b, spray, 2, 0, 0, [crate]).surface?.face, 'top')
  const roof = { ...crate, base: z + 1.4 }
  assert.equal(land(b, spray, 2, 0, 3, [roof]).surface?.face, 'underside')
  assert.equal(land(b, spray, 2, 0, 4, [far]).surface, undefined)
})

test('a rewind cannot move a spray through a wall destroyed later in the battle', () => {
  const b = fight(),
    u = b.allies[0]
  Object.assign(u, { x: 30, y: 29 })
  b.boxes = [
    {
      kind: 'wood',
      x: 29.93,
      y: 28.6,
      w: 0.06,
      d: 0.8,
      h: 3,
      base: elevation(b.terrain, u.x, u.y),
      integrity: 1,
    },
  ]
  strike(b, leg)
  b.boxes = []
  const e = sprays(b)[0]
  assert.ok(droplets(b, e).some((d) => d.surface?.face === 'east'))
})

test('compression weakens subsequent pulses and dressing stops them, independent of landing marks', () => {
  const b = fight(),
    u = b.allies[0]
  const w = strike(b, leg)
  const release = releases(b)[0]
  const contact = release.contact!
  assert.ok(contact.speed > 0)
  assert.equal(seepage(b, release, contact.time), undefined)
  assert.ok(
    seepage(b, release, contact.time + 1)!.radius < seepage(b, release, contact.time + 5)!.radius,
  )
  b.tick = 12
  recordPool(b, u)
  u.compression = b.allies[1]
  b.tick = 32
  recordPool(b, u)
  const [one, two] = sprays(b).filter((e) => e.pulse)
  assert.ok(two.strength < one.strength * 0.25)
  assert.notDeepEqual([one.x, one.y, one.z], [two.x, two.y, two.z])
  w.dressed = true
  b.tick = 56
  recordPool(b, u)
  assert.equal(sprays(b).filter((e) => e.pulse).length, 2)
})

test('only a wet sole transfers a mark and each successive print is fainter', () => {
  const b = fight()
  const [u, v] = b.allies
  Object.assign(u, { x: 4.35, y: 9.865 })
  strike(b, leg)
  recordPool(b, u)
  Object.assign(v, { x: 4, y: 10, face: 0, heading: 0, slot: 0, travel: 0.74, stance: 'Standing' })
  b.tick = hz
  footfall(b, v, 0.1)
  for (let i = 1; i <= 4; i++) {
    b.tick += 12
    v.travel = 0.74 + i * 0.725
    v.x = 4 + 0.725 * i
    footfall(b, v, 0.1)
  }
  const [left, right, again, other, last] = bootprints(b)
  assert.ok(left.transfer && again.transfer && last.transfer)
  assert.equal(right.transfer, undefined)
  assert.equal(other.transfer, undefined)
  assert.ok(left.transfer.amount > again.transfer.amount && again.transfer.amount > last.transfer.amount)
})

test('the impact camera returns to the same joint and eases back to the normal orbit', () => {
  const b = fight(),
    u = b.allies[0]
  strike(b, leg)
  const [cue] = traumaCues(b)
  const frame = (time: number) => {
    const center = orbitCenter(b, u, time, 1)
    const scale = impactFrame(b, u, time, cue, center)
    return { center, scale }
  }
  const early = frame(0)
  assert.ok(early.scale > 1.2)
  const later = frame(1.3)
  assert.ok(later.scale < early.scale)
  assert.deepEqual(frame(0), early)
  assert.deepEqual(frame(4), { center: orbitCenter(b, u, 4, 1), scale: 1 })
})
