import { adjust, labelOf, rating, type Attribute } from './attributes'
import { bondChange, entry, memberById, trainingLimit, type File } from './career'
import type { Company, Result } from './campaign'
import type { Unit } from './sim'
import { clamp, last, type Soldier } from './model'
import {
  affinity,
  confidenceIn,
  reputation,
  signed,
  type Character,
  type Dimension,
  type ExchangeKind,
} from './social'

export const lessons = [
  {
    name: 'Second set of eyes',
    action: 'Confirm a radio report by sight',
    skill: 'Awareness',
    count: 3,
    kind: 'Report confirmed',
  },
  {
    name: 'A steady voice',
    action: 'Settle a teammate under pressure',
    skill: 'Leadership',
    count: 3,
    kind: 'Steadied teammate',
  },
  {
    name: 'Follow through',
    action: 'Complete a cover exchange',
    skill: 'Teamwork',
    count: 3,
    kind: 'Cover held',
  },
  {
    name: 'First responder',
    action: 'Treat another casualty',
    skill: 'Medical',
    count: 2,
    kind: 'Gave aid',
  },
  {
    name: 'Find your feet',
    action: 'Regroup after a breakdown',
    skill: 'Composure',
    count: 2,
    kind: 'Regrouped',
  },
  {
    name: 'Passing it on',
    action: 'Teach a partner at base',
    skill: 'Leadership',
    count: 4,
    kind: 'Teaching',
  },
] as const satisfies readonly {
  name: string
  action: string
  skill: Attribute
  count: number
  kind: ExchangeKind | 'Regrouped' | 'Teaching'
}[]
type Lesson = (typeof lessons)[number]
export type Growth = {
  initial: Character
  practice: Partial<Record<Lesson['kind'], number>>
  sessions: Record<number, number>
}
export function ambition(s: Soldier, f: File) {
  const v = s.character!
  const weight = [
    100 - v.Sensitivity,
    v.Empathy + s.stats.Leadership,
    v.Cooperation,
    s.medic ? 110 : v.Empathy,
    v.Sensitivity,
    s.ops > 6 ? s.stats.Leadership * 4 : 0,
  ]
  return lessons
    .filter((t) => (f.growth?.practice[t.kind] ?? 0) < t.count)
    .sort((a, b) => weight[lessons.indexOf(b)] - weight[lessons.indexOf(a)])[0]
}
function grew(s: Soldier, f: File, lesson: Lesson, day: number) {
  const g = f.growth!
  const n = g.practice[lesson.kind] ?? 0
  if (n >= lesson.count) return
  const personal = ambition(s, f) === lesson
  g.practice[lesson.kind] = n + 1
  if (n + 1 < lesson.count) return
  const k = lesson.skill
  const grade = rating(s, k)
  let detail = lesson.action + ' · ' + lesson.count + ' separate days.'
  if (grade < trainingLimit(f, k)) {
    const next = adjust(s, k, 1)
    detail += ' ' + labelOf(k) + ' ' + grade + ' → ' + next + '.'
    if (s.focus === k && next >= trainingLimit(f, k)) {
      s.progress = 0
      s.training = false
    }
  }
  if (personal) {
    const boost = Math.min(6, 100 - s.morale)
    s.morale += boost
    detail += ' Personal goal achieved.' + (boost ? ' Morale +' + boost + '.' : '')
  }
  const event = entry(f, day, 'Training', lesson.name, detail)
  if (grade !== rating(s, k)) {
    event.skill = k
    event.delta = 1
  }
  return lesson.name + ' · ' + detail
}

export function unpair(c: Company, s: Soldier, why: string) {
  const id = s.partner
  if (id == null) return
  const peer = memberById(c, id)
  delete s.partner
  if (peer?.partner === s.id) {
    delete peer.partner
    entry(c.files[id], c.day, 'Relationship', 'Partnership ended · ' + s.name, why)
    entry(c.files[s.id], c.day, 'Relationship', 'Partnership ended · ' + peer.name, why)
  }
}
export function assignPair(c: Company, id: number, withId?: number) {
  if (c.battle || c.funds < 0) return
  const s = c.team.find((v) => v.id === id)
  if (!s || withId === id || s.partner === withId) return
  const peer = c.team.find((v) => v.id === withId)
  if (withId != null && !peer) return
  unpair(c, s, 'Reassigned by company command.')
  if (!peer) return
  unpair(c, peer, 'Reassigned by company command.')
  for (const [a, b] of [
    [s, peer],
    [peer, s],
  ]) {
    a.partner = b.id
    entry(
      c.files[a.id],
      c.day,
      'Relationship',
      'Partnered with ' + b.name,
      'Paired for field support and individual instruction at base.',
    )
  }
}

export function coaching(c: Company, s: Soldier) {
  const mentor = c.team.find((v) => v.id === s.partner && v.partner === s.id)
  if (!mentor) return
  const gap = rating(mentor, s.focus) - rating(s, s.focus)
  const reason =
    s.restDay || mentor.restDay
      ? 'Protected rest'
      : s.days || mentor.days
        ? 'On medical leave'
        : gap < 2
          ? 'Needs a two-grade advantage'
          : !s.training
            ? 'Start individual training'
            : ''
  const bonus = Math.round(
    clamp(
      4 +
        gap +
        mentor.stats.Leadership * 0.24 +
        (reputation(s, mentor.id) - 50) * 0.1 -
        (s.history?.resentment[mentor.id] ?? 0) * 0.14,
      2,
      18,
    ),
  )
  return { mentor, reason, bonus }
}
// Select eligible instructors before anyone recovers or gains a grade today.
// One pair may teach in both directions if studying different skills.
export function studyPairs(c: Company, deployed: number[]) {
  const plans = c.team.flatMap((s) => {
    const plan = coaching(c, s)
    if (
      !plan ||
      plan.reason ||
      deployed.includes(s.id) ||
      deployed.includes(plan.mentor.id) ||
      rating(s, s.focus) >= trainingLimit(c.files[s.id], s.focus)
    )
      return []
    return [{ s, ...plan }]
  })
  const bonus = new Map<number, number>()
  const met = new Set<number>()
  for (const { s, mentor, bonus: extra } of plans) {
    const f = c.files[s.id],
      teacher = c.files[mentor.id]
    if (!f?.growth || !teacher?.growth) continue
    bonus.set(s.id, extra)
    const count = (f.growth.sessions[mentor.id] = (f.growth.sessions[mentor.id] ?? 0) + 1)
    if (count === 1 || count % 5 === 0) {
      entry(
        f,
        c.day,
        'Training',
        'Studied with ' + mentor.name,
        labelOf(s.focus) + ' · Session ' + count + ' · +' + extra + ' base points.',
      )
      entry(
        teacher,
        c.day,
        'Training',
        'Coached ' + s.name,
        labelOf(s.focus) + ' · Session ' + count + '.',
      )
    }
    grew(mentor, teacher, lessons[5], c.day)
    if (met.has(s.id)) continue
    for (const [a, b] of [
      [s, mentor],
      [mentor, s],
    ]) {
      met.add(a.id)
      const before = affinity(a, b.id)
      a.bonds ??= {}
      a.bonds[b.id] = clamp((a.bonds[b.id] ?? 0) + 3)
      a.trust ??= {}
      const old = reputation(a, b.id)
      if (old < 75) a.trust[b.id] = Math.min(75, old + 2)
      const tension = a.history?.resentment[b.id] ?? 0
      if (tension && a.history) {
        const left = Math.max(0, tension - 5)
        if (left) a.history.resentment[b.id] = left
        else delete a.history.resentment[b.id]
        if (tension >= 25 && left < 25)
          entry(
            c.files[a.id],
            c.day,
            'Relationship',
            'Reconciled with ' + last(b),
            'Joint training eased a rivalry.',
          )
      }
      bondChange(c, a, b, before, affinity(a, b.id))
    }
  }
  return bonus
}

export function fieldBonds(c: Company, s: Soldier, u: Unit, mate: Unit) {
  const id = mate.s.id,
    f = c.files[s.id]
  const prior = s.bonds?.[id] ?? 0
  const history = u.social!.events.filter((e) => e.peer === id)
  const promise = history.some((e) => e.kind === 'Cover held')
  const helped = history.some((e) => e.kind === 'Reassured' || e.kind === 'Steadied teammate')
  const broken = history.some((e) => e.kind === 'Cover lost')
  const rescued =
    u.treatedBy === id || mate.treatedBy === s.id || u.evacuatedBy === id || mate.evacuatedBy === s.id
  const hit = u.friendlyHits.includes(id)
  const before = affinity(u.s, id)
  const tension = s.history?.resentment[id] ?? 0
  const compatibility = 100 - Math.abs(u.social!.values.Initiative - mate.social!.values.Initiative)
  const partnered = s.partner === id
  // Incidental shared service builds familiarity. Close friendship needs a shared
  // experience or a sustained partnership.
  const routine = partnered ? 5 : prior < 40 ? (compatibility >= 72 ? 3 : 1) : 0
  const memory =
    (promise ? 9 : 0) +
    (helped ? 6 : 0) +
    (rescued ? 21 : 0) +
    (history.some((e) => e.kind === 'Report confirmed') ? 2 : 0)
  const amount = (tension >= 25 ? 0 : routine) + memory - (broken ? 5 : 0) - (hit ? 18 : 0)
  s.bonds ??= {}
  s.bonds[id] = clamp(prior + amount)
  const trust = reputation(s, id)
  const missed = u.mind.team.mates.get(id)?.missed ?? 0
  const next = clamp(
    confidenceIn(u, id) -
      (hit ? 28 : 0) -
      Math.min(6, Math.max(0, missed - history.filter((e) => e.kind === 'Cover lost').length) * 3) +
      (u.evacuatedBy === id ? 9 : 0),
    5,
    95,
  )
  if (next !== trust) {
    s.trust ??= {}
    s.trust[id] = next
    if (hit || Math.abs(next - trust) >= 7 || (next >= 70 && trust < 70) || (next < 35 && trust >= 35)) {
      const reason = hit
        ? 'Friendly fire'
        : u.evacuatedBy === id
          ? 'Medical evacuation'
          : history
              .filter((e) => e.delta)
              .map((e) => e.kind)
              .join(', ') || 'Unanswered support request'
      entry(
        f,
        c.day,
        'Relationship',
        (next > trust ? 'Gained' : 'Lost') + ' trust in ' + mate.s.name,
        reason + ' · ' + trust + ' → ' + next + '%.',
      )
    }
  }
  bondChange(c, s, mate.s, before, affinity(s, id))
}

export function learnFromField(c: Company, s: Soldier, u: Unit, row: Result) {
  const f = c.files[s.id],
    g = f.growth,
    character = s.character,
    state = u.social
  if (!g || !character || !state || u.dead || u.lost || u.reserve || !c.team.includes(s)) return
  const experienced = new Set(state.events.map((e) => e.kind))
  for (const item of lessons) {
    const practiced =
      item.kind === 'Regrouped'
        ? u.breakdowns > 0 && u.ralliedAt > 0
        : item.kind !== 'Teaching' && experienced.has(item.kind)
    if (!practiced) continue
    const change = grew(s, f, item, c.day)
    if (change) (row.notes ??= []).push(change)
  }
  function shift(k: Dimension, amount: number, detail: string) {
    shiftCharacter(s, f, c.day, k, amount, detail)
  }
  if (u.breakdowns || experienced.has('Caught panic')) shift('Sensitivity', 2, 'Shaken under pressure')
  else if (experienced.has('Reassured')) shift('Sensitivity', -1, 'Recovered with a teammate’s help')
  if (experienced.has('Gave aid') || experienced.has('Steadied teammate'))
    shift('Empathy', 2, 'Helped a teammate in distress')
  if (experienced.has('Cover lost') || u.friendlyHits.length)
    shift('Cooperation', -2, 'Lost confidence in team support')
  else if (experienced.has('Cover held') || experienced.has('Received aid'))
    shift('Cooperation', 2, 'A teammate followed through')
  if (u.down) shift('Initiative', -2, 'Incapacitated in the field')
  else if (u.hold >= 3 && !u.breakdowns && s.ops % 3 === 0)
    shift('Initiative', 1, 'Held the objective under field conditions')
}

export function shiftCharacter(
  s: Soldier,
  f: File,
  day: number,
  k: Dimension,
  amount: number,
  detail: string,
) {
  if (!f.growth || !s.character) return 0
  const initial = f.growth.initial[k],
    from = s.character[k]
  const to = clamp(from + amount, Math.max(5, initial - 18), Math.min(95, initial + 18))
  if (from === to) return 0
  s.character[k] = to
  entry(f, day, 'Character', k + ' ' + signed(to - from), detail + ' · ' + from + ' → ' + to + '.')
  return to - from
}
