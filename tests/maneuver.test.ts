import { test } from 'node:test'
import assert from 'node:assert/strict'
import { distance, Paths, type Box } from '../src/arena'
import { daylight } from '../src/environment'
import { campaignRules, type Rules } from '../src/model'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz } from '../src/sim'
import { currentContact, perceive } from '../src/perception'
import { decide } from '../src/judgment'
import { spacedStep } from '../src/spacing'
import { updateTeam } from '../src/team'
import { participant } from '../src/cooperation'
import { planManeuver } from '../src/maneuver'
import { followUp, lastSighting } from '../src/suppression'

function fixture(side = 0, rules: Rules = campaignRules) {
  const setup = defaults(daylight)
  setup.map = 0
  for (const s of setup.teams) {
    s.roster.length = 3
    s.order = 'Balanced'
    s.radio = 'Full'
  }
  const b = new Battle(toPlan(setup, true), rules)
  function terrain(...boxes: Box[]) {
    b.environment!.boxes = b.boxes = boxes
    b.paths = new Paths(boxes)
    b.environment!.changed()
  }
  terrain()
  const [guard, mover, watch] = b.units.filter((u) => u.side === side)
  const [enemy, ...others] = b.units.filter((u) => u.side !== side)
  for (const v of others) v.reserve = true
  for (const [v, x, y] of [
    [guard, 14, 30],
    [mover, 14, 35],
    [watch, 10, 39],
    [enemy, 32, 30],
  ] as const) {
    Object.assign(v, {
      x,
      y: side ? 60 - y : y,
      post: undefined,
      advancing: false,
      moving: false,
      face: 0,
      goal: { x: 50, y: side ? 60 - y : y },
      nextCall: Infinity,
    })
  }
  guard.s.role = 'Guard'
  guard.trait = 'Protective'
  mover.s.role = 'Mover'
  mover.trait = 'Assertive'
  watch.s.role = 'Guard'
  b.tick = hz
  perceive(b, guard)
  perceive(b, mover)
  b.tick += hz
  perceive(b, guard)
  perceive(b, mover)
  assert.equal(guard.target?.s.id, enemy.s.id)
  assert.equal(mover.target?.s.id, enemy.s.id)
  function offer() {
    b.fire(guard, enemy)
    const call = b.signals.at(-1)!
    assert.equal(call.kind, 'Cover')
    assert.equal(call.recipients[0].to, mover.s.id)
    return call
  }
  return { b, guard, mover, watch, enemy, others, offer, terrain }
}

function agreed(side = 0) {
  const f = fixture(side)
  const { b, mover, guard, offer } = f
  const call = offer()
  const receipt = call.recipients[0]
  assert.equal(call.fire?.rounds, 1)
  assert.equal(mover.mind.team.support, undefined)
  b.tick = Math.ceil(receipt.expected * hz)
  perceive(b, mover)
  decide(b, mover, true)
  assert.equal(receipt.result, 'Moving', receipt.reason)
  assert.equal(receipt.replyAt, undefined)
  assert.equal(guard.mind.team.covering, call.id)
  assert.equal(mover.mind.team.support, call.id)
  return { ...f, call, receipt }
}

test('both squads agree a separated firing angle, announce it and finish the bound', () => {
  for (const side of [0, 1]) {
    const { b, guard, mover, watch, call, receipt } = agreed(side)
    const stop = receipt.destination!
    assert.equal(stop.flank, side ? 'Left' : 'Right')
    assert.ok((stop.point.y - mover.y) * (side ? -1 : 1) > 1.9)
    assert.deepEqual(call.notified, [watch.s.id])
    assert.equal(watch.mind.team.routes.length, 0)
    b.tick += Math.ceil(hz * 0.6)
    perceive(b, watch)
    perceive(b, guard)
    assert.equal(receipt.replyAt, b.time)
    assert.deepEqual(watch.mind.team.routes[0].stop, stop.point)
    assert.equal(watch.mind.team.routes[0].flank, stop.flank)
    const anchor = { x: guard.x, y: guard.y }
    while (!receipt.stopped && b.time < call.until) {
      b.tick++
      b.update(guard)
      b.update(mover)
      updateTeam(b, guard)
      updateTeam(b, mover)
    }
    assert.equal(receipt.stopReason, 'Arrived')
    assert.ok(distance(mover, stop.point) < 0.2)
    assert.equal(distance(guard, anchor), 0)
    assert.ok(guard.shotLog.some((s) => s.coverCall === call.id && s.tick / hz > receipt.arrived!))
    assert.ok(receipt.activeDistance! > 1)
    assert.equal(mover.mind.team.returnTo?.mate, guard.s.id)
    b.tick += hz
    perceive(b, guard)
    assert.equal(call.endReason, 'Teammate ready')
    b.tick = Math.ceil(call.until * hz)
    updateTeam(b, watch)
    assert.equal(watch.mind.team.routes.length, 0)
  }
})

test('only a confirmed crossing permits two real rounds at a recent personal sighting', () => {
  const { b, guard, mover, enemy, call, terrain } = agreed()
  const contact = currentContact(guard)!
  const mark = { x: contact.x, y: contact.y }
  // Losing sight before hearing the mover is not permission to keep firing.
  perceive(b, guard)
  enemy.y = 56
  b.tick += 2
  perceive(b, guard)
  assert.equal(contact.visible, false)
  assert.equal(lastSighting(b, guard), undefined)
  b.tick += Math.ceil(0.4 * hz)
  perceive(b, guard)
  assert.ok(call.recipients[0].replyAt)
  assert.equal(guard.target, undefined)
  assert.equal(lastSighting(b, guard)?.y, mark.y)
  const before = guard.mag
  const spot = { x: mover.x, y: mover.y }
  Object.assign(mover, { x: 22, y: 30 })
  assert.equal(lastSighting(b, guard), undefined)
  Object.assign(mover, spot)
  terrain({ kind: 'stone', x: 18, y: 28, w: 1, d: 4, h: 3 })
  assert.equal(lastSighting(b, guard), undefined)
  terrain()
  for (const source of ['Radio', 'Sound'] as const) {
    contact.source = source
    assert.equal(lastSighting(b, guard), undefined)
  }
  contact.source = 'Sight'
  guard.nextThink = Infinity
  b.update(guard)
  const round = b.rounds.at(-1)!
  assert.equal(round.intended, undefined)
  assert.equal(round.shot.target, 'Last sighting')
  assert.equal(round.shot.coverCall, call.id)
  assert.equal(round.shot.aim.x, mark.x)
  assert.equal(round.shot.aim.y, mark.y)
  assert.equal(guard.mag, before - 1)
  b.tick += Math.ceil(0.25 * hz)
  b.update(guard)
  assert.equal(call.fire!.area, 2)
  assert.equal(guard.mag, before - 2)
  b.tick += Math.ceil(0.25 * hz)
  assert.equal(lastSighting(b, guard), undefined)
  // Move an opponent near the physical trajectory. Only a real near pass
  // should produce stress, with no need for an assigned victim.
  enemy.x = guard.x + 12
  enemy.y = round.y + (round.vy / round.vx) * (enemy.x - round.x) + 0.95
  const initial = enemy.stress
  b.fly(round)
  assert.ok(round.shot.closePasses.some((p) => p.name === b.name(enemy)))
  assert.ok(enemy.stress > initial)
  assert.ok(enemy.duckUntil > b.time)
})

test('a guard respects cadence, ammunition, heat, loss of focus and fire discipline', () => {
  const { b, guard, enemy, call } = agreed()
  assert.equal(followUp(b, guard), false)
  b.tick += Math.ceil(0.65 * hz)
  perceive(b, guard)
  assert.ok(followUp(b, guard))
  guard.heat = 0.95
  assert.equal(followUp(b, guard), false)
  guard.heat = 0
  const ammo = guard.inserted!.rounds
  guard.inserted!.rounds = 1
  assert.equal(followUp(b, guard), false)
  guard.inserted!.rounds = ammo
  enemy.x = 95
  b.tick++
  perceive(b, guard)
  assert.ok(lastSighting(b, guard))
  guard.trait = 'Cautious'
  assert.equal(lastSighting(b, guard), undefined)
  guard.trait = 'Watchful'
  guard.s.gun = 2
  assert.equal(lastSighting(b, guard), undefined)
  guard.s.gun = 1
  guard.pinned = true
  assert.equal(lastSighting(b, guard), undefined)
  guard.pinned = false
  call.fire!.rounds = call.fire!.budget
  assert.equal(lastSighting(b, guard), undefined)
  call.fire!.rounds = 1
  b.tick += Math.ceil(1.1 * hz)
  assert.equal(lastSighting(b, guard), undefined)
})

test('personality changes the division of labour and tolerance for open ground', () => {
  const { b, guard, mover, watch, offer } = fixture()
  const call = offer()
  const bold = planManeuver(b, mover, call)!
  mover.trait = 'Cautious'
  const careful = planManeuver(b, mover, call)
  assert.ok(bold.flank)
  assert.ok(!careful || (careful.length <= 3.5 && careful.length < bold.length))
  guard.social = undefined
  watch.s.role = mover.s.role = undefined
  watch.trait = 'Assertive'
  mover.trait = 'Protective'
  mover.s.gun = watch.s.gun = 0
  Object.assign(watch, { x: mover.x, y: 25 })
  const c = currentContact(guard)!
  assert.equal(participant(b, guard, c, true)?.mate.s.id, mover.s.id)
  assert.equal(participant(b, guard, c, false)?.mate.s.id, watch.s.id)
  mover.s.role = 'Mover'
  assert.equal(participant(b, guard, c, false)?.mate.s.id, mover.s.id)
})

test('routes avoid reserved flanks and firing lanes, and stay direct under urgency', () => {
  const { b, mover, guard, watch, offer } = fixture()
  const call = offer()
  const first = planManeuver(b, mover, call)!
  assert.ok(first.flank)
  mover.mind.team.routes.push({
    origin: call.origin,
    sector: call.point,
    stop: first.point,
    until: call.until,
    from: watch.s.id,
    flank: first.flank,
  })
  const second = planManeuver(b, mover, call)
  assert.ok(!second || (second.flank !== first.flank && distance(first.point, second.point) >= 2.5))
  mover.mind.team.routes = []
  b.progress[1] = 3
  const urgent = planManeuver(b, mover, call)!
  assert.equal(urgent.flank, undefined)
  assert.ok(distance(urgent.point, mover.goal) < distance(mover, mover.goal))
  Object.assign(mover, { x: guard.x + 3, y: guard.y })
  assert.equal(planManeuver(b, mover, call), undefined)
})

test('crossed offers resolve to one guard and one mover', () => {
  const { b, guard, mover, offer, enemy } = fixture()
  const call = offer()
  b.fire(mover, enemy)
  const other = b.signals.at(-1)!
  assert.notEqual(other.id, call.id)
  assert.equal(other.recipients[0].to, guard.s.id)
  b.tick += hz
  for (const u of [guard, mover]) {
    perceive(b, u)
    decide(b, u, true)
  }
  assert.equal(guard.mind.team.covering, call.id)
  assert.equal(guard.mind.team.support, undefined)
  assert.equal(mover.mind.team.support, call.id)
  assert.equal(mover.mind.team.covering, undefined)
  assert.equal(other.endReason, 'Taking the moving role')
})

test('orders, pressure and delayed recalls interrupt even an agreed flank', () => {
  for (const why of ['Hold orders', 'Incoming fire', 'Support withdrawn']) {
    const { b, mover, guard, receipt, call } = agreed()
    if (why === 'Hold orders') b.order = 'Hold'
    else if (why === 'Incoming fire') mover.lastThreat = b.time
    else {
      guard.jam = 1
      updateTeam(b, guard)
      assert.equal(mover.mind.team.support, call.id)
      b.tick += hz
      perceive(b, mover)
    }
    updateTeam(b, mover)
    assert.equal(receipt.stopReason, why)
    assert.equal(mover.mind.team.leg, undefined)
    assert.equal(mover.advancing, false)
    assert.equal(receipt.completedAt, undefined)
  }
})

test('radio limits, pair tactics and legacy replays stay outside squad fire missions', () => {
  for (const option of ['Pairs', 'Reports', 'Silent', '0.11.1'] as const) {
    const { b, guard, enemy } = fixture(0, option === '0.11.1' ? option : campaignRules)
    if (option === 'Pairs') b.plan.coordination = ['Pairs', 'Squad']
    else if (option !== '0.11.1') b.plan.radio = [option, 'Full']
    b.fire(guard, enemy)
    assert.equal(b.signals.length, option === 'Reports' || option === 'Silent' ? 0 : 1)
    assert.equal(b.signals[0]?.fire, undefined)
    assert.equal(guard.shotLog[0].coverCall, undefined)
  }
})

test('a third soldier watches for a visible threat near the announced flank only after receiving the plan', () => {
  const { b, watch, others, call, receipt } = agreed()
  const [interceptor] = others
  const stop = receipt.destination!.point
  Object.assign(interceptor, { reserve: false, x: stop.x + 4, y: stop.y + 2 })
  watch.trait = 'Watchful'
  const concern = () =>
    watch.mind.contacts.find((c) => c.id === interceptor.s.id)?.reasons['Threat to flanking teammate']
  perceive(b, watch)
  assert.equal(concern(), undefined)
  b.tick += hz
  perceive(b, watch)
  assert.equal(concern(), 18)
  assert.equal(watch.target?.s.id, interceptor.s.id)
  watch.trait = 'Methodical'
  perceive(b, watch)
  assert.equal(concern(), 10)
  b.tick = Math.ceil(call.until * hz)
  updateTeam(b, watch)
  perceive(b, watch)
  assert.equal(concern(), undefined)
})

test('a cover offer can guide movement without providing a target or exposing enemy movement', () => {
  const { b, guard, mover, offer, enemy } = fixture()
  mover.mind.contacts = []
  mover.target = undefined
  mover.mind.primary = 0
  mover.face = Math.PI
  const call = offer()
  enemy.y = 57
  b.tick += hz
  perceive(b, mover)
  decide(b, mover, true)
  const c = currentContact(mover)!
  assert.equal(c.source, 'Radio')
  assert.equal(c.id, undefined)
  assert.equal(c.y, call.point.y)
  assert.equal(mover.target, undefined)
  assert.equal(mover.mind.team.support, call.id)
  assert.equal(lastSighting(b, mover), undefined)
  b.update(mover)
  assert.equal(mover.shots, 0)
  assert.equal(guard.shots, 1)
})

test('a guard can cover another sighted opponent in the same sector and must release on a distant switch', () => {
  const { b, guard, enemy, call, others } = agreed()
  const original = call.track
  const [alternate] = others
  enemy.x = 96
  Object.assign(alternate, { reserve: false, x: 30, y: 31 })
  b.tick++
  perceive(b, guard)
  updateTeam(b, guard)
  assert.equal(guard.target?.s.id, alternate.s.id)
  assert.equal(guard.mind.team.covering, call.id)
  assert.notEqual(call.fire!.focus, original)
  assert.equal(call.track, original)
  alternate.x = 95
  b.tick++
  perceive(b, guard)
  assert.equal(lastSighting(b, guard), undefined)
  Object.assign(enemy, { x: 19, y: 22 })
  b.tick += hz
  perceive(b, guard)
  perceive(b, guard)
  updateTeam(b, guard)
  assert.equal(call.endReason, 'Changed focus')
  assert.equal(guard.mind.team.covering, undefined)
})

test('a third soldier yields before entering an announced fire lane but can escape it', () => {
  const { b, watch, call } = agreed()
  b.tick += hz
  perceive(b, watch)
  Object.assign(watch, { x: 22, y: 32.1 })
  const next = () => spacedStep(b, watch, { x: 22, y: 20 }, watch.y - 20, 0.1)
  assert.equal(next(), undefined)
  watch.lastThreat = b.time
  assert.ok(next())
  watch.lastThreat = -10
  watch.y = 31
  assert.ok(next())
  watch.y = 32.1
  b.tick = Math.ceil(call.until * hz)
  assert.ok(next())
})

test('the guard ends a mission on learning the mover went down', () => {
  const { b, guard, mover, call } = agreed()
  b.tick += Math.ceil(hz * 0.65)
  perceive(b, guard)
  mover.down = true
  assert.ok(followUp(b, guard))
  guard.squad.casualties.set(mover.s.id, b.time)
  assert.equal(followUp(b, guard), false)
  updateTeam(b, guard)
  assert.equal(call.endReason, 'Teammate down')
})

test('gunner burst completion cannot bypass a squad crossing confirmation or spend two fire budgets', () => {
  const { b, guard, enemy, offer } = fixture()
  guard.s.gun = 3
  const call = offer()
  assert.equal(call.fire?.rounds, 1)
  // A real RPK burst has rounds remaining when the target disappears.
  guard.burst = 6
  assert.ok(guard.burstHeight)
  enemy.x = 95
  b.tick++
  perceive(b, guard)
  assert.equal(guard.target, undefined)
  assert.equal(guard.suppression, undefined)
  guard.nextThink = Infinity
  const rounds = guard.mag
  for (let i = 0; i < hz / 2; i++) {
    b.tick++
    b.update(guard)
  }
  assert.equal(guard.mag, rounds)
  assert.equal(call.fire?.area, 0)
  assert.equal(guard.shots, 1)
})

test('an assault mover and marksman guard resolve crossed offers even when their temperaments match', () => {
  const { b, guard, mover, watch, offer, enemy } = fixture()
  watch.reserve = true
  guard.s.gun = 2
  mover.s.gun = 1
  guard.trait = mover.trait = 'Methodical'
  guard.s.role = mover.s.role = 'Flexible'
  // The assault soldier sends first. Weapon duties should break the tie
  // before the radios resort to their deterministic dispatch ordering.
  b.fire(mover, enemy)
  const first = b.signals.at(-1)!
  const second = offer()
  b.tick += hz
  for (const u of [guard, mover]) {
    perceive(b, u)
    decide(b, u, true)
  }
  assert.equal(first.endReason, 'Taking the moving role')
  assert.equal(guard.mind.team.covering, second.id)
  assert.equal(mover.mind.team.support, second.id)
  assert.equal(mover.mind.options[0].title, 'Advance')
})
