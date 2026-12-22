import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle, hz, resume } from '../src/sim'
import { defaults, toPlan } from '../src/scenario'
import { freshArmor, plateAt, strikePlate } from '../src/armor'
import { impactFrame } from '../src/impactView'
import { bodyHit, castBody, collisionBody, mix, pose, type Vec } from '../src/body'
import { advanceReload, beginReload } from '../src/feed'
import { loadKg, malfunction, settleWeapon } from '../src/handling'
import { moveUnit } from '../src/motion'
import { advanceRounds, fly } from '../src/physics'
import { sampleFlight, surface } from '../src/ballistics'
import { weapons } from '../src/model'
import { building, clear, foundation, Paths, piece, sight } from '../src/arena'
import { damageCover, integrityAt } from '../src/destruction'
import { occurred } from '../src/review'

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
    assert.ok(wall.integrity! < 3)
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
  u.spares.length = 3
  for (const [i, n] of [6, 12, 8].entries()) u.spares[i].rounds = n
  u.inserted!.rounds = 3
  const retained = u.chamber
  assert.ok(beginReload(b, u, 3))
  advanceReload(b, u, 3)
  assert.equal(u.mag, 13)
  assert.equal(u.chamber, retained)
  assert.equal(u.inserted!.rounds, 12)
  assert.deepEqual(
    u.spares.map((m) => m.rounds),
    [6, 8, 3],
  )
  assert.equal(u.ammo, 17)
  const kg = loadKg(u)
  b.rng = () => 0
  assert.ok(malfunction(b, u))
  assert.equal(u.fault, 'Misfire')
  assert.equal(u.mag, 12)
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
  assert.equal(u.mag, 12)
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
    // The unversioned simulation kept 45 rounds per RPK magazine.
    assert.equal(u.mag + u.ammo + u.shots + u.duds, 5 * (u.s.gun === 3 ? 45 : weapons[u.s.gun].mag))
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
  // The second round must open the same section as the first.
  const other = Object.assign(launch(), { x: 16, y: 34.7, z: 1, vx: 700, vy: 0, vz: 0 })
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
    const breaker = Object.assign(launch(), { x: 22, y: early ? 34 : 20, z: 1, vx: 0, vy: 700, vz: 0 })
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

test('an open front zone passes the round and the rear plate catches it on exit', () => {
  const { b, v, launch } = lane()
  const r = Object.assign(launch(), { x: 44, y: 35, z: 1.2, vx: 800, vy: 0, vz: 0 })
  v.armor.front.fill(0)
  b.fly(r)
  assert.equal(r.shot.impact?.before, 0)
  assert.equal(r.shot.impact?.incident, r.shot.impact?.residual)
  assert.deepEqual(
    r.shot.contacts.map((c) => c.result),
    ['Through', 'Stopped'],
  )
  assert.match(r.shot.contacts[0].surface, /breached zone/)
  assert.equal(v.wounds.length, 1)
  assert.match(r.shot.contacts[1].surface, /back plate on exit/)
  assert.ok(v.armor.back.some((n) => n < 1))
  assert.ok(v.armor.front.every((n) => n === 0))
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
  const plan = toPlan({ ...defaults(), map: 0, seed: 42827 })
  const battle = new Battle(plan, '0.6.11')
  while (!battle.outcome) battle.step()
  const shot = battle.units[7].shotLog[3]
  const target = battle.units[0]
  const hit = shot.impact!
  assert.equal(hit.victim, target.s.id)
  assert.equal(hit.strike.contact?.zone, 5)
  assert.equal(hit.armor?.front[5], 0)
  assert.ok(hit.residual > 0 && hit.residual < 0.07)
  assert.equal(
    hit.armor?.back.every((n) => n === 1),
    true,
  )
  const replay = resume({ plan, rules: battle.rules, tick: shot.endTick! - 1, commands: [] }, false)
  const air = replay.units[7].shotLog[3]
  assert.ok(air)
  assert.equal(Boolean(air.impact), false)
  assert.equal(replay.units[0].armor.front[5], 1)
  replay.step()
  assert.deepEqual(air, shot)
  assert.deepEqual(replay.units[0].armor, hit.armor)
  assert.notEqual(replay.units[0].armor.front, air.impact?.armor?.front)
})

test('a descending sight line intersects the top of a low wall from either direction', () => {
  const { b, launch } = lane()
  const wall = piece({ shape: 'vertical', x: 20, y: 35 })
  const high = { x: 18, y: 35 },
    low = { x: 22, y: 35 }
  for (const [aim, visible] of [
    [0.48, false],
    [0.9, true],
  ] as const) {
    assert.equal(sight([wall], b.map, high, low, 1.6, aim), visible)
    assert.equal(sight([wall], b.map, low, high, aim, 1.6), visible)
    const r = Object.assign(launch(), high, { z: 1.6 })
    const hit = surface(b.map, r, [4, 0, aim - 1.6], wall, 1)
    assert.equal(hit?.normal, visible ? undefined : 2)
  }
})

test('a breach admits a later round on the same tick while the next section still stops one', () => {
  const { b, u, v, launch } = lane()
  const wall = piece({ shape: 'vertical', x: 20, y: 35 })
  wall.integrity = 0.5
  b.boxes = [wall]
  const fire = (x: number, y: number, energy = 1) =>
    Object.assign(launch(), { x, y, z: 0.8, vx: 700, vy: 0, vz: 0, energy })
  const through = fire(7, 35),
    flank = fire(8, 33, 0.2),
    breaker = fire(18, 35)
  u.cover = { x: 18.68, y: 35 }
  v.cover = { x: 21.32, y: 33 }
  u.mind.shelter = v.mind.shelter = wall
  const live = advanceRounds(b, [through, flank, breaker], 1 / hz)
  assert.equal(live.length, 1)
  assert.equal(live[0], through)
  assert.ok(through.x > 21)
  assert.equal(through.shot.contacts.length, 0)
  const first = breaker.shot.contacts[0].damage!
  const second = flank.shot.contacts[0].damage!
  assert.equal(first.section, 1)
  assert.equal(first.marks.length, 1)
  assert.equal(second.marks.length, 2)
  assert.equal(second.section, 0)
  assert.equal(flank.shot.contacts[0].result, 'Stopped')
  assert.ok(first.health[0] > second.health[0] && second.health[0] > 0)
  assert.deepEqual(first.health, [first.before, 0, first.before])
  assert.equal(b.boxes.length, 2)
  assert.equal(b.rubble.length, 1)
  const gap = b.rubble[0]
  assert.deepEqual([gap.x, gap.y, gap.w, gap.d, gap.shot, gap.contact], [19.5, 34, 1, 2, 2, 0])
  assert.equal(u.cover, undefined)
  assert.equal(u.mind.shelter, undefined)
  assert.equal(v.mind.shelter, b.boxes[0])
  assert.ok(v.cover)
  for (const y of [33, 35, 37]) {
    const a = { x: 18, y },
      c = { x: 22, y }
    assert.equal(clear(b.boxes, a, c, 0, 0.38), y === 35)
    assert.equal(sight(b.boxes, b.map, a, c, 0.7, 0.7), y === 35)
  }
  b.rounds = live
  b.step()
  assert.equal(b.paths.boxes, b.boxes)
  assert.deepEqual(b.paths.find({ x: 18, y: 35 }, { x: 22, y: 35 }), [{ x: 22, y: 35 }])
})

test('successive gaps keep the original foundation, local wear and contact history on a hillside', () => {
  const wall = piece({ shape: 'horizontal', x: 34, y: 24 })
  wall.w = 7
  const base = foundation(2, wall)
  const hit = (box: typeof wall, x: number, energy: number) =>
    damageCover(2, box, { x, y: 24, z: base + 0.5 }, energy)!
  const initial = hit(wall, 37, 0.75).damage
  assert.deepEqual(initial.health, [1, 1, 1, 0.75])
  assert.equal(integrityAt(wall, { x: 31, y: 24 }), 3)
  const { fallen, survivors } = hit(wall, 33, 3)
  assert.ok(fallen && survivors)
  assert.equal(fallen.w, 1.75)
  assert.deepEqual(
    survivors.map((o) => [o.x, o.w]),
    [
      [31, 1.75],
      [34.5, 3.5],
    ],
  )
  for (const o of survivors) assert.equal(foundation(2, o), base)
  const last = hit(survivors[1], 35, 3)
  assert.deepEqual(last.damage.health, [1, 0, 0, 0.75])
  assert.equal(last.damage.marks.length, 3)
  assert.equal(last.survivors?.[0].x, 36.25)
  assert.equal(integrityAt(last.survivors![0], { x: 37, y: 24 }), 2.25)
  assert.deepEqual(initial.health, [1, 1, 1, 0.75])
  assert.equal(initial.marks.length, 1)
})

test('internal damage boundaries never charge another penetration inside a surviving fragment', () => {
  const { b, launch } = lane()
  const wall = piece({ shape: 'horizontal', x: 20, y: 35 })
  const r = Object.assign(launch(), { x: 16, y: 35, z: 0.6 })
  damageCover(b.map, wall, { x: 17, y: 35, z: 0.6 }, 0.5)
  assert.equal(surface(b.map, r, [2, 0, 0], wall, 1)?.thickness, 6)
  r.pierced.add(wall)
  r.x = 18
  const { survivors } = damageCover(b.map, wall, { x: 20, y: 35, z: 0.6 }, 3)!
  assert.ok(survivors)
  assert.equal(surface(b.map, r, [6, 0, 0], survivors[0], 1), undefined)
  assert.equal(surface(b.map, r, [6, 0, 0], survivors[1], 1)?.thickness, 2)
})

test('rewinding to the step before a breach restores the wall and reproduces the exact contact', () => {
  const plan = toPlan({ ...defaults(), map: 0, seed: 42829 })
  const b = new Battle(plan, '0.6.11')
  while (!b.outcome && b.rubble.length < 4) b.step()
  const gap = b.rubble[3]
  assert.ok(!gap.charge)
  assert.equal(gap.tick / hz, 44.1)
  const copy = resume({ plan, rules: b.rules, tick: gap.tick - 1, commands: [] }, false)
  assert.equal(occurred(copy, copy.units[0], 'breach'), false)
  assert.equal(copy.rubble.length, 3)
  const a = { x: gap.x - 1, y: gap.y + gap.d / 2 },
    c = { x: gap.x + gap.w + 1, y: a.y }
  assert.equal(clear(copy.boxes, a, c, 0, 0.38), false)
  copy.step()
  assert.ok(occurred(copy, copy.units[0], 'breach'))
  assert.deepEqual(copy.rubble, b.rubble)
  assert.deepEqual(copy.boxes, b.boxes)
  assert.ok(clear(copy.boxes, a, c, 0, 0.38))
  const contact = (battle: Battle) =>
    battle.units.find((u) => u.s.id === gap.shooter)!.shotLog[gap.shot].contacts[gap.contact]
  assert.deepEqual(contact(copy), contact(b))
  assert.equal(contact(copy).remaining, 0)
  assert.equal(contact(copy).damage?.section, 2)
})

test('three equal strikes that exhaust one section open it without a rounding delay', () => {
  const wall = piece({ shape: 'vertical', x: 20, y: 35 })
  const strike = () => damageCover(0, wall, { x: 19.5, y: 35, z: 0.8 }, 1)!
  assert.equal(strike().fallen, undefined)
  assert.equal(strike().fallen, undefined)
  const third = strike()
  assert.deepEqual(third.damage.health, [1, 0, 1])
  assert.equal(third.fallen?.d, 2)
  assert.equal(third.survivors?.length, 2)
})

test('a prone skull looks forward and the jaw turns with a scan independently of the spine', () => {
  const { u } = lane()
  u.stance = 'Prone'
  const still = collisionBody(u, 1)
  const skull = still.volumes.find((v) => v.region === 'skull')!
  assert.ok('radii' in skull.shape && skull.shape.axes!.up[2] > 0.99)
  assert.ok(still.up[2] < 0.4)
  const jaw = still.volumes.find((v) => v.region === 'jaw')!
  assert.ok(jaw.center[2] < skull.center[2] && jaw.center[0] > skull.center[0])
  u.target = undefined
  u.travel = 1
  const moving = collisionBody(u, 1)
  const turned = moving.volumes.find((v) => v.region === 'jaw')!
  assert.ok('radii' in turned.shape && turned.shape.axes!.front[1] > 0.1)
  const p = pose(u, 1).head
  assert.ok(turned.center[1] > p[1])
  assert.deepEqual(still.up, moving.up)
})

test('a grazing ray clips the wide end of a forearm but clears the wrist and a lost hand', () => {
  const { u } = lane()
  const body = collisionBody(u, 1)
  const i = body.volumes.findIndex((v) => v.region === 'forearm' && v.limb === 'left arm')
  const { center, shape } = body.volumes[i]
  assert.ok('end' in shape)
  const [dx, dy, dz] = shape.end.map((v, j) => v - center[j])
  const span = Math.hypot(dx, dy)
  const length = Math.hypot(dx, dy, dz)
  // Sweep across a cross-section at a fixed offset perpendicular to the bone.
  const sweep: Vec = [-dy / span, dx / span, 0]
  const radial: Vec = [(dx * dz) / span / length, (dy * dz) / span / length, -span / length]
  const cast = (t: number, r: number) => {
    const p = mix(center, shape.end, t).map((v, j) => v + radial[j] * r - 0.5 * sweep[j]) as Vec
    return castBody(body, p, sweep, 1, [i])
  }
  assert.ok(cast(0.2, 0.06))
  assert.equal(cast(0.85, 0.06), undefined)
  assert.ok(cast(0.85, 0.04))
  u.lost = 'left arm'
  const proximal = collisionBody(u, 1).volumes.filter((v) => v.limb === 'left arm')
  assert.deepEqual(
    proximal.map((v) => v.region),
    ['shoulder', 'upper arm', 'elbow'],
  )
})

test('a corner clip touches only the planks and a square hit crosses both skins and packing', () => {
  const { b, launch } = lane()
  const box = piece({ shape: 'crate', x: 15, y: 35 })
  const r = Object.assign(launch(), { x: 10, y: 35, z: 1 })
  const center = surface(b.map, r, [10, 0, 0], box, 1)!
  assert.deepEqual(
    center.path.map((l) => l.name),
    ['Planks', 'Packing', 'Planks'],
  )
  for (const [i, n] of [0.055, 1.89, 0.055].entries())
    assert.ok(Math.abs(center.path[i].length - n) < 1e-8)
  r.y = 31.96
  const edge = surface(b.map, r, [10, 10, 0], box, 1)!
  assert.deepEqual(
    edge.path.map((l) => l.name),
    ['Planks'],
  )
  assert.ok(Math.abs(edge.path[0].length - Math.SQRT2 * 0.04) < 1e-8)
})

test('a house opens one wall at a time, keeping all other sections, paths and shelter intact', () => {
  const { b, u, v, launch } = lane()
  const house = building(b.map, 25, 35, 8, 6)
  b.boxes = [house]
  const start = { x: 18, y: 35 },
    inside = { x: 25, y: 35 },
    end = { x: 32, y: 35 }
  u.cover = { x: 20.18, y: 35 }
  v.cover = { x: 29.82, y: 33.1 }
  u.mind.shelter = v.mind.shelter = house
  const fire = () => {
    const r = Object.assign(launch(), { ...start, z: 1.35, vx: 800, vy: 0, vz: 0 })
    b.fly(r)
    return r.shot.contacts
  }
  const [west, east] = fire()
  assert.equal(b.boxes.length, 4)
  assert.equal(u.mind.shelter?.face, 'West')
  assert.equal(v.mind.shelter?.face, 'East')
  assert.equal(west.damage?.face, 'West')
  assert.equal(east.damage?.face, 'East')
  assert.equal(west.result, 'Penetrated')
  assert.equal(east.result, 'Stopped')
  assert.ok(west.after > 0.26 && west.after < 0.28 && east.before < west.after)
  assert.deepEqual(
    west.material?.layers.map((l) => l.name),
    ['Plaster', 'Timber', 'Plaster'],
  )
  assert.ok(east.material!.layers[1].absorbed > 0 && east.material!.layers[2].absorbed === 0)
  assert.equal(new Paths(b.boxes).find(start, inside).length, 0)
  const [weaker] = fire()
  assert.ok(weaker.after > west.after && weaker.material!.strength < 1)
  assert.equal(west.material?.strength, 1)
  assert.equal(west.damage?.marks.length, 1)
  for (let i = 0; i < 3; i++) fire()
  assert.deepEqual(
    b.rubble.map((o) => o.face),
    ['West'],
  )
  assert.equal(u.cover, undefined)
  assert.deepEqual(new Paths(b.boxes).find(start, inside), [inside])
  assert.ok(sight(b.boxes, b.map, start, inside, 1.5, 1.5))
  assert.ok(!sight(b.boxes, b.map, start, end, 1.5, 1.5))
  assert.ok(!clear(b.boxes, start, end, 0, 0.38))
  assert.deepEqual(
    fire().map((c) => c.damage?.face),
    ['East'],
  )
  assert.deepEqual(
    b.rubble.map((o) => o.face),
    ['West', 'East'],
  )
  assert.ok(b.boxes.includes(v.mind.shelter!))
  assert.deepEqual(new Paths(b.boxes).find(start, end), [end])
  assert.ok(sight(b.boxes, b.map, start, end, 1.5, 1.5))
  assert.ok(!clear(b.boxes, { x: 18, y: 33.1 }, { x: 32, y: 33.1 }, 0, 0.38))
  assert.deepEqual(fire(), [])
})

test('simultaneous hits on an unopened building pay once per wall and respect actual arrival order', () => {
  const { b, launch } = lane()
  b.boxes = [building(b.map, 25, 35, 8, 6)]
  const shot = (x: number) => Object.assign(launch(), { x, y: 35, z: 1.35, vx: 800, vy: 0, vz: 0 })
  const far = shot(17),
    near = shot(18)
  advanceRounds(b, [far, near], 1 / hz)
  for (const r of [far, near])
    assert.deepEqual(
      r.shot.contacts.map((c) => c.damage?.face),
      ['West', 'East'],
    )
  // The later round spends less energy on weakened plaster, overtakes the
  // first one inside the room, and reaches the intact far wall first.
  assert.ok(far.shot.contacts[0].after > near.shot.contacts[0].after)
  for (const [first, second] of [
    [near.shot.contacts[0], far.shot.contacts[0]],
    [far.shot.contacts[1], near.shot.contacts[1]],
  ]) {
    assert.ok(first.seconds < second.seconds)
    assert.equal(first.remaining, second.damage?.before)
    assert.equal(first.material?.strength, 1)
    assert.ok(second.material!.strength < 1)
  }
})

test('wear changes deflection only at the struck section of the same stone wall', () => {
  const { b, launch } = lane()
  const wall = piece({ shape: 'horizontal', x: 20, y: 35 })
  b.boxes = [wall]
  const shot = (x: number) => {
    const r = Object.assign(launch(), { x, y: 34.23, z: 0.82, vx: 700, vy: 189, vz: 0 })
    b.fly(r)
    return r.shot.contacts[0]
  }
  const first = shot(16.5)
  assert.equal(first.result, 'Deflected')
  assert.equal(first.material?.strength, 1)
  // Space the marks apart to isolate section wear from a local chip.
  assert.equal(shot(16.8).result, 'Deflected')
  const worn = shot(17.1)
  assert.equal(worn.result, 'Stopped')
  assert.ok(worn.material!.strength < 0.8)
  const fresh = shot(18.5)
  assert.equal(fresh.material?.strength, 1)
  assert.equal(fresh.result, 'Deflected')
  assert.equal(fresh.damage?.section, 1)
  assert.equal(first.damage?.marks.length, 1)
})

test('rewinding a Karsk house breach preserves the cutaway, its neighbors and the layer history', () => {
  const plan = toPlan({ ...defaults(), map: 0, seed: 42825 })
  const b = new Battle(plan, '0.6.11')
  while (!b.outcome && !b.rubble.some((o) => o.kind === 'house')) b.step()
  const gap = b.rubble.at(-1)!
  assert.ok(!gap.charge)
  assert.equal(gap.face, 'South')
  assert.equal(gap.tick / hz, 47.825)
  const copy = resume({ plan, rules: b.rules, tick: gap.tick - 1, commands: [] }, false)
  const outside = { x: gap.x + gap.w / 2, y: gap.y - 1 }
  const inside = { x: outside.x, y: gap.y + gap.d + 1 }
  assert.equal(clear(copy.boxes, outside, inside, 0, 0.38), false)
  copy.step()
  assert.deepEqual(copy.boxes, b.boxes)
  assert.ok(clear(copy.boxes, outside, inside, 0, 0.38))
  assert.deepEqual(copy.paths.find(outside, inside), [inside])
  const hit = (battle: Battle) =>
    battle.units.find((v) => v.s.id === gap.shooter)!.shotLog[gap.shot].contacts[gap.contact]
  assert.deepEqual(hit(copy), hit(b))
  assert.equal(hit(copy).material?.layers.at(-1)?.absorbed, 0)
  assert.equal(hit(copy).damage?.marks.length, 3)
  assert.equal(hit(copy).result, 'Stopped')
})
