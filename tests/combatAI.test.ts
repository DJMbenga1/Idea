import { test } from 'node:test'
import assert from 'node:assert/strict'
import { distance, Paths, piece, sight, type Box } from '../src/arena'
import { gaze } from '../src/body'
import { daylight } from '../src/environment'
import { campaignRules, type Rules } from '../src/model'
import { defaults, toPlan, type Squad } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { fieldSpec } from '../src/terrain'
import { think, react } from '../src/tactics'
import { currentContact, perceive } from '../src/perception'
import { decide } from '../src/judgment'
import { shelter } from '../src/cover'

function lane(order: Squad['order'] = 'Advance', rules: Rules = campaignRules, count = 1) {
  const setup = defaults(daylight)
  for (const squad of setup.teams) {
    squad.roster.length = count
    squad.order = order
    squad.radio = 'Silent'
  }
  const b = new Battle(toPlan(setup, true), rules)
  function terrain(...boxes: Box[]) {
    b.environment!.boxes = b.boxes = boxes
    b.paths = new Paths(boxes)
  }
  terrain()
  const [u, v] = [b.units[0], b.units[count]]
  Object.assign(u, { x: 12, y: 35, goal: { x: 46, y: 35 } })
  Object.assign(v, { x: 88, y: 35, goal: { x: 54, y: 35 } })
  b.tick = hz
  return { b, u, v, terrain }
}
const wall = (x: number, y = 35) => piece({ x, y, shape: 'vertical' })

test('both sides bound to cover, check the lane and continue without inventing contacts', () => {
  const { b, terrain } = lane()
  terrain(wall(20), wall(80))
  b.step()
  const stops = b.units.map((u) => {
    assert(u.cover && u.mind.coverReview?.accepted)
    assert.equal(u.mind.coverReview.choices[0].threats, 0)
    assert.equal(u.mind.options[0].title, 'Seek cover')
    return u.cover
  })
  const settled = new Set<number>()
  while (b.time < 16 && (b.units[0].x <= 20.5 || b.units[1].x >= 79.5)) {
    b.step()
    for (const u of b.units) {
      if (u.mind.options[0].title === 'Use cover' && !u.moving) settled.add(u.side)
      assert.equal(u.mind.contacts.length, 0)
      assert.equal(u.shots, 0)
    }
  }
  assert.equal(settled.size, 2)
  for (const u of b.units) {
    assert(distance(u, u.goal) < distance(stops[u.side], u.goal) - 1)
    assert.equal(u.cover, undefined)
  }
})

test('a quiet approach reserves separate stops and yields to Hold or an urgent capture', () => {
  const { b, u, terrain } = lane('Balanced', campaignRules, 2)
  const mate = b.units[1]
  Object.assign(mate, { x: 12, y: 36.5, goal: { x: 46, y: 36 } })
  terrain(wall(20))
  decide(b, u, true)
  decide(b, mate, true)
  assert(u.cover && mate.cover)
  assert(distance(u.cover, mate.cover) >= 2)
  b.order = 'Hold'
  decide(b, u, true)
  assert(!u.cover && !u.advancing)
  b.order = 'Advance'
  b.tick += hz
  b.progress[1] = 3
  decide(b, u, true)
  assert(!u.cover && u.advancing)
  assert.equal(u.mind.contacts.length, 0)
})

test('Advance can yield to lateral protection, which is rechecked after a breach', () => {
  const { b, u, v, terrain } = lane()
  u.x = 20
  v.x = 36
  const side = wall(21, 40)
  terrain(side)
  think(b, u)
  assert.equal(u.target, v)
  assert(u.cover && u.cover.x < u.x && u.cover.y > u.y)
  assert.equal(u.mind.shelter, side)
  assert(!sight(b.boxes, b.terrain, u.cover, v, 0.73, 1.45))
  assert(u.mind.options.find((o) => o.title === 'Advance')!.factors['Exposed advance'] < 0)
  const goal = u.goal
  terrain()
  b.tick++
  think(b, u)
  assert(!u.cover && !u.mind.shelter)
  assert.equal(u.goal, goal)
  assert(!u.advancing)
})

test('a flank near miss changes shelter without targeting the unseen shooter', () => {
  const { b, u, v, terrain } = lane('Advance', campaignRules, 2)
  u.x = 20
  v.x = 36
  const other = b.units[3]
  Object.assign(other, { x: 20, y: 60 })
  const front = wall(23)
  const flank = piece({ x: 20, y: 38, shape: 'horizontal' })
  terrain(front, flank)
  b.rng = () => 0.5
  perceive(b, u)
  assert.equal(u.target, v)
  decide(b, u, true)
  assert.equal(u.mind.shelter, front)
  react(b, u, other, 10, -Math.PI / 2)
  const warning = u.mind.contacts.find((c) => c.cue === 'Incoming fire')!
  assert(warning && warning.id == null)
  other.x = 97
  other.y = 5
  decide(b, u, true)
  assert.equal(u.target, v)
  assert.equal(u.mind.shelter, flank)
  assert(u.cover && !sight(b.boxes, b.terrain, u.cover, warning, 0.73, 1.45))
  assert.equal(u.mind.coverReview?.choices[0].threats, 2)
})

test('incoming fire interrupts the rush in open ground and a lull allows movement again', () => {
  const { b, u, v } = lane()
  react(b, u, v, 10)
  think(b, u)
  assert.equal(u.mind.options[0].title, 'Get low')
  // The first round out of nowhere takes a moment to understand.
  assert.notEqual(u.stance, 'Prone')
  assert(!u.target && !u.advancing && !u.cover)
  for (let i = 0; i < hz && (u.stance as string) !== 'Prone'; i++) {
    b.tick++
    b.update(u)
  }
  assert.equal(u.stance, 'Prone')
  assert.equal(currentContact(u)?.id, undefined)
  for (let i = 0; i < 6 * hz; i++) {
    b.tick++
    b.update(u)
  }
  assert(u.x > 14 && u.advancing)
  // At most a round or two back along the line of the shots.
  assert(u.shots <= 2 && !u.target)
})

test('a stationary guard physically turns and identifies a silent rear contact before firing', () => {
  for (const side of [0, 1]) {
    const { b } = lane('Hold')
    const u = b.units[side],
      v = b.units[1 - side]
    u.x = 50
    v.x = side ? 62 : 38
    think(b, u)
    assert(!u.target)
    while (!u.target && b.time < 40) {
      b.tick++
      b.update(u)
    }
    assert.equal(u.target, v)
    assert(Math.cos(gaze(u) - (side ? 0 : Math.PI)) > 0)
    assert.equal(u.shots, 0)
    assert.equal(u.travel, 0)
  }
})

test('old reports do not pull a mover back to a stop it just left', () => {
  const { b, u, terrain } = lane()
  u.x = 19.1
  terrain(piece({ x: 21, y: 35, shape: 'crate' }))
  u.message = { point: { x: 40, y: 35 }, at: b.time, seen: b.time, sender: 'Hayes' }
  perceive(b, u)
  assert.equal(currentContact(u)?.source, 'Radio')
  const stop = shelter(b, u, false)!
  assert(stop)
  u.mind.lastStop = { ...stop.point, at: b.time }
  assert.equal(shelter(b, u, false), undefined)
  assert(shelter(b, u, true))
})

test('a soldier ducks behind low cover after a near miss, then checks the lane again', () => {
  const { b, u, v, terrain } = lane('Hold')
  const stop = wall(21)
  terrain(stop)
  u.x = 19.68
  v.x = 35
  think(b, u)
  assert.equal(u.mind.shelter, stop)
  assert(u.cover && distance(u, u.cover) < 0.2)
  react(b, u, v, 12)
  think(b, u)
  assert.equal(u.stance, 'Prone')
  assert.equal(u.mind.peekUntil, 0)
  for (let i = 0; i < hz * 2; i++) {
    b.tick++
    b.update(u)
    if (b.time < 1.7) assert.equal(u.shots, 0)
  }
  assert(u.mind.peeks > 0 || u.target === v)
  assert.equal(u.travel, 0)
})

test('a withdrawal cancels a bound and never plans another on the way back', () => {
  const { b, u, terrain } = lane()
  terrain(wall(20))
  think(b, u)
  assert(u.cover)
  b.war!.withdraw(b, 0, 'Radio order')
  // The word takes a moment to sink in. From then on he never looks for a stop.
  for (let i = 0; i < 4 * hz; i++) {
    b.step()
    if (u.mind.leaving?.off) assert(!u.cover)
  }
  assert(u.mind.leaving?.off && u.x < 12)
  assert.equal(u.goal.x, 3)
})

test('a manually deployed squad and a patrol can both use cover beyond the original field', () => {
  const plan = lane().b.plan
  plan.field = fieldSpec(342, plan.mission.map, 6)
  plan.field.positions = [{ x: -22, y: 35 }]
  const b = new Battle(plan)
  const [u, v] = b.units
  assert.equal(u.x, -22)
  Object.assign(v, { x: 122, y: 35 })
  b.environment!.boxes = b.boxes = [wall(-14), wall(114)]
  b.paths = new Paths(b.boxes)
  for (const unit of b.units) {
    // Far from the objective they move by cover once something has been heard.
    unit.mind.threatSince = b.time
    decide(b, unit, true)
    assert(unit.cover && b.bounds.contains(unit.cover))
    assert(unit.side ? unit.cover.x > 100 : unit.cover.x < 0)
    assert.equal(unit.mind.contacts.length, 0)
  }
})

test('recorded 0.10 approaches keep their original behavior and new tactical decisions replay', () => {
  const { b: old, u, terrain } = lane('Advance', '0.10.0')
  terrain(wall(20))
  think(old, u)
  assert(!u.cover && u.advancing)
  assert.equal(old.revision, 30)
  const b = new Battle(toPlan(defaults(daylight), true), campaignRules)
  while (!b.outcome && b.time < 15) b.step()
  assert(b.units.some((u) => u.mind.journal.some((e) => e.title === 'Use cover')))
  const copy = resume(
    JSON.parse(JSON.stringify({ plan: b.plan, commands: b.orders, rules: b.rules, tick: b.tick })),
    false,
  )
  const state = (battle: Battle) =>
    battle.units.map((u) => [
      u.x,
      u.y,
      u.face,
      u.shots,
      u.cover,
      u.mind.options,
      u.mind.coverReview,
      u.mind.journal,
    ])
  assert.deepEqual(state(copy), state(b))
})

test('on either side, cautious and assertive soldiers choose different safe stops on the same lane', () => {
  for (const side of [0, 1]) {
    const picks = (['Cautious', 'Assertive'] as const).map((trait) => {
      const { b, terrain } = lane('Balanced')
      const u = b.units[side]
      const mirror = (x: number) => (side ? 100 - x : x)
      const near = wall(mirror(17), 30.8),
        far = wall(mirror(24))
      terrain(near, far)
      u.trait = trait
      u.social!.values.Initiative = 50
      think(b, u)
      assert(u.cover && u.mind.shelter)
      assert.equal(u.mind.shelter, trait === 'Cautious' ? near : far)
      assert.equal(u.mind.contacts.length, 0)
      return distance(u, u.cover)
    })
    assert(picks[0] + 4 < picks[1])
  }
})

test('a protective guard watches a visible reloader, then returns to the mission', () => {
  for (const side of [0, 1]) {
    const { b, terrain } = lane('Balanced', campaignRules, 2)
    const [u, mate] = b.units.slice(side * 2)
    u.trait = 'Protective'
    Object.assign(mate, { x: u.x + (side ? -5 : 5), y: 37, reload: 2 })
    const screen = { ...wall(u.x + (side ? -2 : 2)), h: 3 }
    terrain(screen)
    think(b, u)
    assert(!u.mind.allies.some((a) => a.id === mate.s.id))
    assert.equal(u.mind.watch?.ally, undefined)
    terrain()
    b.tick += hz
    think(b, u)
    assert.equal(u.mind.watch?.ally, mate.s.id)
    assert.equal(u.mind.options[0].title, 'Watch teammate')
    assert.match(u.mind.options[0].reason, /reloading/)
    assert(!u.advancing && !u.target && !u.mind.primary && !u.shots)
    mate.reload = 0
    b.tick += hz / 2
    think(b, u)
    assert.equal(u.mind.watch?.ally, undefined)
    assert(u.advancing)
  }
})

test('personal scores influence helping, with a deadline, cooldown and immediate capture override', () => {
  const { b, u } = lane('Balanced', campaignRules, 2)
  u.trait = 'Methodical'
  Object.assign(b.units[1], { x: 16, y: 32, jam: 3 })
  Object.assign(u.social!.values, { Empathy: 20, Cooperation: 30 })
  think(b, u)
  assert(u.advancing)
  Object.assign(u.social!.values, { Empathy: 85, Cooperation: 90 })
  b.tick += hz
  think(b, u)
  const until = u.mind.watch!.until
  assert(until > b.time)
  b.tick = Math.ceil(until * hz)
  think(b, u)
  assert(u.advancing && !u.mind.watch)
  b.tick += 4 * hz
  think(b, u)
  assert.equal(u.mind.options[0].title, 'Watch teammate')
  b.progress[1] = 3
  think(b, u)
  assert(u.advancing && !u.mind.watch)
})

test('two visible shooters split priorities between self-preservation and protecting a teammate', () => {
  for (const trait of ['Protective', 'Cautious'] as const) {
    const { b, u, v } = lane('Hold', campaignRules, 2)
    u.trait = trait
    u.social!.values.Empathy = 50
    u.x = 20
    const mate = b.units[1],
      flank = b.units[3]
    Object.assign(mate, { x: 22, y: 43, reload: 1 })
    Object.assign(v, { x: 33, y: 35, face: Math.PI, lastShot: b.time })
    Object.assign(flank, { x: 35, y: 38, face: Math.atan2(5, -13), lastShot: b.time })
    perceive(b, u)
    assert.equal(u.mind.contacts.filter((c) => c.visible).length, 2)
    assert.equal(u.target?.s.id, trait === 'Protective' ? flank.s.id : v.s.id)
    assert.equal(currentContact(u)?.id, u.target?.s.id)
    assert.equal(u.shots, 0)
  }
})

test('a watchful soldier scans a different sector from a teammate at the same stop', () => {
  const { b, u, terrain } = lane('Balanced', campaignRules, 2)
  u.trait = 'Watchful'
  u.social!.values.Cooperation = 90
  terrain(wall(20))
  Object.assign(b.units[1], { x: 16, y: 37, face: 1.27 })
  think(b, u)
  assert(u.cover)
  Object.assign(u, { x: u.cover.x, y: u.cover.y, face: Math.PI })
  b.tick += hz
  think(b, u)
  const point = u.mind.watch?.point
  assert(point && point.y < u.y - 5)
  assert.equal(u.mind.options[0].title, 'Use cover')
  assert(!u.target && !u.shots)
})

test('a methodical soldier uses a sheltered pause for a partial magazine change', () => {
  for (const trait of ['Methodical', 'Assertive'] as const) {
    const { b, u, terrain } = lane('Balanced')
    u.trait = trait
    terrain(wall(20))
    u.inserted!.rounds = Math.floor(u.inserted!.capacity! * 0.4)
    think(b, u)
    assert(u.cover && !u.reload)
    Object.assign(u, { x: u.cover.x, y: u.cover.y })
    b.tick += hz
    think(b, u)
    assert.equal(u.reload > 0, trait === 'Methodical')
    if (u.reload) {
      b.tick += hz * 2
      think(b, u)
      assert(u.cover && !u.advancing)
    }
  }
})

test('a blocked sighting can prompt a short move to another protected angle without tracking a hidden unit', () => {
  for (const trait of ['Assertive', 'Cautious'] as const) {
    const { b, u, v, terrain } = lane('Balanced')
    u.trait = trait
    Object.assign(u, { x: 19.68, y: 35 })
    Object.assign(v, { x: 37, y: 35 })
    perceive(b, u)
    assert(u.target)
    const screen = { ...wall(21), h: 3 }
    const next = { ...wall(21), y: 38.5, d: 4 }
    terrain(screen, next)
    u.mind.shelter = screen
    u.mind.coverKind = 'stone wall'
    u.cover = { x: u.x, y: u.y }
    u.leaveAt = 10
    u.mind.settledAt = b.time
    b.tick++
    perceive(b, u)
    assert(!u.target)
    Object.assign(v, { x: 98, y: 5 })
    b.tick += hz / 2
    think(b, u)
    assert.equal(currentContact(u)?.x, 37)
    assert.equal(u.mind.shelter, trait === 'Assertive' ? next : screen)
    if (trait === 'Assertive') {
      assert.match(u.mind.options[0].reason, /another angle/)
      assert(u.cover && distance(u, u.cover) <= 7)
      assert(!sight(b.boxes, b.terrain, u.cover, currentContact(u)!, 0.73, 1.45))
      assert(sight(b.boxes, b.terrain, u.cover, currentContact(u)!, 1.43, 1.05))
    }
    assert(!u.target && !u.shots)
  }
})

test('one visible helper watches a jammed teammate and a sighting immediately interrupts the watch', () => {
  for (const rules of ['0.11.0', campaignRules] as const) {
    const { b, u, v } = lane('Balanced', rules, 3)
    const [, mate, second] = b.units
    u.trait = second.trait = 'Protective'
    Object.assign(mate, { x: 16, y: 38, jam: 2 })
    Object.assign(second, { x: 10, y: 34 })
    think(b, u)
    think(b, second)
    assert.equal(u.mind.watch?.ally, rules === '0.11.0' ? undefined : mate.s.id)
    assert.equal(second.mind.watch?.ally, undefined)
    assert.equal(u.mind.contacts.length, 0)
    Object.assign(v, { x: 24, y: 31 })
    b.tick++
    think(b, u)
    assert.equal(u.target?.s.id, v.s.id)
    assert(!u.mind.watch && !u.shots)
  }
})

test('a watchful observer prioritizes the flank while a methodical one prefers the open stationary shot', () => {
  for (const trait of ['Watchful', 'Methodical'] as const) {
    const { b, u, v } = lane('Hold', campaignRules, 2)
    const flank = b.units[3]
    u.trait = trait
    Object.assign(u, { x: 25, face: 0.62 })
    Object.assign(b.units[1], { x: 10, y: 10 })
    Object.assign(v, { x: 38, y: 35, face: 0, moving: false })
    Object.assign(flank, { x: 30, y: 48, face: 0, moving: true })
    perceive(b, u)
    assert.equal(u.mind.contacts.filter((c) => c.visible).length, 2)
    const chosen = currentContact(u)!
    assert.equal(chosen.id, trait === 'Watchful' ? flank.s.id : v.s.id)
    assert.equal(chosen.personalReason, trait === 'Watchful' ? 'Flank threat' : 'Clear stationary shot')
    assert(chosen.reasons[chosen.personalReason!] > 0)
  }
})
