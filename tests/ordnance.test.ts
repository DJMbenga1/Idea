import test from 'node:test'
import assert from 'node:assert/strict'
import { createCompany } from '../src/campaign'
import { daylight } from '../src/environment'
import { defaults, toPlan } from '../src/scenario'
import { addAsset, exchange, issued, outfitted, toggleIssue } from '../src/logistics'
import { Battle } from '../src/sim'
import { detonate, smokeBetween } from '../src/ordnance'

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
