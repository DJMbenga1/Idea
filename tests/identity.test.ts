import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCompany, hire, loadCompany, offers, settle, type Company } from '../src/campaign'
import {
  compatibility,
  distressLean,
  distressManner,
  fieldAid,
  fieldNerve,
  fieldWeights,
  identityOf,
  innerLife,
  makeIdentity,
  needBias,
  notableFacet,
  sharedHabit,
  sharedTaste,
  shiftFacet,
  tastes,
} from '../src/identity'
import { evenings, keep, shareTable } from '../src/lives'
import { exchange } from '../src/social'
import { campaignRules, type Plan } from '../src/model'
import { daylight } from '../src/environment'
import { Battle, hz, resume } from '../src/sim'
import { chooseWatch } from '../src/temperament'
import { breakingPoint } from '../src/human'

function company(seed = 1986) {
  const c = createCompany(seed)
  c.funds = 200000
  for (const id of [2, 3, 4]) hire(c, id)
  return c
}
function deploy(c: Company, rules = campaignRules) {
  const plan: Plan = {
    mission: offers(c)[0],
    team: structuredClone(c.team),
    route: 'Center',
    start: 'Advance',
    conditions: daylight,
    reserve: 0,
  }
  c.battle = { plan, rules, tick: 0, commands: [] }
  return new Battle(plan, rules)
}

test('each soldier keeps a stable identity that differs across the roster and survives a save', () => {
  const c = company(77)
  const ids = c.team.map((s) => identityOf(s, c.seed))
  assert.equal(new Set(ids.map((id) => JSON.stringify(id))).size, ids.length)
  assert.deepEqual(c.team[0].identity, makeIdentity(c.team[0], c.seed))
  const loaded = loadCompany(JSON.stringify(c))
  assert.deepEqual(loaded.team[0].identity, c.team[0].identity)
  assert.deepEqual(loadCompany(JSON.stringify(loaded)).team[1].identity, loaded.team[1].identity)
})

test('loading an older company writes identity without rewriting a battle in progress', () => {
  const c = company(91)
  for (const s of [...c.pool, ...c.team]) delete s.identity
  const b = deploy(c, '0.31.0')
  c.battle!.rules = '0.31.0'
  const old = JSON.stringify(c)
  const loaded = loadCompany(old)
  assert.ok(loaded.team[0].identity)
  assert.deepEqual(loaded.battle, JSON.parse(old).battle)
  assert.equal(resume(loaded.battle!, false).revision, 56)
  assert.equal(b.revision, 56)
})

test('shared tastes raise compatibility and a supper can pass a manner impression', () => {
  const c = company(44)
  const [a, b, d] = c.team
  a.identity = {
    facets: { Warmth: 70, Candor: 40, Pride: 30, Steadfastness: 55, Curiosity: 80 },
    values: ['Fellowship', 'Craft'],
    likes: ['maps', 'black coffee'],
    dislike: 'cards',
  }
  b.identity = {
    facets: { Warmth: 66, Candor: 42, Pride: 28, Steadfastness: 50, Curiosity: 74 },
    values: ['Fellowship', 'Loyalty'],
    likes: ['maps', 'rain'],
    dislike: 'chess',
  }
  d.identity = {
    facets: { Warmth: 22, Candor: 80, Pride: 84, Steadfastness: 40, Curiosity: 48 },
    values: ['Courage', 'Privacy'],
    likes: ['cards', 'target practice'],
    dislike: 'maps',
  }
  assert.ok(sharedTaste(a.identity, b.identity))
  assert.ok(compatibility(a, b, c.seed) > compatibility(a, d, c.seed))
  shareTable(c, a, b, 1)
  assert.equal(keep(c, a).impressions?.[0].peer, b.id)
  shareTable(c, a, d, 2)
  const heard = keep(c, d).impressions?.find((row) => row.peer === b.id)
  assert.ok(heard)
  assert.ok(heard!.via.includes(a.id))
})

test('evenings stay reproducible after identity is taken into account', () => {
  const c = company(1990)
  const v = loadCompany(JSON.stringify(c))
  v.team.reverse()
  for (let day = 0; day < 8; day++) {
    c.day++
    v.day++
    evenings(c, [], new Set(), new Set(), new Set())
    evenings(v, [], new Set(), new Set(), new Set())
  }
  for (const s of c.team) assert.deepEqual(c.files[s.id].life, v.files[s.id].life)
})

test('warmth can send a detached soldier to watch a busy teammate under v0.32.0 only', () => {
  const c = company(1988)
  const current = deploy(c)
  const old = new Battle(current.plan, '0.31.0')
  for (const b of [current, old]) {
    const [u, v] = b.allies
    u.trait = 'Methodical'
    u.social!.values.Empathy = 72
    u.social!.values.Cooperation = 52
    u.s.identity = {
      facets: { Warmth: 90, Candor: 40, Pride: 30, Steadfastness: 50, Curiosity: 40 },
      values: ['Fellowship', 'Loyalty'],
      likes: ['maps', 'rain'],
      dislike: 'cards',
    }
    u.kit = true
    b.boxes = []
    Object.assign(u, { x: 15, y: 35 })
    u.mind.allies.push({ id: v.s.id, name: 'Hayes', x: 19, y: 35, face: 0, busy: 'jam' })
    if (b.revision >= 57) assert.equal(chooseWatch(b, u, false)?.ally, v.s.id)
    else assert.equal(chooseWatch(b, u, false), undefined)
  }
})

test('shared tastes colour supper talk', () => {
  const c = company(44)
  const [a, b, d] = c.team
  a.identity = {
    facets: { Warmth: 70, Candor: 40, Pride: 30, Steadfastness: 55, Curiosity: 80 },
    values: ['Fellowship', 'Craft'],
    likes: ['maps', 'black coffee'],
    dislike: 'cards',
    initial: { Warmth: 70, Candor: 40, Pride: 30, Steadfastness: 55, Curiosity: 80 },
  }
  b.identity = {
    facets: { Warmth: 66, Candor: 42, Pride: 28, Steadfastness: 50, Curiosity: 74 },
    values: ['Fellowship', 'Loyalty'],
    likes: ['maps', 'rain'],
    dislike: 'chess',
    initial: { Warmth: 66, Candor: 42, Pride: 28, Steadfastness: 50, Curiosity: 74 },
  }
  d.identity = {
    facets: { Warmth: 22, Candor: 80, Pride: 84, Steadfastness: 40, Curiosity: 48 },
    values: ['Courage', 'Privacy'],
    likes: ['cards', 'target practice'],
    dislike: 'maps',
    initial: { Warmth: 22, Candor: 80, Pride: 84, Steadfastness: 40, Curiosity: 48 },
  }
  for (const day of [1, 2, 3, 4, 5, 6]) shareTable(c, a, b, day)
  assert.ok(c.files[a.id].life!.log.some((e) => e.detail.includes('maps')))
  assert.ok(compatibility(a, b, c.seed) > compatibility(a, d, c.seed))
})

test('manner drifts within a narrow band and older identities receive an initial mark', () => {
  const c = company(19)
  const s = c.team[0]
  const start = identityOf(s, c.seed).facets.Warmth
  for (let i = 0; i < 20; i++) shiftFacet(s, c.seed, 'Warmth', 1)
  assert.equal(s.identity!.facets.Warmth, Math.min(92, start + 12))
  delete s.identity!.initial
  const loaded = loadCompany(JSON.stringify(c))
  assert.deepEqual(loaded.team[0].identity!.initial, loaded.team[0].identity!.facets)
})

test('a shared table leaves a lasting memory that survives a save', () => {
  const c = company(44)
  const [a, b] = c.team
  a.identity = {
    facets: { Warmth: 70, Candor: 40, Pride: 30, Steadfastness: 55, Curiosity: 80 },
    values: ['Fellowship', 'Craft'],
    likes: ['maps', 'black coffee'],
    dislike: 'cards',
    initial: { Warmth: 70, Candor: 40, Pride: 30, Steadfastness: 55, Curiosity: 80 },
  }
  b.identity = {
    facets: { Warmth: 66, Candor: 42, Pride: 28, Steadfastness: 50, Curiosity: 74 },
    values: ['Fellowship', 'Loyalty'],
    likes: ['maps', 'rain'],
    dislike: 'chess',
    initial: { Warmth: 66, Candor: 42, Pride: 28, Steadfastness: 50, Curiosity: 74 },
  }
  shareTable(c, a, b, 1)
  const kept = keep(c, a).keepsakes?.find((row) => row.peer === b.id && row.kind === 'Shared taste')
  assert.ok(kept)
  assert.ok(kept!.detail.includes('maps'))
  assert.ok(c.files[a.id].life!.log.some((e) => e.title.startsWith('Kept ·')))
  const loaded = loadCompany(JSON.stringify(c))
  assert.deepEqual(loaded.files[a.id].life!.keepsakes, c.files[a.id].life!.keepsakes)
})

test('held values colour which needs pull harder', () => {
  const c = company(31)
  const [warm, quiet] = c.team
  warm.identity = {
    facets: { Warmth: 78, Candor: 40, Pride: 30, Steadfastness: 50, Curiosity: 50 },
    values: ['Fellowship', 'Craft'],
    likes: ['maps', 'the workshop'],
    dislike: 'cards',
  }
  quiet.identity = {
    facets: { Warmth: 22, Candor: 40, Pride: 30, Steadfastness: 50, Curiosity: 50 },
    values: ['Privacy', 'Fairness'],
    likes: ['quiet evenings', 'rain'],
    dislike: 'cards',
  }
  assert.ok(needBias(warm, 'Company', c.seed) > needBias(quiet, 'Company', c.seed))
  assert.ok(needBias(quiet, 'Quiet', c.seed) > needBias(warm, 'Quiet', c.seed))
  assert.ok(needBias(warm, 'Mastery', c.seed) > 0)
})

test('a man who holds courage keeps a field judgment of cover', () => {
  const c = company(12)
  c.team[0].identity = {
    facets: { Warmth: 50, Candor: 50, Pride: 50, Steadfastness: 60, Curiosity: 50 },
    values: ['Courage', 'Craft'],
    likes: ['maps', 'rain'],
    dislike: 'cards',
  }
  const b = deploy(c)
  b.tick = 5 * hz
  exchange(b, b.allies[0], 1, 'Cover held', 'Stayed.')
  b.finish('Secured')
  settle(c, b)
  assert.ok(c.files[0].life!.log.some((e) => e.title.startsWith('Judged by courage')))
  assert.ok(c.files[0].life!.keepsakes?.some((row) => row.peer === 1 && row.kind === 'Field act'))
})

test('personality notes describe manner, tastes and how he carries a hard day', () => {
  const c = company(44)
  const s = c.team[0]
  s.identity = {
    facets: { Warmth: 28, Candor: 70, Pride: 40, Steadfastness: 72, Curiosity: 36 },
    values: ['Privacy', 'Craft'],
    likes: ['fishing', 'puzzles'],
    dislike: 'football',
  }
  assert.ok(tastes.includes('fishing'))
  assert.ok(tastes.includes('harmonica'))
  assert.match(innerLife(s, c.seed), /fishing/)
  assert.match(distressManner(s, c.seed), /himself/)
  assert.ok(needBias(s, 'Quiet', c.seed) > 0)
  assert.ok(needBias(s, 'Mastery', c.seed) > 0)
  const made = makeIdentity(s, c.seed)
  assert.equal(made.habits?.length, 2)
  assert.ok(made.habits!.every((taste) => tastes.includes(taste)))
  assert.ok(!made.likes.includes(made.habits![0]))
})

test('habits change needs, compatibility and how a hard day is carried', () => {
  const c = company(44)
  const [quiet, warm] = c.team
  quiet.identity = {
    facets: { Warmth: 28, Candor: 50, Pride: 40, Steadfastness: 50, Curiosity: 40 },
    values: ['Privacy', 'Fairness'],
    likes: ['maps', 'rain'],
    dislike: 'cards',
    habits: ['fishing', 'birds'],
  }
  warm.identity = {
    facets: { Warmth: 74, Candor: 50, Pride: 40, Steadfastness: 50, Curiosity: 40 },
    values: ['Fellowship', 'Loyalty'],
    likes: ['maps', 'cards'],
    dislike: 'chess',
    habits: ['fishing', 'football'],
  }
  const stranger = c.team[2]
  stranger.identity = {
    facets: { Warmth: 50, Candor: 50, Pride: 50, Steadfastness: 50, Curiosity: 40 },
    values: ['Courage', 'Craft'],
    likes: ['chess', 'cooking'],
    dislike: 'maps',
    habits: ['puzzles', 'boot care'],
  }
  assert.equal(sharedHabit(quiet.identity, warm.identity), 'fishing')
  assert.ok(needBias(quiet, 'Quiet', c.seed) > 0)
  assert.ok(needBias(warm, 'Company', c.seed) > needBias(quiet, 'Company', c.seed))
  assert.ok(compatibility(quiet, warm, c.seed) > compatibility(quiet, stranger, c.seed))
  assert.equal(distressLean(quiet, c.seed).company, -1)
  assert.equal(distressLean(warm, c.seed).company, 1)
  quiet.outlook = { strain: 30, traces: [] }
  warm.outlook = { strain: 30, traces: [] }
  shareTable(c, quiet, warm, 1)
  assert.equal(quiet.outlook.strain, 29)
  assert.equal(warm.outlook.strain, 26)
  const kept = keep(c, quiet).keepsakes?.find(
    (row) => row.peer === warm.id && row.kind === 'Shared habit',
  )
  assert.ok(kept?.detail.includes('fishing'))
})

test('an older identity receives habits without changing the likes he already had', () => {
  const c = company(52)
  const s = c.team[0]
  const likes = [...s.identity!.likes]
  delete s.identity!.habits
  const loaded = loadCompany(JSON.stringify(c))
  assert.deepEqual(loaded.team[0].identity!.likes, likes)
  assert.equal(loaded.team[0].identity!.habits?.length, 2)
})

test('a reserved manner is noticed as readily as a warm one', () => {
  const reserved = {
    facets: { Warmth: 18, Candor: 52, Pride: 48, Steadfastness: 55, Curiosity: 44 },
    values: ['Privacy', 'Craft'] as ['Privacy', 'Craft'],
    likes: ['maps', 'rain'] as ['maps', 'rain'],
    dislike: 'cards' as const,
  }
  assert.equal(notableFacet(reserved), 'Warmth')
  const c = company(44)
  const [a, b] = c.team
  a.identity = {
    facets: { Warmth: 60, Candor: 50, Pride: 40, Steadfastness: 50, Curiosity: 70 },
    values: ['Fellowship', 'Craft'],
    likes: ['maps', 'black coffee'],
    dislike: 'cards',
  }
  b.identity = reserved
  shareTable(c, a, b, 1)
  assert.equal(keep(c, a).impressions?.[0].facet, 'Warmth')
  assert.equal(keep(c, a).impressions?.[0].high, false)
})

test('manner, strain and a shared habit change field choices only under v0.36.0', () => {
  const c = company(12)
  const [s, mate] = c.team
  s.identity = {
    facets: { Warmth: 78, Candor: 70, Pride: 72, Steadfastness: 74, Curiosity: 76 },
    values: ['Courage', 'Fellowship'],
    likes: ['maps', 'rain'],
    dislike: 'cards',
    habits: ['pipe smoke', 'puzzles'],
  }
  mate.identity = {
    facets: { Warmth: 40, Candor: 40, Pride: 40, Steadfastness: 40, Curiosity: 40 },
    values: ['Craft', 'Privacy'],
    likes: ['chess', 'quiet evenings'],
    dislike: 'football',
    habits: ['pipe smoke', 'birds'],
  }
  s.outlook = { strain: 42, traces: [] }
  const advance: Record<string, number> = {}
  const cover: Record<string, number> = {}
  const watch: Record<string, number> = {}
  fieldWeights(61, s, 'Advance', advance)
  fieldWeights(61, s, 'Seek cover', cover)
  fieldWeights(61, s, 'Watch teammate', watch, mate, 62)
  assert.equal(advance['Holds courage'], 3)
  assert.equal(advance.Proud, 2)
  assert.equal(advance['Carried strain'], -3)
  assert.equal(cover['Carried strain'], 3)
  assert.equal(watch['Warm manner'], 3)
  assert.equal(watch['Holds fellowship'], 2)
  assert.equal(watch['Holds loyalty'], undefined)
  assert.equal(watch['Shared habit'], 2)
  const old: Record<string, number> = {}
  fieldWeights(60, s, 'Advance', old)
  assert.deepEqual(old, {})
  const quiet = {
    ...s,
    identity: {
      facets: { Warmth: 28, Candor: 40, Pride: 30, Steadfastness: 44, Curiosity: 36 },
      values: ['Privacy', 'Craft'] as ['Privacy', 'Craft'],
      likes: ['quiet evenings', 'rain'] as ['quiet evenings', 'rain'],
      dislike: 'cards' as const,
    },
  }
  const quietWatch: Record<string, number> = {}
  fieldWeights(61, quiet, 'Watch teammate', quietWatch, mate, 40)
  assert.ok((quietWatch['Holds privacy'] ?? 0) < 0)
  assert.ok((quietWatch['Reserved manner'] ?? 0) < 0)
  assert.ok(fieldAid(61, s, mate, 40) > fieldAid(61, quiet, mate, 40))
  assert.equal(fieldAid(60, s, mate, 40), 0)
  const steady = breakingPoint(deploy(c).allies[0], 61)
  const plain = deploy(c, '0.35.0').allies[0]
  plain.s.identity = s.identity
  plain.s.outlook = s.outlook
  assert.ok(steady > breakingPoint(plain, 60))
  assert.equal(fieldNerve(s, 60), 0)
})

test('a settled battle records identity on the briefing copy', () => {
  const c = company(12)
  const b = deploy(c)
  b.tick = 5 * hz
  b.finish('Secured')
  settle(c, b)
  assert.ok(c.reports[0].record.plan.team[0].identity)
})
