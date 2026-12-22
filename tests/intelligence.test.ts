import { pairsReplay } from './fixtures'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, hz, resume } from '../src/sim'
import { defaults, toPlan } from '../src/scenario'
import { Paths, type Box } from '../src/arena'
import {
  certainty,
  spread,
  perceive,
  maintain,
  reaction,
  senses,
  currentContact,
} from '../src/perception'
import { think, hear } from '../src/tactics'
import { intention } from '../src/judgment'
import { observable } from '../src/field'
import { weapons } from '../src/model'

function situation() {
  const setup = defaults()
  setup.map = 0
  setup.teams.forEach((team) => (team.roster.length = 2))
  const b = new Battle(toPlan(setup))
  b.boxes = []
  b.paths = new Paths(b.boxes)
  const [u, m, v, w] = b.units
  Object.assign(u, { x: 14, y: 32 })
  Object.assign(m, { x: 8, y: 39 })
  Object.assign(v, { x: 29, y: 32 })
  Object.assign(w, { x: 29, y: 40 })
  b.tick = hz
  return { b, u, m, v, w }
}
const wall: Box = { kind: 'house', x: 19, y: 20, w: 2, d: 30, h: 4 }
test('personal tracks retain separate snapshots behind walls and never follow hidden movement', () => {
  const { b, u, m, v, w } = situation()
  think(b, u)
  assert.equal(u.mind.contacts.length, 2)
  assert.equal(m.mind.contacts.length, 0)
  assert.equal(u.target, v)
  assert.ok(observable(v, u))
  const c = currentContact(u)!
  b.boxes = [wall]
  b.tick++
  u.aimed = 3
  u.burst = 2
  v.x = 58
  w.x = 73
  maintain(b, u)
  assert.deepEqual(
    u.mind.contacts.map((c) => [c.x, c.y, c.visible]),
    [
      [29, 32, false],
      [29, 40, false],
    ],
  )
  assert.equal(observable(v, u), false)
  assert.equal(u.target, undefined)
  assert.equal(u.burst + u.aimed, 0)
  assert.ok(!intention(b, u).title.startsWith('Engage'))
  assert.ok(certainty(c, b.time + 2) < certainty(c, b.time))
  assert.ok(spread(c, b.time + 2) > spread(c, b.time))
  b.tick += 12 * hz
  perceive(b, u)
  assert.equal(u.mind.contacts.length, 0)
  assert.equal(u.memory, undefined)
})
test('a soldier must observe an empty location before clearing a memory early', () => {
  const { b, u, v, w } = situation()
  w.down = true
  perceive(b, u)
  v.x = 95
  for (let i = 0; i < 7; i++) {
    b.tick += hz / 2
    perceive(b, u)
  }
  assert.equal(u.memory, undefined)
  assert.ok(u.mind.journal.some((e) => e.title.startsWith('Cleared')))
})
test('muffled sounds carry no identity, do not give a target lock and can be resolved visually', () => {
  const { b, u, v, w } = situation()
  w.down = true
  b.boxes = [wall]
  hear(b, v)
  const c = currentContact(u)!
  const n = c.number
  assert.equal(c.cue, 'Muffled shots')
  assert.equal(c.id, undefined)
  assert.equal(c.visible, false)
  assert.equal(observable(v, u), false)
  b.order = 'Hold'
  for (let i = 0; i < 2 * hz; i++) {
    b.tick++
    b.update(u)
  }
  assert.equal(u.shots, 0)
  assert.equal(u.target, undefined)
  b.boxes = []
  think(b, u)
  assert.equal(currentContact(u)?.number, n)
  assert.equal(currentContact(u)?.id, v.s.id)
  assert.equal(u.target, v)
})
test('heard footsteps divert attention without revealing who is moving', () => {
  const { b, u, v, w } = situation()
  w.down = true
  Object.assign(v, { x: 8, y: u.y, moving: true })
  think(b, u)
  assert.equal(u.source, 'Sound')
  assert.equal(currentContact(u)?.cue, 'Footsteps')
  assert.equal(currentContact(u)?.id, undefined)
  assert.equal(u.target, undefined)
})
test('reports arrive independently and a stale report cannot overwrite a direct sighting', () => {
  const { b, u, m, v, w } = situation()
  perceive(b, u)
  assert.ok(m.message)
  assert.equal(m.mind.contacts.length, 0)
  b.tick += hz
  Object.assign(m, { x: 15, y: 34 })
  v.x = 30
  perceive(b, m)
  assert.equal(m.mind.contacts.filter((c) => c.visible).length, 2)
  m.message = { point: { x: 29, y: 32 }, sender: 'Voss', seen: 1, at: b.time }
  b.tick++
  perceive(b, m)
  assert.ok(m.mind.contacts.some((c) => c.x === 30 && c.source === 'Sight'))
  assert.ok(m.mind.contacts.some((c) => c.id === w.s.id))
  assert.equal(m.mind.contacts.length, 2)
})
test('stress narrows vision and training reduces reaction time, but a glimpse cannot authorize fire', () => {
  const { b, u, v, w } = situation()
  const calm = senses(u),
    fast = reaction(u)
  u.stress = 80
  u.fatigue = 37
  assert.ok(senses(u).half < calm.half && senses(u).range < calm.range)
  assert.ok(reaction(u) > fast)
  u.stress = u.fatigue = 0
  u.s.ops = 24
  assert.ok(reaction(u) < fast)
  v.x = 47
  v.stance = 'Prone'
  w.down = true
  perceive(b, u)
  assert.equal(u.mind.contacts.length, 0)
  assert.equal(u.target, undefined)
  assert.ok(u.mind.exposure.has(v.s.id))
  b.boxes = [wall]
  perceive(b, u)
  assert.ok(!u.mind.exposure.size)
  b.boxes = []
  for (let i = 0; i < 6 && !u.target; i++) {
    b.tick += 12
    perceive(b, u)
  }
  assert.equal(u.target, v)
  u.aimed = 10
  b.update(u)
  assert.equal(u.shots, 0)
  assert.ok(u.mind.readyAt > b.time)
})
test('threat priority switches toward active fire but avoids a teammate in the lane', () => {
  const { b, u, m, v, w } = situation()
  perceive(b, u)
  assert.equal(u.target, v)
  w.lastShot = b.time
  w.face = Math.atan2(u.y - w.y, u.x - w.x)
  perceive(b, u)
  assert.equal(u.target, w)
  m.x = (u.x + w.x) / 2
  m.y = (u.y + w.y) / 2
  w.lastShot = -20
  perceive(b, u)
  assert.equal(u.target, v)
})
test('temperament changes a choice with identical training and evidence', () => {
  const { b, u, v, w } = situation()
  const copy = situation()
  w.down = copy.w.down = true
  v.x = copy.v.x = 33
  u.trait = 'Assertive'
  copy.u.trait = 'Watchful'
  think(b, u)
  think(copy.b, copy.u)
  assert.ok(u.advancing)
  assert.equal(copy.u.advancing, false)
  assert.ok(senses(copy.u).half > senses(u).half)
  assert.ok(reaction(copy.u) > reaction(u))
  assert.ok(copy.u.mind.options[0].title.startsWith('Engage'))
})
test('wounded soldiers value reachable shelter and change their plan if it is destroyed', () => {
  const { b, u, w } = situation()
  w.down = true
  b.boxes = [{ kind: 'stone', x: 17, y: 30, w: 1, d: 5, h: 1.04, integrity: 6 }]
  u.woundTime = b.time - 0.5
  think(b, u)
  assert.ok(u.cover && u.cover.x < 17)
  assert.equal(u.mind.shelter, b.boxes[0])
  assert.equal(u.mind.options[0].title, 'Seek cover')
  b.boxes = []
  b.tick += 12
  think(b, u)
  assert.equal(u.cover, undefined)
  assert.equal(u.mind.shelter, undefined)
})
test('early reload conserves partially spent ammunition, and exhausted soldiers recover at rest', () => {
  const { b, u, v, w } = situation()
  w.x = v.x = 97
  u.trait = 'Methodical'
  u.inserted!.rounds = 5
  const retained = u.chamber
  u.fatigue = 86
  const count = u.mag + u.ammo
  think(b, u)
  assert.ok(u.reload > 0)
  assert.equal(u.mind.options[0].title, 'Catch breath')
  for (let i = 0; i < 4 * hz; i++) {
    b.tick++
    b.update(u)
  }
  assert.equal(u.ammo + u.mag, count)
  assert.equal(u.mag, weapons[u.s.gun].mag + 1)
  assert.equal(u.chamber, retained)
  assert.equal(u.spares.at(-1)?.rounds, 5)
  assert.ok(u.fatigue < 86)
})
test('decision scores are reconstructible and rewinding preserves observations, intentions and outcomes', () => {
  const plan = toPlan(defaults())
  const b = new Battle(plan)
  let checkpoint = 0
  while (!b.outcome) {
    b.step()
    for (const u of b.units) {
      if (!u.down && u.target) {
        assert.ok(u.mind.contacts.some((c) => c.visible && c.id === u.target!.s.id))
        if (!checkpoint) checkpoint = b.tick
      }
      if (u.nextThink <= b.time + 0.025) {
        for (const o of u.mind.options) {
          const priority = Math.round(Object.values(o.factors).reduce((a, x) => a + x, 0))
          assert.equal(o.score, Math.max(1, Math.min(100, priority)))
        }
      }
    }
  }
  assert.ok(checkpoint)
  const copy = resume({ plan, tick: checkpoint, commands: [] }, false)
  while (!copy.outcome) copy.step()
  assert.equal(copy.outcome, b.outcome)
  assert.equal(copy.tick, b.tick)
  assert.deepEqual(
    copy.units.map((u) => u.mind),
    b.units.map((u) => u.mind),
  )
  assert.ok(b.units.every((u) => u.mind.journal.length <= 180))
})

test('a casualty behind a building affects only witnesses, including a later discovery', () => {
  const { b, u, m, v, w } = situation()
  v.x = w.x = 94
  m.x = 25
  m.y = u.y
  m.down = true
  b.boxes = [wall]
  perceive(b, u)
  assert.equal(u.stress, 0)
  assert.ok(!u.mind.witnessed.has(m.s.id))
  b.boxes = []
  perceive(b, u)
  const reaction = u.stress
  assert.ok(reaction > 0 && u.mind.witnessed.has(m.s.id))
  perceive(b, u)
  assert.equal(u.stress, reaction)
  assert.ok(u.mind.journal.some((e) => e.title.includes('Hayes down')))
})

test('a decision history entry reconstructs the exact step, including the pressure chart', () => {
  const plan = toPlan(defaults())
  const b = new Battle(plan)
  for (let i = 0; i < 16 * hz && !b.outcome; i++) b.step()
  const decisions = b.units[0].mind.journal.filter((e) => e.kind === 'Decision')
  const latest = decisions.at(-1)!
  const replay = resume({ plan, tick: Math.round(latest.time * hz), commands: [] }, false)
  const u = replay.units[0]
  assert.equal(intention(replay, u).title, latest.title)
  assert.deepEqual(
    u.mind.samples,
    b.units[0].mind.samples.filter((s) => s.tick <= replay.tick),
  )
  assert.ok(u.mind.samples.every((s, i) => s.tick === ((i + 1) * hz) / 4))
})

test('seeded playground history explains interrupted aid and recovery without scripting the outcome', () => {
  const b = new Battle(pairsReplay(42836), '0.6.11')
  while (!b.outcome) b.step()
  const u = b.units[0]
  const interruption = u.mind.journal.find((e) => e.title === 'Treatment interrupted')
  const stabilized = u.mind.journal.find((e) => e.title === 'Hayes stabilized')
  assert.ok(interruption && stabilized && stabilized.time > interruption.time)
  assert.ok(u.mind.journal.some((e) => e.title === 'Treat Hayes' && e.time < interruption.time))
  assert.ok(
    u.mind.journal.some(
      (e) => e.title === 'Treat Hayes' && e.time > interruption.time && e.time < stabilized.time,
    ),
  )
  assert.match(interruption.detail, /Incoming fire/)
  assert.ok(b.events.some((e) => e.time === stabilized.time && e.text.includes('Stabilized by Voss')))
})
