import { responseBias, weighVoice } from './resolve'
import { weighStory } from './convictions'
import { bond, takingRefuge, reactToSquad } from './human'
import { cautionWith, reassurance, familiarHelp } from './outlook'
import { radioLink, originOf, type Routine } from './links'
import { memoryOf, origin, strength, type Recollection } from './impressions'
// All persistent relationships use service numbers. Only the local, transient
// state below changes during a battle. Plans are also replay checkpoints.
import { clamp, last, random, temperaments, type Soldier } from './model'
import { distance, sight } from './arena'
import { eyeHeight } from './body'
import { note } from './psychology'
import type { Battle, Unit } from './sim'

export const dimensions = ['Initiative', 'Empathy', 'Cooperation', 'Sensitivity'] as const
export type Dimension = (typeof dimensions)[number]
export type Character = Record<Dimension, number>
export const qualities: Record<Dimension, [string, string, string]> = {
  Initiative: [
    'Deliberate',
    'Enterprising',
    'Balances the urge to push on against the value of shelter.',
  ],
  Empathy: [
    'Detached',
    'Attentive',
    'Notices a struggling teammate sooner and reaches farther to help.',
  ],
  Cooperation: [
    'Independent',
    'Collaborative',
    'Seeks covering fire more often and gives more weight to reliable reports.',
  ],
  Sensitivity: [
    'Even-tempered',
    'Impressionable',
    'Feels a nearby panic more keenly, but responds more to reassurance too.',
  ],
}
export function disposition(s: Soldier, seed = 0): Character {
  const rand = random(Math.imul(s.id + 31, 23593) ^ seed ^ 0x63546)
  const score = (shift: number) => clamp(Math.round(29 + rand() * 42 + shift), 8, 92)
  const trait = s.temperament ?? temperaments[s.face % temperaments.length]
  return {
    Initiative: score(
      trait === 'Assertive' ? 23 : trait === 'Cautious' ? -22 : trait === 'Methodical' ? -9 : 0,
    ),
    Empathy: score(trait === 'Protective' ? 25 : trait === 'Watchful' ? 9 : 0),
    Cooperation: score(
      trait === 'Protective' ? 12 : trait === 'Methodical' ? 9 : trait === 'Assertive' ? -9 : 0,
    ),
    Sensitivity: score(trait === 'Cautious' ? 17 : trait === 'Methodical' ? -12 : 0),
  }
}
export const dispositionText = (v: Character) =>
  [
    v.Initiative >= 62
      ? 'Looks for an opening and moves early.'
      : v.Initiative <= 38
        ? 'Looks for shelter before crossing exposed ground.'
        : 'Weighs the ground before moving.',
    v.Empathy >= 60
      ? 'Quick to notice when someone is in trouble.'
      : v.Empathy < 40
        ? 'Tends to leave reassurance to others.'
        : 'Checks on nearby teammates under heavy pressure.',
    v.Cooperation >= 60
      ? 'Relies on partners and calls for cover readily.'
      : v.Cooperation <= 40
        ? 'Prefers to verify a report before changing course.'
        : 'Gives familiar voices more weight.',
    v.Sensitivity >= 60
      ? 'Picks up both calm and panic quickly.'
      : v.Sensitivity <= 40
        ? 'Keeps his head when others lose theirs.'
        : 'Takes comfort from a trusted voice.',
  ].join(' ')
export const affinity = (s: Soldier, id: number) =>
  clamp((s.bonds?.[id] ?? 0) - (s.history?.resentment[id] ?? 0))
export const reputation = (s: Soldier, id: number) =>
  s.trust?.[id] ?? (s.id >= 0 && s.id < 2 && id === 1 - s.id ? 65 : 50)
export const signed = (n: number) => (n > 0 ? '+' : '') + n

export function promiseSummary(effect: NonNullable<Soldier['promiseEffect']>) {
  return (
    (effect.nerve > 0 ? 'Promise kept' : 'Promise broken') +
    ' · Breaking point ' +
    signed(effect.nerve) +
    ' · ' +
    effect.deployments +
    (effect.deployments === 1 ? ' deployment' : ' deployments') +
    ' left'
  )
}
export type ExchangeKind =
  | 'Reassured'
  | 'Steadied teammate'
  | 'Caught panic'
  | 'Report weighed'
  | 'Report confirmed'
  | 'Cover held'
  | 'Cover lost'
  | 'Gave aid'
  | 'Received aid'
  | 'Partner chosen'
  | 'Discretion'
  | 'Remembered'
  | 'Field habit'
  | Routine
  | 'Familiar voice'
  | 'Returned favour'
export interface Exchange {
  sourceDay?: number
  time: number
  kind: ExchangeKind
  peer: number
  text: string
  delta: number
}
export function socialState(s: Soldier, relationships = false) {
  return {
    links: relationships ? (s.links ?? {}) : undefined,
    owed: new Set<number>(),
    values: s.character ? { ...s.character } : disposition(s),
    trust: { ...s.trust } as Record<number, number>,
    events: [] as Exchange[],
    reports: new Map<number, { from: number; at: number; weight: number }>(),
    nextCheck: 0,
    nextCall: 0,
    nextCalm: 0,
    panic: new Map<number, number>(),
  }
}
export type Social = ReturnType<typeof socialState>
export const confidenceIn = (u: Unit, id: number) => u.social?.trust[id] ?? reputation(u.s, id)
export function rapport(u: Unit, id: number) {
  if (!u.social) return 0
  return Math.round(
    (confidenceIn(u, id) - 50) * 0.16 + affinity(u.s, id) * 0.042 + (u.s.partner === id ? 3 : 0),
  )
}
export function exchange(b: Battle, u: Unit, id: number, kind: ExchangeKind, text: string, delta = 0) {
  const state = u.social
  if (!state || id === u.s.id) return
  if (state.links && (kind === 'Reassured' || kind === 'Received aid' || kind === 'Cover held'))
    state.owed.add(id)
  const before = confidenceIn(u, id)
  const value = clamp(before + delta, 5, 95)
  if (delta) state.trust[id] = value
  const change = delta ? value - before : 0
  const detail = text + (change ? ' Trust ' + signed(change) + '.' : '')
  state.events.push({ time: b.time, kind, peer: id, text: detail, delta: change })
  note(b, u, 'Judgment', kind, detail)
}
// Record an influence once, at the first point it is used. Looking at a
// roster or replay never creates memories or advances a random stream.
export function rememberDuring(b: Battle, u: Unit, m: Recollection | undefined, effect: string) {
  const state = u.impressions
  if (!m || !state || !u.social || state.recalled.has(m)) return
  state.recalled.add(m)
  const text = m.name + ' · ' + m.kind + ' · ' + origin(m) + '. ' + effect
  u.social.events.push({
    kind: 'Remembered',
    text,
    peer: m.peer,
    time: b.time,
    delta: 0,
    sourceDay: m.day,
  })
  note(b, u, 'Judgment', 'Remembered', text)
}
export function applyHabit(b: Battle, u: Unit, choice: string, value: number) {
  const state = u.impressions
  if (!state?.habit || state.applied || !u.social) return
  state.applied = true
  const text = state.habit + ' · ' + choice + ' priority ' + signed(value) + '.'
  u.social.events.push({ kind: 'Field habit', text, peer: u.s.id, time: b.time, delta: 0 })
  note(b, u, 'Judgment', 'Field habit', text)
}
function ally(b: Battle, u: Unit, id: number) {
  return b.units.find((v) => v.side === u.side && v.s.id === id)
}
export function weighReport(b: Battle, u: Unit, id: number, track: number, at: number) {
  const state = u.social
  if (!state) return
  const baseWeight = clamp(
    Math.round(
      (confidenceIn(u, id) - 50) * 0.29 +
        (state.values.Cooperation - 50) * 0.12 -
        (u.s.history?.resentment[id] ?? 0) * 0.09,
    ),
    -16,
    16,
  )
  const weight = weighVoice(b, u, id, weighStory(b, u, id, cautionWith(b, u, id, baseWeight)))
  state.reports.set(track, { from: id, at, weight })
  const sender = ally(b, u, id)
  if (
    sender &&
    Math.abs(weight) >= 3 &&
    !state.events.some((e) => e.kind === 'Report weighed' && e.peer === id)
  ) {
    exchange(
      b,
      u,
      id,
      'Report weighed',
      last(sender.s) +
        ' reported a contact. Trust ' +
        confidenceIn(u, id) +
        '% · search priority ' +
        signed(weight) +
        '. Still needs visual confirmation.',
    )
  }
}
// A useful report earns credit only when this listener identifies a matching
// contact. Neither the sender nor anyone else learns the listener's sighting.
export function confirmReport(b: Battle, u: Unit, tracks: number[]) {
  const state = u.social
  if (!state) return
  for (const number of tracks) {
    const report = state.reports.get(number)
    if (!report) continue
    state.reports.delete(number)
    if (b.time - report.at > 5) continue
    const sender = ally(b, u, report.from)
    if (
      !sender ||
      state.events.filter((e) => e.kind === 'Report confirmed' && e.peer === report.from).length >= 2
    )
      continue
    exchange(
      b,
      u,
      report.from,
      'Report confirmed',
      'Confirmed ' +
        last(sender.s) +
        '’s report by sight ' +
        (b.time - report.at).toFixed(1) +
        's later.',
      4,
    )
    break
  }
}
// Change the listener's response time, never the sender's knowledge or
// the age of the sighting. A call must arrive before it appears in his file.
export function callDelay(listener: Unit, sender: number, delay: number) {
  const kind = radioLink(listener.social?.links?.[sender])
  return kind === 'Friction'
    ? delay + 0.35
    : kind === 'Short calls'
      ? delay * 0.65
      : kind === 'Familiar voice'
        ? delay * 0.88
        : delay
}
export function heardCall(b: Battle, u: Unit, id: number, name: string, difference: number) {
  const link = u.social?.links?.[id],
    kind = radioLink(link)
  if (!link || !kind || u.social?.events.some((e) => e.kind === kind && e.peer === id)) return
  const context = kind === 'Familiar voice' ? 'Earned in the field' : originOf(link)
  const text =
    name +
    ' · ' +
    context +
    '. ' +
    (difference > 0 ? 'Hesitated over his call.' : 'Recognised his voice.') +
    ' Radio delay ' +
    (difference > 0 ? '+' : '') +
    difference.toFixed(2) +
    ' s.'
  exchange(b, u, id, kind, text)
}
export function favour(u: Unit, id: number, squad = false) {
  if (!u.social?.owed.has(id)) return 0
  // Strong empathy can outweigh a modest preference for a faster mover.
  // Pairs and older recordings keep their original two levels.
  const empathy = u.social.values.Empathy
  if (squad && empathy > 60) return 10 + Math.round((empathy - 60) / 10)
  return empathy >= 60 ? 10 : 6
}
export function returnFavour(b: Battle, u: Unit, v: Unit) {
  if (!u.social?.owed.delete(v.s.id)) return
  const text = last(u.s) + ' to ' + last(v.s) + ' · “My turn. I’ve got you covered.”'
  exchange(b, u, v.s.id, 'Returned favour', text)
  b.log(text, u.side ? 'neutral' : 'good', u)
}
export function supportResult(b: Battle, u: Unit, id: number, held: boolean) {
  const sender = ally(b, u, id)
  if (!sender || !u.social) return
  exchange(
    b,
    u,
    id,
    held ? 'Cover held' : 'Cover lost',
    held
      ? last(sender.s) + ' followed through on the cover exchange.'
      : last(sender.s) + ' withdrew cover during the task.',
    held ? 7 : -5,
  )
}
export function careExchange(b: Battle, u: Unit, mate: Unit) {
  if (!u.social || !mate.social) return
  exchange(b, u, mate.s.id, 'Gave aid', 'Stopped ' + last(mate.s) + '’s bleeding.')
  exchange(b, mate, u.s.id, 'Received aid', last(u.s) + ' dressed the wound.', 12)
}
export function aidReach(u: Unit, mate: Unit) {
  if (!u.social || !mate.social) return 0
  return (
    (u.reflection?.intentions?.vow?.peer === mate.s.id ? 2 : 0) +
    strength(memoryOf(u, mate.s.id, 'Rescue')) / 4 +
    clamp((u.social.values.Empathy - 50) * 0.048 + affinity(u.s, mate.s.id) * 0.016, -1.2, 3)
  )
}
export function supportBias(u: Unit, id: number) {
  if (!u.social) return 0
  const loyal = u.reflection?.intentions?.vow?.peer === id
  return (
    responseBias(u, id) +
    (loyal ? 5 : 0) +
    clamp(Math.round((u.social.values.Cooperation - 50) * 0.14 + rapport(u, id) * 0.65), -7, 9)
  )
}
// Close voices can be heard behind the listener. Farther away, require
// a visual observation from this scan. Neither crosses floors or a wall.
export function withinCall(b: Battle, u: Unit, v: Unit, d: number) {
  return (
    Math.abs((v.lift ?? 0) - (u.lift ?? 0)) <= 0.6 &&
    (d <= 9 || (d <= 15 && u.mind.allies.some((a) => a.id === v.s.id))) &&
    sight(b.boxes, b.terrain, u, v, eyeHeight(u, b.time), eyeHeight(v, b.time))
  )
}

// Nearby speech requires the same floor and an unobstructed view. Panic is
// observed once per episode. Helpers have a cooldown and cannot chain a rally.
export function nearbySupport(b: Battle, u: Unit) {
  const state = u.social,
    now = b.time
  if (
    !state ||
    u.down ||
    u.reserve ||
    u.stunnedUntil > now ||
    u.panickedUntil > now ||
    (b.revision >= 39 && takingRefuge(u)) ||
    now < state.nextCheck
  )
    return
  state.nextCheck = now + 0.48
  let helper: Unit | undefined,
    score = -Infinity
  const sensitive = state.values.Sensitivity
  for (const v of b.units) {
    const other = v.social
    if (
      !other ||
      u === v ||
      u.side !== v.side ||
      v.down ||
      v.reserve ||
      v.stunnedUntil > now ||
      Math.abs((v.lift ?? 0) - (u.lift ?? 0)) > 0.6
    )
      continue
    const d = distance(u, v)
    const panic = v.panickedUntil > now || (b.revision >= 39 && takingRefuge(v))
    if (b.revision >= 39 && panic) {
      if (!withinCall(b, u, v, d)) continue
    } else if (d > 9 || !sight(b.boxes, b.terrain, u, v, eyeHeight(u, now), eyeHeight(v, now))) continue
    if (panic) {
      // A leader can shorten an episode. Its starting time stays fixed.
      const episode = b.revision >= 39 ? (v.human.response?.at ?? v.panickedUntil) : v.panickedUntil
      if (state.panic.get(v.s.id) === episode) continue
      state.panic.set(v.s.id, episode)
      const m = memoryOf(u, v.s.id, 'Nerves')
      const shock = m?.kind === 'Shared panic' ? strength(m) : 0
      if (shock) rememberDuring(b, u, m, 'Fear +' + shock + ' on seeing him panic again.')
      const closeness = b.revision >= 39 ? bond(b, u, v) : affinity(u.s, v.s.id)
      const fear = shock + Math.round(2 + sensitive * 0.1 + closeness * 0.045)
      const prior = u.human.fear
      u.human.fear = clamp(prior + fear)
      if (b.revision >= 39) reactToSquad(b, u, v, 'Panic')
      exchange(
        b,
        u,
        v.s.id,
        'Caught panic',
        (b.revision >= 39 ? last(v.s) + ' broke nearby.' : 'Saw ' + last(v.s) + ' break nearby.') +
          ' Fear +' +
          Math.round(u.human.fear - prior) +
          '.',
      )
      continue
    }
    if (
      now < state.nextCalm ||
      now < other.nextCall ||
      (b.revision >= 39 && v.human.rally) ||
      v.pinned ||
      v.stress > 27 ||
      v.human.fear > 48 ||
      v.aid ||
      v.drag ||
      v.stair ||
      now - v.lastShot < 0.65
    )
      continue
    const trust = confidenceIn(u, v.s.id)
    const familiar = reassurance(u, v.s.id)
    const watching = other.links?.[u.s.id]?.plan?.kind === 'Buddy check'
    const attention = Math.min(
      100,
      other.values.Empathy + (v.impressions?.habit === 'Looks after others' ? 14 : 0),
    )
    if (
      d > 4.2 + attention * 0.048 + (watching ? 1.4 : 0) ||
      trust < 25 ||
      (u.stress < 42 - familiar - attention * 0.23 - (watching ? 10 : 0) &&
        u.human.fear < 48 - familiar - attention * 0.23 - (watching ? 10 : 0))
    )
      continue
    const influence =
      (watching ? 9 : 0) +
      familiar +
      trust * 0.28 +
      affinity(u.s, v.s.id) * 0.12 +
      attention * 0.25 +
      v.s.stats.Leadership +
      (u.s.partner === v.s.id ? 7 : 0) -
      d * 1.7
    if (influence > score) {
      score = influence
      helper = v
    }
  }
  if (!helper || score < 27) return
  state.nextCalm = now + 9
  helper.social!.nextCall = now + 6
  const memory = memoryOf(u, helper.s.id, 'Nerves')
  const bonus = memory?.kind === 'Steady voice' ? strength(memory) : 0
  if (bonus) rememberDuring(b, u, memory, 'A familiar voice adds ' + bonus + ' to relief.')
  const link = helper.social!.links?.[u.s.id]
  const checking = link?.plan?.kind === 'Buddy check'
  const relief =
    familiarHelp(b, u, helper) +
    (checking ? 3 : 0) +
    bonus +
    Math.round(clamp(score * 0.15 + sensitive * 0.05, 4, 15))
  const stress = Math.min(u.stress, relief)
  const fear = Math.min(u.human.fear, relief * 1.25)
  u.stress -= stress
  u.human.fear -= fear
  const line =
    helper.trait === 'Assertive'
      ? 'Stay with me.'
      : helper.trait === 'Protective'
        ? 'I’m right here.'
        : helper.trait === 'Cautious'
          ? 'Low and steady.'
          : helper.trait === 'Watchful'
            ? 'I’ve got eyes on you.'
            : 'One breath at a time.'
  const words =
    last(helper.s) +
    ' to ' +
    last(u.s) +
    ' · “' +
    (checking ? last(u.s) + ', look at me. Breathe.' : line) +
    '”'
  if (checking) {
    helper.cool = Math.max(0.45, helper.cool)
    const text = words + ' · ' + originOf(link) + '. Checked in. Held fire for 0.45 s.'
    exchange(b, helper, u.s.id, 'Buddy check', text)
    exchange(b, u, helper.s.id, 'Buddy check', text)
  }
  exchange(
    b,
    u,
    helper.s.id,
    'Reassured',
    words + ' Stress −' + Math.round(stress) + ', fear −' + Math.round(fear) + '.',
    3,
  )
  exchange(b, helper, u.s.id, 'Steadied teammate', words)
  b.log(words, u.side ? 'neutral' : 'good', u)
}
