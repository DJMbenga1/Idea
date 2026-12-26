import { felled, noticeBody } from './aftermath'
import { roll } from './instinct'
import { searching } from './momentum'
import type { Post, WatchReport } from './perimeter'
import { observeAllies, personalPriority, threatenedAlly, type Ally, type Watch } from './temperament'
import { combatRole, targetFactors, type Suppression } from './combatRoles'
import { confirmReport } from './social'
import { edge } from './attributes'
import { soundPath, stepRange, type Heard } from './acoustics'
import { visibleFraction } from './environment'
import { smokeBetween } from './ordnance'
import { tunnelVision, witness, recognizeLoss, confirmKill } from './human'
import { blinded, hearReach, lastingRevision, sightLoss, sightOf } from './lasting'
import { callForAid } from './squad'
import { station, contactCall, receive, type ReportResult } from './team'
import {
  certainty,
  closeTrack,
  corroborate,
  footRange,
  fix,
  sameLevel,
  masking,
  nearest,
  stamp,
  superseded,
  type Closed,
  type Observation,
} from './evidence'
import type { CoverReview } from './cover'
import { rememberArea, updateAreas, type Sector } from './memory'
import {
  beginResponse,
  finishResponse,
  experience,
  reaction,
  note,
  type Entry,
  type Response,
  type Bias,
} from './psychology'
export { experience, reaction, note, type Entry } from './psychology'
import { altitude, clear, distance, radius, sight, type Box, type Point } from './arena'
import { eyeHeight, aimHeight, gaze } from './body'
import { lifelike, seasoned, weaponFamily, clamp, last, type Order } from './model'
import type { Battle, Unit } from './sim'

// Tracks are local observations. Neither a sound nor a teammate's message carries
// a live Unit reference. Only a confirmed sighting can identify an actor.
export type Source = 'Sight' | 'Radio' | 'Sound'
export type Contact = Point & {
  number: number
  id?: number
  source: Source
  cue: string
  visible: boolean
  at: number
  expires: number
  precision: number
  strength: number
  priority: number
  reasons: Record<string, number>
  personalReason?: string
  allyAtRisk?: string
  trail: Observation[]
  lastAim?: number
  clearedSince?: number
  recognizedAt: number
  recognition: number
  cued: boolean
  lastLost?: number
  // Where he himself last saw him, whatever anybody has reported since.
  lostAt?: Point
  // When and how clearly he last had a solid view of a man still in sight.
  solidAt?: number
  solidVisibility?: number
  vx: number
  vy: number
}
export type Message = {
  call?: number
  notice?: 'Maneuver' | 'Ready' | 'Reply' | 'Recall' | 'Done' | 'Decline'
  point: Point
  at: number
  seen: number
  sender: string
}
export type Option = { title: string; reason: string; score: number; factors: Record<string, number> }
export function createMind() {
  return {
    refuge: undefined as import('./readiness').Refuge | undefined,
    weapon: undefined as import('./readiness').WeaponPlan | undefined,
    contacts: [] as Contact[],
    allies: [] as Ally[],
    posts: new Map<number, WatchReport>(),
    perimeter: undefined as Post | undefined,
    watch: undefined as Watch | undefined,
    nextGuard: 0,
    team: station(),
    yieldSince: -1,
    sequence: 0,
    archive: [] as Closed[],
    noiseUntil: -1,
    heard: [] as Heard[],
    merged: 0,
    observedFalls: 0,
    responses: [] as Response[],
    aimTime: 0,
    carryAim: 0,
    firingPeek: undefined as import('./firingPeek').FiringPeek | undefined,
    peekUntil: 0,
    nextPeek: 0,
    settledAt: -1,
    peeks: 0,
    raisedUntil: 0,
    laneSince: -1,
    laneReadyAt: 0,
    lastFireFocus: 0,
    nextDuck: 0,
    firePressure: undefined as import('./firePressure').FirePressure | undefined,
    duckBack: undefined as import('./duckBack').DuckBack | undefined,
    firePause: undefined as import('./fireDiscipline').FirePause | undefined,
    passing: undefined as { mate: number; until: number } | undefined,
    pace: undefined as import('./spacing').Pace | undefined,
    previousPlan: '',
    lastFocus: 0,

    randomState: undefined as number | undefined,
    noPauseUntil: -1,
    hesitations: 0,
    mistakes: 0,
    bias: undefined as Bias | undefined,
    reassessAt: 0,
    glimpseAt: new Map<number, number>(),
    primary: 0,
    // Unresolved glimpses are sensory input only. They cannot guide movement or fire.
    exposure: new Map<number, number>(),
    messages: [] as Message[],
    lastSeen: -1,
    nextListen: 0,
    sectors: [] as Sector[],
    recheck: undefined as Sector | undefined,
    nextCheck: 0,
    checkUntil: 0,
    witnessed: new Set<number>(),
    samples: [] as { tick: number; confidence: number; stress: number }[],

    readyAt: 0,
    orientAt: 0,
    headTurn: undefined as number | undefined,
    scanRate: 0,
    glanceAt: -1,
    flankCheck: undefined as import('./attention').FlankCheck | undefined,
    nextFlankCheck: 0,
    nextSweep: 0,
    scanStep: 0,
    sweep: 0,
    options: [] as Option[],
    chosenAt: 0,
    evaluatedAt: 0,
    confidence: 0,
    journal: [] as Entry[],
    changes: 0,
    current: '',
    coverReview: undefined as CoverReview | undefined,
    coverKind: '',
    coverGoal: undefined as Point | undefined,
    lastStop: undefined as (Point & { at: number }) | undefined,
    holdPoint: undefined as Point | undefined,
    shelter: undefined as Box | undefined,
    nextPatrol: 0,
    patrol: 0,
    checkedFalls: [] as number[],
    clearedRooms: [] as number[],
    voiceHeard: 0,
    heardVoice: undefined as
      | {
          line: string
          x: number
          y: number
          at: number
          until: number
          ally: boolean
          from: number
          toward?: Point
        }
      | undefined,
    doorCheck: undefined as
      | { x: number; y: number; until: number; opened?: boolean; stacked?: boolean; reason: string }
      | undefined,
    cornerCheck: undefined as { x: number; y: number; until: number; reason: string } | undefined,
    roomCheck: undefined as { x: number; y: number; until: number; reason: string } | undefined,
    fireteam: undefined as { lead: number; mate: number; watch: boolean } | undefined,
    intent: undefined as 'Bound' | 'Base of fire' | 'Flank' | 'Break' | undefined,
    unwillingUntil: 0,
    sector: undefined as { angle: number; half: number } | undefined,
    nextFalse: 0,
    allyDoubt: new Map<number, number>(),

    // Everything below belongs to v0.41.0 and stays unset under older rules.
    // Set at the start for helpers that never see the battle itself.
    lifelike: false,
    runTo: undefined as Point | undefined,
    // Moving for his life, away from a grenade or out of a fire.
    rush: false,
    // Crossing open ground on a call or behind smoke: do it at a run.
    hustle: false,
    movedAt: -9,
    // The last few places he stopped behind on the way to one goal.
    stops: [] as { x: number; y: number; at: number; goal: Point }[],
    // The leg ahead of the present stop, and how much of it is open.
    legFrom: -1,
    legOpen: 0,
    lingering: false,
    leftCover: undefined as (Point & { at: number; number: number }) | undefined,
    lowSince: undefined as number | undefined,
    overwatch: undefined as { at: number } | undefined,
    leftOverwatch: undefined as (Point & { at: number }) | undefined,
    spentSince: undefined as number | undefined,
    urgedUntil: 0,
    urgeAgain: 0,
    windedSince: undefined as number | undefined,
    startleUntil: 0,
    blastUntil: 0,
    // After a close round he stays low for a while, even in a lull.
    wary: 0,
    grenade: undefined as import('./instinct').GrenadeScare | undefined,
    inFire: false,
    still: undefined as (Point & { at: number }) | undefined,
    area: undefined as import('./areaFire').AreaPlan | undefined,
    areaReady: 0,
    snap: 1,
    // Aim credited to a snap shot that has not been earned yet.
    hurried: 0,
    closeThreatAt: -9,
    duty: { watch: false, regroup: false },
    rejoin: undefined as Point | undefined,
    // Seconds already given to waiting for the rest of the squad.
    gathered: 0,
    // Clearing the zone: where he is going to look and what he has seen.
    search: undefined as (Point & { since: number }) | undefined,
    searched: [] as (Point & { at: number })[],
    // Directions he was recently shot at from.
    lanes: [] as (Point & { at: number })[],
    // First time anything was heard or seen of the enemy.
    threatSince: -1,
    // An angle that failed twice from the same stop is left alone a while.
    blockedStop: undefined as (Point & { number: number; tries: number; until: number }) | undefined,
    throwing: undefined as import('./ordnance').Throw | undefined,
    // Last breath of tear gas.
    gassedAt: -99,
    // What a sentry, sharpshooter or flanker has gone off to do.
    errand: undefined as import('./patrolTactics').Errand | undefined,
    briefed: false,
    vantages: 0,
    // Where a leader's call or a gap in the squad is taking him.
    going: undefined as Point | undefined,
    waitedAt: 0,
    // When the thrown smoke is thick enough to use, and where it lies.
    smokeAt: 0,
    smoke: undefined as Point | undefined,
    // A shape he has noticed but not yet made out.
    glimpse: undefined as (Point & { until: number }) | undefined,
    // Look over with the head alone, without swinging the rifle round.
    headOnly: false,
    calls: 0,
    // When he last saw one of his own go down.
    lossAt: 0,
    lossCount: 0,
    calledContact: -99,
    // Command is his. He says so once he knows it and somebody can hear him.
    takingOver: undefined as { from: number; at: number } | undefined,
    alone: undefined as 'Slip away' | 'Hide' | 'Stand' | undefined,
    // Ordered on again after he found himself alone.
    pressOn: false,
    aloneAt: 0,
    // Last sign of life from anybody on his side.
    companyAt: 0,
    // Voices calling for help, and where they came from.
    heardDown: new Map<number, Point & { at: number }>(),
    play: undefined as import('./squad').Play | undefined,

    // Everything below belongs to v0.45.0 and stays unset under older rules.
    // When he goes, once his side is pulling out.
    leaving: undefined as import('./withdrawal').Leaving | undefined,
    // The order he is working to, and one on its way to him.
    standing: undefined as { order: Order; next?: Order; due: number } | undefined,
    // Quiet moments: where his eyes rest, and when he last looked behind him.
    idle: undefined as import('./idle').Look | undefined,
    lastBack: undefined as number | undefined,
    // Where he last saw each of the others.
    mates: new Map<number, Point & { at: number }>(),
    // Not before this does he get up and go.
    setOff: 0,
    // Command has passed to him and he does not know it yet.
    unaware: undefined as { from: number; at: number; pause: number } | undefined,
    // A corner he cannot see round, just ahead of him.
    corner: undefined as import('./buildings').Corner | undefined,
    // He guarded this circle a moment ago.
    stood: undefined as { center: Point; at: number } | undefined,
    // The last cue he stopped for.
    checked: undefined as (Point & { at: number }) | undefined,
    // Times he has shown himself at one stop without finding anybody.
    looks: undefined as { at: number; count: number; last: number } | undefined,
    nextLook: 0,
    lowAt: -9,
    metAt: -9,
    // When he next gets off his knee for a stretch, and when he next sits back.
    rise: undefined as { from: number; until: number; count: number } | undefined,
    rest: undefined as { from: number; until: number; count: number } | undefined,
    // The place a patrol post was given, and news of the next stage.
    stand: undefined as Point | undefined,
    word: undefined as { goal: Point; at: number } | undefined,
    startAt: undefined as { at: number; wave: number; goal: Point } | undefined,
    element: undefined as number | undefined,
    yieldAt: undefined as Point | undefined,
    burstLength: 0,
    // Enemies on the ground he has already noticed.
    bodies: new Set<number>(),
    stareUntil: 0,
    // The count after a fight.
    fightAt: 0,
    countedAt: 0,
    count: undefined as { at: number; asked: number[]; heard: Set<number> } | undefined,
    answerAt: 0,
    answerTo: undefined as number | undefined,
    missing: undefined as (Point & { id: number; name: string; until: number }) | undefined,
  }
}
export const tag = (c: { number: number }) =>
  c.number < 0 ? 'the reported lane' : '#' + String(c.number).padStart(2, '0')
export { certainty, spread } from './evidence'
export const currentContact = (u: Unit) => u.mind.contacts.find((c) => c.number === u.mind.primary)
export const compass = (angle: number) => {
  const index = Math.round((angle * 4) / Math.PI)
  return ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'][((index % 8) + 8) % 8]
}
export const bearing = (a: Point, b: Point) => compass(Math.atan2(b.y - a.y, b.x - a.x))
export function senses(u: Unit) {
  const alert = u.s.stats.Awareness,
    veteran = experience(u)
  const load = u.stress * 0.005 + u.fatigue * 0.0015 + u.pain * 0.002 + (u.aid?.started ? 0.4 : 0)
  const half = clamp(
    1.23 +
      alert * 0.019 +
      veteran * 0.14 +
      (u.trait === 'Watchful' ? 0.21 : u.trait === 'Assertive' ? -0.08 : 0) -
      (u.target ? 0.22 : 0) -
      load,
    0.65,
    1.93,
  )
  const sight = sightLoss(u)
  const dark = blinded(u)
  // Settled behind a scope on the ground he was sent to watch.
  const scope = u.mind.errand?.kind === 'Overwatch' && !u.moving ? 18 : 0
  return {
    half: half * (1 - tunnelVision(u) * 0.58) * (dark ? 0.42 : 1 - sight * 0.38),
    range: dark
      ? 5
      : Math.max(14, 34 + scope + alert * 1.4 + veteran * 3 - load * 22) * (1 - sight * 0.46),
  }
}
function facing(u: Unit, p: Point, d: number, angle = gaze(u)) {
  return ((p.x - u.x) * Math.cos(angle) + (p.y - u.y) * Math.sin(angle)) / Math.max(0.01, d)
}
function retention(u: Unit) {
  return (
    5 +
    u.s.stats.Awareness * 0.2 +
    experience(u) * 1.7 +
    (u.trait === 'Methodical' ? 0.65 : 0) -
    u.stress * 0.018
  )
}
function focus(b: Battle, u: Unit, c?: Contact) {
  u.mind.primary = c?.number ?? 0
  u.memory = c ? fix(b, c) : undefined
  u.source = c?.source
  if (c) u.mind.recheck = undefined
  if (c) u.memoryTime = c.at
}
function rank(b: Battle, u: Unit) {
  let best: Contact | undefined
  for (const c of u.mind.contacts) {
    if (!c.visible) {
      const conf = certainty(c, b.time)
      c.reasons = {
        Evidence: conf * 42,
        Proximity: (conf * 24) / (1 + distance(u, c) / 18),
        'Recent incoming fire': c.cue === 'Incoming fire' && b.time - c.at < 1 ? 14 : 0,
      }
      c.priority = Object.values(c.reasons).reduce((a, v) => a + v, 0)
    }
    if (
      !best ||
      (c.visible && !best.visible) ||
      (c.visible === best.visible && c.priority > best.priority)
    )
      best = c
  }
  focus(b, u, best)
}
function makeContact(
  u: Unit,
  p: Point,
  source: Source,
  at: number,
  cue: string,
  precision: number,
  strength: number,
) {
  const c: Contact = {
    number: ++u.mind.sequence,
    x: p.x,
    y: p.y,
    source,
    at,
    cue,
    visible: false,
    precision,
    strength,
    priority: 0,
    reasons: {},
    trail: [],
    recognition: 0,
    recognizedAt: -1,
    cued: false,
    vx: 0,
    vy: 0,
    expires: at + retention(u) * (source === 'Sound' ? 0.64 : source === 'Radio' ? 0.8 : 1),
  }
  u.mind.contacts.push(c)
  return c
}
function report(
  b: Battle,
  u: Unit,
  p: Point,
  source: 'Sound' | 'Radio',
  cue: string,
  radius: number,
  at = b.time,
): { result: ReportResult; track?: number } {
  let track: number
  const m = u.mind
  if (source === 'Radio' && superseded(u, p, at)) return { result: 'Cleared area' }
  const matching = nearest(m.contacts, p, at, radius)
  const strength =
    source === 'Radio' ? 0.73 : cue === 'Footsteps' ? 0.43 : cue === 'Incoming fire' ? 0.63 : 0.55
  const life = retention(u) * (source === 'Radio' ? 0.8 : 0.64)
  if (at + life <= b.time) return { result: 'Expired' }
  if (matching) {
    const previous = matching.source
    track = matching.number
    if (!corroborate(b, matching, p, source, at, cue, radius, strength, life))
      return {
        track,
        result: matching.visible ? 'Already visible' : matching.at > at ? 'Older evidence' : 'Duplicate',
      }
    m.merged++
    if (
      b.revision >= 63 &&
      source === 'Radio' &&
      (u.social?.reports.get(matching.number)?.weight ?? 0) > 4
    )
      matching.expires = Math.max(matching.expires, b.time + 3.4)
    if (previous !== source)
      note(
        b,
        u,
        source,
        'Updated ' + tag(matching),
        cue + ' fits the earlier ' + previous.toLowerCase() + ' estimate. Still unconfirmed.',
      )
  } else {
    const c = makeContact(u, p, source, at, cue, radius, strength)
    if (b.revision >= 18 && p.lift != null) c.lift = p.lift
    track = c.number
    stamp(b, c, cue)
    note(
      b,
      u,
      source,
      cue + ' · ' + tag(c),
      bearing(u, c) +
        ' · ' +
        (source === 'Radio'
          ? 'Reported ' + (b.time - at).toFixed(1) + 's ago.'
          : 'Approximate location.') +
        ' Awaiting visual confirmation.',
    )
  }
  const old = m.primary
  rank(b, u)
  if (m.primary !== old && !u.target) m.orientAt = b.time + reaction(u) * 0.55
  u.nextThink = Math.min(u.nextThink, b.time + reaction(u) * 0.55)
  return { track, result: matching ? 'Updated estimate' : 'New estimate' }
}
// A shot gives a fair direction and a poor distance. Each man errs his own
// way for a while, so a second shot does not cure the first mistake.
function estimateShot(b: Battle, u: Unit, from: Point, cue: string, muffled: boolean, rain: boolean) {
  const d = Math.max(0.1, distance(u, from))
  const blur =
    (0.09 + (muffled ? 0.08 : 0) + (rain ? 0.04 : 0) + masking(u, b.time) * 0.05) *
    (1.3 - 0.02 * u.s.stats.Awareness)
  const angle = Math.atan2(from.y - u.y, from.x - u.x) + (b.rng() + b.rng() - 1) * blur * 1.6
  const bias = roll(b, u, Math.floor(b.time / 15) + 500) * 2 - 1
  let range = d * Math.exp(bias * (muffled ? 0.42 : 0.25) + (b.rng() - 0.5) * 0.1)
  // The same noise from the same direction belongs to the estimate he has.
  const earlier = u.mind.contacts.find(
    (c) =>
      c.source === 'Sound' &&
      !c.visible &&
      b.time - c.at < 15 &&
      Math.cos(Math.atan2(c.y - u.y, c.x - u.x) - angle) > 0.978,
  )
  if (earlier) range = distance(u, earlier) * 0.75 + range * 0.25
  const point = {
    x: clamp(u.x + Math.cos(angle) * range, b.bounds.left, b.bounds.right),
    y: clamp(u.y + Math.sin(angle) * range, b.bounds.top, b.bounds.bottom),
  }
  const error = Math.max(2, d * (muffled ? 0.32 : 0.22))
  const result = report(b, u, point, 'Sound', cue, error)
  if (result.result === 'New estimate' || result.result === 'Updated estimate') {
    u.mind.heard.unshift({ ...point, origin: fix(b, u), time: b.time, cue, error, muffled, rain })
    if (u.mind.heard.length > 6) u.mind.heard.pop()
  }
}
// Count failed shots over the same lip at the same man. After two, leave
// that angle alone for a while.
export function blockAngle(b: Battle, u: Unit) {
  const m = u.mind,
    old = m.blockedStop
  if (old && old.number === m.primary && distance(old, u) < 0.8) {
    old.tries++
    if (old.tries >= 2) old.until = b.time + 8
  } else m.blockedStop = { x: u.x, y: u.y, number: m.primary, tries: 1, until: 0 }
}
function noise(
  b: Battle,
  u: Unit,
  from: Point,
  cue: string,
  range: number,
  muffled: boolean,
  rain = false,
) {
  if (lifelike(b) && !/foot|door/i.test(cue)) return estimateShot(b, u, from, cue, muffled, rain)
  const error =
    Math.max(1.8, range * (muffled ? 0.26 : 0.14) * (1.32 - u.s.stats.Awareness * 0.025)) *
    (1 + masking(u, b.time) * 0.65 + (rain ? 0.35 : 0))
  const point = {
    x: clamp(from.x + (b.rng() - 0.5) * error * 1.65, b.bounds.left, b.bounds.right),
    y: clamp(from.y + (b.rng() - 0.5) * error * 1.65, b.bounds.top, b.bounds.bottom),
  }
  const result = report(b, u, point, 'Sound', cue, error)
  if (b.revision >= 18 && (result.result === 'New estimate' || result.result === 'Updated estimate')) {
    u.mind.heard.unshift({ ...point, origin: fix(b, u), time: b.time, cue, error, muffled, rain })
    if (u.mind.heard.length > 6) u.mind.heard.pop()
  }
}
// A shout supplies an estimated place and a cue. It never identifies the speaker
// unless the listener already has a visual fix.
export function hearCue(
  b: Battle,
  u: Unit,
  from: Point,
  cue: string,
  range: number,
  muffled: boolean,
  rain = false,
) {
  noise(b, u, from, cue, range, muffled, rain)
}
export function hearDoor(b: Battle, opener: Unit, door: Box) {
  if (b.revision < 18) return
  const from = { x: door.x + door.w / 2, y: door.y + door.d / 2, lift: opener.lift }
  for (const u of b.units) {
    if (
      u.down ||
      u.reserve ||
      u.side === opener.side ||
      u.mind.contacts.some((c) => c.visible && c.id === opener.s.id)
    )
      continue
    const reach = stepRange(b.environment!, u, b.time) + 5
    if (distance(u, from) > reach) continue
    const path = soundPath(b.environment!, u, from)
    if (path.quietCost <= reach) noise(b, u, from, 'Door opening', path.length, path.muffled, path.rain)
  }
}
export function hear(b: Battle, shooter: Unit) {
  for (const u of b.units) {
    if (u.down || u.reserve) continue
    const d = distance(u, shooter)
    const path = b.revision >= 18 ? soundPath(b.environment!, u, shooter) : undefined
    const muffled = path?.muffled ?? !clear(b.boxes, u, shooter, 1.95)
    const masked = masking(u, b.time)
    const near = path?.quietCost ?? d
    if (!muffled && near < 10)
      u.mind.noiseUntil = Math.max(u.mind.noiseUntil, b.time + 1.6 * (1 - near / 10))
    if (near < 45) u.mind.fightAt = b.time
    if (u.side === shooter.side || u.mind.contacts.some((c) => c.visible && c.id === shooter.s.id))
      continue
    if (
      (path?.shotCost ?? d) >
      (b.revision >= lastingRevision
        ? hearReach(u, (!path && muffled ? 26 : 42) + u.s.stats.Awareness - u.stress * 0.1 - masked * 13)
        : (!path && muffled ? 26 : 42) + u.s.stats.Awareness - u.stress * 0.1 - masked * 13)
    )
      continue
    if (
      u.mind.contacts.some(
        (c) => b.time - c.at < 0.65 && distance(c, shooter) < Math.max(3, c.precision * 1.4),
      )
    )
      continue
    noise(b, u, shooter, muffled ? 'Muffled shots' : 'Gunfire', path?.length ?? d, muffled, path?.rain)
  }
}
// Shock supplies a bearing, never a range to the hidden shooter.
export function incoming(b: Battle, u: Unit, from: Unit, angle?: number) {
  if (u.side === from.side || u.mind.contacts.some((c) => c.visible && c.id === from.s.id)) return
  const dir = angle == null ? Math.atan2(from.y - u.y, from.x - u.x) : angle + Math.PI
  const d = 17 + b.rng() * 17
  const a = dir + (b.rng() - 0.5) * (0.85 - u.s.stats.Awareness * 0.022)
  if (u.mind.contacts.some((c) => b.time - c.at < 1.1 && facingAlong(u, c, dir) > 0.9)) return
  report(
    b,
    u,
    {
      x: clamp(u.x + Math.cos(a) * d, b.bounds.left, b.bounds.right),
      y: clamp(u.y + Math.sin(a) * d, b.bounds.top, b.bounds.bottom),
    },
    'Sound',
    'Incoming fire',
    13,
  )
}
function facingAlong(u: Unit, c: Contact, angle: number) {
  return Math.cos(Math.atan2(c.y - u.y, c.x - u.x) - angle)
}
// Distress is only registered when the fall can be seen or heard nearby.
// An unwitnessed casualty can still be discovered on a subsequent scan.
export function noticeCasualty(b: Battle, u: Unit, mate: Unit, falling = false) {
  if (
    mate.evacuatedAt != null ||
    u === mate ||
    u.down ||
    u.reserve ||
    u.side !== mate.side ||
    (u.mind.witnessed.has(mate.s.id) &&
      (b.revision < 38 || !mate.dead || u.human.losses?.includes(mate.s.id)))
  )
    return
  const d = distance(u, mate)
  if (d > 24) return
  const heard =
    falling &&
    d < 5.5 &&
    (b.revision >= 18
      ? soundPath(b.environment!, u, mate).quietCost < 5.5
      : clear(b.boxes, u, mate, 1.95))
  const seen =
    d <= 24 * visibleFraction(b, u, mate, eyeHeight(u, b.time), 0.35) &&
    ((b.revision < 42 && d < 2.5) || facing(u, mate, d) >= Math.cos(senses(u).half)) &&
    sight(
      b.boxes,
      b.terrain,
      u,
      mate,
      eyeHeight(u, b.time),
      falling || mate.human.surrendered ? eyeHeight(mate, b.time) : 0.35,
    )
  if (!heard && !seen) return
  if (u.mind.witnessed.has(mate.s.id)) {
    if (seen) recognizeLoss(b, u, mate)
    return
  }
  u.mind.witnessed.add(mate.s.id)
  if (mate.human.surrendered) {
    note(b, u, 'Sight', last(mate.s) + ' surrendered', 'Saw a teammate put down his weapon.')
    return
  }
  if (b.revision < 12 || !mate.dead) callForAid(b, u, mate)
  u.stress = clamp(u.stress + 29 - u.s.stats.Composure * 0.7)
  if (b.revision >= 12) witness(b, u, mate, seen)
  u.nextThink = Math.min(u.nextThink, b.time + reaction(u))
  note(
    b,
    u,
    seen ? 'Sight' : 'Sound',
    last(mate.s) + ' down',
    (seen ? 'Spotted a fallen teammate ' : 'Heard a teammate fall ') +
      Math.round(d) +
      ' m away. Stress increased.',
  )
}
// The farther off the thing he describes, the less a report pins down.
function reportRadius(b: Battle, msg: Message) {
  const call = msg.call == null ? undefined : b.signals[msg.call]
  if (!seasoned(b) || !call) return 2.2
  return Math.max(2.2, Math.min(7, distance(call.origin, msg.point) * 0.13))
}
function listen(b: Battle, u: Unit) {
  while (u.message && u.message.at <= b.time) {
    const msg = u.message
    receive(b, u, msg, () =>
      report(b, u, msg.point, 'Radio', 'Radio from ' + msg.sender, reportRadius(b, msg), msg.seen),
    )
    u.message = u.mind.messages.shift()
  }
  if (b.time < u.mind.nextListen || (u.target && b.revision < 42)) return
  u.mind.nextListen = b.time + 0.95
  for (const v of b.units) {
    if (v.side === u.side || v.reserve || v.down || !v.moving || v.stance === 'Prone') continue
    const d = distance(u, v)
    const noiseScale = 1 - edge(v.s, 'Stealth') * 0.025
    if (
      d >
      (b.revision >= lastingRevision
        ? hearReach(u, footRange(u, b.time, v.stance === 'Standing') * noiseScale)
        : footRange(u, b.time, v.stance === 'Standing') * noiseScale)
    )
      continue
    if (u.mind.contacts.some((c) => c.visible && c.id === v.s.id)) continue
    if (b.revision >= 18) {
      const path = soundPath(b.environment!, u, v)
      if (
        path.quietCost <=
        (b.revision >= lastingRevision
          ? hearReach(u, stepRange(b.environment!, u, b.time, v.stance === 'Standing') * noiseScale)
          : stepRange(b.environment!, u, b.time, v.stance === 'Standing') * noiseScale)
      )
        noise(b, u, v, 'Footsteps', path.length, path.muffled, path.rain)
      continue
    }
    const muffled = !clear(b.boxes, u, v, 1.95)
    if (!muffled || d < 5) noise(b, u, v, 'Footsteps', d, muffled)
  }
}
function identify(b: Battle, u: Unit, v: Unit, known: Contact | undefined) {
  const now = b.time,
    d = distance(u, v),
    dot = facing(u, v, d)
  const { half, range } = senses(u)
  // A close silhouette is quick to identify, but still has to enter view.
  if (
    (d > 3 || b.revision >= 42) &&
    dot < Math.cos(half + (known?.visible && u.target === v ? 0.22 : 0))
  )
    return false
  if (b.revision >= lastingRevision) {
    const eyes = sightOf(u)
    const side = ((v.x - u.x) * -Math.sin(gaze(u)) + (v.y - u.y) * Math.cos(gaze(u))) / Math.max(0.01, d)
    const blocked = side >= 0 ? eyes.left : eyes.right
    if (blocked >= 0.72 && d > 4) return false
    if (blocked >= 0.35 && d > range * (1 - blocked * 0.42)) return false
  }
  const firing = now - v.lastShot < 1.3
  const alerted =
    !!known?.visible ||
    u.mind.team.requests.some((id) => distance(b.signals[id].point, v) < 5) ||
    u.mind.contacts.some((c) => distance(c, v) < Math.max(4, c.precision))
  const checking = u.mind.recheck && distance(u.mind.recheck, v) < 8
  const visibility =
    visibleFraction(b, u, v, eyeHeight(u, now), eyeHeight(v, now)) * smokeBetween(b, u, v)
  const reach = Math.max(
    searching(b) && distance(u, b.center) <= radius && distance(v, b.center) <= radius ? 16 : 0,
    (range +
      (firing ? 19 : 0) +
      (alerted ? 5 : 0) +
      (v.moving ? 4 : 0) -
      (v.stance === 'Prone' ? 15 : v.stance === 'Crouching' ? 6 : 0)) *
      visibility,
  )
  if (lifelike(b) && known?.visible) {
    // Once made out, a man is not lost to a blade of grass or because he
    // knelt. Smoke or a real screen still hides him quickly.
    if (d <= reach) {
      known.solidAt = now
      known.solidVisibility = visibility
    } else {
      const low = v.stance === 'Prone' ? 4.5 : v.stance === 'Crouching' ? 1.8 : 0
      const eased =
        (range + 9 + (now - v.lastShot < 4 ? 19 : 0) - low) *
        Math.max(visibility, (known.solidVisibility ?? 0) * 0.6)
      const veil = visibility < 0.12 || smokeBetween(b, u, v) < 0.5
      const hold = veil ? 0.35 : u.target === v ? 1.2 + 0.03 * u.s.stats.Awareness : 0.7
      return (
        ((!veil && d <= eased) || now - (known.solidAt ?? -9) < hold) &&
        sight(b.boxes, b.terrain, u, v, eyeHeight(u, now), eyeHeight(v, now))
      )
    }
  }
  if (d > reach || !sight(b.boxes, b.terrain, u, v, eyeHeight(u, now), eyeHeight(v, now))) return false
  // In the dark a shape has to be worked out before it is an enemy.
  const gloom =
    lifelike(b) &&
    !known?.visible &&
    !firing &&
    d > 6 &&
    (b.environment?.illumination(v, now, b.units) ?? 1) < 0.45
  if (known?.visible || d <= 3 || (d <= 20 && dot > 0.78 && v.stance === 'Standing' && !gloom))
    return true
  const dusk =
    b.revision >= 63 &&
    (b.environment?.conditions.light === 'Dusk' ||
      b.environment?.conditions.light === 'Night' ||
      smokeBetween(b, u, v) < 0.7)
  // Peripheral movement and partially concealed targets take multiple scans to resolve.
  const salience =
    (1.12 - (d / Math.max(1, reach)) * 0.62) *
    Math.sqrt(visibility) *
    (0.64 + Math.max(0, dot) * 0.36) *
    (firing ? 1.9 : 1) *
    (v.moving ? 1.22 : 1) *
    (alerted ? 1.35 : checking ? 1.2 : 1) *
    (v.stance === 'Prone' ? 0.62 : 1) *
    (1.25 - reaction(u) * 0.65) *
    (gloom ? 0.45 : dusk ? 0.92 : 1)
  const value = (u.mind.exposure.get(v.s.id) ?? 0) + salience
  if (value >= 1) return true
  if (gloom && value > 0.45) u.mind.glimpse = { x: v.x, y: v.y, until: now + 0.8 }
  u.mind.exposure.set(v.s.id, value)
  return undefined
}
function lose(b: Battle, u: Unit, c: Contact) {
  c.visible = false
  if (b.revision >= 35) c.personalReason = undefined
  c.lastLost = b.time
  // What he saw himself stays with him well after others have moved the mark.
  if (seasoned(b)) {
    c.expires = b.time + retention(u) * 2.2
    c.lostAt = { x: c.x, y: c.y, lift: c.lift }
  }
  c.cued = false
  c.lastAim = u.target?.s.id === c.id ? Math.min(0.75, u.aimed) : 0
  stamp(b, c, 'Lost sight', 'Sight', b.time)
  rememberArea(b, u, c)
  note(
    b,
    u,
    'Sight',
    'Lost sight · ' + tag(c),
    'Holding the last observed position to the ' + bearing(u, c) + '.',
  )
  if (u.target?.s.id === c.id) {
    if (
      combatRole(b, u) === 'Gunner' &&
      // An agreed fire mission owns all follow-up rounds and its own budget.
      (u.mind.team.covering == null || !b.signals[u.mind.team.covering].fire) &&
      (b.revision < 38 || (u.trait !== 'Cautious' && u.heat < 0.8 && u.mag > 2)) &&
      u.burst > 0 &&
      u.burstHeight != null &&
      !u.moving &&
      b.time - u.lastShot < 0.2 &&
      distance(u, c) >= 10 &&
      c.source === 'Sight'
    ) {
      u.suppression = {
        x: c.x,
        y: c.y,
        lift: c.lift,
        height: u.burstHeight,
        until: b.time + 0.55,
        remaining: Math.min(3, u.burst),
      }
    }
    finishResponse(b, u, 'Lost sight')
    u.target = undefined
    u.mind.carryAim = 0
    u.aimed = u.burst = 0
    u.nextThink = Math.min(u.nextThink, b.time + 0.1)
  }
}
// A witnessed fall is a local observation, never a team-wide death notice.
// If the view is obstructed the observer only retains the last known position.
export function observeFall(b: Battle, u: Unit, v: Unit) {
  if (u.side === v.side || u.down || u.reserve) return
  const m = u.mind
  const c = m.contacts.find((c) => c.visible && c.id === v.s.id)
  if (!c) return
  if (!identify(b, u, v, c)) {
    lose(b, u, c)
    rank(b, u)
    return
  }
  const left = u.target === v ? u.burst : 0
  if (u.target === v) {
    finishResponse(b, u, 'Saw fall')
    u.target = undefined
    u.aimed = u.burst = m.carryAim = 0
    u.nextThink = Math.min(u.nextThink, b.time + 0.1)
    if (u.state === 'Checking fire') u.state = 'Scanning'
  }
  if (lifelike(b) && !v.human.surrendered) {
    // The finger is still on the trigger, and nobody trusts a body at once.
    if (left > 0 && b.time - u.lastShot < 0.3)
      u.suppression = {
        x: v.x,
        y: v.y,
        lift: v.lift,
        height: 0.6,
        until: b.time + 0.35,
        remaining: Math.min(2, left),
      }
    const others = m.contacts.some((t) => t !== c && t.visible)
    c.visible = false
    c.cue = 'Fallen'
    c.lastLost = b.time
    c.id = undefined
    c.expires =
      b.time +
      (others
        ? 0.4
        : seasoned(b)
          ? // Alive or dead looks the same from here.
            distance(u, v) < 15
            ? 1.6 + roll(b, u, b.tick)
            : 2.2 + roll(b, u, b.tick) * 2.2
          : v.dead && distance(u, v) < 15
            ? 0.9
            : 1.9) +
      (u.trait === 'Cautious' ? 0.5 : 0) -
      experience(u) * 0.3
    c.clearedSince = undefined
    m.observedFalls++
    m.bodies.add(v.s.id)
    confirmKill(b, u, v)
    felled(b, u, v)
    note(b, u, 'Sight', 'Saw ' + tag(c) + ' fall', 'Keeps the rifle on him a moment longer.')
    rank(b, u)
    return
  }
  m.contacts = m.contacts.filter((t) => t !== c)
  m.observedFalls++
  confirmKill(b, u, v)
  closeTrack(b, u, c, 'Saw fall')
  const confirmed = b.revision >= 38 && v.attacker === u && v.dead
  note(
    b,
    u,
    'Sight',
    'Saw ' + tag(c) + ' fall',
    confirmed
      ? 'Confirmed kill. Stopped tracking this contact.'
      : 'Stopped tracking this contact. Condition unknown.',
  )
  rank(b, u)
}
function observeMotion(b: Battle, c: Contact, v: Unit) {
  const now = b.time
  const dt = now - c.at
  if (c.visible && dt > 0) {
    c.vx = c.vx * 0.7 + clamp((v.x - c.x) / dt, -4, 4) * 0.3
    c.vy = c.vy * 0.7 + clamp((v.y - c.y) / dt, -4, 4) * 0.3
  } else if (!c.visible) c.vx = c.vy = 0
  c.lift = b.revision >= 18 ? (v.lift ?? 0) : v.lift
  c.x = v.x
  c.y = v.y
  c.at = now
}
function track(b: Battle, u: Unit, v: Unit, c: Contact) {
  const d = distance(u, v)
  observeMotion(b, c, v)
  c.expires = b.time + retention(u)
  c.clearedSince = undefined
  if (!c.visible) {
    note(
      b,
      u,
      'Sight',
      'Visual contact · ' + tag(c),
      Math.round(d) +
        ' m ' +
        bearing(u, c) +
        ' · ' +
        v.stance.toLowerCase() +
        (v.moving ? ', moving.' : '.'),
    )
    c.visible = true
    stamp(b, c, c.lastLost != null ? 'Reacquired' : 'Visual confirmation')
  }
  u.mind.lastSeen = b.time
  const firing = b.time - v.lastShot < 1.45
  // Judge the direction of a weapon by the shoulders, even mid-glance.
  const facingMe = facing(v, u, d, v.face) > 0.94
  c.cue = firing ? (facingMe ? 'Firing this way' : 'Firing') : v.moving ? 'Moving' : v.stance
  const obstructed = blocked(b, u, v)
  const ally = b.revision >= 35 && firing && !obstructed ? threatenedAlly(b, u, v) : undefined
  if (b.revision >= 43) c.allyAtRisk = ally?.name
  const preference = ally
    ? { ['Fire toward ' + ally.name]: ally.score }
    : b.revision >= 35
      ? personalPriority(b, u, v, firing, facingMe, obstructed)
      : undefined
  if (preference) c.personalReason = Object.keys(preference)[0]
  const guard = u.mind.team.covering == null ? undefined : b.signals[u.mind.team.covering]
  c.reasons = {
    ...preference,
    ...(b.revision >= 36 &&
    u.mind.team.routes.some(
      (r) => r.until > b.time && r.flank && distance(v, r.stop) < 16 && distance(v, r.sector) > 6.5,
    )
      ? { 'Threat to flanking teammate': u.trait === 'Watchful' || u.trait === 'Protective' ? 18 : 10 }
      : {}),
    'In sight': 85,
    ...targetFactors(b, u, v, d, firing),
    'Requested sector': u.mind.team.requests.some((id) => distance(b.signals[id].point, c) < 5) ? 6 : 0,
    'Guarding this sector':
      (guard?.fire?.focus ?? guard?.track) === c.number ? (guard?.fire ? 14 : 9) : 0,
    [facingMe ? 'Firing this way' : 'Firing']: firing ? (facingMe ? 24 : 13) : 0,
    'Facing me': facingMe ? 5 : 0,
    'Support weapon': weaponFamily(v.s.gun) === 3 ? 4 : 0,
    Proximity: Math.max(0, 55 - d) * 0.47,
    'Close contact': d < 10 ? 18 : 0,
    'Already focused': u.target === v ? (u.mind.responses[0]?.end == null ? 16 : 11) : 0,
    'Teammate in the way': obstructed
      ? u.target === v && u.mind.laneSince >= 0 && b.time - u.mind.laneSince > 0.78
        ? -42
        : -22
      : 0,
  }
  c.priority = Object.values(c.reasons).reduce((a, v) => a + v, 0)
}
function prune(b: Battle, u: Unit) {
  const m = u.mind
  m.contacts = m.contacts.filter((c) => {
    if (c.visible) return true
    if (c.cue === 'Fallen') {
      if (c.expires > b.time) return true
      closeTrack(b, u, c, 'Saw fall')
      return false
    }
    if (c.expires <= b.time) {
      closeTrack(b, u, c, 'Expired')
      note(b, u, c.source, 'Forgot ' + tag(c), 'The observation is too old to use.')
      return false
    }
    const d = distance(u, c)
    // Require time to check a known position. A noise behind a wall remains unresolved.
    const clearView =
      d < senses(u).range * 0.83 * visibleFraction(b, u, c, eyeHeight(u, b.time), 0.48) &&
      facing(u, c, d) > 0.82 &&
      sight(b.boxes, b.terrain, u, c, eyeHeight(u, b.time), 0.48)
    if (!clearView) c.clearedSince = undefined
    else if (c.clearedSince == null) c.clearedSince = b.time
    else if (b.time - c.clearedSince > 1.15 + c.precision * 0.08) {
      closeTrack(b, u, c, 'Cleared')
      note(b, u, c.source, 'Cleared ' + tag(c), 'Checked the area and found no visible threat.')
      return false
    }
    return true
  })
}
function chance(b: Battle, u: Unit, salt: number) {
  return (
    ((Math.imul(b.plan.mission.seed ^ u.s.id, 0x9e3779b1) ^
      Math.imul(Math.floor(b.time * 5) + salt, 0x85ebca6b)) >>>
      0) /
    4294967296
  )
}

function falseAlarm(b: Battle, u: Unit) {
  if (b.revision < 63 || b.time < u.mind.nextFalse || u.target) return
  // A quiet opening should stay quiet. False alarms belong to a man who is
  // already strained or has just been shot at.
  if (u.stress < 18 && b.time - u.lastThreat > 6) return
  u.mind.nextFalse = b.time + 7 + (u.s.id % 5)
  const odds = 0.04 + u.stress * 0.0015 + (u.trait === 'Watchful' ? 0.03 : 0) - experience(u) * 0.03
  if (chance(b, u, 11) >= odds) return
  const angle = u.face + (chance(b, u, 12) - 0.5) * 1.4
  const d = 9 + chance(b, u, 13) * 10
  hearCue(
    b,
    u,
    {
      x: clamp(u.x + Math.cos(angle) * d, b.bounds.left, b.bounds.right),
      y: clamp(u.y + Math.sin(angle) * d, b.bounds.top, b.bounds.bottom),
    },
    'Uncertain movement',
    d,
    false,
  )
}

// He comes upon a man on the ground and stops on him until he is sure.
function findBody(b: Battle, u: Unit, v: Unit, old?: Contact) {
  const c = old ?? makeContact(u, v, 'Sight', b.time, 'Fallen', 0.75, 0.9)
  Object.assign(c, {
    x: v.x,
    y: v.y,
    lift: v.lift,
    at: b.time,
    source: 'Sight',
    cue: 'Fallen',
    visible: false,
  })
  c.id = undefined
  c.lastLost = b.time
  c.lostAt = undefined
  c.expires = b.time + 0.9 + (u.trait === 'Cautious' ? 0.5 : 0) + 0.9 * roll(b, u, v.s.id + 640)
  note(b, u, 'Sight', 'Man on the ground', 'Not moving. Checking him before going on.')
}

export function perceive(b: Battle, u: Unit) {
  listen(b, u)
  falseAlarm(b, u)
  if (b.revision >= 35) observeAllies(b, u, senses(u))
  const m = u.mind,
    now = b.time
  if (seasoned(b)) for (const a of m.allies) m.mates.set(a.id, { x: a.x, y: a.y, lift: a.lift, at: now })
  let best: Unit | undefined, primary: Contact | undefined
  for (const v of b.units) {
    if (v.side === u.side) {
      if (v.down && !v.reserve) noticeCasualty(b, u, v)
      continue
    }
    if (v.reserve) continue
    let c = m.contacts.find((c) => c.id === v.s.id)
    if (v.down && noticeBody(b, u, v)) findBody(b, u, v, c)
    const identified = !v.down && identify(b, u, v, c)
    if (!identified) {
      if (identified === false) {
        m.exposure.delete(v.s.id)
        m.glimpseAt.delete(v.s.id)
      } else if (!m.glimpseAt.has(v.s.id)) m.glimpseAt.set(v.s.id, now)
      if (c?.visible) lose(b, u, c)
      continue
    }
    m.exposure.delete(v.s.id)
    const seen: Point = { x: v.x, y: v.y, lift: b.revision >= 18 ? (v.lift ?? 0) : undefined }
    if (!c) {
      c = nearest(m.contacts, seen, now, 3, true)
      if (!c) c = makeContact(u, v, 'Sight', now, 'Visual', 0.75, 0.94)
      c.cued = c.source !== 'Sight'
    }
    if (!c.visible) {
      const matched = m.contacts.filter(
        (t) =>
          t !== c &&
          t.id == null &&
          sameLevel(t, seen) &&
          distance(t, v) < Math.min(4, Math.max(3, t.precision)),
      )
      if (u.social) confirmReport(b, u, [c.number, ...matched.map((t) => t.number)])
      if (matched.length) {
        c.cued = true
        c.trail = [...c.trail, ...matched.flatMap((t) => t.trail)]
          .sort((a, b) => b.time - a.time)
          .slice(0, 10)
        m.contacts = m.contacts.filter((t) => !matched.includes(t))
        m.merged += matched.length
      }
      Object.assign(c, { id: v.s.id, source: 'Sight', precision: 0.75, strength: 0.94 })
      c.recognition = now - (m.glimpseAt.get(v.s.id) ?? now)
      c.recognizedAt = now
    }
    m.glimpseAt.delete(v.s.id)
    track(b, u, v, c)
    if (!primary || c.priority > primary.priority) {
      best = v
      primary = c
    }
  }
  prune(b, u)
  updateAreas(b, u, senses(u).range)
  if (best !== u.target) {
    m.laneSince = -1
    m.firePause = undefined
    m.carryAim = m.aimTime = u.aimed = u.burst = 0
    if (best && primary) {
      beginResponse(b, u, primary, m.contacts.filter((c) => c.visible).length)
      note(
        b,
        u,
        'Action',
        'Focusing on ' + tag(primary),
        primary.cue + ' · ' + Math.round(distance(u, primary)) + ' m ' + bearing(u, primary) + '.',
      )
    }
    u.suppression = undefined
    u.target = best
  }
  rank(b, u)
  if (primary) {
    if (!u.side && !b.contact) {
      b.contact = true
      b.net('Contact', u, Math.round(distance(u, primary)) + ' m · ' + bearing(u, primary), primary)
      b.log(b.name(u) + ' · Contact, ' + Math.round(distance(u, primary)) + ' m', 'neutral', u)
    }
    contactCall(b, u, primary)
  }
}
// Between scans, keep a visual fix only while line of sight is unbroken.
export function maintain(b: Battle, u: Unit) {
  let changed = false
  if (u.mind.contacts.some((c) => !c.visible && c.expires <= b.time)) {
    prune(b, u)
    changed = true
  }
  for (const c of u.mind.contacts) {
    if (!c.visible) continue
    const v = b.units.find((v) => v.side !== u.side && v.s.id === c.id)
    if (!v || v.down || !identify(b, u, v, c)) {
      lose(b, u, c)
      changed = true
    } else {
      observeMotion(b, c, v)
      u.mind.lastSeen = b.time
      c.expires = b.time + retention(u)
      if (c.number === u.mind.primary) {
        u.memory = { x: c.x, y: c.y, lift: c.lift }
        u.memoryTime = b.time
      }
    }
  }
  if (changed) rank(b, u)
}

// Allow for the arc down to a low target, terrain height, crossing teammates and dispersion.
export function blocked(b: Battle, u: Unit, v: Unit | Suppression, origin: Point = u) {
  return blockedPoint(b, u, v, 'height' in v ? v.height : aimHeight(v, b.time), origin)
}
export function blockedPoint(
  b: Battle,
  u: Unit,
  v: Point,
  height: number,
  origin: Point = u,
  intendedAlly?: Unit,
) {
  const range = distance(origin, v)
  if (range < 0.1) return false
  const c = (v.x - origin.x) / range,
    s = (v.y - origin.y) / range
  const muzzle = altitude(b.terrain, origin) + eyeHeight(u, b.time) - (u.stance === 'Prone' ? 0.1 : 0.18)
  const target = altitude(b.terrain, v) + height
  const allowance =
    (0.019 + (20 - u.s.stats.Marksmanship) * 0.0014 + u.stress * 0.00023) * (u.moving ? 1.55 : 1)
  for (const mate of b.units) {
    if (
      mate === u ||
      mate === intendedAlly ||
      mate.side !== u.side ||
      (mate.down && !mate.draggedBy?.drag?.rescue) ||
      mate.reserve
    )
      continue
    const x = mate.x - origin.x,
      y = mate.y - origin.y,
      along = x * c + y * s
    if (along < -0.12 || along > range + 5.5) continue
    const extent = 0.51 + along * allowance + (mate.stance === 'Prone' ? 0.52 : mate.moving ? 0.32 : 0)
    if (Math.abs(y * c - x * s) > extent) continue
    const high = altitude(b.terrain, mate) + eyeHeight(mate, b.time) + 0.25 + along * allowance
    const ray = muzzle + (target - muzzle) * (along / range)
    if (ray < high && (!b.environment || ray >= altitude(b.terrain, mate) - 0.25 - along * allowance))
      return true
  }
  return false
}
