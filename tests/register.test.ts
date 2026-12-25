import assert from 'node:assert/strict'
import test from 'node:test'
import { bonusText, judgeBonus, offerBonus, type BonusKind } from '../src/bonus'
import {
  advance,
  campaignPlan,
  createCompany,
  loadCompany,
  offers,
  settle,
  type Company,
} from '../src/campaign'
import { forecast } from '../src/environment'
import { factions, groups } from '../src/factions'
import {
  campaignRules,
  finalCap,
  patrolCap,
  patrolKit,
  quote,
  type Mission,
  type Plan,
} from '../src/model'
import { captureStory, opening, orders, sequels, summary } from '../src/operations'
import { sameSurvey, saveSector } from '../src/sector'
import { outlook, strengthLabel, turning } from '../src/shortwave'
import { Battle, resume, type Outcome } from '../src/sim'
import {
  forgetGrounds,
  groundNote,
  keptGrounds,
  missionGround,
  siteKey,
  siteName,
  sites,
} from '../src/sites'
import { applyTwist, dealTwist, markedPositions, twists, type Twist } from '../src/twists'
import { recruitSource } from '../src/world'

const standing = { start: 'Advance', route: 'Center', reserve: 0 } as const
const reload = (c: Company) => loadCompany(JSON.stringify(c))
function fight(c: Company, m: Mission, outcome: Outcome = 'Secured') {
  const plan = structuredClone(campaignPlan(c, m, c.team, standing))
  c.battle = { plan, rules: campaignRules, commands: [], tick: 0 }
  const b = new Battle(plan, campaignRules)
  b.tick = 100
  b.finish(outcome)
  settle(c, b)
  return b
}
// Record that a job was fought without simulating it. Long calendars only need
// the consequences that the register reads.
function log(c: Company, m: Mission, day = c.day) {
  c.reports.unshift({
    day,
    outcome: 'Secured',
    record: { plan: { mission: { ...m, day } } },
  } as unknown as Company['reports'][number])
  c.reports.length = Math.min(30, c.reports.length)
}
const jobOf = (m: Mission) => m.task ?? 'Capture'

test('new work goes to numbered ground that was not the last one fought over in the district', () => {
  const names = new Set<string>()
  const keys = new Set<number>()
  for (let map = 0; map < 4; map++)
    for (const [site] of sites[map].entries())
      for (const ground of site ? [1, 2, 3, 4] : [undefined]) {
        names.add(siteName({ map, site: site as Mission['site'], ground }))
        keys.add(siteKey({ map, site: site as Mission['site'], ground }))
      }
  assert.equal(names.size, 4 * (1 + 5 * 4))
  assert.equal(keys.size, names.size)
  for (let seed = 1; seed <= 6; seed++) {
    const c = createCompany(seed)
    for (let i = 0; i < 40; i++) {
      const m = offers(c)[i % 4]
      if (i) assert(m.site && m.ground)
      const last = c.reports.find((r) => r.record.plan.mission.map === m.map)?.record.plan.mission
      if (last?.ground && !m.stage && jobOf(m) !== 'Recovery' && jobOf(m) !== 'Demolition raid')
        assert(last.ground !== m.ground && last.site !== m.site, m.name)
      // Reading the offers must not move the draw.
      assert.deepEqual(missionGround(c, m), missionGround(structuredClone(c), m))
      log(c, m)
      advance(c)
    }
  }
})

test('a road, a second day and a prompt counterattack return to the same ground with its damage', () => {
  const c = createCompany(123)
  const m = offers(c).find((m) => m.stage === 1)!
  fight(c, m)
  assert.equal(c.world.commitment?.ground, m.ground)
  const d = reload(c)
  const second = offers(d).find((o) => o.stage === 2)!
  assert.deepEqual([second.site, second.ground], [m.site, m.ground])
  assert.equal(groundNote(d, second), 'Fought over yesterday · Damage remains')
  const p = campaignPlan(d, second, d.team, standing)
  assert.equal(p.field.seed, campaignPlan(createCompany(123), m, c.team, standing).field.seed)
  assert(p.sector && sameSurvey(p.sector, p.field))
  const retake = { ...second, stage: undefined, task: 'Recovery' } as const
  assert.deepEqual(missionGround(d, retake), { site: m.site, ground: m.ground })
  assert.equal(groundNote(d, { ...second, ground: 1 + (m.ground! % 4) }), 'New ground')
  // An order without a survey number keeps its key, but the old field can only
  // be reopened when the present rules would draw exactly the same one.
  const old = d.reports[0].record.plan
  delete old.mission.ground
  delete d.world.commitment
  old.field = campaignPlan(d, { ...m, ground: undefined }, d.team, standing).field
  assert.deepEqual(missionGround(d, retake), { site: m.site })
  old.field.seed++
  assert(missionGround(d, retake).ground)
})

test('damage never crosses to another survey, whatever walls and roofs it names', () => {
  const c = createCompany(8)
  const m = { ...offers(c).find((m) => m.level === 1)!, site: 2, ground: 1 } as const
  const b = new Battle(campaignPlan(c, m, c.team, standing), campaignRules)
  const sector = saveSector(b)
  assert.equal(sector.survey, b.plan.field!.seed)
  sector.roofs = [{ index: 99, holes: [], cracks: [], dropped: [0] }]
  const same = new Battle({ ...b.plan, sector }, campaignRules)
  assert.equal(same.environment!.homes.length, b.environment!.homes.length)
  const wrong = structuredClone({ ...b.plan, sector: { ...sector, survey: 1 } })
  wrong.sector.walls = wrong.sector.walls.map((w) => ({ ...w, integrity: 0 }))
  const clean = new Battle({ ...b.plan, sector: undefined }, campaignRules)
  assert.equal(
    new Battle(wrong, campaignRules).environment!.boxes.length,
    clean.environment!.boxes.length,
  )
})

test('an old company with damage filed at every site can start a new job in every district', () => {
  const c = createCompany(77)
  const legacy = { ...offers(c)[0], task: undefined, site: 0 } as const
  const b = new Battle(campaignPlan(c, legacy, c.team, standing), campaignRules)
  const sector = saveSector(b)
  assert.equal(sector.survey, undefined)
  sector.roofs = [{ index: 40, holes: [], cracks: [], dropped: [0, 1] }]
  c.sectors = {}
  c.ruins = {}
  // Four districts, four sites: every key a company could hold before 0.40.0.
  for (let key = 0; key < 16; key++) {
    c.sectors[key] = structuredClone(sector)
    c.ruins[key] = [{ x: 50, y: 35, w: 8, d: 6 } as NonNullable<Plan['ruins']>[number]]
  }
  delete c.world.board
  delete c.world.recent
  c.world.commitment = {
    due: 2,
    map: 1,
    site: 3,
    client: 'USSR',
    task: 'Facility protection',
    name: 'Paper Trail',
  }
  let d = reload(c)
  d.day = 2
  const maps = new Set<number>()
  for (let i = 0; i < 3; i++) {
    for (const m of offers(d)) {
      maps.add(m.map)
      const p = campaignPlan(d, m, d.team, standing)
      if (m.ground) assert(!p.sector && !p.ruins && !p.field.inherited)
      const b = new Battle(p, campaignRules)
      b.step()
      assert(b.units.length > 2)
    }
    advance(d)
    d = reload(d)
  }
  assert.equal(maps.size, 4)
})

test('damage is kept for twenty grounds and never forgotten while a job still needs it', () => {
  const c = createCompany(5)
  const [base] = offers(c)
  c.sectors = {}
  c.ruins = {}
  for (let i = 0; i < 30; i++) {
    const m = { ...base, map: i % 4, site: (1 + (i % 5)) as 1, ground: 1 + (i % 4) }
    c.sectors[1000 + i] = {} as never
    if (i < 24) c.sectors[siteKey(m)] = {} as never
    log(c, m, i + 1)
  }
  c.day = 40
  const job = { map: 0, site: 5, ground: 4 } as const
  c.sectors[siteKey(job)] = {} as never
  c.world.commitment = { ...job, due: 40, client: 'USA', task: 'Recovery', name: 'Kept' }
  forgetGrounds(c)
  const kept = new Set([...Object.keys(c.sectors), ...Object.keys(c.ruins)])
  assert.equal(kept.size, keptGrounds)
  assert(kept.has(String(siteKey(job))))
  // Ground nobody has reported from goes first.
  assert.equal([...kept].filter((key) => Number(key) >= 1000).length, 0)
})

test('companies share their first morning, then every board is dealt from the company seed', () => {
  const people = (c: Company) => offers(c).map((m) => [m.client, m.enemy, m.level, m.map, m.name].join())
  assert.deepEqual(people(createCompany(1)), people(createCompany(2)))
  const boards = new Set<string>()
  const shapes = new Map<string, number>()
  const hard = new Map<number, number>()
  for (let seed = 1; seed <= 40; seed++) {
    const c = createCompany(seed)
    const names = new Set<string>()
    for (let day = 1; day <= 20; day++) {
      const list = offers(c)
      assert.deepEqual(list, offers(reload(c)))
      assert.equal(new Set(list.map((m) => m.map)).size, 4)
      assert.equal(new Set(list.map((m) => m.seed)).size, 4)
      assert.deepEqual(new Set(list.map((m) => m.client)), new Set(factions))
      for (const m of list) {
        const { backer } = groups[m.enemy]
        assert(backer !== m.client, m.client + ' was sent against its own men')
        if (day > 1) assert(!names.has(m.name), m.name)
        names.add(m.name)
      }
      if (day === 2) boards.add(people(c).join())
      if (day > 1) {
        const shape = list.map((m) => m.level).join('')
        shapes.set(shape, (shapes.get(shape) ?? 0) + 1)
      }
      const site = list.find((m) => m.level === 2)?.map
      if (site != null) hard.set(site, (hard.get(site) ?? 0) + 1)
      advance(c)
    }
  }
  assert(boards.size >= 38)
  assert(shapes.size >= 4)
  const usual = (shapes.get('0012') ?? 0) / (40 * 19)
  assert(usual > 0.4 && usual < 0.6)
  // Hard work is not tied to one district.
  assert.equal(hard.size, 4)
  assert(Math.max(...hard.values()) < 2 * Math.min(...hard.values()))
})

test('a second day joins the register instead of clearing it, and its job is fixed at signing', () => {
  const next = new Set<string>()
  for (let seed = 1; seed <= 24; seed++) {
    const c = createCompany(seed)
    const m = offers(c).find((m) => m.stage === 1)!
    assert(sequels[m.task!].includes(m.next!))
    next.add(m.next!)
    fight(c, m)
    const list = offers(c)
    assert.equal(list.length, 4)
    const [job] = list
    assert.deepEqual(
      [job.stage, job.name, job.map, job.client, job.task],
      [2, m.name, m.map, m.client, m.next],
    )
    assert.equal(list.filter((v) => v.stage === 2).length, 1)
    assert.deepEqual(new Set(list.map((v) => v.client)), new Set(factions))
    assert.equal(new Set(list.map(jobOf)).size, 4)
    // Taking other work is allowed, and costs the agreement.
    const trust = c.standing[m.client]
    const other = list.find((v) => v.client !== m.client && !v.stage)
    if (!other) continue
    const spread = createCompany(1)
    fight(spread, { ...other, day: 1 })
    fight(c, other)
    assert.equal(c.world.commitment, undefined)
    assert.equal(c.standing[m.client], Math.max(-4, trust - 1 + spread.standing[m.client]))
    assert(c.inbox.some((v) => v.title === 'Contract lapsed · ' + m.name))
  }
  assert(next.size >= 6)
  let staged = 0,
    medium = 0
  for (let seed = 1; seed <= 30; seed++) {
    const c = createCompany(seed)
    for (let i = 0; i < 15; i++) {
      advance(c)
      for (const m of offers(c)) {
        medium += Number(m.level === 1)
        staged += Number(m.stage === 1)
        assert.equal(m.stage === 1, !!m.next)
      }
    }
  }
  assert(staged / medium > 0.3 && staged / medium < 0.5)
})

test('one winning agreement can replace another, and the abandoned office is told', () => {
  const c = createCompany(3)
  fight(
    c,
    offers(c).find((m) => m.stage === 1)!,
  )
  const first = c.world.commitment!
  const m = offers(c).find((v) => v.stage !== 2 && v.client !== first.client)!
  fight(c, { ...m, level: 1, stage: 1, task: 'Recovery', next: 'Signal hunt' })
  assert.equal(c.world.commitment?.name, m.name)
  assert.equal(c.world.commitment?.task, 'Signal hunt')
  assert.equal(c.inbox.filter((v) => v.title === 'Contract lapsed · ' + first.name).length, 1)
})

test('patrols stay within their limits and hard contracts pay for the rifles they send', () => {
  assert.equal(quote(0, 2), 2400)
  assert.equal(quote(2, 10, 200) - quote(1, 10, 200), 1900)
  const range = [new Set<number>(), new Set<number>(), new Set<number>()]
  for (let seed = 1; seed <= 40; seed++) {
    const c = createCompany(seed)
    c.rep = seed * 5
    c.management.influence.USA = seed * 2
    for (let i = 0; i < 12; i++) {
      for (const m of offers(c)) {
        assert(m.count >= 2 && m.count <= patrolCap)
        range[m.level].add(m.count)
        const fee = m.pay - m.adjustment
        assert(m.level < 2 || fee > quote(1, 6), m.name)
        const [low, high = low] = strengthLabel(m).split('–').map(Number)
        assert(m.count >= low && m.count <= high, m.count + ' is outside ' + strengthLabel(m))
        assert(high <= patrolCap)
      }
      advance(c)
    }
  }
  assert(Math.max(...range[0]) <= 6 && Math.max(...range[2]) >= 10)
  assert(finalCap > patrolCap)
})

test('sixty days in many companies offer every job evenly and seldom twice running', () => {
  const jobs = new Map<string, number>()
  let total = 0,
    repeats = 0,
    fought = 0,
    again = 0
  for (let seed = 1; seed <= 24; seed++) {
    let c = createCompany(seed * 7919)
    let before: string[] = []
    let last = ''
    for (let day = 1; day <= 60; day++) {
      const list = offers(c)
      const board = list.map(jobOf)
      assert.equal(new Set(board).size, day === 1 ? 3 : 4)
      if (day > 14)
        for (const job of board) {
          total++
          jobs.set(job, (jobs.get(job) ?? 0) + 1)
          if (before.includes(job)) repeats++
        }
      before = board
      const m = list[(seed + day) % 4]
      if (day > 1) {
        fought++
        again += Number(jobOf(m) === last)
      }
      last = jobOf(m)
      // Swing the fronts about, as wins and losses would.
      if (day % 3 === 0) delete c.control[m.map]
      else c.control[m.map] = day % 5 ? m.client : (groups[m.enemy].backer ?? m.client)
      const r = c.world.regions[m.map]
      r.lastAction = c.day
      r.supply = (r.supply + day * 17) % 100
      log(c, m)
      advance(c)
      if (day % 10 === 0) {
        const read = offers(c)
        c = structuredClone(c)
        assert.deepEqual(offers(c), read)
        for (const m of read) assert(campaignPlan(c, m, c.team, standing).field.seed >= 0)
      }
    }
  }
  assert.equal(jobs.size, 13)
  for (const [job, n] of jobs) assert(n / total > 0.03 && n / total < 0.14, job + ' ' + n / total)
  assert(repeats / total < 0.25, 'offered yesterday ' + repeats / total)
  assert(again / fought < 0.12, 'fought twice running ' + again / fought)
})

test('side goals are signed with the order, judged once from the battle and paid on their own line', () => {
  const kinds = new Set<BonusKind>()
  let routine = 0,
    given = 0
  for (let seed = 1; seed <= 30; seed++) {
    const c = createCompany(seed)
    for (let i = 0; i < 8; i++) {
      for (const m of offers(c)) {
        if (m.level) assert(m.bonus)
        else {
          routine++
          given += Number(!!m.bonus)
        }
        if (!m.bonus) continue
        kinds.add(m.bonus.kind)
        const share = m.bonus.pay / (m.pay - m.adjustment)
        assert(share > 0.18 && share < 0.27)
        assert.equal(bonusText(m.bonus).includes('undefined'), false)
      }
      advance(c)
    }
  }
  assert.equal(kinds.size, 6)
  assert(given / routine > 0.4 && given / routine < 0.6)
  const c = createCompany(12)
  const m = offers(c).find((m) => m.level === 1)!
  assert.equal(offerBonus({ ...m, finale: true }), undefined)
  assert.notEqual(offerBonus(m, m.bonus!.kind)!.kind, m.bonus!.kind)
  const bonus = { kind: 'Everyone home', pay: 900 } as const
  const b = fight(c, { ...m, bonus })
  const [r] = c.reports
  assert.deepEqual(r.objective, { kind: 'Everyone home', met: true, pay: 900 })
  const side = () => c.ledger.filter((e) => e.text.startsWith('Side goal'))
  assert.deepEqual(
    side().map((e) => e.amount),
    [900],
  )
  const same = createCompany(12)
  fight(same, { ...m, bonus: undefined })
  assert.equal(r.income, same.reports[0].income + 900)
  assert.equal(same.reports[0].objective, undefined)
  const saved = JSON.stringify(c)
  settle(c, b)
  assert.equal(JSON.stringify(c), saved)
  // A recording made without the goal is the same fight.
  const { bonus: _, ...plain } = b.plan.mission
  const record = { rules: campaignRules, commands: [], tick: 60 }
  const [with_, without] = [b.plan, { ...b.plan, mission: plain }].map((plan) =>
    resume({ ...record, plan: structuredClone(plan) }, false),
  )
  assert.deepEqual(with_.events, without.events)
  assert.deepEqual(
    with_.units.map((u) => [u.x, u.y]),
    without.units.map((u) => [u.x, u.y]),
  )
  assert.equal(judgeBonus(without), undefined)
})

test('each side goal reads the finished field and none pays without a win', () => {
  const c = createCompany(12)
  const m = { ...offers(c).find((m) => m.level === 1)!, task: 'Convoy escort' } as const
  const judge = (
    kind: BonusKind,
    change: (b: Battle) => void = () => {},
    outcome: Outcome = 'Secured',
    limit = 2,
  ) => {
    const b = new Battle(
      campaignPlan(c, { ...m, bonus: { kind, pay: 500, limit } }, c.team, standing),
      campaignRules,
    )
    b.tick = 100
    change(b)
    b.finish(outcome)
    const result = judgeBonus(b)!
    assert.equal(result.pay, result.met ? 500 : 0)
    return result.met
  }
  assert(judge('Everyone home'))
  assert(!judge('Everyone home', (b) => (b.allies[1].down = true)))
  assert(judge('Ahead of schedule'))
  assert(!judge('Ahead of schedule', (b) => (b.tick = 20 * 60 * 60)))
  assert(judge('Leave it standing'))
  assert(!judge('Leave it standing', (b) => b.collapses.push({} as never)))
  assert(!judge('Bring one back'))
  assert(
    judge('Bring one back', (b) => {
      const u = b.units.findLast((u) => u.side === 1)!
      u.human.surrendered = true
    }),
  )
  assert(!judge('Cut the head off'))
  assert(judge('Cut the head off', (b) => (b.units.find((u) => u.side === 1)!.down = true)))
  assert(judge('Small detail'))
  assert(!judge('Small detail', undefined, 'Secured', 1))
  for (const outcome of ['Withdrawn', 'Timed out', 'Defeated'] as const)
    assert(!judge('Small detail', undefined, outcome))
})

test('twists keep the printed estimate honest and never react to the day’s purchases', () => {
  const seen = new Map<Twist, number>()
  let total = 0
  for (let seed = 1; seed <= 60; seed++) {
    const c = createCompany(seed)
    for (let i = 0; i < 12; i++) {
      const list = offers(c)
      const dealt = list.flatMap((m) => m.twist ?? [])
      assert(dealt.length <= 2 && new Set(dealt).size === dealt.length)
      if (c.day < 3) assert.equal(dealt.length, 0)
      for (const m of list) {
        total += Number(c.day > 2)
        if (!m.twist) continue
        assert(m.stage !== 2)
        seen.set(m.twist, (seen.get(m.twist) ?? 0) + 1)
        const [low, high = low] = strengthLabel(m).split('–').map(Number)
        assert(m.count >= low && m.count <= high, m.twist)
      }
      // A paid source sees more of the patrol. It does not change the job.
      const informed = reload(c)
      informed.funds = 90000
      for (let map = 0; map < 4; map++) recruitSource(informed, map)
      for (const [i, m] of offers(informed).entries())
        assert.deepEqual(
          [m.twist, m.bonus?.kind, m.task],
          [list[i].twist, list[i].bonus?.kind, list[i].task],
        )
      advance(c)
    }
  }
  assert.equal(seen.size, Object.keys(twists).length)
  const rate = [...seen.values()].reduce((a, b) => a + b, 0) / total
  assert(rate > 0.25 && rate < 0.45, String(rate))
})

test('each twist works through a field that older orders do not have', () => {
  const c = createCompany(9)
  const m = { ...offers(c).find((m) => m.level === 2)!, twist: undefined, count: 7, estimate: 7 }
  const plain = { ...m, bonus: undefined }
  const with_ = (twist: Twist) => applyTwist(plain, twist, 0)
  assert.equal(applyTwist(plain, undefined, 0), plain)
  assert.deepEqual([with_('Short-handed').count, with_('Double shift').count], [5, 8])
  assert(with_('Double shift').pay > plain.pay - plain.adjustment)
  assert.equal(forecast(with_('Night move')).light, 'Night')
  for (let seed = 0; seed < 40; seed++) {
    const sky = forecast({ ...with_('Bad weather'), seed })
    assert(sky.weather !== 'Clear' && !sky.front)
  }
  const kit = (m: Mission) => Array.from({ length: m.count }, (_, i) => patrolKit(m, i))
  assert.notDeepEqual(kit(with_('Flak vests')), kit({ ...with_('Flak vests'), twist: undefined }))
  assert.notDeepEqual(kit(with_('Marksmen')), kit({ ...with_('Marksmen'), twist: undefined }))
  assert.equal(markedPositions(with_('Marked positions'), 0), 1)
  assert.equal(markedPositions(with_('Marked positions'), 2), 2)
  assert.equal(markedPositions(plain, 1), 1)
  for (const change of [{ day: 2 }, { finale: true }, { stage: 2 }] as const)
    for (let seed = 0; seed < 20; seed++)
      assert.equal(dealTwist({ ...plain, day: 9, seed, ...change }, false, []), undefined)
  for (const twist of Object.keys(twists) as Twist[]) {
    const b = new Battle(campaignPlan(c, with_(twist), c.team, standing), campaignRules)
    assert.equal(b.units.filter((u) => u.side === 1).length, with_(twist).count)
  }
})

test('fronts arrive during the fight, and both radios admit that the sky will turn', () => {
  const c = createCompany(6)
  const [m] = offers(c)
  const light = { Clear: 0, Rain: 0, Fog: 0 },
    all = { Clear: 0, Rain: 0, Fog: 0 }
  let fronts = 0
  for (let seed = 0; seed < 3000; seed++) {
    const order = { ...m, rescue: false, twist: undefined, seed }
    const sky = forecast(order)
    all[sky.weather]++
    light[sky.weather] += Number(sky.light === 'Night')
    assert.equal(turning(order), !!sky.front)
    if (sky.front) {
      fronts++
      assert(sky.front.start >= 40 && sky.front.start <= 110)
      const rescue = forecast({ ...order, rescue: true }).front!
      assert(rescue.start >= 20 && rescue.start <= 40)
    }
    if (seed < 40) assert.equal(outlook(c, order).includes('Changing'), !!sky.front)
    // The original forecast is unchanged for orders signed without the new sky.
    const old = forecast({ ...order, sky: undefined })
    if (old.front) assert(old.front.start <= 10)
    assert(!turning({ ...order, sky: undefined }))
  }
  assert(fronts > 1300 && fronts < 1700)
  // Rain should not mean night, nor clear skies day.
  for (const weather of ['Clear', 'Rain', 'Fog'] as const) {
    const share = light[weather] / all[weather]
    assert(share > 0.2 && share < 0.36, weather + ' ' + share)
  }
})

test('each client has three accounts of a job and does not tell the same one twice', () => {
  const tables = [...Object.values(orders).map((v) => v.story), captureStory]
  const texts = new Set<string>()
  for (const table of tables)
    for (const client of factions) {
      assert.equal(table[client].length, 3)
      for (const text of table[client]) {
        assert(!texts.has(text), text)
        texts.add(text)
        const line = opening(text)
        assert(text.startsWith(line) && /[.!?]$/.test(line) && !/U\.S?\.?$/.test(line), line)
      }
    }
  for (let seed = 1; seed <= 12; seed++) {
    const c = createCompany(seed)
    advance(c)
    for (let i = 0; i < 25; i++) {
      for (const m of offers(c)) {
        const last = c.reports.find((r) => {
          const old = r.record.plan.mission
          return old.task === m.task && old.client === m.client
        })
        if (last) assert.notEqual(opening(m.story), opening(last.record.plan.mission.story))
      }
      log(c, offers(c)[i % 4])
      advance(c)
    }
  }
})

test('every job has one plain line for the register', () => {
  const lines = new Set(
    Object.entries(orders).map(([task, { defend }]) =>
      summary({ task: task as keyof typeof orders, defend }),
    ),
  )
  assert.equal(lines.size, Object.keys(orders).length)
  for (const line of lines) {
    assert(line.length <= 60 && line.endsWith('.'), line)
    assert(!/\d/.test(line), line)
  }
  assert(summary({ defend: true }) !== summary({ defend: false }))
})
