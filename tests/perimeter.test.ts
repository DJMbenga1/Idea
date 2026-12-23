import assert from 'node:assert/strict'
import { test } from 'node:test'
import { distance, Paths, piece, sight, type Box } from '../src/arena'
import { protects } from '../src/cover'
import { daylight } from '../src/environment'
import { decide, lookAt } from '../src/judgment'
import { campaignRules, type Rules } from '../src/model'
import { think } from '../src/tactics'
import { planPerimeter } from '../src/perimeter'
import { perimeterEvent } from '../src/review'
import { inObjective } from '../src/routeBattle'
import { defaults, perimeterDrill, toPlan, type Squad } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { observeAllies } from '../src/temperament'

function checkpoint(side = 0, order: Squad['order'] = 'Hold', rules: Rules = campaignRules) {
  const setup = defaults(daylight)
  for (const team of setup.teams) {
    team.roster.length = 3
    team.radio = 'Silent'
    team.order = order
  }
  const b = new Battle(toPlan(setup, true), rules)
  b.tick = 5 * hz
  const terrain = (...boxes: Box[]) => {
    b.environment!.boxes = b.boxes = boxes
    b.environment!.changed()
    b.paths = new Paths(boxes)
  }
  terrain()
  for (const v of b.units) Object.assign(v, { x: 90, y: 64, post: undefined })
  const [u, g] = b.units.filter((v) => v.side === side)
  Object.assign(u, b.center, { trait: 'Assertive', goal: { ...b.center } })
  Object.assign(g, b.center, { y: b.center.y - 4, trait: 'Assertive', goal: { ...b.center } })
  const observe = () => observeAllies(b, u, { range: 40, half: Math.PI })
  function onWatch() {
    decide(b, g, true)
    const post = g.mind.perimeter
    assert(post)
    g.face = Math.atan2(post.point.y - g.y, post.point.x - g.x)
    observe()
    assert(u.mind.posts.has(g.s.id))
    decide(b, u, true)
    return post
  }
  return { b, u, g, terrain, observe, onWatch }
}

test('both squads split visible sectors and take over for a friend changing magazines', () => {
  for (const side of [0, 1]) {
    const { b, u, g, observe, onWatch } = checkpoint(side)
    u.s.bonds = { [g.s.id]: 90 }
    u.trait = 'Protective'
    const eastOrWest = onWatch()
    assert.equal(eastOrWest.lane, side ? 4 : 0)
    assert(u.mind.perimeter)
    assert.notEqual(u.mind.perimeter.lane, eastOrWest.lane)
    assert(perimeterEvent(b, side))
    assert(!perimeterEvent(b, 1 - side))
    b.tick += hz
    g.reload = 2
    decide(b, g, true)
    assert.equal(!!g.mind.perimeter, false)
    observe()
    decide(b, u, true)
    const post = u.mind.perimeter
    assert(post)
    assert.equal(post.lane, eastOrWest.lane)
    assert.equal(post.relief, g.s.id)
    assert.match(post.reason, /close friend/)
    assert.equal(u.mind.options[0].title, 'Guard objective')
    const p = lookAt(b, u)!
    assert((p.x - u.x) * (side ? -1 : 1) > 0)
    assert.equal(distance(u, post.stop), 0)
    // A visible return to the same lane should end the temporary handoff.
    b.tick += 2 * hz
    g.reload = 0
    decide(b, g, true)
    assert.equal(g.mind.perimeter?.lane, eastOrWest.lane)
    observe()
    decide(b, u, true)
    assert(u.mind.perimeter)
    assert.equal(u.mind.perimeter.relief, undefined)
    assert.notEqual(u.mind.perimeter.lane, eastOrWest.lane)
  }
})

test('unseen casualties do not open sectors until witnessed or reported and memories expire', () => {
  for (const news of ['witness', 'report']) {
    const { b, u, g, observe, onWatch } = checkpoint()
    const watched = onWatch()
    b.tick += hz
    g.down = true
    observe()
    decide(b, u, true)
    assert.notEqual(u.mind.perimeter?.lane, watched.lane)
    assert.equal(u.mind.perimeter?.relief, undefined)
    if (news === 'witness') u.mind.witnessed.add(g.s.id)
    else u.squad.casualties.set(g.s.id, b.time)
    decide(b, u, true)
    assert.equal(u.mind.perimeter?.relief, g.s.id)
    b.tick += 7 * hz
    decide(b, u, true)
    assert(!u.mind.posts.has(g.s.id))
    assert.equal(u.mind.perimeter?.relief, undefined)
  }
})

test('only guards observed in position and facing their sector affect assignments', () => {
  const { b, u, g, observe } = checkpoint()
  decide(b, g, true)
  assert(g.mind.perimeter)
  g.face = Math.PI
  observe()
  assert.equal(u.mind.posts.size, 0)
  g.face = 0
  g.y -= 2
  observe()
  assert.equal(u.mind.posts.size, 0)
  g.y += 2
  observeAllies(b, u, { range: 2, half: Math.PI })
  assert.equal(u.mind.posts.size, 0)
  observe()
  assert.equal(u.mind.posts.size, 1)
  b.center = { ...b.center }
  decide(b, u, true)
  assert.equal(u.mind.posts.size, 0)
})

test('temperament biases the sector without consulting hidden enemies', () => {
  for (const side of [0, 1]) {
    const { b, u } = checkpoint(side)
    const forward = planPerimeter(b, u)!
    assert.equal(forward.lane, side ? 4 : 0)
    const foe = b.units.find((v) => v.side !== side)!
    Object.assign(foe, { x: u.x, y: u.y + 14 })
    assert.deepEqual(planPerimeter(b, u), forward)
    u.trait = 'Watchful'
    const flank = planPerimeter(b, u)!
    assert(Math.abs(flank.point.y - u.y) > 12)
    assert.equal(u.mind.contacts.length, 0)
  }
})

test('a cautious guard moves a few metres to a protected firing position and checks it again', () => {
  const { b, u, terrain } = checkpoint(0, 'Balanced')
  const wall = piece({ x: u.x + 3, y: u.y, shape: 'vertical' })
  terrain(wall)
  u.trait = 'Cautious'
  decide(b, u, true)
  const post = u.mind.perimeter
  assert(post)
  assert.equal(post.box, wall)
  assert(distance(u, post.stop) > 0.25 && distance(u, post.stop) <= 5)
  assert(inObjective(b, post.stop))
  assert(sight(b.boxes, b.terrain, post.stop, post.point, 1.6, 1.25))
  assert(!sight(b.boxes, b.terrain, post.stop, post.point, 0.73, 1.45))
  Object.assign(u, post.stop)
  b.tick += 9 * hz
  decide(b, u, true)
  assert.equal(u.mind.perimeter?.box, wall)
  assert.equal(distance(u, u.mind.perimeter!.stop), 0)
  terrain()
  decide(b, u, true)
  assert.equal(u.mind.perimeter?.box, undefined)
})

test('contact interrupts the watch and turns an occupied wall into fighting cover', () => {
  const { b, u, terrain } = checkpoint(0, 'Balanced')
  const wall = piece({ x: u.x + 3, y: u.y, shape: 'vertical' })
  terrain(wall)
  u.trait = 'Cautious'
  decide(b, u, true)
  const post = u.mind.perimeter!
  assert.equal(post.box, wall)
  Object.assign(u, post.stop)
  u.face = Math.atan2(post.point.y - u.y, post.point.x - u.x)
  const attacker = b.units.find((v) => v.side !== u.side)!
  Object.assign(attacker, post.point)
  for (let i = 0; i < 10 && !u.target; i++) {
    b.tick += hz / 4
    think(b, u)
  }
  assert.equal(u.target?.s.id, attacker.s.id)
  assert(!u.mind.perimeter)
  assert.equal(u.mind.shelter, wall)
  assert(u.cover && distance(u, u.cover) < 0.2)
})

test('orders, stress, a new checkpoint and earlier rules constrain a perimeter', () => {
  const { b, u, terrain } = checkpoint()
  terrain(piece({ x: u.x + 3, y: u.y, shape: 'vertical' }))
  decide(b, u, true)
  assert.equal(distance(u, u.mind.perimeter!.stop), 0)
  b.order = 'Advance'
  u.goal = { x: u.x + 4, y: u.y }
  decide(b, u, true)
  assert(!u.mind.perimeter)
  u.goal = { ...b.center }
  decide(b, u, true)
  assert(u.mind.perimeter)
  u.stress = 70
  decide(b, u, true)
  assert(!u.mind.perimeter)
  u.stress = 0
  b.center = { x: u.x + 20, y: u.y }
  decide(b, u, true)
  assert(!u.mind.perimeter)
  const old = checkpoint(0, 'Balanced', '0.15.0')
  decide(old.b, old.u, true)
  assert(!old.u.mind.perimeter)
})

test('the perimeter drill spreads out at the live objective and replays from mid-watch', () => {
  const b = new Battle(perimeterDrill(), campaignRules)
  let assignments = 0
  while (b.tick < 11 * hz && !b.outcome) {
    b.step()
    if (perimeterEvent(b, 0)) assignments++
    for (const v of b.allies) {
      const post = v.mind.perimeter
      if (post?.box) assert(protects(b, post.box, post.stop, post.point))
    }
  }
  assert(assignments >= 2)
  const lanes = new Set(b.allies.map((v) => v.mind.perimeter?.lane))
  lanes.delete(undefined)
  assert(lanes.size >= 3)
  assert(b.allies.some((v) => v.mind.perimeter?.box))
  const copy = resume(
    JSON.parse(JSON.stringify({ plan: b.plan, commands: b.orders, rules: b.rules, tick: b.tick })),
    false,
  )
  function snapshot(sim: Battle) {
    return sim.units.map((v) => [v.x, v.y, v.face, v.state, v.mind.perimeter, [...v.mind.posts]])
  }
  assert.deepEqual(snapshot(copy), snapshot(b))
  while (b.tick < 19 * hz && !b.outcome) {
    b.step()
    copy.step()
  }
  assert.deepEqual(snapshot(copy), snapshot(b))
  assert.deepEqual(copy.signals, b.signals)
  assert.deepEqual(copy.events, b.events)
})
