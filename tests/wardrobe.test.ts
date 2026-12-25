import test from 'node:test'
import assert from 'node:assert/strict'
import { openYard } from '../src/annals'
import { missions, soldier } from '../src/model'
import { Battle } from '../src/sim'
import { fieldKit, identity, generateLooks, portraitPosition } from '../src/wardrobe'
import { advance, createCompany, hire, loadCompany } from '../src/campaign'
import { defaults, changeSquad, toPlan, promote, lifelineDrill } from '../src/scenario'
import { fabric, panel, sculptFace } from '../src/tailoring'

test('PMC kit stays with the individual, independently of client or armor', () => {
  const profiles = new Set<string>()
  for (let id = 0; id < 16; id++) {
    const s = soldier(id)
    const kit = fieldKit(s, 0)
    assert.ok(['patrol', 'bush', 'knit'].includes(kit.cover))
    profiles.add(JSON.stringify(kit))
    s.plates = true
    assert.deepEqual(fieldKit(structuredClone(s)), kit)
    assert.notDeepEqual(fieldKit(soldier(id + 16)), kit)
  }
  assert.equal(profiles.size, 16)
  for (const mission of missions(1, 0, 112)) {
    const b = new Battle({
      mission,
      team: [soldier(0), soldier(1)],
      route: 'Center',
      start: 'Balanced',
      reserve: 0,
    })
    const covers = b.units.map((u) => fieldKit(u.s, u.side).cover)
    assert.deepEqual(covers.slice(0, 2), ['patrol', 'bush'])
    assert.ok(covers.slice(2).every((cover) => ['patrol', 'bush', 'knit'].includes(cover)))
  }
})

test('cloth meshes have indexed geometry and stay on their canvas swatch in both renderers', () => {
  for (const name of ['joint', 'cap', 'peak', 'bush', 'knit'] as const) {
    const geometry = panel(fabric(name), 3)
    const { position, normal, uv } = geometry.attributes
    assert.ok(geometry.index?.count)
    assert.ok([...position.array, ...normal.array].every(Number.isFinite))
    assert.ok([...geometry.index.array].every((index) => index < position.count))
    for (let i = 0; i < uv.count; i++) {
      assert.ok(uv.getX(i) > 0.5 && uv.getX(i) < 1)
      assert.ok(uv.getY(i) > 0 && uv.getY(i) < 0.5)
    }
    geometry.dispose()
  }
})

test('a full-strength mission has 26 distinct faces, including same-force opponents', () => {
  for (const force of ['PMC', 'USA', 'USSR'] as const) {
    for (let seed = 0; seed < 30; seed++) {
      const team = Array.from({ length: 12 }, (_, i) => soldier(i))
      const other = Array.from({ length: 14 }, (_, i) => soldier(100 + i))
      generateLooks(team, force, seed)
      generateLooks(other, force, seed, team)
      const men = [...team, ...other]
      const kits = men.map((s) => fieldKit(s))
      assert.equal(new Set(kits.map((k) => k.portrait)).size, 26)
      assert.equal(new Set(kits.map((k) => k.frame)).size, 26)
      assert.ok(kits.every((k) => k.force === force))
      if (force !== 'PMC')
        assert.ok(kits.every((k) => !k.beard && k.cover === (force === 'USA' ? 'covered' : 'steel')))
      const clone = structuredClone(other).reverse()
      generateLooks(clone, force, seed, team)
      assert.deepEqual(clone.reverse(), other)
    }
  }
})

test('a procedural recruit keeps his identity after hiring, saves and new candidate pools', () => {
  const c = createCompany()
  c.rep = 90
  c.funds = 100000
  c.seed = 1986
  for (let i = 0; i < 16; i++) advance(c)
  const recruit = c.pool[0]
  assert.ok(recruit.appearance)
  const kit = fieldKit(recruit)
  hire(c, recruit.id)
  const restored = loadCompany(JSON.stringify(c))
  for (let i = 0; i < 24; i++) {
    advance(restored)
    const men = [...restored.team, ...restored.pool]
    assert.equal(new Set(men.map((s) => identity(s).portrait)).size, men.length)
    assert.deepEqual(fieldKit(restored.team.find((s) => s.id === recruit.id)!), kit)
  }
})

test('Playground recasts one squad, retaining its opponents and battle playback', () => {
  const setup = defaults()
  const before = toPlan(setup)
  setup.teams = changeSquad(setup, before, 0, { ...setup.teams[0], force: 'USA', appearanceSeed: 19 })
  const after = toPlan(setup)
  assert.deepEqual(after.adversary, before.adversary)
  assert.ok(after.team.every((s) => s.appearance?.force === 'USA'))
  setup.teams = changeSquad(setup, after, 1, { ...setup.teams[1], force: 'PMC', appearanceSeed: 20 })
  const final = toPlan(setup)
  assert.deepEqual(final.team, after.team)
  assert.notDeepEqual(final.adversary, before.adversary)
  assert.deepEqual(toPlan(JSON.parse(JSON.stringify(setup))), final)
  const a = new Battle(before),
    b = new Battle(final)
  for (let i = 0; i < 800; i++) {
    a.step()
    b.step()
  }
  const snapshot = (battle: Battle) =>
    battle.units.map((u) => [u.s.id, u.x, u.y, u.stance, u.shots, u.hits, u.face, u.down])
  assert.deepEqual(snapshot(a), snapshot(b))
  assert.deepEqual(a.events, b.events)
  setup.teams = changeSquad(setup, final, 0, {
    ...setup.teams[0],
    roster: promote(setup.teams[0].roster, 2),
  })
  const promoted = toPlan(setup)
  assert.deepEqual(promoted.team[0].appearance, final.team[2].appearance)
})

test('every sculpt stays inside its portrait cell, with different geometry across seeds', () => {
  for (let i = 0; i < 32; i++) {
    const s = soldier(i)
    const geo = sculptFace(fieldKit(s))
    const { position, normal, uv } = geo.attributes
    assert.ok([...position.array, ...normal.array].every(Number.isFinite))
    for (let v = 0; v < uv.count; v++) {
      assert.equal(Math.floor(uv.getX(v) * 4), i % 4)
      assert.equal(Math.floor((1 - uv.getY(v)) * 8), Math.floor(i / 4))
    }
    const changed = sculptFace(fieldKit({ ...s, appearance: { force: 'PMC', portrait: i, seed: 187 } }))
    assert.notDeepEqual(changed.attributes.position.array, position.array)
    geo.dispose()
    changed.dispose()
  }
})

test('named applicants keep their photos and receive gear specific to the campaign', () => {
  const a = createCompany()
  a.seed = 1986
  // The two campaigns differ in equipment only, not in how the evenings went.
  openYard(a).still = true
  const b = structuredClone(a)
  b.seed = 1987
  for (let day = 1; day < 5; day++) {
    advance(a)
    advance(b)
  }
  assert.deepEqual(
    a.pool.map((s) => identity(s).portrait),
    b.pool.map((s) => s.face),
  )
  assert.notDeepEqual(
    a.pool.map((s) => fieldKit(s)),
    b.pool.map((s) => fieldKit(s)),
  )
  assert.deepEqual(a.team, b.team)
})

test('helmet and equipment variants have complete surfaces in both renderers', () => {
  for (const name of ['coveredShell', 'shell', 'band', 'goggles'] as const) {
    for (let pattern = 0; pattern < 4; pattern++) {
      const geo = panel(fabric(name), 0, pattern)
      const { position, normal, uv } = geo.attributes
      assert.ok(geo.index?.count)
      assert.ok([...position.array, ...normal.array].every(Number.isFinite))
      for (let i = 0; i < uv.count; i++) {
        assert.ok(uv.getX(i) > 0 && uv.getX(i) < 0.5)
        assert.ok(uv.getY(i) > 0.5 && uv.getY(i) < 1)
      }
      geo.dispose()
    }
  }
})

test('convoy crew have distinct portraits and old rescue files still show their faces', () => {
  const b = new Battle(lifelineDrill(), '0.9.4')
  assert.equal(b.crew.length, 2)
  assert.equal(new Set(b.units.map((u) => portraitPosition(u.s))).size, b.units.length)
  assert.equal(portraitPosition({ face: 8 }), portraitPosition(soldier(8)))
})

test('changing uniforms preserves v0.9.4 training and partner links', () => {
  const setup = defaults()
  setup.teams[0].roster[0].drill = 'Contact check'
  const before = toPlan(setup, true)
  setup.teams = changeSquad(setup, before, 0, { ...setup.teams[0], force: 'USA', appearanceSeed: 1986 })
  const operator = toPlan(setup, true).team[0]
  assert.equal(operator.appearance?.force, 'USA')
  assert.equal(operator.prepared?.[0].drill, 'Contact check')
  assert.equal(operator.partner, before.team[1].id)
  assert.deepEqual(operator.trust, before.team[0].trust)
})

test('Playground names stay with the operator when changing command and survive a saved setup', () => {
  const setup = defaults()
  const squad = setup.teams[1]
  const expected = toPlan({
    ...setup,
    teams: [setup.teams[0], { ...squad, roster: promote(squad.roster, 1) }],
  }).adversary!.team[0]
  squad.roster[1].name = "René O'Neill"
  squad.roster = promote(squad.roster, 1)
  const plan = toPlan(JSON.parse(JSON.stringify(setup)))
  assert.deepEqual(plan.adversary!.team[0], { ...expected, name: "René O'Neill" })
  assert.equal(plan.team[0].name, 'Marek Voss')
})
