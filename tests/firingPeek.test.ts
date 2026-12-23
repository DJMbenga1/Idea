import test from 'node:test'
import assert from 'node:assert/strict'
import { Paths, distance, type Box } from '../src/arena'
import { daylight } from '../src/environment'
import { intention } from '../src/judgment'
import { campaignRules, type Rules } from '../src/model'
import { currentContact, perceive, maintain } from '../src/perception'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { transmit, updateTeam } from '../src/team'
import { protects } from '../src/cover'
import { takeFire } from '../src/firePressure'
import { updatePeek } from '../src/firingPeek'
import { fieldEvent, firingPeekEvent, occurred } from '../src/review'
import { lastSighting } from '../src/suppression'

// Give both soldiers a personal sighting, then introduce the obstacles.
// Hold the enemy still and run the two allies, including movement, stance,
// perception, radio delays and live shot creation, without resolving impacts.
function lane(side = 0, corner = false, rules: Rules = campaignRules) {
  const s = defaults(daylight)
  s.map = 0
  for (const t of s.teams) {
    t.roster.length = 2
    t.radio = 'Full'
    t.order = 'Balanced'
  }
  const b = new Battle(toPlan(s, true), rules)
  b.tick = 5 * hz
  const dir = side ? -1 : 1
  const [guard, mover] = b.units.filter((v) => v.side === side)
  const [enemy, other] = b.units.filter((v) => v.side !== side)
  other.reserve = true
  const x = 50,
    face = side ? Math.PI : 0
  const box: Box = {
    x: x + (side ? -2 : 1),
    y: corner ? 29.8 : 28,
    w: 1,
    d: 4,
    h: corner ? 2.3 : 1.27,
    kind: 'stone',
  }
  const next: Box = { x: x + (side ? -7 : 6), y: 33, w: 1, d: 4.0, h: 1.12, kind: 'wood' }
  const start: Box = { x: x + (side ? -2 : 1), y: 33.2, w: 1, d: 1.45, h: 1.12, kind: 'stone' }
  function terrain(...boxes: Box[]) {
    Object.assign(b.environment!, { site: 1, banks: [], boxes })
    b.paths = new Paths(boxes)
    b.boxes = boxes
    b.environment!.changed()
  }
  terrain()
  const set = (v: typeof guard, y: number, role: 'Mover' | 'Guard', trait: typeof guard.trait) => {
    Object.assign(v, {
      x,
      y,
      face,
      goal: { x: x + dir * 25, y },
      trait,
      post: undefined,
      nextCall: Infinity,
      advancing: false,
      moving: false,
      nextThink: 0,
    })
    v.s.role = role
  }
  set(guard, 30, 'Guard', 'Protective')
  set(mover, 35, 'Mover', 'Assertive')
  Object.assign(enemy, { x: x + dir * 21, y: 30, post: undefined, face: face + Math.PI })
  for (const v of [guard, mover]) perceive(b, v)
  b.tick += hz
  for (const v of [guard, mover]) perceive(b, v)
  const hide = (v: typeof guard, wall: Box) => {
    v.cover = { x: v.x, y: v.y }
    v.mind.coverGoal = v.goal
    v.mind.shelter = wall
    v.mind.coverKind = 'stone wall'
    v.mind.settledAt = b.time - 1
    v.leaveAt = b.time + 8
  }
  hide(guard, box)
  hide(mover, start)
  guard.stance = 'Prone'
  terrain(box, start, next)
  b.tick++
  maintain(b, guard)
  const tick = () => {
    b.tick++
    b.update(guard)
    if (b.signals.some((s) => s.kind === 'Cover')) b.update(mover)
    updateTeam(b, guard)
    updateTeam(b, mover)
  }
  return { b, guard, mover, enemy, tick, terrain, box, start, next }
}
for (const corner of [false, true])
  for (const side of [0, 1]) {
    test(`side ${side} fires ${corner ? 'around' : 'over'} cover during a teammate’s bound and gets back down`, () => {
      const { b, guard: g, mover, enemy, tick, box, start, next } = lane(side, corner)
      const home = g.cover!
      assert(protects(b, box, g, enemy))
      assert(protects(b, start, mover, enemy))
      assert(!g.target)
      tick()
      assert.equal(firingPeekEvent(b), g)
      assert.equal(occurred(b, g, 'peek'), true)
      assert.equal(intention(b, g).title, corner ? 'Peek around cover' : 'Peek over cover')
      const peek = g.mind.firingPeek!
      assert.equal(!!peek.edge, corner)
      let during = 0
      while (b.time < 11) {
        tick()
        assert.equal(g.cover, home)
        if (g.lastShot !== b.time) continue
        assert(!g.moving && !peek.back)
        assert.equal(g.target, enemy)
        assert.equal(g.stance, 'Standing')
        assert(distance(g, peek.edge ?? home) < 0.2)
        const shot = g.shotLog.at(-1)!
        assert(shot.coverCall != null)
        if (mover.moving && mover.mind.team.support === shot.coverCall) {
          assert.match(intention(b, g).title, /^Cover /)
          during++
        }
      }
      assert(during >= 2)
      const call = b.signals.find((s) => s.kind === 'Cover' && s.from === g.s.id)!
      const r = call.recipients[0]
      assert(call.fire && call.fire.rounds <= call.fire.budget)
      assert(r.completedAt && r.replyAt && r.completedAt > r.replyAt)
      assert((r.activeDistance ?? 0) > 1)
      assert.equal(r.stopReason, 'Arrived')
      assert.equal(mover.mind.shelter, next)
      assert(mover.cover && distance(mover.cover, mover) < 0.2 && protects(b, next, mover, enemy))
      const relief = b.signals.find((c) => c.returnedFor === call.id)
      if (relief) assert.equal(relief.from, mover.s.id)
      else assert.equal(mover.mind.team.returnTo?.call, call.id)
      assert(peek.back && distance(home, g) < 0.2)
      assert.equal(g.stance, 'Prone')
    })
  }

test('a shot at the corner aborts the peek and brings the guard back behind the wall', () => {
  const { b, guard: g, tick } = lane(0, true)
  const home = g.cover!
  while (b.time < 6.9) tick()
  assert(distance(home, g) > 0.5)
  g.lastThreat = b.time
  takeFire(b, g, Math.PI, 'Incoming fire')
  for (let i = 0; i < hz; i++) tick()
  assert.equal(g.shots, 0)
  assert(distance(home, g) < 0.2)
  assert.equal(g.stance, 'Prone')
  assert.equal(g.cover, home)
  assert(!b.signals.some((c) => c.kind === 'Cover'))
})

test('a remembered sighting permits a look but no shot at a hidden enemy or through a teammate', () => {
  for (const hidden of [true, false]) {
    const { b, guard: g, mover, tick, terrain, box } = lane()
    tick()
    assert(g.mind.firingPeek)
    if (hidden) terrain(box, { ...box, x: 61, y: 16, d: 35, h: 3 })
    else Object.assign(mover, { x: 58, y: 30 })
    while (b.time < 8.1) tick()
    assert.equal(g.shots, 0, hidden ? 'occluded' : 'friendly in lane')
    assert(!b.signals.some((c) => c.kind === 'Cover'))
  }
})

test('caution limits exposure and a protective guard holds longer for a teammate', () => {
  function duration(trait: ReturnType<typeof lane>['guard']['trait'], helping = false) {
    const { b, guard: g } = lane()
    g.trait = trait
    if (helping) g.mind.team.returnTo = { mate: 1, call: 0, until: b.time + 3 }
    const p = updatePeek(b, g)!
    return p.until - p.since
  }
  assert(duration('Cautious') < duration('Methodical'))
  assert(duration('Watchful') < duration('Assertive'))
  assert(duration('Protective', true) > duration('Protective'))
  assert(duration('Protective', true) > duration('Cautious', true))
})

test('a corner requires a free path, a fresh personal sighting, a ready weapon and a lull', () => {
  for (const why of ['blocked', 'stale', 'reload', 'pinned', 'reported', 'pressure', 'demolished']) {
    const { b, guard: g, mover, terrain } = lane(0, true)
    const c = currentContact(g)!
    if (why === 'blocked') Object.assign(mover, { x: 50, y: 29.2 })
    if (why === 'stale') c.at -= 5
    if (why === 'reported') c.source = 'Sound'
    if (why === 'reload') g.reload = 2
    if (why === 'pinned') g.pinned = true
    if (why === 'pressure') takeFire(b, g, Math.PI, 'Incoming fire')
    if (why === 'demolished') terrain()
    assert(!updatePeek(b, g), why)
  }
  const { guard, tick } = lane(0, true, '0.26.0')
  tick()
  assert(!guard.mind.firingPeek)
})

test('a request heard on the way to the corner gets an answer only after the first safe shot', () => {
  const { b, guard: g, mover, tick } = lane(0, true)
  const request = transmit(b, mover, currentContact(mover)!, 'Request', [g], 'Move')!
  mover.mind.team.requesting = request.id
  while (b.time < 8 && !g.shots) {
    assert.equal(request.response, undefined)
    tick()
  }
  assert(request.response != null, request.recipients[0].reason)
  const call = b.signals[request.response]
  assert.equal(call.request, request.id)
  assert.equal(call.from, g.s.id)
  assert.equal(call.sent, g.lastShot)
  assert.equal(call.fire?.rounds, 1)
  assert(!g.moving)
})

test('a late reply allows a brief pair at the last sighting, never tracking the hidden soldier', () => {
  const { b, guard: g, enemy, tick, terrain, box, start, next } = lane()
  while (!g.shots && b.time < 8) tick()
  const call = b.signals[g.mind.team.covering!]
  const c = currentContact(g)!
  const mark = { x: c.x, y: c.y }
  terrain(box, start, next, { ...box, x: 69, y: 26, d: 10, h: 2.4 })
  enemy.y = 32
  while (b.time < call.sent + 1.5 && call.recipients[0].replyAt == null) {
    assert.equal(lastSighting(b, g), undefined)
    tick()
  }
  assert(call.recipients[0].replyAt)
  while (b.time < call.sent + 2) tick()
  assert.equal(call.fire?.area, 2)
  const pair = g.shotLog.filter((s) => s.target === 'Last sighting')
  assert.equal(pair.length, 2)
  for (const shot of pair) {
    assert(shot.tick / hz >= call.recipients[0].replyAt)
    assert.equal(shot.coverCall, call.id)
    assert(distance(shot.aim, mark) < 0.001)
  }
  assert(!lastSighting(b, g))
})

test('the field-wide firing peek stop reproduces the same decision and follow-through on replay', () => {
  const s = defaults(daylight)
  s.map = 0
  const b = new Battle(toPlan(s, true), campaignRules)
  while (!b.outcome && b.time < 30 && !firingPeekEvent(b)) b.step()
  const actor = firingPeekEvent(b)
  assert(actor && fieldEvent('firing peek') && occurred(b, b.units.at(-1)!, 'firing peek'))
  const copy = resume(
    JSON.parse(JSON.stringify({ plan: b.plan, commands: b.orders, tick: b.tick - 1, rules: b.rules })),
    false,
  )
  assert(!firingPeekEvent(copy))
  copy.step()
  assert.equal(firingPeekEvent(copy)?.s.id, actor.s.id)
  for (let i = 0; i < 4 * hz; i++) {
    b.step()
    copy.step()
  }
  const snapshot = (sim: Battle) =>
    sim.units.map((u) => [u.x, u.y, u.cover, u.stance, u.shots, u.mind.firingPeek])
  assert.deepEqual(snapshot(copy), snapshot(b))
  assert.deepEqual(copy.signals, b.signals)
  assert.deepEqual(copy.events, b.events)
})

test('a destroyed stop cannot become the mover’s shelter', () => {
  const { b, guard, mover, tick, terrain, box, start, next } = lane()
  while (b.time < 9 && mover.mind.team.support == null) tick()
  const call = b.signals[guard.mind.team.covering!]
  const receipt = call.recipients[0]
  assert(receipt.destination?.sheltered && mover.mind.team.support === call.id)
  terrain(box, start)
  while (b.time < 11 && receipt.stopped == null) tick()
  assert.equal(receipt.stopReason, 'Arrived')
  assert.notEqual(mover.mind.shelter, next)
  assert(!mover.cover)
})

test('Lesna Depot guards suppress the last sighting while the named partner crosses to shelter', () => {
  const setup = defaults(daylight)
  setup.map = 1
  setup.seed = 42979
  const b = new Battle(toPlan(setup, true), campaignRules)
  const fired: number[] = []
  while (!b.outcome && b.time < 20) {
    b.step()
    for (const guard of b.units) {
      if (guard.lastShot !== b.time || !guard.mind.firingPeek) continue
      const shot = guard.shotLog.at(-1)!
      if (shot.coverCall == null || shot.target !== 'Last sighting') continue
      const call = b.signals[shot.coverCall]
      const mover = b.units.find((v) => v.side === guard.side && v.s.id === call.recipients[0].to)!
      if (!mover.moving || mover.mind.team.support !== call.id) continue
      assert(!guard.moving && !guard.target)
      assert.equal(call.task, 'Move')
      assert(call.recipients[0].replyAt! <= b.time)
      fired.push(call.id)
    }
  }
  assert.equal(fired.length, 2)
  assert.equal(fired[0], fired[1])
  const call = b.signals[fired[0]]
  assert(call.recipients[0].destination?.sheltered)
  assert.equal(call.recipients[0].stopReason, 'Arrived')
  assert.equal(call.endReason, 'Teammate ready')
  const guard = b.units.find((v) => v.s.id === call.from)!
  const pair = guard.shotLog.filter((s) => s.coverCall === call.id && s.target === 'Last sighting')
  assert(pair.some((s) => s.closePasses.length > 0))
})
