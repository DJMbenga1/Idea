import { addAsset } from '../src/logistics'
import { dealers, listings, supplier } from '../src/market'
import { creditJob, factions, groups, initialInfluence, jobWeight, resistance } from '../src/factions'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createCompany, advance, offers, settle, loadCompany, type Company } from '../src/campaign'
import { date, missions, type Mission, type Plan } from '../src/model'
import { Battle, resume, type Outcome } from '../src/sim'

function play(c: Company, m: Mission, outcome: Outcome, kills = 0) {
  const plan: Plan = {
    team: structuredClone(c.team),
    start: 'Balanced',
    reserve: 0,
    route: 'Center',
    mission: m,
  }
  c.battle = { plan, tick: 0, commands: [] }
  const b = new Battle(plan)
  b.allies[0].kills = kills
  b.finish(outcome)
  settle(c, b)
  return b
}

test('all three clients issue jobs daily, rotating districts and routine patrols', () => {
  assert.equal(date(1), '14 Mar 1986')
  const sectors = new Set()
  const routine = new Set()
  for (let day = 1; day <= 84; day++) {
    const list = missions(day, 120, 38)
    assert.equal(new Set(list.map((m) => m.map)).size, 4)
    assert.equal(new Set(list.map((m) => m.seed)).size, 4)
    assert.deepEqual(new Set(list.map((m) => m.client)), new Set(factions))
    for (const m of list) {
      assert.notEqual(m.client, groups[m.enemy].backer)
      assert.ok(m.enemy !== 'USA' && m.enemy !== 'USSR')
      sectors.add([m.name, m.client].join('/'))
      if (m.level === 0) routine.add(m.client)
    }
  }
  assert.equal(sectors.size, 36)
  assert.equal(routine.size, 3)
})

test('opposing patrol, equipment and offer survive replay for all three clients', () => {
  const c = createCompany()
  for (const mission of offers(c)) {
    const plan: Plan = { mission, team: c.team, route: 'Center', start: 'Balanced', reserve: 0 }
    const b = new Battle(plan)
    for (let i = 0; i < 16; i++) b.step()
    const replay = resume(JSON.parse(JSON.stringify({ plan, tick: b.tick, commands: [] })), false)
    const other = (battle: Battle) => battle.units.filter((u) => u.side).map((u) => u.s)
    assert.deepEqual(other(replay), other(b))
    assert.equal(replay.plan.mission.pay, mission.pay)
    const usa = groups[mission.enemy].backer === 'USA'
    const patrol = other(b)
    assert.equal(patrol[0].gun, usa ? 1 : 0)
    if (mission.level) assert.equal(patrol[2].gun, usa ? 2 : 3)
    assert.ok(patrol.every((s) => s.origin === 'Drevnik' && s.appearance?.force === 'PMC'))
    assert.equal(new Set(patrol.map((s) => s.name)).size, mission.count)
  }
})

test('one settlement moves the front and rates once, then the PMC can change sides', () => {
  const c = createCompany()
  const b = play(c, offers(c)[0], 'Secured')
  assert.deepEqual(c.standing, { USA: 2, USSR: -1, Drevnik: 0 })
  assert.equal(c.control[0], 'USA')
  const saved = JSON.stringify(c)
  const restored: Company = JSON.parse(saved)
  settle(c, b)
  assert.equal(JSON.stringify(c), saved)
  const list = offers(restored)
  for (const m of list)
    assert.equal(m.adjustment, ((m.pay - m.adjustment) * restored.standing[m.client]) / 20)
  // Later boards differ between companies, so send the other side's order here.
  const soviet = {
    ...list.find((m) => !m.level)!,
    map: 0,
    client: 'USSR',
    enemy: 'Northstar',
    task: undefined,
    rescue: false,
    bonus: undefined,
  } as const
  play(restored, soviet, 'Secured')
  assert.equal(restored.control[0], 'USSR')
  assert.deepEqual(restored.standing, { USA: 1, USSR: 1, Drevnik: 0 })
  assert.equal(restored.reports[0].income, soviet.pay)
  assert.deepEqual(restored.reports[1].standing, { USA: 2, USSR: -1, Drevnik: 0 })
  advance(restored)
  assert.deepEqual(restored.standing, { USA: 1, USSR: 1, Drevnik: 0 })
  assert.equal(restored.control[0], 'USSR')
})

test('the sector follows the outcome and failed contracts cost standing without paying', () => {
  for (const outcome of ['Defeated', 'Withdrawn', 'Timed out'] as const) {
    const c = createCompany()
    c.control[3] = 'USSR'
    play(c, offers(c)[1], outcome)
    assert.deepEqual(c.standing, { USA: 0, USSR: -1, Drevnik: 0 })
    assert.equal(c.reports[0].income, 0)
    assert.equal(c.control[3], outcome === 'Timed out' ? undefined : 'USA')
  }
})

test('rate modifiers stop at twenty percent without locking out any client', () => {
  const c = createCompany()
  for (let i = 0; i < 6; i++)
    play(
      c,
      offers(c).find((m) => m.client === 'USSR')!,
      'Secured',
    )
  assert.equal(c.standing.USSR, 4)
  assert.ok(factions.every((side) => Math.abs(c.standing[side]) <= 4))
  for (const m of offers(c))
    assert.equal(m.adjustment, ((m.pay - m.adjustment) * c.standing[m.client]) / 20)
})

test('only paid returns move influence, with independent risk, kill and fee weights', () => {
  const job = offers(createCompany(39))[0]
  function result(m: Mission, kills = 0, outcome: Outcome = 'Secured') {
    const c = createCompany(39)
    const b = play(c, m, outcome, kills)
    const before = { ...c.management.influence }
    settle(c, b)
    advance(c)
    assert.deepEqual(c.management.influence, before)
    assert.deepEqual(loadCompany(JSON.stringify(c)).management.influence, before)
    return before.USA
  }
  const base = result(job)
  assert.ok(base > 1 / 3)
  assert.ok(result({ ...job, level: 2 }) > base)
  assert.ok(result({ ...job, pay: job.pay + 1200 }) > base)
  assert.ok(result(job, 1) > base)
  assert.ok(result(job, 2) > result(job, 1))
  assert.equal(result(job, 1, 'Withdrawn'), 1 / 3)
})

test('sustained support mobilizes both rival networks and a switch reverses the trend', () => {
  for (const client of factions) {
    const balance = initialInfluence()
    const list = offers(createCompany(310))
    const job = list.find((m) => m.client === client)!
    const rivals = factions.filter((side) => side !== client)
    const patrols = rivals.map((side) => list.find((m) => groups[m.enemy].backer === side)!)
    const own = list.find((m) => groups[m.enemy].backer === client)!
    for (let i = 0; i < 12; i++) {
      const previous = { ...balance }
      creditJob(balance, job, job.pay, 1)
      assert.ok(balance[client] > previous[client])
      assert.ok(Math.abs(Object.values(balance).reduce((x, y) => x + y) - 1) < 1e-12)
      assert.deepEqual(resistance(own, balance), own)
      for (const m of patrols) {
        assert.ok(resistance(m, balance).resistance! > (resistance(m, previous).resistance ?? 0))
      }
    }
    // A routine patrol gains one rifle at most, so its printed risk stays true.
    for (const m of patrols) assert.equal(resistance(m, balance).count, m.count + (m.level ? 2 : 1))
    const next = list.find((m) => m.client === rivals[0])!
    const before = balance[client]
    creditJob(balance, next, next.pay, 0)
    assert.ok(balance[client] < before)
    assert.ok(balance[next.client] > balance[rivals[1]])
  }
})

test('reinforcements and training are frozen in the signed patrol and replay', () => {
  const c = createCompany(100)
  const base = offers(c)[0]
  c.management.influence = { USA: 0.85, USSR: 0.05, Drevnik: 0.1 }
  const job = offers(c)[0]
  assert.equal(job.level, 0)
  assert.equal(job.count, base.count + 1)
  assert.equal(job.pay, base.pay)
  const plan: Plan = { team: c.team, mission: job, route: 'Center', start: 'Advance', reserve: 0 }
  const old = new Battle({ ...plan, mission: base })
  const deployed = new Battle(plan)
  const enemy = (b: Battle) => b.units.filter((u) => u.side).map((u) => u.s)
  assert.equal(enemy(deployed).length, job.count)
  assert.ok(enemy(deployed)[0].stats.Marksmanship > enemy(old)[0].stats.Marksmanship)
  c.battle = { plan, rules: deployed.rules, commands: [], tick: 0 }
  c.management.influence = initialInfluence()
  const restored = loadCompany(JSON.stringify(c))
  assert.deepEqual(enemy(resume(restored.battle!, false)), enemy(deployed))
  assert.equal(resistance({ ...base, count: 14 }, { USA: 1, USSR: 0, Drevnik: 0 }).count, 14)
})

test('government work fights both proxy networks and independent threats without inventing sponsors', () => {
  const targets = new Set()
  for (let day = 1; day <= 42; day++) {
    const m = missions(day, 0, 9).find((job) => job.client === 'Drevnik')!
    targets.add(m.enemy)
  }
  assert.deepEqual(
    targets,
    new Set(['Northstar', 'Vympel', 'Red Hand', 'Free Orna', 'Home Guard', 'Workers’ Front']),
  )
  const c = createCompany(881)
  const job = { ...offers(c)[0], client: 'Drevnik' as const, enemy: 'Red Hand' as const }
  play(c, job, 'Secured')
  assert.equal(c.control[job.map], 'Drevnik')
  assert.deepEqual(c.standing, { USA: 0, USSR: 0, Drevnik: 2 })
  assert.equal(c.management.work.Drevnik, 1)
  assert.ok(c.management.influence.Drevnik > 1 / 3)
  advance(c)
  assert.equal(c.control[job.map], 'Drevnik')
  play(c, { ...job, day: c.day }, 'Defeated')
  assert.equal(c.control[job.map], undefined)
  const d = createCompany(881)
  play(d, { ...job, enemy: 'Northstar' }, 'Secured')
  assert.deepEqual(d.standing, { USA: -1, USSR: 0, Drevnik: 2 })
})

test('legacy work seeds the bar once and existing regular-army plans remain reproducible', () => {
  const c = createCompany(25)
  const mission = { ...offers(c)[0], enemy: 'USSR' as const }
  const plan: Plan = { team: c.team, mission, route: 'Center', start: 'Balanced', reserve: 0 }
  const raw = JSON.stringify({
    ...c,
    standing: { USA: 2, USSR: -1 },
    management: { ...c.management, work: { USA: 6, USSR: 1 }, influence: undefined },
    battle: { plan, tick: 0, commands: [] },
  })
  const migrated = loadCompany(raw)
  assert.equal(migrated.standing.Drevnik, 0)
  assert.equal(migrated.management.work.Drevnik, 0)
  const { USA, USSR, Drevnik } = migrated.management.influence
  assert.ok(USA > USSR && USSR > Drevnik)
  const first = resume(migrated.battle!, false).units.find((u) => u.side)!.s
  assert.equal(first.name, 'Rfn. Volkov')
  assert.equal(first.appearance?.force, 'USSR')
  assert.deepEqual(loadCompany(JSON.stringify(migrated)).management, migrated.management)
})

test('paid weight can fill part of a tier or cross several at once, independently for each client', () => {
  for (const side of factions) {
    let c = createCompany(754)
    const network = dealers.findIndex((_, i) => supplier(i) === side)
    const patrol = () => missions(c.day, c.rep, c.seed, c.standing).find((m) => m.client === side)!
    const unlocked = () => listings(c, network).filter((o) => o.required)
    play(c, patrol(), 'Withdrawn', 2)
    advance(c)
    assert.equal(c.management.arsenal[side], 0)
    assert.equal(unlocked().length, 0)
    for (const [i, earned] of [0, 1, 3, 4, 4].entries()) {
      const routine = i < 2
      const m = {
        ...patrol(),
        level: routine ? 0 : 2,
        count: routine ? 2 : 8,
        pay: routine ? 2400 : 9000,
      }
      const previous: number = c.management.arsenal[side]
      const b = play(c, m, 'Secured', routine ? 0 : 6)
      settle(c, b)
      c = loadCompany(JSON.stringify(c))
      assert.equal(c.management.work[side], i + 1)
      assert.ok(Math.abs(c.management.arsenal[side] - previous - (routine ? 0.115 : 0.425)) < 1e-9)
      assert.equal(unlocked().length, earned)
      const notices = c.inbox.filter((m) => m.link === 'Armory' && m.title.endsWith(' unlocked'))
      assert.equal(notices.length, earned)
      assert.equal(new Set(notices.map((m) => m.title)).size, earned)
      for (const n of dealers.keys()) {
        if (n !== network) assert.equal(listings(c, n).filter((o) => o.required).length, 0)
      }
    }
  }
})

test('size, risk, kills and the paid fee each add weight, and partial rescues earn proportionally', () => {
  const m = missions(1, 0, 34)[0]
  const base = jobWeight(m, m.pay, 1)
  assert.ok(jobWeight({ ...m, count: m.count + 2 }, m.pay, 1) > base)
  assert.ok(jobWeight({ ...m, level: 2 }, m.pay, 1) > base)
  assert.ok(jobWeight(m, m.pay, 2) > base)
  assert.ok(jobWeight(m, m.pay + 1200, 1) > base)
  assert.equal(jobWeight({ ...m, rescue: true }, m.pay / 2, 1), base / 2)
  assert.equal(jobWeight(m, 0, 2), 0)
})

test('old campaigns recover weighted access once, excluding bonus payments and duplicate reports', () => {
  const c = createCompany(754)
  const m = missions(c.day, c.rep, c.seed)[0]
  play(c, m, 'Secured', 1)
  const expected = c.management.arsenal
  const old = () =>
    loadCompany(
      JSON.stringify({
        ...c,
        management: { ...c.management, arsenal: undefined },
        lifeline: c.reports[0],
      }),
    )
  c.reports[0].income += 500
  const migrated = old()
  assert.deepEqual(migrated.management.arsenal, expected)
  assert.deepEqual(loadCompany(JSON.stringify(migrated)).management.arsenal, expected)
  c.inbox.push({ title: 'USA · M16A2 unlocked', body: '', link: 'Armory', day: 1, read: true })
  assert.equal(listings(old(), 1, 'faction')[1].locked, false)
  c.inbox = []
  c.reports = []
  assert.ok(old().management.arsenal.USA > 0)
  addAsset(c, 'Weapon', 'Atlantic Line', 5)
  assert.equal(listings(old(), 1, 'faction')[3].locked, false)
})
