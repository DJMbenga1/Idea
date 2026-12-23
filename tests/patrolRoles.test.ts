import assert from 'node:assert/strict'
import test from 'node:test'
import { clear } from '../src/arena'
import { campaignPlan, createCompany, offers } from '../src/campaign'
import { combatRole } from '../src/combatRoles'
import { daylight } from '../src/environment'
import { loadKg } from '../src/handling'
import { lifeline } from '../src/lifeline'
import { chargeKg } from '../src/logistics'
import {
  campaignRules,
  missions,
  patrolKit,
  soldier,
  soldierRole,
  type Mission,
  type Plan,
  type Rules,
} from '../src/model'
import { fieldNote } from '../src/shortwave'
import { Battle, hz, resume } from '../src/sim'

const factions = ['USA', 'USSR'] as const
const allRoles = ['Assault', 'Demolition', 'Gunner', 'Marksman', 'Medic', 'Rifleman']
const orders = { route: 'Center', start: 'Balanced', reserve: 0 } as const
function mission(enemy: (typeof factions)[number], changes: Partial<Mission> = {}): Mission {
  return {
    ...missions(1, 0, 771)[2],
    client: enemy === 'USA' ? 'USSR' : 'USA',
    enemy,
    map: 0,
    count: 6,
    level: 2,
    defend: true,
    patrol: 'Center',
    ...changes,
  }
}
function patrol(m: Mission, rules: Rules = campaignRules, placements: Plan['placements'] = []) {
  const plan: Plan = { ...orders, mission: m, team: [soldier(1)], conditions: daylight, placements }
  return new Battle(plan, rules)
}
const enemies = (b: Battle) => b.units.filter((u) => u.side === 1)
const advance = (b: Battle, seconds: number) => {
  for (let i = 0; i < seconds * hz && !b.outcome; i++) b.step()
}
test('both armies field all six roles with finite equipment, including when the last slot starts in reserve', () => {
  for (const enemy of factions) {
    const b = patrol(mission(enemy))
    const team = enemies(b)
    assert.deepEqual(team.map((u) => combatRole(b, u)).sort(), allRoles)
    assert.equal(team.filter((u) => u.reserve).length, 1)
    assert.equal(team[0].s.gun, enemy === 'USA' ? 1 : 0)
    assert.equal(team[2].s.gun, enemy === 'USA' ? 2 : 3)
    for (const u of team) {
      const duty = combatRole(b, u)
      assert.equal(u.traumaBag, duty === 'Medic')
      assert.equal(Number(u.kit) + u.sparesMedical, duty === 'Medic' ? 3 : 1)
      assert.equal(u.charges, duty === 'Demolition' ? 2 : 0)
      assert.equal(u.s.plates, u.slot % 3 === 1)
      if (u.medic || u.s.demolition) assert.ok(!u.reserve)
      assert.equal(b.mode(u), duty === 'Demolition' || duty === 'Assault' ? 'Advance' : 'Balanced')
    }
    b.war!.deploy(b, 1, 'Contact')
    assert.ok(team.every((u) => !u.reserve))
    b.progress[0] = 3
    assert.ok(team.every((u) => b.mode(u) === 'Advance'))
  }
})

test('patrol size, risk and the enemy objective decide the roster without changing manpower', () => {
  for (const enemy of factions)
    for (const defend of [true, false])
      for (const level of [1, 2]) {
        for (let count = 2; count <= 14; count++) {
          const m = mission(enemy, { count, level, defend })
          const jobs = Array.from({ length: count }, (_, i) => soldierRole(patrolKit(m, i)))
          const primary = defend ? 'Demolition' : 'Medic'
          assert.equal(jobs.filter((j) => j === primary).length, count >= 10 ? 2 : count >= 4 ? 1 : 0)
          assert.equal(
            jobs.includes(defend ? 'Medic' : 'Demolition'),
            count >= 6 || (count === 5 && level === 2),
          )
          if (count >= 6) assert.deepEqual([...new Set(jobs)].sort(), allRoles)
          const note = fieldNote(m)
          assert.equal(note.includes(' medic'), jobs.includes('Medic'))
          assert.equal(note.includes(' demolition specialist'), jobs.includes('Demolition'))
        }
      }
  for (const m of [mission('USA', { count: 2, level: 0 }), lifeline(1, 771)]) {
    assert.deepEqual(
      enemies(patrol(m)).map((u) => u.s),
      enemies(patrol(m, '0.12.1')).map((u) => u.s),
    )
  }
})

test('a generated enemy medic treats a known teammate with its own dressing and keeps the bag', () => {
  for (const faction of factions) {
    const b = patrol(mission(faction))
    const team = enemies(b),
      medic = team.find((u) => u.medic)!,
      casualty = team[0]
    Object.assign(casualty, {
      x: medic.x - 1,
      y: medic.y,
      down: true,
      bleeding: 1,
      blood: 62,
      fell: 0,
      kit: false,
    })
    b.tick = hz
    medic.mind.witnessed.add(casualty.s.id)
    for (let i = 0; i < 6 * hz && !medic.helped; i++) {
      b.tick++
      b.update(medic)
    }
    assert.equal(casualty.treatedBy, medic.s.id)
    assert.equal(casualty.bleeding, 0)
    assert.equal(medic.helped, 1)
    assert.equal(medic.sparesMedical, 1)
    assert.ok(medic.traumaBag)
    assert.ok(b.allies[0].kit)
  }
})

test('an enemy demolition specialist opens a real obstruction and replays the same charge use', () => {
  for (const enemy of factions) {
    const b = patrol(mission(enemy), campaignRules, [{ x: 84, y: 29, shape: 'vertical' }])
    const demo = enemies(b).find((u) => u.s.demolition)!
    const kg = loadKg(demo)
    const a = { x: 86, y: 29 },
      end = { x: 82, y: 29 }
    assert.ok(!clear(b.boxes, a, end, 0, 0.38))
    advance(b, 1)
    assert.ok(demo.breach)
    const copy = resume(
      JSON.parse(JSON.stringify({ plan: b.plan, rules: b.rules, tick: b.tick, commands: [] })),
      false,
    )
    for (const battle of [b, copy]) {
      advance(battle, 1)
      const actor = enemies(battle).find((u) => u.s.demolition)!
      assert.equal(actor.charges, 1)
      assert.ok(Math.abs(loadKg(actor) - kg + chargeKg) < 1e-8)
      assert.ok(clear(battle.boxes, a, end, 0, 0.38))
      assert.ok(battle.rubble.some((piece) => piece.charge && piece.shooter === actor.s.id))
    }
    assert.deepEqual(b.rubble, copy.rubble)
    assert.equal(b.rng(), copy.rng())
  }
})

test('company inventory stays separate from patrol supplies and archived battle reports retain the old kits', () => {
  const c = createCompany(771)
  const m = offers(c).find((m) => m.level === 2)!
  const inventory = structuredClone(c.stores)
  const plan = campaignPlan(c, m, c.team, orders)
  const b = new Battle(plan)
  assert.equal(b.rules, campaignRules)
  assert.deepEqual([...new Set(enemies(b).map((u) => combatRole(b, u)))].sort(), allRoles)
  assert.deepEqual(c.stores, inventory)
  assert.ok(b.allies.every((u) => !u.traumaBag && !u.charges))
  const legacy = resume(
    { plan: JSON.parse(JSON.stringify(plan)), rules: '0.12.1', tick: 0, commands: [] },
    false,
  )
  for (const [i, u] of enemies(legacy).entries()) {
    assert.equal(u.s.gun, i % 4 === 2 ? 3 : 0)
    assert.ok(!u.medic && !u.s.demolition && !u.charges && !u.traumaBag)
  }
  assert.doesNotMatch(fieldNote(m, legacy.rules), /medic|demolition|M14|CAR-15/)
  assert.match(fieldNote(m), /1 medic · 1 demolition specialist/)
})

test('a patrol teammate entering the breach area interrupts the action without consuming a charge', () => {
  const b = patrol(mission('USA'), campaignRules, [{ x: 84, y: 29, shape: 'vertical' }])
  advance(b, 1)
  const demo = enemies(b).find((u) => u.s.demolition)!
  const point = demo.breach!.point
  Object.assign(enemies(b)[0], { x: point.x + 1, y: point.y })
  b.step()
  assert.equal(demo.breach, undefined)
  assert.equal(demo.charges, 2)
  assert.equal(b.rubble.length, 0)
})

test('generated patrols combine squad morale with mixed roles only in the new rules', () => {
  for (const faction of factions) {
    for (const rules of ['0.12.2', '0.13.0', '0.14.0'] as const) {
      const b = patrol(mission(faction), rules)
      const [leader, mate] = enemies(b)
      assert.equal(!!mate.s.demolition, rules !== '0.13.0')
      b.tick = 5 * hz
      Object.assign(leader, { x: 89, y: 35, face: Math.PI, nextThink: 0 })
      Object.assign(mate, { x: 85, y: 35 })
      mate.human.response = { kind: 'Broken', at: b.time, until: b.time + 6, detail: 'Seeking shelter' }
      b.update(leader)
      assert.equal(!!leader.mind.weapon, rules !== '0.12.2')
      assert.equal(leader.human.rally?.mate, rules === '0.14.0' ? mate.s.id : undefined)
    }
  }
})
