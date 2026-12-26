import { applyRisk } from './risk'
import { closeIn, pause, pauseCap, rounds } from './cadence'
import { setOff, waitsToGo } from './idle'
import { answerCount } from './aftermath'
import { covering, leaving, wordDelay } from './withdrawal'
import { hearWord, runPosts, takePosts } from './posts'
import { planStart, runStart } from './startline'
import { baseFire } from './plays'
import { areaFire, areaLane } from './areaFire'
import { dodgeGrenade, escapeFire, fleeing, running, skirtFire } from './instinct'
import { blockAngle, currentContact } from './perception'
import { raisedBy } from './posture'
import { cancelPeek } from './firingPeek'
import { resisting } from './resolve'
import { aimedAtAlly, feudTarget, standDown, turnedOn } from './feud'
import { chooseWeapon } from './readiness'
import { followUp, lastSighting, recordFire, spaceBurst } from './suppression'
import { breach, type Breach } from './demolition'
import {
  advanceOrdnance,
  considerKit,
  emptyOrdnance,
  holsterSidearm,
  issueCarriedKit,
  issuePatrolKit,
  reloadSidearm,
  pistolOut,
  rifleDry,
  sidearmOf,
  choking,
  issueSpecials,
  noSpecials,
} from './ordnance'
import { combatRole, suppressing, type Suppression } from './combatRoles'
import { deployField } from './deployment'
import { original } from './bounds'
import { recordStride } from './locomotion'
import type { Stop } from './missionRoute'
import { inObjective, openStop } from './routeBattle'
import { lying, patrolStance } from './stance'
import { trainFor } from './callings'
import { assignErrands, callingOrder, runErrands } from './patrolTactics'
import { escapeFire as leaveFire, quietStart, springTrap, watchLull } from './momentum'
import { duration, timedDefense, updateObjective } from './operations'
import { direct, type Cut } from './director'
import { knownDown } from './cooperation'
import { Warfare } from './warfare'
import { checkWeapon, fieldOutlook, observePressure, type FieldOutlook } from './outlook'
import { sampleContacts } from './fallContacts'
import { liaisonCues, type Cue, type FieldCall } from './fieldNet'
import { recordFix } from './experience'
import { recordPool } from './trauma'
import { eject } from './spent'
import { burstSize, steadyShot, shotFactor, witnessed, fieldStudy, type FieldStudy } from './drills'
import { impressions, type Impressions } from './impressions'
import { socialState, type Social } from './social'
import { flareEvent } from './flare'
import { edge } from './attributes'
import { restorePiles } from './sector'
import { fieldConditions, weatherEvent } from './weather'
import { daylight, Environment, forecast } from './environment'
import { overwatch, checkPost } from './buildings'
import { beginDrill, beginRescueDrill, drillResult, needsAid } from './triage'
import {
  beacon,
  convoy,
  crewMember,
  handoff,
  pickupPoint,
  rescueLimit,
  rescued,
  rescueTitle,
  strand,
} from './lifeline'
import { type VoiceCue } from './voice'
import { advanceDrag, releasePatient, type Drag } from './evacuation'
import { rally } from './rally'
import { humanState, recover, takingRefuge, type Human } from './human'
import { settleStructures, type Collapse, type Pending } from './collapse'
import { freshArmor, type Armor } from './armor'
import { record, type Shot } from './ballistics'
import {
  advanceClearance,
  advanceReload,
  beginReload,
  cycle,
  issue,
  type Feed,
  type Fault,
  type WeaponEvent,
} from './feed'
import { loadKg, settleWeapon, malfunction, kick } from './handling'
import type { Handover } from './command'
import { formationPoint, inCommand, squadState, succeed, type SquadState } from './squad'
import { moveUnit } from './motion'
import { offerCover, radioMode, updateTeam, type TeamCall } from './team'
import { launchPoint, shotHeight } from './posture'
import { finishResponse, hesitating, recordResponse } from './psychology'
import {
  arsenalRevision,
  lifelike,
  clamp,
  last,
  random,
  soldier,
  weapons,
  type RecordBattle,
  campaignRules,
  openBattles,
  warfareRules,
  warfareVersions,
  mixedPatrol,
  patrolKit,
  currentRules,
  livingRules,
  type Rules,
  type Command,
  type ReserveTrigger,
  type Order,
  type Route,
  type Plan,
  type Preparation,
  type Soldier,
  type Temperament,
  temperaments,
  weaponFamily,
  seasoned,
} from './model'
import {
  arena,
  fileBoxes,
  radius,
  objective,
  Paths,
  distance,
  clear,
  altitude,
  sight,
  type Box,
  type Point,
} from './arena'
import { advanceRounds, fly, vitals, type Impact } from './physics'
import { checkingFlank } from './attention'
import { underFire } from './firePressure'
import { waitForFooting } from './fireDiscipline'
import { createMind, maintain, note, reaction, type Message, type Source } from './perception'
import { lookAt, recordIntent } from './judgment'
import { think, turn, hear, blocked, sidestep } from './tactics'
import { cancelAid, assess, exposedToEnemy, impairment, treat, type Aid, type Wound } from './care'
import {
  markWound,
  slipDressings,
  startingBlood,
  tendInfection,
  woundControlRevision,
  woundDepthRevision,
} from './wounds'
import { keepGuide, lastingRevision, noticeWounds, sightLoss, startSight } from './lasting'
import { generateLooks } from './wardrobe'
import { aimHeight, eyeHeight, type Limb, type Part, type Stance } from './body'
export const hz = 40,
  limit = 135,
  captureTime = 12,
  extendedCaptureTime = 18,
  // A UI navigation increment, never an outcome or a mission deadline.
  skipSeconds = 60
const localNames = [
  'Davor Kral',
  'Boris Vuk',
  'Ivo Petric',
  'Milan Drak',
  'Velko Bosic',
  'Marko Jelic',
  'Sten Kovac',
  'Luka Baric',
  'Filip Radan',
  'Pavel Boro',
  'Viktor Lukic',
  'Dino Zoric',
  'Branko Vidic',
  'Lazlo Maric',
]
const aircrew = {
  USA: { names: ['Aaron Mills', 'Owen Drake'], origin: 'United States' },
  USSR: { names: ['Lev Antonov', 'Ivan Melnik'], origin: 'Soviet Union' },
  Drevnik: { names: ['Ivan Radic', 'Tomas Brin'], origin: 'Drevnik' },
}
const patrolNames = {
  USA: [
    'Mills',
    'Davis',
    'Hicks',
    'Dean',
    'Brooks',
    'Hart',
    'Wells',
    'Holt',
    'Lucas',
    'Grant',
    'Frost',
    'Cruz',
    'Long',
    'Jones',
  ],
  USSR: [
    'Volkov',
    'Zorin',
    'Popov',
    'Pavlov',
    'Antonov',
    'Gusev',
    'Fomin',
    'Lebedev',
    'Smirnov',
    'Zhukov',
    'Sorokin',
    'Volin',
    'Bely',
    'Morozov',
  ],
}
type Side = 0 | 1
export type TerrainEvent = 'door' | 'floor change' | 'smoke'
export type Event = {
  cue?: 'Reserve call' | 'Reserves' | 'Withdrawal' | 'Surrender' | 'Custody' | 'Control' | 'Relocation'
  terrain?: TerrainEvent
  handover?: boolean
  decision?: boolean
  signal?: number
  subject?: number
  time: number
  text: string
  tone: 'good' | 'bad' | 'neutral'
}

export interface Unit extends Point, Feed {
  stair?: { from: Point; to: Point; progress: number }
  post?: Point
  reflection?: FieldOutlook
  study?: FieldStudy
  impressions?: Impressions
  social?: Social
  human: Human
  squad: SquadState
  s: Soldier
  preparation?: Preparation
  side: Side
  reserve: boolean
  target?: Unit
  suppression?: Suppression
  burstHeight?: number
  assaulting?: boolean
  memory?: Point
  memoryTime: number
  face: number
  goal: Point
  path: Point[]
  travel: number
  readonly mag: number
  readonly ammo: number
  fault?: Fault
  duds: number
  heat: number
  rise: number
  drift: number
  balance: number
  velocity: Point
  reload: number
  cool: number
  aimed: number
  burst: number
  shots: number
  hits: number
  kills: number
  pins: number
  hold: number
  stress: number
  fatigue: number
  state: string
  down: boolean
  dead: boolean
  injury?: Part
  trauma: number
  moving: boolean
  nextThink: number
  cover?: Point
  slot: number
  trait: Temperament
  stance: Stance
  previousStance?: Stance
  stanceAt: number
  advancing: boolean
  pinned: boolean
  panickedUntil: number
  ralliedAt: number
  nextCover: number
  leaveAt: number
  nextCall: number
  lastThreat: number
  mind: ReturnType<typeof createMind>
  message?: Message
  source?: Source
  heading: number
  wounds: Wound[]
  infection?: number
  stunnedUntil: number
  pain: number
  convoyIndex?: number
  deathAt?: number
  pressureAt?: number
  compression?: Unit
  evacuatedBy?: number
  kit: boolean
  medic: boolean
  sparesMedical: number
  traumaBag: boolean
  charges: number
  sidearm?: import('./ordnance').SidearmCarry
  sideMag: number
  sideSpare: number[]
  drawn: 'rifle' | 'sidearm'
  frags: number
  smokes: number
  specials: Record<import('./ordnance').Special, number>
  nextThrow: number
  lastThrow: number
  blasted?: number
  burned?: number
  // Clear ground beside a fire, until the way back to the goal is safe.
  escape?: Point
  breach?: Breach
  drag?: Drag
  draggedBy?: Unit
  evacuatedAt?: number
  evacuations: number
  spokeAt: number
  friendlyHits: number[]
  feud?: import('./feud').Decision
  deliberateWound?: boolean
  breakdowns: number
  nextTrigger: number
  aid?: Aid
  nextAid: number
  duckUntil: number
  threatAngle: number
  nextShift: number
  helped: number
  lastDrop: number
  lastTreatment?: number
  shelteredAt?: number
  shelteredBy?: number
  treatedAt?: number
  treatedBy?: number
  injuries: Limb[]
  lost?: Limb
  eyes?: { left: number; right: number }
  attacker?: Unit
  blood: number
  bleeding: number
  // Set by the risk of the contract. Absent under rules before v0.46.0.
  hardy?: boolean
  scatter?: number
  aimDelay?: number
  conscious: number
  helmet: number
  armor: Armor
  readonly plates: { front: number; back: number }
  shotLog: Shot[]
  jam: number
  jams: number
  fell: number
  // Who knelt beside him and found him dead, and how many have set out to.
  pronounced?: { by: number; at: number }
  checks?: number
  woundTime: number
  lastShot: number
  movingTime: number
}
export interface Round extends Point {
  intended?: Unit
  shot: Shot
  z: number
  vx: number
  vy: number
  vz: number
  from: Unit
  energy: number
  near: Set<Unit>
  pierced: Set<Box>
  sidearm?: boolean
  credited?: boolean
  fragmentPass?: Set<import('./collapse').Fragment>
  roofPass?: Map<NonNullable<import('./arena').Box['roof']>, Set<number>>
  passages?: Map<Unit, import('./passages').Passage[]>
}
export type Streak = {
  a: Point
  b: Point
  z: number
  end: number
  when: number
  side: Side
  impact: boolean
}
export type Outcome = 'Partial rescue' | 'Secured' | 'Defeated' | 'Withdrawn' | 'Timed out'
const active = (u: Unit) => !u.down && !u.reserve
const rifleStillUsable = (u: Unit) => !!(u.mag || u.ammo) && u.jam <= 2.4
export function makeUnit(
  s: Soldier,
  side: Side,
  i: number,
  n: number,
  route: number,
  reserve = false,
  legacyFeed = false,
): Unit {
  const lane = (i % 6) - (Math.min(n, 6) - 1) / 2
  const angle = (2 * Math.PI * i) / n
  return {
    s,
    side,
    reserve,
    x: side ? 93 + Math.floor(i / 6) * 2 : 7 - Math.floor(i / 6) * 2,
    y: 35 + lane * 4.25 + route + Math.floor(i / 6) * 1.5,
    goal: {
      x: 50 + (side ? 1 : -1) * (3 + Math.cos(angle) * 2),
      y: 35 + lane * 2.25 + Math.floor(i / 6) * 1.25,
    },
    face: side ? Math.PI : 0,
    memoryTime: 0,
    squad: squadState(),
    mind: createMind(),
    human: humanState(),
    path: [],
    travel: 0,
    // Versioned default also applies to patrols without a company inventory.
    ...issue(side, i, legacyFeed && s.gun === 3 ? 45 : weapons[s.gun].mag, s.equipment?.magazines),
    get mag(): number {
      return (this.inserted?.rounds ?? 0) + (this.chamber || this.blockedRound ? 1 : 0)
    },
    get ammo(): number {
      return this.spares.reduce((n, m) => n + m.rounds, 0)
    },
    heat: 0,
    duds: 0,
    rise: 0,
    drift: 0,
    balance: 1,
    velocity: { x: 0, y: 0 },
    reload: 0,
    cool: 0,
    aimed: 0,
    burst: 0,
    shots: 0,
    hits: 0,
    kills: 0,
    pins: 0,
    hold: 0,
    stress: 0,
    fatigue: (100 - s.fitness) * 0.55,
    state: reserve ? 'Reserve' : 'Deploying',
    down: false,
    dead: false,
    trauma: 0,
    moving: false,
    nextThink: i * 0.042,
    slot: i,
    trait: s.temperament ?? temperaments[s.face % temperaments.length],
    stance: 'Standing',
    stanceAt: 0,
    advancing: false,
    pinned: false,
    panickedUntil: 0,
    ralliedAt: -8,
    nextCover: 0,
    leaveAt: 0,
    nextCall: 0,
    lastThreat: -6,
    heading: side ? Math.PI : 0,
    wounds: [],
    stunnedUntil: -1,
    pain: Math.min(
      30,
      (s.recovery ?? []).reduce((n, w) => n + w.severity * 48, 0) +
        (s.limits?.limp ? 6 : 0) +
        (s.limits?.grip ? 4 : 0) +
        (s.sight ? Math.max(s.sight.left, s.sight.right) * 8 : 0),
    ),
    kit: (s.equipment?.dressings ?? 1) > 0,
    medic: false,
    traumaBag: false,
    charges: 0,
    sideMag: 0,
    sideSpare: [],
    drawn: 'rifle',
    frags: 0,
    smokes: 0,
    specials: noSpecials(),
    nextThrow: 0,
    lastThrow: -20,
    sparesMedical: Math.max(0, (s.equipment?.dressings ?? 0) - 1),
    evacuations: 0,
    spokeAt: -10,
    friendlyHits: [],
    breakdowns: 0,
    nextTrigger: 0,
    nextAid: 0,
    duckUntil: -1,
    threatAngle: 0,
    nextShift: 0,
    helped: 0,
    lastDrop: -1,
    injuries: [],
    blood: 100,
    bleeding: 0,
    conscious: 100,
    helmet: s.equipment?.helmet ?? 0,
    armor: s.equipment?.armor ? structuredClone(s.equipment.armor) : freshArmor(),
    get plates() {
      return { front: Math.min(...this.armor.front), back: Math.min(...this.armor.back) }
    },
    shotLog: [],
    jam: 0,
    jams: 0,
    fell: 0,
    woundTime: -10,
    lastShot: -10,
    movingTime: 0,
  }
}
export class Battle {
  tick = 0
  get time() {
    return this.tick / hz
  }
  get timed() {
    return Number.isFinite(this.duration)
  }
  get remainingTicks() {
    return Math.max(0, Math.ceil(this.duration * hz) - this.tick)
  }
  cut?: Cut
  war?: Warfare
  environment?: Environment
  boxes
  paths
  rng
  units: Unit[] = []
  handovers: Handover[] = []
  // When a patrol on its posts first met somebody, and when it went back in.
  garrison: { alarm?: number; counter?: number } = {}
  signals: TeamCall[] = []
  rounds: Round[] = []
  ordnance = emptyOrdnance()
  traces: Streak[] = []
  events: Event[] = []
  fieldCalls: FieldCall[] = []
  net(cue: Cue, u?: Unit, detail?: string, sighting?: Point) {
    if (this.plan.adversary || this.plan.triageDrill || u?.side) return
    if (
      ['Breach', 'Securing', 'Recording', 'Envoy'].includes(cue) &&
      this.fieldCalls.some((c) => {
        if (c.cue !== cue) return false
        if (!this.plan.operation) return true
        // Recovering a dropped case can send the squad back to the same
        // letter more than once. Suppress repeats only within one visit.
        if (this.plan.operation.revision && this.war)
          return c.tick >= Math.round(this.war.current.start * hz)
        return c.zone === this.war?.current.zone
      })
    )
      return
    this.fieldCalls.push({
      tick: this.tick,
      cue,
      ...(this.plan.operation
        ? { zone: this.war?.current.zone, target: [this.center.x, this.center.y] as [number, number] }
        : this.war?.current.zone === 'B'
          ? { flank: [this.center.x, this.center.y] as [number, number] }
          : {}),
      ...(u ? { subject: u.s.id } : {}),
      ...(detail ? { detail } : {}),
      ...(sighting
        ? { sighting: [Math.round(sighting.x), Math.round(sighting.y)] as [number, number] }
        : {}),
    })
  }
  voices: VoiceCue[] = []
  weaponEvents: WeaponEvent[] = []
  crew: Unit[] = []
  pickup: Route
  orders: Command[] = []
  priority: number | null = null
  dirty = false
  drops: (Point & { side: number })[] = []
  effects: Impact[] = []
  collapses: Collapse[] = []
  piles: Collapse[] = []
  get debris() {
    return this.piles.length ? this.collapses.concat(this.piles) : this.collapses
  }
  unstable: Pending[] = []
  rubble: (Box & { tick: number; shooter: number } & (
      { charge: true; shot?: never; contact?: never } | { charge?: false; shot: number; contact: number }
    ))[] = []
  oppositionLeader?: Unit
  // The v0.9.5 visual branch added trauma to v0.9.1 personalities.
  // Memories, routines and field school were developed independently.
  get battlefieldTrauma() {
    return this.rules === '0.9.5-visual' || this.rules === '0.9.6-visual' || this.revision >= 28
  }
  readonly revision: number
  readonly roleRevision: number
  readonly physicsRevision: number
  get bounds() {
    return this.environment?.bounds ?? original
  }
  get terrain() {
    return this.environment ?? this.map
  }
  get map() {
    return this.plan.mission.map
  }
  commander(side: Side) {
    return side ? this.oppositionLeader : this.leader
  }
  name(u: Unit) {
    if (this.plan.adversary) return (u.side ? 'Red · ' : 'Gold · ') + last(u.s)
    return (u.side ? this.plan.mission.enemy + ' · ' : '') + last(u.s)
  }
  order: Order
  pending?: { order: Order; due: number; trigger?: ReserveTrigger }
  outcome?: Outcome
  raiders?: Unit[]
  carrier?: Unit
  droppedFilm?: Stop
  dropAt?: number
  extractBy?: number
  leg = 0
  // Stages finished on a paced route. The leg also moves on for a shortcut or
  // a car that got away.
  worked = 0
  missedCar = false
  // The second escort of an envoy, after the squad leader falls.
  deputy?: Unit
  lull = quietStart()
  sprung = false
  arrived = false
  graceUntil = 0
  progress = [0, 0]
  leader?: Unit
  contact = false
  center: Point
  // Infinity is local to the simulation. Plans and checkpoints stay JSON-safe.
  duration: number
  readonly captureSeconds: number
  mode(u: Unit): Order {
    // He stays to cover the others and has not been released yet.
    if (covering(this, u)) return 'Hold'
    if (!u.side)
      return this.revision >= 48 && resisting(this, u) ? 'Hold' : (u.mind.standing?.order ?? this.order)
    if (this.plan.adversary) return this.plan.adversary.start
    const own = callingOrder(this, u)
    if (own) return own
    const front = this.war && this.plan.mission.front
    if (front?.posture === 'Regrouping' && this.time < 8) return 'Balanced'
    if (front?.posture === 'Entrenched' && !u.cover && this.time < 8) return 'Advance'
    // Let the supporting element hold a lane, regroup or treat casualties
    // while the assault and demolition soldiers lead the attack.
    if (
      mixedPatrol(this.plan.mission, this.rules) &&
      this.duration - this.time >= 20 &&
      this.progress[0] < 2
    ) {
      const role = combatRole(this, u)
      if (role !== 'Assault' && role !== 'Demolition') return 'Balanced'
    }
    // An attacking patrol keeps pushing. Other patrols alternate fire and movement.
    return this.plan.mission.defend || ((u.s.id % 3 === 0 || this.time > 24) && !u.cover)
      ? 'Advance'
      : 'Balanced'
  }
  private walkways() {
    const env = this.environment
    return new Paths(
      this.boxes,
      env?.stairs,
      undefined,
      env?.field?.ground ? { water: env.land!.water } : undefined,
    )
  }
  constructor(
    public plan: Plan,
    // Old presets and unlabelled Human Cost checkpoints predate weather.
    // New deployments always include conditions or an explicit rules version.
    public rules: Rules = plan.field ? campaignRules : plan.conditions ? currentRules : '0.7.3',
  ) {
    // A scripted order can replace the assignment in a campaign draft.
    // Never run a route belonging to the previous task.
    if (plan.operation && (plan.operation.task !== plan.mission.task || plan.mission.rescue))
      this.plan = plan = { ...plan, operation: undefined }
    // v0.6.12 and the Human Cost series branched from v0.6.11 independently.
    // The two sets of rules first run together in v0.7.3.
    const patch = Number(rules.split('.')[2])
    const humanCost = rules.startsWith('0.7.')
    this.roleRevision = warfareRules(rules) ? warfareVersions[rules].roles : 0
    this.revision = warfareRules(rules)
      ? warfareVersions[rules].revision
      : rules === '0.9.9'
        ? 29
        : rules === '0.9.8' || rules === '0.9.7'
          ? 28
          : rules === '0.9.6'
            ? 27
            : rules === '0.9.5'
              ? 26
              : rules === '0.9.4' || rules === '0.9.6-visual'
                ? 25
                : rules === '0.9.3'
                  ? 24
                  : rules === '0.9.2'
                    ? 23
                    : rules === '0.9.1' || rules === '0.9.5-visual'
                      ? 22
                      : rules === '0.9.0'
                        ? 21
                        : livingRules(rules)
                          ? 16 + patch
                          : humanCost
                            ? 12 + patch
                            : Math.min(patch, 11)
    this.physicsRevision = livingRules(rules) ? 12 : humanCost ? (patch >= 3 ? 12 : 11) : patch
    const { team, mission, reserve, start, route } = plan
    this.pickup = route
    const first = plan.operation?.stops[0]
    this.center = first ? { x: first.x, y: first.y } : objective(mission.defend)
    const defense = !plan.operation && (mission.task ? timedDefense(mission.task) : mission.defend)
    this.captureSeconds =
      openBattles(rules) && !defense && !mission.task ? extendedCaptureTime : captureTime
    // A defense hold ends in success. Rescue and triage set their own deadlines below.
    this.duration =
      openBattles(rules) && !defense
        ? Infinity
        : (plan.operation?.limit ??
          (mission.task ? duration(mission.task) : mission.defend ? 60 : limit))
    if (livingRules(rules))
      this.environment = new Environment(
        plan,
        fieldConditions(plan.conditions ?? (mission.blackout ? forecast(mission) : daylight), rules),
        rules === '0.8.0',
      )
    if (this.environment && plan.sector) this.piles = restorePiles(plan.sector)
    this.boxes = this.environment?.boxes ?? arena(mission.map, plan.placements)
    fileBoxes(this.boxes)
    this.paths = this.walkways()
    this.rng = random(mission.seed)
    this.order = start
    team.forEach((s, i) =>
      this.units.push(
        makeUnit(
          s.skills && this.revision < 21 ? { ...s, skills: undefined } : s,
          0,
          i,
          team.length,
          route === 'Center' ? 0 : route === 'North' ? -11 : 11,
          i >= team.length - reserve,
          this.revision < 29,
        ),
      ),
    )
    this.leader = this.units[0]
    const { enemy } = mission
    const regulars = enemy === 'USA' || enemy === 'USSR'
    for (let i = 0; i < mission.count; i++) {
      if (plan.adversary) {
        const { team: other, route: r } = plan.adversary
        this.units.push(
          makeUnit(
            other[i],
            1,
            i,
            other.length,
            r === 'Center' ? 0 : r === 'North' ? -11 : 11,
            false,
            this.revision < 29,
          ),
        )
        continue
      }
      const s = soldier(100 + i)
      if (this.revision >= 21 && team.some((v) => v.id === s.id)) s.id = -1 - i
      if (regulars) {
        // Preserve the original identities in old tapes.
        s.origin = enemy === 'USA' ? 'United States' : 'Soviet Union'
        s.name = (enemy === 'USA' ? 'Pvt. ' : 'Rfn. ') + patrolNames[enemy][i]
      } else {
        s.origin = 'Drevnik'
        s.name = localNames[(mission.seed + i) % localNames.length]
      }
      for (const k of Object.keys(s.stats) as (keyof Soldier['stats'])[])
        s.stats[k] = Math.round(7 + mission.level * 1.6 + this.rng() * 4 + (mission.resistance ?? 0) * 3)
      Object.assign(s, patrolKit(mission, i, this.rules))
      trainFor(s)
      s.guns = [s.gun]
      const lane = mission.patrol === 'North' ? -11 : mission.patrol === 'South' ? 11 : 0
      this.units.push(makeUnit(s, 1, i, mission.count, lane, false, this.revision < 29))
    }
    if (!plan.adversary)
      generateLooks(
        this.units.slice(team.length).map((u) => u.s),
        regulars ? enemy : 'PMC',
        mission.seed,
        team,
      )
    this.oppositionLeader = this.units[team.length]
    if (mission.rescue && this.revision >= 15) {
      this.duration = plan.recovery?.limit ?? rescueLimit
      for (let i = 0; i < convoy.length; i++) {
        const s = crewMember(
          i,
          this.units.map((v) => v.s.face),
        )
        if (mission.task) {
          const crew = aircrew[mission.client]
          s.name = crew.names[i]
          s.origin = crew.origin
        }
        const p = makeUnit(
          s,
          0,
          team.length + i,
          team.length + convoy.length,
          0,
          false,
          this.revision < 29,
        )
        strand(p, i)
        if (this.revision >= 58)
          for (const w of p.wounds)
            markWound(w, this.revision >= woundDepthRevision, this.revision >= woundControlRevision)
        if (plan.recovery) {
          // Found farther out, the crew has dressed the worst of it themselves.
          p.bleeding *= 0.4
          for (const w of p.wounds) w.bleed *= 0.4
        }
        if (mission.task) Object.assign(p, plan.recovery?.beacons[i] ?? beacon(mission, i))
        this.crew.push(p)
        this.units.push(p)
      }
      generateLooks(
        this.crew.map((p) => p.s),
        mission.client === 'Drevnik' ? 'PMC' : mission.client,
        mission.seed,
        this.units.filter((u) => u.convoyIndex == null).map((u) => u.s),
      )
      for (const v of this.allies)
        if (v.convoyIndex == null) for (const p of this.crew) v.squad.casualties.set(p.s.id, 0)
      this.log(
        (mission.task
          ? 'Aircrew beacons · Pickup at '
          : 'Convoy distress call · Both positions confirmed. Pickup at ') +
          this.pickup +
          '.',
      )
    }
    this.followCrew()
    if (this.revision >= 30 && !mission.rescue && !plan.triageDrill) this.war = new Warfare(this)
    if (plan.field) deployField(this)
    openStop(this)
    for (const u of this.units) {
      if (openBattles(rules) && (!u.side || plan.adversary) && u.convoyIndex == null)
        u.preparation = plan.preparations?.[u.s.id]
      if (this.revision >= woundDepthRevision) u.blood = startingBlood(u.s)
      if (this.revision >= lastingRevision) startSight(u)
      if (this.revision >= 42) u.mind.headTurn = 0
      u.mind.lifelike = lifelike(this)
      if (this.revision >= 22 && u.convoyIndex == null) {
        u.social = socialState(u.s, this.revision >= 24)
        if (this.revision >= 26) u.reflection = fieldOutlook()
        if (this.revision >= 46 && u.reflection) u.reflection.intentions = u.s.intentions
        if (this.revision >= 48 && u.reflection) u.reflection.ties = u.s.ties
        if (this.revision >= 25) u.study = fieldStudy()
        if (this.revision >= 23) u.impressions = impressions(u.s)
        // Convert permanent service numbers to the slots in this particular detail.
        // A partner on leave or in reserve must not be replaced by a stranger.
        if (!plan.adversary && !u.side) {
          const id = u.s.partner
          const partner = team.findIndex((v) => v.id === id && v.partner === u.s.id)
          if (id != null || team[u.slot ^ 1]?.partner != null) u.s = { ...u.s, buddy: partner }
        }
      }
      if (this.revision >= 13) {
        u.medic = !!u.s.medic
        if (this.roleRevision >= 2) {
          const kit = u.s.equipment
          // Generated patrols and Playground squads carry their own supplies.
          // Company soldiers must still draw every item from Stores.
          const supplied = !!plan.adversary || (u.side === 1 && this.roleRevision >= 4)
          u.traumaBag = kit ? !!kit.traumaBag : supplied && u.medic
          u.charges = kit ? (kit.charges ?? 0) : supplied && u.s.demolition ? 2 : 0
        }
        if (!u.s.equipment) u.sparesMedical = u.medic ? 2 : 0
        if (this.revision >= 56 && u.convoyIndex == null) {
          if (u.s.equipment) issueCarriedKit(u)
          else if (u.side === 1 || plan.adversary)
            issuePatrolKit(u, u.slot, u.s.origin === 'United States' || [1, 2, 4, 5].includes(u.s.gun))
          if (this.revision >= arsenalRevision && !u.s.equipment) issueSpecials(u, mission.enemy)
          if (plan.rescueDrill || plan.triageDrill) {
            u.frags = 0
            u.smokes = 0
            u.specials = noSpecials()
          }
        }
        const history = u.s.history
        if (history) {
          u.human.fear = history.trauma * 0.2 + history.guilt * 0.12
          u.human.exhaustion = history.trauma * 0.15
        }
      }
      u.squad.commander = this.commander(u.side)!.s.id
      u.goal.x += this.center.x - 50
      u.goal.y += this.center.y - 35
      if (!clear(this.boxes, u, u, 0, 0.42)) u.x = u.side ? 97 : 3
      const stop = plan.operation?.revision ? this.center : u.goal
      if (!clear(this.boxes, u.goal, stop, (plan.operation?.revision ?? 0) >= 3 ? 0.1 : 0, 0.42))
        u.goal = { ...this.center }
      setOff(this, u)
      u.advancing = this.mode(u) === 'Advance'
      u.cool = this.rng() * 0.2
    }
    applyRisk(this)
    // A patrol lying in wait stays where it chose to stand.
    if (lying(patrolStance(plan))) for (const u of this.units) if (u.side) u.goal = { x: u.x, y: u.y }
    if (plan.field) assignErrands(this)
    if (plan.field) {
      takePosts(this)
      planStart(this)
    }
    if (this.environment) {
      overwatch(this, 0)
      overwatch(this, 1)
    }
    this.net(liaisonCues[mission.client].opening, this.leader, mission.location)
    this.cut = direct(this)
    this.log(this.name(this.leader) + ' in command', 'neutral', this.leader)
    if (this.revision >= 14 && plan.triageDrill) beginDrill(this)
    if (this.revision >= 40 && plan.rescueDrill) beginRescueDrill(this)
    for (const u of this.units) recordFix(u, 0)
    if (plan.adversary && this.oppositionLeader)
      this.log(this.name(this.oppositionLeader) + ' in command', 'neutral', this.oppositionLeader)
  }
  log(text: string, tone: Event['tone'] = 'neutral', subject?: Unit, terrain?: TerrainEvent) {
    this.events.push({
      time: this.time,
      text,
      tone,
      subject: subject?.s.id,
      ...(terrain ? { terrain } : {}),
    })
  }
  get allies() {
    return this.units.filter((u) => !u.side)
  }
  get leaderSkill() {
    return this.leader && inCommand(this, this.leader) ? this.leader.s.stats.Leadership : 5
  }
  prioritize(id: number | null) {
    if (this.revision < 14 || this.outcome || this.priority === id) return false
    const p = this.allies.find((v) => v.s.id === id)
    if (id !== null && (!p || !needsAid(p) || this.units.some((v) => v.aid?.patient === p))) return false
    this.priority = id
    this.orders.push({ order: 'Triage', patient: id, tick: this.tick })
    this.log(p ? 'Triage priority · ' + last(p.s) : 'Triage · automatic', 'neutral', p)
    return true
  }
  divert(route: Route) {
    if (
      !this.crew.length ||
      this.outcome ||
      route === this.pickup ||
      !['North', 'Center', 'South'].includes(route)
    )
      return false
    this.pickup = route
    this.orders.push({ order: 'Pickup', route, tick: this.tick })
    for (const p of this.crew) {
      const u = p.draggedBy
      if (!u?.drag) continue
      u.drag.exit = handoff(p, route)
      u.path = []
    }
    this.log('Ambulance redirected · ' + route + ' pickup')
    return true
  }
  get canFlare() {
    return (
      this.revision >= 20 &&
      !!this.environment &&
      this.environment.conditions.light !== 'Day' &&
      !this.plan.triageDrill &&
      !this.outcome &&
      !this.environment.flare
    )
  }
  launchFlare(x: number, y: number) {
    if (
      !this.canFlare ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !this.bounds.contains({ x, y }, 0)
    )
      return false
    this.environment!.flare = { x, y, start: this.time }
    this.orders.push({ order: 'Flare', tick: this.tick, x, y })
    this.log('Illumination flare requested')
    return true
  }
  applyCommand(cmd: Command) {
    if (cmd.order === 'Flare') return this.launchFlare(cmd.x, cmd.y)
    if (cmd.order === 'Pickup') return this.divert(cmd.route)
    return cmd.order === 'Triage' ? this.prioritize(cmd.patient) : this.command(cmd.order)
  }
  command(order: Order) {
    if (
      this.pending ||
      this.war?.closing ||
      this.outcome ||
      this.order === order ||
      (order === 'Reinforce' && !this.allies.some((u) => u.reserve))
    )
      return false
    this.pending = { order, due: this.radioDue() }
    this.orders.push({ order, tick: this.tick })
    this.log('Radio · ' + order + ' requested')
    return true
  }
  private radioDue() {
    const delay = 1.4 + (20 - this.leaderSkill) * 0.21 + (this.leader?.stress ?? 0) * 0.022
    return this.tick + Math.round(delay * hz)
  }
  // The rescue party works where the crew is, then at the ambulance. Without
  // this it walks on to the old middle of the map and leaves them behind.
  private followCrew() {
    if (!this.plan.recovery) return
    const waiting = this.crew.filter(
      (p) => !p.dead && p.evacuatedAt == null && !p.draggedBy?.drag?.linked,
    )
    const target = waiting.length
      ? {
          x: waiting.reduce((n, p) => n + p.x, 0) / waiting.length,
          y: waiting.reduce((n, p) => n + p.y, 0) / waiting.length,
        }
      : pickupPoint(this.pickup)
    if (distance(this.center, target) < 1) return
    this.center = this.paths.find(pickupPoint(this.pickup), target).length ? target : { ...waiting[0] }
    if (!this.tick) return
    for (const u of this.units) {
      if (u.down || u.reserve || u.convoyIndex != null || u.side) continue
      u.goal = { x: this.center.x + ((u.slot % 3) - 1) * 2.5, y: this.center.y + ((u.slot % 5) - 2) * 2 }
      if (!clear(this.boxes, u.goal, this.center, 0.1, 0.42)) u.goal = { ...this.center }
      u.path = []
      u.post = undefined
      u.mind.perimeter = undefined
      u.nextThink = this.time
    }
  }
  // Rebuilt from the plan and the leader's own information on every replay.
  // Automatic calls never consume a slot in the player's command stream.
  callReserves() {
    const trigger = this.plan.reserveTrigger
    const leader = this.leader
    if (
      !trigger ||
      !this.war ||
      this.plan.adversary ||
      this.pending ||
      this.war.closing ||
      !leader ||
      !inCommand(this, leader) ||
      radioMode(this, leader) !== 'Full' ||
      !this.allies.some((u) => u.reserve)
    )
      return
    const call =
      trigger === 'Contact'
        ? leader.mind.contacts.some((c) => c.visible)
        : trigger === 'Casualty'
          ? this.allies.some((u) => !u.reserve && knownDown(leader, u.s.id))
          : this.progress[1] > 0 ||
            // A leader does not wait for the loss clock once the danger is in sight.
            (this.revision >= 65 &&
              leader.mind.contacts.some(
                (c) => this.time - c.at < 4 && distance(c, this.center) < radius + 14,
              ))
    if (!call) return
    this.pending = { order: 'Reinforce', trigger, due: this.radioDue() }
    this.war.mark(this, 'Reserve call', 'Standing order · ' + trigger + ' · Reserves requested', leader)
  }
  transmit() {
    const { order: o, trigger } = this.pending!
    this.pending = undefined
    if (o === 'Withdraw') {
      if (this.war) this.war.withdraw(this, 0, 'Radio order')
      else this.finish('Withdrawn')
      return
    }
    if (o === 'Reinforce') {
      if (this.war) this.war.deploy(this, 0, trigger ?? 'Radio order')
      else
        for (const u of this.allies)
          if (u.reserve) {
            u.reserve = false
            u.state = 'Deploying'
          }
    } else {
      if (seasoned(this)) for (const u of this.allies) u.mind.standing ??= { order: this.order, due: 0 }
      this.order = o
    }
    this.net(o, this.leader)
    // This word is for the reserve. The men already out there carry on.
    if (seasoned(this) && o === 'Reinforce') {
      if (this.leader) this.leader.squad.nextCall = 0
      if (!this.war) this.log('Reserves deployed', 'good')
      return
    }
    // The word reaches each man in his own time, and he finishes what he is
    // doing before he acts on it. A man who is down acts on it if he gets up.
    if (seasoned(this)) {
      for (const u of this.allies) {
        if (u.dead) continue
        const s = u.mind.standing!
        s.next = o
        s.due = this.time + (u.reserve ? 0 : wordDelay(this, u, this.leader, this.tick))
      }
      this.log(o + ' acknowledged', 'good')
      return
    }
    // A new order ends whatever the leader had called before it.
    if (lifelike(this) && o !== 'Reinforce')
      for (const u of this.allies) {
        u.squad.plan = u.mind.play = u.mind.intent = undefined
        u.mind.pressOn = u.mind.alone != null
      }
    if (!this.war || o !== 'Reinforce')
      this.log(o === 'Reinforce' ? 'Reserves deployed' : o + ' acknowledged', 'good')
    for (const u of this.allies) {
      if (!u.down && !u.reserve) {
        u.squad.repeat = u.squad.pending = u.squad.order = undefined
        u.squad.lastHeard = this.time
        u.squad.listeners = []
        u.squad.replies = []
        u.squad.nextCall = 0
        if (u.squad.refusal?.until != null && o !== 'Reinforce') {
          delete u.squad.refusal
          u.squad.status = 'Assembling'
        }
        if (u.squad.status === 'Linked') u.squad.status = 'Assembling'
      }
      u.path = []
      u.cover = undefined
      u.mind.shelter = undefined
      u.mind.coverKind = ''
      u.mind.bias = undefined
      u.mind.perimeter = undefined
      u.mind.options = []
      u.nextThink = 0
    }
  }
  get playgroundResult() {
    if (this.outcome === 'Secured') return 'Gold wins'
    if (this.outcome === 'Defeated' || this.plan.operation) return 'Red wins'
    return 'Draw'
  }
  finish(o: Outcome) {
    if (this.crew.length && rescued(this) === 1) o = 'Partial rescue'
    this.outcome = o
    this.net(
      o === 'Secured'
        ? liaisonCues[this.plan.mission.client].success
        : o === 'Partial rescue'
          ? 'Partial'
          : o === 'Timed out'
            ? 'Expired'
            : o,
    )
    for (const u of this.units) if (u.drag) releasePatient(this, u)
    for (const r of this.rounds) record(this, r, 'In flight', 'Battle ended', r.energy)
    this.rounds = []
    for (const u of this.units) finishResponse(this, u, 'Battle ended')
    this.log(
      this.crew.length
        ? rescueTitle(this)
        : this.plan.triageDrill
          ? drillResult(this)
          : this.plan.adversary
            ? this.playgroundResult
            : 'Operation ended · ' + o,
      o === 'Secured' ? 'good' : 'bad',
    )
  }
  // The order has reached this man. What he was doing decides how he takes it.
  private takeOrder(u: Unit) {
    const s = u.mind.standing!,
      o = s.next!
    s.order = o
    s.next = undefined
    // What the leader has said since he took this order himself still stands.
    const own = this.leader !== u ? this.leader?.mind.standing : undefined
    const since = own && own.order === o && !own.next ? own.due : Infinity
    const q = u.squad
    if (q.order && q.order.sent < since) q.order = undefined
    if (q.pending && q.pending.sent < since) q.pending = undefined
    if (q.repeat && q.repeat.sent < since) q.repeat = undefined
    q.plan = undefined
    if (!q.order) u.mind.intent = undefined
    if (u.mind.play?.until !== q.order?.play?.until) u.mind.play = q.order?.play
    u.mind.pressOn = u.mind.alone != null
    u.squad.lastHeard = this.time
    u.squad.listeners = []
    u.squad.replies = []
    u.squad.nextCall = 0
    if (u.squad.refusal?.until != null) {
      delete u.squad.refusal
      u.squad.status = 'Assembling'
    }
    if (u.squad.status === 'Linked' && !u.squad.order) u.squad.status = 'Assembling'
    u.mind.bias = undefined
    u.mind.perimeter = undefined
    // Nobody steps out from behind his wall into fire because of a word.
    if (!u.cover) u.path = []
    if (o === 'Advance' && !u.pinned && this.time - u.lastThreat > 2) u.leaveAt = this.time
    u.nextThink = this.time
  }
  update(u: Unit) {
    const human = lifelike(this)
    if (u.mind.standing?.next && this.time >= u.mind.standing.due) this.takeOrder(u)
    if (u.mind.answerTo != null) answerCount(this, u)
    if (human) {
      // The body answers first. Everything else has to wait.
      if (dodgeGrenade(this, u, 1 / hz) || escapeFire(this, u, 1 / hz)) return
    } else if (this.revision >= 65) leaveFire(this, u)
    else if (this.revision >= 56) {
      const fire = this.ordnance.fires.find((f) => f.until > this.time && distance(u, f) < f.radius)
      if (fire) {
        const away = Math.atan2(u.y - fire.y, u.x - fire.x) || 0.2
        u.goal = { x: u.x + Math.cos(away) * 7, y: u.y + Math.sin(away) * 7 }
        u.cover = undefined
        u.path = []
        u.state = 'Leaving fire'
      }
    }
    const dt = 1 / hz,
      { Composure, Fitness } = u.s.stats,
      gun = weapons[u.s.gun]
    if (u.reflection) observePressure(u, dt)
    if (this.revision >= 12) recover(this, u, dt)
    if (this.revision >= 58) tendInfection(u, dt, this.time)
    if (this.revision >= woundDepthRevision && slipDressings(u, dt, this.time))
      this.log(this.name(u) + ' · Dressing slipped', 'bad', u)
    if (this.revision >= lastingRevision) {
      noticeWounds(this, u)
      keepGuide(this, u)
    }
    settleWeapon(u, dt)
    const mode = this.mode(u)
    const leader = this.commander(u.side)
    const leadership =
      leader && inCommand(this, leader) && distance(u, leader) < 27 ? leader.s.stats.Leadership : 4
    u.stress = clamp(u.stress - dt * (4 + Composure * 0.4 + leadership * 0.18))
    if (!u.moving && this.time - u.lastThreat > 1.4)
      u.fatigue = clamp(u.fatigue - dt * (0.75 + Fitness * 0.075))
    if (u.drag) {
      if (u.human.rally) u.human.rally = undefined
      maintain(this, u)
      if (advanceDrag(this, u, dt) || u.down) return
    }
    const scanning = u.nextThink <= this.time && u.stunnedUntil <= this.time
    if (scanning) {
      if (u.post) checkPost(this, u)
      think(this, u)
      if (u.down) return
      assess(this, u)
      if (u.aid || u.drag || u.down) cancelPeek(u)
      if (u.drag && advanceDrag(this, u, dt)) {
        if (u.human.rally) u.human.rally = undefined
        return
      }
    } else maintain(this, u)
    if (u.charges && breach(this, u, scanning)) {
      u.mind.perimeter = undefined
      if (u.human.rally) u.human.rally = undefined
      if (this.revision >= 38 && scanning) u.mind.weapon = chooseWeapon(this, u)
      return
    }
    if (this.revision >= 39 && (u.human.rally || (scanning && (u === leader || seasoned(this)))))
      rally(this, u, scanning)
    if (u.human.rally || u.stunnedUntil > this.time || u.aid) {
      u.mind.perimeter = undefined
      cancelPeek(u)
    }
    if (u.stunnedUntil > this.time) {
      u.moving = false
      u.velocity.x = u.velocity.y = 0
      u.state = u.wounds.at(-1)?.blunt
        ? 'Winded'
        : u.injury === 'leg'
          ? 'Buckling'
          : u.injury === 'arm'
            ? 'Guarding arm'
            : 'Reeling'
      return
    }
    if (u.human.response?.kind === 'Frozen') {
      u.state = 'Frozen'
      return
    }
    if (human && scanning && u.aid && !u.aid.started && u.aid.patient !== u) {
      // He sees the man who did it. The casualty has to wait.
      if (exposedToEnemy(this, u, u.aid.patient)) {
        cancelAid(this, u)
        u.nextAid = this.time + 4
      }
    }
    if (u.aid) {
      if (this.revision >= 38 && scanning) u.mind.weapon = chooseWeapon(this, u)
      if (u.aid.patient !== u) turn(u, u.aid.patient, dt)
      if (treat(this, u, dt)) return
    }
    if (u.target?.down) {
      u.target = undefined
      u.burst = 0
    }
    const v = u.target
    if (u.mind.firePause && (!v || u.pinned || u.reload || u.jam || u.duckUntil > this.time))
      u.mind.firePause = undefined
    // A supporting rifleman covers the approach from an upstairs window,
    // then rejoins the squad. Aid, danger and explicit orders take priority.
    const post = mode === 'Balanced' ? u.post : undefined
    const retreating = leaving(this, u)
    const watch =
      u.mind.perimeter?.center === this.center && !u.human.rally && !retreating
        ? u.mind.perimeter
        : undefined
    const peek = u.mind.firingPeek
    const edge =
      peek &&
      peek.back == null &&
      peek.home === u.cover &&
      !u.pinned &&
      !u.aid &&
      !retreating &&
      !u.reload &&
      !u.jam &&
      u.lastThreat < peek.since
        ? peek.edge
        : undefined
    const destination =
      (u.stair ? undefined : u.escape) ??
      edge ??
      u.aid?.stop ??
      (retreating
        ? u.goal
        : (u.cover ??
          watch?.stop ??
          post ??
          u.mind.team.leg?.point ??
          u.mind.going ??
          formationPoint(this, u) ??
          u.goal))
    const approach = distance(u, destination) > 0.14 || !!u.lift !== !!destination.lift
    const push = !!u.escape || retreating || !!u.aid || u.advancing || !!u.cover || !!watch
    // A pinned soldier can crawl the last few steps to a checked stop.
    const crawl =
      u.pinned &&
      !u.mind.refuge &&
      u.cover &&
      u.mind.shelter &&
      distance(u, u.cover) <= (human ? 8 : 2.5) &&
      u.stance === 'Prone' &&
      underFire(this, u)
    const move =
      approach &&
      (u.escape || u.aid || u.cover || !hesitating(u, this.time)) &&
      !waitsToGo(this, u) &&
      (!!u.escape || !u.pinned || !!crawl) &&
      push &&
      u.panickedUntil <= this.time &&
      // Stand still for the throw, unless he is on his way to a wall.
      !(human && u.mind.throwing && !u.cover && this.time <= u.mind.throwing.due + 0.5)
    if (move && !u.stair) {
      if (!u.path.length || u.path.at(-1) !== destination) {
        u.path = this.paths.find(u, destination)
        if (!u.path.length && u.escape) u.escape = undefined
        else if (!u.path.length) {
          u.cover = undefined
          if (watch) u.mind.perimeter = undefined
          else if (!retreating) u.goal = { x: this.center.x, y: this.center.y - 1 + this.rng() * 2 }
        }
      }
    }
    moveUnit(this, u, move ? skirtFire(this, u, u.path[0]) : undefined, dt)
    if (u.moving) u.mind.movedAt = this.time
    if (u.stair) {
      u.state = u.stair.to.lift ? 'Climbing stairs' : 'Descending stairs'
      return
    }
    if (u.aid) {
      u.state = 'Going to aid'
      return
    }
    const sector = u.suppression
    if (
      sector &&
      (v ||
        this.time >= sector.until ||
        u.moving ||
        u.pinned ||
        retreating ||
        u.jam ||
        u.reload ||
        !u.mag ||
        u.panickedUntil > this.time ||
        (!sector.agreed && u.mind.team.covering != null && !!this.signals[u.mind.team.covering].fire) ||
        u.mind.refuge ||
        takingRefuge(u) ||
        u.duckUntil > this.time)
    )
      u.suppression = undefined
    const against = this.revision >= 53 ? feudTarget(this, u, scanning) : undefined
    const check = against ? undefined : checkingFlank(this, u)
    const previousLook = u.mind.headTurn
    const scanningAhead =
      !against &&
      !v &&
      !u.suppression &&
      u.mind.team.covering == null &&
      !(this.revision >= 63 && u.mind.team.voiceUntil > this.time)
    const aligned =
      (!!against || !v || !!check || this.time >= u.mind.readyAt) &&
      turn(
        u,
        fleeing(this, u) ? u.path[0] : (against ?? check ?? u.suppression ?? lookAt(this, u)),
        dt,
        scanningAhead || !!check,
      )
    if (
      previousLook != null &&
      u.moving &&
      scanningAhead &&
      Math.abs(previousLook) < 0.58 &&
      Math.abs(u.mind.headTurn!) >= 0.58 &&
      this.time - u.mind.glanceAt > 0.7
    )
      u.mind.glanceAt = this.time
    u.state = u.pinned ? 'Pinned' : u.moving ? 'Moving' : u.cover ? 'In cover' : 'Holding'
    if (watch && !v && !u.pinned) u.state = u.moving ? 'Taking position' : 'Watching perimeter'
    if (u.moving && retreating) u.state = 'Withdrawing'
    else if (u.moving && edge) u.state = 'Peeking around cover'
    else if (u.moving && u.cover) u.state = u.injury ? 'Seeking shelter' : 'Moving to cover'
    if (u.panickedUntil > this.time) {
      u.state = this.revision >= 12 ? 'Panicking' : 'Shaken'
      return
    }
    if (takingRefuge(u)) {
      if (!retreating) u.state = u.mind.refuge?.title ?? 'Breaking contact'
      return
    }
    if (u.human.rally) {
      u.state = 'Rallying ' + u.human.rally.name
      return
    }
    if (u.moving && running(this, u)) {
      u.aimed = u.burst = 0
      if (u.reload > 0) advanceReload(this, u, dt * 0.5)
      u.state = u.cover ? 'Running to cover' : 'Running'
      return
    }
    if (this.revision >= 56 && considerKit(this, u)) return
    if (this.revision >= 56 && u.drawn === 'sidearm' && u.sidearm) {
      if (u.sideMag <= 0) reloadSidearm(u)
      if (u.sideMag <= 0 && !rifleStillUsable(u)) {
        u.state = 'Out of ammo'
        return
      }
      if (u.sideMag <= 0) holsterSidearm(u)
      else {
        u.cool -= dt
        const foe = against ?? v
        if (human && foe && aligned && !u.pinned) u.aimed += dt
        const ready =
          !human ||
          (!!foe &&
            u.aimed > 0.4 &&
            this.time >= u.duckUntil &&
            !blocked(this, u, foe) &&
            shotHeight(this, u, foe) != null)
        if (foe && aligned && u.cool <= 0 && !u.pinned && !takingRefuge(u) && ready) {
          this.launch(u, foe, 1, foe)
          u.cool = sidearmOf(u.sidearm.model).interval
          u.state = 'Firing sidearm'
        } else if (foe && !aligned) u.state = 'Orienting'
        else if (!foe) u.state = u.pinned ? 'Pinned' : u.moving ? 'Moving' : 'Sidearm ready'
        else if (u.pinned) u.state = 'Pinned'
        if (!rifleDry(u) || pistolOut(this, u)) return
      }
    }
    if (u.jam > 0) {
      advanceClearance(this, u, dt)
      u.state = 'Clearing jam'
      return
    }
    u.cool -= dt
    if (u.reload > 0) {
      advanceReload(this, u, dt)
      if (this.revision >= 38 && !u.reload) u.nextThink = this.time
      u.state = 'Reloading'
      return
    }
    if (!u.mag) {
      if (this.revision >= 38 && u.ammo && !retreating && u.convoyIndex == null) {
        if (!u.mind.refuge) u.nextThink = Math.min(u.nextThink, this.time + dt)
        u.state = u.moving ? 'Cover before reload' : 'Empty magazine'
        return
      }
      if (u.ammo) {
        beginReload(
          this,
          u,
          3.7 -
            u.s.stats.Fieldcraft * 0.06 +
            impairment(u, 'arm') * 2.1 +
            (this.revision >= lastingRevision ? sightLoss(u) * 0.45 : 0),
        )
      } else u.state = 'Out of ammo'
      return
    }
    if (u.pinned || (u.mind.refuge?.purpose === 'Reload' && u.mind.refuge.moving)) return
    if (
      peek &&
      peek.home === u.cover &&
      (peek.back != null || u.lastThreat >= peek.since || (edge && (u.moving || approach)))
    ) {
      if (!u.moving) u.state = 'Ducking back'
      return
    }
    if (check) {
      u.state = 'Checking flank'
      return
    }
    if (u.mind.duckBack && !u.moving && this.time < u.mind.duckBack.until) {
      u.state = 'Ducking back'
      return
    }
    if (against) {
      if (aimedAtAlly(this, u, against, aligned, dt)) {
        if (malfunction(this, u)) standDown(this, u, 'The weapon failed. He did not try again.')
        else {
          this.launch(u, against, 1, against, undefined, true)
          turnedOn(this, u, against)
          u.cool = 0.44 + gun.interval
        }
      }
      return
    }
    if (!v) {
      baseFire(this, u)
      if (human) areaFire(this, u)
      if (u.suppression) {
        const point = u.suppression
        u.state = 'Suppressing'
        if (!aligned || u.cool > 0) return
        const shut = human
          ? !areaLane(this, u, point)
          : blocked(this, u, point) || shotHeight(this, u, point) == null
        if (shut) {
          u.suppression = undefined
          u.state = 'Checking fire'
          return
        }
        if (malfunction(this, u)) {
          u.suppression = undefined
          return
        }
        this.launch(u, point, point.heard ? 1.6 : 1, undefined, point.height)
        if (--point.remaining === 0) u.suppression = undefined
        u.cool = u.suppression ? 0.14 : 0.44 + gun.interval + this.rng() * 0.65
        return
      }
      if (
        aligned &&
        ((this.revision >= 36 && u.mind.team.covering != null) ||
          (this.revision >= 63 && u.mind.team.voiceUntil > this.time))
      ) {
        const point = lastSighting(this, u)
        if (point && !malfunction(this, u)) {
          this.launch(u, point, 1.25)
          u.cool = 0.44 + gun.interval
          u.state = 'Suppressing'
          return
        }
      }
      if (!u.moving && (u.memory || u.mind.recheck)) u.state = 'Scanning'
      if (!u.moving && u.mind.glimpse && this.time < u.mind.glimpse.until) u.state = 'Identifying'
      return
    }
    if (this.time < u.mind.readyAt) {
      u.state = hesitating(u, this.time) ? 'Hesitating' : 'Orienting'
      return
    }
    if (!aligned) {
      u.state = 'Turning'
      return
    }
    if (this.time < u.duckUntil) {
      u.state = 'Flinching'
      return
    }
    if (u.mind.carryAim > 0) {
      const r = u.mind.responses[0]
      if (r && r.end == null && this.time - r.at < 1.2 && !u.pinned && this.time - u.woundTime > 1.2) {
        r.retained = u.mind.carryAim
        u.aimed += r.retained
      }
      u.mind.carryAim = 0
    }
    const plan =
      this.revision >= 38 && !u.burst && !u.aimed
        ? (u.mind.weapon = chooseWeapon(this, u))
        : u.mind.weapon
    u.aimed += dt
    const haste = plan?.haste ?? 0
    // Reckless attacks override the briefing. Indirect covering fire and
    // emergency actions still use their own routines.
    const fire = haste ? undefined : u.preparation?.fire
    const steady = gun.burst === 1 ? steadyShot(this, u, v) : undefined
    const needed = (u.mind.aimTime = clamp(
      0.88 +
        (fire === 'Deliberate' ? 0.25 : fire === 'Snap' ? -0.18 : 0) +
        (steady?.drill ? 0.16 : 0) +
        Math.min(65, distance(u, v)) * 0.0135 -
        u.s.stats.Marksmanship * 0.034 +
        u.stress * 0.006 +
        u.pain * 0.007 +
        u.human.exhaustion * 0.004 +
        u.human.shock * 0.006 -
        (u.human.response?.kind === 'Fighting back' ? 0.18 : 0) +
        (plan?.optic ? 0.12 : 0) -
        haste * 0.16 +
        impairment(u, 'arm') * 0.6 +
        (this.revision >= lastingRevision ? sightLoss(u) * 0.7 : 0) +
        u.fatigue * 0.0019 +
        (1 - u.balance) * 0.28 +
        (gun.weight - 3) * 0.04 +
        (u.moving ? 0.14 : 0) +
        (u.trait === 'Methodical' ? 0.09 : u.trait === 'Assertive' ? -0.06 : 0) +
        (u.aimDelay ?? 0),
      0.37,
      3.1,
    ))
    // A close man, or one about to vanish or shoot, gets a hurried shot as
    // soon as the rifle is roughly on him.
    if (human && !u.burst) {
      const focus = currentContact(u)
      const m = u.mind
      // The rifle is only roughly on him until real aim has caught up.
      if (m.hurried && (u.aimed < m.hurried || u.aimed - m.hurried >= needed)) m.hurried = 0
      m.snap = m.hurried ? 1.45 : 1
      if (
        focus?.visible &&
        focus.id === v.s.id &&
        !u.moving &&
        u.aimed >= needed * 0.6 &&
        u.aimed < needed &&
        fire !== 'Deliberate' &&
        (distance(u, v) < 22 ||
          focus.cue === 'Firing this way' ||
          focus.cue === 'Moving' ||
          focus.lastLost != null) &&
        !(u.trait === 'Methodical' && u.stress < 25)
      ) {
        m.hurried = (m.hurried || 0) + needed - u.aimed
        u.aimed = needed
        m.snap = 1.45
      }
    }
    const quick = seasoned(this)
    if (quick && !u.burst && distance(u, v) < closeIn) u.cool = Math.min(u.cool, pauseCap(u, v))
    if (!u.moving) u.state = u.aimed < needed ? 'Aiming' : u.cover ? 'In cover' : 'Engaging'
    if (u.aimed < needed || (u.cool > 0 && (this.revision < 36 || !followUp(this, u)))) return
    if (!sight(this.boxes, this.terrain, u, v, eyeHeight(u, this.time), eyeHeight(v, this.time))) {
      u.target = undefined
      u.burst = 0
      u.aimed = 0
      u.nextThink = this.time + 0.15
      u.state = 'Lost sight'
      return
    }
    const obstruction = shotHeight(this, u, v) == null
    if (obstruction || blocked(this, u, v)) {
      u.burst = 0
      u.state = obstruction ? 'Raising weapon' : 'Checking fire'
      const m = u.mind
      if (m.laneSince < 0) m.laneSince = this.time
      m.laneReadyAt = 0
      if (obstruction) m.raisedUntil = this.time + 0.6
      if (human && obstruction && m.laneSince === this.time) blockAngle(this, u)
      // Give a crossing teammate or an ongoing stance change time to clear.
      // Let the next scan try a protected angle before stepping into the open.
      const wait = obstruction ? (this.revision >= 47 && m.shelter ? 0.85 : 0.5) : 0.22
      // Trying the same shut angle again and again gets nobody anywhere.
      const stale = human && !!m.blockedStop && this.time < m.blockedStop.until
      if ((mode !== 'Hold' || stale) && this.time - m.laneSince > wait && !u.moving) sidestep(this, u, v)
      return
    }
    // A clear frame after a sustained obstruction is a cue to recheck
    // the shot. A teammate stepping back across restarts the check.
    if (this.revision >= 47 && u.mind.laneSince >= 0 && this.time - u.mind.laneSince >= 0.2) {
      u.mind.laneReadyAt ||= this.time + Math.min(0.35, reaction(u) * 0.55)
      if (this.time < u.mind.laneReadyAt) {
        u.state = 'Rechecking aim'
        return
      }
    }
    u.mind.laneSince = -1
    if (this.revision >= 43 && waitForFooting(this, u, v)) return
    if (this.revision >= 45 && checkWeapon(this, u, v)) {
      u.state = 'Checking weapon'
      return
    }
    if (malfunction(this, u)) return
    if (!u.burst) {
      const suppress = plan
        ? plan.mode === 'Suppress contact' && u.mag >= 7
        : suppressing(this, u, v) && u.mag >= 7
      if (suppress)
        note(this, u, 'Action', 'Suppress contact', 'Fire a sustained burst to pin the threat.')
      const burst = plan?.burst || gun.burst
      u.burst = suppress ? 7 : haste ? burst : burstSize(this, u, v, burst)
      if (quick && !suppress && !haste) u.burst = rounds(this, u, v, u.burst)
      u.mind.burstLength = u.burst
      if (this.revision >= 43 && !haste && u.moving && distance(u, v) > 12)
        u.burst = Math.min(u.burst, u.trait === 'Assertive' ? 2 : 1)
    }
    const spread = fire === 'Deliberate' ? 0.85 : fire === 'Snap' ? 1.2 : 1
    this.fire(u, v, shotFactor(this, u, steady) * (1 + haste * 0.27) * spread * u.mind.snap)
    u.burst--
    if (this.revision >= 52) spaceBurst(this, u)
    if (peek && !u.burst) u.nextThink = this.time
    const rest = () =>
      quick ? pause(this, u, v, u.mind.burstLength) : 0.44 + gun.interval + this.rng() * 0.65
    u.cool = u.burst ? 0.14 : rest() * (1 - haste * 0.21)
    if (this.revision >= 38 && !u.mag) u.nextThink = this.time
  }
  fire(u: Unit, v: Unit, discipline = 1) {
    if (
      takingRefuge(u) ||
      u.drag ||
      v.evacuatedAt != null ||
      v.human.surrendered ||
      u.panickedUntil > this.time
    )
      return
    this.launch(u, v, discipline, v)
  }
  private launch(
    u: Unit,
    point: Point,
    discipline: number,
    v?: Unit,
    height?: number,
    deliberate = false,
  ) {
    const pistol = this.revision >= 56 && u.drawn === 'sidearm' && !!u.sidearm && u.sideMag > 0
    if (u.down || u.reserve || u.reload) return
    if (pistol) {
      if (u.jam && u.drawn !== 'sidearm') return
    } else if (!u.chamber || !u.inserted || u.jam) return
    const gun = pistol ? sidearmOf(u.sidearm!.model) : weapons[u.s.gun]
    const muzzle = launchPoint(this, u, point)
    muzzle.z += raisedBy(this, u, v ?? { ...point, height: height ?? 1.2 })
    const range = distance(muzzle, point)
    if (!pistol && weapons[u.s.gun].burst === 1 && range >= 18) witnessed(u, 'Fire discipline')
    const error =
      discipline *
      (u.scatter ?? 1) *
      (0.04 - u.s.stats.Marksmanship * 0.00145) *
      gun.spread *
      (1 - (u.s.equipment?.weaponTuning?.spread ?? 0) / 100) *
      ((this.revision >= 38 ? u.mind.weapon?.optic : u.s.equipment?.optic)
        ? (u.s.equipment?.opticFactor ?? 0.86)
        : 1) *
      (1 - edge(u.s, weaponFamily(u.s.gun) === 3 ? 'Machine guns' : 'Rifle proficiency') * 0.022) *
      (u.stance === 'Prone' ? 0.69 : u.stance === 'Crouching' ? 0.83 : 1) *
      (1 - Math.min(u.s.ops, 20) * 0.005) *
      (1 +
        u.stress * 0.018 +
        u.human.shock * 0.009 +
        u.human.exhaustion * 0.005 +
        u.fatigue * 0.008 +
        (u.moving ? 1.15 : 0) +
        impairment(u, 'arm') * 1.75 +
        (this.revision >= lastingRevision ? sightLoss(u) * 1.8 : 0) +
        u.pain * 0.006 +
        (1 - u.balance) * 0.8) *
      // A running man is hard to hit.
      (choking(this, u) ? 1.7 : 1) *
      (lifelike(this) && v ? 1 + 0.22 * Math.min(5, Math.hypot(v.velocity.x, v.velocity.y)) : 1)
    const jitter = () => (this.rng() + this.rng() + this.rng() - 1.5) * 2
    const lateral = jitter() * error + u.drift
    const vertical = jitter() * error * 0.73 + u.rise
    const dir = Math.atan2(point.y - muzzle.y, point.x - muzzle.x) + lateral
    const aim = v ? (shotHeight(this, u, v) ?? aimHeight(v, this.time)) : (height ?? 1.2)
    if (this.roleRevision >= 1 && weaponFamily(u.s.gun) === 3) u.burstHeight = aim
    const dz = altitude(this.terrain, point) + aim - muzzle.z
    const pitch =
      Math.atan2(dz, Math.max(range, 0.01)) + (4.905 * range) / (gun.speed * gun.speed) + vertical
    const speed = gun.speed * Math.cos(pitch)
    const shot: Shot = {
      ...(deliberate && v ? { deliberate: v.s.id } : {}),
      feed: pistol
        ? {
            round: { source: sidearmOf(u.sidearm!.model).name, number: u.shots + 1 },
            inserted: 'sidearm',
            rounds: u.sideMag - 1,
            heat: u.heat,
            load: loadKg(u),
          }
        : {
            round: u.chamber!,
            inserted: u.inserted!.id,
            rounds: u.inserted!.rounds,
            heat: u.heat,
            load: loadKg(u),
          },
      tick: this.tick,
      target: v
        ? (deliberate ? 'Deliberate fire · ' : '') + this.name(v)
        : height != null
          ? 'Suppression · last sighting'
          : 'Last sighting',
      aim: { x: point.x, y: point.y, z: altitude(this.terrain, point) + aim },
      closePasses: [],
      stance: u.stance,
      moving: u.moving,
      balance: u.balance,
      fatigue: u.fatigue,
      range,
      muzzle,
      path: [{ ...muzzle, meters: 0, seconds: 0, energy: 1 }],
      rise: u.rise,
      drift: u.drift,
      lateral,
      vertical,
      meters: 0,
      seconds: 0,
      contacts: [],
    }
    u.shotLog.push(shot)
    if (!pistol) eject(this, u, muzzle)
    this.rounds.push({
      ...muzzle,
      intended: v,
      shot,
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      vz: Math.sin(pitch) * gun.speed,
      from: u,
      energy: 1,
      near: new Set(),
      pierced: new Set(),
      ...(pistol ? { sidearm: true } : {}),
    })
    finishResponse(this, u, 'Fired')
    u.shots++
    if (pistol) {
      u.sideMag--
      u.rise += gun.kick
      u.heat = Math.min(1, u.heat + 0.04)
    } else {
      cycle(u)
      kick(u)
    }
    u.lastShot = this.time
    if (this.revision >= 47) u.mind.lastFireFocus = v ? u.mind.primary : 0
    hear(this, u)
    if (deliberate) return
    if (v || (height != null && this.revision < 34)) offerCover(this, u)
    if (this.revision >= 36) recordFire(this, u, shot, !v)
  }
  fly(r: Round) {
    return fly(this, r, 1 / hz)
  }
  step() {
    if (this.outcome) return
    this.simulate()
    if (this.tick % (hz / 4) === 0 || this.outcome) this.cut = direct(this, this.cut)
  }
  private simulate() {
    this.tick++
    if (this.environment) {
      this.environment.time = this.time
      const order = this.plan.mission.blackout
      if (order && this.time === order.siren)
        this.log('Air warning · Blackout in ' + (order.cut - order.siren) + ' seconds')
      if (order && this.time === order.cut) {
        this.environment.cutPower(order.circuit)
        this.log(
          'Blackout · Mains off' +
            (this.environment.lights.length ? ' · ' + order.circuit + ' on generator' : ''),
        )
      }
      const change = weatherEvent(this.environment.conditions, this.time)
      if (change) this.log(change)
      const flare = this.environment.flare
      const event = flare && flareEvent(flare, this.time)
      if (event) this.log(event)
    }
    if (this.pending && this.tick >= this.pending.due) this.transmit()
    if (this.outcome) return
    for (const u of this.units) {
      vitals(this, u, 1 / hz)
      if (active(u)) {
        this.update(u)
        recordStride(u, this.time, 1 / hz)
      }
    }
    this.traces = this.traces.filter((t) => this.time - t.when < 0.52)
    if (this.rounds.length) this.rounds = advanceRounds(this, this.rounds, 1 / hz)
    advanceOrdnance(this, 1 / hz)
    if (this.unstable.length || this.collapses.length || this.piles.length)
      settleStructures(this, 1 / hz)
    if (this.dirty) {
      this.environment?.changed()
      this.dirty = false
      this.paths = this.walkways()
      for (const u of this.units) u.path = []
    }
    sampleContacts(this)
    if (this.environment && this.tick % (hz / 4) === 0) this.environment.update(this)
    for (const u of this.units) {
      if (u.reserve) continue
      updateTeam(this, u)
      recordResponse(this, u)
      recordIntent(this, u)
      if (u.down && (this.tick % 4 === 0 || u.fell === this.time)) recordPool(this, u)
      if (this.tick % (hz / 4) === 0 || u.evacuatedAt === this.time || u.fell === this.time)
        recordFix(u, this.tick)
      if (this.tick % (hz / 4) === 0 && !u.down)
        u.mind.samples.push({ tick: this.tick, confidence: u.mind.confidence, stress: u.stress })
    }
    if (
      this.priority !== null &&
      !this.units.some((v) => !v.side && v.s.id === this.priority && needsAid(v))
    )
      this.priority = null
    if (this.revision >= 14 && this.plan.triageDrill) {
      const patients = this.units.slice(1)
      if (patients.every((v) => v.dead || v.evacuatedAt != null))
        this.finish(patients.some((v) => v.dead) ? 'Defeated' : 'Secured')
      else if (this.time >= this.duration) this.finish('Timed out')
      return
    }
    if (this.crew.length) {
      if (this.crew.every((p) => p.dead || p.evacuatedAt != null)) {
        this.finish(rescued(this) === this.crew.length ? 'Secured' : 'Defeated')
        return
      }
      if (this.time >= this.duration) {
        this.finish('Timed out')
        return
      }
    }
    this.followCrew()
    if (this.revision >= 65 && this.tick % hz === 0) {
      watchLull(this)
      springTrap(this)
      runErrands(this)
      runPosts(this)
      runStart(this)
    }
    if (this.tick % 5 === 0) hearWord(this)
    if (this.war?.update(this, 1 / hz)) return
    if (this.plan.reserveTrigger) this.callReserves()
    const alive = this.units.filter(active)
    const present = alive.filter((u) => !takingRefuge(u) && inObjective(this, u))
    if (this.war && (this.plan.operation || alive.some((u) => u.side)) && alive.some((u) => !u.side)) {
      const before = this.center
      this.war.control(this, present, 1 / hz)
      if (before !== this.center) present.length = 0
    }
    for (const side of [0, 1] as const) {
      // Clearing a patrol alone cannot complete a rescue, delivery or observation.
      if (side && (this.crew.length || this.plan.mission.task)) continue
      if (!alive.some((u) => u.side === side)) {
        if (!side && this.allies.some((u) => u.reserve)) {
          for (const u of this.allies) u.reserve = false
          this.net('Relief')
          this.log('Reserves taking over')
        } else {
          this.finish(side ? 'Secured' : 'Defeated')
          return
        }
      }
      if (
        this.plan.mission.task ||
        this.crew.length ||
        this.plan.elimination ||
        (!side && this.plan.mission.defend)
      )
        continue
      if (present.some((u) => u.side === side) && !present.some((u) => u.side !== side)) {
        if (this.progress[side] === 0) {
          if (!side) this.net('Securing', present[0])
          if (!this.war)
            this.log(
              (this.plan.adversary ? (side ? 'Red' : 'Gold') : side ? this.plan.mission.enemy : 'PMC') +
                ' securing zone A',
              side ? 'bad' : 'good',
              present.find((u) => u.side === side),
            )
        }
        this.progress[side] += 1 / hz
        if (side && Math.round(this.progress[side] * hz) === 6 * hz) this.net('Breach')
        for (const u of present) u.hold += 1 / hz
        if (this.progress[side] >= this.captureSeconds - 1e-8) {
          this.finish(side ? 'Defeated' : 'Secured')
          return
        }
      } else this.progress[side] = 0
    }
    if (this.plan.mission.task && !this.crew.length) {
      updateObjective(this, present, 1 / hz)
      if (this.outcome) return
    }
    if (this.oppositionLeader?.down) this.oppositionLeader = succeed(this, this.oppositionLeader)
    if (this.leader?.down) this.leader = succeed(this, this.leader)
    if (!this.plan.mission.task && this.time >= this.duration)
      this.finish(this.plan.mission.defend ? 'Secured' : 'Timed out')
  }
}

// Checkpoints store the seed and command history. The same loop powers playback and resumption.
export function tick(b: Battle, r: RecordBattle) {
  while (r.commands[b.orders.length]?.tick === b.tick) {
    if (!b.applyCommand(r.commands[b.orders.length])) break
  }
  b.step()
}
// Include orders issued on the paused frame, before the next step runs.
export function restoreOrders(b: Battle, record: RecordBattle) {
  for (const cmd of record.commands.slice(b.orders.length)) if (cmd.tick === b.tick) b.applyCommand(cmd)
}
export function resume(record: RecordBattle, replay: boolean) {
  // Standalone previews shared version numbers with later desktop builds.
  // Only a signed preview feature can distinguish those records safely.
  const { plan, rules } = record
  const b = new Battle(
    plan,
    rules === '0.23.0' && plan.field?.expanded
      ? '0.23.0-wide'
      : rules === '0.22.0' && plan.preparations
        ? '0.22.0-open'
        : rules,
  )
  if (!replay) {
    while (!b.outcome && b.tick < record.tick) tick(b, record)
    restoreOrders(b, record)
  }
  return b
}
