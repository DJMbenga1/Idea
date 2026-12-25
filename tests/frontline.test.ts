import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createCompany,
  campaignPlan,
  advance,
  available,
  hire,
  loadCompany,
  offers,
  settle,
  releasePrisoner,
  type Company,
} from '../src/campaign'
import { highlights, filmEvents } from '../src/cinema'
import { daylight } from '../src/environment'
import { arrivals, book, clearance } from '../src/freight'
import { briefFront, clearancePay, clearanceTeam, roadClosure, roadReport } from '../src/frontline'
import { groups } from '../src/factions'
import { decide } from '../src/judgment'
import { campaignRules, type Plan } from '../src/model'
import { fieldNote } from '../src/shortwave'
import { Battle, hz, resume } from '../src/sim'
import { territorial } from '../src/war'
import { fieldReport } from '../src/warfare'

const reload = (c: Company) => loadCompany(JSON.stringify(c))
const mission = (c: Company, map = 0) => offers(c).find((m) => m.map === map)!
function deploy(c: Company, map = 0, changes: Partial<Plan> = {}) {
  const plan: Plan = {
    ...structuredClone(
      campaignPlan(c, mission(c, map), c.team, {
        reserve: changes.reserve ?? 0,
        start: 'Advance',
        route: 'South',
        reserveTrigger: changes.reserveTrigger,
      }),
    ),
    conditions: daylight,
    ...changes,
  }
  c.battle = { plan, commands: [], tick: 0, rules: campaignRules }
  return new Battle(plan, campaignRules)
}
// Boards are dealt from the company's seed. Find a company whose board has the
// job a test is about, instead of relying on one particular calendar.
function companyWhere<T>(attempt: (c: Company) => T | false) {
  for (let seed = 1; seed <= 300; seed++) {
    const found = attempt(createCompany(seed))
    if (found) return found
  }
  assert.fail('No company was offered this job')
}
function blocked(c: Company, map = 0) {
  const b = deploy(c, map)
  b.finish('Timed out')
  settle(c, b)
}

test('sector memory follows the faction, covers the previous lane and expires after three days', () => {
  const { c, b, next } = companyWhere((c) => {
    advance(c)
    const m = mission(c, 2)
    if (m.rescue || !territorial(m) || m.enemy !== 'Vympel') return false
    const b = deploy(c, 2)
    b.finish('Withdrawn')
    settle(c, b)
    const next = mission(c, 2)
    return !next.rescue && next.client !== 'USSR' && { c, b, next }
  })
  // The patrol that won the district stays in its guardhouse.
  assert.equal(next.enemy, 'Vympel')
  assert.equal(next.front?.posture, 'Entrenched')
  assert.equal(next.patrol, 'South')
  assert.equal(next.front?.reliefAt, 8)
  assert(!mission(c, 1).front)
  assert(!briefFront(c, { ...b.plan.mission, rescue: true }).front)
  advance(c)
  const order = { ...b.plan.mission, enemy: 'Northstar' as const }
  assert.equal(briefFront(c, order).front?.posture, 'Patrolling')
  advance(c)
  assert(briefFront(c, order).front)
  advance(c)
  assert(!briefFront(c, order).front)
})

test('patrol withdrawal changes the next opening orders and arrival deadline, never the original recording', () => {
  const { c, b } = companyWhere((c) => {
    advance(c)
    const m = mission(c, 1)
    if (m.rescue || !territorial(m) || m.client !== 'USA' || m.enemy !== 'Vympel') return false
    const b = deploy(c, 1)
    b.war!.withdraw(b, 1, 'Heavy losses under pressure')
    b.finish('Secured')
    settle(c, b)
    const next = mission(c, 1)
    return !next.rescue && next.client === 'Drevnik' && { c, b }
  })
  assert.equal(c.reports[0].field?.retreat?.side, 1)
  assert.equal(c.reports[0].record.plan.mission.front, undefined)
  const other = mission(c, 1)
  // Drevnik now targets the checkpoint's new occupants. Only Vympel withdrew.
  assert.equal(c.control[1], 'USA')
  assert.equal(other.client, 'Drevnik')
  assert.equal(groups[other.enemy].backer, 'USA')
  assert.equal(other.front?.posture, 'Entrenched')
  assert.equal(briefFront(c, { ...other, enemy: 'Free Orna' }).front?.posture, 'Patrolling')
  const m = briefFront(c, { ...other, enemy: b.plan.mission.enemy })
  assert.equal(m.front?.posture, 'Regrouping')
  assert.match(fieldNote({ ...m, count: 5 }), /Reserves by 20s/)
  for (const delay of [8, 14, 20]) {
    const next = deploy(c, 1, {
      mission: {
        ...m,
        defend: true,
        task: 'Facility protection',
        rescue: false,
        count: 5,
        front:
          delay === 14
            ? undefined
            : { ...m.front!, posture: delay === 8 ? 'Entrenched' : 'Regrouping', reliefAt: delay },
      },
    })
    const enemy = next.units.filter((u) => u.side)
    assert.equal(next.mode(enemy[0]), delay === 20 ? 'Balanced' : 'Advance')
    next.tick = delay * hz - 1
    next.war!.command(next, 1 / hz)
    assert(enemy.at(-1)!.reserve)
    next.tick++
    next.war!.command(next, 1 / hz)
    assert(!enemy.at(-1)!.reserve)
  }
})

test('guard service persists and releasing a prisoner changes only future briefings', () => {
  const c = createCompany(88)
  advance(c)
  const b = deploy(c, 2),
    guard = b.allies[0],
    prisoner = b.units.find((u) => u.side)!
  prisoner.down = prisoner.human.surrendered = true
  prisoner.human.guard = guard.s.id
  b.finish('Timed out')
  settle(c, b)
  const d = reload(c),
    p = d.prisoners![0]
  assert.equal(p.guard, guard.s.name)
  assert.equal(p.operation, b.plan.mission.name)
  assert(d.files[guard.s.id].tours.at(-1)?.notes.some((n) => n.includes(prisoner.s.name)))
  // The same patrol is short of a man only while he is in custody.
  const order = { ...b.plan.mission, day: d.day }
  const before = briefFront(d, order)
  assert.equal(before.front?.posture, 'Regrouping')
  releasePrisoner(d, p.id)
  assert.equal(briefFront(d, order).front?.posture, 'Patrolling')
  assert.equal(before.front?.posture, 'Regrouping')
  assert.equal(d.reports[0].field?.forces[1].prisoners, 1)
})

test('road clearance checks the final zone, pays once and appears in the ledger, mail and service history', () => {
  const c = createCompany(33)
  blocked(c)
  assert.equal(roadClosure(c, 0), 4)
  assert.match(clearance(c, 'USA'), /road closed/)
  assert.equal(clearance(c, 'USSR'), '')
  assert.match(roadReport(c.reports[0].aftermath), /Road closed/)
  const d = reload(c)
  const b = deploy(d, 0, { mission: { ...mission(d), task: undefined, defend: false, rescue: false } })
  const u = b.allies[0]
  Object.assign(u, b.center)
  assert.equal(clearanceTeam(b), u)
  b.tick = 45 * hz
  b.war!.control(b, [], 1 / hz)
  assert(!clearanceTeam(b))
  Object.assign(u, b.center)
  b.finish('Secured')
  settle(d, b)
  const r = d.reports[0]
  assert.equal(r.income, b.plan.mission.pay + clearancePay)
  assert.equal(r.aftermath?.operatorId, u.s.id)
  assert.equal(roadClosure(d, 0), undefined)
  assert(!mission(d).front?.closedThrough)
  assert(d.inbox.some((m) => m.body.includes('reopened the road')))
  assert(d.files[u.s.id].tours.at(-1)!.notes.some((n) => n.includes('Road reopened')))
  settle(d, b)
  assert.deepEqual(
    d.ledger.filter((e) => e.text.startsWith('Road clearance')).map((e) => e.amount),
    [clearancePay],
  )
  assert.equal(r.record.plan.mission.front?.closedThrough, 4)
})

test('an active Engineer can clear remotely, a reserve or casualty cannot, and failure never extends the closure', () => {
  for (const state of ['ready', 'reserve', 'down', 'withdrawal']) {
    const c = createCompany(1986)
    blocked(c)
    const id = c.team[1].id
    c.files[id].qualifications.push('Engineer')
    const b = deploy(c, 0, { reserve: state === 'reserve' ? 1 : 0 })
    assert.deepEqual(b.plan.engineers, [id])
    b.allies[1].down = state === 'down'
    b.finish(state === 'withdrawal' ? 'Withdrawn' : 'Secured')
    settle(c, b)
    assert.equal(!!c.reports[0].aftermath?.bonus, state === 'ready')
    if (state === 'ready') continue
    assert.equal(roadClosure(c, 0), 4)
    advance(c)
    assert.equal(roadClosure(c, 0), 4)
    advance(c)
    assert(!roadClosure(c, 0))
  }
})

test('reopening a gate resolves only road holds and screens the cargo again before a single receipt', () => {
  for (const rival of [false, true]) {
    const { c, cargo } = companyWhere((c) => {
      advance(c)
      if (mission(c).rescue) return false
      blocked(c)
      const cargo = book(c, 'USA', { slot: 'Dressing', model: 0, price: 50, condition: 100 })
      advance(c)
      advance(c)
      const m = mission(c)
      return m.client === 'USA' && !m.rescue && { c, cargo }
    })
    assert.equal(cargo.state, 'Held')
    assert.equal(cargo.roadHold, true)
    const d = reload(c)
    const b = deploy(d)
    assert.equal(b.plan.mission.client, 'USA')
    Object.assign(b.allies[0], b.center)
    if (rival) d.management.work.USSR++
    b.finish('Secured')
    settle(d, b)
    assert.equal(d.freight![0].state, rival ? 'Held' : 'Received')
    const dispatches = d.inbox.filter((m) => m.dispatch?.manifest === cargo.id)
    assert.equal(dispatches.filter((m) => !m.dispatch?.answer).length, rival ? 1 : 0)
    assert(dispatches.some((m) => m.dispatch?.answer?.includes('Road reopened')))
    if (rival) assert.match(d.freight![0].reason!, /in transit/)
    arrivals(d, () => assert.fail('duplicate arrival'))
    assert.equal(d.stores.items.filter((a) => a.source.includes(cargo.id)).length, rival ? 0 : 1)
  }
})

test('casualty triggers require leader knowledge, a radio and a free channel', () => {
  const c = createCompany(42)
  hire(c, available(c)[0].id)
  assert.equal(c.team.length, 3)
  const b = deploy(c, 0, { reserve: 1, reserveTrigger: 'Casualty' })
  b.allies[1].down = true
  const leader = b.leader!
  b.callReserves()
  assert(!b.pending)
  leader.squad.casualties.set(b.allies[1].s.id, b.time)
  b.plan.radio = ['Silent', 'Full']
  b.callReserves()
  assert(!b.pending)
  b.plan.radio = ['Full', 'Full']
  leader.s.equipment!.radio = false
  b.callReserves()
  assert(!b.pending)
  leader.s.equipment!.radio = true
  leader.stunnedUntil = 1
  b.callReserves()
  assert(!b.pending)
  b.tick = hz
  assert(b.command('Hold'))
  b.callReserves()
  assert.equal(b.orders.length, 1)
  b.transmit()
  assert.equal(b.order, 'Hold')
  b.callReserves()
  assert.equal((b.pending as Battle['pending'])?.trigger, 'Casualty')
  assert.equal(b.orders.length, 1)
})

test('a public claim queues one delayed order, emergency takeover cancels it', () => {
  const b = deploy(createCompany(37), 0, { reserve: 1, reserveTrigger: 'Zone threatened' })
  b.callReserves()
  assert(!b.pending)
  b.progress[1] = 0.1
  b.callReserves()
  assert(b.pending!.due > b.tick)
  assert(b.allies[1].reserve)
  b.allies[0].down = true
  b.war!.command(b, 1 / hz)
  assert(!b.pending)
  assert(!b.allies[1].reserve)
  assert.equal(b.orders.length, 0)
})

test('a contact call replays from the checkpoint through a later manual order and reaches service tapes', () => {
  const c = createCompany(37)
  const b = deploy(c, 0, { reserve: 1, reserveTrigger: 'Contact', route: 'Center' })
  const save = () =>
    resume(JSON.parse(JSON.stringify({ ...c.battle, commands: b.orders, tick: b.tick })), false)
  while (!b.outcome && !b.pending) b.step()
  assert.equal(b.pending?.trigger, 'Contact')
  assert.deepEqual(save().pending, b.pending)
  const due = b.pending!.due
  while (!b.outcome && b.tick < due) b.step()
  assert(!b.allies[1].reserve)
  assert(b.command('Hold'))
  while (!b.outcome) b.step()
  assert.equal(b.orders.length, 1)
  assert.deepEqual(fieldReport(save()), fieldReport(b))
  assert(highlights(b, b.allies[1].s.id, true).some((e) => e.label.includes('reserves')))
  assert(highlights(b, b.allies[0].s.id, true).some((e) => e.label.includes('Standing order')))
  settle(c, b)
  assert(c.files[b.allies[1].s.id].tours.at(-1)?.notes.includes('Called from reserve'))
})

test('paired films mark the same move once and do not give enemy reserve calls to observers', () => {
  const c = createCompany(93)
  const b = deploy(c, 3, { mission: { ...mission(c, 3), count: 4 } })
  b.tick = 45 * hz
  b.war!.control(b, [], 1 / hz)
  b.war!.deploy(b, 1, 'Relief due')
  const events = filmEvents(b, b.allies[0], true, b.allies[1])
  assert.equal(events.filter((e) => e.label.startsWith('Objective')).length, 1)
  assert(!events.some((e) => e.label.includes('Relief due')))
  b.finish('Secured')
  settle(c, b)
  assert.equal(roadClosure(c, 3), 4)
})

test('clearance gives the squad a reason to advance without overriding Hold or capture pressure', () => {
  const c = createCompany(88)
  blocked(c)
  const b = deploy(c)
  const u = b.allies[0]
  const advance = () => {
    decide(b, u, true)
    return u.mind.options.find((o) => o.title === 'Advance')
  }
  assert.equal(advance()?.factors['Road clearance'], 7)
  b.progress[1] = 3
  assert.equal(advance()?.factors['Deny capture'], 22)
  assert.equal(advance()?.factors['Road clearance'], undefined)
  b.order = 'Hold'
  assert(!advance())
})

test('a road hold can clear by natural repair on the customs deadline', () => {
  const c = createCompany(88)
  blocked(c, 1)
  const cargo = book(c, 'USSR', { slot: 'Dressing', model: 0, price: 50, condition: 100 })
  advance(c)
  assert(cargo.roadHold)
  const dispatch = c.inbox.find((m) => m.dispatch?.manifest === cargo.id)!.dispatch!
  assert.equal(dispatch.due, 5)
  advance(c)
  assert.equal(cargo.state, 'Held')
  advance(c)
  assert.equal(cargo.state, 'Received')
  assert.match(dispatch.answer!, /Road reopened/)
})

test('rescue and manual deployments leave standing orders off and legacy returns have no tactical effect', () => {
  const c = createCompany(33)
  const m = mission(c)
  const orders = { route: 'South', start: 'Balanced', reserve: 1, reserveTrigger: 'Contact' } as const
  assert.equal(campaignPlan(c, { ...m, rescue: true }, c.team, orders).reserveTrigger, undefined)
  assert.equal(campaignPlan(c, m, c.team, { ...orders, reserve: 0 }).reserveTrigger, undefined)
  const b = deploy(c, 0, { reserve: 1 })
  b.progress[1] = 3
  b.callReserves()
  assert(!b.pending)
  b.finish('Withdrawn')
  settle(c, b)
  delete c.reports[0].field
  assert.equal(mission(reload(c)).front, undefined)
})

test('mission milestones survive loss of contact and fixed pickups never relocate', () => {
  const c = createCompany(37)
  for (const task of ['Recovery', 'Convoy escort', 'Evacuation', 'Reconnaissance'] as const) {
    const b = deploy(c, 0, {
      mission: { ...mission(c), task, defend: task === 'Convoy escort' || task === 'Evacuation' },
    })
    b.tick = 45 * hz
    b.progress[0] = 4
    for (let n = 0; n < hz; n++) b.war!.control(b, [], 1 / hz)
    assert.equal(b.progress[0], 4)
    assert.equal(b.war!.current.zone, 'A')
    assert.equal(b.war!.moments.length, 0)
    b.progress[0] = 0
    b.war!.control(b, [], 1 / hz)
    assert.equal(b.war!.current.zone, task === 'Reconnaissance' ? 'B' : 'A')
  }
})

test('radio plots preserve the zone at each call, including a move to B', () => {
  const c = createCompany(37)
  const b = deploy(c)
  b.tick = 45 * hz
  b.war!.control(b, [], 1 / hz)
  b.finish('Timed out')
  settle(c, b)
  const calls = reload(c).reports[0].fieldTape!.calls
  assert.equal(calls[0].flank, undefined)
  assert.deepEqual(calls.at(-1)?.flank, [b.center.x, b.center.y])
})
