import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Paths, distance, piece, sight } from '../src/arena'
import { assess, condition } from '../src/care'
import { daylight } from '../src/environment'
import { advanceDrag } from '../src/evacuation'
import { planRescue, sheltered } from '../src/extraction'
import { campaignRules, type Rules } from '../src/model'
import { blockedPoint, currentContact, perceive } from '../src/perception'
import { vitals } from '../src/physics'
import { rescueMarks } from '../src/rescue'
import { occurred } from '../src/review'
import { defaults, rescueDrill, toPlan } from '../src/scenario'
import { Battle, hz, resume, type Unit } from '../src/sim'
import { interruptSupport, updateTeam } from '../src/team'
import { careHistory } from '../src/triage'

// Freeze the opposition and projectiles to isolate the helpers' decisions.
// The Playground drill below runs the complete battle, including live hits.
function lane(side = 0, rules: Rules = campaignRules) {
  const s = defaults(daylight)
  s.map = 0
  for (const team of s.teams) {
    team.roster.length = 3
    team.order = 'Hold'
    team.roster[0].trait = 'Protective'
  }
  const b = new Battle(toPlan(s, true), rules)
  function wall(enabled: boolean) {
    b.environment!.boxes = b.boxes = enabled ? [piece({ x: 24, y: 29.7, shape: 'vertical' })] : []
    b.environment!.changed()
    b.paths = new Paths(b.boxes)
  }
  wall(true)
  b.tick = 5 * hz
  const [u, p, g] = b.units.filter((v) => v.side === side)
  const e = b.units.find((v) => v.side !== side)!
  for (const v of b.units)
    Object.assign(v, {
      x: 90,
      y: 61,
      face: v.side === side ? 0 : Math.PI,
      post: undefined,
      goal: { x: 48, y: 35 },
      nextThink: 0,
    })
  Object.assign(u, { x: 18, y: 31 })
  Object.assign(p, { x: 21, y: 34, down: true, bleeding: 1, blood: 85, trauma: 1.1, fell: 4 })
  Object.assign(g, { x: 18, y: 41 })
  Object.assign(e, { x: 45, y: 34 })
  for (const v of [u, g]) v.mind.witnessed.add(p.s.id)
  perceive(b, u)
  function step() {
    b.tick++
    b.update(u)
    b.update(g)
    updateTeam(b, u)
    updateTeam(b, g)
  }
  function observe() {
    b.tick++
    perceive(b, u)
    assert(currentContact(u)?.visible)
  }
  return { b, u, p, g, e, wall, step, observe }
}

for (const side of [0, 1])
  test('a guard fires across the pull while both hands are occupied, side ' + side, () => {
    const { b, u, p, g, e, step } = lane(side)
    assert(sight(b.boxes, b.terrain, p, e, 0.48, 1.45))
    step()
    assert.equal(p.draggedBy, u)
    assert.equal(u.mind.weapon?.mode, 'Hold fire')
    assert.equal(u.state, 'Waiting for covering fire')
    while (!p.shelteredAt && b.time < 15) {
      assert(!g.drag && !g.aid)
      assert(!p.compression && !p.treatedAt)
      step()
      if (u.drag?.linked) {
        assert.equal(condition(p), 'Being pulled to cover')
        assert(distance(u, p) < 1.2)
      }
    }
    const [lift, safe] = rescueMarks(b)
    assert.equal(lift.stage, 'Lift')
    assert.equal(safe.stage, 'In cover')
    assert.equal(u.shots, 0)
    assert(p.y < 32 && sheltered(b, p, u, e))
    assert(!p.draggedBy && !u.drag && !p.evacuatedAt && !u.evacuations)
    assert.equal(p.bleeding, 1)
    assert.equal(p.shelteredBy, u.s.id)
    assert.equal(u.aid?.patient, p)
    const call = b.signals.find((c) => c.task === 'Rescue' && c.kind === 'Cover')!
    assert.equal(call.from, g.s.id)
    assert.equal(call.recipients[0].stopReason, 'Rescue finished')
    assert(call.recipients[0].supportedTime! > 0)
    assert(
      g.shotLog.some(
        (s) => s.coverCall === call.id && s.tick / hz >= lift.time && s.tick / hz < safe.time,
      ),
    )
  })

test('temperament and friendship independently affect the same crossing', () => {
  const { b, u, p, observe } = lane()
  observe()
  u.social!.values.Empathy = 50
  u.s.bonds = { [p.s.id]: 10 }
  u.stress = 25
  const protective = planRescue(b, u, p)!.rescue!
  assert(!protective.needsGuard)
  u.trait = 'Cautious'
  const cautious = planRescue(b, u, p)!.rescue!
  assert(cautious.needsGuard)
  u.s.bonds[p.s.id] = 90
  const friend = planRescue(b, u, p)!.rescue!
  assert(!friend.needsGuard && friend.limit > cautious.limit)
  assert.match(friend.detail, /Close friend.*Cautious/)
  u.trait = 'Protective'
  assert(planRescue(b, u, p)!.rescue!.limit > friend.limit)
  u.pinned = true
  assert(!planRescue(b, u, p))
})

test('required support cannot be assumed when the radio is silent', () => {
  const { b, u, p, observe } = lane()
  observe()
  u.trait = 'Cautious'
  u.social!.values.Empathy = 50
  u.stress = 25
  u.s.bonds = { [p.s.id]: 10 }
  b.plan.radio = ['Silent', 'Silent']
  assess(b, u)
  assert(!p.draggedBy && !u.drag && !u.aid)
  assert(!b.events.some((e) => e.text.includes('Moving to pull')))
  u.s.bonds[p.s.id] = 90
  u.nextAid = 0
  assess(b, u)
  assert.equal(p.draggedBy, u)
  assert(!b.signals.some((c) => c.task === 'Rescue'))
})

test('a cautious rescuer waits for a shot and stops when the guard calls off the approach', () => {
  const { b, u, p, g, observe, step } = lane()
  observe()
  u.trait = 'Cautious'
  u.social!.values.Empathy = 50
  u.stress = 25
  u.s.bonds = { [p.s.id]: 10 }
  assess(b, u)
  assert(u.drag?.rescue?.needsGuard)
  while (u.mind.team.duty == null && b.time < 9) {
    assert.equal(u.travel, 0)
    step()
  }
  assert(u.mind.team.duty != null && g.shots > 0 && u.travel > 0)
  assert(!u.drag.linked)
  interruptSupport(b, g, 'Lane blocked')
  while (p.draggedBy && b.time < 11) step()
  assert.equal(u.mind.team.duty, undefined)
  assert(!p.draggedBy && !u.drag && p.bleeding > 0)
  assert.equal(rescueMarks(b).length, 0)
})

test('pulling without a dressing does not stop the bleeding or spend a kit', () => {
  const { b, u, p, step } = lane()
  u.kit = p.kit = false
  while (!p.shelteredAt && b.time < 15) step()
  assert(p.shelteredAt && p.bleeding > 0)
  assert(!u.kit && !p.kit && !p.draggedBy && !p.treatedAt && !u.aid)
  assert.equal(u.helped, 0)
})

test('a guard without a firing lane cannot send the rescuer across', () => {
  const { b, u, p, g, observe, step } = lane()
  observe()
  u.trait = 'Cautious'
  u.social!.values.Empathy = 50
  u.stress = 25
  u.s.bonds = { [p.s.id]: 10 }
  Object.assign(g, { x: 20, y: 29 })
  assess(b, u)
  assert(u.drag?.rescue?.needsGuard)
  while (p.draggedBy && b.time < 9) step()
  assert(!p.draggedBy)
  assert.equal(u.travel, 0)
  assert(!b.signals.some((c) => c.task === 'Rescue' && c.kind === 'Cover'))
  assert(!g.shotLog.length)
})

test('critical blood loss, shelter and blocked destinations rule out a pull', () => {
  const old = lane(0, '0.39.0')
  old.observe()
  old.p.blood = 37
  assess(old.b, old.u)
  assert.equal(old.u.aid?.patient, old.p)
  const { b, u, p, e, wall, observe } = lane()
  observe()
  p.blood = 37
  assert(!planRescue(b, u, p))
  assess(b, u)
  assert(!u.aid && !u.drag, 'nobody kneels in the open in front of a rifle')
  Object.assign(e, { x: 90, y: 5 })
  b.tick += 2 * hz
  perceive(b, u)
  assert(!u.mind.contacts.some((c) => c.visible))
  u.nextAid = 0
  assess(b, u)
  assert.equal((u as Unit).aid?.patient, p)
  assert(!u.drag)
  u.aid = undefined
  p.blood = 85
  p.y = 29
  assert(!planRescue(b, u, p))
  p.y = 34
  wall(false)
  assert(!planRescue(b, u, p))
})

test('an unknown casualty does not draw helpers and a claimed patient cannot be taken twice', () => {
  const { b, u, p, g, observe } = lane()
  observe()
  u.mind.witnessed.clear()
  u.squad.casualties.clear()
  assess(b, u)
  assert(!u.drag && !u.aid)
  u.mind.witnessed.add(p.s.id)
  u.nextAid = 0
  assess(b, u)
  assert.equal(p.draggedBy, u)
  g.medic = true
  assess(b, g)
  assert(!g.aid && !g.drag)
  assert.equal(p.draggedBy, u)
  // Include the casualty as well as the upright helper in line safety checks.
  Object.assign(g, { x: 19, y: 34 })
  assert(blockedPoint(b, g, { x: 43, y: 34 }, 1.2))
})

for (const cause of ['lost shelter', 'stun', 'blood loss'])
  test('an interrupted grip releases the patient and guard on ' + cause, () => {
    const { b, u, p, wall, step } = lane()
    while (!u.drag?.linked && b.time < 10) step()
    assert(u.drag?.linked)
    assert(u.mind.team.duty != null)
    if (cause === 'blood loss') {
      p.blood = 35
      vitals(b, p, 1 / hz)
      assert(p.dead)
    } else {
      if (cause === 'stun') u.stunnedUntil = b.time + 1
      else wall(false)
      u.nextThink = 0
      advanceDrag(b, u, 1 / hz)
    }
    assert(!p.draggedBy && !u.drag && !u.aid && u.mind.team.duty == null)
    assert(!p.evacuatedAt && !p.shelteredAt && u.kit)
    assert.equal(rescueMarks(b).at(-1)?.stage, 'Grip lost')
  })

test('v0.14 still provides ordinary first aid to an exposed casualty', () => {
  const { b, u, p, observe } = lane(0, '0.14.0')
  observe()
  assess(b, u)
  assert.equal(u.aid?.patient, p)
  assert(!p.draggedBy && !u.drag)
})

test('the rescue drill replays through lift, pressure, treatment and separate evacuation', () => {
  for (const rules of ['0.23.0', campaignRules] as const) {
    const b = new Battle(rescueDrill(), rules)
    const [u, p, g] = b.allies
    while (!b.outcome && !u.drag?.linked && b.time < 5) b.step()
    assert(occurred(b, u, 'rescue'))
    assert(!occurred(b, u, 'evacuation'))
    const lift = b.time
    const blood = p.blood
    const copy = resume(
      JSON.parse(JSON.stringify({ plan: b.plan, rules: b.rules, tick: b.tick, commands: b.orders })),
      false,
    )
    assert(copy.allies[0].drag?.rescue && copy.allies[0].drag.linked)
    while (!b.outcome && b.time < (rules === campaignRules ? 22 : 14) && !p.evacuatedAt) {
      b.step()
      copy.step()
      if (p.shelteredAt === b.time) {
        assert(p.blood < blood && p.bleeding > 0 && !p.compression)
        assert(!p.treatedAt && !u.evacuations)
      }
    }
    const shots = g.shotLog.filter(
      (s) => s.coverCall != null && s.tick / hz >= lift && s.tick / hz < p.shelteredAt!,
    )
    if (rules === '0.23.0') assert(shots.length > 0)
    else {
      const call = b.signals.find((c) => c.task === 'Rescue' && c.kind === 'Cover')!
      assert(g.shotLog.some((s) => s.coverCall === call.id && s.tick / hz < lift))
      // Covering fire has already put the enemy out of action, so the guard holds.
      assert(b.events.some((e) => /Red.*(Smoke deployed|Felt the wound)/.test(e.text) && e.time < lift))
      assert.equal(shots.length, 0)
    }
    assert(
      p.shelteredAt! < p.pressureAt! && p.pressureAt! < p.treatedAt! && p.treatedAt! < p.evacuatedAt!,
    )
    assert(occurred(b, u, 'evacuation'))
    assert.equal(u.evacuations, 1)
    assert.match(careHistory(p, b.units)[0], /Pulled to cover by Voss/)
    assert.deepEqual(rescueMarks(copy), rescueMarks(b))
    assert.deepEqual(copy.signals, b.signals)
    assert.deepEqual(copy.events, b.events)
    assert.deepEqual(
      copy.allies.map((v) => [v.x, v.y, v.shots, v.blood]),
      b.allies.map((v) => [v.x, v.y, v.shots, v.blood]),
    )
  }
})
test('a former patient crosses without a guard for his rescuer, but a broken route still stops him', () => {
  const { b, u, p, observe, wall } = lane()
  observe()
  u.trait = 'Cautious'
  u.social!.values.Empathy = 50
  u.stress = 25
  u.s.bonds = { [p.s.id]: 10 }
  b.plan.radio = ['Silent', 'Silent']
  const prior = planRescue(b, u, p)
  assert(prior?.rescue?.needsGuard)
  u.reflection!.ties = {
    discipline: 12,
    peers: { [p.s.id]: { name: p.s.name, day: 2, loyalty: 7, reason: 'He saved me at the mill' } },
  }
  const next = planRescue(b, u, p)
  assert(next?.rescue && !next.rescue.needsGuard)
  assert(!u.reflection!.events.some((e) => e.kind === 'Risked rescue'))
  u.pinned = true
  assert(!planRescue(b, u, p))
  u.pinned = false
  wall(false)
  assert(!planRescue(b, u, p))
  wall(true)
  assess(b, u)
  assert.equal(p.draggedBy, u)
  assert(!u.reflection!.events.some((e) => e.kind === 'Risked rescue'))
  advanceDrag(b, u, 1 / hz)
  assert(u.reflection!.events.some((e) => e.kind === 'Risked rescue' && e.peer === p.s.id))
  wall(false)
  u.nextThink = 0
  advanceDrag(b, u, 1 / hz)
  assert(!u.drag && !p.draggedBy)
})
