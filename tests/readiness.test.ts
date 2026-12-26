import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Paths, distance, sight, type Box } from '../src/arena'
import { daylight } from '../src/environment'
import { campaignRules, type Rules } from '../src/model'
import { defaults, toPlan, applyReadiness, sixRoles } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { think } from '../src/tactics'
import { noticeCasualty, observeFall, perceive } from '../src/perception'
import { checkNerve, recognizeLoss, takingRefuge, confirmKill } from '../src/human'
import { decide, intention } from '../src/judgment'
import { chooseWeapon } from '../src/readiness'
import { inCommand } from '../src/squad'
import { journal } from '../src/psychology'

const sideWall: Box = { kind: 'masonry', x: 17, y: 30.8, w: 1, d: 5, h: 2.3 }
function fixture(side = 0, rules: Rules = campaignRules, boxes: Box[] = [sideWall]) {
  const setup = defaults(daylight)
  setup.map = 0
  for (const squad of setup.teams) {
    squad.roster.length = 2
    squad.radio = 'Full'
  }
  const b = new Battle(toPlan(setup, true), rules)
  b.environment!.boxes = b.boxes = boxes.map((x) => ({ ...x }))
  b.environment!.changed()
  b.paths = new Paths(b.boxes)
  b.tick = hz * 5
  const [u, mate] = b.units.filter((v) => v.side === side)
  const [enemy, second] = b.units.filter((v) => v.side !== side)
  for (const [v, x, y] of [
    [u, 14, 30],
    [mate, 10, 37],
    [enemy, 32, 30],
    [second, 93, 60],
  ] as const)
    Object.assign(v, {
      x,
      y,
      goal: { x: 50, y: 30 },
      post: undefined,
      advancing: false,
      moving: false,
      nextCall: Infinity,
      face: 0,
    })
  perceive(b, u)
  assert.equal(u.target?.s.id, enemy.s.id)
  function run(seconds: number) {
    const end = b.tick + Math.ceil(seconds * hz)
    while (b.tick < end) {
      b.tick++
      b.update(u)
    }
  }
  return { b, u, mate, enemy, second, run }
}

test('both sides move to shelter before a tactical or empty reload, stay low and keep every round', () => {
  for (const side of [0, 1])
    for (const empty of [false, true]) {
      const { b, u, enemy, run } = fixture(side)
      u.inserted!.rounds = empty ? 0 : 2
      if (empty) u.chamber = undefined
      const rounds = u.mag + u.ammo
      const chamber = u.chamber
      think(b, u)
      assert.equal(intention(b, u).title, 'Cover before reload')
      assert.equal(u.reload, 0)
      const stop = u.cover!
      assert.ok(stop && !sight(b.boxes, b.terrain, stop, enemy, 0.73, 1.45))
      while (!u.reload && b.time < 9) run(1 / hz)
      assert.ok(u.reload)
      assert.ok(distance(u, stop) < 0.2)
      assert.equal(u.stance, 'Crouching')
      assert.equal(intention(b, u).title, 'Reload in cover')
      assert.equal(
        u.shotLog.filter((shot) => shot.feed?.inserted !== 'sidearm').length,
        0,
      )
      assert.ok(b.signals.some((c) => c.kind === 'Request' && c.task === 'Reload'))
      while (u.reload && b.time < 13) run(1 / hz)
      assert.equal(u.reload, 0)
      assert.equal(u.mag + u.ammo, rounds)
      assert.ok(u.mag >= 30)
      if (!empty) assert.equal(u.chamber, chamber)
      assert.ok(distance(u, stop) < 0.25)
    }
})

test('a close threat keeps the last rounds ready, but a pinned or stranded soldier reloads low', () => {
  const { b, u, enemy } = fixture(0, campaignRules, [])
  u.inserted!.rounds = 2
  enemy.x = u.x + 6
  think(b, u)
  assert.equal(u.reload, 0)
  assert(!Boolean(u.mind.refuge))
  u.chamber = undefined
  u.inserted!.rounds = 0
  u.stress = 59
  think(b, u)
  assert.ok(u.pinned && u.reload)
  assert.equal(u.stance, 'Prone')
  assert.equal(u.cover, undefined)
  assert.equal(u.mind.refuge?.protected, false)
  const blocked = fixture()
  blocked.u.inserted!.rounds = 0
  blocked.u.chamber = undefined
  think(blocked.b, blocked.u)
  assert.ok(blocked.u.cover)
  blocked.b.tick += hz * 4
  think(blocked.b, blocked.u)
  assert.ok(blocked.u.reload && !blocked.u.cover)
  assert.equal(blocked.u.stance, 'Prone')
})

test('an empty magazine well can load a borrowed spare, and no spare means no invented ammo', () => {
  const { b, u, mate, run } = fixture(0, campaignRules, [])
  u.chamber = u.inserted = undefined
  u.spares = []
  mate.s.gun = u.s.gun
  mate.x = 5
  think(b, u)
  assert.equal(u.reload, 0)
  assert.equal(u.mind.refuge?.purpose, 'Empty')
  mate.x = u.x - 2
  mate.y = u.y
  const initial = mate.ammo
  think(b, u)
  assert.ok(u.reload)
  run(3.6)
  assert.equal(u.mag, 30)
  assert.equal(mate.ammo + u.mag, initial)
})

test('the actual loadout, distance, heat and remaining supply change fire discipline', () => {
  const { b, u, enemy } = fixture()
  const standard = chooseWeapon(b, u)
  assert.equal(standard.mode, 'Burst fire')
  u.s.equipment = {
    condition: 100,
    magazines: [],
    helmet: 0,
    brake: false,
    optic: true,
    dressings: 1,
    extraKg: 0.45,
    radio: true,
    pack: false,
  }
  assert.equal(chooseWeapon(b, u).mode, '4× optic')
  assert.equal(chooseWeapon(b, u).burst, 1)
  enemy.x = 20
  assert.equal(chooseWeapon(b, u).optic, false)
  enemy.x = 42
  u.moving = true
  assert.equal(chooseWeapon(b, u).mode, 'Short bursts')
  u.s.equipment.brake = true
  assert.equal(chooseWeapon(b, u).burst, standard.burst)
  u.s.equipment.condition = 30
  u.heat = 0.6
  assert.match(chooseWeapon(b, u).reason, /heat/)
  u.heat = 0
  u.spares = []
  u.inserted!.rounds = 5
  assert.match(chooseWeapon(b, u).reason, /last rounds/)
  u.jam = 1
  assert.equal(chooseWeapon(b, u).burst, 0)
})

test('low morale can break under fire, hide without firing or commanding, then regroup', () => {
  for (const side of [0, 1]) {
    const { b, u, run } = fixture(side)
    u.s.morale = 15
    checkNerve(b, u)
    assert.equal(u.human.response, undefined)
    u.stress = 51
    u.human.fear = 48
    u.lastThreat = b.time
    think(b, u)
    assert.ok(takingRefuge(u))
    assert.equal(u.panickedUntil, 0)
    assert.ok(!inCommand(b, u))
    const stop = u.cover!
    assert.ok(stop)
    run(3.6)
    assert.ok(distance(u, stop) < 0.2)
    assert.equal(intention(b, u).title, 'Hiding')
    assert.equal(u.shots, 0)
    assert.equal(u.stance, 'Prone')
    assert.ok(b.events.some((e) => e.text.includes('Morale broke')))
    assert.ok(b.events.some((e) => e.text.includes('Hiding')))
    run(4)
    assert.ok(!takingRefuge(u))
    assert.equal(u.breakdowns, 1)
    assert.ok(b.events.some((e) => e.text.includes('Regrouped')))
  }
  const { b, u } = fixture()
  u.stress = 51
  u.human.fear = 48
  u.lastThreat = b.time
  checkNerve(b, u)
  assert.equal(u.human.response, undefined)
})

test('a later death needs a personal observation and cannot trigger twice', () => {
  const { b, u, mate } = fixture()
  u.s.bonds = { [mate.s.id]: 90 }
  Object.assign(mate, { x: 17, y: 30, down: true, dead: false })
  noticeCasualty(b, u, mate, true)
  assert.equal(u.human.losses, undefined)
  mate.dead = true
  // Somebody has already knelt beside him and said so.
  mate.pronounced = { by: 99, at: b.time - 1 }
  mate.x = 3
  noticeCasualty(b, u, mate)
  assert.equal(u.human.losses, undefined)
  mate.x = 17
  noticeCasualty(b, u, mate)
  noticeCasualty(b, u, mate)
  assert.deepEqual(u.human.losses, [mate.s.id])
  assert.equal(journal(u).filter((e) => e.title === 'Lost a friend').length, 1)
})

test('grief is usual, flight and reckless attacks are rare and seeded per friend', () => {
  const { b, u, mate } = fixture()
  mate.down = mate.dead = true
  mate.pronounced = { by: 99, at: b.time - 1 }
  u.s.bonds = { [mate.s.id]: 25 }
  recognizeLoss(b, u, mate)
  assert.equal(u.human.response, undefined)
  u.s.bonds[mate.s.id] = 90
  const seeds = new Map<string, number>()
  const counts = new Map<string, number>()
  const reaction = () => u.human.response?.kind
  for (let i = 1; i <= 1000; i++) {
    b.plan.mission.seed = i
    u.human.losses = undefined
    u.human.response = undefined
    recognizeLoss(b, u, mate)
    const name = String(reaction())
    seeds.set(name, i)
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  assert.ok(counts.get('Grieving')! > 850)
  for (const kind of ['Fleeing', 'Reckless attack']) {
    assert.ok(counts.get(kind)! > 0 && counts.get(kind)! < 100)
    const f = fixture(0, campaignRules, [])
    f.b.plan.mission.seed = seeds.get(kind)!
    f.mate.dead = f.mate.down = true
    f.mate.pronounced = { by: 99, at: f.b.time - 1 }
    f.u.s.bonds = { [f.mate.s.id]: 90 }
    recognizeLoss(f.b, f.u, f.mate)
    assert.equal(f.u.human.response?.kind, kind)
    think(f.b, f.u)
    const start = distance(f.u, f.enemy)
    if (kind === 'Fleeing') {
      f.run(1.4)
      assert.ok(distance(f.u, f.enemy) > start)
      assert.equal(f.u.shots, 0)
    } else {
      assert.equal(f.u.mind.weapon?.mode, 'Rapid fire')
      assert.ok(f.u.mind.options.some((o) => o.factors['Reckless attack'] > 0))
      f.run(2.5)
      assert.ok(f.u.shots >= 4)
      assert.ok(distance(f.u, f.enemy) < start)
    }
  }
})

test('only witnessed kills build momentum, which can turn into a costly push and dissipate', () => {
  const { b, u, enemy, second } = fixture()
  enemy.dead = true
  enemy.attacker = u
  const normal = u.s.kills
  decide(b, u, true)
  const baseline = u.mind.confidence
  u.s.kills = 12
  decide(b, u, true)
  assert.ok(u.mind.confidence > baseline)
  u.s.kills = normal
  enemy.x = 96
  observeFall(b, u, enemy)
  assert.equal(u.human.confirmed, undefined)
  enemy.x = 32
  enemy.dead = false
  perceive(b, u)
  enemy.dead = true
  observeFall(b, u, enemy)
  assert.equal(u.human.confirmed, 1)
  assert(!Boolean(u.human.momentum))
  b.plan.mission.seed = 5
  second.attacker = u
  second.dead = true
  confirmKill(b, u, second)
  assert.ok(u.human.momentum)
  assert.ok(b.events.some((e) => e.text.includes('confirmed kills')))
  assert.equal(u.human.momentum.reckless, true)
  assert.ok(b.events.some((e) => e.text.includes('Overconfident')))
  enemy.dead = false
  perceive(b, u)
  decide(b, u, true)
  assert.ok(u.mind.confidence > baseline)
  assert.ok(u.mind.options.some((o) => o.factors.Overconfidence > 0))
  assert.equal(u.mind.weapon?.haste, 1)
  b.order = 'Hold'
  decide(b, u, true)
  assert.ok(!u.advancing)
  u.lastThreat = b.time
  u.stress = 55
  b.update(u)
  assert(!Boolean(u.human.momentum))
})

test('the same success can boost confidence without recklessness or trigger a costly rush', () => {
  for (const trait of ['Assertive', 'Cautious'] as const) {
    const { b, u, enemy, second } = fixture()
    u.trait = trait
    b.plan.mission.seed = 14
    for (const victim of [enemy, second]) {
      victim.dead = true
      victim.attacker = u
      confirmKill(b, u, victim)
    }
    assert.ok(u.human.momentum)
    assert.equal(u.human.momentum.reckless, trait === 'Assertive')
    b.tick += hz * 15
    b.update(u)
    assert.equal(u.human.momentum, undefined)
  }
})

test('the only smoke screen goes to the exposed reloader without changing squad order', () => {
  for (const side of [0, 1]) {
    const { b, u, mate } = fixture(side, campaignRules, [])
    const order = b.units.map((v) => v.s.id)
    // The second soldier starts in a dip. Put the reloader on the exposed lane.
    Object.assign(mate, { x: u.x, y: u.y })
    Object.assign(u, { x: 10, y: 37 })
    mate.inserted!.rounds = 0
    mate.chamber = undefined
    for (const v of [u, mate]) {
      v.stress = 20
      v.lastThreat = b.time
    }
    think(b, mate)
    assert.ok(mate.reload)
    assert.equal(mate.mind.refuge?.protected, false)
    b.environment!.update(b)
    b.environment!.update(b)
    assert.equal(b.events.filter((e) => e.text.includes('Smoke deployed')).length, 1)
    assert.ok(journal(mate).some((e) => e.title === 'Smoke deployed'))
    assert.deepEqual(
      b.units.map((v) => v.s.id),
      order,
    )
  }
})

test('custom ammunition and sights preserve the issued specialist kits on both sides', () => {
  const s = sixRoles()
  for (const t of s.teams)
    for (const v of t.roster) Object.assign(v, { supply: 'Last', fitting: 'Brake' })
  const plan = toPlan(s, true)
  applyReadiness(s, plan)
  const b = new Battle(plan, campaignRules)
  for (const v of b.units) {
    assert.equal(v.ammo, 0)
    assert.ok(v.s.equipment?.brake)
    assert.equal(v.charges, v.s.demolition ? 2 : 0)
    assert.equal(v.traumaBag, !!v.s.medic)
    assert.equal(v.sparesMedical, v.s.medic ? 2 : 0)
  }
})

test('Playground readiness is saved, and earlier combat versions keep their original decisions', () => {
  const setup = defaults(daylight)
  for (const t of setup.teams)
    Object.assign(t.roster[0], { morale: 15, supply: 'Short', careerKills: 12, fitting: 'Optic' })
  const plan = toPlan(setup, true)
  applyReadiness(setup, plan)
  const b = new Battle(plan, campaignRules)
  for (const v of b.units.filter((v) => v.slot === 0)) {
    assert.equal(v.mag, 9)
    assert.equal(v.ammo, 30)
    assert.equal(v.s.morale, 15)
    assert.equal(v.s.kills, 12)
    assert.ok(v.s.equipment?.optic)
  }
  while (b.time < 4) b.step()
  const copy = resume(
    JSON.parse(JSON.stringify({ plan, rules: b.rules, tick: b.tick, commands: [] })),
    false,
  )
  assert.deepEqual(copy.weaponEvents, b.weaponEvents)
  assert.deepEqual(
    copy.units.map((v) => v.human),
    b.units.map((v) => v.human),
  )
  const old = fixture(0, '0.12.0')
  old.u.inserted!.rounds = 1
  think(old.b, old.u)
  assert.equal(old.u.mind.weapon, undefined)
  assert.equal(old.u.mind.refuge, undefined)
  assert.equal(old.u.reload, 0)
})
