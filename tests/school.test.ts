import { millRules } from './fixtures'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  advance,
  createCompany,
  hire,
  loadCompany,
  offers,
  payroll,
  settle,
  type Company,
} from '../src/campaign'
import { treat } from '../src/care'
import {
  applied,
  burstSize,
  orient,
  recallDrill,
  shotFactor,
  steadyShot,
  witnessed,
  type Drill,
} from '../src/drills'
import { daylight } from '../src/environment'
import { advanceReload, beginReload } from '../src/feed'
import { campaignRules, type Plan, type Rules } from '../src/model'
import { occurred } from '../src/review'
import { defaults, member, toPlan } from '../src/scenario'
import {
  eligibility,
  forecastLesson,
  grade,
  prepare,
  recordOf,
  schedule,
  timetable,
  type Course,
} from '../src/school'
import { serviceBook } from '../src/serviceBook'
import { Battle, hz, resume } from '../src/sim'
import { disposition, reputation } from '../src/social'

const course: Course = { drill: 'Contact check', mentor: 1, pace: 'Standard' }
function deploy(c: Company, reserve = 0) {
  const plan: Plan = {
    team: structuredClone(c.team),
    mission: offers(c)[0],
    conditions: daylight,
    start: 'Advance',
    route: 'Center',
    reserve,
  }
  c.battle = { plan, tick: 0, rules: campaignRules, commands: [] }
  const b = new Battle(plan, campaignRules)
  b.tick = 5 * hz
  return b
}
function win(c: Company, b: Battle) {
  b.finish('Secured')
  settle(c, b)
}
function learn(c: Company, drill: Drill, mentor?: number) {
  schedule(c, 0, { drill, pace: 'Standard', mentor })
  for (let i = 0; i < 7 && c.team[0].course; i++) advance(c)
  assert.equal(grade(recordOf(c.files[0], drill)), 1)
}
test('the forecast matches the actual cost, progress and recovery for a student and a named mentor', () => {
  const c = createCompany(1988),
    [s, v] = c.team
  const wages = payroll(c),
    opening = c.funds,
    trust = reputation(s, v.id)
  s.fitness = 70
  const solo = forecastLesson(c, s, { ...course, mentor: undefined })
  schedule(c, 0, course)
  const [lesson] = timetable(c)
  assert.ok(lesson.points > solo.points)
  assert.equal(lesson.points, lesson.base + lesson.bonus)
  assert.equal(payroll(c), wages + 50)
  advance(c)
  assert.equal(c.funds, opening - wages - 50)
  assert.equal(s.fitness, 70 + lesson.recovery)
  assert.equal(recordOf(c.files[0], course.drill)?.points, lesson.points)
  assert.equal(c.files[1].school?.students[0], 1)
  assert.ok(reputation(s, v.id) > trust)
  assert.match(serviceBook(c, v), /Taught Marek Voss/)
  const saved = loadCompany(JSON.stringify(c))
  assert.deepEqual(saved.team[0].course, course)
  assert.deepEqual(saved.files[0].school, c.files[0].school)
})
test('a student cannot double book a teacher, form a cycle, or keep attribute training active', () => {
  const c = createCompany(1988)
  hire(c, 2)
  const [s, v, w] = c.team
  s.training = true
  schedule(c, s.id, course)
  assert.equal(s.training, false)
  assert.match(eligibility(c, w, v, course.drill), /Teaching Voss/)
  schedule(c, v.id, { pace: 'Light', drill: 'Regain focus', mentor: s.id })
  schedule(c, w.id, course)
  assert.equal(v.course, undefined)
  assert.equal(w.course, undefined)
  schedule(c, s.id)
  v.training = true
  schedule(c, s.id, course)
  assert.equal(s.course, undefined)
  v.training = false
  schedule(c, s.id, { ...course, mentor: s.id })
  assert.equal(s.course, undefined)
})
test('a deployment, absence or dispute pauses the class for free before the day advances', () => {
  const c = createCompany(1988),
    [s, v] = c.team
  const wages = payroll(c)
  schedule(c, s.id, course)
  for (const id of [0, 1]) assert.equal(payroll(c, [id]), wages)
  v.days = 1
  assert.equal(payroll(c), wages)
  advance(c)
  assert.equal(recordOf(c.files[0], course.drill), undefined)
  assert.equal(payroll(c), wages + 50)
  s.trust = { 1: 25 }
  assert.equal(payroll(c), wages)
  s.trust[1] = 75
  assert.equal(payroll(c), wages + 50)
})
test('workload alters recovery, low fitness pauses intensive practice, switching keeps credit', () => {
  const c = createCompany(1988),
    s = c.team[0]
  const wages = payroll(c)
  s.fitness = 65
  schedule(c, 0, { ...course, pace: 'Intensive' })
  advance(c)
  assert.ok(s.fitness < 65)
  assert.equal(payroll(c), wages)
  const earned = recordOf(c.files[0], course.drill)!.points
  schedule(c, 0, { drill: 'Magazine change', pace: 'Light' })
  assert.equal(payroll(c), wages + 25)
  advance(c)
  assert.ok(s.fitness > 65)
  schedule(c, 0)
  assert.equal(recordOf(c.files[0], course.drill)!.points, earned)
  assert.ok(recordOf(c.files[0], 'Magazine change')!.points > 0)
  assert.equal(payroll(c), wages)
})
test('personality, morale and mutual history change what a student takes away from a session', () => {
  const c = createCompany(1988),
    [s, v] = c.team
  Object.assign(v.character!, { Empathy: 30, Initiative: 80 })
  s.morale = 35
  s.trust = { 1: 35 }
  const estimate = () => forecastLesson(c, s, course)
  const tired = estimate()
  s.morale = 90
  const ready = estimate()
  assert.ok(ready.bonus > tired.bonus)
  s.trust[1] = 85
  assert.ok(estimate().bonus > ready.bonus)
  v.character!.Empathy = 80
  s.character!.Sensitivity = 20
  const calm = estimate()
  assert.equal(calm.style, 'Patient')
  s.character!.Sensitivity = 80
  assert.ok(estimate().bonus > calm.bonus)
})
test('graduation prepares up to two drills, retains others on file and locks choices for a fight', () => {
  const c = createCompany(1988),
    s = c.team[0]
  learn(c, course.drill, 1)
  learn(c, 'First aid')
  learn(c, 'Cover selection')
  assert.match(s.prepared![0].source, /Hayes/)
  const slots = () => s.prepared?.map((p) => p.drill)
  assert.deepEqual(slots(), [course.drill, 'First aid'])
  prepare(c, 0, 'Cover selection', 'First aid')
  assert.deepEqual(slots(), [course.drill, 'Cover selection'])
  assert.equal(recordOf(c.files[0], 'First aid')?.points, 100)
  schedule(c, 0, course)
  assert.equal(s.course, undefined)
  deploy(c)
  prepare(c, 0, course.drill)
  schedule(c, 0, { drill: 'Fire discipline', pace: 'Light' })
  assert.deepEqual(slots(), [course.drill, 'Cover selection'])
  assert.equal(s.course, undefined)
})
test('field experience is per event type per operation, including without a course, and excludes reserves', () => {
  const c = createCompany(1988)
  const b = deploy(c, 1)
  const [a, v] = b.allies
  assert.ok(v.reserve)
  for (let i = 0; i < 12; i++) {
    witnessed(a, 'Magazine change')
    witnessed(v, 'Magazine change')
  }
  witnessed(a, 'Regain focus')
  win(c, b)
  const study = recordOf(c.files[0], 'Magazine change')!
  assert.ok(study.points > 0 && study.points < 25)
  assert.match(study.last!, /Field experience/)
  assert.ok(recordOf(c.files[0], 'Regain focus'))
  assert.equal(recordOf(c.files[1], 'Magazine change'), undefined)
})
test('a nearby mentor can prompt once on actual use, with bilateral records but no independent credit', () => {
  const c = createCompany(1988)
  schedule(c, 0, course)
  const b = deploy(c),
    [u, v] = b.allies
  b.boxes = []
  Object.assign(u, { x: 7, y: 32 })
  Object.assign(v, { x: 16, y: 32 })
  const check = () => recallDrill(b, u, 'Contact check')
  assert.equal(check(), undefined)
  v.x = 10
  v.pinned = true
  assert.equal(check(), undefined)
  v.pinned = false
  assert.equal(check()?.teacher, v)
  assert.equal(v.study?.spoken, false)
  assert.equal(recallDrill(b, u, 'First aid'), undefined)
  applied(b, u, check()!, 'Checked a fresh report.')
  assert.equal(check(), undefined)
  assert.ok(occurred(b, v, 'lesson'))
  assert.equal(u.study?.events[0].kind, 'Prompt')
  assert.equal(v.study?.events[0].kind, 'Guided')
  win(c, b)
  const p = recordOf(c.files[0], 'Contact check')!
  assert.equal(p.uses, 0)
  assert.equal(p.sessions, 0)
  assert.equal(p.teacher, 1)
  assert.ok(p.points >= 30)
  assert.equal(c.files[1].school!.taught, 1)
  assert.match(serviceBook(c, c.team[0]), /Checked a fresh report/)
})
test('independent use on two and four separate deployments builds mastery and enables reverse mentoring', () => {
  const c = createCompany(1988)
  learn(c, course.drill, 1)
  for (let i = 1; i <= 4; i++) {
    const b = deploy(c),
      u = b.allies[0]
    const use = recallDrill(b, u, course.drill)!
    applied(b, u, use, 'Checked.')
    applied(b, u, use, 'Checked again.')
    assert.equal(u.study!.events.length, 1)
    win(c, b)
    assert.equal(recordOf(c.files[0], course.drill)!.uses, i)
    assert.equal(c.team[0].prepared![0].level, i === 4 ? 3 : i >= 2 ? 2 : 1)
    if (i === 1) assert.match(serviceBook(c, c.team[1]), /first used Contact check independently/)
  }
  assert.equal(eligibility(c, c.team[1], c.team[0], course.drill), '')
  schedule(c, 1, { ...course, mentor: 0 })
  assert.equal(timetable(c).length, 0) // Both exhausted after four deployments.
  for (let rest = 0; rest < 3 && !timetable(c).length; rest++) advance(c)
  assert.equal(timetable(c).length, 1)
  advance(c)
  assert.equal(c.files[0].school!.students[1], 1)
})
test('losing a mentor ends the course without erasing a pupil’s progress', () => {
  const c = createCompany(1988)
  schedule(c, 0, course)
  advance(c)
  const progress = recordOf(c.files[0], course.drill)!.points
  const b = deploy(c)
  b.allies[1].dead = true
  win(c, b)
  assert.equal(c.team[0].course, undefined)
  assert.equal(recordOf(c.files[0], course.drill)!.points, progress)
  assert.match(serviceBook(c, c.team[0]), /Mentorship ended/)
})
test('a breakdown affects the first surprise only, then matching practice clears it with reflection credit', () => {
  const c = createCompany(1988),
    b = deploy(c)
  b.allies[0].breakdowns = 1
  win(c, b)
  const s = c.team[0]
  assert.equal(s.setback?.left, 2)
  const next = deploy(c),
    u = next.allies[0]
  assert.equal(orient(next, u, false, 0.4, 0).pause, 0)
  assert.equal(orient(next, u, true, 0.4, 0).pause, 0.18)
  assert.equal(orient(next, u, true, 0.4, 0).pause, 0)
  win(c, next)
  assert.equal(s.setback?.left, 1)
  schedule(c, 0, { drill: 'Regain focus', pace: 'Light' })
  assert.equal(timetable(c)[0].reflection, 12)
  advance(c)
  assert.equal(s.setback, undefined)
  assert.match(recordOf(c.files[0], 'Regain focus')!.last!, /setback/)
})
test('time at base and reserve do not count toward the two-operation recovery period', () => {
  const c = createCompany(1988),
    s = c.team[1]
  s.setback = { operation: 'Last Light', day: 1, drill: 'Cover selection', left: 2 }
  advance(c)
  win(c, deploy(c, 1))
  assert.equal(s.setback?.left, 2)
  win(c, deploy(c))
  assert.equal(s.setback?.left, 1)
  win(c, deploy(c))
  assert.equal(s.setback, undefined)
})
test('a learned response can break down under pressure while an instructor still recalls it', () => {
  const b = deploy(createCompany(1988)),
    u = b.allies[0]
  u.s.prepared = [{ drill: 'Regain focus', level: 1, source: 'Practice' }]
  u.stress = 68
  assert.equal(orient(b, u, true, 0.6, 0.2).pause, 0.2)
  assert.equal(u.study!.events[0].kind, 'Struggled')
  u.s.prepared[0].level = 3
  const result = orient(b, u, true, 0.6, 0.2)
  assert.ok(result.pause < 0.1 && result.delay < 0.6)
  assert.equal(u.study!.events[1].kind, 'Applied')
})
test('fire discipline reduces long bursts and tightens deliberate single shots without impairing close fire', () => {
  const b = deploy(createCompany(1988)),
    [u, v] = b.allies
  u.s.prepared = [{ drill: 'Fire discipline', level: 2, source: 'Practice' }]
  Object.assign(u, { x: 5, y: 30 })
  Object.assign(v, { x: 9, y: 30 })
  assert.equal(burstSize(b, u, v, 3), 3)
  assert.equal(steadyShot(b, u, v), undefined)
  v.x = 34
  assert.equal(burstSize(b, u, v, 3), 1)
  assert.equal(shotFactor(b, u, steadyShot(b, u, v)), 0.84)
  u.moving = true
  assert.equal(steadyShot(b, u, v), undefined)
})
test('a quicker magazine change still keeps the old magazine and only earns practice on completion', () => {
  const b = deploy(createCompany(1988)),
    u = b.allies[0]
  u.s.prepared = [{ drill: 'Magazine change', level: 2, source: 'Practice' }]
  const old = u.inserted!
  old.rounds = 3
  assert.ok(beginReload(b, u, 3))
  assert.ok(u.reload < 3)
  assert.equal(u.study!.evidence.size, 0)
  advanceReload(b, u, 3)
  assert.ok(u.spares.includes(old))
  assert.equal(old.rounds, 3)
  assert.ok(u.study!.evidence.has('Magazine change'))
})
test('a trained responder applies pressure earlier, and must finish the dressing to earn field experience', () => {
  const b = deploy(createCompany(1988)),
    [u, v] = b.allies
  b.boxes = []
  Object.assign(v, { x: u.x + 1, y: u.y, bleeding: 1 })
  u.s.prepared = [{ drill: 'First aid', level: 1, source: 'Practice' }]
  u.aid = { patient: v, stop: v, elapsed: 0, duration: 4, started: false }
  treat(b, u, 0.3)
  assert.ok(v.compression === u)
  assert.ok(u.aid.duration < 4)
  assert.equal(u.study!.evidence.size, 0)
  treat(b, u, 3.5)
  assert.equal(v.bleeding, 0)
  assert.ok(u.study!.evidence.has('First aid'))
})
function mill(drill?: Drill, rules: Rules = millRules) {
  const setup = defaults(daylight),
    s = setup.teams[0].roster[0]
  s.character = { ...disposition(member(s, 0)), Initiative: 50 }
  s.drill = drill
  const b = new Battle(toPlan(setup, true), rules)
  while (!b.outcome && b.tick < 293) b.step()
  return b
}
test('Belov Mill changes a real choice at 7.325 s and replays exactly under the recorded rules', () => {
  const plain = mill(),
    trained = mill('Contact check'),
    legacy = mill('Contact check', '0.9.3')
  const u = trained.allies[0]
  assert.equal(plain.allies[0].mind.options[0].title, 'Advance')
  assert.equal(u.mind.options[0].title, 'Check contact')
  assert.ok(occurred(trained, u, 'lesson'))
  const replay = resume(
    { rules: trained.rules, plan: trained.plan, tick: trained.tick, commands: [] },
    false,
  )
  assert.deepEqual(replay.allies[0].study, u.study)
  assert.equal(legacy.revision, 24)
  assert.equal(legacy.allies[0].study, undefined)
  assert.deepEqual(legacy.allies[0].mind.options, plain.allies[0].mind.options)
})
test('after graduation a former mentor can recover a faltering drill but cannot override severe stress or confer mastery', () => {
  const c = createCompany(1988)
  learn(c, course.drill, 1)
  assert.equal(c.team[0].course, undefined)
  const before = c.files[1].school!.taught
  const b = deploy(c),
    [u, v] = b.allies
  b.boxes = []
  Object.assign(u, { x: 7, y: 32, stress: 65 })
  Object.assign(v, { x: 10, y: 32 })
  const use = recallDrill(b, u, course.drill)!
  assert.equal(use.teacher, v)
  applied(b, u, use, 'Checked a fresh cue.')
  assert.match(u.study!.events[0].detail, /Recovered the drill/)
  win(c, b)
  assert.equal(c.files[1].school!.taught, before + 1)
  assert.equal(recordOf(c.files[0], course.drill)!.uses, 0)
  const next = deploy(c),
    student = next.allies[0]
  next.boxes = []
  Object.assign(student, { x: 7, y: 32, stress: 90 })
  Object.assign(next.allies[1], { x: 10, y: 32 })
  assert.equal(recallDrill(next, student, course.drill), undefined)
  assert.equal(student.study!.events[0].kind, 'Struggled')
})
test('a day in class honours the requested skill only for the pupil and keeps a teacher off rest', () => {
  const c = createCompany(1988)
  const request = { terms: 'A day at base', quote: 'Please', raised: 1, deadline: 6, promised: true }
  c.files[0].request = { ...request, kind: 'Study', skill: 'Awareness' }
  c.files[1].request = { ...request, kind: 'Rest' }
  schedule(c, 0, course)
  c.team[1].days = 1
  advance(c)
  assert.ok(c.files[0].request)
  c.files[1].request = { ...request, kind: 'Rest' }
  advance(c)
  assert.equal(c.files[0].request, undefined)
  assert.ok(c.files[1].request)
  c.files[0].request = { ...request, kind: 'Study', skill: 'Medical' }
  advance(c)
  assert.ok(c.files[0].request)
})
