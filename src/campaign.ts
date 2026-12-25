import { recoverFire, settleFire } from './friendlyFire'
import { rollCall } from './mutiny'
import { loyalties, reckon, recoverTies } from './loyalties'
import { fieldDay, yardDay } from './yard'
import { evenings, livedThrough, leaveBase, newLife } from './lives'
import {
  finalOrders,
  finalist,
  progressAt,
  reputationGain,
  territorial,
  verdict,
  type Verdict,
  type WarProgress,
} from './war'
import { creditJob, groups, type Opponent } from './factions'
import { planOperation, letters } from './missionRoute'
import { forecast } from './environment'
import { aftermath, roadReport, type Aftermath } from './frontline'
import { captured as heldByOpponent, fieldReport } from './warfare'
import { requisition, warning } from './civilDefence'
import { forgetGrounds, siteKey } from './sites'
import { fieldSpec, missionTier } from './terrain'
import { routeShare } from './routeBattle'
import { judgeBonus, type Objective } from './bonus'
import { sourceFor, type Station } from './shortwave'
import { openFreight, type Manifest } from './freight'
import {
  type Management,
  civilCall,
  finish,
  type Dispatch,
  office,
  restoreManagement,
  signArticles,
  overhead,
  scheduled,
  trainingBoost,
  afterField,
  morning,
  bunks,
  grievance,
  mail,
} from './management'
export { mail } from './management'
import { contracts, fieldImpact, lapse, nextMorning, postBoard, startWorld, type World } from './world'
import { operationReturn } from './operations'
import { post } from './ledger'
export { post } from './ledger'
import {
  initialIssue,
  outfitted,
  reconcileMagazines,
  provision,
  emptyStores,
  toggleIssue,
  type Stores,
} from './logistics'
import { checkIn, type ReturnSheet } from './returns'
import { listings, purchase } from './market'
import { drills } from './drills'
import { timetable, holdClass, returnFromField } from './school'
import { offDuty, settleLinks, type Encounter } from './companyLife'
import { reflect, recoverMemories, archiveDepartures } from './debrief'
import { affinity } from './social'
import { invite, checkPromises } from './conversations'
import { fieldBonds, studyPairs, unpair, learnFromField } from './growth'
import {
  anniversary,
  bondChange,
  enlist,
  entry,
  gain,
  qualify,
  recordTour,
  register,
  suspended,
  trainingLimit,
  rememberWound,
  memberById,
  restoreCareers,
  type File,
} from './career'
import { labelOf, rating } from './attributes'
import {
  cash,
  campaignRules,
  type Rules,
  type Mission,
  type Plan,
  type Standing,
  type Faction,
  clamp,
  last,
  normalizeSoldierName,
  soldier,
  rank,
  type Soldier,
  type RecordBattle,
  type Ruin,
  weaponFamily,
} from './model'
import { sameSurvey, saveSector, type Sector } from './sector'
import { planRecovery, rescueReport, rescued } from './lifeline'
import { careHistory } from './triage'
import { recordNight } from './nights'
import { dressApplicants } from './wardrobe'
import { restoreAccount } from './reflections'
import { settleOutlook, unwind, hasBurden } from './aftercare'
import { recoverHistory, recordService, service } from './history'
import { injuryName } from './care'
import {
  aggravateRecovery,
  battleWoundNotes,
  closeOpenWounds,
  healthNote,
  holdRecovery,
  leaveFromWounds,
  medicalCost,
  shortenWounds,
  tickRecovery,
  worsenInfection,
  woundCareRevision,
} from './wounds'
import { blinded, easeSight, lastingNote, lastingRevision, persistSight } from './lasting'
import { archiveNet, type FieldTape } from './fieldNet'
import { lostLimbText } from './body'
import { Battle, hz, type Unit, type Outcome } from './sim'

export type Page =
  | 'Map'
  | 'Overview'
  | 'Inbox'
  | 'Contracts'
  | 'Personnel'
  | 'Recruitment'
  | 'Armory'
  | 'Training'
  | 'Finances'
  | 'Reports'
  | 'HQ'
  | 'Freight'
  | 'Shortwave'
export type Mail = {
  dispatch?: Dispatch
  archived?: boolean
  starred?: boolean
  day: number
  title: string
  body: string
  link: Page
  read: boolean
}
export type Result = {
  appearance?: Soldier['appearance']
  id: number
  name: string
  face: number
  shots: number
  hits: number
  kills: number
  status: string
  rating: number
  improvement?: string
  notes?: string[]
}
export type Report = {
  campaign?: { before: WarProgress; after: WarProgress }
  aftermath?: Aftermath
  // The client's optional goal, judged from the finished battle.
  objective?: Objective
  // Part of the fee, when only some stages were finished.
  share?: number
  field?: ReturnType<typeof fieldReport>
  source?: Station
  impact?: string
  fieldTape?: FieldTape
  supplies?: ReturnSheet
  crew?: ReturnType<typeof rescueReport>
  day: number
  record: RecordBattle
  outcome: Outcome
  reason: string
  income: number
  cost: number
  rep: number
  results: Result[]
  standing: Standing
}
export type Captive = {
  operation?: string
  soldier: Soldier
  by: Opponent
  since: number
  returnDay: number
}
export type Prisoner = {
  operation?: string
  guard?: string
  id: string
  name: string
  army: Opponent
  since: number
}
export interface Company {
  verdict?: Verdict
  companyName: string
  customSoldierNames?: true
  freight?: Manifest[]
  management: Management
  world: World
  stores: Stores
  encounters?: Encounter[]
  yard?: import('./annals').Yard
  files: Record<number, File>
  captives?: Captive[]
  prisoners?: Prisoner[]
  day: number
  funds: number
  ruins?: Partial<Record<number, Ruin[]>>
  sectors?: Partial<Record<number, Sector>>
  control: Partial<Record<number, Faction>>
  standing: Standing
  seed: number
  rep: number
  leader: number
  team: Soldier[]
  pool: Soldier[]
  fallen: Soldier[]
  retired?: Soldier[]
  deserted?: Soldier[]
  challenges?: import('./mutiny').Challenge[]
  next: number
  ledger: { day: number; text: string; amount: number }[]
  inbox: Mail[]
  reports: Report[]
  lifeline?: Report
  battle?: RecordBattle
  victories: number
}
// The storage key is shared with earlier desktop and browser campaigns.
export const key = 'blackridge.company.1986.v1'
export const companyNameLimit = 32
export function normalizeCompanyName(input: string) {
  return input.replace(/\s+/g, ' ').trim().slice(0, companyNameLimit).trimEnd()
}
const defaultCompany = 'Field Services Ltd'

export function renameSoldier(c: Company, id: number, input: string) {
  const s = memberById(c, id)
  const name = normalizeSoldierName(input)
  if (!s || c.battle || !name || s.name === name) return
  s.name = name
  c.customSoldierNames = true
}

// The first 1986 build saved full names in messages, accounts and replay plans
// as well as in the squad. Keep its IDs, attributes and battle history intact.
const formerNames: Record<string, string> = {
  Anja: 'Andrej',
  Amina: 'Moussa',
  Nora: 'Sean',
  Mira: 'Stefan',
  Awa: 'Idrissa',
  Maeve: 'Patrick',
}
// The standalone camera builds predate company stores and procedural recruits.
// Disambiguate their recordings once when copying the old, separate slot.
// Keep the logistics and Barracks builds' original version meanings.
export function loadPreviousCompany(raw: string): Company {
  const old: Company = JSON.parse(raw)
  if (
    old &&
    !old.stores &&
    ![...old.team, ...old.pool, ...old.fallen].some((s) => s.appearance || s.outlook || s.sleep)
  ) {
    for (const record of [old.battle, old.lifeline?.record, ...old.reports.map((r) => r.record)]) {
      if (record?.rules === '0.9.5') record.rules = '0.9.5-visual'
      else if (record?.rules === '0.9.6') record.rules = '0.9.6-visual'
    }
    return loadCompany(JSON.stringify(old))
  }
  return loadCompany(raw)
}
function readCompany(raw: string): Company | null {
  const saved = JSON.parse(raw)
  // Old builds wrote names into reports and messages too. Once a player can
  // supply those names, even an exact match may be intentional.
  const legacy = /\b(?:(?:Anja|Amina|Nora|Mira|Awa|Maeve)(?= )|Vardanian?\b|Blackridge\b)/g
  if (saved?.customSoldierNames || raw.search(legacy) === -1) return saved
  return JSON.parse(raw, (key, value) => {
    // The three-way campaign preview used the old country name as a balance key.
    if (value && typeof value === 'object' && 'Vardania' in value && 'USA' in value && 'USSR' in value) {
      value.Drevnik ??= value.Vardania
      delete value.Vardania
    }
    if (key === 'companyName' || typeof value !== 'string') return value
    return value.replace(legacy, (name: string, offset: number) => {
      if (name === 'Vardania' || name === 'Vardanian') return 'Drevnik'
      if (name !== 'Blackridge') return formerNames[name]
      if (key === 'from') return 'HQ'
      return !offset || value.slice(offset - 2, offset) === '. ' ? 'The company' : 'the company'
    })
  })
}
export function loadCompany(raw: string | null): Company {
  if (!raw) return createCompany()
  const c = restoreCareers(readCompany(raw) ?? createCompany())
  for (const s of [...c.team, ...(c.captives ?? []).map((v) => v.soldier)]) {
    if (c.files[s.id]) {
      recoverMemories(c, s, c.files[s.id])
      recoverTies(c, s)
      recoverFire(c, s)
    }
    restoreAccount(s)
  }
  c.companyName = normalizeCompanyName(c.companyName ?? '') || defaultCompany
  c.world ??= startWorld(c.control, c.day)
  if (!c.stores) {
    c.stores = emptyStores()
    provision(c)
  }
  if (!c.battle) reconcileMagazines(c)
  c.standing.Drevnik ??= 0
  for (const report of c.reports) report.standing.Drevnik ??= 0
  if (c.lifeline) c.lifeline.standing.Drevnik ??= 0
  restoreManagement(c)
  civilCall(c)
  return c
}
export const maxTeam = 12
export const strength = (c: Company) => c.team.length + (c.captives?.length ?? 0)
const attends = (c: Company, s: Soldier, deployed: number[]) =>
  s.training &&
  s.strike == null &&
  !s.stoodDown &&
  !s.restDay &&
  !s.days &&
  !deployed.includes(s.id) &&
  scheduled(c, s)
export const wages = (c: Company, deployed: number[] = []) =>
  c.team.reduce((sum, s) => sum + s.pay + (attends(c, s, deployed) ? 40 : 0), 0) +
  timetable(c, deployed).reduce((sum, v) => sum + v.cost, 0)
export const payroll = (c: Company, deployed: number[] = []) => wages(c, deployed) + overhead(c)
export function projection(c: Company) {
  let balance = c.funds
  return Array.from({ length: 7 }, (_, i) => {
    const day = c.day + i
    const lapsed = c.team.filter((s) => {
      const t = c.management.terms[s.id]
      return t?.expires && t.expires <= day
    }).length
    const spending = wages({ ...c, day }) + overhead(c, day) + 10 * lapsed
    balance -= spending
    return { day, spending, balance }
  })
}
export const available = (c: Company) =>
  c.pool.filter((s) => c.rep >= 30 || (c.files[s.id]?.contract.base ?? s.pay) <= 150)
export const bankrupt = (c: Company) =>
  c.funds < 0 || (!strength(c) && !available(c).some((s) => s.fee <= c.funds))
export function createCompany(seed = Math.floor(Math.random() * 4294967296), name = ''): Company {
  const founders = [soldier(0), soldier(1)]
  founders[0].bonds = { 1: 75 }
  founders[1].bonds = { 0: 75 }
  const c: Company = {
    companyName: normalizeCompanyName(name) || defaultCompany,
    management: office(),
    stores: emptyStores(),
    files: {},
    day: 1,
    funds: 8000,
    control: {},
    world: startWorld({}, 1),
    standing: { USA: 0, USSR: 0, Drevnik: 0 },
    rep: 0,
    leader: 0,
    team: founders,
    pool: [2, 3, 4, 5].map(soldier),
    next: 6,
    fallen: [],
    reports: [],
    victories: 0,
    seed,
    ledger: [{ day: 1, text: 'Founding capital', amount: 8000 }],
    inbox: [
      {
        day: 1,
        title: 'Field telex · Three offers of sponsorship',
        body: '14 MAR 86 / ORNA DISTRICT. Washington (CEDAR) and Moscow (VOLNA) are funding rival groups along the Orna. The Drevnik government (LINDEN) wants them off its roads. Reach rank 5 and give one office 50% influence to unlock its final operation. Win it to decide who governs Drevnik. The more work you do for one office, the harder its rivals will fight. Regular offers lapse at the end of the day. Operation Lifeline stays available until you take it.',
        link: 'Contracts',
        read: false,
      },
      {
        day: 1,
        title: 'Four operators seeking work',
        body: 'Four candidates have submitted their terms. A new shortlist arrives every four days. Check daily pay before signing. One more rifle could make a difference on the first deployment.',
        link: 'Recruitment',
        read: false,
      },
      {
        day: 1,
        title: 'Founding capital received',
        body: 'The founding partners have released $8,000. Wages are paid at the end of every day, even on rest days. Each deployment takes one day. A two-day contract reserves tomorrow for the follow-up. Keep a reserve for ammunition and medical costs.',
        link: 'Finances',
        read: false,
      },
    ],
  }
  provision(c)
  for (const s of c.team) {
    enlist(c, s)
    c.files[s.id].life = newLife(c, s)
  }
  dressApplicants(c.pool, founders, seed)
  for (const s of c.pool) register(c, s)
  for (const s of founders) signArticles(c, s)
  civilCall(c)
  grievance(c, founders[1], true)
  postBoard(c)
  return c
}
export function hire(c: Company, id: number) {
  const s = available(c).find((p) => p.id === id)
  if (
    !s ||
    c.battle ||
    (c.files[id] && suspended(c.files[id], c.day)) ||
    c.funds < s.fee ||
    strength(c) >= bunks(c)
  )
    return
  if (!c.team.length) c.leader = id
  c.team.push(s)
  initialIssue(c, s)
  enlist(c, s)
  c.files[s.id].life = newLife(c, s)
  signArticles(c, s)
  c.pool = c.pool.filter((p) => p !== s)
  post(c, 'Signed ' + s.name, -s.fee)
}
// Quick issue used by the automated career run. Draw from stores before
// ordering a replacement through the same finite supply networks as the UI.
export function equip(c: Company, id: number, item: number) {
  const s = c.team.find((v) => v.id === id)
  if (!s || c.battle) return
  const slot = item === -1 ? 'Vest' : 'Weapon'
  const model = item === -1 ? 0 : item
  if (slot === 'Vest' ? s.plates : s.guns.includes(model)) return
  let asset = c.stores.items.find((i) => i.holder == null && i.slot === slot && i.model === model)
  if (!asset) {
    if (openFreight(c).some((f) => f.items.some((i) => i.slot === slot && i.model === model))) return
    const importer = slot === 'Weapon' && [0, 3].includes(weaponFamily(model)) ? 2 : 1
    for (const network of [0, importer]) {
      const offer = listings(c, network).find((o) => o.slot === slot && o.model === model && o.left)
      if (!offer) continue
      asset = purchase(c, network, offer.key)
      break
    }
  }
  if (asset) toggleIssue(c, id, asset.id)
}
export const develop = gain
export const counsellingCost = 120
export const releaseCost = 600
export function counsel(c: Company, id: number) {
  const s = c.team.find((t) => t.id === id)
  if (!s || s.history?.counselledDay === c.day || c.funds < counsellingCost || c.battle) return
  if (!hasBurden(s)) return
  post(c, 'Counselling · ' + last(s), -counsellingCost)
  const history = service(s)
  recoverHistory(s, true)
  entry(
    register(c, s),
    c.day,
    'Character',
    'Attended counselling',
    'Follow-up care at company headquarters. ' + unwind(s, c.files[id], c.day, false, true),
  )
  history.counselledDay = c.day
}

function returned(c: Company, s: Soldier, since: number) {
  entry(
    register(c, s),
    c.day,
    'Service',
    'Returned from captivity',
    'Held for ' + (c.day - since) + ' days.',
  )
}
function repatriate(c: Company, entry: Captive) {
  c.captives = c.captives!.filter((v) => v !== entry)
  const s = entry.soldier
  if (s.sleep) delete s.sleep.cover
  returned(c, s, entry.since)
  if (!c.team.length) c.leader = s.id
  c.team.push(s)
  mail(
    c,
    last(s) + ' returned from captivity',
    s.name + ' is back with the company. Check fitness and issue replacement gear at the Armory.',
    'Personnel',
  )
}

export function releasePrisoner(c: Company, id: string) {
  if (c.battle) return
  const p = c.prisoners?.find((v) => v.id === id)
  if (!p) return
  c.prisoners = c.prisoners!.filter((v) => v !== p)
  mail(c, 'Prisoner repatriated', p.name + ' returned to ' + p.army + '.', 'Personnel')
}

export function secureReturn(c: Company, id: number, exchange?: string) {
  const held = c.captives?.find((v) => v.soldier.id === id)
  if (!held || c.battle) return
  if (exchange != null) {
    const p = c.prisoners?.find((v) => v.id === exchange && v.army === held.by)
    if (!p) return
    releasePrisoner(c, p.id)
  } else {
    if (c.funds < releaseCost) return
    post(c, 'Negotiated release · ' + last(held.soldier), -releaseCost)
  }
  repatriate(c, held)
}

export function advance(
  c: Company,
  deployed: number[] = [],
  social = true,
  nights = true,
  personal = true,
  groups = true,
  dissent: false | { field: Unit[]; results: Result[] } | undefined = undefined,
) {
  const resting = new Set(c.team.filter((s) => s.restDay).map((s) => s.id))
  const ward = new Set(c.team.filter((s) => s.days).map((s) => s.id))
  const order = requisition(c)
  const location = warning(c)?.location
  const assignment = order?.dispatch?.choice
  let treated = 0
  const classes = timetable(c, deployed)
  const scheduledTraining = new Set(c.team.filter((s) => attends(c, s, deployed)).map((s) => s.id))
  const points = trainingBoost(c)
  const quarters = c.management.visitors === c.day ? 0 : c.management.levels.Quarters * 4
  // Teachers spend the day in class too. Only the pupil is studying the skill.
  const classroom = new Map<number, import('./attributes').Attribute | undefined>()
  for (const { s, v, course } of classes) {
    classroom.set(s.id, drills[course.drill].skill)
    if (v) classroom.set(v.id, undefined)
  }
  const recovery = new Map<number, number>()
  const expense = wages(c, deployed)
  const overheadCost = overhead(c)
  if (expense) post(c, 'Daily pay & training', -expense)
  if (overheadCost) post(c, 'HQ, insurance & debt service', -overheadCost)
  const job = c.world.commitment
  if (job && job.due <= c.day) lapse(c)
  c.day++
  nextMorning(c)
  c.stores.sold = {}
  for (const message of checkPromises(c, deployed, classroom, scheduledTraining))
    mail(c, 'Personnel follow-up', message, 'Personnel')
  const occupied = deployed.concat(
    [...classroom.keys()],
    c.team.filter((s) => s.restDay).map((s) => s.id),
  )
  const offSchedule = c.team.filter((s) => s.training && !scheduledTraining.has(s.id)).map((s) => s.id)
  const lessons = studyPairs(c, [
    ...occupied,
    ...offSchedule,
    ...c.team.filter((s) => s.strike != null || s.stoodDown).map((s) => s.id),
  ])
  if (social) offDuty(c, occupied, scheduledTraining)
  for (const session of classes) {
    const result = holdClass(c, session)
    if (result) mail(c, last(session.s) + ' completed field school', result, 'Training')
    recovery.set(session.s.id, session.recovery)
    if (session.v) recovery.set(session.v.id, 18 + rating(session.v, 'Recovery') - 12)
  }
  for (const held of c.captives ?? []) anniversary(c, held.soldier)
  for (const s of c.team) {
    const file = register(c, s)
    anniversary(c, s)
    if (file.contract.due <= s.ops && c.day % 7 === 0) {
      s.morale = clamp(s.morale - 2 - Math.floor(file.traits.ambition / 4))
    }
    if (nights)
      recordNight(
        s,
        file,
        c.day,
        deployed.includes(s.id),
        scheduledTraining.has(s.id) || classroom.has(s.id),
      )
    if (deployed.includes(s.id)) continue
    unwind(s, file, c.day, scheduledTraining.has(s.id) || classroom.has(s.id))
    recoverHistory(s)
    if (s.history && s.history.trauma > 0 && file.traits.coping > 13)
      s.history.trauma = clamp(s.history.trauma - 1)
    easeSight(s)
    if (s.recovery) {
      if (s.recovery.some((w) => w.kind)) {
        if (!s.days && scheduledTraining.has(s.id)) holdRecovery(s, file.injuries, c.day)
        else tickRecovery(s, file.injuries, c.day)
        closeOpenWounds(s, file.injuries, c.day)
        if (s.recovery?.some((w) => w.infection)) {
          s.fitness = clamp(s.fitness - 6)
          worsenInfection(s, file.injuries, c.day)
        }
        if (s.days && c.management.levels.Infirmary)
          shortenWounds(s, c.management.levels.Infirmary, file.injuries, c.day)
      } else {
        s.recovery = s.recovery.filter((w) => --w.days > 0)
        if (!s.recovery.length) delete s.recovery
      }
    }
    if (s.days) {
      if (assignment === 'ward' && s.days > 1) {
        s.days--
        treated++
      }
      s.days--
      if (!s.days) {
        entry(
          file,
          c.day,
          'Medical',
          'Cleared for duty',
          s.injury + (s.recovery ? ' · Light duties recommended.' : ' · Returned to full duty.'),
        )
        s.injury = ''
        mail(
          c,
          last(s) + ' cleared for duty',
          'Medical check complete. ' +
            s.name +
            ' can be assigned to the next operation.' +
            (s.recovery ? ' Residual injuries still affect performance. Rest for full recovery.' : ''),
          'Personnel',
        )
      }
    } else if (scheduledTraining.has(s.id) && !s.restDay) {
      const skill = develop(s, 25 + points + (lessons.get(s.id) ?? 0), file, c.day)
      const cert = qualify(s, file, c.day)
      if (cert) mail(c, last(s) + ' qualified', cert + ' field assessment passed.', 'Personnel')
      if (skill)
        mail(
          c,
          last(s) + ' completed training',
          labelOf(skill) + ' has improved to ' + rating(s, skill) + '/20.',
          'Training',
        )
    }
    s.fitness = clamp(
      s.fitness +
        (recovery.get(s.id) ??
          (scheduledTraining.has(s.id) && !s.days && !s.restDay ? 15 : 35 + quarters) +
            (rating(s, 'Recovery') - 12)),
    )
    delete s.restDay
    s.morale = clamp(s.morale + 3)
  }
  if (personal && social && nights)
    evenings(c, deployed, resting, new Set([...classroom.keys(), ...scheduledTraining]), ward, groups)
  if (personal && social && nights && groups) yardDay(c, deployed)
  for (const entry of c.captives ?? []) if (c.day >= entry.returnDay) repatriate(c, entry)
  for (const prisoner of c.prisoners ?? [])
    if (c.day - prisoner.since >= 7) releasePrisoner(c, prisoner.id)
  if ((c.day - 1) % 4 === 0) {
    for (const candidate of c.pool) delete c.files[candidate.id]
    c.pool = []
    while (c.pool.length < 4) {
      const s = soldier(c.next++)
      if (
        !c.team.some((p) => p.face === s.face) &&
        !c.captives?.some((p) => p.soldier.face === s.face) &&
        !c.pool.some((p) => p.face === s.face)
      ) {
        c.pool.push(s)
        register(c, s)
      }
    }
    dressApplicants(c.pool, [...c.team, ...(c.captives ?? []).map((v) => v.soldier)], c.seed ^ c.day)
    mail(
      c,
      'New candidates available',
      'Your recruitment shortlist has been updated with four new offers.',
      'Recruitment',
    )
  }
  if (order && location) {
    if (!assignment) finish(order, 'No reply. The set stayed in reserve.')
    if (assignment === 'shelter') c.rep += 3
    const report =
      assignment === 'shelter'
        ? 'The wardens kept the shelter lit until first light. The district clerk sent a signed receipt. Company reputation +3.'
        : assignment === 'ward'
          ? 'The night shift ran until dawn. Patients given an extra day of care at HQ · ' +
            treated +
            '.'
          : assignment === 'field'
            ? 'The night detail took delivery of the set. The wardens issued hand lamps at the shelter.'
            : 'The set stayed in the shed. The wardens walked the shelter stairs with hand lamps. No fuel drawn.'
    mail(
      c,
      'All clear — ' + location,
      'District exchange, 0510Z. Power restored at ' + location + '. ' + report,
      'HQ',
    )
  }
  for (const s of c.team) if (s.stoodDown && --s.stoodDown === 0) delete s.stoodDown
  morning(c)
  if (groups && dissent !== false) rollCall(c, dissent)
  civilCall(c)
  postBoard(c)
}
export const offers = contracts

// The briefing and automated campaign runs use the same equipment, qualification
// and sector snapshot. The caller copies this draft when committing a deployment.
export function campaignPlan(
  c: Company,
  mission: Mission,
  team: Soldier[],
  orders: Pick<Plan, 'reserve' | 'reserveTrigger' | 'route' | 'start' | 'deputies' | 'preparations'>,
  rules: Rules = campaignRules,
) {
  if (team.some((s) => s.strike != null || s.stoodDown || c.deserted?.some((v) => v.id === s.id)))
    throw new Error('A member of the detail is unavailable for duty.')
  const key = siteKey(mission)
  const { reserveTrigger, preparations, ...settings } = orders
  // Sign only deployed operators' choices, by service number so changing
  // leader or calling reserves cannot transfer an order to someone else.
  const assigned: Plan['preparations'] = {}
  for (const { id } of team) {
    const order = preparations?.[id]
    if (order) assigned[id] = { ...order }
  }
  // Damage only fits the survey it was done to. Drop all of it together, or
  // rubble from one field would lie across the open ground of another.
  const ground = fieldSpec(
    c.seed,
    mission.map,
    missionTier(mission, c.rep),
    false,
    mission.site,
    rules,
    mission.ground,
  )
  const kept = c.sectors?.[key]
  const fits = kept ? sameSurvey(kept, ground) : !ground.ground
  const sector = fits ? kept : undefined
  const ruins = fits ? c.ruins?.[key] : undefined
  const plan = {
    ...settings,
    ...(Object.keys(assigned).length ? { preparations: assigned } : {}),
    field: { ...ground, inherited: sector?.inherited ?? !!(sector || ruins?.length) },
    mission,
    conditions: forecast(mission),
    ruins,
    sector,
    team: team.map((s) => {
      const draft = leaveBase(c, outfitted(c, s), team)
      const ties = loyalties(c, s, team)
      return ties ? { ...draft, ties } : draft
    }),
    ...(settings.reserve && !mission.rescue && reserveTrigger ? { reserveTrigger } : {}),
    ...(mission.front?.closedThrough
      ? {
          engineers: team
            .filter((s) => c.files[s.id].qualifications.includes('Engineer'))
            .map((s) => s.id),
        }
      : {}),
  } satisfies Plan
  const operation = planOperation(plan)
  const recovery = planRecovery(plan)
  return { ...plan, operation, ...(recovery ? { recovery } : {}) }
}

export function afterContract(standing: Standing, m: Mission, win: boolean): Standing {
  const next = { ...standing }
  next[m.client] = clamp(standing[m.client] + (win ? 2 : -1), -4, 4)
  const backer = groups[m.enemy].backer
  if (win && backer) next[backer] = clamp(standing[backer] - 1, -4, 4)
  return next
}
export function bulletin(m: Mission, outcome: Outcome) {
  if (m.rescue)
    return (
      (outcome === 'Secured'
        ? 'Both crew evacuated.'
        : outcome === 'Partial rescue'
          ? 'One crew member evacuated.'
          : 'Neither crew member evacuated.') + ' Sector control unchanged.'
    )
  if (!territorial(m)) return 'Sector control unchanged.'
  if (outcome === 'Timed out') return m.location + ' is contested.'
  const victor = outcome === 'Secured' ? m.client : groups[m.enemy].backer
  if (!victor) return m.location + ' is contested.'
  const holder = victor === 'Drevnik' ? 'The Drevnik government' : victor + '-backed forces'
  return holder + (victor === 'Drevnik' ? ' controls ' : ' control ') + m.location + '.'
}
function updateBonds(c: Company, deployed: Unit[]) {
  for (const s of [...c.team, ...(c.captives ?? []).map((v) => v.soldier)]) {
    const u = deployed.find((v) => v.s.id === s.id)
    for (const mate of deployed) {
      if (mate === u) continue
      const id = mate.s.id
      const attachment =
        mate.social && (mate.dead || mate.lost) ? affinity(u?.s ?? s, id) : (s.bonds?.[id] ?? 0)
      if (mate.dead || mate.lost) {
        if (attachment >= 50) {
          bondChange(c, s, mate.s, attachment, 0, mate.dead ? 'Killed in action.' : 'Medically retired.')
          const penalty = Math.min(s.morale, Math.round(attachment / 5))
          s.morale -= penalty
          mail(
            c,
            last(s) + ' lost a close teammate',
            last(mate.s) +
              (mate.dead ? ' died on the operation. ' : ' retired after the operation. ') +
              last(s) +
              ' lost ' +
              penalty +
              ' morale.',
            'Personnel',
          )
        }
        // Retain the last bond in the service file even after a friend is gone.
        if (s.bonds) {
          if (mate.social) s.bonds[id] = attachment
          else delete s.bonds[id]
        }
        if (s.history) delete s.history.resentment[id]
      } else if (u?.social && mate.social) {
        fieldBonds(c, s, u, mate)
      } else if (u) {
        const supported = u.mind.team.mates.get(id)?.helped ?? 0
        const aid =
          u.treatedBy === id ||
          mate.treatedBy === u.s.id ||
          u.evacuatedBy === id ||
          mate.evacuatedBy === u.s.id
        s.bonds ??= {}
        s.bonds[id] = clamp(
          attachment +
            (s.history?.resentment[id] ? -6 : 12) +
            Math.min(8, supported * 2) +
            (aid ? 20 : 0),
        )
        const tension = s.history?.resentment[id] ?? 0
        bondChange(c, s, mate.s, attachment - (u.s.history?.resentment[id] ?? 0), s.bonds[id] - tension)
      }
    }
  }
}

function status(u: Unit, s: Soldier) {
  if (u.reserve) return 'Reserve'
  if (u.dead) return 'Killed'
  if (u.lost) return 'Retired · ' + lostLimbText(u)
  if (blinded(u)) return 'Retired · Blind'
  const injury = s.days ? s.injury + ' · ' + s.days + 'd' : ''
  if (u.evacuatedAt != null) return 'Evacuated' + (injury ? ' · ' + injury : '')
  if (u.human.surrendered) return 'Surrendered' + (injury ? ' · ' + injury : '')
  return injury || (s.recovery?.length ? healthNote(s) : 'Unhurt')
}

function battleReason(b: Battle) {
  const m = b.plan.mission
  const win = b.outcome === 'Secured'
  if (b.plan.operation) {
    const { task, stops } = b.plan.operation
    const route = b.war?.phases.map((p) => p.zone).join(' → ') ?? 'A'
    const result = win
      ? 'Complete'
      : b.droppedFilm
        ? 'Film lost at F'
        : 'Stopped at ' + letters[b.leg] + ' · ' + stops[b.leg].name
    return operationReturn(task, win, b.leg) + ' ' + route + ' · ' + result + '.'
  }
  if (m.task) return operationReturn(m.task, win, b.leg) + (m.rescue ? ' ' + b.pickup + ' pickup.' : '')
  if (m.rescue) return 'Operation ' + m.name + ' · ' + b.pickup + ' pickup.'
  const retreat = b.war?.retreat
  if (retreat) {
    if (retreat.side && !win) return 'No operators remained when the patrol fell back.'
    return (retreat.side ? 'Patrol withdrew. ' : 'Company withdrew. ') + retreat.reason + '.'
  }
  if (b.outcome === 'Withdrawn') return 'Withdrawal acknowledged.'
  if (b.outcome === 'Timed out') return 'Time expired with the objective still contested.'
  if (b.progress.some((n) => n >= b.captureSeconds - 1e-8)) {
    if (b.war) return (win ? 'Your squad' : 'The patrol') + ' secured zone ' + b.war.current.zone + '.'
    if (!win) return 'The patrol captured zone A.'
    return m.map === 3 ? 'Your squad secured the mill.' : 'Your squad secured the junction.'
  }
  if (m.defend && b.time >= b.duration && win) return 'Your squad held the depot for the full minute.'
  return win ? 'The enemy patrol is out of action.' : 'No operators remain in the fight.'
}

export function settle(c: Company, b: Battle) {
  if (!b.outcome || !c.battle || c.battle.plan.mission.seed !== b.plan.mission.seed) return
  if (b.plan.mission.rescue && !b.plan.mission.task && c.lifeline) return
  const plan = structuredClone(b.plan)
  const win = b.outcome === 'Secured',
    m = b.plan.mission
  if (b.environment) {
    const lost = [...b.rubble, ...b.collapses.filter((e) => e.cause === 'Support').map((e) => e.area)]
    c.sectors ??= {}
    const key = siteKey(m)
    c.sectors[key] = saveSector(b)
    c.ruins ??= {}
    c.ruins[key] = [
      ...(b.plan.ruins ?? []),
      ...lost.map(({ x, y, w, d, kind, part, upper }) => ({ x, y, w, d, kind, part, upper })),
    ]
  }
  const partial = b.outcome === 'Partial rescue'
  // Finished stages of a longer job are paid even when the last one fails. A
  // final operation settles the war or it does not.
  const share = m.rescue || m.finale ? Number(win) : routeShare(b)
  const income = m.rescue
    ? (rescued(b) * m.pay) / 2
    : share < 1
      ? 10 * Math.round((m.pay * share) / 10)
      : m.pay
  // A deputy costs part of the fee, not part of the work.
  const done = b.deputy ? share / 0.8 + 1e-9 : share
  const before = progressAt(c, m.client)
  const previousFinalist = finalist(c)
  const old = rank(c.rep)
  const rep = partial ? 0 : win ? reputationGain(m) : -Math.min(done >= 0.5 ? 2 : 4, c.rep)
  c.rep += rep
  if (win) c.victories++
  const results: Result[] = []
  const deployed: number[] = []
  let cost = 0,
    medical = 0
  const roster = b.allies.filter((v) => v.convoyIndex == null)
  const participants = new Map(c.team.map((s) => [s.id, s]))
  const field = roster.filter((u) => !u.reserve)
  const roads = aftermath(b)
  const bonus = roads?.bonus ?? 0
  const supplies = checkIn(c, b, field)
  reconcileMagazines(c)
  if (b.revision >= 13 && !m.rescue) {
    for (const v of b.units)
      if (v.side && heldByOpponent(b, v)) {
        c.prisoners ??= []
        const guard = field.find((u) => u.s.id === v.human.guard)
        c.prisoners.push({
          operation: m.name,
          guard: guard?.s.name,
          name: v.s.name,
          army: m.enemy,
          since: c.day,
          id: c.day + '-' + v.s.id,
        })
        mail(
          c,
          'Prisoner in custody',
          v.s.name +
            ' surrendered. Release or exchange him under Personnel. Automatic repatriation in seven days.',
          'Personnel',
        )
      }
  }
  for (const u of roster) {
    const s = c.team.find((p) => p.id === u.s.id)!
    const file = register(c, s)
    const captured = heldByOpponent(b, u) && !u.lost
    const notes: string[] = b.revision >= 14 ? careHistory(u, field) : []
    if (b.war && !u.reserve) {
      if (u.slot >= plan.team.length - plan.reserve) notes.push('Called from reserve')
      const call = b.war.moments.find((e) => e.cue === 'Reserve call' && e.subject === s.id)
      if (call) notes.push(call.text)
      for (const v of b.units)
        if (v.side && v.human.guard === s.id && heldByOpponent(b, v))
          notes.push('Took custody of ' + v.s.name)
      if (roads?.operatorId === s.id) notes.push('Road reopened · ' + cash(bonus))
    }
    if (!u.reserve) {
      deployed.push(s.id)
      s.ops++
      if (u.social && s.promiseEffect && --s.promiseEffect.deployments <= 0) delete s.promiseEffect
      rememberWound(s, u, file, c.day)
      if (b.revision >= lastingRevision) persistSight(s, u)
      if (b.revision >= woundCareRevision && (u.wounds.length || s.recovery?.some((w) => w.kind))) {
        const prior = !u.lost && !u.dead && !blinded(u) ? (s.recovery?.filter((w) => w.kind) ?? []) : []
        const written = u.wounds.length
          ? battleWoundNotes(
              u.wounds,
              u.lost || u.dead || blinded(u)
                ? 0
                : leaveFromWounds(u.wounds, u.down, u.blood, u.bleeding, u.evacuatedAt != null),
              c.day,
              m.name,
              b.time,
            )
          : []
        if (!u.lost && !u.dead && !blinded(u)) {
          s.recovery ??= []
          for (const row of written) s.recovery.push(row.recovery)
          if (prior.length)
            aggravateRecovery(
              s,
              prior,
              new Set(u.wounds.map((w) => w.part)),
              !!u.down,
              file.injuries,
              c.day,
            )
        }
        file.injuries ??= []
        for (const row of written) {
          file.injuries.push(row.record)
          notes.push(row.note)
          entry(
            file,
            c.day,
            'Medical',
            row.name,
            m.name + ' · ' + row.need + ' · ' + row.days + ' days of care.',
          )
        }
      }
      s.kills += u.kills
      if (!u.s.equipment) cost += (u.shots + u.duds) * 2
      s.fitness = clamp(s.fitness - 20 - u.fatigue * 0.28)
      s.morale = clamp(s.morale + (partial ? 0 : win ? 8 : -12) - (u.down ? 10 : 0))
      if (u.dead) {
        c.fallen.unshift(s)
        c.team = c.team.filter((p) => p.id !== s.id)
      } else if (u.lost || (b.revision >= lastingRevision && blinded(u))) {
        s.injury = u.lost ? 'Lost ' + lostLimbText(u) : 'Blinded'
        c.retired ??= []
        c.retired.unshift(s)
        c.team = c.team.filter((p) => p.id !== s.id)
        medical += 225
        mail(
          c,
          last(s) + ' medically retired',
          s.name +
            (u.lost
              ? ' survived the operation with the loss of their ' +
                lostLimbText(u) +
                '. Their service record is filed under Personnel.'
              : ' survived the operation without useful sight. Their service record is filed under Personnel.'),
          'Personnel',
        )
      } else if (u.injury || (b.revision >= lastingRevision && (u.eyes || lastingNote(s)))) {
        s.days =
          b.revision >= woundCareRevision
            ? leaveFromWounds(u.wounds, u.down, u.blood, u.bleeding, u.evacuatedAt != null)
            : (u.down ? 3 : 1) + (u.bleeding > 0.7 || u.blood < 65 ? 1 : 0)
        if (b.revision < woundCareRevision && u.evacuatedAt != null) s.days = Math.max(1, s.days - 1)
        const worst = u.wounds.reduce<(typeof u.wounds)[number] | undefined>(
          (a, w) => (!a || w.severity > a.severity ? w : a),
          undefined,
        )
        s.injury = worst ? injuryName(worst) : u.injury || lastingNote(s) || 'Wounded'
        if (b.revision >= 12 && b.revision < woundCareRevision) {
          for (const w of u.wounds) {
            if (w.severity < 0.18) continue
            s.recovery ??= []
            s.recovery.push({
              part: w.part,
              limb: w.limb,
              name: injuryName(w),
              severity: Math.min(0.35, w.severity * (w.dressed ? 0.32 : 0.46)),
              days: s.days + Math.ceil(w.severity * 2),
            })
          }
        }
        medical += b.revision >= woundCareRevision ? medicalCost(u.wounds, u.down) : u.down ? 225 : 85
      }
      if (b.revision >= woundCareRevision && s.recovery?.some((w) => w.aggravated)) {
        const reopened = s.recovery.some((w) => w.aggravated && w.fieldCare === 'untreated')
        s.days = Math.max(s.days, reopened || u.down ? 3 : 1)
        if (!s.injury) {
          const worst = s.recovery.find((w) => w.aggravated)
          if (worst) s.injury = worst.name
        }
      }
    }
    if (b.revision >= 13 && !u.reserve && !u.dead && !u.lost && !blinded(u)) {
      if (u.evacuations) notes.push('Medical evacuations · ' + u.evacuations)
      notes.push(...recordService(s, u, field, c.day, captured))
      if (s.history && s.history.trauma > 0 && u.breakdowns && file.traits.coping > 14)
        s.history.trauma = clamp(s.history.trauma - 2)
      if (captured) {
        s.training = false
        c.captives ??= []
        c.captives.push({
          operation: m.name,
          soldier: s,
          by: m.enemy,
          since: c.day,
          returnDay: c.day + 6,
        })
        c.team = c.team.filter((v) => v !== s)
        mail(
          c,
          last(s) + ' taken prisoner',
          m.enemy + ' holds ' + s.name + '. Arrange release or an exchange under Personnel.',
          'Personnel',
        )
      }
    }
    const improvement =
      !captured && !u.dead && !u.lost && !blinded(u) && !u.reserve
        ? develop(s, win ? 50 : 30, file, c.day)
        : undefined
    results.push({
      id: s.id,
      name: s.name,
      face: s.face,
      appearance: s.appearance,
      shots: u.shots,
      hits: u.hits,
      kills: u.kills,
      status: captured ? 'POW · ' + m.enemy : status(u, s),
      ...(notes.length ? { notes } : {}),
      rating: u.reserve
        ? 0
        : clamp(
            5.5 +
              u.helped * 0.9 +
              u.evacuations * 0.6 +
              u.hits * 0.61 +
              u.pins * 0.004 +
              (win ? 1 : 0) +
              u.hold * 0.15 -
              (u.down ? 1 : 0),
            1,
            10,
          ),
      improvement: improvement ? labelOf(improvement) : undefined,
    })
  }
  if (b.revision >= 12) updateBonds(c, field)
  if (!c.team.some((s) => s.id === c.leader)) c.leader = c.team[0]?.id ?? -1
  const impact = fieldImpact(c, m, b.outcome, b.rubble.length + b.collapses.length, b.leg, done)
  if (!partial) c.standing = afterContract(c.standing, m, win)
  // A client can pay for one post-operation survey at the depot or a damaged site.
  const survey =
    win && !m.rescue && (m.map === 1 || b.collapses.length || b.rubble.length)
      ? field
          .filter(
            (u) => !u.down && !u.dead && !u.lost && c.files[u.s.id].qualifications.includes('Engineer'),
          )
          .sort((a, b) => rating(b.s, 'Explosives') - rating(a.s, 'Explosives'))[0]
      : undefined
  const allowance = survey ? rating(survey.s, 'Explosives') * 10 : 0
  if (survey) {
    post(c, 'Site inspection · ' + last(survey.s), allowance)
    const note = 'Explosives survey · ' + cash(allowance)
    const result = results.find((v) => v.id === survey.s.id)!
    ;(result.notes ??= []).push(note)
    entry(c.files[survey.s.id], c.day, 'Service', 'Site inspection', m.name + ' · ' + note)
  }
  const objective = judgeBonus(b)
  const goal = objective?.pay ?? 0
  if (goal) post(c, 'Side goal · ' + objective!.kind, goal)
  if (bonus) post(c, 'Road clearance · ' + m.location, bonus)
  if (income)
    post(
      c,
      m.name +
        ' · ' +
        m.client +
        (share < 1 && !m.rescue ? ' · ' + Math.round(share * 100) + '% of the fee' : ''),
      income,
    )
  cost += medical
  if (cost) post(c, m.name + (supplies ? ' · treatment' : ' · medical & ammunition'), -cost)
  const weight = creditJob(
    c.management.influence,
    m,
    // Part of a fee pays wages. It wins nobody the war.
    win || m.rescue ? income : 0,
    results.reduce((sum, row) => sum + row.kills, 0),
  )
  cost += afterField(
    c,
    field.map((u) => participants.get(u.s.id)!),
    m,
    win,
    weight,
    medical,
  )
  c.reports.unshift({
    campaign: { before, after: progressAt(c, m.client) },
    aftermath: roads,
    field: fieldReport(b),
    source: sourceFor(c, m),
    impact,
    fieldTape: archiveNet(b, hz),
    ...(supplies ? { supplies } : {}),
    ...(m.rescue ? { crew: rescueReport(b) } : {}),
    day: c.day,
    income: income + allowance + bonus + goal,
    ...(objective ? { objective } : {}),
    ...(share && share < 1 && !m.rescue ? { share } : {}),
    cost,
    rep,
    results,
    standing: { ...c.standing },
    record: { rules: b.rules, plan, commands: b.orders, tick: b.tick },
    outcome: b.outcome,
    reason: battleReason(b),
  })
  for (const u of field) {
    const row = results.find((v) => v.id === u.s.id)!
    const s = participants.get(u.s.id)!
    if (u.dead || u.lost || blinded(u))
      unpair(c, s, u.dead ? 'Killed in action.' : 'Medical retirement.')
    learnFromField(c, s, u, row)
    recordTour(c, s, u, b, c.reports[0], row)
    reflect(c, s, u, field, row)
    const f = c.files[s.id]
    if (c.team.includes(s) && row.improvement && rating(s, s.focus) >= trainingLimit(f, s.focus))
      mail(
        c,
        last(s) + ' reached his training limit',
        labelOf(s.focus) + ' is at its maximum. Choose another skill in Development.',
        'Personnel',
      )
  }
  if (b.revision >= 26) settleOutlook(c, field, results, b.revision)
  if (b.revision >= 25) returnFromField(c, field, results)
  if (b.revision >= 24) settleLinks(c, field, results)
  if (b.revision >= 23) archiveDepartures(c)
  if (b.revision >= 46) livedThrough(c, field, results)
  if (b.revision >= 48) reckon(c, field, results, b.revision >= 53)
  if (b.revision >= 53) settleFire(c, field, results, b.revision)
  if (b.revision >= 61) fieldDay(c, field)
  // Keep the one-time rescue available after it ages out of the recent reports.
  if (m.rescue && !m.task) c.lifeline = c.reports[0]
  c.reports.length = Math.min(c.reports.length, 30)
  forgetGrounds(c)
  const decided = win && m.finale && c.battle.plan.mission.finale && previousFinalist === m.client
  if (decided) c.verdict = verdict(c, m)
  delete c.battle
  advance(
    c,
    deployed,
    b.revision >= 24,
    b.revision >= 27,
    b.revision >= 46,
    b.revision >= 48,
    b.revision >= 51 ? { field, results } : false,
  )
  if (b.revision >= 22) {
    const caller = invite(c)
    if (caller)
      mail(
        c,
        last(caller) + ' wants a word',
        caller.name +
          ' · “' +
          c.files[caller.id].request!.quote +
          '” Open Personnel → Personality to reply.',
        'Personnel',
      )
  }
  mail(
    c,
    'Operation ' + m.name + ' · ' + b.outcome,
    bulletin(m, b.outcome) +
      (roads ? ' ' + roadReport(roads) : '') +
      (objective ? ' Side goal · ' + objective.kind + (objective.met ? ' met.' : ' missed.') : '') +
      ' Field return ' +
      cash(income + allowance + bonus + goal - cost) +
      ' before payroll. ' +
      results.filter((r) => r.status === 'Killed').length +
      ' killed. Review individual performance and the battle replay.',
    'Reports',
  )
  if (rank(c.rep) > old)
    mail(
      c,
      'Reputation increased',
      'Your company is now rank ' +
        rank(c.rep) +
        (rank(c.rep) === 2
          ? '. Veteran contractors will now consider joining.'
          : rank(c.rep) === 3
            ? '. You can install a direction finder at HQ under Facilities.'
            : rank(c.rep) === 5 && !c.verdict
              ? '. Give one client 50% influence to unlock their final operation.'
              : '. Larger operations are available.'),
      'Contracts',
    )
  const side = finalist(c)
  if (decided)
    mail(
      c,
      m.client + ' wins the war',
      finalOrders[m.client].ending +
        ' Your campaign record is filed under Reports. Further contracts are free play.',
      'Reports',
    )
  else if (side && (side !== previousFinalist || m.finale))
    mail(
      c,
      side + ' · Final operation available',
      'Operation ' +
        finalOrders[side].name +
        ' is on the Contracts board. A victory will decide the war for ' +
        side +
        '. You can still work for another client.',
      'Contracts',
    )
}
