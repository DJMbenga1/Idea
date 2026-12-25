import { ruleOnFire, rulings, type Inquiry } from './inquiry'
import { ruleOn, rulings as yardRulings } from './matters'
import { wronged } from './mutiny'
import {
  arsenalThresholds,
  arsenalTier,
  factions,
  initialInfluence,
  jobWeight,
  type Balance,
} from './factions'
import { generatorOptions, notice, requisition, warning } from './civilDefence'
import type { Station } from './shortwave'
import {
  arrivals,
  reopen,
  contents,
  forwardingFee,
  held,
  invoice,
  refund,
  reserved,
  resolveFreight,
  routes,
  slotsNeeded,
  type Cargo,
} from './freight'
import type { Company, Mail, Page } from './campaign'
import {
  cash,
  clamp,
  date,
  last,
  rank,
  soldier,
  type Soldier,
  type Mission,
  type Standing,
} from './model'
import { entry, register, negotiate, asking, promote, promotion, ranks } from './career'
import { clearInfections, closeOpenWounds, shortenWounds } from './wounds'
import { post } from './ledger'
import { affinity } from './social'
import { dressApplicants } from './wardrobe'
import { freshArmor } from './armor'
import { factionGear, spec } from './logistics'

export const staff = {
  Doctor: ['Dr Pavel Ilic', 45, 'Cuts the cost of a referral and speeds rehabilitation.'],
  Recruiter: [
    'Klara Weiss',
    30,
    'Halves agency fees and negotiates a 15% signing discount on new leads.',
  ],
  Trainer: ['Sgt Frank Dyer', 40, 'Adds 6 points to each scheduled lesson or attribute session.'],
  Mechanic: ['Tomas Novak', 35, 'Restores the most heavily damaged item each night.'],
} as const
export type Job = keyof typeof staff
export const facilities = {
  Quarters: [
    900,
    'Up to four extra bunks (12 maximum). Rested operators recover 4 extra fitness per level.',
  ],
  Depot: [700, 'Sixteen more slots for unissued items. A rifle shipment takes four slots.'],
  Infirmary: [
    1100,
    'Shortens referral and rehabilitation times by a day, and takes a day off each recovering wound for patients on leave.',
  ],
  Range: [1000, 'Adds 4 points to each scheduled training session.'],
} as const
export type Room = keyof typeof facilities
export const agencies = [
  ['Trieste Maritime', 180, 'Screen for marksmanship among demobilised convoy guards.', 'Marksmanship'],
  ['Orna Relief Register', 140, 'Find a scout from an evacuated border post.', 'Fieldcraft'],
] as const
export const days = ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu']
export type Terms = {
  expires: number
  bonus: number
  hazard: number
  loyalty: number
  confidence: number
  schedule: boolean[]
  review?: number
  billet?: boolean
  rehab?: number
  treated?: boolean
}
export type Management = {
  directionFinder?: true
  watch?: { day: number; station: Station; sector: number }
  wireOffered?: number
  wireUntil?: number
  work: Standing
  influence: Balance
  arsenal: Balance
  terms: Record<number, Terms>
  staff: Job[]
  levels: Record<Room, number>
  budget: number
  insuredUntil: number
  loan: number
  scouted: number[]
  nextSerial: number
  retainer?: { client: keyof Standing; until: number }
  lastOffer?: number
  visitors?: number
  fuelSold?: number
}
export type Kind =
  | 'inquiry'
  | 'blackout'
  | 'weather'
  | 'customs'
  | 'exclusive'
  | 'pay'
  | 'review'
  | 'parity'
  | 'rival'
  | 'retention'
  | 'treatment'
  | 'renew'
  | 'relief'
  | 'rail'
  | 'censor'
  | 'fuel'
  | 'drill'
  | 'leave'
  | 'cover'
  | 'yard'
export type Dispatch = {
  matter?: import('./matters').Matter
  serial: number
  kind: Kind
  inquiry?: Inquiry
  manifest?: string
  due: number
  person?: number
  answer?: string
  client?: keyof Standing
  other?: number
  follow?: number
  choice?: string
}
export function office(): Management {
  return {
    work: { USA: 0, USSR: 0, Drevnik: 0 },
    influence: initialInfluence(),
    arsenal: { USA: 0, USSR: 0, Drevnik: 0 },
    terms: {},
    staff: [],
    levels: { Quarters: 0, Depot: 0, Infirmary: 0, Range: 0 },
    budget: 3500,
    insuredUntil: 0,
    loan: 0,
    scouted: [],
    nextSerial: 1,
  }
}
export function signArticles(c: Company, s: Soldier) {
  return (c.management.terms[s.id] ??= {
    expires: c.day + 28,
    bonus: 0,
    hazard: 0,
    loyalty: 50 + register(c, s).traits.loyalty * 2,
    confidence: 70,
    schedule: days.map(() => true),
  })
}
// Migrate once. The saved fee excludes survey allowances and road bonuses.
// Lifeline may appear both on its own and in the rolling list of reports.
function restoreArsenal(c: Company): Balance {
  const score = { USA: 0, USSR: 0, Drevnik: 0 }
  const missing = { ...c.management.work }
  const seen = new Set<number>()
  for (const report of [...c.reports, c.lifeline]) {
    if (!report || seen.has(report.day) || report.income <= 0) continue
    if (report.outcome !== 'Secured' && report.outcome !== 'Partial rescue') continue
    seen.add(report.day)
    const m = report.record.plan.mission
    const income = report.outcome === 'Partial rescue' ? m.pay / 2 : m.pay
    score[m.client] += jobWeight(
      m,
      income,
      report.results.reduce((n, r) => n + r.kills, 0),
    )
    missing[m.client]--
  }
  const purchases = [...c.stores.items, ...(c.freight ?? []).flatMap((f) => f.items)]
  for (const side of factions) {
    // Older operations without a report receive a routine patrol's weight.
    score[side] += Math.max(0, missing[side]) * 0.115
    // Keep access already granted by the earlier arsenal preview.
    for (const [i, product] of factionGear[side].entries()) {
      const title = side + ' · ' + spec(product).name + ' unlocked'
      const bought = purchases.some((item) => item.slot === product.slot && item.model === product.model)
      if (bought || c.inbox.some((message) => message.title === title))
        score[side] = Math.max(score[side], arsenalThresholds[i])
    }
  }
  return score
}
export function restoreManagement(c: Company) {
  if (c.management) {
    c.management.work.Drevnik ??= 0
    c.management.influence ??= initialInfluence(c.management.work)
    c.management.arsenal ??= restoreArsenal(c)
    return
  }
  const h = (c.management = office())
  // One operation per calendar day. Personal files outlive the 30-report roll.
  const archive = new Map<number, keyof Standing>()
  for (const f of Object.values(c.files))
    for (const t of f.tours)
      if (t.outcome === 'Secured' || t.outcome === 'Partial rescue') archive.set(t.day, t.client)
  for (const r of c.reports) if (r.income > 0) archive.set(r.day, r.record.plan.mission.client)
  if (c.lifeline?.income) archive.set(c.lifeline.day, c.lifeline.record.plan.mission.client)
  for (const client of archive.values()) h.work[client]++
  h.influence = initialInfluence(h.work)
  h.arsenal = restoreArsenal(c)
  h.levels.Quarters = Math.min(
    2,
    Math.max(0, Math.ceil((c.team.length + (c.captives?.length ?? 0) - 6) / 4)),
  )
  for (const s of [...c.team, ...(c.captives ?? []).map((v) => v.soldier)]) signArticles(c, s)
}
export const active = (m: Mail) => !!m.dispatch && !m.dispatch.answer
export const openCase = (c: Company, kind: Kind, id?: number) =>
  c.inbox.find((m) => active(m) && m.dispatch?.kind === kind && m.dispatch.person === id)
export function mail(c: Company, title: string, body: string, link: Page, dispatch?: Dispatch) {
  c.inbox.unshift({ day: c.day, title, body, link, read: false, ...(dispatch ? { dispatch } : {}) })
  // Operational traffic must not push unanswered telexes out of the register.
  if (c.inbox.length > 80) {
    const i = c.inbox.findLastIndex((m) => !active(m) && !m.starred && !m.dispatch?.follow)
    if (i > 0) c.inbox.splice(i, 1)
  }
}
export function dispatch(
  c: Company,
  kind: Kind,
  title: string,
  body: string,
  link: Page,
  days: number,
  person?: number,
) {
  if (openCase(c, kind, person)) return
  mail(c, title, body, link, {
    serial: c.management.nextSerial++,
    kind,
    due: c.day + days,
    ...(person == null ? {} : { person }),
  })
}
export function civilCall(c: Company) {
  const w = warning(c)
  if (!w || c.battle || requisition(c)) return
  dispatch(c, 'blackout', 'Blackout order — ' + w.location, notice(w), 'HQ', 1)
}
export const peers = (c: Company, s: Soldier) =>
  c.team.filter(
    (p) =>
      p !== s &&
      (affinity(p, s.id) >= 40 || affinity(s, p.id) >= 40 || s.partner === p.id || p.partner === s.id),
  )
export function grievance(c: Company, s: Soldier, founding = false) {
  const t = signArticles(c, s)
  if (t.review || openCase(c, 'review', s.id) || openCase(c, 'pay', s.id)) return
  const intro = founding
    ? last(s) +
      ' led the last civilian convoy across the Orna before militias closed the road. He says his day rate no longer reflects the work.'
    : s.name +
      ' has completed ' +
      s.ops +
      ' deployments. He believes his recent performance merits a higher day rate.'
  const friends = peers(c, s).map(last)
  dispatch(
    c,
    'pay',
    'Personnel concern — ' + s.name,
    intro +
      ' ' +
      (friends.length
        ? friends.join(', ') +
          (friends.length > 1 ? ' are' : ' is') +
          ' backing him. A prolonged dispute will erode morale among those close to him.'
        : 'He wants an answer before the next pay run.'),
    'Personnel',
    3,
    s.id,
  )
}
export const bunks = (c: Company) => Math.min(12, 6 + c.management.levels.Quarters * 4)
export const storage = (c: Company) => 24 + c.management.levels.Depot * 16
export const stored = (c: Company) => c.stores.items.filter((i) => i.holder == null).length
export const fits = (c: Company, slot: Cargo['slot']) =>
  slot === 'Ammo' || stored(c) + reserved(c) + slotsNeeded(slot) <= storage(c)
export const insured = (c: Company, day = c.day) => c.management.insuredUntil > day
export const trainingBoost = (c: Company) =>
  c.management.fuelSold === c.day
    ? 0
    : c.management.levels.Range * 4 + (c.management.staff.includes('Trainer') ? 6 : 0)
export const scheduled = (c: Company, s: Soldier, day = c.day) =>
  c.management.terms[s.id]?.schedule[(day - 1) % 7] ?? true
export const overhead = (c: Company, day = c.day) => {
  const h = c.management
  return (
    h.staff.reduce((a, k) => a + staff[k][1], 0) +
    Object.values(h.levels).reduce((v, l) => v + l * 10, 0) +
    (insured(c, day) ? 25 : 0) +
    (h.loan > day - c.day ? 220 : 0)
  )
}
export function employ(c: Company, job: Job) {
  const h = c.management
  if (c.battle || !Object.hasOwn(staff, job)) return
  if (h.staff.includes(job)) h.staff = h.staff.filter((k) => k !== job)
  else if (c.funds >= staff[job][1]) {
    post(c, 'Mobilisation · ' + job, -staff[job][1])
    h.staff.push(job)
  }
}
export const finderCost = 2400
export function installFinder(c: Company) {
  if (c.battle || c.management.directionFinder || rank(c.rep) < 3 || c.funds < finderCost) return
  post(c, 'HQ works · Radio direction finder', -finderCost)
  c.management.directionFinder = true
}
export const buildingCost = (c: Company, k: Room) => facilities[k][0] * (c.management.levels[k] + 1)
export function build(c: Company, k: Room) {
  if (c.battle || !Object.hasOwn(facilities, k) || c.management.levels[k] >= 2) return
  const fee = buildingCost(c, k)
  if (c.funds < fee) return
  post(c, 'HQ works · ' + k, -fee)
  c.management.levels[k]++
}
export const agencyCost = (c: Company, n: number) =>
  agencies[n][1] / (c.management.staff.includes('Recruiter') ? 2 : 1)
export function scout(c: Company, n: number) {
  if (c.battle || !agencies[n] || c.management.scouted.includes(n) || c.funds < agencyCost(c, n)) return
  const used = [...c.team, ...c.pool, ...(c.captives ?? []).map((p) => p.soldier)]
  const choices = Array.from({ length: 16 }, (_, i) => soldier(c.next + i)).filter(
    (s) => !used.some((p) => p.face === s.face),
  )
  if (!choices.length) return
  const skill = agencies[n][3]
  const s = choices.sort((a, b) => b.stats[skill] - a.stats[skill])[0]
  c.next = s.id + 1
  dressApplicants([s], used, c.seed ^ s.id)
  register(c, s)
  if (c.management.staff.includes('Recruiter')) s.fee = Math.round(s.fee * 0.85)
  c.pool.unshift(s)
  c.management.scouted.push(n)
  post(c, agencies[n][0] + ' · ' + s.name, -agencyCost(c, n))
  mail(
    c,
    'Agency cable — ' + s.name,
    agencies[n][0] +
      ' reports ' +
      skill +
      ' ' +
      s.stats[skill] +
      '/20. Requested rate ' +
      cash(s.pay) +
      '/day. His papers expire with the current shortlist.',
    'Recruitment',
  )
}
export function finance(c: Company, order: 'insure' | 'borrow' | 'repay') {
  if (c.battle) return
  const h = c.management
  if (order === 'insure' && !insured(c)) {
    h.insuredUntil = c.day + 14
    const m = openCase(c, 'cover')
    if (m) finish(m, 'Bound via Finances.')
  }
  if (order === 'borrow' && !h.loan) {
    post(c, 'Orna Commercial Bank · bridge loan', 4000)
    h.loan = 20
  } else if (order === 'repay' && h.loan && c.funds >= h.loan * 220) {
    post(c, 'Orna Commercial Bank · settlement', -h.loan * 220)
    h.loan = 0
  }
}
export function agreement(c: Company, id: number, period: number, bonus: number, hazard: number) {
  const s = c.team.find((p) => p.id === id)
  if (
    c.battle ||
    !s ||
    ![14, 28, 56].includes(period) ||
    ![bonus, hazard].every((v) => [0, 25, 50, 100].includes(v))
  )
    return
  const t = signArticles(c, s)
  const price = period * 5
  if (c.funds < price) return
  post(c, 'Service papers · ' + s.name, -price)
  const prior = t.bonus + t.hazard
  Object.assign(t, { expires: c.day + period, bonus, hazard })
  t.loyalty = clamp(t.loyalty + Math.sign(bonus + hazard - prior) * 5)
  const msg =
    'Valid to ' + date(t.expires) + ' · ' + cash(bonus) + ' per win · ' + cash(hazard) + ' high risk.'
  entry(c.files[id], c.day, 'Contract', 'Service agreement', msg)
  const m = openCase(c, 'renew', id)
  if (m) finish(m, msg)
}
export function supplements(c: Company, s: Soldier, m: Mission, win: boolean) {
  const t = c.management.terms[s.id]
  if (!t || t.expires <= c.day) return 0
  return (win ? t.bonus : 0) + (m.level === 2 ? t.hazard : 0)
}
export function afterField(
  c: Company,
  deployed: Soldier[],
  m: Mission,
  win: boolean,
  weight: number,
  medical: number,
) {
  let extra = 0
  const h = c.management
  if (weight > 0) {
    h.work[m.client]++
    const before = arsenalTier(h.arsenal[m.client])
    h.arsenal[m.client] += weight
    const after = arsenalTier(h.arsenal[m.client])
    for (const unlock of factionGear[m.client].slice(before, after)) {
      const item = spec(unlock)
      mail(
        c,
        m.client + ' · ' + item.name + ' unlocked',
        'You can now buy the ' + item.name + ' under Armory → Faction gear. ' + item.detail,
        'Armory',
      )
    }
  }
  if (h.retainer && m.client !== h.retainer.client) {
    const side = h.retainer.client
    post(c, side + ' · retainer clawback', -1200)
    mail(
      c,
      'Exclusivity broken — ' + side,
      'Your patrol for another client was reported to the liaison office. The bank returned $1,200 from our account.',
      'Finances',
    )
    delete h.retainer
    extra += 1200
  }
  for (const s of deployed) {
    const t = signArticles(c, s)
    delete t.treated
    t.confidence = clamp(t.confidence + (win ? 5 : -9) - (s.days ? 4 : 0))
    const pay = supplements(c, s, m, win)
    if (pay) {
      post(c, 'Field allowances · ' + last(s), -pay)
      extra += pay
      t.loyalty = clamp(t.loyalty + 2)
    }
  }
  const refund = insured(c) ? Math.round(medical * 0.7) : 0
  if (refund) post(c, 'War risk · hospital reimbursement', refund)
  return extra - refund
}
export function finish(m: Mail, answer: string) {
  if (!m.dispatch || m.dispatch.answer) return
  m.dispatch.answer = answer
  m.read = true
}
const treatmentRate = (c: Company) =>
  Math.round((c.management.staff.includes('Doctor') ? 300 : 500) * (insured(c) ? 0.3 : 1))
export interface Option {
  key: string
  label: string
  effect: string
  cost: number
  block?: string
}
const spareSet = (c: Company) =>
  c.stores.items.find((i) => i.slot === 'Radio' && i.holder == null && i.condition > 0)
export function options(c: Company, m: Mail): Option[] {
  const d = m.dispatch
  const list: Option[] = []
  if (!d || d.answer) return list
  const add = (key: string, label: string, effect: string, cost = 0, block?: string) =>
    list.push({ key, label, effect, cost, block })
  const s = c.team.find((v) => v.id === d.person)
  if (d.person != null && !s) return list
  switch (d.kind) {
    case 'inquiry':
      return s && d.inquiry ? rulings(c, s, d.inquiry, d.due) : []
    case 'yard':
      return yardRulings(c, m)
    case 'blackout':
      if (m.day === c.day) return generatorOptions(c)
      return []
    case 'weather': {
      const radio = spareSet(c)
      add(
        'donate',
        'Give the observers a field radio',
        'Transfer ' +
          (radio?.id ?? 'one unissued radio') +
          ' permanently. Daily reports through ' +
          date(c.day + 14) +
          ', including on military watches.',
        0,
        radio ? undefined : 'No spare radio. Buy one from Orna Supply or return one to stores.',
      )
      add(
        'lease',
        'Rent a telephone circuit',
        'Pay the exchange once for daily reports through ' +
          date(c.day + 4) +
          '. Keep all company radios.',
        120,
      )
      add(
        'pass',
        'Rely on the broadcast',
        'Keep the money and equipment. Full weather reports will still need a local watch.',
      )
      break
    }
    case 'customs': {
      const cargo = held(c, d.manifest)
      if (!cargo) break
      const other = routes[cargo.client].opposite
      add(
        'declare',
        'Request military escort',
        'File the end-user certificate with the ' +
          cargo.client +
          ' liaison. Their convoy delivers on ' +
          date(c.day + 1) +
          '. ' +
          other +
          ' standing falls by one point, to a minimum of −4.',
      )
      add(
        'reroute',
        'Hire a neutral carrier',
        'A bonded haulier will bypass the checkpoint and deliver on ' +
          date(c.day + 2) +
          '. Both liaison offices stay out of it.',
        forwardingFee(cargo),
      )
      add(
        'return',
        'Return to sender',
        'Recover ' +
          cash(refund(cargo)) +
          ' and free the depot space. The supplier retains the rest for carriage.',
      )
      break
    }
    case 'exclusive':
      add(
        'pact',
        'Take the retainer',
        '+$800 now. Accepting opposing work within four days costs $1,200, even if you withdraw.',
      )
      add('pass', 'Remain independent', 'Keep all channels open without penalty.')
      break
    case 'pay':
    case 'review': {
      if (!s) break
      const t = c.management.terms[s.id],
        f = c.files[s.id]
      add(
        'offer',
        'Negotiate salary',
        'Ask ' + cash(asking(s, f, false)) + ' per day. Two offers before talks break down.',
        0,
        f.contract.until > c.day ? 'Talks suspended until ' + date(f.contract.until) : '',
      )
      if (d.kind === 'pay')
        add(
          'promise',
          'Promise a future review',
          'Reopen on ' +
            date(c.day + 7) +
            '. Breaking your word doubles the loyalty loss and can trigger a walkout.',
        )
      if (!promotion(s, f) || (!t.billet && !s.days))
        add(
          'promote',
          'Offer a promotion',
          (!promotion(s, f) ? ranks[f.grade + 1] : 'Acting deputy') +
            ' · +$20/day. Close friends may resent the appointment.',
        )
      add(
        'refuse',
        'Refuse request',
        '−14 morale, −' +
          (d.kind === 'review' ? 24 : 12) +
          ' loyalty. Close ties lose 6 morale.' +
          (d.kind === 'review' ? ' A broken review can start a mutiny.' : ''),
      )
      break
    }
    case 'treatment':
      add(
        'refer',
        'Send to Trieste',
        'Cut up to ' +
          (2 + c.management.levels.Infirmary) +
          ' days of care on every wound. Existing scars remain.',
        treatmentRate(c),
      )
      add(
        'rehab',
        'Supervised rehabilitation',
        'Shorten each remaining wound and improve confidence. Keep the full medical stand-down.',
        100,
      )
      add(
        'ward',
        'Use the field ward',
        'Dress any wound left open in the field and keep daily wound care. No extra charge.',
      )
      break
    case 'renew':
      add('renew', 'Renew on current terms', '28 more days with existing bonuses.', 140)
      add(
        'lapse',
        'Let papers expire',
        'Revert to casual terms. +$10/day, no allowances and −10 loyalty.',
      )
      break
    case 'retention':
      add('retain', 'Pay retention money', '+18 loyalty, +10 morale.', 650)
      add('stand', 'Hold the line', '−10 confidence. Close colleagues lose 5 morale.')
      break
    case 'parity':
      add('share', 'Pay a company bonus', '+6 morale for every operator.', c.team.length * 120)
      add('explain', 'Keep individual rates', '−8 loyalty for the petitioner.')
      break
    case 'rival':
      add('mediate', 'Arrange a joint briefing', 'Restore trust at the cost of 15 fitness for both men.')
      add('back', 'Back the appointment', '−15 bond between them. The deputy gains confidence.')
      break
    case 'relief':
      add(
        'beds',
        'Open the quarters',
        'Give up tonight’s quarters recovery bonus. +3 company reputation.',
      )
      add('send', 'Pay for a civilian bus', 'Keep your beds. +5 reputation.', 400)
      add('pass', 'Decline the request', '−4 company morale.')
      break
    case 'censor':
      add('print', 'Release the photographs', '+5 reputation, −1 standing with the client.')
      add('seal', 'Seal the film', '+1 client standing. −4 team morale.')
      break
    case 'rail':
      add('rail', 'Charter a wagon', 'Receive 240 rounds of 7.62×39.', 270)
      add('pass', 'Keep the cash', 'The shipment goes to the regular army.')
      break
    case 'fuel':
      add('sell', 'Sell the fuel', '+$600. Lose the next night of range and trainer bonuses.')
      add('pass', 'Keep it for training', 'Training continues as planned.')
      break
    case 'drill':
      add(
        'drill',
        'Train with the liaison team',
        '+8 confidence, −18 fitness for each fit operator.',
        300,
      )
      add('pass', 'Decline the invitation', 'Keep the team rested.')
      break
    case 'leave':
      add(
        'rest',
        'Grant one day off',
        'Stand down now. +10 loyalty, +5 confidence.',
        0,
        s?.days ? 'Already on sick leave' : '',
      )
      add('deny', 'Keep on duty', '−8 loyalty, −5 morale.')
      break
    case 'cover':
      add('cover', 'Renew at expiry', 'A further 14 days at $25/day.')
      add('pass', 'Let cover lapse', 'Pay full hospital costs.')
      break
  }
  return list
}
function morale(s: Soldier, n: number) {
  s.morale = clamp(s.morale + n)
}
function shorten(s: Soldier, n: number, injuries?: import('./wounds').InjuryRecord[], day = 0) {
  if (s.recovery?.some((w) => w.kind)) {
    clearInfections(s, injuries, day)
    shortenWounds(s, n, injuries, day)
  } else if (s.recovery) {
    s.recovery = s.recovery.filter((w) => (w.days -= n) > 0)
    if (!s.recovery.length) delete s.recovery
  }
}
function settlePay(c: Company, m: Mail, s: Soldier, action: string) {
  const t = signArticles(c, s),
    f = c.files[s.id],
    friends = peers(c, s)
  const broken = m.dispatch!.kind === 'review'
  delete f.contract.counter
  delete t.review
  f.contract.due = s.ops + 5
  if (action === 'promise') {
    t.review = c.day + 7
    morale(s, 3)
  } else if (action === 'refuse') {
    wronged(
      c,
      s,
      broken ? 'Hearing denied' : 'Pay dispute',
      broken ? 63 : 18,
      broken
        ? '“You asked me to give you a week. I did. You made a liar of me in front of the others.”'
        : '“It’s my name on the rate sheet. I wish they’d let me finish a sentence.”',
    )
    morale(s, -14)
    t.loyalty = clamp(t.loyalty - (broken ? 24 : 12))
    t.confidence = clamp(t.confidence - 8)
    friends.forEach((v) => morale(v, -6))
  } else {
    if (f.dissent?.hurt?.kind === 'Pay dispute' || f.dissent?.hurt?.kind === 'Hearing denied')
      delete f.dissent.hurt
    const promoted = action === 'promote'
    morale(s, promoted ? 4 : 5)
    t.loyalty = clamp(t.loyalty + 12)
    t.confidence = clamp(t.confidence + 6)
    friends.forEach((v) => morale(v, promoted ? -3 : 3))
  }
}
export function reply(c: Company, serial: number, key: string, amount?: number) {
  const m = c.inbox.find((x) => x.dispatch?.serial === serial)
  if (!m?.dispatch || !active(m) || c.battle) return
  const a = options(c, m).find((o) => o.key === key)
  if (!a || a.block || (a.cost && a.cost > c.funds)) return
  const d = m.dispatch,
    s = c.team.find((v) => v.id === d.person)!
  const t = s && signArticles(c, s),
    f = s && c.files[s.id]
  if (d.person != null && !s) return
  if (d.kind === 'inquiry' && d.inquiry) {
    d.choice = key
    finish(m, ruleOnFire(c, s, d.inquiry, d.due, key))
    return
  }
  if (d.kind === 'customs' && d.manifest) {
    const answer = resolveFreight(c, d.manifest, key)
    if (answer) finish(m, answer)
    return
  }
  if (key === 'renew') {
    agreement(c, s.id, 28, t.bonus, t.hazard)
    return
  }
  if (a.cost) post(c, a.label, -a.cost)
  if (d.kind === 'yard' && d.matter) {
    d.choice = key
    finish(m, ruleOn(c, m, key))
    return
  }
  let answer = a.label + ' · ' + a.effect
  switch (key) {
    case 'donate': {
      const radio = spareSet(c)
      if (!radio) return
      c.stores.items.splice(c.stores.items.indexOf(radio), 1)
      c.management.wireUntil = c.day + 15
      break
    }
    case 'lease':
      c.management.wireUntil = c.day + 5
      break
    case 'pact':
      c.management.retainer = { client: d.client!, until: c.day + 4 }
      post(c, d.client + ' · four-day retainer', 800)
      break
    case 'offer': {
      const want = asking(s, f, false)
      if (
        amount === undefined ||
        !Number.isInteger(amount) ||
        amount % 5 ||
        amount < s.pay ||
        amount > want + 25
      )
        return
      f.contract.due = s.ops
      negotiate(c, s.id, amount)
      if (f.contract.due <= s.ops) return
      settlePay(c, m, s, key)
      answer = 'Agreed at ' + cash(s.pay) + ' per day. Loyalty +12. Close ties gain 3 morale.'
      break
    }
    case 'promote':
      if (!promotion(s, f)) promote(c, s.id)
      else {
        t.billet = true
        morale(s, 8)
        entry(f, c.day, 'Promotion', 'Acting deputy', 'First choice for the second post on deployment.')
      }
      s.pay += 20
      settlePay(c, m, s, key)
      break
    case 'promise':
    case 'refuse':
      settlePay(c, m, s, key)
      break
    case 'refer': {
      const n = 2 + c.management.levels.Infirmary
      s.days = Math.max(0, s.days - n)
      closeOpenWounds(s, c.files[s.id]?.injuries, c.day)
      shorten(s, n, c.files[s.id]?.injuries, c.day)
      if (!s.days) s.injury = ''
      t.confidence = clamp(t.confidence + 5)
      answer =
        'Trieste referral · ' +
        cash(a.cost) +
        ' · ' +
        s.days +
        ' days of medical leave remaining. Scars retained.'
      break
    }
    case 'rehab':
      closeOpenWounds(s, c.files[s.id]?.injuries, c.day)
      shorten(
        s,
        1 + c.management.levels.Infirmary + Number(c.management.staff.includes('Doctor')),
        c.files[s.id]?.injuries,
        c.day,
      )
      t.confidence = clamp(t.confidence + 10)
      t.rehab = c.day + s.days
      break
    case 'retain':
      t.loyalty = clamp(t.loyalty + 18)
      morale(s, 10)
      break
    case 'stand':
      t.confidence = clamp(t.confidence - 10)
      peers(c, s).forEach((p) => morale(p, -5))
      break
    case 'share':
      c.team.forEach((v) => morale(v, 6))
      break
    case 'explain':
      t.loyalty = clamp(t.loyalty - 8)
      break
    case 'mediate':
    case 'back': {
      const other = c.team.find((v) => v.id === d.other)!
      if (!other) return
      for (const [v, p] of [
        [s, other],
        [other, s],
      ]) {
        if (key === 'mediate') {
          v.fitness = clamp(v.fitness - 15)
          ;(v.trust ??= {})[p.id] = clamp((v.trust[p.id] ?? 50) + 10)
        } else (v.bonds ??= {})[p.id] = clamp((v.bonds[p.id] ?? 0) - 15)
      }
      if (key === 'back') {
        const leader = signArticles(c, other)
        leader.confidence = clamp(leader.confidence + 6)
      }
      break
    }
    case 'beds':
      c.management.visitors = c.day
      c.rep += 3
      break
    case 'send':
      c.rep += 5
      break
    case 'print':
    case 'seal':
      c.standing[d.client!] = clamp(c.standing[d.client!] + (key === 'print' ? -1 : 1), -4, 4)
      if (key === 'print') c.rep += 5
      else c.team.forEach((v) => morale(v, -4))
      break
    case 'rail':
      c.stores.loose['7.62×39'] += 240
      break
    case 'sell':
      post(c, 'Orna motor pool · fuel sale', 600)
      c.management.fuelSold = c.day
      break
    case 'drill':
      for (const v of c.team)
        if (!v.days && !v.restDay && v.fitness >= 35) {
          const r = signArticles(c, v)
          r.confidence = clamp(r.confidence + 8)
          v.fitness = clamp(v.fitness - 18)
        }
      break
    case 'rest':
      s.restDay = true
      t.loyalty = clamp(t.loyalty + 10)
      t.confidence = clamp(t.confidence + 5)
      break
    case 'deny':
      morale(s, -5)
      t.loyalty = clamp(t.loyalty - 8)
      break
    case 'cover':
      c.management.insuredUntil += 14
      break
    case 'pass':
      if (d.kind === 'relief') c.team.forEach((v) => morale(v, -4))
      break
  }
  d.choice = key
  if (d.kind === 'treatment' && s) t.treated = true
  if ((d.kind === 'pay' || d.kind === 'review') && key !== 'promise') d.follow = c.day + 1
  finish(m, answer)
  if (s) entry(f, c.day, d.kind === 'treatment' ? 'Medical' : 'Contract', m.title, answer)
}
function followUp(c: Company, m: Mail, s: Soldier) {
  const d = m.dispatch!,
    peer = peers(c, s)[0]
  if (d.choice === 'refuse') {
    dispatch(
      c,
      'retention',
      'Retention cable — ' + s.name,
      last(s) +
        ' has asked the port agency about a berth out of Trieste. An advance might persuade him to stay on the northern line.',
      'Personnel',
      2,
      s.id,
    )
  } else if (peer && d.choice === 'offer') {
    dispatch(
      c,
      'parity',
      'Equal pay — ' + peer.name,
      '“I took the same road as ' +
        last(s) +
        '. Do we get a share?” The night shift wants a company bonus after word of the agreement spread.',
      'Personnel',
      2,
      peer.id,
    )
  } else if (peer && d.choice === 'promote' && !openCase(c, 'rival', peer.id)) {
    dispatch(
      c,
      'rival',
      'Chain of command — ' + peer.name,
      last(peer) +
        ' resents the promotion of ' +
        last(s) +
        '. They used to share a watch. A joint briefing will cost them their rest.',
      'Personnel',
      2,
      peer.id,
    )
    c.inbox[0].dispatch!.other = s.id
  }
}
function wire(c: Company) {
  const lastReport = c.reports[0]
  switch (c.day % 14) {
    case 2:
      dispatch(
        c,
        'relief',
        'Orna crossing — displaced families',
        'The last bus from Karsk did not get through. The district office wants our billets for the night. Local drivers will take the families west for cash.',
        'HQ',
        2,
      )
      break
    case 4:
      dispatch(
        c,
        'rail',
        'Last freight out of Belov',
        'The stationmaster can put a case of Soviet cartridges on the last westbound train before the line closes. Pay in hard currency today.',
        'Armory',
        1,
      )
      break
    case 6:
      if (lastReport) {
        const client = lastReport.record.plan.mission.client
        dispatch(
          c,
          'censor',
          'Censorship order — ' + client,
          'A correspondent has photographs of the ' +
            lastReport.record.plan.mission.name +
            ' operation. The ' +
            client +
            ' liaison officer wants the negatives. The men want the papers to carry the story.',
          'Contracts',
          2,
        )
        c.inbox[0].dispatch!.client = client
      } else
        dispatch(
          c,
          'drill',
          'Joint exercise — Orna',
          'A liaison team is offering a place on the district civil defence exercise. The blackout starts tonight.',
          'Training',
          1,
        )
      break
    case 9:
      dispatch(
        c,
        'fuel',
        'Fuel requisition',
        'The Orna motor pool needs our generator fuel. Selling it shuts down powered training equipment for a day.',
        'Training',
        1,
      )
      break
    case 12: {
      const s = c.team.filter((p) => !p.days && !p.restDay).sort((a, b) => a.fitness - b.fitness)[0]
      if (s)
        dispatch(
          c,
          'leave',
          'Compassionate leave — ' + s.name,
          'The night train still runs as far as the frontier. ' +
            last(s) +
            ' wants a day to meet family coming out of the district.',
          'Personnel',
          1,
          s.id,
        )
      break
    }
  }
}
// Run once on the campaign's new morning, never on a replay or in the Playground.
export function morning(c: Company) {
  const h = c.management
  if (h.retainer && h.retainer.until <= c.day) {
    mail(
      c,
      'Retainer fulfilled — ' + h.retainer.client,
      'The four-day exclusivity period has ended. You can work for any client without penalty.',
      'Contracts',
    )
    delete h.retainer
  }
  if (h.wireUntil === c.day) {
    mail(
      c,
      'Orna Hill — last transmission',
      'The observatory agreement has ended. Use the district watch for wind and weather reports.',
      'Shortwave',
    )
    delete h.wireUntil
  }
  h.scouted = []
  if (h.loan) h.loan--
  if (h.staff.includes('Mechanic')) {
    const i = c.stores.items
      .filter((v) => v.condition < 100)
      .sort((a, b) => a.condition - b.condition)[0]
    if (i) {
      i.condition = 100
      if (i.armor) i.armor = freshArmor()
      mail(
        c,
        'Workshop return · ' + i.id,
        'The mechanic restored ' + i.id + ' to serviceable condition overnight.',
        'Armory',
      )
    }
  }
  for (const m of [...c.inbox]) {
    const d = m.dispatch
    if (!d) continue
    const s = c.team.find((v) => v.id === d.person)
    if (d.answer) {
      if (d.follow === c.day) {
        if (s) followUp(c, m, s)
        delete d.follow
      }
      continue
    }
    if (d.kind === 'customs' && d.manifest && reopen(c, d.manifest)) {
      finish(m, 'Road reopened. Shipment returned to customs for the usual checks.')
      continue
    }
    if (d.kind === 'yard' && d.matter?.other != null && !c.team.some((v) => v.id === d.matter!.other)) {
      finish(m, 'Closed. Operator no longer on station.')
      continue
    }
    if ((d.person != null && !s) || (d.other != null && !c.team.some((v) => v.id === d.other))) {
      finish(m, 'Closed. Operator no longer on station.')
      continue
    }
    if (s && d.kind === 'treatment' && !s.days) {
      finish(m, 'Cleared after standard treatment.')
      continue
    }
    if (s && (d.kind === 'pay' || d.kind === 'review') && c.day > m.day + 1 && c.day < d.due) {
      morale(s, -6)
      peers(c, s).forEach((v) => morale(v, -5))
    }
    if (c.day >= d.due) {
      const fallback: Partial<Record<Kind, string>> = {
        inquiry: 'reinstate',
        weather: 'pass',
        customs: 'return',
        pay: 'refuse',
        review: 'refuse',
        leave: 'deny',
        relief: 'pass',
        retention: 'stand',
        parity: 'explain',
        rival: 'back',
        ...(d.matter?.kind === 'home' ? { yard: 'refuse' } : { yard: 'leave' }),
      }
      const key = fallback[d.kind]
      if (key) reply(c, d.serial, key)
      if (!d.answer) finish(m, d.kind === 'treatment' ? 'Field ward retained.' : 'Deadline passed.')
      if (key) mail(c, 'Deadline missed — ' + m.title, d.answer!, m.link)
    }
  }
  arrivals(c, (f) => {
    const detail = routes[f.client].name + ' · ' + contents(f) + ' · ' + cash(invoice(f)) + '. '
    if (f.state === 'Held') {
      mail(
        c,
        'Transit papers withheld — ' + f.id,
        detail +
          f.reason +
          (f.roadHold
            ? ' Reopening the road in Contracts by the deadline triggers another customs check.'
            : '') +
          ' The freight office needs instructions before ' +
          date(c.day + 2) +
          ' or the load goes back for a ' +
          cash(refund(f)) +
          ' credit.',
        'Freight',
        { serial: h.nextSerial++, kind: 'customs', manifest: f.id, due: c.day + 2 },
      )
    } else {
      mail(
        c,
        'Depot receipt — ' + f.id,
        detail + 'Quartermaster has signed for the shipment. Ready for issue in the Armory.',
        'Armory',
      )
    }
  })
  for (const s of c.team) {
    const t = signArticles(c, s)
    if (t.review && t.review <= c.day) {
      delete t.review
      dispatch(
        c,
        'review',
        'Promised pay review — ' + s.name,
        'A week ago you promised ' +
          last(s) +
          ' a hearing. The squad remembers. Another delay will be taken as a refusal.',
        'Personnel',
        2,
        s.id,
      )
    }
    if (!t.review && c.files[s.id].contract.due <= s.ops) grievance(c, s)
    if (!s.days) delete t.treated
    if (s.days && !t.treated && !openCase(c, 'treatment', s.id)) {
      dispatch(
        c,
        'treatment',
        'Medical referral — ' + s.name,
        s.injury +
          ' · ' +
          s.days +
          ' days off duty. ' +
          (s.recovery?.length
            ? s.recovery.map((w) => w.name + ' needs ' + (w.need ?? 'continued care')).join(' ')
            : 'A surgical team is taking referrals by rail to Trieste.') +
          ' Standard ward care is already paid. Permanent impairments stay on file.',
        'HQ',
        s.days,
        s.id,
      )
    }
    if (t.expires && t.expires <= c.day) {
      s.pay += 10
      t.bonus = t.hazard = t.expires = 0
      t.loyalty = clamp(t.loyalty - 10)
      mail(
        c,
        'Papers expired — ' + s.name,
        'Casual day rate now ' +
          cash(s.pay) +
          '. Field allowances ended and loyalty fell 10. Renew at HQ.',
        'HQ',
      )
    } else if (
      t.expires &&
      t.expires - c.day <= 3 &&
      !c.inbox.some(
        (m) =>
          m.dispatch?.kind === 'renew' && m.dispatch.person === s.id && m.dispatch.due === t.expires,
      )
    )
      dispatch(
        c,
        'renew',
        'Papers expiring — ' + s.name,
        'The border office needs fresh service papers by ' +
          date(t.expires) +
          '. Without them the operator switches to casual rates. HQ can amend the allowances.',
        'HQ',
        t.expires - c.day,
        s.id,
      )
    if (t.loyalty < 40) morale(s, -4)
    if (t.confidence < 40) morale(s, -2)
  }
  if (h.insuredUntil === c.day + 1)
    dispatch(
      c,
      'cover',
      'War risk renewal',
      'The underwriter in Trieste needs a cable today. The policy pays 70% of field hospital costs and surgery.',
      'Finances',
      1,
    )
  wire(c)
  const [client, runnerUp] = [...factions].sort((a, b) => h.work[b] - h.work[a])
  if (
    h.work[client] - h.work[runnerUp] >= 2 &&
    !h.retainer &&
    (!h.lastOffer || h.lastOffer + 14 <= c.day)
  ) {
    dispatch(
      c,
      'exclusive',
      'Eyes only — ' + client + ' retainer',
      {
        USA: 'The U.S. defence attaché',
        USSR: 'The Soviet military mission',
        Drevnik: 'The Interior Ministry',
      }[client] +
        ' has counted our paid patrols. They offer $800 in hard currency to stay off other payrolls for four days. The Orna bank will enforce the bond.',
      'Contracts',
      2,
    )
    c.inbox[0].dispatch!.client = client
    h.lastOffer = c.day
  }
}
