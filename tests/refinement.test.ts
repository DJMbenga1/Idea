import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Paths, clear, distance, type Box } from '../src/arena'
import { Battle, hz, resume } from '../src/sim'
import { defaults, traits, toPlan } from '../src/scenario'
import { perceive, maintain, currentContact, type Option } from '../src/perception'
import { hear, think } from '../src/tactics'
import { shelter } from '../src/cover'
import { assess, treat } from '../src/care'
import { searchPoint, relevance, rememberArea } from '../src/memory'
import { reaction, reconsider, recordResponse, strain } from '../src/psychology'
import { lookAt } from '../src/judgment'

function scene() {
  const setup = defaults()
  setup.map = 0
  setup.teams[0].roster.length = 2
  setup.teams[1].roster.length = 1
  const b = new Battle(toPlan(setup))
  b.boxes = []
  b.paths = new Paths(b.boxes)
  const [u, mate, v] = b.units
  Object.assign(u, { x: 14, y: 32 })
  Object.assign(mate, { x: 10, y: 47 })
  Object.assign(v, { x: 29, y: 32 })
  b.tick = hz
  return { b, u, mate, v }
}
const wall: Box = { kind: 'house', x: 19, y: 20, w: 2, d: 30, h: 4 }
const low: Box = { kind: 'stone', x: 18, y: 29, w: 1, d: 6, h: 1.04, integrity: 4 }

test('a fading sector can prompt a second look after a moving track expires without locating the hidden person', () => {
  const { b, u, v } = scene()
  u.trait = 'Watchful'
  perceive(b, u)
  v.y += 0.6
  b.tick += hz / 4
  maintain(b, u)
  const c = currentContact(u)!
  assert.ok(c.vy > 0)
  b.boxes = [wall]
  b.tick++
  maintain(b, u)
  const p = searchPoint(b, u, c)
  assert.ok(p.y > c.y)
  const area = { ...u.mind.sectors[0] }
  assert.ok(!('id' in area))
  v.y = 62
  v.x = 85
  assert.deepEqual(searchPoint(b, u, c), p)
  b.tick += 12 * hz
  perceive(b, u)
  assert.deepEqual(u.mind.sectors[0], { ...area, clearSince: undefined })
  assert.equal(u.mind.contacts.length, 0)
  assert.equal(u.target, undefined)
  assert.ok(u.mind.recheck)
  assert.ok(relevance(area, b.time) < relevance(area, area.at))
  assert.ok(lookAt(b, u)!.x > u.x)
  for (let i = 0; i < hz; i++) {
    b.tick++
    b.update(u)
  }
  assert.equal(u.shots, 0)
  b.boxes = []
  u.face = 0
  perceive(b, u)
  assert.ok(u.mind.sectors.length)
  b.tick += 2 * hz
  perceive(b, u)
  assert.ok(!u.mind.sectors.length)
  assert.ok(u.mind.journal.some((e) => e.title === 'Area checked'))
})

test('memories merge repeated observations, stay bounded, and expire behind walls', () => {
  const { b, u } = scene()
  perceive(b, u)
  const contact = currentContact(u)!
  rememberArea(b, u, contact)
  const first = u.mind.sectors[0]
  const until = first.until
  b.tick += hz * 2
  rememberArea(b, u, contact)
  assert.equal(first.reports, 2)
  assert.ok(first.until > until)
  for (let x = 35; x < 95; x += 9) rememberArea(b, u, { ...contact, x, y: 52 })
  assert.equal(u.mind.sectors.length, 5)
  b.boxes = [wall]
  maintain(b, u)
  b.tick += hz * 60
  perceive(b, u)
  assert.deepEqual(u.mind.sectors, [])
  assert.equal(u.mind.recheck, undefined)
})

test('sound takes time to orient toward and never permits fire through an obstruction', () => {
  const { b, u, v } = scene()
  b.boxes = [wall]
  v.y = 42
  hear(b, v)
  const c = currentContact(u)!
  assert.equal(c.source, 'Sound')
  assert.equal(lookAt(b, u), undefined)
  b.tick += hz
  assert.ok(lookAt(b, u))
  assert.equal(u.target, undefined)
  b.boxes = []
  v.x = c.x
  v.y = c.y
  for (let i = 0; i < 5 && !u.target; i++) {
    b.tick += 8
    perceive(b, u)
  }
  assert.equal(u.target, v)
  assert.equal(u.mind.responses[0].reason, 'Prior warning')
})

test('response accounting distinguishes delayed recognition and aim, and closes on the first shot', () => {
  const { b, u, v } = scene()
  b.order = 'Hold'
  v.x = 45
  v.stance = 'Crouching'
  u.mind.noPauseUntil = 100
  for (let i = 0; i < hz * 5 && !u.shots; i++) {
    b.tick++
    b.update(u)
    recordResponse(b, u)
    if (b.time < u.mind.readyAt) assert.equal(u.aimed, 0)
  }
  const r = u.mind.responses[0]
  assert.ok(r.recognition > 0 && r.phases.Response > 0 && r.phases.Aiming > 0)
  assert.equal(r.result, 'Fired')
  assert.equal(u.shots, 1)
  assert.equal(r.end, b.time)
  assert.ok(Math.abs(r.phases.Response - r.delay) < 1 / hz)
  assert.ok(Math.abs(Object.values(r.phases).reduce((a, x) => x + a, 0) - (r.end - r.at)) < 1e-7)
  const frozen = structuredClone(r)
  b.tick++
  recordResponse(b, u)
  assert.deepEqual(r, frozen)
})

test('a scheduled hesitation is only counted if it actually delays the soldier', () => {
  for (const interrupt of [false, true]) {
    const { b, u } = scene()
    u.trait = 'Cautious'
    u.s.stats.Composure = 3
    u.fatigue = 85
    u.mind.randomState = 2
    perceive(b, u)
    const r = u.mind.responses[0]
    assert.ok(r.hesitation > 0)
    recordResponse(b, u)
    assert.equal(u.mind.hesitations, 0)
    if (interrupt) b.boxes = [wall]
    for (let i = 0; i < 2 * hz; i++) {
      b.tick++
      b.update(u)
      recordResponse(b, u)
    }
    assert.equal(u.mind.hesitations, interrupt ? 0 : 1)
    assert.equal(u.mind.journal.filter((e) => e.title === 'Hesitated').length, interrupt ? 0 : 1)
    if (interrupt) {
      assert.equal(r.result, 'Lost sight')
      assert.equal(u.shots, 0)
      assert.equal(r.phases.Hesitation, undefined)
    } else assert.ok(Math.abs(r.phases.Hesitation - r.hesitation) < 1 / hz)
  }
})

test('close choices can go wrong once, then yield to reassessment or an urgent interruption', () => {
  const options = (): Option[] =>
    ['Engage #01', 'Advance'].map((title, i) => ({
      title,
      reason: 'fixture',
      score: 70 - i * 3,
      factors: { base: 70 - i * 3 },
    }))
  for (const urgent of [false, true]) {
    const { b, u } = scene()
    u.mind.primary = 1
    u.mind.options = options()
    u.mind.randomState = 0
    u.trait = 'Assertive'
    const choices = options()
    reconsider(b, u, choices, false)
    assert.equal(u.mind.bias?.label, 'Overcommitment')
    assert.equal(choices[0].title, 'Advance')
    assert.equal(choices[0].factors.Overcommitment, 5)
    u.mind.options = choices
    b.tick += urgent ? 1 : hz * 2
    const after = options()
    reconsider(b, u, after, urgent)
    assert.equal(u.mind.bias, undefined)
    assert.equal(after[0].title, 'Engage #01')
    assert.equal(u.mind.mistakes, 1)
    assert.equal(u.mind.journal.at(-1)?.title, 'Reassessed')
  }
})

test('temperament, experience and strain change exposure costs and willingness to provide aid', () => {
  assert.equal(new Set(traits).size, 5)
  const { b, u, mate, v } = scene()
  b.boxes = [low]
  perceive(b, u)
  u.trait = 'Assertive'
  const quick = reaction(u),
    a = shelter(b, u, false)!
  u.trait = 'Cautious'
  const c = shelter(b, u, false)!
  assert.ok(a.exposure > 0 && c.cost > a.cost)
  assert.ok(reaction(u) > quick)
  const fresh = strain(u)
  u.s.ops = 20
  assert.ok(strain(u) < fresh)
  u.fatigue = 80
  u.pain = 55
  assert.ok(strain(u) > fresh)
  v.x = 99
  b.boxes = []
  b.tick += 5 * hz
  Object.assign(mate, { x: u.x, y: u.y + 11, down: true, blood: 60, bleeding: 1, fell: 1 })
  u.mind.witnessed.add(mate.s.id)
  perceive(b, u)
  assess(b, u)
  assert.equal(Boolean(u.aid), false)
  u.trait = 'Protective'
  b.tick += hz
  assess(b, u)
  assert.equal(u.aid?.patient, mate)
  u.lastThreat = b.time
  treat(b, u, 1 / hz)
  assert.equal(u.aid, undefined)
  assert.ok(u.kit)
})

test('reloading behind a wall is distinct from being pinned', () => {
  const { b, u } = scene()
  b.boxes = [low]
  perceive(b, u)
  u.x = 17.18
  u.cover = { x: u.x, y: u.y }
  u.mind.shelter = low
  u.mind.coverKind = 'stone wall'
  u.leaveAt = 8
  u.reload = 1.3
  think(b, u)
  assert.equal(u.stance, 'Prone')
  assert.equal(u.pinned, false)
  assert.ok(!b.events.some((e) => e.text.includes('Pinned down')))
})

test('route snapshots match walkable segments and replay the same comparison, errors and timings', () => {
  const plan = toPlan({ ...defaults(), seed: 42820 })
  const b = new Battle(plan)
  let bent = 0,
    pauses = 0,
    errors = 0,
    blocked = 0
  while (!b.outcome) {
    b.step()
    for (const u of b.units) {
      const review = u.mind.coverReview
      if (!review || review.at !== b.time) continue
      const { choices, origin } = review
      assert.ok(choices.length <= 3)
      for (const [i, o] of choices.entries()) {
        assert.ok(o.protectedFrom <= o.threats && o.exposure >= 0 && o.exposure <= 1.00001)
        assert.equal(
          Object.values(o.factors).reduce((x, y) => x + y, 0),
          o.cost,
        )
        if (i) assert.ok(o.cost >= choices[i - 1].cost)
        if (o.via) {
          bent++
          assert.ok(clear(b.boxes, origin, o.via, 0, 0.39))
          assert.ok(clear(b.boxes, o.via, o.point, 0, 0.39))
          assert.ok(Math.abs(distance(origin, o.via) + distance(o.via, o.point) - o.length) < 1e-6)
        } else assert.ok(clear(b.boxes, origin, o.point, 0, 0.39))
      }
    }
  }
  for (const u of b.units) {
    pauses += u.mind.hesitations
    errors += u.mind.mistakes
    for (const r of u.mind.responses) {
      assert.ok(r.result)
      if (r.phases.Blocked) blocked++
      assert.equal(r.steps[0]?.at, r.at)
      for (const [i, step] of r.steps.entries()) {
        assert.ok(step.at >= r.at && step.at <= r.updated)
        if (i) assert.ok(step.at > r.steps[i - 1].at)
      }
    }
  }
  assert.ok(bent && pauses && errors && blocked)
  const event = b.units.flatMap((u) => u.mind.journal).find((e) => e.title === 'Hesitated')!
  const replay = resume({ plan, tick: Math.round(event.time * hz), commands: [] }, false)
  assert.ok(replay.units.some((u) => u.mind.responses[0]?.phase === 'Hesitation'))
  while (!replay.outcome) replay.step()
  assert.deepEqual(
    replay.units.map((u) => u.mind),
    b.units.map((u) => u.mind),
  )
})
