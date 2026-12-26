import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Paths, piece } from '../src/arena'
import { daylight } from '../src/environment'
import { campaignRules, last, type Rules } from '../src/model'
import { applyReadiness, defaults, rallyDrill, toPlan } from '../src/scenario'
import { Battle, hz, resume, type Unit } from '../src/sim'
import { fieldSpec } from '../src/terrain'
import { think } from '../src/tactics'
import { noticeCasualty, perceive } from '../src/perception'
import { decide, intention } from '../src/judgment'
import { journal } from '../src/psychology'
import { checkNerve, recover, takingRefuge } from '../src/human'
import { nearbySupport } from '../src/social'
import { rally } from '../src/rally'
import { occurred } from '../src/review'

function squad(side = 0, rules: Rules = campaignRules) {
  const setup = defaults(daylight)
  setup.map = 0
  for (const t of setup.teams) t.radio = 'Silent'
  const b = new Battle(toPlan(setup, true), rules)
  b.tick = hz * 5
  function wall(enabled: boolean) {
    b.environment!.boxes = b.boxes = enabled
      ? [{ ...piece({ x: 13, y: 35, shape: 'vertical' }), h: 3 }]
      : []
    b.environment!.changed()
    b.paths = new Paths(b.boxes)
  }
  wall(false)
  const [leader, mate, other, fourth] = b.units.filter((v) => v.side === side)
  for (const v of b.units) {
    Object.assign(v, { x: 92, y: 60, face: 0, goal: { x: 50, y: 35 }, post: undefined, moving: false })
  }
  Object.assign(leader, { x: 10, y: 35 })
  Object.assign(mate, { x: 16, y: 35 })
  function breakMorale(v = mate) {
    v.s.morale = 15
    v.stress = 63
    v.human.fear = 64
    v.lastThreat = b.time
    checkNerve(b, v)
    assert(takingRefuge(v))
    return v.human.response!
  }
  return { b, leader, mate, other, fourth, wall, breakMorale }
}

test('both commanders hold fire to rally a broken soldier, who still needs time to recover', () => {
  for (const side of [0, 1]) {
    const { b, leader, mate, breakMorale } = squad(side)
    const r = breakMorale(),
      natural = r.until
    b.update(leader)
    assert.equal(intention(b, leader).title, 'Rally ' + last(mate.s))
    assert.equal(r.until, natural)
    const due = leader.human.rally!.due
    while (b.time < due) {
      b.tick++
      b.update(leader)
    }
    assert.equal(leader.shots, 0)
    assert(occurred(b, mate, 'rally'))
    assert.equal(leader.human.rally, undefined)
    assert.equal(mate.human.steadied?.by, last(leader.s))
    assert(r.until < natural && r.until > b.time && takingRefuge(mate))
    assert(mate.human.fear < 64 && mate.stress < 63)
    b.tick = Math.ceil(r.until * hz)
    b.update(mate)
    assert(!takingRefuge(mate))
    assert.equal(mate.ralliedAt, b.time)
    assert.ok(b.events.some((e) => e.text.includes('Rallied by ' + last(leader.s))))
  }
})

test('a rally needs local contact and a free leader from start to finish', () => {
  const { b, leader, mate, wall, breakMorale, other } = squad()
  const r = breakMorale(),
    natural = r.until
  const check = () => {
    perceive(b, leader)
    rally(b, leader, true)
    return leader.human.rally
  }
  // Within a few steps a voice carries round the corner. Farther off he has to
  // see the man.
  mate.x = 19
  wall(true)
  assert.equal(check(), undefined)
  nearbySupport(b, leader)
  assert.equal(leader.human.concern, undefined)
  wall(false)
  mate.lift = 3.15
  assert.equal(check(), undefined)
  mate.lift = 0
  mate.x = 26
  assert.equal(check(), undefined)
  mate.x = 22
  leader.face = Math.PI
  assert.equal(check(), undefined)
  leader.face = 0
  leader.squad.ready = b.time + 1
  assert.equal(check(), undefined)
  b.tick += hz
  leader.mind.team.covering = 0
  assert.equal(check(), undefined)
  leader.mind.team.covering = undefined
  Object.assign(other, { x: 15, y: 36 })
  // A rattled man is no use to anybody. A calm friend would speak up.
  other.human.fear = 60
  rally(b, other, true)
  assert.equal(other.human.rally, undefined)
  assert(check())
  wall(true)
  b.tick++
  rally(b, leader, false)
  assert.equal(leader.human.rally, undefined)
  wall(false)
  b.tick += 2 * hz
  assert(check())
  leader.stunnedUntil = b.time + 2
  rally(b, leader, false)
  assert.equal(leader.human.rally, undefined)
  assert.equal(r.until, natural)
  b.tick = Math.ceil(natural * hz)
  b.update(mate)
  assert.ok(!b.events.some((e) => e.text.includes('Rallied by')))
})

function panic(b: Battle, v: Unit, kind: 'Frozen' | 'Panicking' | 'Fleeing' = 'Panicking') {
  v.human.response = { kind, at: b.time, until: b.time + 12, detail: 'Lost composure' }
  if (kind !== 'Fleeing') v.panickedUntil = v.human.response.until
  v.human.fear = 62
  return v.human.response
}

test('trust changes relief, both panic clocks agree, and a shorter episode never spreads twice', () => {
  function run(trust: number, kind: 'Frozen' | 'Panicking' | 'Fleeing') {
    const { b, leader, mate } = squad()
    const r = panic(b, mate, kind)
    mate.social!.trust[leader.s.id] = trust
    nearbySupport(b, leader)
    assert.equal(leader.human.concern?.event, 'Panic')
    const fear = leader.human.fear
    rally(b, leader, true)
    b.tick += hz
    rally(b, leader, false)
    const end = r.until
    assert.equal(mate.panickedUntil, kind === 'Fleeing' ? 0 : end)
    nearbySupport(b, leader)
    assert.equal(leader.human.fear, fear)
    assert.equal(leader.social!.events.filter((e) => e.kind === 'Caught panic').length, 1)
    b.tick += hz * 4
    rally(b, leader, true)
    assert.equal(leader.human.rally, undefined)
    assert.equal(r.until, end)
    return end
  }
  for (const kind of ['Frozen', 'Panicking', 'Fleeing'] as const) assert(run(90, kind) < run(10, kind))
})

for (const rules of ['0.43.0', campaignRules] as const)
  test(`v${rules} a leader helps one person at a time, and what he says after losing command`, () => {
    const { b, leader, mate, other } = squad(0, rules)
    Object.assign(other, { x: 14, y: 36 })
    panic(b, mate)
    panic(b, other).until -= 6
    other.panickedUntil -= 6
    rally(b, leader, true)
    assert.equal(leader.human.rally?.mate, mate.s.id)
    b.leader = other
    b.tick += hz
    rally(b, leader, false)
    assert.equal(leader.human.rally, undefined)
    // He used to need his rank to be heard. A calm friend no longer does.
    assert.equal(!!mate.human.steadied, rules === campaignRules)
    assert(!other.human.steadied)
  })

test('a visible close friend gets a guard even from a reserved soldier, with no invented target', () => {
  for (const side of [0, 1])
    for (const close of [true, false]) {
      const { b, leader, mate } = squad(side)
      leader.trait = 'Methodical'
      Object.assign(leader.social!.values, { Empathy: 40, Cooperation: 42 })
      leader.s.bonds = { [mate.s.id]: close ? 85 : 20 }
      mate.bleeding = 0.3
      think(b, leader)
      assert.equal(leader.mind.watch?.ally, close ? mate.s.id : undefined)
      if (close) assert.match(leader.mind.options[0].reason, /Close friend/)
      assert.equal(leader.target, undefined)
      assert.equal(leader.shots, 0)
      mate.bleeding = 0
      b.tick += hz
      think(b, leader)
      assert.equal(leader.mind.watch?.ally, undefined)
    }
})

test('an identified shooter threatening a close friend can draw fire away from a nearer threat', () => {
  for (const close of [true, false]) {
    const { b, leader, mate } = squad()
    leader.trait = 'Methodical'
    b.order = 'Hold'
    leader.social!.values.Empathy = 50
    leader.s.bonds = { [mate.s.id]: close ? 90 : 20 }
    const [near, far] = b.units.filter((v) => v.side !== leader.side)
    Object.assign(leader, { x: 20 })
    Object.assign(mate, { x: 22, y: 43, reload: 1 })
    Object.assign(near, { x: 33, y: 35, face: Math.PI, lastShot: b.time })
    Object.assign(far, { x: 35, y: 38, face: Math.atan2(5, -13), lastShot: b.time })
    perceive(b, leader)
    assert.equal(leader.target?.s.id, close ? far.s.id : near.s.id)
    assert.equal(leader.mind.contacts.filter((c) => c.visible).length, 2)
    assert.equal(leader.shots, 0)
  }
})

test('witnesses react to the same loss according to temperament, once and without learning the killer', () => {
  for (const trait of ['Cautious', 'Assertive', 'Watchful', 'Methodical', 'Protective'] as const) {
    const { b, leader, mate, wall } = squad()
    leader.trait = trait
    leader.s.bonds = { [mate.s.id]: 10 }
    mate.down = mate.dead = true
    mate.pronounced = { by: 99, at: b.time - 1 }
    mate.attacker = b.units.find((v) => v.side !== leader.side)
    wall(true)
    noticeCasualty(b, leader, mate)
    assert.equal(leader.human.losses, undefined)
    wall(false)
    noticeCasualty(b, leader, mate)
    noticeCasualty(b, leader, mate)
    const concern = leader.human.concern
    assert.equal(concern?.event, 'Loss')
    assert(occurred(b, leader, 'reaction'))
    assert.equal(leader.human.response, undefined)
    assert.equal(journal(leader).filter((e) => e.title === 'Squadmate killed').length, 1)
    assert(!leader.target && !leader.mind.contacts.length)
    decide(b, leader, true)
    const advance = leader.mind.options.find((o) => o.title === 'Advance')!
    assert.equal(
      advance.factors['Squadmate killed'],
      trait === 'Assertive' ? undefined : trait === 'Cautious' ? -18 : -9,
    )
    b.tick = Math.ceil(concern!.until * hz)
    recover(b, leader, 1 / hz)
    assert.equal(leader.human.concern, undefined)
  }
})

test('v0.13 keeps its original decisions and has no active rallies or reactions to a broken friend', () => {
  const { b, leader, breakMorale, mate } = squad(0, '0.13.0')
  breakMorale()
  b.update(leader)
  assert.equal(leader.human.rally, undefined)
  assert.equal(leader.human.concern, undefined)
  assert.equal(leader.mind.watch?.ally, undefined)
  assert.equal(
    leader.social!.events.some((e) => e.kind === 'Caught panic'),
    false,
  )
  assert(!mate.human.steadied)
})

test('the Playground rally drill replays a real breakdown, the call and the return to duty', () => {
  const s = rallyDrill(),
    plan = toPlan(s, true)
  applyReadiness(s, plan)
  plan.field = fieldSpec(s.seed, s.map, 4, false, 0, s.simulation)
  const b = new Battle(plan, s.simulation)
  const state = (battle: Battle) =>
    battle.units.map((u) => [u.human, u.social, u.mind.options, u.state, u.shots])
  while (!b.outcome && b.time < 35 && !b.leader?.human.rally) b.step()
  assert.equal(b.leader?.human.rally?.mate, b.allies[1].s.id)
  assert(occurred(b, b.leader!, 'rally'))
  const restored = resume(
    JSON.parse(JSON.stringify({ plan, rules: b.rules, tick: b.tick, commands: b.orders })),
    false,
  )
  assert.deepEqual(state(restored), state(b))
  while (!b.outcome && b.time < 30) {
    b.step()
    restored.step()
  }
  assert(b.events.some((e) => e.text.includes('Rallied by Voss')))
  assert.deepEqual(restored.events, b.events)
  assert.deepEqual(state(restored), state(b))
})
