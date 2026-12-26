import { resolveChallenge } from '../src/mutiny'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  advance,
  createCompany,
  hire,
  loadCompany,
  offers,
  payroll,
  secureReturn,
  settle,
  type Company,
} from '../src/campaign'
import {
  asking,
  changeFocus,
  gain,
  memberById,
  negotiate,
  promote,
  qualify,
  trainAs,
  trainingLimit,
} from '../src/career'
import { disciplines, rating } from '../src/attributes'
import { chapters, serviceBook } from '../src/serviceBook'
import { campaignRules, type Plan } from '../src/model'
import { forecast } from '../src/environment'
import { Battle, resume } from '../src/sim'
import { reaction } from '../src/psychology'
import { breakingPoint } from '../src/human'

function deploy(c: Company, reserve = 0) {
  const mission = offers(c)[0]
  const plan: Plan = {
    mission,
    team: structuredClone(c.team),
    conditions: forecast(mission),
    route: 'Center',
    start: 'Advance',
    reserve,
  }
  const b = new Battle(plan, campaignRules)
  c.battle = { rules: b.rules, plan, tick: 0, commands: [] }
  return b
}
function win(c: Company, b: Battle) {
  b.finish('Secured')
  settle(c, b)
}

test('each applicant has 24 graded attributes and six stable private traits that stay out of replays and exported records', () => {
  const c = createCompany(17),
    s = c.pool[0],
    f = c.files[s.id]
  assert.equal(Object.keys(f.traits).length, 6)
  assert.notDeepEqual(f.traits, c.files[0].traits)
  assert.deepEqual(f, createCompany(17).files[s.id])
  const grades = Object.values(disciplines)
    .flat()
    .map((k) => rating(s, k))
  assert.equal(grades.length, 24)
  assert.ok(grades.every((n) => Number.isInteger(n) && n > 0 && n <= 20))
  hire(c, s.id)
  assert.equal(f.joined, 1)
  assert.equal(f, c.files[s.id])
  const b = deploy(c)
  assert.doesNotMatch(JSON.stringify(b.plan), /professionalism|traits|ribbons|tours/)
  s.name = '<script>alert(1)</script>'
  const page = serviceBook(c, s)
  assert.doesNotMatch(page, /<script>|professionalism|proneness/)
  assert.match(page, /&lt;script&gt;/)
})

test('campaign ratings influence soldiers and replay identically from a saved plan without changing the older rules', () => {
  const c = createCompany(82)
  const b = deploy(c),
    u = b.allies[0]
  for (const rules of ['0.8.2', '0.8.3', '0.8.4'] as const) {
    const legacy = new Battle(b.plan, rules)
    assert.equal(legacy.units[0].s.skills, undefined)
  }
  assert.equal(new Battle(b.plan, '0.9.0').revision, 21)
  assert.equal(new Battle(b.plan, '0.9.1').revision, 22)
  assert.equal(new Battle(b.plan, '0.9.4').revision, 25)
  assert.equal(new Battle(b.plan, '0.9.5-visual').revision, 22)
  assert.equal(new Battle(b.plan, '0.9.6-visual').revision, 25)
  assert.equal(new Battle(b.plan, '0.9.5').revision, 26)
  assert.equal(new Battle(b.plan, '0.9.6').revision, 27)
  assert.equal(new Battle(b.plan, '0.9.7').revision, 28)
  assert.equal(new Battle(b.plan, '0.9.8').revision, 28)
  assert.equal(new Battle(b.plan, '0.9.9').revision, 29)
  assert.equal(new Battle(b.plan, '0.10.0').revision, 30)
  assert.equal(new Battle(b.plan, '0.10.1').revision, 31)
  assert.equal(new Battle(b.plan, '0.10.2').revision, 32)
  assert.equal(new Battle(b.plan, '0.10.3').revision, 33)
  assert.equal(new Battle(b.plan, '0.11.0').revision, 34)
  assert.equal(new Battle(b.plan, '0.11.1').revision, 35)
  assert.equal(new Battle(b.plan, '0.12.0').revision, 36)
  assert.equal(new Battle(b.plan, '0.12.1').revision, 37)
  const patrols = new Battle(b.plan, '0.12.2')
  assert.equal(patrols.revision, 37)
  assert.equal(patrols.roleRevision, 4)
  const readiness = new Battle(b.plan, '0.13.0')
  assert.equal(readiness.revision, 38)
  assert.equal(readiness.roleRevision, 3)
  assert.equal(b.roleRevision, 4)
  assert.equal(new Battle(b.plan, '0.14.0').revision, 39)
  assert.equal(new Battle(b.plan, '0.15.0').revision, 40)
  assert.equal(new Battle(b.plan, '0.16.0').revision, 41)
  assert.equal(new Battle(b.plan, '0.17.0').revision, 42)
  assert.equal(new Battle(b.plan, '0.18.0').revision, 43)
  assert.equal(new Battle(b.plan, '0.19.0').revision, 44)
  assert.equal(new Battle(b.plan, '0.20.0').revision, 45)
  assert.equal(new Battle(b.plan, '0.21.0').revision, 46)
  assert.equal(new Battle(b.plan, '0.22.0').revision, 47)
  assert.equal(new Battle(b.plan, '0.23.0').revision, 48)
  assert.equal(new Battle(b.plan, '0.24.0').revision, 49)
  assert.equal(new Battle(b.plan, '0.25.0').revision, 50)
  assert.equal(new Battle(b.plan, '0.26.0').revision, 51)
  assert.equal(new Battle(b.plan, '0.27.0').revision, 52)
  assert.equal(new Battle(b.plan, '0.28.0').revision, 53)
  assert.equal(new Battle(b.plan, '0.29.0').revision, 54)
  assert.equal(b.revision, 71)
  assert.equal(new Battle(b.plan, '0.45.0').revision, 70)
  assert.equal(new Battle(b.plan, '0.43.0').revision, 68)
  assert.equal(new Battle(b.plan, '0.42.0').revision, 67)
  assert.equal(new Battle(b.plan, '0.41.0').revision, 66)
  assert.equal(new Battle(b.plan, '0.40.0').revision, 65)
  assert.equal(new Battle(b.plan, '0.39.0').revision, 64)
  assert.equal(new Battle(b.plan, '0.38.0').revision, 63)
  assert.equal(new Battle(b.plan, '0.37.0').revision, 62)
  assert.equal(new Battle(b.plan, '0.36.0').revision, 61)
  assert.equal(new Battle(b.plan, '0.35.0').revision, 60)
  assert.equal(new Battle(b.plan, '0.34.0').revision, 59)
  assert.equal(new Battle(b.plan, '0.33.0').revision, 58)
  assert.equal(new Battle(b.plan, '0.30.0').revision, 55)
  assert.equal(new Battle(b.plan, '0.31.0').revision, 56)
  assert.equal(new Battle(b.plan, '0.32.0').revision, 57)
  const skills = u.s.skills!
  skills.Reflexes = skills.Courage = 4
  const slow = reaction(u),
    fear = breakingPoint(u)
  skills.Reflexes = skills.Courage = 20
  assert.ok(slow > reaction(u))
  assert.ok(fear < breakingPoint(u))
  for (let i = 0; i < 160; i++) b.step()
  c.battle!.tick = b.tick
  const restored = resume(loadCompany(JSON.stringify(c)).battle!, false)
  assert.equal(restored.rules, campaignRules)
  assert.equal(restored.tick, b.tick)
  assert.deepEqual(
    restored.units.map((u) => [u.x, u.y, u.stress, u.shots]),
    b.units.map((u) => [u.x, u.y, u.stress, u.shots]),
  )
})

test('changing focus preserves separate progress and aptitude changes advanced development', () => {
  const c = createCompany(5),
    s = c.team[0],
    f = c.files[0]
  s.progress = 90
  trainAs(c, 0, 'Rifleman')
  assert.equal(s.focus, 'Weapon handling')
  assert.equal(s.progress, 0)
  gain(s, 30, f)
  const progress = s.progress
  changeFocus(s, f, 'Marksmanship')
  assert.equal(s.progress, 90)
  changeFocus(s, f, 'Weapon handling')
  assert.equal(s.progress, progress)
  s.skills!['Weapon handling'] = 18
  s.progress = 0
  const fast = structuredClone(s)
  gain(s, 50, { ...f, traits: { ...f.traits, potential: 4, professionalism: 4 } })
  gain(fast, 50, { ...f, traits: { ...f.traits, potential: 19, professionalism: 19 } })
  assert.ok(fast.progress > s.progress)
})

test('certification requires service and skill, applies once and unlocks senior rank and pay review', () => {
  const c = createCompany(20),
    s = c.team[0],
    f = c.files[0]
  promote(c, 0)
  assert.equal(f.grade, 0)
  assert.equal(qualify(s, f, 1), undefined)
  s.ops = 10
  promote(c, 0)
  promote(c, 0)
  assert.equal(f.grade, 1)
  s.skills!.Decisions = 13
  assert.equal(qualify(s, f, 1), undefined)
  s.skills!.Decisions = 14
  assert.equal(qualify(s, f, 1), 'Commander')
  assert.equal(qualify(s, f, 1), undefined)
  assert.equal(s.stats.Leadership, 18)
  promote(c, 0)
  assert.equal(f.grade, 2)
  assert.ok(f.contract.due <= s.ops)
  const wanted = asking(s, f, false),
    before = payroll(c),
    pay = s.pay
  negotiate(c, s.id, wanted)
  assert.equal(payroll(c), before + wanted - pay)
  assert.equal(f.contract.due, 15)
  assert.equal(f.events.at(-1)?.title, 'Pay agreement')
  negotiate(c, s.id, wanted + 5)
  assert.equal(s.pay, wanted)
})

test('a final counteroffer cannot be bargained down again or bypassed through recruitment', () => {
  const c = createCompany(8),
    s = c.pool[0],
    f = c.files[s.id]
  Object.assign(f.traits, { loyalty: 19, ambition: 4 })
  negotiate(c, s.id, 5)
  const counter = f.contract.counter!
  assert.ok(counter < s.pay)
  negotiate(c, s.id, counter - 5)
  assert.equal(f.contract.until, 4)
  hire(c, s.id)
  assert.equal(c.team.length, 2)
  advance(c)
  advance(c)
  advance(c)
  negotiate(c, s.id, counter)
  assert.equal(s.pay, counter)
  hire(c, s.id)
  assert.equal(c.team[2], s)
  assert.equal(f.contract.due, 5)
})

test('a scar survives medical clearance and lowers the training ceiling, while birthdays advance with the calendar', () => {
  const c = createCompany(36),
    s = c.team[0],
    f = c.files[0]
  const b = deploy(c)
  b.allies[0].injury = 'leg'
  b.allies[0].wounds.push({
    part: 'leg',
    limb: 'left leg',
    severity: 1.2,
    time: 1,
    bleed: 0.1,
    angle: 0,
    blunt: false,
    dressed: true,
  })
  const prior = rating(s, 'Agility')
  win(c, b)
  assert.ok(s.days >= 3)
  while (c.team[0].days) advance(c)
  assert.equal(c.team[0].days, 0)
  assert.equal(f.scars[0].location, 'left leg')
  assert.equal(rating(s, 'Agility'), prior - 1)
  assert.equal(trainingLimit(f, 'Agility'), 19)
  changeFocus(s, f, 'Agility')
  s.skills!.Agility = 19
  gain(s, 100, f)
  assert.equal(rating(s, 'Agility'), 19)
  const age = s.age
  for (let i = 0; i < 365; i++) advance(c)
  assert.equal(s.age, age + 1)
  assert.ok(f.events.some((e) => e.title === 'Cleared for duty'))
})

test('the service archive follows prisoners home and retains the final field records of retired and fallen soldiers', () => {
  const c = createCompany(48)
  hire(c, 2)
  const b = deploy(c)
  b.allies[0].human.surrendered = true
  b.allies[1].dead = true
  b.allies[2].lost = 'left arm'
  b.finish('Defeated')
  settle(c, b)
  assert.equal(c.team.length, 0)
  assert.ok(c.files[0].events.some((e) => e.title.startsWith('Lost a friend')))
  assert.equal(c.files[1].tours[0].status, 'Killed')
  assert.equal(c.files[2].scars[0].location, 'left arm')
  assert.equal(memberById(c, 0), c.captives![0].soldier)
  secureReturn(c, 0)
  const d = loadCompany(JSON.stringify(c))
  assert.equal(d.team[0].id, 0)
  assert.ok(d.files[0].events.some((e) => e.title === 'Returned from captivity'))
  assert.equal(memberById(d, 2), d.retired![0])
  assert.equal(memberById(d, 1), d.fallen[0])
})

test('the rescue, the rescuer and both citations appear in the deployment record', () => {
  const c = createCompany(11),
    b = deploy(c)
  b.allies[1].evacuatedBy = 0
  Object.assign(b.allies[0], { helped: 1, evacuations: 1, injury: 'arm' })
  win(c, b)
  assert.ok(c.files[0].tours[0].notes.includes('Evacuated Evan Hayes'))
  assert.ok(c.files[1].tours[0].notes.includes('Evacuated by Marek Voss'))
  for (const medal of ['Lifesaver', 'Cross of Merit'] as const) {
    assert.ok(c.files[0].ribbons.includes(medal))
    assert.ok(c.files[0].tours[0].notes.includes('Awarded · ' + medal))
  }
})

test('a 50-deployment file survives the replay cap and repeated reloads, excluding unused reserves', () => {
  let c = createCompany(1988)
  for (let i = 1; i <= 50; i++) {
    // Keep both veterans employed throughout this archive endurance run.
    for (const p of [...(c.challenges ?? [])]) assert(resolveChallenge(c, p.origin, 'Accept'))
    const b = deploy(c, i === 1 ? 1 : 0)
    Object.assign(b.allies[0], { hits: 4, kills: 1, shots: 9 })
    win(c, b)
    c = loadCompany(JSON.stringify(c))
    advance(c)
  }
  const f = c.files[0]
  assert.equal(c.reports.length, 30)
  assert.equal(f.tours.length, 50)
  assert.equal(c.files[1].tours.length, 49)
  assert.deepEqual(f.tours[0].peers, [])
  assert.equal(f.tours[0].name, 'Dustfall')
  assert.equal(f.tours[49].number, 50)
  assert.equal(
    f.tours.reduce((n, t) => n + t.kills, 0),
    c.team[0].kills,
  )
  assert.equal(new Set(f.ribbons).size, f.ribbons.length)
  assert.ok(f.ribbons.includes('Veteran’s Star'))
  assert.ok(f.ribbons.includes('Command Citation'))
  assert.equal(c.team[0].temperament, 'Assertive')
  assert.ok(f.events.some((e) => e.kind === 'Character'))
  assert.equal(chapters(f, c.team[0]).length, 5)
  assert.match(serviceBook(c, c.team[0]), /Deployments 41–50/)
  assert.ok(JSON.stringify(c).length < 1_000_000)
})

test('legacy saves recover retained reports once without inventing missing missions or reapplying results', () => {
  const c = createCompany(14)
  c.team[0].ops = 43
  c.team[0].kills = 13
  const b = deploy(c, 1)
  win(c, b)
  const raw = JSON.stringify(c, (k, v) => (k === 'files' || k === 'skills' ? undefined : v))
  const migrated = loadCompany(raw)
  assert.equal(migrated.files[0].tours[0].number, 44)
  assert.equal(migrated.files[0].tours.length, 1)
  assert.equal(migrated.files[0].tours[0].field, undefined)
  assert.equal(migrated.files[1].tours.length, 0)
  assert.equal(migrated.team[0].kills, 13)
  assert.ok(migrated.team[0].skills)
  assert.equal(migrated.reports[0].record.plan.team[0].skills, undefined)
  assert.deepEqual(loadCompany(JSON.stringify(migrated)).files, migrated.files)
})

test('a career checkpoint preserves soldier skills, a moving weather front and a launched flare together', () => {
  const c = createCompany(34)
  const plan = deploy(c).plan
  plan.conditions = {
    light: 'Night',
    weather: 'Clear',
    wind: 'South',
    front: { weather: 'Rain', start: 5 },
  }
  const b = new Battle(plan, campaignRules)
  assert.ok(b.launchFlare(51, 34))
  for (let i = 0; i < 240; i++) b.step()
  c.battle = { rules: b.rules, plan, tick: b.tick, commands: b.orders }
  const copy = resume(loadCompany(JSON.stringify(c)).battle!, false)
  assert.deepEqual(copy.allies[0].s.skills, c.team[0].skills)
  assert.deepEqual(copy.environment!.conditions, plan.conditions)
  assert.deepEqual(copy.environment!.flare, { x: 51, y: 34, start: 0 })
  assert.equal(copy.canFlare, false)
})

test('a missing personnel file is rebuilt once without replacing surviving files or applying a tour twice', () => {
  const c = createCompany(42)
  win(c, deploy(c))
  const intact = structuredClone(c.files[1])
  const applicant = c.pool[0]
  delete c.files[0]
  delete c.files[applicant.id]
  const restored = loadCompany(JSON.stringify(c))
  assert.deepEqual(restored.files[1], intact)
  assert.deepEqual(restored.team, c.team)
  assert.equal(restored.files[0].tours.length, 1)
  assert.equal(restored.files[0].tours[0].name, c.reports[0].record.plan.mission.name)
  assert.equal(restored.files[applicant.id].joined, undefined)
  assert.equal(restored.funds, c.funds)
  assert.deepEqual(loadCompany(JSON.stringify(restored)).files, restored.files)
})
