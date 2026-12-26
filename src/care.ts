import type { Contact } from './perception'
import { leaving } from './withdrawal'
import { fieldAid } from './identity'
import { alone } from './habits'
import { bleedShare } from './risk'
import { bond, takingRefuge, recognizeLoss, sureOfDeath } from './human'
import { coverAt } from './cover'
import { smokeBetween } from './ordnance'
import { hazard, loyalty } from './resolve'
import { stoodBy } from './convictions'
import { rifleman, lostRole } from './rifleman'
import { recordRescue } from './rescue'
import { changingAction, changingStance } from './animation'
import { recallDrill, applied, witnessed } from './drills'
import { memoryOf, strength } from './impressions'
import { rememberDuring, careExchange, aidReach } from './social'
import { edge } from './attributes'
import { needsAid, triageScore, waiting } from './triage'
import { knownDown } from './cooperation'
import { collect, type Drag } from './evacuation'
import { beginRescue, planRescue } from './extraction'
import { speak } from './voice'
import { note } from './psychology'
import { clear, distance, sight, type Point, type Terrain } from './arena'
import { last, clamp, lifelike, seasoned } from './model'
import type { Limb, Part, Stance } from './body'
import type { Unit, Battle } from './sim'
import {
  careTime,
  dressWound,
  helperNeedsCare,
  needsTourniquet,
  openWounds,
  readyWound,
  remainingBleed,
  usesWoundCare,
  woundCareRevision,
  woundKind,
} from './wounds'
import { feltWounds, lastingRevision, lostArm, lostLeg, sightLabel, visibleWound } from './lasting'

export interface Wound {
  region?: string
  flow?: import('./fluid').Flow
  response?: import('./deformation').Response
  part: Part
  limb?: Limb
  time: number
  severity: number
  bleed: number
  organs?: string[]
  entry?: -1 | 1
  severed?: boolean
  burn?: number
  blunt: boolean
  dressed: boolean
  angle: number
  kind?: import('./wounds').WoundKind
  care?: import('./wounds').FieldCare
  splinted?: boolean
  treatedAt?: number
  treatedBy?: number
  depth?: boolean
  control?: boolean
  slipped?: boolean
  strain?: number
  tourniquet?: boolean
  tourniquetAt?: number
  noticed?: boolean
  heldPain?: number
  feltAt?: number
}
export interface Aid {
  pressureDelay?: number
  usePatientKit?: boolean
  patient: Unit
  stop: Point
  elapsed: number
  duration: number
  started: boolean
}

export function injuryName(w: Wound) {
  if (w.severed) return 'Loss of ' + w.limb
  if (w.burn) return w.blunt ? 'Plate flash burn' : 'Flash burn · ' + (w.organs?.join(' + ') || w.part)
  return w.blunt ? 'Vest impact' : w.organs?.length ? w.organs.join(' + ') : (w.limb ?? w.part)
}
export const bloodLossRate = (u: Unit) =>
  u.dead ? 0 : u.bleeding * (u.moving ? 1.23 : 1) * (u.compression ? 0.35 : 1) * bleedShare(u)
export function condition(u: Unit) {
  if (u.dead) return 'Killed'
  if (u.evacuatedAt != null) return 'Evacuated'
  if (u.draggedBy?.drag?.linked)
    return u.draggedBy.drag.rescue ? 'Being pulled to cover' : 'Being evacuated'
  if (u.human.surrendered) return u.human.guard != null ? 'Detained' : 'Surrendered'
  if (u.down)
    return u.bleeding > 0.05
      ? 'Bleeding out'
      : u.wounds.some((w) => w.dressed)
        ? 'Stabilized'
        : 'Unconscious'
  if (lostLeg(u) && !u.down) return 'Crawling'
  if (sightLabel(u) === 'Blind') return 'Blind'
  if (u.bleeding > 0.05) return 'Bleeding'
  if (usesWoundCare(u) && openWounds(u).length) return 'Needs care'
  if (u.wounds.some((w) => w.dressed)) return 'Bandaged'
  return u.injury ? 'Bruised' : 'Fit'
}
export function changeStance(u: Unit, stance: Stance, now: number, terrain: Terrain = 0) {
  if (lostLeg(u) && !u.down) stance = 'Prone'
  if (stance === u.stance) return
  changingStance(terrain, u, now)
  u.previousStance = u.stance
  u.stanceAt = now
  u.stance = stance
  u.aimed *= 0.8
  u.balance *= 0.86
}
export function impairment(u: Unit, part: Part) {
  let n = 0
  for (const w of u.s.recovery ?? []) if (w.part === part) n += w.severity
  for (const w of u.wounds)
    if (w.part === part) n += w.severity * (w.splinted ? 0.58 : w.dressed ? 0.74 : 1)
  if (part === 'leg' && u.s.limits?.limp) n += 0.28
  if (part === 'arm' && u.s.limits?.grip) n += 0.28
  if (part === 'arm' && lostArm(u)) n += 0.85
  if (part === 'leg' && lostLeg(u)) n += 0.9
  return Math.min(1, n)
}
export function stillNeedsCare(u: Unit) {
  return usesWoundCare(u) ? openWounds(u).length > 0 : u.bleeding > 0.05
}
function hasDressing(u: Unit) {
  return u.kit || u.sparesMedical > 0
}
export function cancelAid(b: Battle, u: Unit) {
  if (!u.aid) return
  if (u.aid.patient.compression === u) u.aid.patient.compression = undefined
  if (u.aid.started) {
    changingAction(b, u)
    recordRescue(b, u, u.aid.patient, 'Treatment interrupted')
    b.log(b.name(u) + ' · Treatment interrupted', 'neutral', u)
    const reason = u.aid.patient.dead
      ? 'The casualty died.'
      : u.woundTime === b.time
        ? 'A hit interrupted treatment.'
        : b.time - u.lastThreat < 0.55
          ? 'Incoming fire forced a break in treatment.'
          : u.target && distance(u, u.target) < 9
            ? 'A threat is too close.'
            : 'Conditions no longer allow treatment.'
    note(b, u, 'Action', 'Treatment interrupted', reason + ' Dressing retained.')
  }
  u.aid = undefined
  u.nextAid = b.time + 2
  u.path = []
}
// Nothing near him and nobody about.
const quiet = (b: Battle, u: Unit) =>
  b.time - u.lastThreat >= 5 &&
  !u.mind.contacts.some((c) => c.cue !== 'Fallen' && (c.visible || b.time - c.at < 7))

// How long he keeps in mind that somebody was reported down.
const heardOf = (b: Battle, u: Unit, mate: Unit) =>
  b.time - (u.squad.casualties.get(mate.s.id) ?? -Infinity) < (seasoned(b) ? 60 : 10)

// Can he afford to turn his back? An enemy in plain view comes first, unless
// a teammate, smoke or a wall takes care of him. Too much fear also decides it.
export function exposedToEnemy(b: Battle, u: Unit, patient: Unit) {
  if (
    !lifelike(b) ||
    b.plan.triageDrill ||
    b.plan.mission.rescue ||
    patient.convoyIndex != null ||
    patient === u
  )
    return false
  if (u.human.fear > (u.medic || u.trait === 'Protective' ? 60 : 55)) return true
  // The last man standing still helps his friend once it has gone quiet.
  if ((u.mind.alone || alone(b, u)) && !(seasoned(b) && quiet(b, u))) return true
  // Somebody has agreed to watch over him while he works on the wound.
  const support = u.mind.team.support ?? (seasoned(b) && !patient.dead ? u.mind.team.duty : undefined)
  if (support != null && b.signals[support].task === 'Aid') return false
  return u.mind.contacts.some(
    (c) =>
      (c.visible || (seasoned(b) && stillThere(b, u, c))) &&
      distance(u, c) < 40 &&
      smokeBetween(b, u, c) > 0.5 &&
      !(distance(u, patient) < 1.5 && coverAt(b, u, c)),
  )
}
// He ducked out of sight a moment ago. That is no time to put the rifle down.
const stillThere = (b: Battle, u: Unit, c: Contact) =>
  c.source === 'Sight' && c.cue !== 'Fallen' && b.time - c.at < 2.5 && distance(u, c) < 25

// A man lying still and silent. Nobody knows until somebody has knelt beside
// him, but nobody runs out for him a third time either.
const worthChecking = (b: Battle, u: Unit, mate: Unit) =>
  seasoned(b) &&
  mate.convoyIndex == null &&
  !sureOfDeath(b, u, mate) &&
  (mate.checks ?? 0) < 2 &&
  !bleedingNearby(b, u)

// Somebody close by whom he knows to be hurt and could treat, with nobody
// seeing to him.
const bleedingNearby = (b: Battle, u: Unit) =>
  b.units.some(
    (p) =>
      p !== u &&
      p.side === u.side &&
      needsAid(p) &&
      helperNeedsCare(p, u.medic, u.traumaBag) &&
      distance(u, p) < 12 &&
      knownDown(u, p.s.id) &&
      (hasDressing(u) || hasDressing(p)) &&
      !p.draggedBy &&
      !b.units.some((v) => v.aid?.patient === p),
  )

// Once it has gone quiet the nearest free man crosses the field for a friend
// who is down. In a fight he only goes as far as he dares.
function goesFar(b: Battle, u: Unit, mate: Unit, d: number) {
  if (!seasoned(b) || !mate.down || b.mode(u) === 'Hold' || !quiet(b, u)) return false
  return !b.units.some(
    (v) =>
      v !== u &&
      v.side === u.side &&
      !v.down &&
      !v.reserve &&
      !v.aid &&
      !v.drag &&
      hasDressing(v) &&
      distance(v, mate) < d - 3 &&
      // He has to know about it and be in a state to go.
      (v.mind.witnessed.has(mate.s.id) || heardOf(b, v, mate)) &&
      !v.pinned &&
      !v.mind.refuge &&
      v.panickedUntil <= b.time &&
      v.stress <= 46 &&
      !takingRefuge(v) &&
      ((quiet(b, v) && b.mode(v) !== 'Hold') ||
        (distance(v, mate) < 6.5 && !v.target && b.time - v.lastThreat > 1.45)) &&
      !exposedToEnemy(b, v, mate) &&
      // And he has to be able to do something for him.
      (mate.dead ? worthChecking(b, v, mate) : helperNeedsCare(mate, v.medic, v.traumaBag)),
  )
}

// Anyone still crying out comes first.
function checksBody(b: Battle, u: Unit, mate: Unit) {
  const calling = [...u.mind.heardDown].some(
    ([id, p]) => id !== mate.s.id && b.time - p.at < 6 && distance(u, p) < 25,
  )
  return (
    seasoned(b) &&
    mate !== u &&
    mate.convoyIndex == null &&
    !mate.pronounced &&
    !calling &&
    !bleedingNearby(b, u) &&
    u.panickedUntil <= b.time &&
    b.time - u.lastThreat >= 0.55 &&
    !exposedToEnemy(b, u, mate)
  )
}

// Only a single volunteer may commit to a given patient. A kit is spent on completion.
export function assess(b: Battle, u: Unit) {
  const now = b.time
  if (
    u.aid ||
    u.stair ||
    u.drag ||
    (b.revision < 14 && !u.kit && !u.medic && !u.helped) ||
    u.down ||
    u.stunnedUntil > now ||
    u.nextAid > now ||
    takingRefuge(u) ||
    (!!u.mind.refuge && u.bleeding <= 0.15) ||
    u.panickedUntil > now ||
    (b.revision >= 40 &&
      (u.pinned ||
        (u.mind.team.covering != null &&
          b.signals[u.mind.team.covering].task === 'Rescue' &&
          u.bleeding <= 0.15))) ||
    (u.stress > 46 && (!u.reflection?.ties || u.stress > 55 || u.bleeding > 0.15))
  )
    return
  u.nextAid = now + 0.48
  if (!u.kit && b.revision < 14) return collect(b, u)
  const rescue = u.human.response?.kind === 'Wants to help' ? u.human.response.mate : undefined
  const equipped = u.medic && u.traumaBag
  const protective = u.medic || u.trait === 'Protective' || rescue != null
  const danger = now - u.lastThreat
  const felt = feltWounds(u)
  const selfCare =
    b.revision >= lastingRevision
      ? felt.length > 0 && helperNeedsCare({ ...u, wounds: felt }, u.medic, u.traumaBag)
      : b.revision >= woundCareRevision
        ? helperNeedsCare(u, u.medic, u.traumaBag)
        : u.bleeding > 0.15
  // Nobody unpacks a dressing in front of a man with a rifle unless he is
  // bleeding to death. First he wants something to hide behind.
  const human = lifelike(b)
  const seen = human && u.mind.contacts.some((c) => c.visible)
  const watched =
    human &&
    (seen ||
      u.mind.contacts.some(
        (c) => now - c.at < 8 && c.cue !== 'Fallen' && sight(b.boxes, b.terrain, u, c, 0.6, 1.45),
      ))
  const wanted = hasDressing(u) && selfCare && now - u.woundTime > 1.65
  const self = wanted && (!watched || u.blood < (seen ? 70 : 78))
  if (wanted && !self && !u.cover) u.nextCover = Math.min(u.nextCover, now)
  const unsafe =
    danger < (protective ? 1.1 : 1.45) ||
    (u.target && distance(u, u.target) < (self ? 12 : protective ? 15 : 19))
  const canPull =
    b.revision >= 40 &&
    !self &&
    !u.reserve &&
    !(b.revision >= lastingRevision && (lostArm(u) || lostLeg(u))) &&
    !leaving(b, u) &&
    !b.plan.mission.rescue &&
    !b.plan.triageDrill
  if (unsafe && !canPull) return
  const canTreat = !unsafe && (!u.target || danger > (protective ? 2.5 : 3.5))
  let drag: Drag | undefined
  let patient: Unit | undefined,
    stop: Point | undefined,
    score = -1
  if (self && (!u.target || (u.cover && distance(u, u.cover) < 0.4) || danger > 2.8 || u.blood < 77)) {
    patient = u
    stop = { x: u.x, y: u.y, lift: u.lift }
  } else if (canPull || canTreat) {
    for (const mate of b.units) {
      const crew = mate.convoyIndex != null
      // A voice calling from behind a wall is enough to go and look.
      const called = human && mate.down ? u.mind.heardDown.get(mate.s.id) : undefined
      const reported =
        crew || heardOf(b, u, mate) || (!!called && now - called.at < 20 && distance(called, mate) < 3)
      if (
        mate.side !== u.side ||
        (!canPull && !hasDressing(u) && !hasDressing(mate)) ||
        mate.reserve ||
        (mate.dead && !worthChecking(b, u, mate)) ||
        mate.draggedBy ||
        mate.evacuatedAt != null ||
        mate.human.surrendered ||
        (!mate.down &&
          !(
            b.revision >= lastingRevision &&
            visibleWound(mate) &&
            (reported || u.mind.witnessed.has(mate.s.id) || distance(u, mate) < 4.5)
          )) ||
        (!reported &&
          !u.mind.witnessed.has(mate.s.id) &&
          (b.revision >= 42 || distance(u, mate) > 2.5)) ||
        (b.revision >= woundCareRevision
          ? !mate.dead && !helperNeedsCare(mate, u.medic, u.traumaBag)
          : mate.bleeding <= 0.05) ||
        (mate.down && now - mate.fell < 0.5)
      )
        continue
      const personal = crew ? 0 : loyalty(u, mate.s.id)
      if (u.stress > 46 + personal) continue
      const d = distance(u, mate)
      if (b.units.some((v) => !v.down && v.aid?.patient === mate)) continue
      const pull = canPull && !crew && !mate.dead ? planRescue(b, u, mate) : undefined
      if (!pull && !crew && exposedToEnemy(b, u, mate)) continue
      if (!pull && (!canTreat || (!hasDressing(u) && !hasDressing(mate)))) continue
      if (
        !pull &&
        !crew &&
        (d -
          (u.reflection?.patient === mate.s.id && u.reflection.protectUntil > now ? 3 : 0) -
          aidReach(u, mate) -
          fieldAid(b.revision, u.s, mate.s, bond(b, u, mate)) -
          (mate.s.id === rescue ? 5 : 0) -
          (equipped ? 10 : u.medic ? 6 : rifleman(b, u) && lostRole(b, u, 'Medic') ? 3 : 0) >
          (u.target
            ? protective
              ? 5
              : 3.8
            : (protective ? 9.6 : 6.5) + (reported ? 3 : 0) + u.s.stats.Fieldcraft * 0.18) +
            (goesFar(b, u, mate, d) ? 28 : 0) ||
          (!b.environment && !clear(b.boxes, u, mate, 0, 0.36)))
      )
        continue
      const need =
        b.revision >= 14
          ? triageScore(b, u, mate, d, rescue)
          : (mate.s.id === rescue ? 34 : 14) - d + (100 - mate.blood) * 0.1 + mate.bleeding
      // A silent man waits until everybody who can still be helped has been.
      const urgency = mate.dead ? need / 1e4 - 0.5 : need
      if (urgency <= score) continue
      if (pull) {
        score = urgency
        drag = pull
        continue
      }
      const t = Math.max(0, 1 - 1.18 / Math.max(0.01, d))
      let approach: Point = crew
        ? { x: mate.x - 1.04, y: mate.y }
        : { x: u.x + (mate.x - u.x) * t, y: u.y + (mate.y - u.y) * t }
      if (b.environment && !crew) {
        // Approach along the final leg of the route on the patient's floor.
        // An offset measured from outside the room can land behind a wall.
        const path = b.paths.find(u, mate)
        if (!path.length) continue
        const prev = path.at(-2) ?? u
        const fraction = Math.min(1, 1.06 / Math.max(0.01, distance(prev, mate)))
        approach = {
          x: mate.x + (prev.x - mate.x) * fraction,
          y: mate.y + (prev.y - mate.y) * fraction,
          lift: mate.lift,
        }
        if (!clear(b.boxes, approach, mate, 0.1)) approach = { x: mate.x, y: mate.y, lift: mate.lift }
      }
      const usable = (p: Point) => clear(b.boxes, p, mate, 0, 0.36) && b.paths.find(u, p).length > 0
      if (crew && !usable(approach)) {
        // A wall to the west of the casualty must not leave them untreated.
        const { x, y } = mate
        const other =
          b.revision >= 65 &&
          [
            { x, y: y - 1.04 },
            { x, y: y + 1.04 },
            { x: x + 1.04, y },
            { x, y },
          ].find(usable)
        if (!other) continue
        approach = other
      }
      score = urgency
      drag = undefined
      patient = mate
      stop = approach
    }
  }
  if (drag) return beginRescue(b, u, drag)
  if (unsafe) return
  if (!patient || !stop) return collect(b, u)
  if (u.stress > 46 && patient !== u)
    hazard(b, u, patient, 'Moved to give aid above his normal stress limit.')
  startAid(b, u, patient, stop)
}

export function startAid(b: Battle, u: Unit, patient: Unit, stop: Point, afterPull = false) {
  const equipped = u.medic && u.traumaBag
  if (patient.dead) patient.checks = (patient.checks ?? 0) + 1
  if (patient !== u)
    stoodBy(b, u, patient.s.id, 'Went to his aid. Will consider a safe approach 2 m farther away.')
  const memory = memoryOf(u, patient.s.id, 'Rescue')
  if (memory)
    rememberDuring(
      b,
      u,
      memory,
      'Willing to go ' + strength(memory) / 4 + ' m farther to return the favour.',
    )
  if (u.human.response?.kind === 'Fighting back') u.human.response = undefined
  u.aid = {
    ...(!hasDressing(u) ? { usePatientKit: true } : {}),
    patient,
    stop,
    elapsed: 0,
    duration:
      ((patient === u ? 4.6 : 5.8) -
        u.s.stats.Fieldcraft * 0.1 +
        impairment(u, 'arm') * 2 +
        u.human.shock * 0.025 +
        (b.revision >= woundCareRevision && readyWound(patient, u.medic, u.traumaBag)
          ? careTime(readyWound(patient, u.medic, u.traumaBag)!)
          : 0)) *
      (u.medic ? 0.65 : 1) *
      (equipped && patient !== u ? 0.75 : 1) *
      (1 - edge(u.s, 'Medical') * 0.025),
    started: false,
  }
  u.burst = u.aimed = 0
  u.path = []
  if (b.revision >= 14 && patient !== u) {
    note(
      b,
      u,
      'Action',
      'Triage · ' + last(patient.s),
      (!u.side && b.priority === patient.s.id ? 'Command priority. ' : '') +
        (equipped ? 'Trauma bag ready. ' : '') +
        (u.kit ? 'Using own dressing.' : 'Using casualty’s dressing.') +
        (b.revision >= woundCareRevision && readyWound(patient, u.medic, u.traumaBag)
          ? ' Treating ' + injuryName(readyWound(patient, u.medic, u.traumaBag)!) + '.'
          : ''),
    )
  }
  if (patient !== u && !afterPull)
    b.log(b.name(u) + ' · Moving to help ' + last(patient.s), 'neutral', u)
}
export function treat(b: Battle, u: Unit, dt: number) {
  const aid = u.aid
  if (!aid) return false
  const patient = aid.patient
  if (patient.dead && checksBody(b, u, patient)) {
    if (distance(u, patient) > 1.46 || u.stair) return false
    u.moving = false
    u.velocity.x = u.velocity.y = 0
    u.state = 'Checking ' + last(patient.s)
    changeStance(u, 'Crouching', b.time, b.terrain)
    aid.elapsed += dt
    if (aid.elapsed < 1.6 - u.s.stats.Fieldcraft * 0.03) return true
    patient.pronounced = { by: u.s.id, at: b.time }
    u.aid = undefined
    u.nextAid = b.time + 2
    b.log(b.name(u) + ' · ' + last(patient.s) + ' is gone', 'bad', u)
    recognizeLoss(b, u, patient)
    return true
  }
  if (
    patient.dead ||
    (aid.usePatientKit && !hasDressing(patient)) ||
    (b.revision >= woundCareRevision
      ? !helperNeedsCare(patient, u.medic, u.traumaBag)
      : patient.bleeding <= 0.05) ||
    u.panickedUntil > b.time ||
    u.stress > 58 ||
    u.stunnedUntil > b.time ||
    b.time - u.lastThreat < 0.55 ||
    (u.target && distance(u, u.target) < 9) ||
    (patient !== u && exposedToEnemy(b, u, patient))
  ) {
    cancelAid(b, u)
    if (seasoned(b) && patient.dead && bleedingNearby(b, u)) u.nextAid = b.time
    return false
  }
  if (
    distance(u, patient) > 1.46 ||
    (b.environment && (u.stair || (u !== patient && !clear(b.boxes, u, patient, 0.1))))
  )
    return false
  const self = patient === u
  if (!aid.started) {
    changingAction(b, u)
    aid.started = true
    const use = recallDrill(b, u, 'First aid')
    if (use) {
      const saved = aid.duration * (0.05 + use.level * 0.045)
      aid.duration -= saved
      aid.pressureDelay = 0.32 - 0.04 * use.level
      applied(
        b,
        u,
        use,
        'Pressure after ' +
          aid.pressureDelay.toFixed(2) +
          ' s. Dressing time reduced by ' +
          saved.toFixed(2) +
          ' s.',
      )
    }
    recordRescue(b, u, patient, self ? 'Self-aid' : 'First aid')
    if (!self) speak(b, u, 'aid')
    b.log(b.name(u) + (self ? ' · Applying dressing' : ' · Treating ' + last(patient.s)), 'neutral', u)
  }
  u.moving = false
  u.velocity.x = u.velocity.y = 0
  u.state = self ? 'Self-aid' : 'Treating ' + last(patient.s)
  changeStance(
    u,
    self && (u.stance === 'Prone' || (lifelike(b) && !u.cover)) ? 'Prone' : 'Crouching',
    b.time,
    b.terrain,
  )
  aid.elapsed += dt
  if (b.revision >= 14 && aid.elapsed >= (aid.pressureDelay ?? 0.4) && !patient.compression) {
    patient.compression = u
    patient.pressureAt = b.time
    recordRescue(b, u, patient, 'Pressure')
    b.log(b.name(patient) + ' · Pressure applied', 'neutral', patient)
  }
  if (aid.elapsed >= aid.duration) {
    witnessed(u, 'First aid')
    const focused =
      b.revision >= woundCareRevision ? readyWound(patient, u.medic, u.traumaBag) : undefined
    if (focused) {
      const splint = !!(u.medic && u.traumaBag && (focused.kind ?? woundKind(focused)) === 'fracture')
      const tourniquet = !!(u.medic && u.traumaBag && needsTourniquet(focused))
      dressWound(focused, b.time, u.s.id, splint, tourniquet)
      patient.bleeding = remainingBleed(patient)
    } else {
      for (const w of patient.wounds) if (w.bleed > 0) w.dressed = true
      patient.bleeding = 0
    }
    patient.compression = undefined
    patient.treatedAt = b.time
    patient.treatedBy = u.s.id
    recordRescue(b, u, patient, 'Dressing secured')
    if (!self) {
      u.helped++
      careExchange(b, u, patient)
    }
    patient.pain *= 0.7
    patient.stress = clamp(patient.stress - 15)
    const remaining = b.revision >= woundCareRevision ? openWounds(patient).length : 0
    if (patient.down) patient.state = remaining ? 'Still wounded' : 'Stabilized'
    b.log(
      b.name(patient) +
        (focused
          ? ' · ' +
            injuryName(focused) +
            (focused.tourniquet ? ' tourniquet applied' : focused.splinted ? ' splinted' : ' dressed')
          : self
            ? ' · Bleeding controlled'
            : ' · Stabilized by ' + last(u.s)),
      u.side ? 'neutral' : 'good',
      patient,
    )
    note(
      b,
      u,
      'Action',
      focused
        ? injuryName(focused) + ' cared for'
        : self
          ? 'Bleeding controlled'
          : last(patient.s) + ' stabilized',
      focused
        ? remaining
          ? remaining + (remaining === 1 ? ' wound still needs care.' : ' wounds still need care.')
          : 'Dressing used. Bleeding stopped' +
            (patient.down ? ' but the casualty remains out of action.' : '.')
        : 'Dressing used. Bleeding stopped' +
            (patient.down ? ' but the casualty remains out of action.' : '.'),
    )
    const supply = aid.usePatientKit ? patient : u
    if (supply.sparesMedical) supply.sparesMedical--
    else supply.kit = false
    if (aid.usePatientKit) b.log(b.name(u) + ' · Used ' + last(patient.s) + '’s dressing', 'neutral', u)
    changingAction(b, u)
    u.lastTreatment = b.time
    u.aid = undefined
    u.nextThink = 0
    u.path = []
    if (
      b.revision >= woundCareRevision &&
      remaining &&
      hasDressing(self ? patient : u) &&
      (self || !waiting(b, u))
    ) {
      startAid(b, u, patient, stopFor(u, patient), true)
    } else if (!self) {
      // Give the next reachable casualty a chance before committing both hands to a drag.
      if (b.revision >= 14 && waiting(b, u)) u.nextAid = b.time
      else collect(b, u)
    }
  }
  return true
}
function stopFor(u: Unit, patient: Unit): Point {
  return patient === u
    ? { x: u.x, y: u.y, lift: u.lift }
    : { x: patient.x, y: patient.y, lift: patient.lift }
}
