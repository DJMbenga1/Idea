import assert from 'node:assert/strict'
import { test } from 'node:test'
import { headCount } from '../src/aftermath'
import { Paths, type Box } from '../src/arena'
import { pause, rounds } from '../src/cadence'
import { campaignPlan, createCompany, offers } from '../src/campaign'
import { assess, startAid } from '../src/care'
import { daylight } from '../src/environment'
import { sureOfDeath } from '../src/human'
import { nextLook, setOff, waitsToGo } from '../src/idle'
import { campaignRules, seasoned, type Rules } from '../src/model'
import { createMind, observeFall, perceive } from '../src/perception'
import { defaults, fieldExercise, toPlan } from '../src/scenario'
import { Battle, hz, resume, type Unit } from '../src/sim'
import { leaving } from '../src/withdrawal'
import { helperNeedsCare } from '../src/wounds'

const before: Rules = '0.43.0'
type Order = 'Hold' | 'Advance' | 'Balanced'
function field(rules: Rules = campaignRules, order: Order = 'Hold', count = 3) {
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
const kill = (b: Battle, v: Unit) =>
  Object.assign(v, {
    down: true,
    dead: true,
    deathAt: b.time,
    fell: b.time,
    stance: 'Prone',
    conscious: 0,
  })

test('older battles never touch the new state', () => {
  const { b, run } = field(before, 'Advance')
  run(6)
  b.command('Hold')
  run(1)
  const fresh = createMind()
  for (const u of b.units)
    for (const key of [
      'leaving',
      'standing',
      'idle',
      'corner',
      'stood',
      'word',
      'startAt',
      'count',
    ] as const)
      assert.equal(u.mind[key], fresh[key], key)
  assert(!seasoned(b))
  assert(b.units.every((u) => !u.mind.mates.size && !u.mind.bodies.size))
})

test('an order reaches the leader first and the far end of the line last', () => {
  const { b, allies, run } = field(campaignRules, 'Hold')
  const lead = b.leader!
  allies.forEach((v, i) => Object.assign(v, { x: 10, y: 20 + i * 14 }))
  b.command('Advance')
  const heard = new Map<Unit, number>()
  let from = 0
  run(9, () => {
    if (b.order !== 'Advance') return
    from ||= b.time
    for (const v of allies) if (b.mode(v) === 'Advance' && !heard.has(v)) heard.set(v, b.time - from)
  })
  assert.equal(heard.size, allies.length, 'everybody got it')
  assert.equal(Math.min(...heard.values()), heard.get(lead))
  assert(new Set(heard.values()).size > 1, 'not all on one tick')
  assert(Math.max(...heard.values()) < 3.6)

  const old = field(before, 'Hold')
  old.b.command('Advance')
  while (old.b.order !== 'Advance') old.b.step()
  assert(old.allies.every((v) => old.b.mode(v) === 'Advance'))
})

test('a squad that pulls out does not turn round on one tick, and nobody is left behind', () => {
  const spread = (rules: Rules) => {
    const b = new Battle(
      fieldExercise(toPlan(defaults(daylight), true), 2, 0, undefined, rules as '0.45.0'),
      rules,
    )
    while (b.time < 12) b.step()
    b.command('Withdraw')
    while (!b.war!.retreat) b.step()
    const gone = new Map<Unit, number>()
    const men = b.allies.filter((v) => !v.down && !v.reserve)
    const from = b.time
    while (b.time < from + 6 && !b.outcome) {
      for (const v of men) if (leaving(b, v) && !gone.has(v)) gone.set(v, b.time - from)
      b.step()
    }
    assert(men.every((v) => v.down || gone.has(v)))
    return new Set(gone.values()).size
  }
  assert.equal(spread(before), 1)
  assert(spread(campaignRules) > 1)
})

test('nobody knows that a silent man is dead until somebody kneels beside him', () => {
  const { b, u, allies, run } = field()
  const mate = allies[1]
  Object.assign(u, { x: 30, y: 35 })
  Object.assign(mate, { x: 32, y: 35 })
  kill(b, mate)
  assert(!sureOfDeath(b, u, mate))
  startAid(b, u, mate, { x: 31.2, y: 35 })
  run(4)
  assert.equal(mate.pronounced?.by, u.s.id)
  assert(sureOfDeath(b, u, mate))
  const old = field(before)
  kill(old.b, old.allies[1])
  assert(sureOfDeath(old.b, old.u, old.allies[1]))
})

test('after half a minute nobody needs to look any more', () => {
  const { b, u, allies } = field()
  kill(b, allies[1])
  assert(!sureOfDeath(b, u, allies[1]))
  b.tick += 31 * hz
  assert(sureOfDeath(b, u, allies[1]))
})

test('close in he fires longer and rests less than far away', () => {
  const { b, u, enemy } = field()
  Object.assign(u, { x: 30, y: 35 })
  const average = (gap: number) => {
    Object.assign(enemy, { x: 30 + gap, y: 35 })
    let rest = 0,
      fired = 0
    for (let i = 0; i < 200; i++) {
      b.tick++
      rest += pause(b, u, enemy, 3) / 200
      fired += rounds(b, u, enemy, 3) / 200
    }
    return { rest, fired }
  }
  const near = average(6),
    far = average(45)
  assert(near.rest < far.rest * 0.6, JSON.stringify({ near, far }))
  assert(near.fired > far.fired)
})

test('idle eyes wander by themselves and never touch the shared stream', () => {
  const { b, allies } = field()
  let drawn = 0
  const rng = b.rng
  b.rng = () => (drawn++, rng())
  const seen = allies.map((u) => {
    const looks = []
    for (let i = 0; i < 40; i++) {
      u.mind.scanStep = i
      b.tick += 2 * hz
      u.mind.idle = nextLook(b, u)
      looks.push(u.mind.idle.kind)
      assert(u.mind.idle.seconds >= 0.5 && u.mind.idle.seconds < 6)
    }
    return looks
  })
  assert.equal(drawn, 0)
  for (const looks of seen) {
    assert(new Set(looks).size >= 3, 'more than one habit')
    assert(looks.includes('Back'), 'somebody has to look behind')
  }
  assert.notDeepEqual(seen[0], seen[1])
})

test('men step off one after another, and at once when somebody shoots', () => {
  const { b, allies } = field(campaignRules, 'Advance')
  allies.forEach((v) => setOff(b, v))
  const at = allies.map((v) => v.mind.setOff)
  assert(new Set(at).size > 1)
  assert(allies.every((v) => waitsToGo(b, v)))
  allies[0].lastThreat = b.time
  assert(!waitsToGo(b, allies[0]))
  const old = field(before, 'Advance')
  setOff(old.b, old.u)
  assert(!waitsToGo(old.b, old.u))
})

test('a fallen enemy keeps the eyes a little longer when he may still be alive', () => {
  const fall = (rules: Rules) => {
    const { b, u, enemy } = field(rules)
    Object.assign(u, { x: 30, y: 35, face: 0 })
    Object.assign(enemy, { x: 42, y: 35, face: Math.PI })
    perceive(b, u)
    enemy.attacker = u
    kill(b, enemy)
    observeFall(b, u, enemy)
    return u.mind.contacts[0].expires - b.time
  }
  assert(fall(campaignRules) > fall(before))
})

test('once a fight is over the leader counts his men, once, and they answer', () => {
  const { b, allies, enemies, run } = field()
  const lead = b.leader!
  for (const v of enemies) Object.assign(v, { x: 110, y: 66, nextThink: Infinity })
  allies.forEach((v, i) => Object.assign(v, { x: 30 + i * 4, y: 35 }))
  run(1)
  lead.lastShot = b.time
  run(30, () => {
    for (const v of enemies) Object.assign(v, { x: 110, y: 66, stunnedUntil: 1e9 })
  })
  const said = (line: string) => b.voices.filter((v) => v.line === line && v.side === 0)
  assert.equal(said('check').length, 1)
  assert(said('fine').length >= 1)
  const quiet = field()
  quiet.run(2)
  headCount(quiet.b, quiet.b.leader!)
  assert(!quiet.b.voices.some((v) => v.line === 'check'), 'nothing to count after')
})

// A signed contract whose patrol has men on posts. The squad stays at the start.
function posted(rules: Rules = campaignRules) {
  for (let seed = 1; seed < 40; seed++) {
    const c = createCompany(seed * 41)
    for (const m of offers(c)) {
      if (m.defend || m.task === 'Search and rescue') continue
      const plan = campaignPlan(c, m, c.team, { route: 'Center', start: 'Hold', reserve: 0 })
      const b = new Battle(plan, rules)
      if (b.units.some((u) => u.side && !u.reserve && u.mind.stand)) return b
    }
  }
  assert.fail('no patrol with posts')
}

test('a man on his post stays there until the patrol has met somebody', () => {
  const b = posted()
  const men = b.units.filter((u) => u.side && u.mind.stand)
  const post = new Map(men.map((u) => [u, u.mind.stand]))
  // Nobody comes near and nobody is told anything, not even that work has begun.
  for (const u of b.allies) u.reserve = true
  while (b.time < 60 && !b.outcome) {
    b.step()
    if (b.time > 20 && b.time < 25) b.progress[0] = 1
    if (b.outcome) break
    for (const u of men) assert.equal(u.goal, post.get(u), 'at ' + b.time)
  }
  assert(b.time >= 60 && b.garrison.counter == null)
  // It does not last for ever.
  while (b.time < 80 && !b.outcome) b.step()
  assert(men.every((u) => u.down || !u.mind.stand))
})

test('a call for the reserve leaves the men in the field where they are', () => {
  const { b, allies, u, run } = field()
  allies[2].reserve = true
  const wall = { x: 31, y: 33, w: 1, d: 4, h: 1.2, kind: 'stone' } as Box
  b.environment!.boxes = b.boxes = [wall]
  const cover = { x: 30, y: 35 }
  Object.assign(u, { ...cover, cover })
  u.mind.shelter = wall
  b.pending = { order: 'Reinforce', due: b.tick }
  b.transmit()
  assert(!allies[2].reserve)
  assert.equal(u.cover, cover)
  assert.equal(u.mind.shelter, wall)
  run(0.1)
})

test('a man who was down when the order came follows it once he is up again', () => {
  const { b, u, allies, run } = field(campaignRules, 'Hold')
  const mate = allies.find((v) => v !== b.leader && v !== u)!
  mate.down = true
  b.pending = { order: 'Balanced', due: b.tick }
  b.transmit()
  run(4)
  mate.down = false
  run(1)
  assert.equal(b.mode(mate), 'Balanced')
})

test('what the leader calls under a new order is not wiped when that order arrives', () => {
  const { b, allies } = field(campaignRules, 'Hold')
  const lead = b.leader!
  const mate = allies.find((v) => v !== lead)!
  b.pending = { order: 'Advance', due: b.tick }
  b.transmit()
  // He took it himself and called a formation. The call reached the man first.
  lead.mind.standing = { order: 'Advance', due: b.time }
  const said = (sent: number) => ({
    from: lead.s.id,
    sent,
    due: sent,
    formation: 'Line' as const,
    interval: 3,
    misheard: false,
  })
  const take = (sent: number) => {
    mate.mind.standing = { order: 'Hold', next: 'Advance', due: b.time }
    mate.squad.order = said(sent)
    b.tick++
    b.update(mate)
    return mate.squad.order
  }
  const now = b.time
  assert(take(now + 0.01))
  assert.equal(take(now - 1), undefined, 'older directions go with the older order')
})

const wounded = (b: Battle, v: Unit) => {
  Object.assign(v, {
    down: true,
    fell: b.time - 1,
    trauma: 1.1,
    bleeding: 1,
    blood: 90,
    conscious: 8,
    injury: 'leg',
    stance: 'Prone',
  })
  v.wounds.push({
    part: 'leg',
    limb: 'left leg',
    time: b.time,
    severity: 0.7,
    bleed: 1,
    blunt: false,
    dressed: false,
    angle: 0,
    care: 'open',
  })
}
const alongside = (rules: Rules, between: boolean) => {
  const { b, allies, enemies, u, run } = field(rules, 'Advance')
  for (const e of enemies) e.reserve = true
  const [, near, hurt] = allies
  Object.assign(u, { x: 30, y: 35, goal: { x: 31, y: 35 }, nextThink: 0 })
  Object.assign(hurt, { x: 47, y: 35 })
  // He stands closer, but has seen nothing.
  Object.assign(near, between ? { x: 53, y: 35, goal: { x: 53, y: 35 } } : { x: 5, y: 60 })
  wounded(b, hurt)
  u.mind.witnessed.add(hurt.s.id)
  return { b, u, near, hurt, run }
}
test('in a lull a man crosses the field for a friend, whether or not somebody nearer knows of him', () => {
  for (const between of [false, true]) {
    const { b, u, near, hurt } = alongside(campaignRules, between)
    near.mind.witnessed.clear()
    assess(b, u)
    assert.equal(u.aid?.patient, hurt)
  }
  const { b, u } = alongside(before, false)
  assess(b, u)
  assert.equal(u.aid, undefined)
})

test('the medic comes when the man beside the casualty can do no more for him', () => {
  for (const beside of [false, true]) {
    const { b, u, near, hurt } = alongside(campaignRules, beside)
    Object.assign(near, { medic: false, traumaBag: false })
    near.mind.witnessed.add(hurt.s.id)
    u.medic = u.traumaBag = true
    // Well beyond where he would go in a fight.
    Object.assign(u, { x: 17, goal: { x: 18, y: 35 } })
    // The leg is dressed already. What is left takes a splint.
    Object.assign(hurt.wounds[0], { dressed: true, depth: true, kind: 'fracture', bleed: 0 })
    hurt.bleeding = 0
    assert(helperNeedsCare(hurt, true, true) && !helperNeedsCare(hurt, false, false))
    assess(b, u)
    assert.equal(u.aid?.patient, hurt)
  }
})

test('the last man standing sees to his friend once it is quiet', () => {
  const help = (threat: number) => {
    const { b, allies, enemies, u } = field(campaignRules, 'Hold')
    for (const e of enemies) e.reserve = true
    const [, gone, hurt] = allies
    Object.assign(u, { x: 30, y: 35 })
    Object.assign(hurt, { x: 33, y: 35 })
    kill(b, gone)
    wounded(b, hurt)
    for (const v of [gone, hurt]) u.mind.witnessed.add(v.s.id)
    u.mind.alone = 'Stand'
    u.lastThreat = b.time - threat
    assess(b, u)
    return u.aid?.patient === hurt
  }
  assert(help(8))
  assert(!help(2))
})

test('the new habits replay exactly from a saved battle', () => {
  const start = field(campaignRules, 'Balanced').b.plan
  const a = new Battle(start, campaignRules)
  for (let i = 0; i < 40 * hz; i++) {
    if (i === 8 * hz) a.command('Advance')
    if (i === 20 * hz) a.command('Hold')
    a.step()
  }
  const state = (b: Battle) => b.units.map((u) => [u.x, u.y, u.face, u.shots, u.stress, u.mag, u.stance])
  const c = resume(
    JSON.parse(JSON.stringify({ plan: a.plan, rules: a.rules, commands: a.orders, tick: a.tick })),
    false,
  )
  assert.deepEqual(state(c), state(a))
})
