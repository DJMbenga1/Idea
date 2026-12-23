// The night belongs to the morning it ends on. Only the current balance
// travels to the field. Night records stay in the personnel file.
import { clamp, date, last, ready, type Soldier } from './model'
import { entry, type File } from './career'
import type { Company } from './campaign'
import { meet, options } from './companyLife'
import { affinity, reputation } from './social'
import { nameOf, sameReminder, positive, type Trace } from './outlook'
import { strain } from './links'
import { personalVoice } from './personalVoices'
import { overnight } from './reflections'

export type Sleep = { day: number; debt: number; cover?: number }
export type Night = {
  day: number
  before: number
  after: number
  lost: number
  pattern: 'Late' | 'Broken' | 'Early' | 'Sound'
  cause: string
  quote: string
  origin?: number
  duty: string
  relief?: { peer: number; hours: number }
}

export const debt = (s: Soldier) => s.sleep?.debt ?? 0
export const tired = (s: Soldier) => debt(s) >= 2
export const stateOf = (s: Soldier) =>
  debt(s) >= 5 ? 'Exhausted' : tired(s) ? 'Tired' : debt(s) ? 'Slight debt' : 'Rested'

function waking(t: Trace, practical: boolean): [Night['pattern'], string] {
  switch (t.kind) {
    case 'Weapon doubt':
      return [
        'Late',
        practical
          ? 'Took a lamp down to the bench. I wanted to see the bolt go all the way home.'
          : 'Kept hearing a click. In the end I got up and wrapped the clock in my socks.',
      ]
    case 'War weariness':
      return [
        'Early',
        practical
          ? 'I lay there adding up what I’ve earned here. Then I tried adding up what I’ve spent.'
          : 'Dreamt I was home and somebody asked what we’d achieved. Woke up before I had to answer.',
      ]
    case 'Grief':
      return [
        'Early',
        practical
          ? 'I counted the bunks again. Still one too many.'
          : 'I woke up thinking it was my turn to wake ' + t.name + '.',
      ]
    case 'Isolation':
      return ['Broken', 'Every time it got quiet I had to check who was still here.']
    case 'Doubt':
      return ['Late', 'I kept going over the call with ' + t.name + '. What would I do next time?']
    case 'Second thoughts':
      return [
        'Late',
        practical
          ? 'I stripped the rifle twice. It was clean the first time.'
          : 'As soon as I shut my eyes I was back behind the sights.',
      ]
    default:
      return [
        'Broken',
        practical
          ? 'A door slammed. I was halfway into my boots.'
          : 'It took me a while to place the noise. Just the shutters.',
      ]
  }
}

export function recordNight(s: Soldier, f: File, day: number, deployed: boolean, busy: boolean) {
  if (f.nights?.at(-1)?.day === day) return
  const duty = s.restDay
    ? 'Protected rest'
    : deployed
      ? 'Deployed'
      : s.days
        ? 'Medical leave'
        : busy
          ? 'Training'
          : 'At base'
  const tour = deployed && f.tours.at(-1)?.day === day - 1 ? f.tours.at(-1) : undefined
  const pressure = tour?.reflection
  const before = debt(s)
  const worry = s.outlook?.strain ?? 0
  const sensitive = s.character?.Sensitivity ?? 50
  const readiness = (sensitive - 50) / 45 + (12 - f.traits.coping) / 11
  // Recent worries can surface a night later. Older memories need a
  // return to duty, and a day of protected rest breaks that cycle.
  const concerns = s.outlook?.traces.filter((t) => !positive(t.kind)) ?? []
  const newest = concerns.find((t) => t.day === day - 1)
  const echo = concerns.find(
    (t) => t.day === day - 2 && t.strength >= 40 && (sensitive >= 55 || t.kind === 'Grief'),
  )
  const reminder = concerns.find((t) => pressure?.events.some((e) => sameReminder(t, e)))
  const burden =
    newest ?? reminder ?? echo ?? (deployed ? concerns.find((t) => t.strength >= 55) : undefined)
  const exposure = Math.min(2, (pressure?.peak ?? 0) / 55 + (pressure?.pinned ?? 0) / 7)
  const weight = burden
    ? (burden === newest ? 1.6 : burden === reminder ? 1.25 : burden === echo ? 1 : 0.35) +
      burden.strength / 105
    : 0
  const load = Math.min(3, worry / 18) + exposure + weight
  const lost = s.restDay || load < 0.4 ? 0 : clamp(Math.round(load + readiness), 0, 6)
  const recovery = s.restDay ? 7 : deployed ? 1 : busy && !s.days ? 1 : 3
  const after = clamp(before + lost - (lost > 1 ? 0 : recovery), 0, 8)
  let pattern: Night['pattern'] = 'Sound'
  let cause = s.restDay ? 'Stood down' : before ? 'Catching up' : 'Uninterrupted'
  let quote = before ? 'First thing I heard was the kettle.' : 'Slept through to reveille.'
  const source = lost ? burden : undefined
  if (source) {
    ;[pattern, quote] = waking(source, (s.character?.Initiative ?? 50) >= 55)
    cause = nameOf(source) + ' · ' + source.operation
    if (source === echo) {
      cause = 'Second night · ' + cause
      quote = overnight(s, source) ?? quote
    }
  } else if (lost) {
    pattern = readiness > 0 ? 'Broken' : 'Early'
    cause = tour?.name ?? 'Accumulated strain'
    quote =
      readiness > 0
        ? 'Kept coming awake. I could hear the clock from my bunk.'
        : 'Up before the cook. No point lying there.'
  } else if (before >= 2 && after < 2) {
    quote = personalVoice(s).rested
  }
  const night: Night = {
    day,
    duty,
    before,
    after,
    lost,
    pattern,
    cause,
    quote,
    ...(source ? { origin: source.day } : {}),
  }
  const totals = (f.mornings ??= { count: 0, tired: 0, lost: 0 })
  totals.count++
  totals.lost += lost
  if (after >= 2) totals.tired++
  const rows = (f.nights ??= [])
  rows.push(night)
  // Keep a fortnight in detail and permanent milestones in the service book.
  if (rows.length > 14) rows.shift()
  s.sleep = { day, debt: after }
  if ((before < 5 && after >= 5) || (before >= 2 && !after)) {
    entry(
      f,
      day,
      'Character',
      after ? 'Exhausted at roll call' : 'Caught up on sleep',
      duty +
        ' · ' +
        cause +
        '. ' +
        (8 - lost) +
        ' h asleep. Sleep debt ' +
        before +
        ' → ' +
        after +
        ' h.',
    )
  }
}

// One offer per tired soldier. Respect the same limits as the mess and
// counselling conversations. Rank ties by service number, never UI order.
export function relief(c: Company, s: Soldier) {
  if (!tired(s) || !c.team.includes(s) || !ready(s) || c.battle || c.funds < 0) return
  const candidates = c.team.flatMap((v) => {
    if (
      v === s ||
      !ready(v) ||
      tired(v) ||
      (v.outlook?.strain ?? 0) >= 35 ||
      Math.min(reputation(s, v.id), reputation(v, s.id)) < 42 ||
      Math.max(strain(s, v), strain(v, s)) >= 25
    )
      return []
    const bond = affinity(v, s.id)
    const partner = v.partner === s.id
    const mentor = s.course?.mentor === v.id
    const kind = partner
      ? 'Partner'
      : mentor
        ? 'Mentor'
        : bond >= 50
          ? 'Friend'
          : v.id === c.leader
            ? 'Team leader'
            : 'Teammate'
    const score =
      bond +
      reputation(v, s.id) * 0.3 +
      (v.character?.Empathy ?? 50) * 0.55 +
      (partner ? 30 : mentor ? 25 : v.id === c.leader ? 12 : 0)
    if (score < 50) return []
    const returning = c.encounters?.findLast(
      (e) => e.title === 'Took the morning watch' && e.a === s.id && e.b === v.id && e.day >= c.day - 14,
    )
    const n = c.files[s.id].nights?.at(-1)
    const line = returning
      ? 'You took mine on ' + date(returning.day).slice(0, 6) + '. Let me return it.'
      : n && n.pattern === 'Early'
        ? 'The kettle was still cold when you got up. I’ll take over.'
        : n && n.pattern === 'Late'
          ? 'Your lamp was still on when I turned in. Leave the keys with me.'
          : partner
            ? 'We’re paired up. I can do the first round for both of us.'
            : mentor
              ? 'You’ll learn more after a little sleep. I’ll take the round.'
              : (v.character?.Empathy ?? 50) >= 60
                ? 'One night won’t catch you up. Take two hours. I’ve got your watch.'
                : 'Pass me the keys. I’ll take the first round.'
    return [{ v, kind, score, line, blocked: options(c, s, v).blocked }]
  })
  return candidates.sort(
    (a, b) => Number(!!a.blocked) - Number(!!b.blocked) || b.score - a.score || a.v.id - b.v.id,
  )[0]
}

export function takeShift(c: Company, id: number, peer: number, day: number) {
  const s = c.team.find((s) => s.id === id)
  if (!s || c.day !== day) return
  const offer = relief(c, s)
  if (!offer || offer.v.id !== peer || offer.blocked) return
  const v = offer.v
  const before = debt(s),
    cost = debt(v)
  s.sleep = { day, debt: before - 2, cover: v.id }
  v.sleep = { day, debt: cost + 1 }
  for (const [a, b, hours] of [
    [s, v, -2],
    [v, s, 1],
  ] as const) {
    const row = c.files[a.id].nights?.at(-1)
    if (row?.day === day) row.relief = { peer: b.id, hours }
  }
  return meet(
    c,
    v,
    s,
    {
      title: 'Took the morning watch',
      context:
        last(v) +
        ' covered for ' +
        last(s) +
        '. Sleep debt · ' +
        last(s) +
        ' ' +
        before +
        ' → ' +
        debt(s) +
        ' h, ' +
        last(v) +
        ' ' +
        cost +
        ' → ' +
        debt(v) +
        ' h.',
      lines: [
        offer.line,
        s.outlook?.traces.some((t) => t.kind === 'Safe hands' && t.peer === peer)
          ? 'You’ve looked after me before. I know I can leave it with you.'
          : before >= 5
            ? 'Wake me in two hours. Make sure I’m up.'
            : 'Thanks. Two hours would help.',
      ],
      one: { bond: 1 },
      two: { bond: 2, trust: 2 },
    },
    true,
  )
}
