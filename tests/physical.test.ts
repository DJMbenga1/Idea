import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle, hz, resume } from '../src/sim'
import { defaults, toPlan } from '../src/scenario'
import { freshArmor, plateAt, strikePlate } from '../src/armor'
import { impactFrame } from '../src/impactView'
import { bodyHit, castBody, mix, pose } from '../src/body'
import { exchange, loadKg, malfunction, settleWeapon } from '../src/handling'
import { moveUnit } from '../src/motion'
import { advanceRounds, fly } from '../src/physics'
import { sampleFlight } from '../src/ballistics'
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
  assert.ok(second[0].speed > second[1].speed)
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

test('the first arrival breaks a barricade even when queued last, with no pass through intact stone', () => {
  for (const reverse of [true, false]) {
    const { b, u, v, launch } = lane()
    v.x = 21
    b.boxes = [{ kind: 'stone', x: 19.5, y: 32, w: 1, d: 6, h: 2, integrity: 0.5 }]
    const shot = (x: number) => Object.assign(launch(), { x, y: 35, z: 1.2, vx: 700, vy: 0, vz: 0 })
    const far = shot(7),
      near = shot(18)
    if (reverse) b.rounds.reverse()
    b.step()
    assert.equal(near.shot.contacts[0].surface, 'stone')
    assert.equal(near.shot.contacts[0].remaining, 0)
    assert.equal(far.shot.contacts[0].surface, b.name(v) + ' · front plate')
    assert.equal(far.shot.contacts[0].outcome, 'Winded')
    assert.ok(far.shot.contacts[0].seconds > near.shot.contacts[0].seconds)
    assert.equal(far.shot.contacts[0].tick, near.shot.contacts[0].tick)
    assert.equal(near.shot.closePasses.length, 0)
    assert.equal(u.pins, 0)
    assert.equal(b.rubble.length, 1)
  }
})

test('an intervening round can break cover while the first round slows in wood', () => {
  const { b, launch } = lane()
  const wood = piece({ shape: 'crate', x: 14, y: 35 })
  const wall = piece({ shape: 'vertical', x: 20, y: 35 })
  wall.integrity = 0.5
  b.boxes = [wood, wall]
  const first = Object.assign(launch(), { x: 10, y: 35, z: 1, vx: 700, vy: 0, vz: 0 })
  const other = Object.assign(launch(), { x: 15, y: 33, z: 1, vx: 700, vy: 0, vz: 0 })
  const live = advanceRounds(b, b.rounds, 1 / hz)
  assert.equal(live.length, 1)
  assert.equal(live[0], first)
  assert.deepEqual(
    first.shot.contacts.map((c) => c.surface),
    ['wood'],
  )
  assert.equal(other.shot.contacts[0].surface, 'stone')
  assert.ok(first.shot.contacts[0].seconds < other.shot.contacts[0].seconds)
  assert.ok(first.x > wall.x + wall.w)
})

test('near misses wait for closest approach, respect intervening cover and count only once', () => {
  for (const covered of [true, false]) {
    const { b, u, v, launch } = lane()
    if (covered) b.boxes = [{ kind: 'masonry', x: 19, y: 35.5, w: 6, d: 0.5, h: 2 }]
    const r = Object.assign(launch(), { x: 10, y: 35, z: 1, vx: 500, vy: 0, vz: 0 })
    Object.assign(v, { x: 22, y: 36.5 })
    fly(b, r, 0.022)
    assert.equal(u.pins, 0)
    assert.equal(Boolean(r.shot.pass), false)
    fly(b, r, 0.01)
    fly(b, r, 0.01)
    assert.equal(r.shot.closePasses.length, covered ? 0 : 1)
    assert.equal(u.pins > 0, !covered)
    assert.equal(r.shot.pass?.gap, 1.5)
    assert.equal(r.shot.pass?.side, -1)
    assert.ok(r.shot.pass!.movement > 0)
    assert.equal(r.shot.aim.x, 50)
  }
})

test('scrubbing interpolates distance in flight and applies each energy loss exactly at contact', () => {
  const { b, launch } = lane()
  b.boxes = [piece({ shape: 'crate', x: 15, y: 35 }), piece({ shape: 'vertical', x: 20, y: 35 })]
  const r = launch()
  Object.assign(r, { z: 1, vx: 700, vy: 0, vz: 0 })
  b.fly(r)
  const { shot } = r
  const snapshot = structuredClone(shot)
  const [wood, stone] = shot.contacts
  assert.equal(wood.tick, stone.tick)
  assert.ok(wood.seconds < stone.seconds && wood.speed > stone.speed)
  const mid = sampleFlight(shot, (wood.seconds + stone.seconds) / 2)
  assert.ok(Math.abs(mid.x - (wood.x + stone.x) / 2) < 1e-8)
  assert.ok(sampleFlight(shot, wood.seconds - 1e-6).energy > wood.after)
  assert.equal(sampleFlight(shot, wood.seconds).energy, wood.after)
  assert.equal(sampleFlight(shot, stone.seconds).energy, 0)
  assert.equal(sampleFlight(shot, -1).meters, 0)
  assert.equal(sampleFlight(shot, 100).meters, shot.meters)
  assert.deepEqual(shot, snapshot)
})

test('a sideways barrier only prevents a stress response while it stands', () => {
  for (const early of [true, false]) {
    const { b, v, launch } = lane()
    Object.assign(v, { x: 22, y: 36.5 })
    b.boxes = [{ kind: 'stone', x: 19, y: 35.5, w: 6, d: 0.8, h: 2, integrity: 0.5 }]
    const passing = Object.assign(launch(), { x: 10, y: 35, z: 1, vx: 700, vy: 0, vz: 0 })
    const breaker = Object.assign(launch(), { x: 20, y: early ? 34 : 20, z: 1, vx: 0, vy: 700, vz: 0 })
    advanceRounds(b, b.rounds, 1 / hz)
    assert.equal(breaker.shot.contacts[0].remaining, 0)
    assert.equal(passing.shot.closePasses.length, early ? 1 : 0)
  }
})

test('the first arrival spends plate strength before a later arrival penetrates', () => {
  const { b, v, launch } = lane()
  const shot = (x: number) => Object.assign(launch(), { x, y: 35, z: 1.2, vx: 800, vy: 0, vz: 0 })
  const far = shot(34),
    near = shot(44)
  advanceRounds(b, b.rounds, 1 / hz)
  assert.equal(near.shot.contacts[0].result, 'Stopped')
  assert.ok(near.shot.contacts[0].remaining! > 0)
  assert.deepEqual(
    far.shot.contacts.map((c) => c.result),
    ['Penetrated', 'Hit'],
  )
  assert.equal(v.plates.front, 0)
  assert.equal(v.plates.back, 1)
})

test('adjacent plate zones can stop a follow-up that would penetrate the original zone', () => {
  for (const shift of [0, -0.1]) {
    const { b, v, launch } = lane()
    function hit(offset: number) {
      const r = Object.assign(launch(), { x: 44, y: 35 + offset, z: 1.2, vx: 800, vy: 0, vz: 0 })
      assert.equal(b.fly(r), false)
      return r.shot
    }
    const first = hit(0)
    const saved = structuredClone(first)
    const zone = first.impact!.strike.contact!.zone
    const strength = v.armor.front[zone]
    assert.ok(strength > 0 && strength < 1)
    const second = hit(shift)
    assert.equal(second.impact?.strike.contact?.face, 'front')
    if (shift) {
      assert.notEqual(second.impact!.strike.contact!.zone, zone)
      assert.ok(second.impact!.before! > strength && second.impact!.before! < 1)
      assert.equal(second.contacts[0].result, 'Stopped')
      assert.equal(v.bleeding, 0)
    } else {
      assert.equal(second.impact?.before, strength)
      assert.equal(second.contacts[0].result, 'Penetrated')
      assert.ok(v.bleeding > 0)
    }
    assert.equal(v.armor.front[0], 1)
    assert.ok(v.armor.back.every((n) => n === 1))
    assert.deepEqual(first, saved)
  }
})

test('a breach passes later rounds without consuming more armor or creating a second plate hit', () => {
  const { b, v, launch } = lane()
  const r = Object.assign(launch(), { x: 44, y: 35, z: 1.2, vx: 800, vy: 0, vz: 0 })
  v.armor.front.fill(0)
  b.fly(r)
  assert.equal(r.shot.impact?.before, 0)
  assert.equal(r.shot.impact?.incident, r.shot.impact?.residual)
  assert.deepEqual(
    r.shot.contacts.map((c) => c.result),
    ['Hit'],
  )
  assert.match(r.shot.contacts[0].surface, /breached zone/)
  assert.equal(v.wounds.length, 1)
  assert.ok(v.armor.back.every((n) => n === 1))
})

test('the plate grid follows the spine and clips corners, including in a prone pose', () => {
  const { u } = lane()
  const front = bodyHit(u, 0, [2, 0, 1.2], [-4, 0, 0], 1)
  const back = bodyHit(u, 0, [-2, 0, 1.2], [4, 0, 0], 1)
  assert.equal(front?.contact?.zone, 7)
  assert.equal(back?.contact?.zone, 7)
  assert.equal(plateAt(0.11, 1.02, 0.12, -1), undefined)
  assert.equal(plateAt(-0.1, 0.88, 0.12, -1)?.zone, 0)
  assert.equal(plateAt(0.1, 0.42, -0.12, 1)?.zone, 8)
  assert.equal(plateAt(0, 0.7, 0.12, 1), undefined)
  u.stance = 'Prone'
  const prone = bodyHit(u, 0, [0, 0, 2], [0, 0, -3], 1)
  assert.equal(prone?.contact?.face, 'back')
  assert.ok(prone!.contact!.incidence > 0.95)
})

test('a grazing plate contact traverses more material and only edge neighbors share damage', () => {
  const direct = freshArmor()
  const oblique = freshArmor()
  const central = plateAt(0, 0.7, 0.15, -1)!
  const energy = strikePlate(direct.front, central, 0.96, 1.25)
  assert.ok(energy > 0)
  assert.equal(direct.front[4], 0)
  assert.equal(strikePlate(oblique.front, { ...central, incidence: 0.7 }, 0.96, 1.25), 0)
  assert.ok(oblique.front[4] > 0)
  for (const i of [0, 2, 6, 8]) assert.equal(oblique.front[i], 1)
  for (const i of [1, 3, 5, 7]) assert.ok(oblique.front[i] > oblique.front[4] && oblique.front[i] < 1)
  const opened = structuredClone(direct)
  assert.equal(strikePlate(direct.front, central, 0.8, 1), 0.8)
  assert.deepEqual(direct, opened)
})

test('a selected contact separates plate and body energy at the same time', () => {
  const { b, v, launch } = lane()
  v.armor.front.fill(0.42)
  const r = Object.assign(launch(), { x: 44, y: 35, z: 1.2, vx: 800, vy: 0, vz: 0 })
  b.fly(r)
  const [plate, body] = r.shot.contacts
  assert.equal(plate.seconds, body.seconds)
  assert.equal(plate.after, body.before)
  assert.ok(plate.after > 0)
  assert.equal(sampleFlight(r.shot, plate.seconds, 0).energy, plate.after)
  assert.equal(sampleFlight(r.shot, body.seconds, 1).energy, 0)
  assert.equal(sampleFlight(r.shot, body.seconds).energy, 0)
  assert.ok(sampleFlight(r.shot, body.seconds - 1e-6, 0).energy > plate.after)
  assert.equal(r.shot.impact?.residual, plate.after)
  assert.equal(r.shot.impact?.incident, plate.before)
})

test('a hit freezes the original pose, including occluding limbs, for both impact views', () => {
  const { b, v, launch } = lane()
  const r = Object.assign(launch(), { x: 44, y: 35, z: 1.3, vx: 800, vy: 0, vz: 0 })
  b.fly(r)
  const impact = r.shot.impact!
  assert.equal(impact.strike.region, 'forearm')
  assert.equal(impact.before, undefined)
  const saved = structuredClone(impact)
  v.stance = 'Prone'
  v.face += 1.3
  v.armor.front.fill(0)
  assert.deepEqual(impact, saved)
  for (const profile of [false, true]) {
    const { x, y, origin, ray, candidates } = impactFrame(impact, profile, 220)
    assert.ok(x > 0 && x < 220 && y > 0 && y < 220)
    const body = impact.strike.body
    for (let i = 4; i < 220; i += 11)
      for (let j = 4; j < 220; j += 11) {
        const start = origin(i, j)
        assert.deepEqual(castBody(body, start, ray, 6, candidates(i, j)), castBody(body, start, ray, 6))
      }
    if (!profile) {
      const hit = castBody(body, origin(x, y), ray, 6)!
      assert.equal(hit.index, impact.strike.index)
      hit.point.forEach((p, i) => assert.ok(Math.abs(p - impact.strike.point[i]) < 1e-8))
    }
  }
})

test('rewinding through a seeded plate penetration hides the future hit and reconstructs the damage', () => {
  const plan = toPlan({ ...defaults(), seed: 42846 })
  const battle = new Battle(plan)
  while (!battle.outcome) battle.step()
  const shot = battle.units[3].shotLog[3]
  const target = battle.units[4]
  const hit = shot.impact!
  assert.equal(hit.victim, target.s.id)
  assert.equal(hit.strike.contact?.zone, 7)
  assert.equal(hit.armor?.front[7], 0)
  assert.ok(hit.residual > 0 && hit.residual < 0.02)
  assert.equal(
    hit.armor?.back.every((n) => n === 1),
    true,
  )
  const replay = resume({ plan, tick: shot.endTick! - 1, commands: [] }, false)
  const air = replay.units[3].shotLog[3]
  assert.ok(air)
  assert.equal(Boolean(air.impact), false)
  assert.equal(replay.units[4].armor.front[7], 1)
  replay.step()
  assert.deepEqual(air, shot)
  assert.deepEqual(replay.units[4].armor, hit.armor)
  assert.notEqual(replay.units[4].armor.front, air.impact?.armor?.front)
})
