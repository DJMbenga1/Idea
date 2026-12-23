import { makePeace } from './loyalties'
import { entry, memberById, relationship, type File, type Tour } from './career'
import type { Company, Result } from './campaign'
import type { Unit } from './sim'
import { last, type Soldier } from './model'
import { affinity, type ExchangeKind } from './social'
import {
  adverse,
  contextOf,
  habitNames,
  habits,
  memories,
  type Habit,
  type MemoryKind,
  type Recollection,
} from './impressions'

const evidence: Partial<Record<ExchangeKind, MemoryKind>> = {
  Reassured: 'Steady voice',
  'Caught panic': 'Shared panic',
  'Received aid': 'Lifesaver',
  'Cover held': 'Kept cover',
  'Cover lost': 'Lost cover',
  'Report confirmed': 'Verified call',
}
export function archiveDepartures(c: Company) {
  const former = new Set([...c.fallen, ...(c.retired ?? [])].map((p) => p.id))
  for (const s of [...c.team, ...(c.captives ?? []).map((p) => p.soldier)]) {
    if (s.recollections)
      s.recollections = s.recollections.filter((m) => contextOf(m) === 'Loss' || !former.has(m.peer))
  }
}
// Only deployments together consume a memory. A different teammate in the
// same roster slot cannot renew it. Loss instead fades on personal deployments.
function remember(c: Company, s: Soldier, t: Tour, field?: Unit[], u?: Unit) {
  const active = (s.recollections ?? []).flatMap((m) => {
    if (contextOf(m) !== 'Loss' && !t.peers.includes(m.peer)) return [m]
    return m.left > 1 ? [{ ...m, left: m.left - 1 }] : []
  })
  function add(kind: MemoryKind, peer: number) {
    const p = memberById(c, peer)
    if (!p || !t.peers.includes(peer) || p === s) return
    if (kind !== 'Witnessed loss' && (c.fallen.includes(p) || c.retired?.includes(p))) return
    const next: Recollection = {
      kind,
      peer,
      name: last(p),
      day: t.day,
      operation: t.name,
      left: memories[kind].duration,
    }
    const index = active.findIndex(
      (m) => contextOf(m) === contextOf(next) && (m.peer === peer || kind === 'Witnessed loss'),
    )
    if (index >= 0) active.splice(index, 1)
    active.unshift(next)
  }
  for (const e of t.exchanges ?? []) {
    const kind = evidence[e.kind]
    if (kind) add(kind, e.peer)
  }
  if (u) {
    for (const id of u.friendlyHits) {
      add('Friendly fire', id)
      const mate = memberById(c, id)
      const attack = field?.find((v) => v.s.id === id)?.feud
      if (mate)
        t.notes.push(
          (attack?.peer === s.id && attack.hit
            ? 'Deliberately shot by '
            : 'Hit by friendly fire from ') +
            mate.name +
            '.',
        )
    }
    if (u.evacuatedBy != null) add('Lifesaver', u.evacuatedBy)
    for (const mate of field ?? []) {
      if (mate.dead && u.mind.witnessed.has(mate.s.id) && affinity(u.s, mate.s.id) >= 50)
        add('Witnessed loss', mate.s.id)
    }
  }
  s.recollections = active
}
// Import only the exchanges that were actually saved in 0.9.1 service files.
// Do not infer casualties from prose or rewrite a battle already under way.
export function recoverMemories(c: Company, s: Soldier, f: File) {
  if (s.recollections || !f.tours.some((t) => t.exchanges?.length)) return
  for (const t of f.tours) remember(c, s, t)
}
export type Review = { practice: Habit[]; feedback?: string; reply?: string }
export function progress(f: File, habit: Habit) {
  return f.repetitions?.[habit] ?? 0
}
function practice(s: Soldier, f: File, habit: Habit, day: number, chosen: boolean) {
  const n = progress(f, habit)
  if (n < 3) {
    f.repetitions ??= {}
    f.repetitions[habit] = n + 1
  }
  if (n < 2) return
  if (n === 2) entry(f, day, 'Training', 'Learned habit · ' + habit, habits[habit].effect)
  // With no coaching, a newly learned habit can displace the old one
  // when it suits this soldier much better. Explicit coaching takes priority.
  const coached = chosen || f.emphasis === habit
  const v = s.character!
  const fit: Record<Habit, number> = {
    'Checks reports': (100 - v.Initiative + v.Cooperation) / 2,
    'Moves in bounds': v.Cooperation,
    'Finds shelter': v.Sensitivity,
    'Looks after others': v.Empathy + (s.medic ? 10 : 0),
    'Takes the lead': v.Initiative,
  }
  if (s.habit === habit) return
  if (!coached && s.habit && (f.coached || n === 3 || fit[habit] < fit[s.habit] + 12)) return
  if (coached) f.coached = true
  s.habit = habit
  if (f.emphasis === habit) delete f.emphasis
  entry(f, day, 'Character', 'Field habit · ' + habit, habits[habit].effect)
}
export function reflect(c: Company, s: Soldier, u: Unit, field: Unit[], row: Result) {
  if (!u.impressions || u.reserve || u.dead || u.lost) return
  const f = c.files[s.id],
    t = f.tours.at(-1)!
  remember(c, s, t, field, u)
  const saw = (kind: ExchangeKind) => t.exchanges?.some((e) => e.kind === kind)
  const eligible: Record<Habit, boolean> = {
    'Checks reports': !!saw('Report confirmed'),
    'Moves in bounds': !!saw('Cover held'),
    'Finds shelter': !!(u.injury || u.wounds.length || u.breakdowns),
    'Looks after others': !!(u.helped || u.evacuations || saw('Steadied teammate')),
    'Takes the lead': u.hold >= 3 && !u.breakdowns,
  }
  const practiceList = habitNames.filter((key) => eligible[key])
  t.review = { practice: practiceList }
  const original = s.habit
  for (const habit of practiceList) practice(s, f, habit, t.day, false)
  const moment = t.exchanges?.find((e) => e.kind === 'Remembered' || e.kind === 'Field habit')
  if (moment && !row.notes?.includes(moment.text)) (row.notes ??= []).push(moment.text)
  if (s.habit !== original) {
    const message = 'New field habit · ' + s.habit
    ;(row.notes ??= []).push(message)
    t.notes.push(message)
  }
}
export function concerns(s: Soldier, t: Tour) {
  return s.recollections?.filter((m) => m.day === t.day && adverse(m) && !m.discussed) ?? []
}
export function canReview(s: Soldier, f: File) {
  const t = f.tours.at(-1)
  return (
    !!t?.review &&
    !t.review.feedback &&
    (t.review.practice.some((h) => s.habit !== h && h !== f.emphasis) || concerns(s, t).length > 0)
  )
}
// Feedback belongs to the last deployed tour, never the currently selected
// historical report. Old buttons become harmless when the date changes.
export function review(c: Company, id: number, day: number, choice: Habit | Recollection) {
  const s = c.team.find((v) => v.id === id),
    f = c.files[id],
    t = f?.tours.at(-1)
  if (!s || c.battle || c.funds < 0 || !t?.review || t.day !== day || t.review.feedback) return
  let detail: string, title: string, reply: string
  if (typeof choice === 'string') {
    if (!t.review.practice.includes(choice) || s.habit === choice || f.emphasis === choice) return
    f.emphasis = choice
    practice(s, f, choice, c.day, true)
    const v = s.character!
    const replies: Record<Habit, string> = {
      'Checks reports':
        v.Initiative > 60
          ? 'I tend to get ahead of the call. I’ll give it a second.'
          : 'I’d rather take a moment and be sure.',
      'Moves in bounds':
        v.Cooperation >= 55
          ? 'When I hear the word, I’ll move.'
          : 'Waiting for someone else takes getting used to.',
      'Finds shelter':
        v.Sensitivity > 55
          ? 'That one stayed with me. I’ll look for cover early.'
          : 'I’ll pick a place to get low before I move.',
      'Looks after others':
        v.Empathy >= 55
          ? 'I can usually hear it in their voice. I’ll check in.'
          : 'I get caught up in my own job. I’ll listen out for them.',
      'Takes the lead':
        v.Initiative >= 55
          ? 'I’m ready. The others can follow me in.'
          : 'I’ll try to move sooner when things are quiet.',
    }
    reply = replies[choice]
    title = 'Coached · ' + choice
    detail =
      habits[choice].evidence +
      ' on ' +
      t.name +
      '. ' +
      (s.habit === choice
        ? 'Now his active habit.'
        : 'One more field experience will make this his active habit.')
  } else {
    const issue = concerns(s, t).find((m) => m.kind === choice.kind && m.peer === choice.peer)
    if (!issue) return
    issue.discussed = true
    if (issue.kind === 'Friendly fire')
      makePeace(c, s, issue.peer, c.day, 14, 'Heard after the operation')
    const strain = s.history?.resentment
    const tension = strain?.[issue.peer] ?? 0
    if (tension && strain) {
      if (tension <= 8) delete strain[issue.peer]
      else strain[issue.peer] = tension - 8
      if (tension >= 25 && tension - 8 < 25)
        relationship(
          f,
          c.day,
          issue.peer,
          'Reconciled with ' + issue.name,
          'Talking through ' + t.name + ' eased the rivalry.',
        )
    }
    reply =
      issue.kind === 'Witnessed loss'
        ? 'I’m glad we talked about ' + issue.name + '. I miss him.'
        : issue.kind === 'Shared panic'
          ? 'It helps to say I was scared too.'
          : issue.kind === 'Friendly fire'
            ? 'I can work with ' + issue.name + '. It’ll take time.'
            : 'I’ll ask ' + issue.name + ' to tell me when he has to stop.'
    title = 'Discussed · ' + issue.kind + ' · ' + issue.name
    detail =
      'Revisited ' +
      t.name +
      '. This memory now carries half the weight.' +
      (tension ? ' Tension eased by ' + Math.min(8, tension) + '.' : '')
  }
  t.review.feedback = title
  t.review.reply = '“' + reply + '”'
  entry(f, c.day, 'Character', title, t.review.reply + ' ' + detail)
}
