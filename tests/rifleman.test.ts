import assert from 'node:assert/strict'
import test from 'node:test'
import { Paths } from '../src/arena'
import { assess } from '../src/care'
import { combatRole, fieldKit } from '../src/combatRoles'
import { participant } from '../src/cooperation'
import { decide, lookAt } from '../src/judgment'
import { campaignRules, role, soldierRole, type Rules } from '../src/model'
import { currentContact, perceive } from '../src/perception'
import { sixRoles, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { offerCover, transmit, updateTeam } from '../src/team'

function sector(rules: Rules = campaignRules) {
  const setup = sixRoles()
  setup.map = 0
  setup.teams[0].roster.length = 3
  setup.teams[1].roster.length = 2
  setup.teams[0].roster[1].trait = 'Methodical'
  const b = new Battle(toPlan(setup, true), rules)
  b.tick = hz * 2
  b.boxes = []
  b.paths = new Paths([])
  b.rng = () => 0.5
  const [assault, u, gunner, enemy, flank] = b.units
  Object.assign(assault, { x: 15, y: 36, moving: true })
  Object.assign(u, { x: 12, y: 32, goal: { x: 48, y: 32 } })
  Object.assign(gunner, { x: 9, y: 27, reserve: true })
  Object.assign(enemy, { x: 30, y: 32 })
  Object.assign(flank, { x: 95, y: 66 })
  return { b, u, assault, gunner, enemy, flank }
}

test('both six-role squads get distinct duties and supplies, including the leader', () => {
  const b = new Battle(toPlan(sixRoles(), true), campaignRules)
  for (const side of [0, 1]) {
    const team = b.units.filter((u) => u.side === side)
    assert.deepEqual(
      team.map((u) => combatRole(b, u)),
      ['Assault', 'Rifleman', 'Gunner', 'Marksman', 'Medic', 'Demolition'],
    )
    for (const u of team) assert.equal(combatRole(b, u), soldierRole(u.s))
    assert.equal(role(team[0].s, team[0].s.id), 'Leader · Assault')
    assert.equal(fieldKit(b, team[1]), 'Rifleman')
    assert.ok(team[4].traumaBag)
    assert.equal(team[4].sparesMedical, 2)
    assert.equal(team[5].charges, 2)
    assert.equal(team[1].charges, 0)
  }
})

test('riflemen cover a visible advance, catch up, and wait for a lagging squad', () => {
  const { b, u, assault } = sector()
  decide(b, u, true)
  assert.equal(u.mind.options[0].title, 'Cover advance')
  assert.equal(u.advancing, false)
  // He lets the gap open a little first, so one step does not end the watch.
  assault.x = 21
  decide(b, u, true)
  assert.equal(u.mind.options[0].title, 'Cover advance')
  assault.x = 24
  decide(b, u, true)
  assert.ok(u.advancing)
  assert.ok(u.mind.options[0].factors['Rejoin formation'])
  u.x = 30
  decide(b, u, true)
  assert.equal(u.mind.options[0].title, 'Regroup')
  b.order = 'Advance'
  decide(b, u, true)
  assert.ok(u.advancing)
  b.order = 'Hold'
  decide(b, u, true)
  assert.equal(u.advancing, false)
})

test('walls, Mover and previous rules prevent waiting for an assault push', () => {
  for (const why of ['wall', 'Mover', 'legacy']) {
    const { b, u } = sector(why === 'legacy' ? '0.10.2' : campaignRules)
    if (why === 'wall') b.boxes.push({ kind: 'house', x: 10, y: 34, w: 8, d: 1, h: 5 })
    if (why === 'Mover') u.s.role = 'Mover'
    decide(b, u, true)
    assert.ok(u.advancing, why)
  }
})

test('a rifleman takes a covered bound and returns fire for the original guard', () => {
  const { b, u, assault } = sector()
  assault.moving = false
  perceive(b, assault)
  perceive(b, u)
  const offer = transmit(b, assault, currentContact(assault)!, 'Cover', [u], 'Move')!
  b.tick += hz
  perceive(b, u)
  decide(b, u, true)
  assert.equal(offer.recipients[0].result, 'Moving')
  assert.ok(u.mind.options[0].factors['Rifleman · move under cover'])
  Object.assign(u, u.mind.team.leg!.point)
  updateTeam(b, u)
  assert.equal(u.mind.team.returnTo?.mate, assault.s.id)
  perceive(b, u)
  decide(b, u, true)
  assert.ok(u.mind.options[0].factors['Return covering fire'])
  u.lastShot = b.time
  offerCover(b, u)
  const reply = b.signals.at(-1)!
  assert.equal(reply.returnedFor, offer.id)
  assert.equal(reply.recipients[0].to, assault.s.id)
})

test('riflemen prefer to cover the assault soldier, respecting assigned preferences', () => {
  const { b, u, assault, gunner } = sector()
  gunner.reserve = false
  // The fixture cleared the buildings. Release the generated window duty too.
  gunner.post = undefined
  gunner.s.gun = 0
  u.social = undefined
  u.s.buddy = gunner.slot
  perceive(b, u)
  const c = currentContact(u)!
  const choice = participant(b, u, c, false)!
  assert.equal(choice.mate.s.id, assault.s.id)
  assert.match(choice.ranking[0].reason, /Rifleman covering assault/)
  assault.s.role = 'Guard'
  assert.equal(participant(b, u, c, false)?.mate.s.id, gunner.s.id)
})

test('riflemen guard an occupied zone and leave when the objective shifts', () => {
  const { b, u, assault } = sector()
  Object.assign(u, { x: b.center.x - 6, y: b.center.y })
  Object.assign(assault, { x: u.x - 4, y: u.y + 4 })
  b.progress[0] = 1
  decide(b, u, true)
  assert.equal(u.mind.options[0].title, 'Guard objective')
  b.center = { x: 70, y: 35 }
  u.goal = { ...b.center }
  b.progress[0] = 0
  decide(b, u, true)
  assert.ok(u.advancing)
})

test('outward scans on both wings and a preference for identified flank contacts', () => {
  for (const rules of ['0.10.2', campaignRules] as const) {
    const { b, u, assault, enemy, flank } = sector(rules)
    assault.reserve = true
    u.mind.sweep = 0.5
    if (rules === campaignRules) {
      assert.ok(lookAt(b, u)!.y < u.y - 0.8)
      u.y = 38
      assert.ok(lookAt(b, u)!.y > u.y + 0.8)
    }
    u.y = 32
    u.face = -0.4
    enemy.x = 27
    Object.assign(flank, { x: 24, y: 21 })
    enemy.s.gun = flank.s.gun = 0
    perceive(b, u)
    assert.equal(u.mind.contacts.filter((c) => c.visible).length, 2)
    assert.equal(u.target?.s.id, (rules === campaignRules ? flank : enemy).s.id)
    assert.equal(lookAt(b, u), u.target)
  }
})

test('only known casualties trigger a rifleman to replace assault or supporting fire', () => {
  for (const lost of ['Assault', 'Gunner', 'Marksman']) {
    const { b, u, assault, gunner } = sector()
    Object.assign(assault, { down: true, x: 2, y: 61 })
    assault.s.gun = lost === 'Assault' ? 1 : lost === 'Gunner' ? 3 : 2
    Object.assign(gunner, { reserve: false, moving: true })
    perceive(b, u)
    decide(b, u, true)
    assert.ok(!u.advancing)
    assert.equal(u.mind.options[0].factors['Replace lost support'], undefined)
    b.tick += 2 * hz
    u.squad.casualties.set(assault.s.id, b.time)
    decide(b, u, true)
    if (lost === 'Assault') {
      assert.ok(u.advancing)
      u.lastThreat = b.time
      decide(b, u, true)
      assert.ok(!u.advancing)
    } else assert.ok(u.mind.options[0].factors['Replace lost support'])
  }
})

test('a witnessed medic loss extends rifleman volunteering range without granting medical equipment', () => {
  for (const medic of [false, true]) {
    const { b, u, assault } = sector()
    Object.assign(assault, {
      x: u.x + 12,
      y: u.y,
      medic,
      down: true,
      bleeding: 1.2,
      blood: 42,
      fell: 0,
    })
    u.mind.witnessed.add(assault.s.id)
    // In a lull anybody would go. This is about a fight still going on.
    u.lastThreat = b.time - 3
    assess(b, u)
    assert.equal(u.aid?.patient.s.id, medic ? assault.s.id : undefined)
    assert.ok(!u.medic && !u.traumaBag)
  }
})

test('six-role battles replay deterministically on current and archived specialist rules', () => {
  for (const rules of [campaignRules, '0.10.2'] as const) {
    const b = new Battle(toPlan(sixRoles(), true), rules)
    while (b.tick < 12 * hz && !b.outcome) b.step()
    const copy = resume(
      JSON.parse(JSON.stringify({ plan: b.plan, rules: b.rules, tick: b.tick, commands: b.orders })),
      false,
    )
    const state = (battle: Battle) =>
      battle.units.map((u) => [u.x, u.y, u.mind.options, u.shotLog, u.charges, u.kit])
    assert.deepEqual(state(copy), state(b))
    assert.equal(copy.rng(), b.rng())
  }
})

test('archived role and tactical rules keep their original features and the live version combines them', () => {
  for (const rules of ['0.10.3', '0.11.0', '0.11.1', '0.12.0', campaignRules] as const) {
    const b = new Battle(toPlan(sixRoles(), true), rules)
    const roles = rules === '0.10.3' || rules === campaignRules
    const [assault, u, , , medic, demo] = b.allies
    assert.equal(combatRole(b, u), roles ? 'Rifleman' : undefined)
    assert.equal(demo.charges, roles ? 2 : 0)
    assert.equal(medic.traumaBag, roles)
    const s = sector(rules)
    perceive(s.b, s.u)
    const call = transmit(s.b, s.u, currentContact(s.u)!, 'Cover', [s.assault], 'Move')!
    assert.equal(!!call.fire, rules === '0.12.0' || rules === campaignRules)
    assert.equal(combatRole(b, assault), roles ? 'Assault' : undefined)
  }
})
