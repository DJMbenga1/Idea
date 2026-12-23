import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Paths, sight, type Box } from '../src/arena'
import { eyeHeight } from '../src/body'
import { planCover, protects } from '../src/cover'
import { duckBack } from '../src/duckBack'
import { daylight } from '../src/environment'
import { intention } from '../src/judgment'
import { campaignRules, type Rules } from '../src/model'
import { currentContact, perceive } from '../src/perception'
import { shotHeight } from '../src/posture'
import { duckBackEvent, fieldEvent, occurred } from '../src/review'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'

function wall(side = 0, h = 1.3, rules: Rules = campaignRules) {
  const setup = defaults(daylight)
  setup.map = 0
  for (const team of setup.teams) {
    team.roster.length = 2
    team.radio = 'Silent'
  }
  const b = new Battle(toPlan(setup, true), rules)
  b.tick = hz * 5
  const direction = side ? -1 : 1
  const box: Box = { kind: 'stone', x: side ? 48 : 51, y: 33, w: 1, d: 4, h }
  b.environment!.boxes = b.boxes = [box]
  b.environment!.changed()
  b.paths = new Paths(b.boxes)
  for (const person of b.units) Object.assign(person, { x: 90, y: 63, post: undefined })
  const [u, mate] = b.units.filter((v) => v.side === side)
  const v = b.units.find((v) => v.side !== side)!
  Object.assign(u, {
    x: 50,
    y: 35,
    trait: 'Methodical',
    stance: 'Standing',
    moving: false,
    cover: { x: 50, y: 35 },
    leaveAt: 20,
    goal: { x: 50, y: 35 },
    advancing: false,
  })
  Object.assign(v, { x: 50 + direction * 20, y: 35, stance: 'Standing' })
  u.mind.shelter = box
  u.mind.coverKind = 'stone wall'
  u.mind.settledAt = 1
  perceive(b, u)
  assert(u.target === v)
  const c = currentContact(u)!
  u.lastShot = b.time - 0.15
  u.cool = 2
  u.mind.lastFireFocus = c.number
  u.mind.readyAt = b.time
  const tick = () => {
    b.tick++
    b.update(u)
  }
  return { b, u, v, c, box, direction, mate, tick }
}

test('both sides get below the actual sightline and lose the visual fix without tracking through cover', () => {
  for (const side of [0, 1]) {
    for (const height of [1.3, 0.94]) {
      const { b, u, v, c, tick } = wall(side, height)
      u.nextThink = b.time
      tick()
      const pause = u.mind.duckBack
      assert(pause)
      assert.equal(u.stance, height === 1.3 ? 'Crouching' : 'Prone')
      assert.equal(intention(b, u).title, 'Duck back')
      assert.equal(duckBackEvent(b), u)
      assert(fieldEvent('duck back') && occurred(b, v, 'duck back'))
      for (let i = 0; i < hz * 0.45; i++) tick()
      assert(!sight(b.boxes, b.terrain, u, v, eyeHeight(u, b.time), eyeHeight(v, b.time)))
      assert(!u.target && !c.visible)
      assert(!occurred(b, u, 'duck back'))
      const remembered = c.y
      v.y += 8
      while (b.time + 1 / hz < pause.until) tick()
      assert.equal(c.y, remembered)
      assert.equal(u.aimed, 0)
      assert.equal(u.shots, 0)
      tick()
      assert(!u.mind.duckBack)
      assert(!u.target)
      assert(u.mind.peeks > 0 || u.stance === 'Crouching')
    }
  }
})

test('personality, experience, pressure and a busy teammate affect the choice and time under cover', () => {
  const { b, u, c, mate } = wall()
  const choose = (trait: typeof u.trait) => {
    u.mind.duckBack = undefined
    u.mind.nextDuck = 0
    u.trait = trait
    return duckBack(b, u, false)
  }
  u.s.ops = 0
  const deliberate = choose('Methodical')!
  assert(choose('Cautious')!.until > deliberate.until)
  u.s.ops = 20
  assert(choose('Methodical')!.until < deliberate.until)
  assert(!choose('Watchful') && !choose('Assertive'))
  c.cue = 'Firing this way'
  assert(choose('Watchful') && choose('Assertive'))
  assert(choose('Protective'))
  u.mind.allies.push({ id: mate.s.id, name: mate.s.name, x: 54, y: 37, face: 0, busy: 'reload' })
  assert(!choose('Protective'))
  assert(choose('Methodical'))
})

test('no optional dip with the wrong cover, a different target, close danger, a burst or a support job', () => {
  for (const scene of [
    'lost',
    'gone',
    'wrong side',
    'moved',
    'changed focus',
    'cool',
    'burst',
    'guard',
    'close',
    'friend',
    'reckless',
    'aid',
    'hit',
  ]) {
    const { b, u, c, box } = wall()
    if (scene === 'lost') c.visible = false
    if (scene === 'gone') b.boxes = []
    if (scene === 'wrong side') box.x = 48
    if (scene === 'moved') u.x -= 1
    if (scene === 'changed focus') u.mind.lastFireFocus = c.number + 1
    if (scene === 'cool') u.cool = 0.7
    if (scene === 'burst') u.burst = 1
    if (scene === 'guard') u.mind.team.covering = 0
    if (scene === 'close') c.x = u.x + 8
    if (scene === 'friend') c.allyAtRisk = 'Hayes'
    if (scene === 'reckless') Object.assign(u.human, { response: { kind: 'Reckless attack' } })
    if (scene === 'aid') Object.assign(u, { aid: { patient: u } })
    assert(!duckBack(b, u, scene === 'hit'), scene)
  }
})

test('an accepted cover call or destruction of the wall interrupts an active pause', () => {
  for (const task of [true, false]) {
    const { b, u } = wall()
    assert(duckBack(b, u, false))
    b.tick += 4
    if (task) u.mind.team.covering = 0
    else b.boxes = []
    assert(!duckBack(b, u, false))
    assert(!u.mind.duckBack)
  }
})

test('a blocked barrel can prompt a short protected move instead of an exposed sidestep', () => {
  const { b, u, v, box } = wall(0, 1.56)
  box.d = 1
  box.y = 34.5
  const low = { ...box, y: 35.6, d: 1.8, h: 1.15 }
  b.boxes.push(low)
  assert(shotHeight(b, u, v) == null)
  u.state = 'Raising weapon'
  u.mind.laneSince = b.time - 0.4
  u.nextCover = 0
  const plan = () => planCover(b, u, { fresh: true, urgent: false, danger: false, lane: u.goal })
  const result = plan()
  assert(result.candidate)
  assert.equal(result.candidate.box, low)
  assert(protects(b, low, result.candidate.point, v))
  assert(shotHeight(b, u, v, 1.43, result.candidate.point))
  u.nextCover = 0
  u.trait = 'Cautious'
  assert(!plan().candidate)
  assert(duckBack(b, u, false))
})

test('a crossing teammate can interrupt the recheck and the old rules keep the original timing', () => {
  for (const rules of ['0.21.0', campaignRules] as const) {
    const { b, u, mate, tick } = wall(0, 0.94, rules)
    Object.assign(u, { nextThink: Infinity, nextShift: Infinity, aimed: 2, cool: 0 })
    Object.assign(mate, { x: 56, y: 35 })
    for (let i = 0; i < 12; i++) tick()
    assert.equal(u.state, 'Checking fire')
    mate.y += 4
    tick()
    if (rules === '0.21.0') {
      assert.equal(u.shots, 1)
      continue
    }
    assert.equal(u.state, 'Rechecking aim')
    assert.equal(u.shots, 0)
    const previous = u.mind.laneReadyAt
    mate.y -= 4
    tick()
    assert.equal(u.state, 'Checking fire')
    mate.y += 4
    tick()
    assert(u.mind.laneReadyAt > previous)
    while (b.time < previous) tick()
    assert.equal(u.shots, 0)
    for (let i = 0; i < hz && !u.shots; i++) tick()
    assert.equal(u.shots, 1)
  }
})

test('the Karsk Valley obstruction is reviewable, interrupted by a second contact and reproducible', () => {
  const setup = defaults(daylight)
  setup.map = 0
  const b = new Battle(toPlan(setup, true), campaignRules)
  while (b.time < 17 && !duckBackEvent(b)) b.step()
  const actor = duckBackEvent(b)
  assert(actor)
  assert.equal(actor.s.name, 'Rafael Costa')
  assert.match(intention(b, actor).reason, /barrel/)
  assert.equal(actor.mind.journal.filter((e) => e.time === b.time && e.title === 'Duck back').length, 1)
  const old = actor.target!.s.id
  const replay = resume(
    JSON.parse(JSON.stringify({ plan: b.plan, commands: b.orders, tick: b.tick - 1, rules: b.rules })),
    false,
  )
  assert(!duckBackEvent(replay))
  replay.step()
  assert.equal(duckBackEvent(replay)?.s.id, actor.s.id)
  for (let i = 0; i < hz / 2; i++) {
    b.step()
    replay.step()
  }
  assert(!actor.mind.duckBack && actor.target && actor.target.s.id !== old)
  const state = (s: Battle) =>
    s.units.map((u) => [u.stance, u.target?.s.id, u.aimed, u.shots, u.mind.duckBack, u.mind.journal])
  assert.deepEqual(state(b), state(replay))
})
