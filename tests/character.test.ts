import assert from 'node:assert/strict'
import { test } from 'node:test'
import { talk } from '../src/aftercare'
import { createCompany, loadCompany, offers, settle, type Company } from '../src/campaign'
import { daylight } from '../src/environment'
import { advanceClearance } from '../src/feed'
import { malfunction } from '../src/handling'
import { service } from '../src/history'
import { outfitted } from '../src/logistics'
import { campaignRules, soldier, temperaments, type Mission, type Plan, type Rules } from '../src/model'
import {
  casualtyRecall,
  checkWeapon,
  incomingRecall,
  memoryPriorities,
  strongest,
  weaponMemory,
  type Pattern,
} from '../src/outlook'
import { wound } from '../src/physics'
import { personalVoice } from '../src/personalVoices'
import { account, supportLines } from '../src/reflections'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, resume, type Outcome } from '../src/sim'
import { react } from '../src/tactics'
import { chooseWatch } from '../src/temperament'

function deploy(c: Company, mission: Partial<Mission> = {}, rules: Rules = campaignRules, reserve = 0) {
  const plan: Plan = {
    team: structuredClone(c.team.map((s) => outfitted(c, s))),
    mission: { ...offers(c)[0], ...mission },
    conditions: daylight,
    start: 'Advance',
    route: 'Center',
    reserve,
  }
  c.battle = { plan, tick: 0, rules, commands: [] }
  const b = new Battle(plan, rules)
  b.tick = 5 * hz
  return b
}
function finish(c: Company, b: Battle, outcome: Outcome = 'Secured') {
  b.finish(outcome)
  settle(c, b)
}

test('originals have distinct voices even under identical pressure, with different lines on return', () => {
  const quotes = new Set<string>()
  const starts = new Set<string>()
  for (let id = 0; id < 32; id++) {
    const s = soldier(id)
    const trace = {
      kind: 'Under fire' as const,
      count: 1,
      strength: 40,
      day: 1,
      operation: 'Mill',
      map: 3,
      detail: '',
    }
    const line = account(s, 'Cautious', trace, 'pinned')
    assert.notEqual(line, account(s, 'Cautious', trace, 'wound'))
    assert.equal(line, account({ ...s, name: 'Callsign' }, 'Cautious', trace, 'pinned'))
    if (id < 16) {
      quotes.add(line)
      starts.add(personalVoice(s).war)
    }
    const visits = Array.from({ length: 6 }, (_, i) =>
      account(s, 'Cautious', { ...trace, count: i + 1 }, 'pinned'),
    )
    assert.equal(new Set(visits).size, 6)
  }
  assert.equal(quotes.size, 16)
  assert.equal(starts.size, 16)
})

test('the original account stays on file, survives renaming, and guides a listener’s reply', () => {
  const c = createCompany(1988)
  for (let i = 0; i < 2; i++) {
    const b = deploy(c)
    for (const u of b.allies) u.reflection!.pinned = 4
    finish(c, b)
  }
  const saved = loadCompany(JSON.stringify(c))
  const [s, v] = saved.team
  const first = saved.files[s.id].tours[0].reflection!
  assert.match(first.notes.join(' '), /north in the dark/)
  assert.match(saved.files[v.id].tours[0].reflection!.notes.join(' '), /loose plug/)
  const t = strongest(s, 'Under fire')!
  assert.equal(t.count, 2)
  assert(!first.notes.join(' ').includes(t.quote!))
  assert.equal(
    new Set(temperaments.map((temperament) => supportLines(s, { ...v, temperament }, true, t)[1])).size,
    5,
  )
  const prior = t.strength
  const chat = talk(saved, s.id, v.id, saved.day, t)!
  assert.equal(chat.lines[0], t.quote)
  assert(t.strength < prior)
})

test('real faults affect clearance without changing the cartridge or spending another random number', () => {
  const run = (trait: 'Cautious' | 'Methodical', rules: Rules, dud: boolean) => {
    const c = createCompany(1988)
    c.team[0].temperament = trait
    const b = deploy(c, {}, rules)
    const u = b.allies[0]
    const before = structuredClone(b.plan)
    let rolls = 0
    b.rng = () => {
      rolls++
      return dud ? 0 : 0.005
    }
    const round = u.chamber
    assert(malfunction(b, u))
    const duration = u.jam
    assert('duration' in b.weaponEvents[0])
    assert.equal(b.weaponEvents[0].duration, duration)
    assert.equal(rolls, 1)
    assert.equal(u.fault, dud ? 'Misfire' : 'Feed jam')
    advanceClearance(b, u, duration)
    assert.equal(u.fault, undefined)
    assert.equal(u.chamber === round, !dud)
    assert.deepEqual(b.plan, before)
    finish(c, b)
    return {
      duration,
      stress: u.stress,
      memory: strongest(c.team[0], 'Weapon doubt'),
      events: u.reflection!.events,
    }
  }
  const old = run('Methodical', '0.19.0', false)
  assert.equal(old.memory, undefined)
  assert.equal(old.events.length, 0)
  const fast = run('Methodical', campaignRules, false)
  const careful = run('Cautious', campaignRules, false)
  assert(fast.duration < old.duration && old.duration < careful.duration)
  assert(careful.stress > fast.stress)
  assert.equal(fast.events[0].kind, 'Stoppage')
  assert.match(fast.memory!.detail, /Feed jam/)
  assert.match(run('Cautious', campaignRules, true).memory!.detail, /Misfire/)
})

test('a hesitation belongs to the actual weapon and can be overcome without endangering a teammate', () => {
  const c = createCompany(1988)
  const b = deploy(c)
  b.rng = () => 0
  assert(malfunction(b, b.allies[0]))
  finish(c, b)
  const t = strongest(c.team[0], 'Weapon doubt')!
  const before = t.strength
  assert(t.weapon)
  const next = deploy(c)
  const [u] = next.allies
  const target = next.units.find((v) => v.side)!
  Object.assign(target, { x: u.x + 20, y: u.y })
  assert.equal(weaponMemory(u.s)?.strength, before)
  u.s.equipment!.serial = 'spare'
  assert.equal(checkWeapon(next, u, target), false)
  u.shots = 5
  finish(c, next)
  assert.equal(t.strength, before)
  const run = deploy(c)
  const v = run.allies[0]
  target.x = v.x + 5
  target.y = v.y
  assert(!checkWeapon(run, v, target))
  target.x += 15
  v.lastThreat = run.time
  assert(!checkWeapon(run, v, target))
  run.tick += 2 * hz
  v.mind.team.covering = 1
  assert(!checkWeapon(run, v, target))
  v.mind.team.covering = undefined
  assert(checkWeapon(run, v, target))
  assert(checkWeapon(run, v, target))
  run.tick += hz
  assert(!checkWeapon(run, v, target))
  assert.equal(v.reflection!.events.length, 1)
  v.shots = 3
  finish(c, run)
  assert.equal(t.strength, before - 18)
})

test('changing clients in a district matters only to the soldiers who served both times', () => {
  const c = createCompany(1988)
  finish(c, deploy(c, { client: 'USA', map: 0 }, campaignRules, 1))
  finish(c, deploy(c, { client: 'USSR', map: 0 }))
  assert.match(strongest(c.team[0], 'War weariness')!.detail, /USSR.*USA/)
  assert(!strongest(c.team[1], 'War weariness'))
  const b = deploy(c)
  const u = b.allies[0]
  const values: Record<string, number> = {}
  memoryPriorities(b, u, 'Advance', values, false)
  assert.deepEqual(values, {})
  memoryPriorities(b, u, 'Advance', values, true)
  assert(values['War weariness'] < 0)
  memoryPriorities(b, u, 'Seek cover', values, true)
  assert(values['War weariness'] > 0)
  assert.equal(u.reflection!.events.length, 1)
})

test('a shelter victory can give purpose even to a soldier disillusioned by the cost', () => {
  const c = createCompany(1988)
  const b = deploy(c, { task: 'Village defense' })
  b.allies[1].dead = true
  b.allies[0].reflection!.saw.add(1)
  finish(c, b)
  const s = c.team[0]
  assert.match(strongest(s, 'Purpose')!.detail, /shelter/)
  assert.match(strongest(s, 'War weariness')!.detail, /lost Hayes/)
  assert.match(strongest(s, 'Grief')!.detail, /Saw Hayes/)
  assert(!strongest(c.fallen[0], 'Purpose'))
  const d = createCompany(1988)
  finish(d, deploy(d, { task: 'Evacuation' }), 'Withdrawn')
  assert.match(strongest(d.team[0], 'War weariness')!.detail, /evacuation/)
  assert(!strongest(d.team[0], 'Purpose'))
})

test('helping someone changes which nearby jobs a detached soldier volunteers for, with sight required', () => {
  const c = createCompany(1988)
  const a = deploy(c)
  a.allies[0].helped = 1
  finish(c, a)
  for (const rules of ['0.19.0', campaignRules] as const) {
    const b = deploy(c, {}, rules)
    const [u, v] = b.allies
    u.trait = 'Methodical'
    u.social!.values.Empathy = 20
    u.social!.values.Cooperation = 20
    u.kit = true
    b.boxes = []
    Object.assign(u, { x: 15, y: 35 })
    assert(!chooseWatch(b, u, false))
    u.mind.allies.push({ id: v.s.id, name: 'Hayes', x: 19, y: 35, face: 0, busy: 'jam' })
    assert.equal(chooseWatch(b, u, false)?.ally, rules === campaignRules ? v.s.id : undefined)
    v.bleeding = 1
    casualtyRecall(b, u, v, false)
    assert.equal(u.reflection!.patient, undefined)
    casualtyRecall(b, u, v, true)
    assert.equal(u.reflection!.patient, rules === campaignRules ? v.s.id : undefined)
  }
})

test('a trauma trigger changes short-term priorities, expires, and creates no new sighting', () => {
  for (const trait of temperaments) {
    const c = createCompany(1988)
    c.team[0].temperament = trait
    service(c.team[0]).ptsd = true
    const b = deploy(c)
    const u = b.allies[0]
    react(b, u, b.units.at(-1)!, 5)
    assert.equal(u.reflection!.events[0].kind, 'Trauma reminder')
    assert.equal(u.target, undefined)
    const values: Record<string, number> = {}
    const title = {
      Cautious: 'Seek cover',
      Methodical: 'Hold position',
      Assertive: 'Engage #02',
      Protective: 'Watch teammate',
      Watchful: 'Check contact',
    }[trait]
    memoryPriorities(b, u, title, values, false)
    assert(values['After sudden fire'] > 0)
    b.tick += 5 * hz
    const after = {}
    memoryPriorities(b, u, title, after, false)
    assert.deepEqual(after, {})
    incomingRecall(b, u, true)
    assert.equal(u.reflection!.events.length, 1)
  }
})

test('Belov Mill decisions and shot timing change in play and replay exactly', () => {
  function run(seed: number, tick: number, kind?: Pattern, rules: Rules = campaignRules) {
    const setup = defaults(daylight)
    setup.seed = seed
    for (const s of setup.teams[0].roster) s.outlook = kind
    const b = new Battle(toPlan(setup, true), rules)
    while (!b.outcome && b.tick < tick) b.step()
    return b
  }
  const weary = run(42822, 356, 'War weariness', '0.26.0')
  assert.equal(weary.allies[0].mind.options[0].title, 'Seek cover')
  assert.equal(run(42822, 356, undefined, '0.26.0').allies[0].mind.options[0].title, 'Advance')
  const weapon = run(42824, 444, 'Weapon doubt', '0.23.0')
  assert.equal(weapon.allies[0].shots, 0)
  assert.equal(run(42824, 444, undefined, '0.23.0').allies[0].shots, 1)
  const resumed = resume(
    JSON.parse(
      JSON.stringify({ plan: weapon.plan, rules: weapon.rules, commands: [], tick: weapon.tick }),
    ),
    false,
  )
  assert.deepEqual(resumed.allies[0].reflection, weapon.allies[0].reflection)
  assert.equal(resumed.allies[0].state, 'Checking weapon')
})

test('a talk helps in the field only when the trusted listener is seen free nearby', () => {
  const c = createCompany(1988)
  const first = deploy(c)
  first.allies[0].reflection!.pinned = 5
  finish(c, first)
  const [s, v] = c.team
  const t = strongest(s, 'Under fire')!
  assert(talk(c, s.id, v.id, c.day, t))
  assert.equal(t.listener, v.id)
  const run = (scene: 'unseen' | 'far' | 'distrusted' | 'near' | 'busy' | 'other') => {
    const b = deploy(loadCompany(JSON.stringify(c)))
    const u = b.allies[0]
    if (scene === 'distrusted') u.social!.trust[v.id] = 20
    if (scene !== 'unseen')
      u.mind.allies.push({
        id: scene === 'other' ? 3 : v.id,
        name: 'Hayes',
        x: u.x + (scene === 'far' ? 12 : 3),
        y: u.y,
        face: 0,
        busy: scene === 'busy' ? 'jam' : undefined,
      })
    incomingRecall(b, u, true)
    assert.equal(u.reflection!.shockUntil - b.time, scene === 'near' ? 3 : 5)
    return u.duckUntil
  }
  const normal = run('unseen')
  for (const scene of ['far', 'distrusted', 'busy', 'other'] as const) assert.equal(run(scene), normal)
  assert(run('near') < normal)
})

test('a plate that holds and one that fails leave different accounts and make the next vest matter', () => {
  for (const breach of [true, false]) {
    const c = createCompany(1988)
    const b = deploy(c)
    const u = b.allies[0],
      enemy = b.units.at(-1)!
    u.s.plates = true
    enemy.s.gun = 0
    b.fire(enemy, u)
    const r = b.rounds[0]
    r.energy = breach ? 0.6 : 0.4
    if (breach) u.armor.front[4] = 0.18
    wound(b, u, r, { part: 'torso', plate: 'front', t: 0.25 })
    assert.equal(u.reflection!.breached, breach)
    finish(c, b)
    assert.equal(strongest(c.team[0], 'Under fire')!.incident, breach ? 'breach' : 'stopped')
    const shock = (vest: boolean) => {
      const n = deploy(loadCompany(JSON.stringify(c)))
      const v = n.allies[0]
      v.s.plates = vest
      v.s.equipment!.armor = undefined
      incomingRecall(n, v, true)
      return v.duckUntil
    }
    assert(shock(false) > shock(true))
  }
})

test('loading refreshes only stock active accounts and preserves checkpoints and historical text', () => {
  const c = createCompany(1988)
  const b = deploy(c)
  b.allies[0].reflection!.pinned = 4
  finish(c, b)
  const t = strongest(c.team[0], 'Under fire')!
  delete t.quote
  delete t.incident
  const old = 'Pinned for 4 seconds. “I keep waiting for the next burst.”'
  t.detail = old
  c.files[0].tours[0].reflection!.notes = [old]
  deploy(c, {}, '0.19.0')
  const saved = loadCompany(JSON.stringify(c))
  const fresh = strongest(saved.team[0], 'Under fire')!
  assert.equal(fresh.strength, t.strength)
  assert.match(fresh.detail, /Pinned for 4 seconds.*north in the dark/)
  assert.equal(strongest(saved.battle!.plan.team[0], 'Under fire')!.detail, old)
  assert.equal(saved.files[0].tours[0].reflection!.notes[0], old)
  assert.deepEqual(loadCompany(JSON.stringify(saved)).team[0].outlook, saved.team[0].outlook)
  t.detail = 'Pinned for 4 seconds. “A different account.”'
  assert.equal(strongest(loadCompany(JSON.stringify(c)).team[0], 'Under fire')!.detail, t.detail)
})
