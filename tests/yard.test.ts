import assert from 'node:assert/strict'
import { test } from 'node:test'
import { causes, effects, find, openYard, record, seen, threads, type Happening } from '../src/annals'
import {
  advance,
  campaignPlan,
  createCompany,
  hire,
  loadCompany,
  offers,
  settle,
  type Company,
} from '../src/campaign'
import { dwell, feel, mind, mindOf, says, stir } from '../src/feelings'
import { grudge, slight } from '../src/loyalties'
import { options, reply } from '../src/management'
import { raise } from '../src/matters'
import { campaignRules, last } from '../src/model'
import { beliefNames, leaningNames, persuade, bend, secrets, type Mind } from '../src/nature'
import { Battle, hz } from '../src/sim'
import { caught, expose, reasons, yardDay } from '../src/yard'

function squad(seed = 1990, size = 6) {
  const c = createCompany(seed)
  c.funds = 900000
  c.management.levels.Quarters = 2
  for (let i = 0; c.team.length < size && i < size; i++) hire(c, c.pool[0].id)
  return c
}
function live(c: Company, days: number, each?: (day: number) => void) {
  for (let i = 0; i < days; i++) {
    c.funds = 900000
    advance(c)
    each?.(c.day - 1)
  }
  return c
}
const events = (c: Company) => c.yard!.events
const tags = (c: Company) => new Set(events(c).map((e) => e.tag))
const matter = (c: Company) => c.inbox.find((m) => m.dispatch?.kind === 'yard' && !m.dispatch.answer)!

test('a man is born with a mind of his own, the same one every time he is looked at', () => {
  const c = squad()
  const before = JSON.stringify(c)
  const minds = c.team.map((s) => mindOf(c, s))
  assert.equal(JSON.stringify(c), before)
  assert.deepEqual(
    minds,
    c.team.map((s) => mindOf(c, s)),
  )
  assert.equal(new Set(minds.map((m) => JSON.stringify(m.leans))).size, minds.length)
  for (const m of minds) {
    for (const k of leaningNames) assert(m.leans[k] >= 0 && m.leans[k] <= 100, k)
    for (const k of beliefNames) assert(Math.abs(m.holds[k]) <= 50, k)
    assert(m.past.kin.length > 0)
  }
})
test('the same seed tells the same story, and a saved campaign continues it word for word', () => {
  const a = live(squad(7), 30),
    b = live(squad(7), 30)
  assert.deepEqual(a.yard, b.yard)
  const saved = loadCompany(JSON.stringify(a))
  live(a, 12)
  live(saved, 12)
  assert.deepEqual(saved.yard, a.yard)
  assert.deepEqual(
    saved.team.map((s) => mindOf(saved, s)),
    a.team.map((s) => mindOf(a, s)),
  )
  assert.notDeepEqual(live(squad(8), 30).yard, b.yard)
})
test('a save from before the annals opens, and starts remembering the next evening', () => {
  const c = live(squad(11), 6)
  delete c.yard
  for (const f of Object.values(c.files)) delete f.mind
  const old = loadCompany(JSON.stringify(c))
  assert.equal(old.yard, undefined)
  live(old, 3)
  assert(events(old).length > 1)
  assert(old.team.every((s) => old.files[s.id].mind))
})
test('an evening runs once however often it is asked for', () => {
  const c = live(squad(3), 5)
  const before = JSON.stringify(c)
  assert.deepEqual(yardDay(c, []), [])
  assert.equal(JSON.stringify(c), before)
})
test('left alone, companies talk, quarrel, steal, forgive and make things, and no two alike', () => {
  const all = new Set<string>()
  const shapes = new Set<string>()
  for (const seed of [1, 2, 3, 4, 5]) {
    const c = live(squad(seed, 8), 60)
    for (const t of tags(c)) all.add(t)
    shapes.add([...tags(c)].sort().join())
    for (const e of events(c)) {
      assert(e.title && e.text, e.tag)
      for (const t of [e.title, e.text, ...(e.lines ?? []).map((r) => r.text)])
        assert.doesNotMatch(t, /undefined|NaN|\[object|—/, e.tag + ': ' + t)
      // Nobody quarrels with himself.
      assert.notEqual(e.by, e.to, e.tag)
      if (e.because != null) assert(e.because < e.id)
    }
    for (const s of c.team) {
      const m = mindOf(c, s)
      assert(m.purse >= 0 && Number.isFinite(m.purse))
      assert(m.lasting.length <= 8 && m.core.length <= 5)
      assert(s.morale >= 0 && s.morale <= 100)
      for (const f of [...m.recent, ...m.lasting]) assert.doesNotMatch(says(f), /undefined|—/)
    }
  }
  for (const t of [
    'comfort',
    'argue',
    'agree',
    'reminisce',
    'confide',
    'cards',
    'theft',
    'accuse',
    'fight',
    'prank',
    'name',
    'apology',
    'work',
    'home',
    'exposed',
    'change',
    'drunk',
  ])
    assert(all.has(t), 'never saw ' + t)
  assert(shapes.size > 1)
})
test('one thing leads to another, and the thread can be followed back', () => {
  const c = live(squad(3, 8), 60)
  const long = threads(c)
  assert(long.length && long[0].length >= 3)
  for (const chain of long)
    for (const [i, e] of chain.slice(0, -1).entries()) assert(chain[i + 1].id < e.id)
  const e = events(c).find((e) => e.because != null && find(c, e.because) && !e.hidden)!
  assert(causes(c, e)[0].id === e.because)
  assert(effects(c, find(c, e.because)!).includes(e))
})
test('the annals keep their size, and never lose what a later event depends on first', () => {
  const c = squad(5, 2)
  openYard(c)
  const root = record(c, {
    day: 1,
    kind: 'Talk',
    tag: 'argue',
    by: 0,
    to: 1,
    title: 'a',
    text: 'b',
    weight: 1,
  })
  const big: Omit<Happening, 'id'> = {
    day: 2,
    kind: 'Fight',
    tag: 'fight',
    by: 0,
    to: 1,
    title: 'c',
    text: 'd',
    weight: 3,
    because: root.id,
  }
  record(c, big)
  for (let i = 0; i < 900; i++)
    record(c, { day: 3, kind: 'Talk', tag: 'agree', by: 0, to: 1, title: 'e', text: 'f', weight: 1 })
  assert(events(c).length <= 420)
  assert(find(c, root.id))
})

test('the thief stays unnamed until it comes out', () => {
  let seenOne = 0
  for (const seed of [1, 3, 4, 9, 12, 21]) {
    const c = squad(seed, 8)
    live(c, 45, () => {
      for (const t of c.yard?.thefts ?? []) {
        if (t.solved) continue
        const thief = c.team.find((s) => s.id === t.thief)
        if (!thief) continue
        seenOne++
        const e = find(c, t.event)
        assert(!e || !e.text.includes(last(thief)), e?.text)
        assert.notEqual(e?.by, thief.id)
        const m = mindOf(c, thief)
        for (const f of [...m.recent, ...m.lasting, ...m.core])
          if (f.event === t.event) {
            assert(f.hush)
            assert.doesNotMatch(says(f), /money|took|stole/)
          }
        // Nor does anything visible point at him by name as the culprit.
        for (const v of seen(c))
          if (['silence', 'snoop'].includes(v.tag) && v.because === t.event) assert(false, v.title)
      }
    })
  }
  assert(seenOne > 0)
})
test('clearing a wrongly accused man mends what the accusation broke', () => {
  const c = squad(2, 4)
  const [victim, thief, blamed] = c.team
  const y = openYard(c)
  mind(c, thief).purse = 100
  const e = record(c, {
    day: 1,
    kind: 'Trouble',
    tag: 'theft',
    by: victim.id,
    title: 'x',
    text: 'Gone.',
    weight: 3,
  })
  const charge = record(c, {
    day: 2,
    kind: 'Trouble',
    tag: 'accuse',
    by: victim.id,
    to: blamed.id,
    title: 'x',
    text: 'y',
    weight: 3,
    because: e.id,
  })
  slight(c, victim, blamed.id, 2, 'Theft', 26, 'Orna')
  const t = {
    event: e.id,
    victim: victim.id,
    thief: thief.id,
    amount: 60,
    day: 1,
    suspect: blamed.id,
    accused: charge.id,
  }
  y.thefts.push(t)
  const money = mindOf(c, victim).purse
  caught(c, t, charge, 3)
  assert.equal(mindOf(c, victim).purse, money + 60)
  assert.equal(mindOf(c, thief).purse, 40)
  assert(!grudge(c, victim, blamed.id))
  assert(grudge(c, victim, thief.id)!.heat >= 30)
  assert.match(e.text, new RegExp('It was ' + last(thief)))
  assert(mindOf(c, blamed).recent.some((f) => f.event === charge.id))
})
test('a secret divides the hut by what each man believes, and its owner blames whoever he told', () => {
  const c = squad(6, 5)
  const y = openYard(c)
  const [owner, friend, ...rest] = c.team
  const m = mind(c, owner)
  m.past.secret = 'Deserted'
  const [belief, side] = secrets.Deserted.offends
  for (const s of rest) mind(c, s).holds[belief] = 45 * side
  mind(c, friend).holds[belief] = -45 * side
  friend.bonds![owner.id] = 90
  y.secrets[owner.id] = { knows: [friend.id], via: { [friend.id]: owner.id } }
  const before = rest.map((s) => s.trust?.[owner.id] ?? 50)
  expose(c, owner, { by: friend, day: 1 })
  assert.equal(y.secrets[owner.id].open, 1)
  for (const [i, s] of rest.entries()) assert((s.trust?.[owner.id] ?? 50) < before[i])
  assert.equal(grudge(c, owner, friend.id)?.cause, 'Gave him away')
  // It can only come out once.
  const n = events(c).length
  expose(c, owner, { day: 2 })
  assert.equal(events(c).length, n)
})
test('a secret is only hinted at until it is known', () => {
  const c = live(squad(3, 8), 40)
  for (const s of c.team) {
    const kind = mindOf(c, s).past.secret
    if (!kind || c.yard!.secrets[s.id]?.open != null) continue
    for (const e of events(c)) {
      assert(!e.text.includes(secrets[kind].text), e.text)
      if (e.by === s.id) assert(!e.text.includes(secrets[kind].open), e.text)
    }
  }
})

test('the kind of man decides what an event does to him', () => {
  const c = squad(4, 3)
  const [a, b] = c.team
  const set = (m: Mind, n: number) => {
    m.leans.Spite = m.leans.Temper = n
    m.leans.Tenderness = m.leans.Gloom = 100 - n
  }
  set(mind(c, a), 92)
  set(mind(c, b), 8)
  const angry = stir(c, a, 1, 'robbed', 'about it'),
    sad = stir(c, b, 1, 'robbed', 'about it')
  assert.notEqual(angry.emotion, sad.emotion)
})
test('one bad day has a floor under it, and years can only bend a man so far', () => {
  const c = squad(4, 3)
  const [s] = c.team
  s.morale = 80
  for (let i = 0; i < 12; i++) feel(c, s, 1, 'Grief', 90, 'over it', { event: 100 + i })
  assert.equal(s.morale, 73)
  const m = mind(c, s)
  const born = m.born.leans.Temper
  for (let i = 0; i < 40; i++) bend(m, 'Temper', 9)
  assert(m.leans.Temper <= Math.min(98, born + 26))
  for (let i = 0; i < 40; i++) persuade(m, 'Mercy', 9)
  assert(m.holds.Mercy <= 50)
})
test('a strong memory outlives the week, comes back, and can leave a mark on him', () => {
  const c = squad(4, 3)
  const [s] = c.team
  const m = mind(c, s)
  const f = feel(c, s, 1, 'Grief', 96, 'over Petric', { event: 500, peer: 2 })
  assert(f)
  let change
  for (let day = 2; day < 200 && !change; day++) change = dwell(c, s, day, new Set([2]))
  assert(!m.recent.length)
  assert(change)
  assert.equal(m.core.length, 1)
  assert(change.core.back!.times >= 4)
  assert(change.core.change.length > 0)
})

test('what happens in the field is carried home by the men it happened to', () => {
  const c = squad(1988, 4)
  const team = c.team.slice(0, 4)
  const plan = structuredClone(
    campaignPlan(
      c,
      offers(c).find((m) => !m.rescue)!,
      team,
      { start: 'Advance', route: 'Center', reserve: 0 },
    ),
  )
  c.battle = { plan, rules: campaignRules, commands: [], tick: 0 }
  const b = new Battle(plan, campaignRules)
  b.tick = 5 * hz
  const [u, v, w] = b.allies
  u.friendlyHits.push(v.s.id)
  w.dead = true
  w.friendlyHits.push(v.s.id)
  b.finish('Secured')
  settle(c, b)
  const death = events(c).find((e) => e.tag === 'death')!
  assert.equal(death.by, w.s.id)
  assert.equal(find(c, death.because)?.tag, 'shotOwn')
  const shooter = mindOf(
    c,
    c.team.find((s) => s.id === v.s.id)!,
  )
  assert(shooter.recent.some((f) => f.event === death.id || f.event === death.because))
  const rite = events(c).find((e) => e.tag === 'rite')!
  assert.equal(rite.because, death.id)
  assert(c.yard!.rites!.includes(w.s.id))
  live(c, 3)
  assert.equal(events(c).filter((e) => e.tag === 'rite').length, 1)
  const once = JSON.stringify(c)
  settle(c, b)
  assert.equal(JSON.stringify(c), once)
})

test('a fight can reach the desk, one matter at a time, and every ruling has a consequence', () => {
  for (const key of ['shake', 'stop', 'fine', 'leave']) {
    const c = squad(2, 4)
    openYard(c)
    const [a, b] = c.team
    const e = record(c, {
      day: 1,
      kind: 'Fight',
      tag: 'fight',
      by: a.id,
      to: b.id,
      title: 'x',
      text: 'They fought.',
      weight: 3,
    })
    slight(c, a, b.id, 1, 'Fist fight', 40, 'Orna')
    raise(c, 'fight', e, a, b)
    raise(c, 'fight', e, b, a)
    assert.equal(c.inbox.filter((m) => m.dispatch?.kind === 'yard').length, 1)
    const m = matter(c)
    assert.deepEqual(
      options(c, m).map((o) => o.key),
      ['shake', 'stop', 'fine', 'leave'],
    )
    const n = events(c).length
    reply(c, m.dispatch!.serial, key)
    assert(m.dispatch!.answer)
    if (key !== 'leave') assert.equal(events(c).at(-1)!.because, e.id)
    else assert.equal(events(c).length, n)
    const after = JSON.stringify(c)
    reply(c, m.dispatch!.serial, 'stop')
    assert.equal(JSON.stringify(c), after)
    if (key === 'stop') assert(a.restDay && b.restDay)
  }
})
test('docking an innocent man is remembered against the commander, and a search can clear him', () => {
  const setup = () => {
    const c = squad(2, 5)
    const y = openYard(c)
    const [victim, thief, blamed] = c.team
    mind(c, thief).purse = 100
    mind(c, blamed).purse = 100
    const e = record(c, {
      day: 1,
      kind: 'Trouble',
      tag: 'theft',
      by: victim.id,
      title: 'x',
      text: 'Gone.',
      weight: 3,
    })
    const charge = record(c, {
      day: 1,
      kind: 'Trouble',
      tag: 'accuse',
      by: victim.id,
      to: blamed.id,
      title: 'x',
      text: 'y',
      weight: 3,
      because: e.id,
    })
    y.thefts.push({
      event: e.id,
      victim: victim.id,
      thief: thief.id,
      amount: 60,
      day: 1,
      suspect: blamed.id,
      accused: charge.id,
    })
    raise(c, 'theft', charge, victim, blamed)
    return { c, thief, blamed }
  }
  const { c, thief, blamed } = setup()
  const loyalty = c.management.terms?.[blamed.id]?.loyalty
  const m = matter(c)
  // The dispatch tells the commander nothing that the men do not know.
  for (const o of options(c, m)) assert(!(o.label + o.effect).includes(last(thief)))
  reply(c, m.dispatch!.serial, 'dock')
  assert.equal(mindOf(c, blamed).purse, 40)
  assert(!c.yard!.thefts[0].solved)
  assert(c.files[blamed.id].dissent)
  assert(!m.dispatch!.answer!.includes(last(thief)))
  void loyalty
  let found = 0
  for (let day = 1; day < 20; day++) {
    const { c } = setup()
    c.day = day
    reply(c, matter(c).dispatch!.serial, 'search')
    if (c.yard!.thefts[0].solved) found++
  }
  assert(found > 5 && found < 19)
})
test('a letter with bad news can become a request, and paying it is not forgotten', () => {
  const c = squad(2, 4)
  openYard(c)
  const [s] = c.team
  const kin = mind(c, s).past.kin[0]
  kin.trouble = { kind: 'Roof', since: 1, need: 100, asked: true }
  const e = record(c, { day: 1, kind: 'Home', tag: 'home', by: s.id, title: 'x', text: 'y', weight: 2 })
  raise(c, 'home', e, s)
  const funds = c.funds
  reply(c, matter(c).dispatch!.serial, 'advance')
  assert.equal(c.funds, funds - 100)
  assert(kin.trouble.helped)
  assert(
    mindOf(c, s).recent.some(
      (f) => f.emotion === 'Gratitude' || f.emotion === 'Relief' || f.emotion === 'Hope',
    ),
  )
})
test('each man has his own reasons for what he thinks of another, taken from the record', () => {
  const c = live(squad(3, 6), 40)
  let any = 0
  for (const s of c.team)
    for (const v of c.team) {
      if (s === v) continue
      for (const r of reasons(c, s, v)) {
        any++
        assert(r.weight && Number.isInteger(r.weight))
        if (r.event != null) assert(!find(c, r.event)!.hidden)
      }
    }
  assert(any > 10)
})
