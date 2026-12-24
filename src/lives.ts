import { atTable, exclusion, nightfall, socialPull, thirdChair } from './loyalties'
// The journal belongs to the service file. Only present intentions, practices
// and the opinions relevant to this squad go into a replay (see convictions).
import type { Company, Result } from './campaign'
import { entry, memberById } from './career'
import { dimensions, needs, project, type Appetite, type Need } from './endeavours'
import { service } from './history'
import { shiftCharacter } from './growth'
import { clamp, date, last, random, type Soldier } from './model'
import { affinity, reputation, signed } from './social'
import {
  compatibility,
  describeImpression,
  hearsayPull,
  distressLean,
  identityOf,
  keepsakePull,
  needBias,
  sharedHabit,
  sharedTaste,
  sharedValue,
  shiftFacet,
  notableFacet,
  supperTalk,
  tasteFriction,
  valueClash,
  type Impression,
  type Keepsake,
  type MemoryKind,
} from './identity'
import type { Unit } from './sim'

export const customs = {
  'Two taps': {
    origin: 'Two taps on the other man’s boot before you take his side. Lets him get on with the job.',
    lesson: 'Tap twice. He can keep both hands on the dressing. He knows somebody’s watching.',
    effect: 'More willing to watch a busy teammate and looks 2 m farther.',
  },
  'Chalk mark': {
    origin: 'I put a chalk mark inside the lid. When I see it, I can put the steps back in order.',
    lesson: 'Think of the white line on the lid. Start there when your fingers get ahead of you.',
    effect: 'Clears a stoppage 0.25 s sooner.',
  },
  'Second bearing': {
    origin:
      'I used to look straight where a man pointed. Now I check the ground on either side as well.',
    lesson: 'Ask yourself what was just outside his view. Give the edges another look.',
    effect: 'Gives checking a contact or sector 10 more priority.',
  },
  'Count to four': {
    origin:
      'Four slow beats against the stock with my thumb. By the fourth I could feel my fingers again.',
    lesson: 'You can count even when you can’t hear your own voice. Four of them. Try it.',
    effect: 'A reminder of sudden fire interrupts aim for 20% less time.',
  },
}
export type Custom = keyof typeof customs
export type Practice = { kind: Custom; day: number; source: string; line: number[]; uses: number }
export type Vow = {
  kind: 'Return the favour' | 'Make amends' | 'Carry it on'
  peer: number
  day: number
  forWhom?: number
}
const accounts = {
  'Received aid': 'stopped the bleeding',
  'Cover held': 'stayed on cover',
  'Report confirmed': 'called a contact that proved right',
  'Cover lost': 'pulled off cover',
  'Friendly fire': 'hit a teammate',
  'Carried out': 'brought a casualty out',
} as const
type Act = keyof typeof accounts
export type Tale = {
  act: Act
  day: number
  subject: number
  via: number[]
  place: string
  weight: number
}
export type JournalRow = { day: number; title: string; detail: string; peer?: number }
export type Life = {
  wants: Appetite
  rates: Appetite
  focus?: Need
  streak: number
  step: number
  lastStep?: number
  lastDay?: number
  custom?: Practice
  vow?: Vow
  regular?: { peer: number; since: number; last: number; missed: number }
  confidant?: number
  unfinished?: { owner: number; day: number; need: Need }[]
  heirlooms?: string[]
  tales: Tale[]
  impressions?: Impression[]
  keepsakes?: Keepsake[]
  log: JournalRow[]
  habit?: Need
  runs: number
  breaks: number
}
export const wantsText: Record<Need, string> = {
  Company: 'Looks for company. Favours regrouping or watching a teammate.',
  Quiet: 'Wants some quiet. Favours cover or a pause when there’s a choice.',
  Mastery: 'Wants to prove a skill. Favours a second look at an uncertain contact.',
  Purpose: 'Wants useful work. Favours covering others and guarding objectives.',
}
export function newLife(c: Company, s: Soldier): Life {
  const f = c.files[s.id]
  const v = f.growth?.initial ?? s.character!
  const roll = random(c.seed ^ Math.imul(s.id + 5, 19349663) ^ 0x594d)
  const hunger = (value: number) => Math.round(2 + value * 0.046 + roll() * 2.5)
  const rates = {
    Company: hunger(v.Cooperation),
    Quiet: hunger(v.Sensitivity),
    Mastery: hunger(f.traits.ambition * 5),
    Purpose: hunger(v.Empathy),
  }
  const start = () => Math.floor(12 + roll() * 24)
  return {
    rates,
    wants: { Company: start(), Quiet: start(), Mastery: start(), Purpose: start() },
    step: 0,
    streak: 0,
    tales: [],
    log: [],
    runs: 0,
    breaks: 0,
  }
}
export function lifeOf(c: Company, s: Soldier) {
  return c.files[s.id].life ?? newLife(c, s)
}
export function keep(c: Company, s: Soldier) {
  return (c.files[s.id].life ??= newLife(c, s))
}
export const who = (c: Company, id: number) => {
  const s = memberById(c, id)
  return s ? last(s) : 'No. ' + (id + 1)
}
export const lineage = (c: Company, ids: number[]) => ids.map((id) => who(c, id)).join(' → ')
export function write(
  c: Company,
  s: Soldier,
  day: number,
  title: string,
  detail: string,
  peer?: number,
  permanent = false,
) {
  const f = c.files[s.id],
    life = keep(c, s)
  life.log.push({ day, title, detail, ...(peer == null ? {} : { peer }) })
  if (life.log.length > 36) life.log.shift()
  if (permanent) entry(f, day, 'Character', title, detail)
}
function change(l: Life, k: Need, n: number) {
  l.wants[k] = clamp(l.wants[k] + n)
}
function fulfil(c: Company, s: Soldier, day: number, k: Need, n: number, why: string) {
  const l = keep(c, s)
  change(l, k, -n)
  if (l.focus === k && l.wants[k] < 55) {
    delete l.focus
    l.streak = 0
  }
  // Set aside a whole day for someone else's unfinished work. A single
  // activity cannot also complete the soldier's own project.
  if (l.lastStep === day) return
  const legacy = l.unfinished?.[0]
  if (legacy && legacy.day < day && legacy.need === k) {
    const owner = c.fallen.find((v) => v.id === legacy.owner)
    if (owner) {
      const old = project(owner)
      l.unfinished!.shift()
      l.lastStep = day
      const state = s.outlook
      const relief = Math.min(5, state?.strain ?? 0)
      if (state) state.strain -= relief
      change(l, 'Purpose', -25)
      write(
        c,
        s,
        day,
        'In memory of ' + last(owner) + ' · ' + old.title,
        why + ' “' + old.memorial + '” Purpose need eased.' + (relief ? ' Strain −' + relief + '.' : ''),
        owner.id,
        true,
      )
      return
    }
  }
  const p = project(s)
  if (p.steps[l.step] !== k) return
  l.lastStep = day
  l.step++
  let detail = why + ' “' + p.lines[l.step] + '”'
  if (l.step === 3) {
    const dim = dimensions[k]
    const delta = shiftCharacter(s, c.files[s.id], day, dim, k === 'Quiet' ? -3 : 3, p.title)
    l.rates[k] = Math.max(2, l.rates[k] - 2)
    detail += ' ' + k + ' builds more slowly.' + (delta ? ' ' + dim + ' ' + signed(delta) + '.' : '')
  }
  write(c, s, day, p.title + ' · ' + l.step + '/3', detail, undefined, true)
}

export function describeTale(c: Company, t: Tale) {
  return who(c, t.subject) + ' ' + accounts[t.act] + ' · ' + t.place + ', ' + date(t.day) + '.'
}
const direct = (s: Soldier, t: Tale) => t.via.length === 1 && t.via[0] === s.id
const positive = (a: Act) => a !== 'Cover lost' && a !== 'Friendly fire'
function remember(c: Company, s: Soldier, t: Tale) {
  const l = keep(c, s)
  const old = l.tales.find((v) => v.subject === t.subject)
  if (old && !direct(s, old) && direct(s, t)) {
    const speaker = old.via.at(-2)!
    const agrees = positive(old.act) === positive(t.act)
    const before = reputation(s, speaker)
    const after = clamp(before + (agrees ? 2 : -3), 5, 95)
    ;(s.trust ??= {})[speaker] = after
    const line = agrees
      ? 'I can put my own name to that story now.'
      : 'That’s not the man I was told about. I’ll go by what I saw.'
    write(
      c,
      s,
      c.day,
      agrees ? 'A story borne out' : 'Changed his mind',
      describeTale(c, t) +
        ' “' +
        line +
        '” Trust in ' +
        who(c, speaker) +
        ' ' +
        signed(after - before) +
        '.',
      speaker,
      true,
    )
  }
  l.tales = [t, ...l.tales.filter((v) => v.subject !== t.subject)].slice(0, 8)
}
// One hop per conversation. A returning story cannot corroborate itself.
// Neither a confident retelling nor a newer rumour displaces direct evidence.
function story(c: Company, a: Soldier, b: Soldier, day: number) {
  const known = keep(c, b).tales
  return keep(c, a).tales.find(
    (t) =>
      t.subject !== b.id &&
      t.via.length < 3 &&
      !t.via.includes(b.id) &&
      day - t.day <= 12 &&
      c.team.some((v) => v.id === t.subject) &&
      !known.some((v) => v.subject === t.subject && (direct(b, v) || v.day >= t.day)),
  )
}
function notice(c: Company, observer: Soldier, subject: Soldier, day: number) {
  const id = identityOf(subject, c.seed)
  const facet = notableFacet(id)
  const high = id.facets[facet] >= 50
  const life = keep(c, observer)
  const row: Impression = { peer: subject.id, facet, high, day, via: [observer.id] }
  life.impressions = [row, ...(life.impressions ?? []).filter((v) => v.peer !== subject.id)].slice(0, 8)
}
function heardOf(c: Company, a: Soldier, b: Soldier, day: number) {
  const known = keep(c, b).impressions ?? []
  return (keep(c, a).impressions ?? []).find(
    (row) =>
      row.peer !== b.id &&
      row.via.length < 3 &&
      !row.via.includes(b.id) &&
      day - row.day <= 14 &&
      c.team.some((v) => v.id === row.peer) &&
      !known.some((v) => v.peer === row.peer && v.via.length === 1),
  )
}
function passImpression(c: Company, a: Soldier, b: Soldier, row: Impression, day: number) {
  const trust = reputation(b, a.id)
  const claim = describeImpression((id) => who(c, id), row)
  if (trust < 42 || identityOf(b, c.seed).facets.Curiosity < 38) {
    write(
      c,
      b,
      day,
      'Kept his own counsel',
      last(a) + ' said ' + claim + '. “I’ll make up my own mind when I’ve sat with him.”',
      a.id,
    )
    return
  }
  const news = { ...row, via: [...row.via, b.id] }
  const life = keep(c, b)
  life.impressions = [news, ...(life.impressions ?? []).filter((v) => v.peer !== row.peer)].slice(0, 8)
  write(c, b, day, 'Word about ' + who(c, row.peer), last(a) + ' said ' + claim + '.', a.id)
}
function passStory(c: Company, a: Soldier, b: Soldier, t: Tale, day: number) {
  const trust = reputation(b, a.id)
  const loyalty = affinity(b, t.subject)
  const bias = (positive(t.act) ? 1 : -1) * Math.floor(loyalty / 12)
  const held = identityOf(b, c.seed).values
  const creed =
    (held.includes('Courage') &&
    (t.act === 'Cover held' || t.act === 'Carried out' || t.act === 'Cover lost')
      ? positive(t.act)
        ? 1
        : -1
      : 0) +
    (held.includes('Fairness') && (t.act === 'Friendly fire' || t.act === 'Cover lost') ? -1 : 0) +
    (held.includes('Loyalty') && affinity(b, t.subject) >= 40 ? (positive(t.act) ? 1 : -1) : 0)
  const force =
    Math.round((trust - 25) / 8 + (b.character!.Cooperation - 50) / 20 + bias) -
    (t.via.length - 1) * 2 +
    creed
  const claim = describeTale(c, t)
  if (force < 2 || trust < 40) {
    write(
      c,
      b,
      day,
      'Withheld judgment',
      who(c, a.id) + ' said ' + claim + ' “I’ll wait till I’ve worked with him myself.”',
      a.id,
    )
    return
  }
  const weight = (positive(t.act) ? 1 : -1) * clamp(force, 2, 7)
  const news = { ...t, via: [...t.via, b.id], weight }
  remember(c, b, news)
  write(
    c,
    b,
    day,
    'Word from ' + last(a),
    claim +
      ' ' +
      lineage(c, news.via) +
      '. Search priority on his reports ' +
      signed(weight) +
      ' until checked or forgotten.',
    a.id,
  )
}
function teach(c: Company, a: Soldier, b: Soldier, day: number) {
  const teacher = keep(c, a),
    pupil = keep(c, b)
  const practice = teacher.custom
  if (
    !practice ||
    practice.uses < 1 ||
    practice.line.includes(b.id) ||
    pupil.custom ||
    reputation(b, a.id) < 45
  )
    return false
  pupil.custom = { ...practice, line: [...practice.line, b.id], uses: 0 }
  const text = '“' + customs[practice.kind].lesson + '” ' + lineage(c, pupil.custom.line) + '.'
  write(c, b, day, 'Learned ' + practice.kind, text, a.id, true)
  write(c, a, day, 'Taught ' + last(b), text, b.id, true)
  fulfil(c, a, day, 'Purpose', 30, 'Passed a field custom to ' + last(b) + '.')
  fulfil(c, b, day, 'Mastery', 24, 'Learned from ' + last(a) + '.')
  return true
}
// A reserved chair is personal. Two friends may have different ideas
// about whose company they miss, especially after a new arrival.
function saveSeat(c: Company, s: Soldier, v: Soldier, day: number) {
  const l = keep(c, s)
  const regular = l.regular
  const shared = new Set(
    l.log
      .filter((e) => e.day > day - 12 && e.peer === v.id && e.title.startsWith('After supper'))
      .map((e) => e.day),
  )
  if (regular?.peer === v.id) {
    if (regular.missed && s.history) {
      const before = s.history.resentment[v.id] ?? 0
      const next = Math.max(0, before - regular.missed * 4)
      if (next) s.history.resentment[v.id] = next
      else delete s.history.resentment[v.id]
      write(
        c,
        s,
        day,
        'Back at the same table',
        '“He slid my mug over without looking up. I was glad of that.” Tension ' +
          before +
          ' → ' +
          next +
          '.',
        v.id,
      )
    }
    regular.last = day
    regular.missed = 0
    if (s.outlook) s.outlook.strain = Math.max(0, s.outlook.strain - 2)
    return
  }
  if (shared.size < 3 || reputation(s, v.id) < 45) return
  if (regular && regular.last > day - 5 && affinity(s, regular.peer) >= affinity(s, v.id)) return
  l.regular = { peer: v.id, last: day, since: day, missed: 0 }
  const words = regular
    ? 'I used to sit with ' +
      who(c, regular.peer) +
      '. I seem to have drifted down this end of the table.'
    : 'I put a mug over his plate now. Saves anyone else taking the seat.'
  write(
    c,
    s,
    day,
    'Saved a seat · ' + last(v),
    '“' + words + '” Eating together can now ease strain.',
    v.id,
    true,
  )
}
function leftOut(
  c: Company,
  s: Soldier,
  neighbour: Soldier,
  other: Soldier,
  day: number,
  groups: boolean,
) {
  const l = keep(c, s),
    regular = l.regular
  if (regular?.peer !== neighbour.id || l.wants.Company < 50 || regular.last >= day - 1) return
  const jealousy =
    s.character!.Sensitivity +
    Math.min(40, l.wants.Company - 45) +
    (identityOf(s, c.seed).facets.Pride >= 64 ? 6 : 0)
  if (jealousy < 75) return
  const h = service(s)
  const before = h.resentment[neighbour.id] ?? 0
  const next = clamp(before + Math.round(jealousy * 0.085))
  h.resentment[neighbour.id] = next
  regular.missed++
  if (groups) exclusion(c, s, neighbour.id, day, regular.missed)
  const line =
    regular.missed === 1
      ? 'I went to sit down. ' + last(other) + ' was in my chair. Didn’t know it was my chair till then.'
      : 'No need to tell me twice. I can eat on the steps.'
  write(
    c,
    s,
    day,
    'Left out · ' + last(neighbour),
    '“' + line + '” Tension with ' + last(neighbour) + ' ' + before + ' → ' + next + '.',
    neighbour.id,
    true,
  )
  if (next >= 25) delete l.regular
}
// One listener knows enough about the unfinished work to save a piece
// of it. Hearing a story about this person secondhand does not qualify.
function confide(c: Company, s: Soldier, v: Soldier, day: number) {
  const l = keep(c, s)
  if (
    !l.step ||
    l.step >= 3 ||
    l.confidant != null ||
    reputation(s, v.id) < 50 ||
    reputation(v, s.id) < 45
  )
    return
  l.confidant = v.id
  const p = project(s)
  write(
    c,
    s,
    day,
    'Showed ' + last(v) + ' · ' + p.title,
    '“' + p.lines[l.step] + '” ' + last(v) + ' knows what he is working on.',
    v.id,
    true,
  )
  write(c, v, day, last(s) + '’s plans · ' + p.title, '“' + p.reply + '”', s.id, true)
}
function unfinishedWork(c: Company, s: Soldier, field: Unit[]) {
  const l = keep(c, s)
  for (const v of field) {
    if (!v.dead) continue
    if (l.confidant === v.s.id) delete l.confidant
    const old = c.files[v.s.id]?.life
    if (old?.confidant !== s.id || old.step >= 3) continue
    const p = project(v.s)
    const need = p.steps[old.step]
    ;(l.unfinished ??= []).push({ owner: v.s.id, day: c.day, need })
    write(
      c,
      s,
      c.day,
      'Left unfinished · ' + p.title,
      '“I remember when ' +
        last(v.s) +
        ' showed me. I think there’s still something I can do.” Next step · ' +
        need +
        '.',
      v.s.id,
      true,
    )
  }
}

export function shareTable(c: Company, a: Soldier, b: Soldier, day: number, groups = true) {
  if (groups) atTable(c, a, b, day)
  const ab = story(c, a, b, day),
    ba = story(c, b, a, day)
  if (ab) passStory(c, a, b, ab, day)
  if (ba) passStory(c, b, a, ba, day)
  const heardA = heardOf(c, a, b, day),
    heardB = heardOf(c, b, a, day)
  if (heardA) passImpression(c, a, b, heardA, day)
  if (heardB) passImpression(c, b, a, heardB, day)
  notice(c, a, b, day)
  notice(c, b, a, day)
  season(c, a, b, day)
  season(c, b, a, day)
  keepTable(c, a, b, day)
  keepTable(c, b, a, day)
  if (!teach(c, a, b, day)) teach(c, b, a, day)
  for (const [s, v] of [
    [a, b],
    [b, a],
  ]) {
    confide(c, s, v, day)
    fulfil(c, s, day, 'Company', 38, 'Shared a table with ' + last(v) + '.')
    if (s.outlook?.strain) {
      const lean = distressLean(s, c.seed)
      const relief = lean.company > 0 ? 4 : lean.company < 0 ? 1 : 2
      const before = s.outlook.strain
      s.outlook.strain = Math.max(0, before - relief)
      if (before !== s.outlook.strain)
        write(
          c,
          s,
          day,
          'Eased at the table · ' + last(v),
          'Strain ' + before + ' → ' + s.outlook.strain + '.',
          v.id,
        )
    }
    write(c, s, day, 'After supper · ' + last(v), supperLine(keep(c, s), s, v, day, c.seed), v.id)
    saveSeat(c, s, v, day)
  }
}
function freshLine(l: Life, lines: string[], offset: number) {
  const recent = l.log.slice().reverse()
  let oldest = -1,
    best = lines[offset % lines.length]
  for (let i = 0; i < lines.length; i++) {
    const line = lines[(offset + i) % lines.length]
    const ago = recent.findIndex((e) => e.detail.includes(line))
    if (ago < 0) return line
    if (ago > oldest) {
      oldest = ago
      best = line
    }
  }
  return best
}
function season(c: Company, s: Soldier, v: Soldier, day: number) {
  if ((day + s.id + v.id) % 3) return
  const self = identityOf(s, c.seed),
    other = identityOf(v, c.seed)
  const move = (k: Parameters<typeof shiftFacet>[2], amount: number, line: string) => {
    if (!shiftFacet(s, c.seed, k, amount)) return
    write(c, s, day, 'Manner · ' + k, line, v.id)
  }
  if (sharedTaste(self, other) || sharedValue(self, other) || sharedHabit(self, other))
    move('Warmth', 1, 'Sitting with ' + last(v) + ' left him a little more open.')
  else if (tasteFriction(self, other) && self.facets.Pride >= 55)
    move('Pride', 1, last(v) + ' rubbed him the wrong way. He kept score of it.')
  if (self.facets.Curiosity >= 50)
    move('Curiosity', 1, 'He asked after ' + last(v) + ' and kept the answer.')
  if (other.facets.Candor >= 66 && self.facets.Candor < 70)
    move('Candor', 1, last(v) + ' said the plain thing. He found himself answering in kind.')
}
function keepMemory(
  c: Company,
  s: Soldier,
  peer: number,
  day: number,
  kind: MemoryKind,
  detail: string,
  weight: number,
) {
  const l = keep(c, s)
  const old = l.keepsakes?.find((row) => row.peer === peer && row.kind === kind)
  const row: Keepsake = { peer, kind, detail, day, weight }
  l.keepsakes = [row, ...(l.keepsakes ?? []).filter((v) => !(v.peer === peer && v.kind === kind))].slice(
    0,
    12,
  )
  if (!old) write(c, s, day, 'Kept · ' + who(c, peer), '“' + detail + '”', peer)
}
function keepTable(c: Company, s: Soldier, v: Soldier, day: number) {
  const self = identityOf(s, c.seed),
    other = identityOf(v, c.seed)
  const taste = sharedTaste(self, other)
  if (taste) keepMemory(c, s, v.id, day, 'Shared taste', 'We keep coming back to ' + taste + '.', 2)
  const habit = sharedHabit(self, other)
  if (habit) keepMemory(c, s, v.id, day, 'Shared habit', 'We both keep to ' + habit + '.', 2)
  if (self.likes.includes(other.dislike))
    keepMemory(
      c,
      s,
      v.id,
      day,
      'Soured taste',
      'He has little patience for ' + other.dislike + ', and I still like it.',
      -2,
    )
  else if (other.likes.includes(self.dislike))
    keepMemory(
      c,
      s,
      v.id,
      day,
      'Soured taste',
      'He started on ' + self.dislike + '. I stayed, and I remembered it.',
      -2,
    )
  const value = sharedValue(self, other)
  if (value) keepMemory(c, s, v.id, day, 'Shared value', 'We both hold ' + value.toLowerCase() + '.', 2)
  const clash = valueClash(self, other)
  if (clash) {
    const mine = self.values.includes(clash[0]) ? clash[0] : clash[1]
    const theirs = mine === clash[0] ? clash[1] : clash[0]
    keepMemory(
      c,
      s,
      v.id,
      day,
      'Crossed values',
      'I hold ' + mine.toLowerCase() + '. He holds ' + theirs.toLowerCase() + '.',
      -2,
    )
  }
}
function supperLine(l: Life, s: Soldier, v: Soldier, day: number, seed = 0) {
  const personal = supperTalk(s, v, seed)
  const kept = l.keepsakes?.find(
    (row) => row.peer === v.id && (row.kind === 'Shared taste' || row.kind === 'Shared value'),
  )
  const lines = [
    ...(kept ? [kept.detail] : []),
    ...personal,
    ...(affinity(s, v.id) > 40
      ? [
          'Halfway through I realised we’d been sitting in silence for ten minutes. I didn’t mind.',
          'He gave me the crisp bit off the bottom of the pan. He knows.',
          'We made plans for a Sunday neither of us is likely to get.',
          'I got as far as “Do you remember” and he was already laughing.',
          'It’s a relief to get halfway through a story and have somebody else finish it.',
          'He saved me the chair by the stove without making a thing of it.',
          'We talked about nothing useful and I slept better for it.',
          'He asked after the letter I never finished. I told him the true bit.',
          'I could have gone to my bunk. I stayed until the lamps went down.',
          'He told me the part of the day he had not told the others.',
          'We sat with the bad news until it was small enough to carry.',
          'He asked if I wanted the truth or the easy version. I asked for the truth.',
          'I said his name the way the others do. He noticed.',
        ]
      : [
          'I showed him where my old place was on the map. He’d been looking on the wrong sheet.',
          'I asked him what he’d do with a whole week to himself. He wanted to know where.',
          'He knows a card game I’ve never heard of. I think he made up half the rules as we went.',
          'He showed me what he carries in his wallet. I let him see mine.',
          'We had an argument about the proper way to cook an onion. Just what I needed.',
          'We drew the streets where we grew up in spilled salt. The cook made us sweep it up.',
          'He asked what I was like before I came here. I had to think a bit.',
          'He told me the name of the street he grew up on. I told him mine.',
          'We compared the worst meal either of us had eaten in uniform.',
          'He asked if I slept. I said yes. He let the lie stand.',
          'We sat through the weather report as if it were news from home.',
          'He lent me a pencil and never asked for it back.',
          'We found one thing we both disliked and left the rest alone.',
          'He asked where I was from. I gave him the short answer.',
          'The talk stayed on the weather. That was enough for a first evening.',
          'He passed the salt before I asked. We left it at that.',
        ]),
  ]
  return '“' + freshLine(l, lines, day + s.id * 7 + v.id * 3) + '”'
}

function obligation(c: Company, s: Soldier, kind: Vow['kind'], peer: number, forWhom?: number) {
  const l = keep(c, s)
  l.vow = { kind, peer, day: c.day, ...(forWhom == null ? {} : { forWhom }) }
  const line =
    kind === 'Make amends'
      ? 'I put him there. The least I can do is watch his side.'
      : kind === 'Return the favour'
        ? 'If he ever has his hands full, I want to be there.'
        : 'I can’t pay him back. I can do for the new man what he did for me.'
  write(
    c,
    s,
    c.day,
    kind + ' · ' + who(c, peer),
    '“' + line + '”' + (forWhom != null ? ' In memory of ' + who(c, forWhom) + '.' : ''),
    peer,
    true,
  )
}
function inherit(c: Company, s: Soldier) {
  const l = keep(c, s),
    v = l.vow
  if (!v || c.team.some((x) => x.id === v.peer) || c.captives?.some((x) => x.soldier.id === v.peer))
    return
  const dead = c.fallen.some((x) => x.id === v.peer)
  const successor = c.team.filter((x) => x !== s).sort((a, b) => a.ops - b.ops || a.id - b.id)[0]
  if (dead && v.kind !== 'Make amends' && successor) {
    obligation(c, s, 'Carry it on', successor.id, v.peer)
  } else {
    write(
      c,
      s,
      c.day,
      'Unfinished · ' + who(c, v.peer),
      dead
        ? '“I kept waiting for a chance to put it right. That’s gone now.”'
        : '“We won’t be going out together again.”',
      v.peer,
      true,
    )
    change(l, 'Purpose', 15)
    delete l.vow
  }
}
function firstHand(c: Company, s: Soldier, u: Unit, field: Unit[], place: string) {
  const l = keep(c, s)
  const events = u.social?.events ?? []
  const active = (id: number) => field.some((v) => v.s.id === id && v !== u && !v.reserve)
  const acts = new Map<number, Act>()
  for (const e of events)
    if (Object.hasOwn(accounts, e.kind) && active(e.peer)) acts.set(e.peer, e.kind as Act)
  if (u.evacuatedBy != null && active(u.evacuatedBy)) acts.set(u.evacuatedBy, 'Carried out')
  for (const id of u.friendlyHits) if (active(id)) acts.set(id, 'Friendly fire')
  for (const [subject, act] of acts) {
    remember(c, s, { act, day: c.day, via: [s.id], subject, place, weight: 0 })
    judgeAct(c, s, subject, act, place)
  }
  const owed = l.vow
  if (owed && owed.day < c.day && active(owed.peer)) {
    const mate = field.find((v) => v.s.id === owed.peer)!
    const helped =
      mate.evacuatedBy === s.id ||
      mate.social?.events.some((e) => e.peer === s.id && e.kind === 'Cover held') ||
      events.some(
        (e) => e.peer === owed.peer && (e.kind === 'Gave aid' || e.kind === 'Steadied teammate'),
      )
    if (helped && !mate.friendlyHits.includes(s.id)) {
      const name = who(c, owed.peer)
      write(
        c,
        s,
        c.day,
        'Kept his word · ' + name,
        place + ' · “I can look him in the eye again.”',
        owed.peer,
        true,
      )
      ;(s.bonds ??= {})[owed.peer] = clamp((s.bonds[owed.peer] ?? 0) + 6)
      fulfil(c, s, c.day, 'Purpose', 40, 'Stood by ' + name + '.')
      delete l.vow
    }
  }
  const harmed = field.find(
    (v) =>
      v !== u &&
      !(u.feud?.outcome === 'Fired' && u.feud.peer === v.s.id) &&
      v.friendlyHits.includes(s.id) &&
      c.team.some((x) => x.id === v.s.id),
  )
  const benefactor = [...acts].find(
    ([id, act]) => (act === 'Received aid' || act === 'Carried out') && c.team.some((x) => x.id === id),
  )
  if (harmed && l.vow?.peer !== harmed.s.id) obligation(c, s, 'Make amends', harmed.s.id)
  else if (!l.vow && benefactor && benefactor[0] !== owed?.peer)
    obligation(c, s, 'Return the favour', benefactor[0])
}
function judgeAct(c: Company, s: Soldier, subject: number, act: Act, place: string) {
  const held = identityOf(s, c.seed).values
  const name = who(c, subject)
  const note = (title: string, line: string, weight: number) => {
    write(c, s, c.day, title + ' · ' + name, place + ' · “' + line + '”', subject)
    keepMemory(c, s, subject, c.day, 'Field act', line, weight)
  }
  if (held.includes('Courage') && (act === 'Cover held' || act === 'Carried out'))
    note('Judged by courage', 'He went forward. That still counts with me.', 3)
  if (held.includes('Courage') && act === 'Cover lost')
    note('Judged by courage', 'He left his cover. I will not forget that.', -3)
  if (held.includes('Fairness') && (act === 'Friendly fire' || act === 'Cover lost'))
    note('Judged by fairness', 'That was not a square thing to do.', -3)
  if (held.includes('Loyalty') && positive(act) && affinity(s, subject) >= 40)
    note('Judged by loyalty', 'He stood by the people who stood by him.', 2)
  if (held.includes('Craft') && act === 'Report confirmed')
    note('Judged by craft', 'The call was careful, and it proved right.', 2)
  if (held.includes('Fellowship') && positive(act))
    note('Judged by fellowship', 'He did not leave the rest of us to it.', 2)
  if (identityOf(s, c.seed).facets.Candor >= 66 && act === 'Friendly fire')
    note('Judged plainly', 'I saw whose round it was. I will say so.', -2)
  if (identityOf(s, c.seed).facets.Steadfastness >= 64 && act === 'Cover lost')
    note('Judged by steadiness', 'He left his place. I keep that.', -2)
}

// Settle only from the participant's own observations, once the roster and
// actual outcome are known. This never runs while stepping or viewing a replay.
export function livedThrough(c: Company, field: Unit[], rows: Result[]) {
  const r = c.reports[0],
    m = r.record.plan.mission
  for (const s of c.team) {
    const u = field.find((v) => v.s.id === s.id && !v.reserve)
    const l = keep(c, s)
    const morning = new Set(l.log)
    const loss = s.outlook?.traces.find((t) => t.kind === 'Grief' && t.day === c.day)
    if (loss) {
      change(l, 'Company', 26)
      change(l, 'Purpose', 22)
    }
    if (l.regular && field.some((v) => v.s.id === l.regular!.peer && (v.dead || v.lost))) {
      const id = l.regular.peer
      const line = field.some((v) => v.s.id === id && v.dead)
        ? 'Took the mug off his plate. Left the plate.'
        : 'I’ll have to go and see him. There’s a lot you miss between meals.'
      write(c, s, c.day, 'An empty chair · ' + who(c, id), '“' + line + '”', id, true)
      delete l.regular
    }
    unfinishedWork(c, s, field)
    inherit(c, s)
    if (!u || !u.social || !u.reflection) continue
    const raw = u.reflection
    if (raw.peak >= 55 || u.breakdowns || raw.pinned >= 3 || raw.alone) {
      write(c, s, c.day, 'After the fight', '“' + afterFight(s, c.seed, raw.peak, !!u.breakdowns) + '”')
      const lean = distressLean(s, c.seed)
      if (lean.company > 0) change(l, 'Company', 14)
      if (lean.company < 0 || lean.quiet) change(l, 'Quiet', 12)
      if (lean.mastery) change(l, 'Mastery', 10)
      if (lean.purpose) change(l, 'Purpose', 8)
      if (u.breakdowns) shiftFacet(s, c.seed, 'Warmth', -1)
      else if (raw.peak >= 70) shiftFacet(s, c.seed, 'Steadfastness', 1)
    }
    change(l, 'Quiet', Math.min(37, Math.round(raw.peak * 0.25 + raw.pinned + u.breakdowns * 11)))
    if (u.jams) change(l, 'Mastery', 25)
    if (raw.alone) change(l, 'Company', 15)
    if (r.outcome !== 'Secured') change(l, 'Purpose', 13)
    const used = raw.events.filter((e) => e.kind === 'Custom')
    if (l.custom && used.length) l.custom.uses++
    const aided =
      u.helped || u.evacuations || u.social.events.some((e) => e.kind === 'Steadied teammate')
    const protectedPeople =
      r.outcome === 'Secured' &&
      (m.rescue || ['Village defense', 'Evacuation', 'Convoy escort'].includes(m.task ?? ''))
    if (aided || protectedPeople) fulfil(c, s, c.day, 'Purpose', 42, m.name + ' · Got someone through.')
    if (!u.jams && u.shots >= 3) fulfil(c, s, c.day, 'Mastery', 22, m.name + ' · Trusted his equipment.')
    firstHand(c, s, u, field, m.name)
    const gun = c.stores.items.find((i) => i.id === u.s.equipment?.serial)
    const owner = gun?.formerOwners?.at(-1)
    if (gun && owner && u.shots >= 3 && !u.jams && !l.heirlooms?.includes(gun.id)) {
      ;(l.heirlooms ??= []).push(gun.id)
      const past = c.files[owner.id]?.life?.custom
      const carries = !l.custom && past && past.uses > 0 && !past.line.includes(s.id)
      if (carries) l.custom = { ...past, line: [...past.line, s.id], uses: 0 }
      const line = s.outlook?.traces.some((t) => t.kind === 'Grief' && t.peer === owner.id)
        ? 'I used to know him by the sound of it. Now that sound is mine.'
        : 'The finish has gone where he used to rest his thumb. Mine sits a little farther down.'
      write(
        c,
        s,
        c.day,
        'Carrying ' + owner.name + '’s weapon',
        gun.id +
          ' · Recovered at ' +
          owner.operation +
          '. “' +
          line +
          '”' +
          (carries ? ' Took up ' + past.kind + ' in his memory.' : ''),
        owner.id,
        true,
      )
      fulfil(c, s, c.day, 'Purpose', 25, 'Kept a fallen operator’s weapon in use.')
    }
    if (!l.custom) {
      const kind: Custom | undefined = u.jams
        ? 'Chalk mark'
        : aided
          ? 'Two taps'
          : u.breakdowns || raw.pinned >= 3 || raw.peak >= 76
            ? 'Count to four'
            : u.social.events.some((e) => e.kind === 'Report confirmed')
              ? 'Second bearing'
              : undefined
      if (kind) {
        l.custom = { kind, day: c.day, source: m.name, line: [s.id], uses: 0 }
        write(
          c,
          s,
          c.day,
          'Started ' + kind,
          m.name + ' · “' + customs[kind].origin + '”',
          undefined,
          true,
        )
      }
    }
    const row = rows.find((v) => v.id === s.id)
    if (row) {
      const notices = l.log.filter((e) => !morning.has(e))
      for (const e of notices) (row.notes ??= []).push(e.title + ' · ' + e.detail)
    }
  }
}

const privateTime: Record<Need, string[]> = {
  Company: [
    'Took my mug down to the mess. All the chairs were up on the tables.',
    'I caught myself laughing at my own joke before I got to the end. Could use an audience.',
    'Stayed near the door a while in case anyone came by.',
    'I was going to ask someone to deal. I put the cards back.',
    'Walked the yard twice hoping somebody would call me over.',
    'Sat where I could see the door. Nobody I wanted came through it.',
    'Started a letter and stopped when I realised I had nobody to read it to.',
    'I offered to help with the washing up. The cook said the others had already done it.',
    'I rehearsed a sentence I never got to say.',
    'Left the lamp on in case somebody came looking. Nobody did.',
    'I stood in the doorway of the mess until the talk moved on without me.',
    'Counted the empty chairs and told myself it was only the hour.',
  ],
  Quiet: [
    'I shut the door and listened to the rain in the gutter until I could hear each drop.',
    'Found a spot on the steps where nobody comes looking for you.',
    'Wrote two pages home. Folded the top one up and tore the other one into little pieces.',
    'I sat on the end of my bed and did absolutely nothing. It took some practice.',
    'Went through my pockets. Found an old ticket and spent the evening remembering the trip.',
    'There’s half an hour before the lamps go on when the whole yard is the colour of a photograph.',
    'I counted the nails in the beam above my bunk until the talk in the next room died down.',
    'Took my boots off and left them by the door so I would hear nobody coming.',
    'Watched the stove settle. The last coal made a small sound and then the room was mine.',
    'I walked to the fence and back without meeting anyone. That was the whole of the evening.',
    'I folded the same shirt twice so my hands would have a job.',
    'Sat with the door shut and listened until my own breathing slowed.',
    'Wrote one true sentence and put the paper away.',
    'I let the rain finish before I went back in.',
  ],
  Mastery: [
    'Put everything away in the dark. Then I found it all again by touch.',
    'I emptied the bag on a blanket. You’d be surprised what ends up in the seams.',
    'Went back to the very first drill I was taught. I could hear the old man correcting me.',
    'Took the loose stitch out of my sling and did it again. It sits flat now.',
    'Copied out the instructions in my own words. They’re a lot shorter now.',
    'Worked through the checks backwards. That’s how I found the one I’d been skipping.',
    'Stripped the action on a cloth and named every part before I put it back.',
    'Timed myself on a magazine change until the motion stopped feeling borrowed.',
    'Drew the stoppage on a scrap of paper so I would see it sooner next time.',
    'Sharpened the knife until the edge caught the lamp. Then I put it away.',
    'Laid the kit out in the order I would need it if the lights went.',
    'Practised the stoppage until the click stopped sounding like a verdict.',
    'Rewound a dressing the way they taught us, then did it again slower.',
    'I checked the sights against a nail in the wall until the picture sat still.',
  ],
  Purpose: [
    'I’ve made a list of jobs that would be worth coming here for. Keeping it folded up in my pocket.',
    'Read the district news all the way to the births and marriages. People still do both here.',
    'I tried to think of something that’ll still be here after we leave.',
    'I used to know what to say when people asked me why I signed on.',
    'I’m keeping a tally of the days when we leave something standing.',
    'Mended a strap for a man who had not asked. Left it on his bunk.',
    'Wrote down the names of the places we held, so the day would not vanish.',
    'Walked the stores and put back what somebody had left in the wrong bin.',
    'I asked myself who would notice if I did the job properly. Then I did it anyway.',
    'Copied the duty roster so the next man would not have to guess.',
    'Sat with a man on the ward until he fell asleep. That was the job.',
    'I put the map back where the others would find it in the dark.',
    'Wrote the names of the living first. Then the rest.',
  ],
}
const breaking: Record<Need, string[]> = {
  Company: [
    'I spent all day trying to get someone to notice I wasn’t speaking.',
    'I kept a seat free and nobody took it.',
    'If I go another night like this I will start talking to the stove.',
    'I can hear them laughing through the wall. I am not in it.',
    'Somebody has to notice. I am tired of being the one who waits.',
  ],
  Quiet: [
    'If one more man asks whether I’m all right I’ll give him the whole answer.',
    'There is nowhere left in this hut where a man can hear himself think.',
    'I need one hour with the door shut or I will say something I cannot take back.',
    'Every kindness today has felt like another question.',
    'I am holding the day in my teeth. Do not ask me to smile.',
  ],
  Mastery: [
    'I’m going to do the checks again. I don’t trust myself to have done them.',
    'My hands know the drill. My head keeps asking if I skipped a step.',
    'I would rather strip the rifle again than admit I am no longer sure of it.',
    'If the kit fails me I have nothing left to trust.',
    'I keep finding a fault that was not there yesterday.',
  ],
  Purpose: [
    'I used to be able to look at the pay book and tell you why I was here.',
    'The work still gets done. I cannot tell you what it is for.',
    'If this is all the day amounts to, I want somebody to say so plainly.',
    'I signed on for a reason. I cannot find it in this room.',
    'Tell me the work mattered. I need to hear it from somebody else.',
  ],
}
function afterFight(s: Soldier, seed: number, peak: number, broke: boolean) {
  const id = identityOf(s, seed)
  if (broke) return 'I came apart out there. I would rather the others heard it from me.'
  if (id.values.includes('Privacy')) return 'I kept the worst of it to myself. It is still here.'
  if (id.facets.Warmth >= 64) return 'I wanted someone to ask how it went. Nobody did, so I sat with it.'
  if (id.values.includes('Courage') && peak >= 70)
    return 'I went forward. I am still asking myself whether that was enough.'
  if (id.values.includes('Fairness')) return 'I keep going over who was left exposed and who was not.'
  if (id.values.includes('Craft')) return 'I went back over the kit. The kit was not the trouble.'
  if (id.values.includes('Loyalty')) return 'I counted heads on the way back and kept counting after.'
  if (id.likes.includes('quiet evenings') || id.likes.includes('rain'))
    return 'I need the room quiet before I can put the day down.'
  if (id.habits?.includes('pipe smoke') || id.habits?.includes('woodsmoke'))
    return 'I went outside until the smoke gave me something else to watch.'
  if (id.habits?.includes('fishing') || id.habits?.includes('birds'))
    return 'I kept looking for still water. There was none, so I sat with the noise.'
  if (id.facets.Candor >= 64) return 'It went badly. I would rather say that than dress it up.'
  if (id.facets.Pride >= 64) return 'I keep asking whether they saw me hesitate.'
  if (peak >= 80) return 'I can still hear it. The yard is too ordinary for what just happened.'
  return 'The fight is over. My hands have not been told yet.'
}
function strongestWant(c: Company, s: Soldier, l: Life) {
  const score = (k: Need) => l.wants[k] + needBias(s, k, c.seed) * 3
  return needs.reduce((a, b) => (score(b) > score(a) ? b : a))
}
function desire(s: Soldier, l: Life, k: Need) {
  const interest = l.unfinished?.[0]?.need === k ? 20 : project(s).steps[l.step] === k ? 15 : 0
  return l.wants[k] + interest + (l.habit === k ? 7 : 0)
}
function habit(c: Company, s: Soldier, k: Need, day: number) {
  const l = keep(c, s)
  l.runs = l.habit === k ? l.runs + 1 : 1
  l.habit = k
  if (l.runs === 3) {
    l.rates[k] = Math.min(15, l.rates[k] + 1)
    write(
      c,
      s,
      day,
      'A habit · ' + k,
      'Three evenings spent the same way. He now feels the lack of it sooner.',
      undefined,
      true,
    )
  }
}
// Small favours are private, not meetings. A soldier may leave something
// behind for someone who has no time to sit down with him.
function kindness(c: Company, s: Soldier, day: number, helped: Set<number>) {
  const l = keep(c, s)
  const candidates = c.team.flatMap((v) => {
    if (
      v === s ||
      helped.has(v.id) ||
      reputation(s, v.id) < 35 ||
      l.log.some((e) => e.peer === v.id && e.day >= day - 4 && e.title === 'A small favour')
    )
      return []
    const motive = v.outlook?.traces.find((t) => t.kind === 'Grief' && day - t.day <= 4)
      ? 'grief'
      : v.days
        ? 'ward'
        : (v.sleep?.debt ?? 0) >= 2
          ? 'tired'
          : v.outlook?.traces.some((t) => t.kind === 'Weapon doubt')
            ? 'bench'
            : v.ops < s.ops
              ? 'new'
              : keep(c, v).wants.Company >= 50
                ? 'alone'
                : undefined
    if (!motive) return []
    const score =
      (v.outlook?.strain ?? 0) +
      affinity(s, v.id) / 2 +
      (identityOf(s, c.seed).facets.Warmth - 50) * 0.2 +
      (l.vow?.peer === v.id ? 30 : 0) +
      (v.days ? 20 : 0)
    return [{ v, motive, score }] as const
  })
  const chosen = candidates.sort((a, b) => b.score - a.score || a.v.id - b.v.id)[0]
  if (!chosen) return false
  const { v, motive } = chosen
  const [left, found] = {
    grief: [
      'I left a stamp and a clean envelope. I wish I could do the writing too.',
      'Somebody remembered how hard it is to find a stamp out here.',
    ],
    ward: [
      'I put his boots where he can reach them without getting up.',
      'I found my boots polished and the laces opened out for me.',
    ],
    tired: [
      'I oiled the hinge on his door. He’ll never know how many times it used to wake him.',
      'Slept through somebody coming in for a change.',
    ],
    bench: [
      'I cleared the long bench and left the good lamp out for him.',
      'Somebody saved me a place by the lamp. I could see what I was doing.',
    ],
    new: [
      'I left him a sketch of the yard. Took me a week to find the washroom.',
      'He even marked the tap that runs hot.',
    ],
    alone: [
      'I left him a note about our card school. I hope he comes.',
      'There was an invitation under my mug this morning. I kept it.',
    ],
  }[motive]
  helped.add(v.id)
  fulfil(c, s, day, 'Purpose', 36, 'Did something for ' + last(v) + '.')
  change(keep(c, v), 'Company', -10)
  ;(v.bonds ??= {})[s.id] = clamp((v.bonds[s.id] ?? 0) + 2)
  write(c, s, day, 'A small favour', 'For ' + last(v) + ' · “' + left + '”', v.id)
  write(c, v, day, 'From ' + last(s), '“' + found + '”', s.id)
  return true
}
function pursue(c: Company, s: Soldier, day: number, helped: Set<number>) {
  const l = keep(c, s)
  const strain = s.outlook?.strain ?? 0
  const lean = distressLean(s, c.seed)
  const pull = (k: Need) =>
    desire(s, l, k) +
    needBias(s, k, c.seed) * 4 +
    (strain >= 20 && k === 'Quiet' ? lean.quiet * 8 : 0) +
    (strain >= 20 && k === 'Company' ? lean.company * 8 : 0) +
    (strain >= 20 && k === 'Mastery' ? lean.mastery * 6 : 0)
  const choices = needs.slice().sort((a, b) => pull(b) - pull(a))
  if (choices[0] === 'Company') {
    const pool = privateTime.Company
    write(c, s, day, 'Nobody free', '“' + freshLine(l, pool, day + s.id) + '”')
    choices.shift()
  }
  const k = choices[0]
  const pool = privateTime[k]
  const text = freshLine(l, pool, day + s.id * 7)
  habit(c, s, k, day)
  const title =
    k === 'Quiet' ? 'A quiet place' : k === 'Mastery' ? 'At the bench' : 'Looking for a reason'
  if (k === 'Purpose') {
    if (kindness(c, s, day, helped)) return
    // Reflection can take the edge off but does not count as actually helping.
    change(l, k, -22)
  } else fulfil(c, s, day, k, 36, title + '.')
  if (s.outlook?.strain && ((k === 'Quiet' && lean.quiet) || (k === 'Mastery' && lean.mastery))) {
    const before = s.outlook.strain
    s.outlook.strain = Math.max(0, before - 3)
    if (before !== s.outlook.strain)
      write(c, s, day, 'Put the day down', 'Strain ' + before + ' → ' + s.outlook.strain + '.')
  }
  write(c, s, day, title, '“' + text + '”')
}
function pressure(c: Company, s: Soldier, day: number) {
  const l = keep(c, s),
    want = strongestWant(c, s, l)
  const previous = l.focus
  if (l.wants[want] >= 60) {
    l.streak = previous === want ? l.streak + 1 : 1
    l.focus = want
    if (previous !== want) write(c, s, day, 'Preoccupied · ' + want, wantsText[want])
    if (l.streak >= 3 && l.wants[want] >= 82) {
      const state = (s.outlook ??= { strain: 0, traces: [] })
      const before = state.strain
      state.strain = clamp(before + 7)
      l.breaks++
      l.streak = 0
      write(
        c,
        s,
        day,
        'At the limit · ' + want,
        '“' +
          breaking[want][(s.id + day) % breaking[want].length] +
          '” Strain ' +
          before +
          ' → ' +
          state.strain +
          '.',
        undefined,
        true,
      )
    }
  } else if (previous && l.wants[previous] < 55) {
    delete l.focus
    l.streak = 0
    write(c, s, day, 'Room to think', previous + ' has stopped weighing on his decisions.')
  }
}
export function evenings(
  c: Company,
  deployed: number[],
  resting: Set<number>,
  busy: Set<number>,
  ward: Set<number>,
  groups = true,
) {
  const day = c.day - 1
  const roster = c.team.filter((s) => c.files[s.id]?.life?.lastDay !== day).sort((a, b) => a.id - b.id)
  const taken = new Set<number>()
  const helped = new Set<number>()
  for (const e of c.encounters ?? []) {
    if (e.arranged ? e.day === day : e.day === c.day) {
      taken.add(e.a)
      taken.add(e.b)
    }
  }
  for (const s of roster) {
    const l = keep(c, s)
    l.lastDay = day
    if (
      l.regular &&
      day - l.regular.last >= 12 &&
      !c.captives?.some((v) => v.soldier.id === l.regular!.peer)
    ) {
      write(
        c,
        s,
        day,
        'Drifted apart',
        '“We still say hello. I couldn’t tell you when we last ate together.”',
        l.regular.peer,
      )
      delete l.regular
    }
    l.tales = l.tales.filter((t) => day - t.day < 12)
    if (l.impressions) l.impressions = l.impressions.filter((row) => day - row.day < 14)
    for (const k of needs) change(l, k, l.rates[k])
    if ((s.outlook?.strain ?? 0) >= 35) change(l, 'Quiet', 3)
    if (taken.has(s.id)) change(l, 'Company', -14)
    if (resting.has(s.id)) {
      fulfil(c, s, day, 'Quiet', 50, 'A full day to himself.')
      taken.add(s.id)
    } else if (busy.has(s.id)) {
      fulfil(c, s, day, 'Mastery', 28, 'A day in training.')
      taken.add(s.id)
    } else if (ward.has(s.id) || s.days) {
      change(l, 'Company', 9)
      change(l, 'Quiet', -12)
    } else if (deployed.includes(s.id)) {
      change(l, 'Company', -5)
      change(l, 'Quiet', 7)
    }
  }
  // Choose all pairings from one snapshot. Both parties have to prefer a visit
  // to spending the evening alone. Tied bids resolve by permanent service number.
  const bids: { a: Soldier; b: Soldier; score: number; visit: boolean }[] = []
  const free = roster.filter((s) => !taken.has(s.id))
  for (const [i, a] of free.entries())
    for (const b of free.slice(i + 1)) {
      const patient = (s: Soldier) => ward.has(s.id) || !!s.days
      if (patient(a) && patient(b)) continue
      const wantsVisit = (s: Soldier, v: Soldier) => {
        const l = keep(c, s)
        if (reputation(s, v.id) < 35 || (s.history?.resentment[v.id] ?? 0) >= 25) return -100
        const friends =
          affinity(s, v.id) * 0.22 + (s.partner === v.id ? 10 : 0) + (l.vow?.peer === v.id ? 14 : 0)
        const recent = l.log.some(
          (e) => e.peer === v.id && e.day >= day - 2 && e.title.startsWith('After supper'),
        )
        const wanting = Math.max(
          desire(s, l, 'Company'),
          patient(v) || (l.custom?.uses && !keep(c, v).custom) ? desire(s, l, 'Purpose') : 0,
        )
        const self = identityOf(s, c.seed)
        const strain = s.outlook?.strain ?? 0
        const lean = distressLean(s, c.seed)
        return (
          wanting +
          (groups ? socialPull(c, s, v) : 0) +
          friends +
          compatibility(s, v, c.seed) * 0.18 +
          hearsayPull(l.impressions, v.id, self) * 0.35 +
          keepsakePull(l.keepsakes, v.id) * 0.35 +
          (self.facets.Warmth - 50) * 0.04 +
          (strain >= 20 ? lean.company * Math.min(12, Math.round(strain / 4)) : 0) +
          (reputation(s, v.id) - 50) * 0.24 -
          (recent ? 25 : 0) -
          Math.max(22, desire(s, l, 'Quiet') * 0.85, desire(s, l, 'Mastery') * 0.8)
        )
      }
      const x = wantsVisit(a, b),
        y = wantsVisit(b, a)
      if (Math.min(x, y) >= -4 && x + y > 0)
        bids.push({ a, b, score: x + y, visit: patient(a) || patient(b) })
    }
  const tables = new Map<number, Soldier>()
  for (const { a, b, visit } of bids.sort((a, b) => b.score - a.score)) {
    if (taken.has(a.id) || taken.has(b.id)) continue
    if (!visit) {
      tables.set(a.id, b)
      tables.set(b.id, a)
    }
    shareTable(c, a, b, day, groups)
    for (const [s, v] of [
      [a, b],
      [b, a],
    ]) {
      taken.add(s.id)
      habit(c, s, 'Company', day)
      ;(s.bonds ??= {})[v.id] = clamp((s.bonds[v.id] ?? 0) + 2)
      if (visit && (ward.has(v.id) || v.days)) {
        fulfil(c, s, day, 'Purpose', 30, 'Kept ' + last(v) + ' company on medical leave.')
        write(
          c,
          s,
          day,
          'A visit to the ward',
          '“I brought ' +
            last(v) +
            ' my supper and ate his. He said it was the first hot meal he’d had.”',
          v.id,
        )
      }
    }
  }
  if (groups)
    for (const [id, b] of tables) {
      if (id > b.id) continue
      const a = tables.get(b.id)!
      const guest = thirdChair(
        c,
        a,
        b,
        free.filter((v) => !taken.has(v.id) && !ward.has(v.id) && !v.days),
        day,
      )
      if (!guest) continue
      taken.add(guest.id)
      habit(c, guest, 'Company', day)
      fulfil(c, guest, day, 'Company', 28, 'Joined ' + last(a) + ' and ' + last(b) + ' at supper.')
    }
  for (const s of roster) {
    if (!taken.has(s.id) && !ward.has(s.id) && !s.days) {
      const r = keep(c, s).regular
      const other = r && tables.get(r.peer)
      if (other) leftOut(c, s, tables.get(other.id)!, other, day, groups)
      pursue(c, s, day, helped)
    }
  }
  if (groups && roster.length) nightfall(c, day)
  for (const s of roster) pressure(c, s, day)
}

// Never expose the company archive (or an absent colleague's current state)
// to a field decision. The names and opinions are frozen at briefing time.
export function leaveBase(c: Company, s: Soldier, team: Soldier[]): Soldier {
  const identity = identityOf(s, c.seed)
  const drafted = { ...s, identity }
  const l = c.files[s.id]?.life
  if (!l) return drafted
  const present = (id: number) => team.some((v) => v.id === id)
  const stories = l.tales
    .filter((t) => !direct(s, t) && present(t.subject) && c.day - t.day <= 12)
    .map((t) => ({
      id: t.subject,
      day: t.day,
      weight: t.weight,
      via: lineage(c, t.via),
      name: who(c, t.subject),
    }))
  const hearsay = (l.impressions ?? [])
    .filter((row) => row.via.length > 1 && present(row.peer) && c.day - row.day <= 14)
    .map((row) => ({
      id: row.peer,
      facet: row.facet,
      high: row.high,
      via: lineage(c, row.via),
      name: who(c, row.peer),
    }))
  const vow = l.vow && present(l.vow.peer) ? { ...l.vow, name: who(c, l.vow.peer) } : undefined
  const practice = l.custom
  if (!practice && !stories.length && !hearsay.length && !vow && !l.focus) return drafted
  const intentions: import('./convictions').Intentions = {
    ...(l.focus ? { need: l.focus, intensity: l.wants[l.focus] } : {}),
    ...(vow ? { vow } : {}),
    ...(practice
      ? { custom: { kind: practice.kind, day: practice.day, via: lineage(c, practice.line) } }
      : {}),
    ...(stories.length ? { stories } : {}),
    ...(hearsay.length ? { hearsay } : {}),
  }
  return { ...drafted, intentions }
}
