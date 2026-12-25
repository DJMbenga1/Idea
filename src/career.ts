import { fieldLetter } from './fieldLetters'
import type { Habit } from './impressions'
import { disposition, type Exchange } from './social'
import { ensureIdentity } from './identity'
import type { Growth } from './growth'
import {
  cash,
  clamp,
  last,
  random,
  soldier,
  temperaments,
  weapons,
  type Soldier,
  type Faction,
  type Temperament,
} from './model'
import {
  adjust,
  biography,
  issueSkills,
  labelOf,
  paths,
  rating,
  type Specialty,
  type Attribute,
} from './attributes'
import type { Company, Report, Result } from './campaign'
import type { Battle, Outcome, Unit } from './sim'

export const ranks = ['Operator', 'Corporal', 'Sergeant', 'Staff sergeant', 'Warrant officer']
export const thresholds = [0, 3, 10, 25, 50]
export const medals = {
  'Field Service': 'Completed ten deployments with the company.',
  'Veteran’s Star': 'Completed fifty deployments with the company.',
  Lifesaver: 'Evacuated a casualty from the field.',
  'Distinguished Service': 'Earned a rating of 9.0 or more on a successful contract.',
  'Cross of Merit': 'Treated another person while wounded on the same operation.',
  'Command Citation': 'Led the initial detail on five victories.',
  'Shoulder to Shoulder': 'Completed three support exchanges on a single deployment.',
}
export type Medal = keyof typeof medals
export type Category =
  | 'Service'
  | 'Promotion'
  | 'Training'
  | 'Decoration'
  | 'Medical'
  | 'Character'
  | 'Relationship'
  | 'Contract'
export type Entry = {
  peer?: number
  day: number
  kind: Category
  title: string
  detail: string
  skill?: Attribute
  delta?: number
}
export interface Tour {
  reflection?: import('./outlook').Reflection
  lessons?: import('./drills').Lesson[]
  practice?: { drill: import('./drills').Drill; points: number; mentor?: number }[]
  review?: import('./debrief').Review
  exchanges?: Exchange[]
  day: number
  number: number
  name: string
  map: number
  client: Faction
  outcome: Outcome
  status: string
  grade: number
  shots: number
  hits: number
  kills: number
  gun: number
  led: boolean
  peers: number[]
  notes: string[]
  // Historical reports do not contain these fields.
  field?: {
    seconds: number
    metres: number
    aid: number
    evacs: number
    support: number
    wounds: number
    hold: number
    breaks: number
    jams: number
  }
}
export type Nature = {
  professionalism: number
  loyalty: number
  ambition: number
  proneness: number
  potential: number
  coping: number
}
export interface File {
  mind?: import('./nature').Mind
  dissent?: import('./mutiny').Dissent
  loyalties?: import('./loyalties').Loyalties
  life?: import('./lives').Life
  elite?: Specialty
  nights?: import('./nights').Night[]
  mornings?: { count: number; tired: number; lost: number }
  school?: import('./school').School
  repetitions?: Partial<Record<Habit, number>>
  coached?: boolean
  emphasis?: Habit
  growth?: Growth
  request?: import('./conversations').Request
  lastTalk?: number
  joined?: number
  serviceYears: number
  grade: number
  track: Specialty
  qualifications: Specialty[]
  traits: Nature
  tours: Tour[]
  events: Entry[]
  ribbons: Medal[]
  scars: { day: number; location: string; penalty?: Attribute }[]
  injuries?: import('./wounds').InjuryRecord[]
  progress: Partial<Record<Attribute, number>>
  contract: {
    base: number
    due: number
    counter?: number
    suspended?: boolean
    until: number
    message?: string
  }
}
export function everyone(c: Company) {
  return [
    ...c.team,
    ...(c.captives ?? []).map((v) => v.soldier),
    ...c.fallen,
    ...(c.retired ?? []),
    ...(c.deserted ?? []),
    ...c.pool,
  ]
}
export function memberById(c: Company, id: number) {
  return everyone(c).find((v) => v.id === id)
}
export function entry(f: File, day: number, kind: Category, title: string, detail: string) {
  const row: Entry = { day, kind, title, detail }
  f.events.push(row)
  return row
}
export function relationship(f: File, day: number, peer: number, title: string, detail: string) {
  entry(f, day, 'Relationship', title, detail).peer = peer
}
export function hasRelationship(f: File, peer: Soldier) {
  // Before renaming was available, entries identified a peer by their original full name.
  let original: string | undefined
  return f.events.some((e) => {
    if (e.kind !== 'Relationship') return false
    if (e.peer != null) return e.peer === peer.id
    original ??= soldier(peer.id).name
    return e.title.endsWith(' ' + original)
  })
}
function initCharacter(c: Company, s: Soldier, f: File) {
  s.character ??= disposition(s, c.seed)
  f.growth ??= { initial: { ...s.character }, practice: {}, sessions: {} }
  ensureIdentity(s, c.seed)
}
export function register(c: Company, s: Soldier) {
  if (c.files[s.id]) return c.files[s.id]
  issueSkills(s)
  const roll = random(Math.imul(s.id + 1, 173291) ^ c.seed ^ 0x29c38)
  const trait = () => Math.floor(roll() * 16) + 4
  const bg = biography(s)
  const f: File = {
    serviceYears: bg.years,
    grade: 0,
    track: bg.specialty,
    qualifications: [],
    traits: {
      professionalism: trait(),
      loyalty: trait(),
      ambition: trait(),
      proneness: trait(),
      potential: trait(),
      coping: trait(),
    },
    tours: [],
    events: [],
    ribbons: [],
    scars: [],
    injuries: [],
    progress: {},
    contract: { base: s.pay, due: 5, until: 0 },
  }
  initCharacter(c, s, f)
  c.files[s.id] = f
  return f
}
export function enlist(c: Company, s: Soldier) {
  const f = register(c, s)
  f.joined = c.day
  f.contract = { base: s.pay, due: 5, until: 0 }
  entry(
    f,
    c.day,
    'Service',
    s.id < 2 ? 'Founded the company' : 'Signed with the company',
    s.origin + ' · ' + cash(s.pay) + ' a day · ' + biography(s).posting,
  )
}
function fromReport(r: Report, row: Result, number: number): Tour {
  const { mission: m, team } = r.record.plan
  const soldier = team.find((v) => v.id === row.id)
  return {
    day: r.day,
    number,
    name: m.name,
    map: m.map,
    client: m.client,
    outcome: r.outcome,
    status: row.status,
    grade: Math.round(row.rating * 10) / 10,
    shots: row.shots,
    hits: row.hits,
    kills: row.kills,
    gun: soldier?.gun ?? 0,
    led: team[0]?.id === row.id,
    peers: r.results.filter((v) => v.id !== row.id && v.rating > 0).map((v) => v.id),
    notes: [...(row.notes ?? []), ...(row.improvement ? ['+1 ' + row.improvement] : [])],
  }
}
// Retain the company totals even when some older details have aged out.
// Do not invent missing contracts or apply the outcomes a second time.
export function restoreCareers(c: Company) {
  c.files ??= {}
  const missing: Soldier[] = []
  for (const s of everyone(c)) {
    const f = c.files[s.id]
    if (!f) missing.push(s)
    else {
      if (!f.growth) initCharacter(c, s, f)
      else ensureIdentity(s, c.seed)
      f.injuries ??= []
    }
  }
  if (!missing.length) return c
  const reports = [...c.reports]
  if (c.lifeline && !reports.some((r) => r.day === c.lifeline!.day)) reports.push(c.lifeline)
  reports.sort((a, b) => a.day - b.day)
  for (const s of missing) {
    const f = register(c, s)
    if (c.pool.includes(s)) continue
    const rows = reports.flatMap((r) => {
      const v = r.results.find((p) => p.id === s.id && p.rating > 0)
      return v ? [fromReport(r, v, 0)] : []
    })
    let number = s.ops
    for (let i = rows.length - 1; i >= 0; i--) {
      if (
        i < rows.length - 1 &&
        rows[i].day + 1 < rows[i + 1].day &&
        c.lifeline?.day === rows[i].day &&
        number > i + 1
      )
        number = 0
      rows[i].number = number > 0 ? number-- : 0
    }
    f.tours = rows
    f.contract.due = s.ops + 5
    if (s.id < 2) f.joined = 1
    else {
      const signed = c.ledger.find((t) => t.text === 'Signed ' + s.name)
      if (signed) f.joined = signed.day
    }
    if (f.joined)
      entry(
        f,
        f.joined,
        'Service',
        s.id < 2 ? 'Founded the company' : 'Signed with the company',
        biography(s).posting,
      )
    entry(
      f,
      c.day,
      'Service',
      'Previous service transferred',
      rows.length + ' of ' + s.ops + ' deployment reports recovered. Earlier totals retained.',
    )
  }
  return c
}

export function trainingLimit(f: File | undefined, k: Attribute) {
  return Math.max(1, 20 - (f?.scars.filter((v) => v.penalty === k).length ?? 0))
}
export function suspended(f: File, day: number) {
  return !!f.contract.suspended && f.contract.until > day
}
export function changeFocus(s: Soldier, f: File, next: Attribute) {
  if (s.focus === next) return
  f.progress[s.focus] = s.progress
  s.focus = next
  s.progress = f.progress[next] ?? 0
  if (rating(s, next) >= trainingLimit(f, next)) s.training = false
}
export function nominate(c: Company, id: number, duty?: 'medic' | 'demolition') {
  const v = c.team.find((p) => p.id === id)
  if (!v || c.battle) return
  if (!duty) {
    c.leader = id
    entry(c.files[id], c.day, 'Service', 'Appointed squad leader', 'Selected to lead new deployments.')
    return
  }
  const assign = !v[duty]
  v.medic = assign && duty === 'medic'
  v.demolition = assign && duty === 'demolition'
  entry(
    c.files[id],
    c.day,
    'Service',
    (assign ? 'Assigned to ' : 'Stood down from ') + duty + ' duty',
    !assign
      ? 'Returned to weapon duties. Equipment unchanged.'
      : v.medic
        ? 'Issue dressings and a trauma bag in Stores.'
        : 'Issue breach charges in Stores.',
  )
}
export function trainAs(c: Company, id: number, path: Specialty) {
  const s = c.team.find((v) => v.id === id)
  if (!s || c.battle || !Object.hasOwn(paths, path)) return
  const f = c.files[id]
  if (path !== f.track) {
    f.track = path
    entry(
      f,
      c.day,
      'Training',
      'Transferred to ' + path.toLowerCase() + ' training',
      paths[path].map(labelOf).join(' and '),
    )
  }
  const [a, b] = paths[path]
  changeFocus(s, f, rating(s, a) <= rating(s, b) ? a : b)
}
export function gain(s: Soldier, points: number, f?: File, day = 1) {
  const k = s.focus
  const n = rating(s, k)
  if (n >= trainingLimit(f, k)) {
    s.training = false
    return
  }
  // High grades take longer. Age, natural ceiling and study habits shape the rate.
  if (f) {
    const specialist = paths[f.track].some((v) => v === k)
    const factor =
      1.02 +
      (f.traits.professionalism - 4) * 0.016 +
      (specialist ? 0.1 : (rating(s, 'Adaptability') - 10) * 0.012) -
      Math.max(0, n - 13 - f.traits.potential * 0.23) * 0.12 -
      Math.max(0, s.age - 38) * 0.009
    points = Math.max(1, Math.round(points * clamp(factor, n <= 15 && s.age <= 38 ? 1 : 0.34, 1.32)))
  }
  s.progress += points
  if (s.progress < 100) return
  const after = adjust(s, k, 1)
  s.progress -= 100
  if (after === trainingLimit(f, k)) {
    s.progress = 0
    s.training = false
  }
  if (f) {
    const e = entry(f, day, 'Training', labelOf(k) + ' improved', n + ' → ' + after + ' / 20')
    e.skill = k
    e.delta = 1
  }
  return k
}
export function qualify(s: Soldier, f: File, day: number) {
  const path = f.track
  if (f.qualifications.includes(path) || s.ops < 3 || paths[path].some((k) => rating(s, k) < 14)) return
  f.qualifications.push(path)
  const [first, second] = paths[path]
  const k = rating(s, first) < trainingLimit(f, first) ? first : second
  const gain = rating(s, k) < trainingLimit(f, k)
  const e = entry(
    f,
    day,
    'Training',
    path + ' qualified',
    'Field assessment passed.' + (gain ? ' +1 ' + labelOf(k) + '.' : ''),
  )
  if (gain) {
    adjust(s, k, 1)
    e.skill = k
    e.delta = 1
    if (s.focus === k && rating(s, k) === trainingLimit(f, k)) {
      s.training = false
      s.progress = 0
    }
  }
  return path
}
export function promotion(s: Soldier, f: File) {
  const next = f.grade + 1
  if (!ranks[next]) return 'Highest rank held'
  if (s.ops < thresholds[next]) return thresholds[next] + ' deployments required'
  if (next > 1 && !f.qualifications.length) return 'Earn one qualification'
  if (next > 2 && s.stats.Leadership < 12) return 'Leadership 12 required'
  if (s.days) return 'Waiting for medical clearance'
  return ''
}
export function promote(c: Company, id: number) {
  const s = c.team.find((v) => v.id === id),
    f = c.files[id]
  if (!s || !f || c.battle || promotion(s, f)) return
  f.grade++
  s.morale = clamp(s.morale + 8)
  f.contract.due = Math.min(f.contract.due, s.ops)
  entry(
    f,
    c.day,
    'Promotion',
    'Promoted to ' + ranks[f.grade],
    s.ops + ' deployments · Pay review opened.',
  )
}
export const eliteTours = 6
export const eliteCoaching = 8
export function eliteRequirement(s: Soldier, f: File) {
  if (f.elite) return 'Elite ' + f.elite
  if (s.days) return 'Awaiting medical clearance'
  if (!f.grade && s.ops >= thresholds[1]) return 'Promote to Corporal'
  if (!f.qualifications.length && s.ops >= 3) return 'Earn a qualification'
  if (s.ops < eliteTours) return s.ops + '/' + eliteTours + ' deployments'
  return ''
}

export function designateElite(c: Company, id: number, specialty: Specialty) {
  const s = c.team.find((v) => v.id === id)
  const f = c.files[id]
  if (!s || !f || c.battle || eliteRequirement(s, f) || !f.qualifications.includes(specialty)) return
  f.elite = specialty
  entry(f, c.day, 'Promotion', 'Elite ' + specialty, fieldLetter(s, 2))
  for (const k of paths[specialty]) {
    if (rating(s, k) >= trainingLimit(f, k)) continue
    const n = adjust(s, k, 1)
    const e = entry(f, c.day, 'Training', labelOf(k) + ' +1', 'Elite ' + specialty + ' · ' + n + '/20')
    e.skill = k
    e.delta = 1
    if (s.focus === k && n >= trainingLimit(f, k)) {
      s.training = false
      s.progress = 0
    }
  }
}

export function asking(s: Soldier, f: File, candidate: boolean) {
  if (f.contract.counter != null) return f.contract.counter
  if (candidate) return f.contract.base
  const target = f.contract.base + f.grade * 10 + Math.floor(s.ops / 5) * 5 + f.qualifications.length * 5
  return Math.max(s.pay + 5, target + 5 * Math.floor(f.traits.ambition / 10))
}
export function negotiate(c: Company, id: number, amount: number) {
  const s = [...c.team, ...c.pool].find((p) => p.id === id)
  if (!s || c.battle || !Number.isInteger(amount) || amount % 5 || amount < 5) return
  const f = c.files[id],
    terms = f.contract,
    candidate = c.pool.includes(s)
  if (candidate && terms.base > 150 && c.rep < 30) return
  const want = asking(s, f, candidate)
  if (c.day < terms.until || (!candidate && (s.ops < terms.due || amount < s.pay)) || amount > want + 25)
    return
  delete terms.suspended
  const tolerance =
    Math.max(0, Math.floor((f.traits.loyalty + Math.floor(s.morale / 10) - f.traits.ambition) / 7)) * 5
  const floor = terms.counter ?? Math.max(candidate ? terms.base - 15 : s.pay, want - tolerance)
  if (amount < floor) {
    if (terms.counter != null) {
      terms.until = c.day + 3
      terms.suspended = true
      delete terms.counter
      if (!candidate) {
        s.morale = clamp(s.morale - 6)
        entry(
          f,
          c.day,
          'Contract',
          'Pay talks suspended',
          'Both offers were declined. Morale fell by 6.',
        )
      }
      terms.message = 'Second offer declined. Talks suspended for three days.'
    } else {
      terms.counter = floor
      terms.message = 'Declined. Final counteroffer is ' + cash(floor) + ' per day.'
    }
    return
  }
  const before = s.pay
  s.pay = amount
  terms.due = s.ops + 5
  terms.until = c.day + (candidate ? 4 : 0)
  delete terms.counter
  terms.message = 'Agreed at ' + cash(amount) + ' a day.'
  if (!candidate) {
    s.morale = clamp(s.morale + 5)
    entry(
      f,
      c.day,
      'Contract',
      'Pay agreement',
      cash(before) + ' → ' + cash(amount) + ' a day. Next review at ' + terms.due + ' deployments.',
    )
  }
}
export function anniversary(c: Company, s: Soldier) {
  const f = c.files[s.id]
  if (!f) return
  // The original campaign stores whole years. Birth dates are assigned
  // deterministically, excluding leap day.
  const today = new Date(Date.UTC(1986, 2, 13 + c.day))
  const birth = new Date(Date.UTC(1985, 0, 1 + ((s.id * 157 + 66) % 365)))
  if (today.getUTCMonth() !== birth.getUTCMonth() || today.getUTCDate() !== birth.getUTCDate()) return
  s.age++
  const k: Attribute = s.age >= 37 ? (s.age % 2 ? 'Agility' : 'Recovery') : 'Decisions'
  const delta = s.age >= 37 ? -1 : 1
  const before = rating(s, k)
  const actual = adjust(s, k, delta) - before
  const e = entry(
    f,
    c.day,
    'Service',
    'Turned ' + s.age,
    actual ? labelOf(k) + ' ' + before + ' → ' + rating(s, k) : 'Another year of service.',
  )
  if (actual) {
    e.skill = k
    e.delta = actual
  }
}
export function recommend(c: Company, s: Soldier) {
  const f = c.files[s.id],
    t = f.traits
  const note =
    t.professionalism >= 14
      ? 'Trains consistently without supervision.'
      : t.ambition >= 14
        ? 'Wants more responsibility.'
        : t.loyalty >= 13
          ? 'Values a stable posting.'
          : 'Prefers clear terms and a defined role.'
  const growth =
    t.potential >= 14
      ? 'The instructors see room for substantial growth.'
      : s.age >= 37
        ? 'Experience is his main advantage.'
        : 'His progress depends on regular field time.'
  return note + ' ' + growth
}
export const personality = (s: Soldier) => s.temperament ?? temperaments[s.face % temperaments.length]
export function progression(s: Soldier, f: File, day: number) {
  const recent = f.tours.slice(-5)
  if (recent.length < 5 || day - (s.history?.shift?.day ?? 0) < 5 || !s.history) return
  const prior = personality(s)
  let next: Temperament | undefined,
    reason = ''
  if (recent.filter((r) => r.field?.evacs || r.field?.aid).length >= 2) {
    next = 'Protective'
    reason = 'Regularly cared for teammates'
  } else if (s.history.trauma >= 68) {
    next = 'Cautious'
    reason = 'Sustained pressure on operations'
  } else if (recent.every((r) => r.led && r.outcome === 'Secured') && s.history.trauma < 30) {
    next = 'Assertive'
    reason = 'Led five consecutive victories'
  } else if (recent.every((r) => r.field && r.field.support > 0)) {
    next = 'Methodical'
    reason = 'Repeatedly coordinated with teammates'
  }
  if (!next || next === prior) return
  s.temperament = next
  s.history.shift = { from: prior, day, reason }
  entry(f, day, 'Character', prior + ' → ' + next, reason + '.')
}
export function rememberWound(s: Soldier, u: Unit, f: File, day: number) {
  if (u.dead) return
  const wound = u.wounds.filter((w) => !w.blunt).sort((a, b) => b.severity - a.severity)[0]
  if (!wound && !u.lost && !(u.eyes && Math.max(u.eyes.left, u.eyes.right) >= 0.35)) return
  const eyes = u.eyes
  const eyeHit = !!eyes && Math.max(eyes.left, eyes.right) >= 0.35
  const location = u.lost ?? (eyeHit ? 'eyes' : wound?.limb ?? wound?.part ?? 'wound')
  const grave =
    u.lost ||
    eyeHit ||
    (wound?.severity ?? 0) >=
      0.8 + (rating(s, 'Resilience') - 12) * 0.015 - (f.traits.proneness - 10) * 0.012
  if (!grave && (wound?.severity ?? 0) < 0.35) return
  let penalty: Attribute | undefined
  if (grave && !u.lost) {
    const part = eyeHit ? 'head' : wound!.part
    penalty =
      part === 'leg'
        ? 'Agility'
        : part === 'arm'
          ? 'Coordination'
          : part === 'head'
            ? eyeHit
              ? 'Awareness'
              : 'Reflexes'
            : 'Stamina'
  }
  const e = entry(
    f,
    day,
    'Medical',
    u.lost || (u.eyes && u.eyes.left >= 0.72 && u.eyes.right >= 0.72)
      ? 'Medical retirement · ' + location
      : 'Scar · ' + location,
    u.lost
      ? 'Loss of limb ended field service.'
      : u.eyes && u.eyes.left >= 0.72 && u.eyes.right >= 0.72
        ? 'Loss of sight ended field service.'
      : penalty
        ? 'Lasting impairment · −1 ' + labelOf(penalty) + ' and a lower training limit.'
        : 'Visible scar. No lasting loss of function.',
  )
  if (penalty) {
    e.skill = penalty
    const prior = rating(s, penalty)
    e.delta = adjust(s, penalty, -1) - prior
  }
  f.scars.push({ day, location, ...(penalty ? { penalty } : {}) })
}
export function recordTour(c: Company, s: Soldier, u: Unit, b: Battle, report: Report, row: Result) {
  const f = c.files[s.id]
  const t = fromReport(report, row, s.ops)
  const recorded = row.notes?.length ?? 0
  const support = [...u.mind.team.mates.values()].reduce((n, v) => n + v.helped, 0)
  t.field = {
    seconds: Math.round(b.time),
    metres: Math.round(u.travel),
    aid: u.helped,
    evacs: u.evacuations,
    support,
    wounds: u.wounds.length,
    hold: Math.round(u.hold),
    breaks: u.breakdowns,
    jams: u.jams,
  }
  for (const mate of b.allies) {
    if (mate === u || mate.reserve) continue
    if (u.evacuatedBy === mate.s.id) t.notes.push('Evacuated by ' + mate.s.name)
    else if (u.treatedBy === mate.s.id) t.notes.push('Treated by ' + mate.s.name)
    if (mate.evacuatedBy === s.id) t.notes.push('Evacuated ' + mate.s.name)
    else if (mate.treatedBy === s.id) t.notes.push('Treated ' + mate.s.name)
    if (mate.dead && u.mind.witnessed.has(mate.s.id))
      t.notes.push('Witnessed the death of ' + mate.s.name)
  }
  if (u.social?.events.length) {
    t.exchanges = u.social.events.map((e) => ({ ...e }))
    const moment =
      t.exchanges.find(
        (e) => e.kind === 'Reassured' || e.kind === 'Steadied teammate' || e.kind === 'Caught panic',
      ) ?? t.exchanges.find((e) => e.delta || e.kind === 'Partner chosen')
    if (moment) (row.notes ??= []).push(moment.text)
  }
  f.tours.push(t)
  if (s.ops === 1 || s.ops % 10 === 0)
    entry(
      f,
      c.day,
      'Service',
      'Deployment ' + s.ops,
      'Operation ' + t.name + ' · ' + t.outcome + ' · ' + weapons[t.gun].name,
    )
  if (u.dead) entry(f, c.day, 'Service', 'Killed on Operation ' + t.name, 'Final deployment · ' + s.ops)
  else if (row.status.startsWith('POW'))
    entry(f, c.day, 'Service', 'Captured on Operation ' + t.name, row.status)
  else if (u.evacuatedAt != null)
    entry(f, c.day, 'Medical', 'Evacuated on Operation ' + t.name, row.status)
  else if (s.days) entry(f, c.day, 'Medical', 'Wounded on Operation ' + t.name, row.status)
  for (const text of row.notes ?? []) {
    if (/Rivalry|Reconciled|Survivor/.test(text))
      entry(f, c.day, 'Relationship', text, 'Operation ' + t.name)
    if (/Lasting change|PTSD/.test(text))
      entry(f, c.day, 'Character', text, s.history?.shift?.reason ?? 'Operation ' + t.name)
  }
  if (c.team.includes(s)) {
    const before = f.events.length
    progression(s, f, c.day)
    if (f.events.length !== before) (row.notes ??= []).push(f.events.at(-1)!.title)
    const cert = qualify(s, f, c.day)
    if (cert) (row.notes ??= []).push(cert + ' qualified')
    if (s.ops === 1 || s.ops === 3) {
      const note = fieldLetter(s, s.ops === 1 ? 0 : 1)
      entry(f, c.day, 'Character', 'Field letter · ' + t.name, note)
      ;(row.notes ??= []).push('“' + note + '”')
    }
  }
  function award(id: Medal) {
    if (f.ribbons.includes(id)) return
    f.ribbons.push(id)
    entry(f, c.day, 'Decoration', id, 'Operation ' + t.name + ' · ' + medals[id])
    ;(row.notes ??= []).push('Awarded · ' + id)
  }
  if (s.ops >= 10) award('Field Service')
  if (s.ops >= 50) award('Veteran’s Star')
  if (u.evacuations) award('Lifesaver')
  if (t.grade >= 9 && t.outcome === 'Secured') award('Distinguished Service')
  if (u.helped && u.injury) award('Cross of Merit')
  if (t.led && f.tours.filter((v) => v.led && v.outcome === 'Secured').length >= 5)
    award('Command Citation')
  if (support >= 3) award('Shoulder to Shoulder')
  t.notes.push(...(row.notes?.slice(recorded) ?? []))
}
export function bondChange(
  c: Company,
  s: Soldier,
  mate: Soldier,
  prior: number,
  now: number,
  loss?: string,
) {
  const f = c.files[s.id]
  if (!f) return
  if (loss && prior >= 50) relationship(f, c.day, mate.id, 'Lost a friend · ' + mate.name, loss)
  else if (prior < 50 && now >= 50)
    relationship(
      f,
      c.day,
      mate.id,
      'Close friends with ' + mate.name,
      'Grew closer through shared service.',
    )
  else if (prior >= 50 && now < 50)
    relationship(
      f,
      c.day,
      mate.id,
      'Drifted apart from ' + mate.name,
      'Recent operations strained their relationship.',
    )
}
export function historyText(s: Soldier, f: File, company: string) {
  const first = f.tours[0],
    best = f.tours.reduce<Tour | undefined>((a, t) => (!a || t.grade > a.grade ? t : a), undefined)
  const wins = f.tours.filter((t) => t.outcome === 'Secured').length
  const opener =
    f.joined === 1 && s.id < 2
      ? last(s) + ' co-founded ' + company + '.'
      : last(s) + ' came from ' + s.origin + '.'
  if (!first || !best) return opener + ' ' + biography(s).bio
  const high =
    best === first
      ? ''
      : ' His highest recorded rating was ' + best.grade.toFixed(1) + ' on ' + best.name + '.'
  const start = first.number === 1 ? ' His first mission was ' : ' His earliest surviving report covers '
  const field = f.tours.filter((t) => t.field?.evacs).length
  const aid = field
    ? ' He evacuated casualties on ' + field + (field === 1 ? ' deployment.' : ' deployments.')
    : ''
  return (
    opener +
    start +
    first.name +
    '. His file records ' +
    wins +
    ' successful ' +
    (wins === 1 ? 'contract' : 'contracts') +
    '.' +
    high +
    aid
  )
}
