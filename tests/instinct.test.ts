import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Paths, distance, piece, type Box } from '../src/arena'
import { daylight } from '../src/environment'
import { alone } from '../src/habits'
import { roll } from '../src/instinct'
import { decide } from '../src/judgment'
import { campaignRules, lifelike, type Rules } from '../src/model'
import { considerKit, ignite } from '../src/ordnance'
import { currentContact, observeFall, perceive } from '../src/perception'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume, type Unit } from '../src/sim'

const before: Rules = '0.40.0'
function field(rules: Rules = campaignRules, order: 'Hold' | 'Advance' = 'Hold', count = 3) {
  const s = defaults(daylight)
  s.map = 0
  for (const team of s.teams) {
    team.roster.length = count
    team.order = order
    for (const slot of team.roster) slot.trait = 'Methodical'
  }
  const b = new Battle(toPlan(s, true), rules)
  const terrain = (...boxes: Box[]) => {
    b.environment!.boxes = b.boxes = boxes
    b.environment!.changed()
    b.paths = new Paths(boxes)
  }
  terrain()
  b.tick = 10 * hz
  for (const v of b.units)
    Object.assign(v, { x: v.side ? 95 : 5, y: 62 - v.slot * 3, post: undefined, nextThink: 0 })
  const allies = b.units.filter((v) => !v.side)
  const enemies = b.units.filter((v) => v.side)
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * hz; i++) {
      b.step()
      each?.()
    }
  }
  return { b, allies, enemies, u: allies[0], enemy: enemies[0], terrain, run }
}
function live(b: Battle, at: { x: number; y: number }, from: Unit, fuse = 1.9) {
  const frag = {
    kind: 'frag' as const,
    x: at.x + 14,
    y: at.y,
    z: 1.4,
    tx: at.x,
    ty: at.y,
    vx: 0,
    vy: 0,
    vz: 0,
    due: b.time + fuse,
    from: from.s.id,
    side: from.side,
  }
  b.ordnance.flying.push(
    lifelike(b) ? { ...frag, born: b.time - 0.9, seen: new Map<number, number>() } : frag,
  )
}

test('men who see a live grenade shout once, then run or drop. Older rules ignore it', () => {
  const { b, allies, enemy, run } = field()
  allies.forEach((v, i) => Object.assign(v, { x: 30 + i * 2, y: 35, face: 0 }))
  const at = { x: 32, y: 36.5 }
  const start = allies.map((v) => distance(v, at))
  live(b, at, enemy)
  run(1.7)
  for (const [i, v] of allies.entries()) {
    assert(v.mind.grenade, v.s.name)
    if (v.mind.grenade.action === 'Run') assert(distance(v, at) > start[i] + 1)
    if (v.mind.grenade.action === 'Drop') assert.equal(v.stance, 'Prone')
  }
  assert(allies.some((v) => v.mind.grenade!.action !== 'Freeze'))
  assert.equal(b.voices.filter((c) => c.line === 'grenade').length, 1)
  const old = field(before)
  old.allies.forEach((v, i) => Object.assign(v, { x: 30 + i * 2, y: 35, face: 0 }))
  live(old.b, at, old.enemy)
  old.run(1.7)
  assert(old.allies.every((v) => !v.mind.grenade))
})

test('a grenade nobody can see goes unnoticed', () => {
  const { b, u, enemy, terrain, run } = field(campaignRules, 'Hold', 1)
  const wall: Box = { kind: 'stone', x: 32, y: 28, w: 1, d: 14, h: 3 }
  terrain(wall)
  Object.assign(u, { x: 30, y: 35, face: 0 })
  live(b, { x: 35, y: 35 }, enemy)
  run(1.7)
  assert(!u.mind.grenade)
})

test('a man caught in flames leaves at once and keeps his task', () => {
  const { b, u, run } = field(campaignRules, 'Hold', 1)
  Object.assign(u, { x: 30, y: 35, face: 0, goal: { x: 48, y: 35 } })
  ignite(b, { x: 30.6, y: 35 }, 1)
  const fire = b.ordnance.fires[0]
  const goal = { ...u.goal }
  const from = b.time
  while (distance(u, fire) < fire.radius && b.time < from + 6) b.step()
  assert(b.time < from + 2.5, 'out in a couple of seconds')
  assert.deepEqual(u.goal, goal)
  run(3)
  assert(distance(u, fire) >= fire.radius, 'and he does not walk back in')
})

test('losing sight of an enemy keeps a man behind cover and he puts a few rounds on the spot', () => {
  const { b, u, enemy, terrain, run } = field(campaignRules, 'Advance', 1)
  const wall = piece({ x: 32, y: 35, shape: 'vertical' })
  terrain(wall)
  Object.assign(u, { x: 30, y: 35, face: 0, goal: { x: 60, y: 35 } })
  Object.assign(enemy, { x: 58, y: 35, face: Math.PI, nextThink: Infinity })
  let settled = 0
  while (b.time < 25 && !settled) {
    b.step()
    Object.assign(enemy, { x: 58, y: 35, stunnedUntil: b.time + 1, blood: 100 })
    if (u.cover && distance(u, u.cover) < 0.2 && u.shots > 0) settled = b.time
  }
  assert(settled, 'he fought from cover')
  Object.assign(enemy, { x: 95, y: 5, stunnedUntil: 1e9 })
  const shots = u.shots
  run(2.5, () => Object.assign(enemy, { x: 95, y: 5 }))
  assert(!currentContact(u)?.visible)
  assert(distance(u, wallPoint(wall)) < 4, 'still at the wall')
  assert(u.shots - shots <= 8, 'a few rounds, not a magazine')
})
const wallPoint = (w: Box) => ({ x: w.x + w.w / 2, y: w.y + w.d / 2 })

test('a falling enemy is watched for a moment before the eyes move on', () => {
  const { b, u, enemy } = field()
  Object.assign(u, { x: 30, y: 35, face: 0 })
  Object.assign(enemy, { x: 45, y: 35, face: Math.PI })
  perceive(b, u)
  const c = currentContact(u)!
  assert(c.visible)
  enemy.down = true
  observeFall(b, u, enemy)
  assert.equal(c.cue, 'Fallen')
  assert(u.mind.contacts.includes(c))
  assert(c.expires > b.time + 0.3 && c.expires < b.time + 3)
  b.tick += 3 * hz
  perceive(b, u)
  assert(!u.mind.contacts.includes(c))
})

test('the pistol comes out for a dead rifle, never instead of a loaded one', () => {
  for (const dry of [false, true]) {
    const { b, u, enemy } = field()
    Object.assign(u, { x: 30, y: 35, face: 0 })
    Object.assign(enemy, { x: 36, y: 35, face: Math.PI })
    u.sidearm ??= { model: 0 } as Unit['sidearm']
    u.sideMag = 8
    perceive(b, u)
    if (dry) {
      u.inserted!.rounds = 0
      u.chamber = undefined
    }
    considerKit(b, u)
    assert.equal(u.drawn, dry ? 'sidearm' : 'rifle')
  }
})

test('an arm has to go back before a grenade leaves the hand, and long throws scatter', () => {
  const misses: number[] = []
  for (let i = 0; i < 24; i++) {
    const { b, u, enemy, terrain } = field(campaignRules, 'Hold', 1)
    terrain({ kind: 'stone', x: 50, y: 33, w: 0.6, d: 4, h: 1 })
    for (let n = 0; n < i * 7; n++) b.rng()
    Object.assign(u, { x: 28, y: 35, face: 0, shots: 9, frags: 1, nextThrow: 0, stress: 5 })
    Object.assign(enemy, { x: 52, y: 35, face: Math.PI })
    for (let n = 0; n < 3 * hz && !currentContact(u)?.visible; n++) {
      b.tick++
      perceive(b, u)
    }
    const seen = currentContact(u)!
    assert(seen.visible)
    const at = { x: seen.x, y: seen.y }
    assert(considerKit(b, u))
    assert(u.mind.throwing && !b.ordnance.flying.length && u.frags === 1)
    const wait = u.mind.throwing.due - b.time
    assert(wait >= 0.85 && wait <= 1.5)
    b.tick += Math.ceil(wait * hz)
    considerKit(b, u)
    assert.equal(u.frags, 0)
    const g = b.ordnance.flying[0]
    misses.push(distance({ x: g.tx, y: g.ty }, at))
  }
  misses.sort((a, b) => a - b)
  assert(misses[12] > 0.8 && misses[12] < 3.5, 'median miss ' + misses[12])
  assert(misses[23] < 8)
})

test('men run to cover under threat, faster than they walk', () => {
  const pace = (rules: Rules) => {
    const { b, u, terrain } = field(rules, 'Advance', 1)
    terrain(piece({ x: 36, y: 35, shape: 'vertical' }))
    Object.assign(u, { x: 29, y: 35, face: 0, goal: { x: 60, y: 35 }, lastThreat: b.time })
    let best = 0
    while (b.time < 16) {
      b.step()
      if (u.cover) best = Math.max(best, Math.hypot(u.velocity.x, u.velocity.y))
    }
    return best
  }
  const now = pace(campaignRules)
  assert(now > pace(before) * 1.25 && now > 3.2, 'top speed ' + now)
})

test('the last man picks one thing to do and stops carrying the attack alone', () => {
  const { b, allies, u, enemy, run } = field(campaignRules, 'Advance')
  Object.assign(u, { x: 30, y: 35, face: 0, goal: { x: 50, y: 35 } })
  Object.assign(enemy, { x: 60, y: 35, face: Math.PI, nextThink: Infinity, stunnedUntil: 1e9 })
  for (const v of allies.slice(1)) {
    Object.assign(v, { down: true, dead: true })
    u.mind.witnessed.add(v.s.id)
  }
  for (let n = 0; n < 3 * hz && !currentContact(u)?.visible; n++) {
    b.tick++
    perceive(b, u)
  }
  assert(alone(b, u), JSON.stringify([u.mind.allies, u.mind.contacts.length]))
  run(1)
  assert(['Slip away', 'Hide', 'Stand'].includes(u.mind.alone!))
  const plan = u.mind.alone
  decide(b, u, false)
  assert.notEqual(u.mind.options[0].title, 'Advance')
  run(2)
  assert.equal(u.mind.alone, plan)
})

test('the first sighting is shouted once, with only a rough direction', () => {
  const { b, allies, enemy, run } = field()
  allies.forEach((v, i) => Object.assign(v, { x: 30, y: 33 + i * 3, face: 0 }))
  Object.assign(enemy, { x: 52, y: 38, face: Math.PI, nextThink: Infinity, stunnedUntil: 1e9 })
  run(3)
  const shouts = b.voices.filter((c) => c.line === 'contact' && c.side === 0)
  assert.equal(shouts.length, 1)
  const caller = allies.find((v) => v.s.id === shouts[0].id)!
  const { toward } = shouts[0]
  assert(toward)
  const angle = Math.atan2(toward.y - shouts[0].y, toward.x - shouts[0].x)
  const steps = angle / (Math.PI / 8)
  assert(Math.abs(steps - Math.round(steps)) < 1e-6)
  assert(Math.cos(angle - Math.atan2(enemy.y - caller.y, enemy.x - caller.x)) > 0.9)
})

test('a wounded man who is still conscious calls out a few times at most', () => {
  const { b, u, run } = field()
  Object.assign(u, { down: true, fell: b.time, conscious: 60, trauma: 1.1, bleeding: 0.1, blood: 90 })
  u.wounds.push({
    ...({
      part: 'leg',
      time: b.time,
      severity: 0.8,
      bleed: 0.1,
      dressed: false,
    } as Unit['wounds'][number]),
  })
  const calls = () => b.voices.filter((c) => c.id === u.s.id).length
  run(6)
  assert(calls() >= 1)
  run(60)
  assert(calls() <= 3)
})

test('the new habits replay exactly and personal draws never touch the shared stream', () => {
  const b = new Battle(toPlan({ ...defaults(daylight), seed: 777, map: 0 }, true), campaignRules)
  const u = b.units[0]
  const state = b.rng
  let drawn = 0
  b.rng = () => (drawn++, state())
  assert.equal(roll(b, u, 3), roll(b, u, 3))
  assert.notEqual(roll(b, u, 3), roll(b, u, 4))
  assert.equal(drawn, 0)
  b.rng = state
  while (!b.outcome && b.time < 45) b.step()
  const copy = resume(
    JSON.parse(JSON.stringify({ plan: b.plan, rules: b.rules, commands: b.orders, tick: b.tick })),
    false,
  )
  assert.deepEqual(copy.events, b.events)
  assert.deepEqual(copy.voices, b.voices)
  assert.deepEqual(
    copy.units.map((v) => [v.x, v.y, v.shots, v.blood, v.stance]),
    b.units.map((v) => [v.x, v.y, v.shots, v.blood, v.stance]),
  )
})

// Close by, and with nothing new to say.
function quietLeader(allies: Unit[]) {
  for (const [i, v] of allies.entries()) {
    Object.assign(v, { x: 38, y: 32 + i * 3, goal: { x: 60, y: 35 } })
    v.squad.nextCall = 1e9
    v.squad.lastHeard = 1e9
  }
}

// Everything from here on was found by watching the new rules go wrong.
test('a grenade behind his back is heard only when it lands close, and later than one he sees', () => {
  const react = (dx: number, face: number) => {
    const { b, u, enemy } = field(campaignRules, 'Hold', 1)
    Object.assign(u, { x: 30, y: 35, face })
    live(b, { x: 30 + dx, y: 35 }, enemy, 2.8)
    b.ordnance.flying[0].born = b.time
    const from = b.time
    while (!u.mind.grenade && b.time < from + 2.75) {
      u.face = face
      u.mind.headTurn = 0
      b.step()
    }
    return u.mind.grenade ? b.time - from : undefined
  }
  const seen = react(3, 0)!,
    heard = react(3, Math.PI)!
  assert(seen > 1.3)
  assert(heard > seen + 0.2)
  assert.equal(react(8, Math.PI), undefined)
})

test('a grenade that comes into view after it was thrown is still noticed', () => {
  const { b, u, enemy, terrain } = field(campaignRules, 'Hold', 1)
  terrain({ kind: 'stone', x: 31, y: 30, w: 0.5, d: 4, h: 3 })
  Object.assign(u, { x: 30, y: 33.5, face: 0 })
  live(b, { x: 33, y: 35 }, enemy, 2.8)
  b.ordnance.flying[0].born = b.time
  for (let i = 0; i < 2.7 * hz && !u.mind.grenade; i++) {
    if (i < 14) u.y += 0.15
    u.face = 0
    b.step()
  }
  assert(u.mind.grenade)
})

test('close up with a dead rifle he keeps the pistol going and leaves the magazine for later', () => {
  const { u, enemy, run } = field(campaignRules, 'Hold', 1)
  Object.assign(u, { x: 30, y: 35, face: 0, sidearm: { model: 1, condition: 100, magazines: [] } })
  Object.assign(u, { sideMag: 7, sideSpare: [7], chamber: undefined })
  u.inserted!.rounds = 0
  Object.assign(enemy, { x: 38, y: 35, stunnedUntil: 1e9 })
  let both = 0,
    fired = 0,
    old = u.sideMag
  run(5, () => {
    enemy.blood = 100
    enemy.down = enemy.dead = false
    if (u.sideMag < old) {
      fired++
      if (!u.inserted || u.mag > 0) both++
    }
    old = u.sideMag
  })
  assert(fired >= 2, 'the pistol is used')
  assert.equal(both, 0, 'never with a working rifle in his other hand')
})

test('a new order from the player ends an older call to fall back', () => {
  const { b, allies, u, run } = field(campaignRules, 'Advance', 3)
  b.order = 'Balanced'
  quietLeader(allies)
  Object.assign(u, { x: 40, y: 35, goal: { x: 60, y: 35 } })
  u.mind.play = { intent: 'Break', until: b.time + 9, point: { x: 30, y: 35 } }
  run(0.6)
  assert.equal(u.mind.options[0]?.title, 'Fall back')
  b.command('Advance')
  // The leader hears it first and passes it on.
  run(5)
  assert.equal(b.order, 'Advance')
  assert.notEqual(u.mind.play?.intent, 'Break')
  assert.notEqual(u.mind.options[0]?.title, 'Fall back')
})

test('a man called back goes there, stays there for a while and does not turn round halfway', () => {
  const { b, allies, u, run } = field(campaignRules, 'Hold', 3)
  b.order = 'Balanced'
  quietLeader(allies)
  Object.assign(u, { x: 40, y: 35, goal: { x: 60, y: 35 } })
  const point = { x: 31, y: 35 }
  u.mind.play = { intent: 'Break', until: b.time + 10, point }
  let farthest = 40
  run(7, () => {
    assert(u.x < farthest + 0.6, 'no turning back')
    farthest = Math.min(farthest, u.x)
  })
  assert(distance(u, point) < 2.2)
  assert.equal(u.mind.play!.state, 'Arrived')
})

test('fear sinks again after a quiet minute, so nobody lies down for the rest of the battle', () => {
  const { u, allies, enemies, run } = field(campaignRules, 'Hold', 4)
  allies.forEach((v, i) => Object.assign(v, { x: 20 + i * 2, y: 35, goal: { x: 20 + i * 2, y: 35 } }))
  for (const v of enemies) Object.assign(v, { x: 98, y: 2 + v.slot, stunnedUntil: 1e9 })
  for (const v of allies.slice(2)) {
    Object.assign(v, { down: true, dead: true })
    u.mind.witnessed.add(v.s.id)
  }
  u.human.fear = 60
  run(75)
  assert(u.human.fear < 30)
  assert.equal(u.mind.spentSince, undefined)
})

test('a man told to hold does not give the battle away because he is the last', () => {
  const { b, allies, enemies, u, enemy, run } = field(campaignRules, 'Hold', 3)
  Object.assign(u, { x: 30, y: 35, face: 0, goal: { x: 30, y: 35 } })
  Object.assign(enemy, { x: 56, y: 35 })
  for (const v of enemies.slice(1)) Object.assign(v, { down: true, dead: true })
  for (const v of allies.slice(1)) {
    Object.assign(v, { down: true, dead: true })
    u.mind.witnessed.add(v.s.id)
  }
  run(20, () => {
    enemy.stunnedUntil = 1e9
    if (b.tick > 11 * hz) enemy.y = 5
  })
  assert.notEqual(b.war?.retreat?.side, 0)
})

test('a man alone knows it although nobody could tell him about every loss', () => {
  const { b, allies, u, enemy } = field(campaignRules, 'Hold', 4)
  Object.assign(u, { x: 30, y: 35, face: 0 })
  Object.assign(enemy, { x: 48, y: 35, stunnedUntil: 1e9 })
  for (const v of allies.slice(1)) Object.assign(v, { x: 5, y: 5, down: true, dead: true })
  u.mind.witnessed.add(allies[1].s.id)
  u.mind.allies = []
  u.lastThreat = b.time
  u.mind.companyAt = b.time - 3
  assert.equal(alone(b, u), false, 'too early to say')
  u.mind.companyAt = b.time - 9
  assert.equal(alone(b, u), true)
  Object.assign(allies[2], { down: false, dead: false, x: 12 })
  assert.equal(alone(b, u), false, 'somebody answers on the radio')
})

test('a call for help from behind a wall brings somebody', () => {
  const { b, allies, u, terrain, run } = field(campaignRules, 'Hold', 3)
  terrain({ kind: 'stone', x: 34, y: 31, w: 0.6, d: 8, h: 3 })
  Object.assign(u, { x: 30, y: 35, face: 0, goal: { x: 30, y: 35 }, medic: true })
  const hurt = allies[1]
  Object.assign(hurt, { x: 38, y: 35, down: true, fell: b.time, conscious: 60, blood: 90 })
  hurt.squad.casualties.clear()
  u.mind.heardDown.set(hurt.s.id, { x: 38, y: 35, at: b.time })
  const cut = { part: 'torso', severity: 0.5, bleeding: 0.7, time: b.time, dressed: false }
  hurt.wounds.push(cut as unknown as Unit['wounds'][number])
  Object.assign(hurt, { bleeding: 0.7, trauma: 1 })
  run(5)
  assert.equal(u.aid?.patient, hurt)
})

test('without a radio a contact is still shouted once, with a direction', () => {
  const { b, allies, enemies, run } = field(campaignRules, 'Hold', 3)
  b.plan.radio = ['Silent', 'Silent']
  allies.forEach((v, i) => Object.assign(v, { x: 30, y: 33 + i * 3, face: 0 }))
  enemies.forEach((v, i) => Object.assign(v, { x: 58, y: 33 + i * 3, stunnedUntil: 1e9 }))
  run(5)
  const calls = b.voices.filter((c) => c.line === 'contact' && c.side === 0)
  assert.equal(calls.length, 1)
  assert(calls[0].toward)
})

test('when a quiet zone will not come under control, one man goes to look behind the walls', () => {
  const { b, allies, enemies, enemy, terrain, run } = field(campaignRules, 'Advance', 3)
  const c = b.center
  terrain({ kind: 'stone', x: c.x + 1, y: c.y - 4, w: 0.6, d: 8, h: 3 })
  allies.forEach((v, i) => {
    const p = { x: c.x - 4, y: c.y - 2 + i * 2 }
    Object.assign(v, { ...p, goal: p, face: 0 })
  })
  for (const v of enemies.slice(1)) Object.assign(v, { down: true, dead: true })
  Object.assign(enemy, { x: c.x + 4, y: c.y, face: 0 })
  // The zone has already moved once.
  Object.assign(b.war!, { checked: true })
  let most = 0
  let found = false
  run(40, () => {
    if (!found) enemy.stunnedUntil = b.time + 1
    most = Math.max(most, allies.filter((v) => v.mind.search).length)
    found ||= allies.some((v) => currentContact(v)?.visible)
  })
  assert.equal(most, 1)
  assert(found)
})

test('a man caught on the corner of a wall finds his way round it', () => {
  const { u, terrain, run } = field(campaignRules, 'Advance', 1)
  terrain({ kind: 'stone', x: 31, y: 30, w: 1, d: 6, h: 3 })
  // His last waypoint is gone and the wall is still in the way.
  const goal = { x: 45, y: 31 }
  Object.assign(u, { x: 30.55, y: 35.8, face: 0, goal, path: [goal] })
  run(12)
  assert(u.x > 36)
})

test('the last man does not hide for ever once the enemy has gone', () => {
  const { b, allies, enemies, u, run } = field(campaignRules, 'Advance', 3)
  Object.assign(u, { x: 30, y: 35, goal: { x: 45, y: 35 } })
  for (const v of allies.slice(1)) {
    Object.assign(v, { down: true, dead: true })
    u.mind.witnessed.add(v.s.id)
  }
  for (const v of enemies) Object.assign(v, { x: 98, y: 2 + v.slot, stunnedUntil: 1e9 })
  Object.assign(u.mind, { alone: 'Hide', aloneAt: b.time, companyAt: b.time - 20 })
  b.war!.routed = true
  run(7)
  assert(!u.mind.pressOn)
  run(4)
  assert(u.mind.pressOn)
  const from = u.x
  run(4)
  assert(u.x > from + 1.5)
})

test('a badly wounded man lets a fit mate go first, but goes himself when there is nobody else', () => {
  for (const company of [true, false]) {
    const { b, allies, enemies, u, run } = field(campaignRules, 'Advance', 2)
    b.order = 'Balanced'
    const mate = allies[1]
    Object.assign(u, { x: 30, y: 35, goal: { x: 45, y: 35 }, blood: 84 })
    Object.assign(mate, { x: 31, y: 38, goal: { x: 31, y: 38 }, down: !company, dead: !company })
    for (const v of enemies) Object.assign(v, { x: 98, y: 2 + v.slot, stunnedUntil: 1e9 })
    const wound = { part: 'abdomen', severity: 0.68, bleeding: 0, bleed: 0, time: 0, dressed: true }
    u.wounds.push(wound as unknown as Unit['wounds'][number])
    u.woundTime = -20
    u.lastThreat = -20
    run(5)
    assert.equal(u.x > 33, !company)
  }
})
