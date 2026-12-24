import test from 'node:test'
import assert from 'node:assert/strict'
import { createCompany } from '../src/campaign'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { addAsset, exchange, issued, outfitted, toggleIssue } from '../src/logistics'
import { Battle } from '../src/sim'
import { considerKit, detonate, smokeBetween } from '../src/ordnance'
import { perceive } from '../src/perception'
import { flightAt, releases } from '../src/trauma'
import { missing } from '../src/body'
import { elevation, Paths } from '../src/arena'

const plan = () => toPlan(defaults(daylight), true)

test('v0.31.0 issues patrol sidearms and leaves v0.30.0 patrols without them', () => {
  const current = new Battle(plan(), '0.31.0')
  const previous = new Battle(plan(), '0.30.0')
  assert.equal(current.revision, 56)
  assert.ok(current.units.some((u) => u.side === 1 && u.sidearm))
  assert.ok(current.units.some((u) => u.side === 0 && u.sidearm))
  assert.ok(previous.units.every((u) => !u.sidearm && u.frags === 0))
})

test('a fragmentation blast wounds a nearby soldier, raises stress and can start a fire', () => {
  const b = new Battle(plan(), '0.31.0')
  const victim = b.units.find((u) => u.side === 1 && !u.reserve)!
  const crate = b.boxes.find((box) => box.kind === 'wood' || box.kind === 'house')
  victim.x = 40
  victim.y = 35
  victim.cover = undefined
  victim.stance = 'Standing'
  const before = victim.stress
  detonate(b, { x: 40.4, y: 35 }, b.units[0], 6.5, 1.55)
  assert.ok(victim.wounds.length > 0 || victim.dead)
  assert.ok(victim.stress > before)
  assert.ok((victim.blasted ?? 0) > 0)
  if (crate) {
    detonate(b, { x: crate.x + crate.w / 2, y: crate.y + crate.d / 2 }, b.units[0], 6.5, 1.55)
    assert.ok(b.ordnance.fires.length > 0)
  }
})

test('smoke between two points reduces sight under v0.31.0 only', () => {
  const b = new Battle(plan(), '0.31.0')
  b.ordnance.smoke.push({ x: 20, y: 20, radius: 7.5, until: b.time + 18 })
  assert.equal(smokeBetween(b, { x: 10, y: 20 }, { x: 30, y: 20 }), 0.28)
  const old = new Battle(plan(), '0.30.0')
  old.ordnance.smoke.push({ x: 20, y: 20, radius: 7.5, until: 18 })
  assert.equal(smokeBetween(old, { x: 10, y: 20 }, { x: 30, y: 20 }), 1)
})

test('a soldier draws the sidearm when a contact closes inside 8 m', () => {
  const b = new Battle(plan(), '0.31.0')
  const shooter = b.units.find((u) => u.side === 0 && !u.reserve)!
  const foe = b.units.find((u) => u.side === 1 && !u.reserve)!
  shooter.x = 30
  shooter.y = 30
  foe.x = 35
  foe.y = 30
  shooter.target = foe
  shooter.lastThreat = b.time
  let drawn = false
  for (let i = 0; i < 40 && !drawn; i++) {
    b.step()
    drawn = shooter.drawn === 'sidearm'
    shooter.target = foe
    foe.x = shooter.x + 4
    foe.y = shooter.y
  }
  assert.equal(shooter.drawn, 'sidearm')
  assert.ok(shooter.sidearm)
})

test('v0.39.0 throws a grenade at a covered contact and holds when a teammate is in the burst', () => {
  const b = new Battle(plan(), '0.39.0')
  const thrower = b.units.find((u) => u.side === 0 && !u.reserve)!
  const foe = b.units.find((u) => u.side === 1 && !u.reserve)!
  const mate = b.units.find((u) => u.side === 0 && !u.reserve && u !== thrower)!
  thrower.x = 24
  thrower.y = 18
  thrower.face = 0
  thrower.frags = 1
  thrower.smokes = 0
  thrower.stress = 20
  thrower.pinned = true
  thrower.nextThrow = 0
  thrower.target = foe
  foe.x = 40
  foe.y = 18
  foe.cover = { x: 39, y: 17 }
  foe.down = false
  for (const other of b.units) {
    if (other === thrower || other === foe || other === mate) continue
    other.x = 8
    other.y = 8 + other.s.id
  }
  mate.x = 12
  mate.y = 18
  mate.lastThrow = -20
  perceive(b, thrower)
  thrower.target = foe
  assert.equal(considerKit(b, thrower), true)
  assert.equal(thrower.frags, 0)
  assert.equal(b.ordnance.flying[0]?.kind, 'frag')

  const held = new Battle(plan(), '0.39.0')
  held.boxes = []
  held.paths = new Paths([])
  const second = held.units.find((u) => u.side === 0 && !u.reserve)!
  const near = held.units.find((u) => u.side === 1 && !u.reserve)!
  const friend = held.units.find((u) => u.side === 0 && !u.reserve && u !== second)!
  second.x = 24
  second.y = 18
  second.face = 0
  second.frags = 1
  second.smokes = 0
  second.stress = 20
  second.pinned = true
  second.nextThrow = 0
  second.target = near
  near.x = 40
  near.y = 18
  near.cover = { x: 39, y: 17 }
  friend.x = 34
  friend.y = 18
  friend.face = 0
  friend.down = false
  for (const other of held.units) {
    if (other === second || other === near || other === friend) continue
    other.x = 8
    other.y = 8 + other.s.id
  }
  perceive(held, second)
  second.target = near
  assert.ok(second.mind.allies.some((ally) => ally.id === friend.s.id))
  assert.equal(considerKit(held, second), false)
  assert.equal(second.frags, 1)
})

test('v0.39.0 keeps the rifle on a lone open contact and throws once that lane is blocked', () => {
  const open = new Battle(plan(), '0.39.0')
  const rifleman = open.units.find((u) => u.side === 0 && !u.reserve)!
  const lone = open.units.find((u) => u.side === 1 && !u.reserve)!
  rifleman.x = 10
  rifleman.y = 18
  rifleman.frags = 1
  rifleman.smokes = 0
  rifleman.stress = 20
  rifleman.shots = 4
  rifleman.pinned = false
  rifleman.moving = false
  rifleman.nextThrow = 0
  rifleman.target = lone
  lone.x = 26
  lone.y = 18
  lone.cover = undefined
  lone.down = false
  for (const other of open.units) {
    if (other === rifleman || other === lone) continue
    other.x = 8
    other.y = 8 + other.s.id
  }
  assert.equal(considerKit(open, rifleman), false)
  assert.equal(rifleman.frags, 1)

  const wall = open.boxes.find((box) => box.kind === 'house' || box.kind === 'masonry' || box.kind === 'wood')
  assert.ok(wall)
  rifleman.x = wall!.x - 8
  rifleman.y = wall!.y + wall!.d / 2
  lone.x = wall!.x + wall!.w + 8
  lone.y = rifleman.y
  rifleman.target = lone
  rifleman.shots = 0
  rifleman.nextThrow = 0
  assert.equal(considerKit(open, rifleman), false)
  assert.equal(rifleman.frags, 1)
  rifleman.shots = 3
  rifleman.nextThrow = 0
  assert.equal(considerKit(open, rifleman), true)
  assert.equal(rifleman.frags, 0)
})

test('v0.37.0 still refuses a grenade while the thrower is pinned', () => {
  const b = new Battle(plan(), '0.37.0')
  const thrower = b.units.find((u) => u.side === 0 && !u.reserve)!
  const foe = b.units.find((u) => u.side === 1 && !u.reserve)!
  thrower.frags = 1
  thrower.pinned = true
  thrower.shots = 4
  thrower.stress = 10
  thrower.target = foe
  thrower.x = 24
  thrower.y = 18
  foe.x = 40
  foe.y = 18
  foe.cover = { x: 39, y: 17 }
  assert.equal(considerKit(b, thrower), false)
  assert.equal(thrower.frags, 1)
})

test('a close v0.39.0 burst tears limbs free and an older burst does not', () => {
  const b = new Battle(plan(), '0.39.0')
  const victim = b.units.find((u) => u.side === 1 && !u.reserve)!
  victim.x = 40
  victim.y = 35
  victim.cover = undefined
  victim.stance = 'Standing'
  detonate(b, { x: 40.3, y: 35 }, b.units[0], 6.5, 1.55)
  assert.ok(victim.dead || victim.down)
  assert.ok(victim.wounds.some((w) => w.severed && w.limb))
  assert.ok(missing(victim, victim.wounds.find((w) => w.severed)!.limb!))
  assert.ok(releases(b).some((piece) => piece.owner === victim.s.id))
  assert.ok(victim.wounds.filter((w) => w.severed).every((w) => w.noticed !== false))
  for (let i = 0; i < 12; i++) b.step()
  const airborne = releases(b).filter((piece) => piece.owner === victim.s.id)
  assert.ok(
    airborne.some((piece) => {
      const flight = flightAt(piece, b.time)
      const z = (flight.start[2] + flight.end[2]) / 2
      return z - elevation(b.terrain, flight.start[0], flight.start[1]) > 0.7
    }),
  )

  const old = new Battle(plan(), '0.38.0')
  const prior = old.units.find((u) => u.side === 1 && !u.reserve)!
  prior.x = 40
  prior.y = 35
  prior.cover = undefined
  prior.stance = 'Standing'
  detonate(old, { x: 40.3, y: 35 }, old.units[0], 6.5, 1.55)
  assert.equal(
    prior.wounds.some((w) => w.severed),
    false,
  )
  assert.equal(releases(old).length, 0)
})

test('a v0.39.0 grenade opens a door and breaches a house wall', () => {
  const b = new Battle(plan(), '0.39.0')
  const door = b.boxes.find((box) => box.part === 'door')
  const wall = b.boxes.find((box) => box.kind === 'house' && box.part === 'wall')
  assert.ok(door && wall)
  detonate(b, { x: door!.x + door!.w / 2, y: door!.y + door!.d / 2 }, b.units[0], 6.5, 1.55)
  assert.equal(b.boxes.includes(door!), false)
  assert.ok((b.environment?.open.length ?? 0) > 0)

  const standing = new Battle(plan(), '0.39.0')
  const face = standing.boxes.find((box) => box.kind === 'house' && box.part === 'wall')!
  detonate(standing, { x: face.x + face.w / 2, y: face.y + face.d / 2 }, standing.units[0], 6.5, 1.55)
  assert.equal(standing.boxes.includes(face), false)
  assert.ok(standing.rubble.length > 0)

  const millPlan = toPlan({ ...defaults(daylight), map: 3 }, true)
  const mill = new Battle(millPlan, '0.39.0')
  const masonry = mill.boxes.find((box) => box.kind === 'masonry' && box.integrity != null)!
  detonate(mill, { x: masonry.x + masonry.w / 2, y: masonry.y + masonry.d / 2 }, mill.units[0], 6.5, 1.55)
  assert.equal(mill.boxes.includes(masonry), false)
  assert.ok(mill.events.some((event) => event.text === 'Mill wall breached'))
})

test('a v0.39.0 grenade breaks a crate the older blast only scorches', () => {
  const b = new Battle(plan(), '0.39.0')
  const crate = b.boxes.find((box) => box.kind === 'wood' && !box.part)
  assert.ok(crate)
  const before = crate!.integrity
  detonate(b, { x: crate!.x + crate!.w / 2, y: crate!.y + crate!.d / 2 }, b.units[0], 6.5, 1.55)
  const left = b.boxes.find((box) => box === crate)
  assert.ok(!left || (left.integrity ?? 0) < (before ?? 0) || b.rubble.length > 0)
  assert.ok(b.ordnance.fires.length > 0)

  const old = new Battle(plan(), '0.38.0')
  const prior = old.boxes.find((box) => box.kind === 'wood' && !box.part)
  assert.ok(prior)
  const integrity = prior!.integrity
  detonate(old, { x: prior!.x + prior!.w / 2, y: prior!.y + prior!.d / 2 }, old.units[0], 6.5, 1.55)
  assert.equal(old.boxes.includes(prior!), true)
  assert.equal(prior!.integrity, integrity)
})

test('sidearm magazines must match the issued pistol and grenades stay limited', () => {
  const c = createCompany(19)
  const worn = issued(c, 0).find((i) => i.slot === 'Sidearm')!
  toggleIssue(c, 0, worn.id)
  const pistol = addAsset(c, 'Sidearm', 'Test', 0)
  const wrong = addAsset(c, 'Sidearm magazine', 'Test', 1)
  const right = addAsset(c, 'Sidearm magazine', 'Test', 0)
  toggleIssue(c, 0, pistol.id)
  assert.equal(typeof exchange(c, 0, wrong), 'string')
  assert.equal(pistol.holder, 0)
  if (right.holder == null) toggleIssue(c, 0, right.id)
  assert.equal(right.holder, 0)
  const soldier = outfitted(c, c.team[0])
  assert.equal(soldier.equipment?.sidearm?.model, 0)
  assert.ok((soldier.equipment?.sidearm?.magazines.length ?? 0) >= 1)
  for (const grenade of issued(c, 0).filter((i) => i.slot === 'Grenade')) toggleIssue(c, 0, grenade.id)
  const first = addAsset(c, 'Grenade', 'Test', 0)
  const second = addAsset(c, 'Grenade', 'Test', 0)
  const third = addAsset(c, 'Grenade', 'Test', 0)
  toggleIssue(c, 0, first.id)
  toggleIssue(c, 0, second.id)
  assert.match(String(exchange(c, 0, third)), /Two grenades/)
  assert.equal(issued(c, 0).filter((i) => i.slot === 'Grenade').length, 2)
})
