import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle, hz, resume } from '../src/sim'
import { defaults, toPlan } from '../src/scenario'
import { bodyHit, mix, pose } from '../src/body'
import { exchange, loadKg, malfunction, settleWeapon } from '../src/handling'
import { moveUnit } from '../src/motion'
import { fly } from '../src/physics'
import { weapons } from '../src/model'
import { piece } from '../src/arena'

function lane() {
  const s = defaults()
  for (const team of s.teams) team.roster.length = 1
  const b = new Battle(toPlan(s))
  b.boxes = []
  const [u, v] = b.units
  Object.assign(u, { x: 10, y: 35, target: v, nextThink: Infinity })
  Object.assign(v, { x: 50, y: 35, target: u, nextThink: Infinity })
  b.rng = () => 0.5
  function launch() {
    b.fire(u, v)
    return b.rounds.at(-1)!
  }
  return { b, u, v, launch }
}

test('moving bones cover the whole limb and the chest has exposed margins', () => {
  const { u } = lane()
  u.moving = true
  u.travel = 1.8
  const l = pose(u, 0).limbs[0]
  for (const t of [0.1, 0.49, 0.86]) {
    const p = mix(l.knee, l.boot, t)
    assert.equal(bodyHit(u, 0, [p[0], p[1] - 1, p[2]], [0, 1, 0], 1)?.limb, 'left leg')
  }
  u.moving = false
  assert.equal(bodyHit(u, 0, [2, 0, 1.2], [-4, 0, 0], 1)?.plate, 'front')
  assert.equal(bodyHit(u, 0, [-2, 0, 1.2], [4, 0, 0], 1)?.plate, 'back')
  const edge = bodyHit(u, 0, [-2, 0.15, 1.2], [4, 0, 0], 1)
  assert.equal(edge?.part, 'torso')
  assert.equal(edge?.plate, undefined)
  assert.equal(bodyHit(u, 0, [2, 0, 1.3], [-4, 0, 0], 1)?.region, 'forearm')
  u.stance = 'Prone'
  assert.equal(bodyHit(u, 0, [0, 0, 2], [0, 0, -3], 1)?.plate, 'back')
})

test('a plate stops the first round, then passes residual energy without damaging the other face', () => {
  const { b, v, launch } = lane()
  const hit = () => {
    const r = launch()
    Object.assign(r, { x: 44, y: 35, z: 1.2, vx: 800, vy: 0, vz: 0 })
    assert.equal(b.fly(r), false)
    return r.shot.contacts
  }
  assert.equal(hit()[0].result, 'Stopped')
  assert.equal(v.bleeding, 0)
  assert.ok(v.plates.front > 0 && v.plates.front < 1)
  const second = hit()
  assert.deepEqual(
    second.map((c) => c.result),
    ['Penetrated', 'Hit'],
  )
  assert.equal(second[0].after, second[1].before)
  assert.ok(v.bleeding > 0)
  assert.equal(v.plates.back, 1)
  assert.equal(v.plates.front, 0)
})

test('a round crossing two materials pays for the entire chord once even across ticks', () => {
  function trace(width: number, dt: number) {
    const { b, launch } = lane()
    const wood = piece({ shape: 'crate', x: 15, y: 35 })
    wood.w = width
    const wall = piece({ shape: 'vertical', x: 22, y: 35 })
    b.boxes = [wall, wood]
    const r = launch()
    Object.assign(r, { x: 10, y: 35, z: 1, vx: 700, vy: 0, vz: 0 })
    for (let i = 0; i < 20 && fly(b, r, dt); i++) b.tick++
    const [first, last] = r.shot.contacts
    assert.deepEqual(
      r.shot.contacts.map((c) => c.result),
      ['Penetrated', 'Stopped'],
    )
    assert.equal(first.surface, 'wood')
    assert.ok(Math.abs(first.thickness! - width) < 0.001)
    assert.equal(last.surface, 'stone')
    assert.ok(last.before <= first.after)
    assert.ok(wall.integrity! < 6)
    return first.after
  }
  assert.ok(trace(0.5, 0.025) > trace(2, 0.025))
  assert.ok(Math.abs(trace(2, 0.007) - trace(2, 0.025)) < 0.0001)
})

test('the top face reflects a shallow descending round and the remaining tick is simulated', () => {
  const { b, launch } = lane()
  b.boxes = [piece({ shape: 'horizontal', x: 15, y: 35 })]
  const r = launch()
  Object.assign(r, { x: 10, y: 35, z: 1.14, vx: 700, vy: 0, vz: -14 })
  assert.ok(b.fly(r))
  const [contact] = r.shot.contacts
  assert.equal(contact.result, 'Deflected')
  assert.ok(r.vz > 0 && r.z > contact.z && r.x > contact.x)
  assert.ok(r.energy < contact.before && r.energy > 0)
  assert.ok(Math.abs(r.shot.seconds - 1 / hz) < 1e-8)
})

test('magazine swaps preserve partials, and stoppages distinguish ejected duds from feed delays', () => {
  const { b, u, launch } = lane()
  u.spares = [6, 12, 8]
  u.mag = 4
  exchange(u)
  assert.equal(u.mag, 12)
  assert.deepEqual(u.spares, [6, 4, 8])
  assert.equal(u.ammo, 18)
  const kg = loadKg(u)
  b.rng = () => 0
  assert.ok(malfunction(b, u))
  assert.equal(u.fault, 'Misfire')
  assert.equal(u.mag, 11)
  assert.ok(loadKg(u) < kg)
  launch()
  assert.equal(b.rounds.length, 0)
  const delay = u.jam
  for (let i = 0; i < 4 * hz && u.jam; i++) b.update(u)
  assert.equal(u.fault, undefined)
  u.heat = 1
  b.rng = () => 0.02
  assert.ok(malfunction(b, u))
  assert.equal(u.fault, 'Feed jam')
  assert.ok(u.jam > delay)
  assert.equal(u.mag, 11)
  assert.equal(u.duds, 1)
})

test('separate rounds launch at the barrel with residual recoil, lose speed and drop under gravity', () => {
  const { b, u, launch } = lane()
  const first = launch()
  assert.ok(first.x > u.x)
  assert.equal(first.shot.rise, 0)
  const second = launch()
  assert.ok(second.shot.rise > 0 && second.shot.drift !== 0)
  assert.notEqual(second.vy, first.vy)
  const { x, vz } = first
  const speed = Math.hypot(first.vx, first.vy, first.vz)
  assert.ok(Math.abs(speed - weapons[u.s.gun].speed) < 0.01)
  assert.ok(b.fly(first))
  assert.ok(first.vz < vz && first.x > x && first.energy < 1)
  assert.ok(Math.hypot(first.vx, first.vy, first.vz) < speed)
  assert.equal(second.shot.meters, 0)
  settleWeapon(u, 1)
  assert.ok(u.rise < 0.001 && Math.abs(u.drift) < 0.001)
  b.finish('Timed out')
  assert.equal(second.shot.contacts[0].result, 'Battle ended')
})

test('equipment slows acceleration, adds exertion and destabilizes reversals without clipping walls', () => {
  function sprint(plates: boolean) {
    const { b, u } = lane()
    u.s.plates = plates
    const p = { x: 30, y: 35 }
    moveUnit(b, u, p, 1 / hz)
    const start = u.velocity.x
    for (let i = 0; i < 40; i++) moveUnit(b, u, p, 1 / hz)
    assert.ok(u.velocity.x > start)
    return { u, b, start }
  }
  const light = sprint(false),
    heavy = sprint(true)
  assert.ok(light.start > heavy.start && light.u.travel > heavy.u.travel)
  assert.ok(light.u.fatigue < heavy.u.fatigue)
  const { u, b } = heavy
  const last = u.x,
    balance = u.balance
  moveUnit(b, u, { x: 5, y: u.y }, 1 / hz)
  assert.ok(u.x > last && u.balance < balance)
  b.boxes = [piece({ shape: 'vertical', x: u.x + 0.89, y: u.y })]
  const x = u.x
  moveUnit(b, u, undefined, 1 / hz)
  assert.equal(u.x, x)
  assert.equal(u.velocity.x, 0)
})

test('a rewind during flight has no future impacts and reproduces every shot and magazine', () => {
  const plan = toPlan(defaults())
  const b = new Battle(plan)
  while (!b.rounds.length && !b.outcome) b.step()
  const tick = b.tick
  const shooter = b.units.indexOf(b.rounds[0].from)
  const snapshot = structuredClone(b.units[shooter].shotLog)
  while (!b.outcome) b.step()
  const copy = resume({ plan, tick, commands: [] }, false)
  assert.deepEqual(copy.units[shooter].shotLog, snapshot)
  assert.equal(copy.rounds[0].shot.endTick, undefined)
  while (!copy.outcome) copy.step()
  for (const [i, u] of b.units.entries()) {
    assert.equal(u.shots, u.shotLog.length)
    assert.ok(u.shotLog.every((s) => s.endTick != null && s.contacts.length > 0))
    assert.deepEqual(copy.units[i].shotLog, u.shotLog)
    assert.deepEqual(copy.units[i].spares, u.spares)
    assert.deepEqual(copy.units[i].plates, u.plates)
    assert.equal(u.mag + u.ammo + u.shots + u.duds, 5 * weapons[u.s.gun].mag)
  }
})
