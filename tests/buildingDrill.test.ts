import { test } from 'node:test'
import assert from 'node:assert/strict'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { inside } from '../src/arena'
import { considerCorner, holdingDrill, openDoor } from '../src/buildings'
import { intention, lookAt } from '../src/judgment'
import { moveUnit } from '../src/motion'

function village(rules: '0.33.0' | '0.34.0' = '0.34.0', count = 2) {
  const setup = defaults(daylight)
  setup.map = 0
  setup.teams[0].roster.length = count
  setup.teams[1].roster.length = 2
  return new Battle(toPlan(setup, true), rules)
}

function westDoor(b: Battle) {
  const home = b.environment!.homes[0]
  const door = b.boxes.find((box) => {
    if (box.part !== 'door' || box.upper) return false
    const mid = { x: box.x + box.w / 2, y: box.y + box.d / 2 }
    return inside(home, mid, -0.6) && box.x < home.x + 1
  })!
  return { home, door, mid: { x: door.x + door.w / 2, y: door.y + door.d / 2 } }
}

test('v0.34.0 pauses at a threatened house door before opening it', () => {
  const b = village()
  const u = b.units[0]
  const { door, mid } = westDoor(b)
  Object.assign(u, {
    x: mid.x - 0.7,
    y: mid.y,
    goal: { x: mid.x + 1.4, y: mid.y },
  })
  u.lastThreat = b.time
  assert.equal(openDoor(b, u, { x: mid.x + 0.4, y: mid.y }), true)
  assert.ok(b.boxes.includes(door))
  assert.equal(u.mind.doorCheck?.reason, 'Pause at the door, pie the opening, then enter.')
  assert.equal(intention(b, u).title, 'Check doorway')
  assert.equal(lookAt(b, u)?.x, mid.x)
})

test('v0.33.0 still opens a threatened house door on contact', () => {
  const b = village('0.33.0')
  const u = b.units[0]
  const { door, mid } = westDoor(b)
  Object.assign(u, {
    x: mid.x - 0.7,
    y: mid.y,
    goal: { x: mid.x + 1.4, y: mid.y },
    target: b.units.find((v) => v.side === 1),
  })
  assert.equal(openDoor(b, u, { x: mid.x + 0.4, y: mid.y }), false)
  assert.equal(b.boxes.includes(door), false)
})

test('v0.34.0 opens the door after the pie and then clears the room', () => {
  const b = village('0.34.0', 1)
  const u = b.units[0]
  const { door, mid } = westDoor(b)
  Object.assign(u, {
    x: mid.x - 0.7,
    y: mid.y,
    goal: { x: mid.x + 1.4, y: mid.y },
    target: b.units.find((v) => v.side === 1),
  })
  openDoor(b, u, { x: mid.x + 0.4, y: mid.y })
  b.tick = Math.ceil((u.mind.doorCheck!.until + 0.05) * 40)
  assert.equal(openDoor(b, u, { x: mid.x + 0.4, y: mid.y }), false)
  assert.equal(b.boxes.includes(door), false)
  assert.equal(u.mind.roomCheck?.reason, 'Clear the near corner of the room before crossing it.')
  assert.equal(holdingDrill(b, u), true)
})

test('v0.34.0 holds a threatened door until a visible teammate stacks', () => {
  const b = village()
  const [u, mate] = [b.units[0], b.units[1]]
  const { mid } = westDoor(b)
  Object.assign(u, {
    x: mid.x - 0.7,
    y: mid.y,
    goal: { x: mid.x + 1.4, y: mid.y },
    target: b.units.find((v) => v.side === 1),
  })
  Object.assign(mate, { x: mid.x - 5.2, y: mid.y })
  openDoor(b, u, { x: mid.x + 0.4, y: mid.y })
  b.tick = Math.ceil((u.mind.doorCheck!.until + 0.05) * 40)
  assert.equal(openDoor(b, u, { x: mid.x + 0.4, y: mid.y }), true)
  assert.equal(u.mind.doorCheck?.reason, 'Hold the door until a teammate stacks on the opening.')
})

test('v0.34.0 pies a corner before leaving cover under threat', () => {
  const b = village('0.34.0', 1)
  const u = b.units[0]
  const foe = b.units.find((v) => v.side === 1)!
  const wall = b.boxes.find((box) => box.kind === 'masonry' || box.kind === 'stone' || box.part === 'wall')!
  Object.assign(u, {
    x: wall.x - 0.9,
    y: wall.y + wall.d / 2,
    cover: { x: wall.x - 0.9, y: wall.y + wall.d / 2 },
    target: foe,
  })
  u.mind.shelter = wall
  Object.assign(foe, { x: wall.x + wall.w + 4, y: wall.y + wall.d / 2 })
  const steppedOut = { x: wall.x + wall.w + 0.9, y: wall.y + wall.d / 2 }
  assert.equal(considerCorner(b, u, steppedOut), true)
  assert.equal(intention(b, u).title, 'Pie corner')
  const x = u.x
  moveUnit(b, u, steppedOut, 0.05)
  assert.equal(u.x, x)
})
