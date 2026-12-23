import { scheduled, trainingBoost } from './management'
import type { Company, Result } from './campaign'
import { bondChange, eliteCoaching, entry, memberById, type File } from './career'
import { rating } from './attributes'
import { weaponFamily, clamp, date, last, type Soldier } from './model'
import { affinity, reputation } from './social'
import { drillNames, drills, stages, type Drill, type Prepared } from './drills'
import type { Unit } from './sim'

export const workloads = {
  Light: { cost: 25, points: 17, recovery: 26, minimum: 0 },
  Standard: { cost: 50, points: 29, recovery: 12, minimum: 30 },
  Intensive: { cost: 85, points: 43, recovery: -8, minimum: 65 },
}
export type Pace = keyof typeof workloads
export type Course = { drill: Drill; pace: Pace; mentor?: number }
export type RecordOfStudy = {
  points: number
  uses: number
  sessions: number
  origin?: string
  teacher?: number
  last?: string
}
export type School = {
  book: Partial<Record<Drill, RecordOfStudy>>
  taught: number
  students: Record<number, number>
}
function school(f: File) {
  return (f.school ??= { book: {}, taught: 0, students: {} })
}
function page(f: File, d: Drill) {
  const p = school(f)
  return (p.book[d] ??= { points: 0, uses: 0, sessions: 0 })
}
export const recordOf = (f: File, d: Drill) => f.school?.book[d]
export function grade(p?: RecordOfStudy): 0 | 1 | 2 | 3 {
  return !p || p.points < 100 ? 0 : p.uses >= 4 ? 3 : p.uses >= 2 ? 2 : 1
}
export function teaching(c: Company, s: Soldier) {
  return [...c.team, ...(c.captives ?? []).map((p) => p.soldier)].find((t) => t.course?.mentor === s.id)
}
export function teachingStyle(s: Soldier) {
  const v = s.character!
  return v.Empathy >= 60 ? 'Patient' : v.Initiative >= 60 ? 'Demanding' : 'Methodical'
}
export function eligibility(c: Company, s: Soldier, v: Soldier, d: Drill) {
  if (v === s) return 'Cannot teach himself'
  if (!c.team.includes(v)) return 'Away from the company'
  if (v.training || v.course) return 'In training'
  const pupil = teaching(c, v)
  if (pupil && pupil !== s) return 'Teaching ' + last(pupil)
  if (reputation(s, v.id) < 30 || (s.history?.resentment[v.id] ?? 0) >= 25)
    return 'Resolve the dispute first'
  if ((s.course?.mentor === v.id && s.course.drill === d) || grade(recordOf(c.files[v.id], d)) === 3)
    return ''
  const skill = drills[d].skill,
    n = rating(v, skill)
  if (n < 14 || n < rating(s, skill) + 2) return 'Needs grade 14 and a two-grade lead'
  return ''
}
export function recommendDrill(s: Soldier, f: File): Drill {
  if (s.course) return s.course.drill
  const score = (d: Drill) => {
    const p = recordOf(f, d)
    if (grade(p)) return -100 - (p?.uses ?? 0)
    return (
      (s.setback?.drill === d ? 180 : 0) +
      (p?.points ?? 0) +
      (s.medic && d === 'First aid' ? 40 : 0) +
      (s.focus === drills[d].skill ? 20 : 0) +
      (weaponFamily(s.gun) === 3 && d === 'Fire discipline' ? 16 : 0) +
      (20 - rating(s, drills[d].skill))
    )
  }
  return [...drillNames].sort((a, b) => score(b) - score(a))[0]
}
// Produce the same breakdown for the training desk, payroll and day advance.
// All sessions are priced before anyone heals, graduates or changes grade.
export function forecastLesson(c: Company, s: Soldier, course: Course, deployed: number[] = []) {
  const f = c.files[s.id],
    { drill: d, mentor, pace } = course
  const v = mentor == null ? undefined : memberById(c, mentor)
  const plan = workloads[pace]
  const availability =
    s.strike != null || v?.strike != null
      ? 'Refusing duty'
      : s.stoodDown || v?.stoodDown
        ? 'Stood down'
        : !scheduled(c, s)
          ? 'Off timetable'
          : s.restDay
            ? 'Student resting'
            : v?.restDay
              ? 'Mentor resting'
              : s.days
                ? 'On medical leave'
                : deployed.includes(s.id)
                  ? 'Student deployed'
                  : v?.days
                    ? 'Mentor on medical leave'
                    : v && deployed.includes(v.id)
                      ? 'Mentor deployed'
                      : s.fitness < plan.minimum
                        ? last(s) + ' needs ' + plan.minimum + '% fitness'
                        : v && v.fitness < 35
                          ? last(v) + ' needs 35% fitness'
                          : ''
  const reason = grade(recordOf(f, d))
    ? 'Already trained'
    : teaching(c, s)
      ? 'Teaching another soldier'
      : mentor == null
        ? ''
        : v
          ? eligibility(c, s, v, d)
          : 'Mentor unavailable'
  const skill = drills[d].skill
  const base = Math.round(
    plan.points *
      clamp(
        0.76 +
          rating(s, 'Adaptability') * 0.012 +
          f.traits.professionalism * 0.01 +
          (f.traits.potential - 10) * 0.005 +
          (rating(s, skill) - 12) * 0.012 -
          Math.max(0, s.age - 34) * 0.008,
        0.68,
        1.27,
      ),
  )
  const reflection = s.setback?.drill === d ? 12 : 0
  const fit = v ? teachingStyle(v) : undefined
  const style =
    fit === 'Patient'
      ? s.character!.Sensitivity >= 50 || s.setback
        ? 6
        : 2
      : fit === 'Demanding'
        ? s.fitness >= 70 && s.morale >= 65
          ? 7
          : -3
        : 3
  const bonus =
    trainingBoost(c) +
    (v && c.files[v.id].elite ? eliteCoaching : 0) +
    (!v
      ? 0
      : Math.round(
          clamp(
            3 +
              rating(v, 'Leadership') * 0.32 +
              (reputation(s, v.id) - 50) * 0.095 +
              affinity(s, v.id) * 0.045 +
              Math.min(4, (c.files[v.id].school?.taught ?? 0) * 0.5) +
              (grade(recordOf(c.files[v.id], d)) === 3 ? 4 : 0) +
              style,
            3,
            29,
          ),
        ))
  const remaining = 100 - (recordOf(f, d)?.points ?? 0)
  const points = Math.min(remaining, base + reflection + bonus)
  return {
    s,
    v,
    course,
    reason,
    availability,
    base,
    reflection,
    bonus,
    style: fit,
    points,
    cost: plan.cost,
    recovery: plan.recovery + rating(s, 'Recovery') - 12,
    days: Math.ceil(Math.max(0, remaining - reflection) / (base + bonus)),
  }
}
export function schedule(c: Company, id: number, course?: Course) {
  if (c.battle || c.funds < 0) return
  const s = c.team.find((t) => t.id === id)
  if (!s) return
  if (!course) {
    delete s.course
    return
  }
  if (!drillNames.includes(course.drill) || !Object.hasOwn(workloads, course.pace)) return
  const plan = forecastLesson(c, s, course)
  if (plan.reason) return
  s.training = false
  s.course = { ...course }
}
export function timetable(c: Company, deployed: number[] = []) {
  return c.team.flatMap((s) => {
    if (!s.course || s.training) return []
    const session = forecastLesson(c, s, s.course, deployed)
    return session.reason || session.availability ? [] : [session]
  })
}
function prepared(d: Drill, p: RecordOfStudy): Prepared {
  return { drill: d, level: grade(p) as Prepared['level'], source: p.origin!, taughtBy: p.teacher }
}
export function prepare(c: Company, id: number, d: Drill, replace?: Drill) {
  const s = c.team.find((v) => v.id === id)
  if (!s || c.battle || c.funds < 0) return
  const p = recordOf(c.files[id], d)
  if (!p || !grade(p)) return
  const list = (s.prepared ??= [])
  const i = list.findIndex((item) => item.drill === d)
  if (i !== -1) {
    list.splice(i, 1)
    return
  }
  if (list.length < 2) list.push(prepared(d, p))
  else {
    const at = list.findIndex((item) => item.drill === replace)
    if (at >= 0) list[at] = prepared(d, p)
  }
}
function addCredit(c: Company, s: Soldier, d: Drill, points: number, origin: string) {
  const f = c.files[s.id],
    p = page(f, d)
  if (p.points >= 100) return
  p.points = Math.min(100, p.points + points)
  if (p.points < 100) return
  const teacher = p.teacher == null ? undefined : memberById(c, p.teacher)
  p.origin = teacher ? 'Taught by ' + last(teacher) + ' · ' + origin : origin
  const ready = (s.prepared?.length ?? 0) < 2
  if (ready) (s.prepared ??= []).push(prepared(d, p))
  const detail =
    p.origin + '. ' + (ready ? 'Prepared for deployment.' : 'Choose a slot in Field school.')
  entry(f, c.day, 'Training', 'Learned · ' + d, detail)
  if (teacher && c.team.includes(teacher)) {
    entry(
      c.files[teacher.id],
      c.day,
      'Training',
      last(s) + ' learned ' + d,
      'Taught ' + s.name + ' at the company.',
    )
  }
  if (s.course?.drill === d) delete s.course
  return last(s) + ' learned ' + d + '. ' + detail
}

function buildRapport(c: Company, s: Soldier, v: Soldier, points: number) {
  const old = affinity(s, v.id)
  ;(s.bonds ??= {})[v.id] = clamp((s.bonds?.[v.id] ?? 0) + points)
  ;(s.trust ??= {})[v.id] = clamp(reputation(s, v.id) + points, 5, 95)
  bondChange(c, s, v, old, affinity(s, v.id))
}
function teach(c: Company, s: Soldier, v: Soldier, d: Drill, base: boolean) {
  const f = c.files[v.id],
    log = school(f)
  log.taught++
  log.students[s.id] = (log.students[s.id] ?? 0) + 1
  page(c.files[s.id], d).teacher = v.id
  buildRapport(c, s, v, base ? 2 : 3)
  buildRapport(c, v, s, 1)
  if (log.taught === 4)
    entry(
      f,
      c.day,
      'Training',
      'Experienced tutor',
      'Four lessons given. Practice helps him explain a drill to his next pupil.',
    )
}
export function holdClass(c: Company, session: ReturnType<typeof forecastLesson>) {
  const { s, v, points, course, reflection, bonus, style } = session
  const f = c.files[s.id],
    d = course.drill,
    p = page(f, d)
  const prior = p.points
  p.sessions++
  if (v) {
    teach(c, s, v, d, true)
    entry(
      c.files[v.id],
      c.day,
      'Training',
      'Taught ' + s.name,
      d + ' · ' + style + ' instruction · ' + points + ' points earned by ' + last(s) + '.',
    )
  }
  if (reflection) delete s.setback
  const line =
    course.pace +
    ' practice' +
    (v ? ' with ' + v.name + ' · ' + style + ' coaching +' + bonus : ' alone') +
    (reflection ? ' · Worked through the setback +' + reflection : '') +
    ' · ' +
    prior +
    ' → ' +
    (prior + points) +
    '/100.'
  entry(f, c.day, 'Training', 'Practice · ' + d, line)
  p.last = line
  return addCredit(c, s, d, points, date(c.day))
}
function transfer(c: Company, s: Soldier, d: Drill, operation: string) {
  const f = c.files[s.id],
    p = recordOf(f, d)
  if (!p || !grade(p)) return
  const before = grade(p)
  p.uses++
  if (p.uses === 1 && p.teacher != null) {
    const veteran = memberById(c, p.teacher)
    if (veteran && c.team.includes(veteran)) {
      const detail = last(s) + ' first used ' + d + ' independently on ' + operation + '.'
      entry(c.files[veteran.id], c.day, 'Training', 'Pupil in action · ' + s.name, detail)
      entry(
        f,
        c.day,
        'Training',
        'First use · ' + d,
        'Applied ' + veteran.name + '’s teaching on ' + operation + '.',
      )
    }
  }
  const stage = grade(p)
  if (before === stage || !stage) return
  const slot = s.prepared?.find((v) => v.drill === d)
  if (slot) slot.level = stage
  const title = stages[stage] + ' · ' + d
  entry(
    f,
    c.day,
    'Training',
    title,
    'Applied on ' +
      p.uses +
      ' deployments. Latest use on ' +
      operation +
      '. ' +
      (stage === 3
        ? 'Can now teach this drill regardless of grade.'
        : 'More dependable under pressure.'),
  )
  return title
}

// Record actual attempts separately from improvement. A prompt can teach a
// student, but only applying the drill alone counts toward instructor status.
export function returnFromField(c: Company, field: Unit[], results: Result[]) {
  for (const u of field) {
    if (!u.study || u.reserve) continue
    const s = memberById(c, u.s.id)!,
      f = c.files[s.id],
      t = f.tours.at(-1)!
    const row = results.find((r) => r.id === s.id)!
    const log = (text?: string) => {
      if (!text) return
      t.notes.push(text)
      ;(row.notes ??= []).push(text)
    }
    if (u.study.events.length) t.lessons = u.study.events.map((e) => ({ ...e }))
    const action = t.lessons?.find((e) => e.kind !== 'Struggled')
    if (action) (row.notes ??= []).push(action.drill + ' · ' + action.detail)
    if (!c.team.includes(s)) continue
    const proof = new Set(u.study.evidence)
    if (u.injury || u.wounds.length) proof.add('Cover selection')
    if (u.breakdowns && u.ralliedAt > 0) proof.add('Regain focus')
    if (u.evacuations) proof.add('First aid')
    if (t.exchanges?.some((e) => e.kind === 'Report confirmed')) proof.add('Contact check')
    const assisted = t.lessons?.find((e) => e.kind === 'Prompt')
    if (assisted) proof.add(assisted.drill)
    const used = new Set(t.lessons?.filter((e) => e.kind === 'Applied').map((e) => e.drill))
    for (const d of used) log(transfer(c, s, d, t.name))
    if (s.setback) {
      if (used.has(s.setback.drill) || assisted?.drill === s.setback.drill || --s.setback.left <= 0) {
        entry(
          f,
          c.day,
          'Character',
          'Regained confidence',
          'Moved past the experience on ' + s.setback.operation + '.',
        )
        delete s.setback
      }
    }
    const setback = u.breakdowns
      ? 'Regain focus'
      : u.injury || u.wounds.length
        ? 'Cover selection'
        : undefined
    if (setback) {
      s.setback = { drill: setback, operation: t.name, day: t.day, left: 2 }
      const label =
        setback === 'Regain focus' ? 'Shaken after a breakdown' : 'Wary of exposure after being wounded'
      entry(
        f,
        c.day,
        'Character',
        label,
        t.name + ' · Two deployments. Revisit ' + setback + ' in Field school.',
      )
      log(label + ' · ' + setback + ' recommended.')
    }
    for (const d of proof) {
      const p = page(f, d)
      const guided = assisted?.drill === d
      const instructor = guided && assisted.peer != null ? memberById(c, assisted.peer) : undefined
      if (instructor && c.team.includes(instructor)) teach(c, s, instructor, d, false)
      if (grade(p)) continue
      const earned = Math.min(
        100 - p.points,
        Math.round(
          13 + rating(s, drills[d].skill) * 0.32 + (s.course?.drill === d ? 5 : 0) + (guided ? 14 : 0),
        ),
      )
      if (instructor) p.teacher = instructor.id
      const origin = t.name + ' · ' + date(t.day)
      p.last =
        origin +
        ' · ' +
        (instructor ? 'Prompt from ' + last(instructor) : 'Field experience') +
        ' +' +
        earned +
        '.'
      ;(t.practice ??= []).push({ drill: d, points: earned, mentor: instructor?.id })
      t.notes.push(d + ' · ' + p.last)
      log(addCredit(c, s, d, earned, origin))
    }
  }
  endMentorships(c)
}
export function endMentorships(c: Company) {
  const former = [...c.fallen, ...(c.retired ?? []), ...(c.deserted ?? [])]
  const permanent = new Set(former.map((s) => s.id))
  for (const s of [...c.team, ...(c.captives ?? []).map((p) => p.soldier)]) {
    const id = s.course?.mentor
    if (id != null && permanent.has(id)) {
      entry(
        c.files[s.id],
        c.day,
        'Training',
        'Mentorship ended · ' + last(memberById(c, id)!),
        s.course!.drill + ' progress retained. Choose another teacher or continue alone.',
      )
      delete s.course
    }
  }
  for (const s of former) delete s.course
}
