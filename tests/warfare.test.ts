import { millRules } from './fixtures'
import test from 'node:test'
import assert from 'node:assert/strict'
import { clear, distance, radius } from '../src/arena'
import { createCompany, loadCompany, offers, settle } from '../src/campaign'
import { direct, composition } from '../src/director'
import { daylight } from '../src/environment'
import { checkNerve } from '../src/human'
import { decide } from '../src/judgment'
import { outfitted } from '../src/logistics'
import { campaignRules, type Plan } from '../src/model'
import { perceive } from '../src/perception'
import { rescueCases, rescueMarks } from '../src/rescue'
import { defaults, lifelineDrill, toPlan, triageDrill } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { captured, fieldReport } from '../src/warfare'

function patrol(reserve = 0) {
  const c = createCompany(37)
  const plan: Plan = {
    mission: offers(c)[0],
    conditions: daylight,
    team: structuredClone(c.team.map((s) => outfitted(c, s))),
    route: 'Center',
    start: 'Advance',
    reserve,
  }
  c.battle = { plan, commands: [], tick: 0, rules: campaignRules }
  return { c, b: new Battle(plan, campaignRules) }
}
function lab(map = 3, objective = 0, relief = false) {
  return new Battle(toPlan({ ...defaults(daylight), map, objective, relief }, true), campaignRules)
}
function until(b: Battle, end: number) {
  while (!b.outcome && b.tick < Math.round(end * hz)) b.step()
}
function restore(b: Battle) {
  return resume(
    JSON.parse(JSON.stringify({ plan: b.plan, commands: b.orders, tick: b.tick, rules: b.rules })),
    false,
  )
}
test('a broken claim resets immediately, then four continuous contested seconds move the fight once', () => {
  for (let map = 0; map < 4; map++) {
    const b = lab(map)
    const w = b.war!,
      present = [b.units[0], b.units[4]]
    b.progress[0] = 3
    w.control(b, present, 1 / hz)
    assert.equal(w.current.breaks[0], 1)
    b.progress[0] = 0
    b.tick = 3 * hz
    w.control(b, [], 1 / hz)
    w.control(b, present, 1 / hz)
    b.tick = 7 * hz - 1
    w.control(b, present, 1 / hz)
    assert.equal(w.current.zone, 'A')
    b.tick++
    w.control(b, present, 1 / hz)
    assert.equal(w.current.zone, 'B')
    assert(clear(b.boxes, b.center, b.center, 0, 0.4))
    assert(
      b.units.every(
        (u) => distance(u.goal, b.center) < radius && !u.post && b.paths.find(u, u.goal).length,
      ),
    )
    b.tick = 50 * hz
    w.control(b, [], 1 / hz)
    assert.equal(w.phases.length, 2)
  }
})

test('an empty objective moves at 45s, follows the sector through JSON and preserves the original plan', () => {
  const { c, b } = patrol()
  b.tick = 45 * hz
  b.war!.control(b, [], 1 / hz)
  b.finish('Timed out')
  settle(c, b)
  const saved = loadCompany(JSON.stringify(c))
  const sector = saved.sectors![b.map]
  assert.deepEqual(sector!.flank, b.center)
  assert.equal(saved.reports[0].record.plan.sector, undefined)
  assert.equal(saved.reports[0].field!.phases.length, 2)
  const next = new Battle({ ...b.plan, sector }, campaignRules)
  assert.deepEqual(next.center, b.center)
  assert.notEqual(next.center, sector!.flank)
  assert(next.units.every((u) => distance(u.goal, next.center) <= radius))
  next.tick = 45 * hz
  next.war!.control(next, [], 1 / hz)
  assert.equal(next.war!.current.zone, 'A')
  assert.deepEqual(sector!.flank, b.center)
  const old = new Battle(next.plan, '0.9.9')
  assert.deepEqual(old.center, { x: 50, y: 35 })
  assert.equal(old.war, undefined)
})
test('a live claim at 45s and fixed objectives are protected, and the drills keep their contracts', () => {
  for (const objective of [0, 1, 2]) {
    const b = lab(1, objective)
    b.tick = 45 * hz
    b.war!.control(b, objective ? [] : [b.units[0]], 1 / hz)
    assert.equal(b.war!.current.zone, 'A')
  }
  for (const p of [triageDrill(), lifelineDrill(daylight, campaignRules)])
    assert.equal(new Battle(p, campaignRules).war, undefined)
})
test('urgency values the public capture clock without granting a contact or overriding Hold', () => {
  const { b } = patrol()
  const u = b.units[0]
  b.progress[1] = 3
  decide(b, u, true)
  assert.equal(u.mind.options.find((o) => o.title === 'Advance')!.factors['Deny capture'], 22)
  assert.equal(u.mind.contacts.length, 0)
  b.order = 'Hold'
  decide(b, u, true)
  assert(!u.mind.options.some((o) => o.title === 'Advance'))
})
test('patrol reserves cannot be called by the player and take command when the lead group falls', () => {
  const { b: source } = patrol()
  const b = new Battle({ ...source.plan, mission: { ...source.plan.mission, count: 5 } }, campaignRules)
  assert.equal(b.command('Reinforce'), false)
  const lead = b.units.filter((u) => u.side && !u.reserve)
  assert.equal(lead.length, 4)
  for (const u of lead) u.down = true
  b.step()
  assert(!b.outcome)
  assert.equal(b.oppositionLeader, b.units.at(-1))
  assert.equal(b.oppositionLeader!.reserve, false)
  assert.match(b.war!.moments[0].text, /Taking over/)
})
test('pressure releases staged troops on one side without moving the other reserves', () => {
  const b = lab(3, 0, true)
  b.units[0].stress = 60
  b.war!.command(b, 1 / hz)
  assert.equal(
    b.allies.some((u) => u.reserve),
    false,
  )
  assert(b.units[7].reserve)
  b.tick = 14 * hz
  b.war!.command(b, 1 / hz)
  assert(!b.units.some((u) => u.reserve))
  assert.equal(b.war!.moments.length, 2)
  assert.equal(
    new Battle(b.plan, '0.9.9').units.some((u) => u.reserve),
    false,
  )
})
test('radio withdrawal moves survivors back, locks orders and resumes in mid-extraction', () => {
  const { b } = patrol()
  until(b, 4)
  assert(b.command('Withdraw'))
  while (b.pending) b.step()
  assert(b.war!.retreat && !b.outcome)
  const before = b.units[0].x
  assert(!b.command('Hold'))
  const copy = restore(b)
  until(b, 22)
  until(copy, 22)
  assert.equal(b.outcome, 'Withdrawn')
  assert(b.units[0].x < before)
  assert.deepEqual(b.events, copy.events)
  assert.deepEqual(fieldReport(b), fieldReport(copy))
  assert.equal(b.tick, copy.tick)
})
test('the field report times a man killed outright by his death, and one who bled out by his fall', () => {
  const { b } = patrol()
  const [outright, bled, unknown] = b.units
  Object.assign(outright, { down: true, dead: true, deathAt: 26 })
  Object.assign(bled, { down: true, dead: true, fell: 30, deathAt: 41 })
  Object.assign(unknown, { down: true, dead: true })
  assert.deepEqual(
    fieldReport(b)!.moments.map((e) => [e.time, e.text]),
    [
      [26, b.name(outright) + ' killed'],
      [30, b.name(bled) + ' down'],
    ],
  )
})
function empty(u: Battle['units'][number]) {
  u.chamber = u.inserted = undefined
  u.spares = []
}
test('a temporary supply failure does not rout a squad, sustained exhaustion does', () => {
  const b = lab()
  const team = b.units.filter((u) => u.side)
  team.forEach(empty)
  b.war!.command(b, 2.9)
  assert(!b.war!.retreat)
  team[0].spares = [{ id: 'fresh', rounds: 12 }]
  b.war!.command(b, 1)
  empty(team[0])
  b.war!.command(b, 2)
  assert(!b.war!.retreat)
  b.war!.command(b, 1)
  b.step()
  assert.equal(b.outcome, 'Secured')
  assert.match(b.war!.moments.at(-1)!.text, /Ammunition/)
})
test('an isolated unarmed soldier requires two visible close contacts, and a relief party interrupts custody', () => {
  const { b } = patrol()
  b.boxes = []
  const [u, mate, guard, other] = b.units
  Object.assign(u, { x: 10, y: 15 })
  Object.assign(mate, { x: 40, y: 15 })
  Object.assign(guard, { x: 13, y: 15 })
  Object.assign(other, { x: 30, y: 16 })
  empty(u)
  perceive(b, u)
  checkNerve(b, u)
  assert(!u.down)
  other.x = 16
  perceive(b, u)
  checkNerve(b, u)
  assert(u.down && u.human.surrendered)
  const w = b.war!
  w.custody(b)
  b.tick = 2 * hz - 1
  w.custody(b)
  assert.equal(u.human.guard, undefined)
  b.tick++
  w.custody(b)
  assert.equal(u.human.guard, guard.s.id)
  mate.x = 11
  w.custody(b)
  assert.equal(u.human.guard, undefined)
  assert(u.down)
  b.finish('Timed out')
  assert(!captured(b, u))
})
test('a guarded surrender survives a draw and settles personnel and equipment exactly once', () => {
  for (const side of [0, 1]) {
    const { b, c } = patrol()
    b.boxes = []
    const u = b.units[side * 2]
    u.down = u.human.surrendered = true
    u.x = 50
    const guard = b.units[(1 - side) * 2]
    Object.assign(guard, { x: 51, y: u.y })
    b.war!.custody(b)
    b.tick = 2 * hz
    b.war!.custody(b)
    b.finish('Timed out')
    assert(captured(b, u))
    settle(c, b)
    settle(c, b)
    assert.equal(c.reports.length, 1)
    assert.equal(c.reports[0].field!.forces[side].prisoners, 1)
    if (side) assert.equal(c.prisoners!.length, 1)
    else {
      assert.equal(c.captives!.length, 1)
      assert(c.reports[0].supplies!.lost.length)
      assert(!c.stores.items.some((i) => i.holder === u.s.id))
    }
  }
})
test('director holds shots, fits a pair and avoids reserves and evacuated subjects', () => {
  const b = lab(0, 0, true)
  const [u, , , reserve, v] = b.units
  reserve.woundTime = b.time
  u.target = v
  const shot = direct(b)!
  assert.equal(shot.subject, u)
  assert.equal(shot.partner, v)
  const f = composition(b, shot)
  assert(f.zoom * Math.abs(u.x - v.x) < 100)
  v.woundTime = b.time
  assert.equal(direct(b, shot), shot)
  u.evacuatedAt = b.time
  assert.equal(direct(b, shot)!.subject, v)
})
test('v0.10 mill response adds a third aid case, with identical care and camera after JSON replay', () => {
  const b = new Battle(toPlan(defaults(daylight), true), millRules)
  until(b, 40)
  assert.deepEqual(
    rescueCases(b).map((c) => c.patient),
    [3, 110, 1],
  )
  const copy = restore(b)
  assert.deepEqual(rescueMarks(copy), rescueMarks(b))
  assert.deepEqual(composition(copy, copy.cut!), composition(b, b.cut!))
  assert.equal(b.rng(), copy.rng())
})
