import assert from 'node:assert/strict'
import test from 'node:test'
import { campaignPlan, createCompany, offers } from '../src/campaign'
import { bloodLossRate } from '../src/care'
import { daylight } from '../src/environment'
import { resistance } from '../src/factions'
import type { Mission, Rules } from '../src/model'
import { detonate } from '../src/ordnance'
import { wound } from '../src/physics'
import { hardiness } from '../src/risk'
import { defaults, toPlan } from '../src/scenario'
import { Battle, resume, type Round, type Unit } from '../src/sim'

const orders = { route: 'Center', start: 'Balanced', reserve: 0, deputies: [null, null] } as const
function contract(level: number, rules?: Rules) {
  const c = createCompany(412)
  const m = { ...offers(c).find((v) => v.level === level)! }
  const plan = structuredClone(campaignPlan(c, m, c.team, { ...orders, deputies: [null, null] }, rules))
  return new Battle(plan, rules)
}
const squad = (b: Battle) => b.units.filter((u) => !u.side)
const patrol = (b: Battle) => b.units.filter((u) => u.side)

// The same round through the same part of whoever stands in front of it.
function shoot(b: Battle, u: Unit, from: Unit, part: 'torso' | 'head' | 'leg') {
  Object.assign(u.s, { plates: false })
  u.helmet = 0
  const r = {
    x: u.x,
    y: u.y,
    z: 1.2,
    vx: 700,
    vy: 0,
    vz: 0,
    energy: 0.9,
    from,
    intended: u,
    shot: { contacts: [], path: [], tick: 0 },
    near: new Set(),
    pierced: new Set(),
  } as unknown as Round
  wound(b, u, r, { part, ...(part === 'leg' ? { limb: 'left leg' } : {}) } as Parameters<
    typeof wound
  >[3])
}

test('the same hit does a company soldier less harm than a patrolman', () => {
  const b = contract(0)
  const [mine] = squad(b)
  const [his] = patrol(b)
  shoot(b, mine, his, 'torso')
  shoot(b, his, mine, 'torso')
  assert.ok(mine.trauma > 0 && his.trauma > 0)
  assert.ok(Math.abs(mine.trauma / his.trauma - hardiness.injury) < 1e-9)
  assert.ok(mine.bleeding < his.bleeding)
  assert.ok(mine.conscious > his.conscious)
})

test('a head wound that kills a patrolman leaves a company soldier to be saved', () => {
  const b = contract(0)
  b.rng = () => 0.5
  const [mine] = squad(b)
  const [his] = patrol(b)
  shoot(b, mine, his, 'head')
  shoot(b, his, mine, 'head')
  assert.ok(his.dead)
  assert.ok(mine.down && !mine.dead)
})

test('a company soldier who is down bleeds slowly enough for help to come', () => {
  const b = contract(0)
  const [mine] = squad(b)
  const [his] = patrol(b)
  for (const u of [mine, his]) Object.assign(u, { bleeding: 1, moving: false, compression: undefined })
  assert.equal(bloodLossRate(mine), bloodLossRate(his))
  mine.down = his.down = true
  assert.equal(bloodLossRate(mine), hardiness.bleeding * bloodLossRate(his))
})

test('blasts follow the same rule', () => {
  const b = contract(0)
  b.boxes = []
  const [mine] = squad(b)
  const [his] = patrol(b)
  for (const u of b.units) Object.assign(u, { x: 5, y: 5 })
  Object.assign(mine, { x: 40, y: 32, stance: 'Standing', cover: undefined })
  Object.assign(his, { x: 40, y: 38, stance: 'Standing', cover: undefined })
  detonate(b, { x: 40, y: 35 }, undefined, 7, 1.45)
  assert.ok(his.trauma > mine.trauma && mine.trauma > 0)
})

test('the printed risk sets how well a patrol shoots and what it throws', () => {
  const [low, moderate, high] = [0, 1, 2].map((level) => {
    const b = contract(level === 2 ? 1 : level)
    if (level < 2) return b
    // The opening board has no high-risk work.
    return new Battle({ ...b.plan, mission: { ...b.plan.mission, level: 2 } }, b.rules)
  })
  const scatter = (b: Battle) => patrol(b)[0].scatter!
  assert.ok(scatter(low) > scatter(moderate) && scatter(moderate) > scatter(high))
  assert.ok(patrol(low)[0].aimDelay! > patrol(moderate)[0].aimDelay!)
  assert.ok(patrol(low).every((u) => !u.frags))
  assert.ok(patrol(moderate).some((u) => u.frags))
})

test('a rival’s lead cannot double a routine patrol', () => {
  const m = { enemy: 'Vympel', count: 2, level: 0 } as Mission
  const lead = { USA: 0.85, USSR: 0.05, Drevnik: 0.1 }
  assert.equal(resistance(m, lead).count, 3)
  assert.equal(resistance({ ...m, count: 4, level: 1 }, lead).count, 6)
})

test('earlier contracts and even matches in the Playground keep equal soldiers', () => {
  const plain = (b: Battle) =>
    b.units.every((u) => u.hardy == null && u.scatter == null && u.aimDelay == null)
  assert.ok(plain(contract(0, '0.43.0')))
  // Published before the risk rules, so its battles must not change.
  assert.ok(plain(contract(0, '0.45.0')))
  assert.ok(patrol(contract(0, '0.43.0')).some((u) => u.frags))
  assert.ok(plain(new Battle(toPlan(defaults(daylight), true), '0.46.0')))
})

test('a saved contract resumes exactly', () => {
  const b = contract(0)
  while (!b.outcome && b.time < 20) b.step()
  const again = resume({ plan: b.plan, rules: b.rules, commands: [], tick: b.tick }, false)
  const state = (v: Battle) => v.units.map((u) => [u.x, u.y, u.blood, u.trauma, u.shots, u.hardy])
  assert.deepEqual(state(again), state(b))
})
