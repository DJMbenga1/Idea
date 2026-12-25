import { roll } from './instinct'
import { alarm } from './human'
import { experience, note } from './psychology'
import { fileBoxes, altitude, clear, distance, sight, type Box, type Point } from './arena'
import { eyeHeight, gaze } from './body'
import { lifelike, clamp, weapons } from './model'
import type { Wound } from './care'
import type { Limb } from './body'
import { missing } from './body'
import { beginFall } from './animation'
import { startDoor } from './doorMotion'
import { damageCover } from './destruction'
import { checkSupport, removeSection } from './collapse'
import { connectHouse } from './structure'
import { recordInjury } from './trauma'
import {
  markWound,
  remainingBleed,
  reopenDressed,
  woundCareRevision,
  woundControlRevision,
  woundDepthRevision,
} from './wounds'
import { lastingRevision, lostArm, markUnnoticed, throwReach } from './lasting'
import type { Battle, Round, Unit } from './sim'

export const blastRevision = 64

export const sidearms = [
  {
    name: 'PM',
    caliber: '9×18',
    mag: 8,
    weight: 0.73,
    magKg: 0.08,
    roundWeight: 0.01,
    speed: 315,
    spread: 1.42,
    interval: 0.72,
    kick: 0.011,
    penetration: 0.38,
    length: 0.16,
    price: 260,
    type: 'Service pistol',
  },
  {
    name: 'M1911A1',
    caliber: '.45 ACP',
    mag: 7,
    weight: 1.1,
    magKg: 0.11,
    roundWeight: 0.015,
    speed: 253,
    spread: 1.28,
    interval: 0.84,
    kick: 0.018,
    penetration: 0.46,
    length: 0.22,
    price: 340,
    type: 'Service pistol',
  },
] as const

export const grenadeKinds = [
  {
    name: 'Fragmentation grenade',
    kind: 'frag' as const,
    kg: 0.6,
    price: 48,
    detail:
      'Thrown 10–28 m at cover, a cluster, or a blocked lane. A close burst can tear limbs and break crates, doors and walls.',
  },
  {
    name: 'Smoke grenade',
    kind: 'smoke' as const,
    kg: 0.54,
    price: 24,
    detail: 'Lays smoke for about 18 seconds. Soldiers use it to cross or break contact.',
  },
]

export type SidearmCarry = {
  model: number
  condition: number
  magazines: number[]
}

export type Flying = {
  x: number
  y: number
  tx: number
  ty: number
  due: number
  kind: 'frag' | 'smoke'
  from: number
  side: number
  // When it left the hand, when each man could first understand it, and the
  // first shout on either side.
  born?: number
  seen?: Map<number, number>
  called?: ((Point & { at: number }) | undefined)[]
}
// An arm going back. The throw comes at the end of it.
export type Throw = { at: Point; kind: 'frag' | 'smoke'; since: number; due: number; why: string }

export type BlastMark = Point & { time: number; radius: number }
export type SmokeCloud = Point & { radius: number; until: number }
export type FirePatch = Point & { radius: number; until: number; fuel: number }

export type Ordnance = {
  flying: Flying[]
  blasts: BlastMark[]
  smoke: SmokeCloud[]
  fires: FirePatch[]
}

export const emptyOrdnance = (): Ordnance => ({ flying: [], blasts: [], smoke: [], fires: [] })

export function sidearmOf(model: number) {
  return sidearms[model] ?? sidearms[0]
}

export function carriedSidearm(u: Unit) {
  return u.sidearm
}

export function sidearmReady(u: Unit) {
  return !!u.sidearm && u.sidearm.condition > 0 && (u.sideMag > 0 || u.sideSpare.some((n) => n > 0))
}

export function rifleDry(u: Unit) {
  return !u.mag || u.reload > 0 || u.jam > 0 || (!!u.fault && u.fault !== 'Misfire' && !u.chamber)
}

export function drawSidearm(b: Battle, u: Unit) {
  if (u.drawn === 'sidearm' || !sidearmReady(u) || u.down) return false
  u.drawn = 'sidearm'
  u.reload = 0
  u.burst = 0
  if (lifelike(b)) {
    u.aimed = 0
    u.cool = Math.max(u.cool, 0.9)
  }
  if (u.sideMag <= 0) reloadSidearm(u)
  note(
    b,
    u,
    'Action',
    'Sidearm drawn',
    sidearmOf(u.sidearm!.model).name + ' · ' + u.sideMag + ' rounds.',
  )
  b.log(b.name(u) + ' · Sidearm drawn · ' + sidearmOf(u.sidearm!.model).name, 'neutral', u)
  u.state = 'Drawing sidearm'
  return true
}

// Both hands are on the pistol and the danger is close. The rifle waits.
export function pistolOut(b: Battle, u: Unit) {
  return lifelike(b) && u.drawn === 'sidearm' && sidearmReady(u) && b.time - u.mind.closeThreatAt < 1.5
}

export function holsterSidearm(u: Unit) {
  if (u.drawn !== 'sidearm') return
  if (rifleDry(u)) return
  u.drawn = 'rifle'
}

export function reloadSidearm(u: Unit) {
  if (!u.sidearm || u.sideMag > 0) return false
  const index = u.sideSpare.findIndex((n) => n > 0)
  if (index < 0) return false
  u.sideMag = u.sideSpare[index]
  u.sideSpare.splice(index, 1)
  return true
}

export function activeWeapon(u: Unit) {
  if (u.drawn === 'sidearm' && u.sidearm) {
    const gun = sidearmOf(u.sidearm.model)
    return { ...gun, burst: 1, mag: gun.mag }
  }
  return undefined
}

// Typical error of a throw, in metres.
const throwSpread = (range: number) => 0.3 + 0.035 * range

function knownMate(b: Battle, u: Unit, v: Unit) {
  if (u.mind.allies.some((a) => a.id === v.s.id)) return true
  // Ally snapshots stop at 18 m. A farther teammate still counts if the thrower can see him.
  if (distance(u, v) <= 18) return false
  const eye = eyeHeight(u, b.time)
  const head = eyeHeight(v, b.time)
  if (!sight(b.boxes, b.terrain, u, v, eye, head)) return false
  const bearing = Math.atan2(v.y - u.y, v.x - u.x)
  return Math.cos(bearing - gaze(u)) > 0.2
}

function friendsClear(b: Battle, u: Unit, point: Point, radius: number) {
  if (b.revision >= 63)
    return !b.units.some((v) => {
      if (v === u || v.side !== u.side || v.reserve || v.evacuatedAt != null || v.down) return false
      const seen = u.mind.allies.find((a) => a.id === v.s.id)
      if (seen) return distance(seen, point) < radius
      return knownMate(b, u, v) && distance(v, point) < radius
    })
  return !b.units.some(
    (v) =>
      v !== u &&
      v.side === u.side &&
      !v.reserve &&
      v.evacuatedAt == null &&
      !v.down &&
      distance(v, point) < radius,
  )
}

function groupedContacts(u: Unit, target: Point) {
  return u.mind.contacts.filter((c) => c.visible && distance(c, target) < 5).length
}

function throwAt(b: Battle, u: Unit, target: Point, kind: 'frag' | 'smoke') {
  const scatter =
    (b.rng() - 0.5) *
    (kind === 'frag' ? 2.4 : 1.6) *
    (1.15 - u.s.stats.Marksmanship * 0.02) *
    (b.revision >= lastingRevision && lostArm(u) ? 1.55 : 1)
  let tx = target.x + scatter
  let ty = target.y + (b.rng() - 0.5) * 1.8
  if (lifelike(b)) {
    // Misses grow with the distance, mostly long or short, and the thing
    // rolls on a little after it lands.
    const angle = Math.atan2(target.y - u.y, target.x - u.x)
    const spread =
      throwSpread(distance(u, target)) *
      (u.stress > 45 || !u.target ? 1.3 : 1) *
      (u.stance === 'Prone' ? 1.5 : 1) *
      (b.revision >= lastingRevision && lostArm(u) ? 1.55 : 1)
    const wobble = () => (b.rng() + b.rng() + b.rng() - 1.5) * 2 * spread
    const long = wobble() + 0.5 + b.rng(),
      wide = wobble() * 0.6
    tx = target.x + Math.cos(angle) * long - Math.sin(angle) * wide
    ty = target.y + Math.sin(angle) * long + Math.cos(angle) * wide
  }
  const flight = 0.85 + distance(u, { x: tx, y: ty }) * 0.035
  b.ordnance.flying.push({
    x: u.x,
    y: u.y,
    tx,
    ty,
    due: b.time + flight + (kind === 'frag' ? 1.15 : 0.4),
    kind,
    from: u.s.id,
    side: u.side,
    ...(lifelike(b) ? { born: b.time, seen: new Map<number, number>() } : {}),
  })
  u.nextThrow = b.time + 4.5
  u.lastThrow = b.time
  u.moving = false
  u.state = kind === 'frag' ? 'Throwing grenade' : 'Throwing smoke'
  b.log(b.name(u) + (kind === 'frag' ? ' threw a fragmentation grenade' : ' threw smoke'), 'neutral', u)
  note(
    b,
    u,
    'Action',
    kind === 'frag' ? 'Grenade away' : 'Smoke away',
    kind === 'frag'
      ? 'Fragmentation grenade. Remaining ' + u.frags + '.'
      : 'Smoke. Remaining ' + u.smokes + '.',
  )
}

export function considerKit(b: Battle, u: Unit) {
  if (b.revision < 56 || u.down || u.reserve || u.aid || u.drag) return false
  if (u.drawn === 'sidearm' && u.sideMag <= 0) reloadSidearm(u)
  const target = u.target && !u.target.down ? u.target : undefined
  const range = target ? distance(u, target) : Infinity

  if (lifelike(b)) {
    // The pistol is for a dead rifle and a close enemy. The rifle is seen to
    // when the danger has passed, and a working rifle always comes first.
    let threat = range
    for (const c of u.mind.contacts)
      if ((c.visible || b.time - c.at < 2) && c.cue !== 'Fallen')
        threat = Math.min(threat, distance(u, c))
    if (threat < 15) u.mind.closeThreatAt = b.time
    const nearlyLoaded = u.reload > 0 && u.reload < (threat < 8 ? 0.8 : 1.4)
    if (rifleDry(u) && sidearmReady(u) && threat < 15 && !nearlyLoaded) {
      if (u.drawn !== 'sidearm' || u.reload) u.swap = undefined
      u.reload = 0
      drawSidearm(b, u)
    } else if (u.drawn === 'sidearm' && !rifleDry(u)) {
      holsterSidearm(u)
      u.cool = Math.max(u.cool, 0.6)
    }
  } else if (rifleDry(u) && sidearmReady(u) && (target || b.time - u.lastThreat < 3)) drawSidearm(b, u)
  else if (target && range < 8 && sidearmReady(u)) drawSidearm(b, u)
  else if (u.drawn === 'sidearm' && !rifleDry(u) && range > 14) holsterSidearm(u)

  if (u.mind.throwing) return finishThrow(b, u, u.mind.throwing)

  // Finish the burst first. One pair of hands.
  if (lifelike(b) && (u.suppression || u.burst || u.reload > 0)) return false

  const modern = b.revision >= blastRevision
  if (b.time < u.nextThrow || u.stress > (modern ? 84 : 62)) return false
  if (b.units.some((v) => v.side === u.side && v !== u && b.time - v.lastThrow < (modern ? 4 : 8)))
    return false
  // Somebody close by already has his arm back.
  if (
    lifelike(b) &&
    b.units.some(
      (v) => v.side === u.side && v !== u && !v.down && v.mind.throwing && distance(u, v) < 30,
    )
  )
    return false

  if (modern && throwFrag(b, u)) return true

  if (
    u.smokes > 0 &&
    target &&
    range > 11 &&
    range < (b.revision >= lastingRevision ? throwReach(u, 36) : 36) &&
    (lifelike(b)
      ? smokeHelps(b, u, target)
      : u.pinned || b.mode(u) === 'Withdraw' || (u.advancing && range > 16)) &&
    friendsClear(b, u, target, 3)
  ) {
    const mid = { x: (u.x + target.x) / 2, y: (u.y + target.y) / 2 }
    if (lifelike(b)) return windUp(b, u, mid, 'smoke', 'Screen the crossing')
    u.smokes--
    throwAt(b, u, mid, 'smoke')
    return true
  }

  if (
    !modern &&
    u.frags > 0 &&
    (u.pinned || u.shots >= 3) &&
    target &&
    range >= 11 &&
    range <= (b.revision >= lastingRevision ? throwReach(u, 28) : 28) &&
    (b.revision >= 63 || !u.pinned) &&
    friendsClear(b, u, target, 12) &&
    sight(b.boxes, b.terrain, u, target, 1.4, 1.1)
  ) {
    const grouped =
      b.revision >= 63
        ? groupedContacts(u, target)
        : b.units.filter((v) => v.side !== u.side && !v.down && !v.reserve && distance(v, target) < 5)
            .length
    const covered = !!target.cover
    if (grouped >= 2 || covered) {
      if (!friendsClear(b, u, target, 12)) return false
      u.frags--
      throwAt(b, u, target, 'frag')
      return true
    }
  }
  return false
}

// A grenade is for a contact the rifle cannot finish cleanly. Both sides
// use the same judgment. A lone man in the open stays a rifle shot. Cover,
// a cluster, or a blocked lane is worth a grenade once the rifle has been
// tried, or at once when the thrower is pinned or the rifle cannot fire.
// The landing point stays clear of teammates, including throw scatter.
function knownBurst(b: Battle, u: Unit) {
  // Throw at what he saw and where he saw it. The man may have moved on.
  if (lifelike(b))
    return u.mind.contacts
      .filter((c) => c.expires > b.time && b.time - c.at < 4.5 && c.id != null && c.cue !== 'Fallen')
      .sort((a, c) => distance(u, a) - distance(u, c))[0]
  if (u.target && !u.target.down && !u.target.reserve) return u.target
  const seen = u.mind.contacts
    .filter((c) => c.expires > b.time && b.time - c.at < 6 && c.id != null)
    .sort((a, c) => distance(u, a) - distance(u, c))[0]
  if (!seen) return
  return b.units.find((v) => v.s.id === seen.id && !v.down && !v.reserve) ?? seen
}

// Pull the pin, get the arm back, throw. The rifle is out of the fight for
// that long, and a hit or a duck ends it.
function windUp(b: Battle, u: Unit, at: Point, kind: Throw['kind'], why: string) {
  const time = 0.9 + 0.3 * roll(b, u, b.tick) + (1 - experience(u)) * 0.2
  u.mind.throwing = {
    at: { x: at.x, y: at.y, lift: at.lift },
    kind,
    since: b.time,
    due: b.time + time,
    why,
  }
  u.burst = u.aimed = 0
  u.path = []
  u.state = kind === 'frag' ? 'Readying grenade' : 'Readying smoke'
  return true
}

function finishThrow(b: Battle, u: Unit, act: Throw) {
  const frag = act.kind === 'frag'
  if (u.woundTime >= act.since || b.time - act.due > 0.5 || !(frag ? u.frags : u.smokes)) {
    u.mind.throwing = undefined
    u.nextThrow = Math.max(u.nextThrow, b.time + 2)
    return false
  }
  u.state = frag ? 'Readying grenade' : 'Readying smoke'
  if (b.time < act.due) return true
  u.mind.throwing = undefined
  if (!friendsClear(b, u, act.at, frag ? 12 : 3)) return false
  if (frag) u.frags--
  else u.smokes--
  throwAt(b, u, act.at, act.kind)
  if (!frag) awaitSmoke(b, u, act.at)
  if (frag) note(b, u, 'Judgment', 'Grenade', act.why + '. Teammates are clear of the burst.')
  return true
}

// The thrower and the men who saw it go wait for it to build, then use it.
function awaitSmoke(b: Battle, u: Unit, at: Point) {
  const due = b.ordnance.flying.at(-1)?.due ?? b.time
  for (const v of b.units) {
    if (v.side !== u.side || v.down || v.reserve) continue
    if (v !== u && (distance(v, u) > 22 || !knownMate(b, v, u))) continue
    v.mind.smokeAt = due + 1.2
    v.mind.smoke = { x: at.x, y: at.y }
  }
}

// Smoke is worth throwing when somebody is shooting and there is ground to
// cross behind it.
function smokeHelps(b: Battle, u: Unit, target: Point) {
  if (!u.pinned && b.time - u.lastThreat > 6) return false
  const way = u.path[0] ?? u.goal
  const length = Math.max(0.1, distance(u, way))
  const step = Math.min(1, 7 / length)
  const p = { x: u.x + (way.x - u.x) * step, y: u.y + (way.y - u.y) * step }
  const cloud = { x: (u.x + target.x) / 2, y: (u.y + target.y) / 2 }
  const dx = p.x - target.x,
    dy = p.y - target.y
  const t = clamp(
    ((cloud.x - target.x) * dx + (cloud.y - target.y) * dy) / Math.max(0.01, dx * dx + dy * dy),
    0,
    1,
  )
  return Math.hypot(target.x + dx * t - cloud.x, target.y + dy * t - cloud.y) < 7
}

function throwFrag(b: Battle, u: Unit) {
  if (u.frags <= 0) return false
  const mark = knownBurst(b, u)
  if (!mark) return false
  const range = distance(u, mark)
  const reach = b.revision >= lastingRevision ? throwReach(u, 28) : 28
  if (range < 10 || range > reach) return false
  // Stopping in the open to throw makes the thrower an easy shot.
  if (u.moving && !u.cover && !u.pinned) return false
  const grouped = groupedContacts(u, mark)
  const blocked = !sight(b.boxes, b.terrain, u, mark, 1.4, 1.1)
  // Head and shoulders over a wall: only his own eyes can tell.
  const covered = lifelike(b)
    ? !blocked && !sight(b.boxes, b.terrain, u, mark, 1.4, 0.4)
    : 'cover' in mark && !!mark.cover
  const hardTarget = grouped >= 2 || covered || blocked
  const ready = u.pinned || rifleDry(u) || u.shots >= 3
  if (!ready || (!hardTarget && !u.pinned && !rifleDry(u))) return false
  if (!friendsClear(b, u, mark, lifelike(b) ? 12 + throwSpread(range) * 2 : 12)) return false
  const why = blocked
    ? 'Shot blocked'
    : grouped >= 2
      ? 'Grouped contact'
      : covered
        ? 'Covered contact'
        : u.pinned
          ? 'Pinned, grenade out'
          : 'Rifle cannot fire'
  if (lifelike(b)) return windUp(b, u, mark, 'frag', why)
  u.frags--
  throwAt(b, u, mark, 'frag')
  note(b, u, 'Judgment', 'Grenade', why + '. Teammates are clear of the burst.')
  return true
}

function coverFactor(b: Battle, from: Point, u: Unit) {
  if (sight(b.boxes, b.terrain, from, u, 0.4, 0.9)) return u.stance === 'Prone' ? 0.72 : 1
  return u.cover ? 0.38 : 0.55
}

function blastWound(
  b: Battle,
  u: Unit,
  from: Unit | undefined,
  severity: number,
  burn: number,
  at?: Point,
) {
  const modern = b.revision >= blastRevision && !burn && !!at
  const dist = at ? distance(u, at) : 99
  const part = severity > 0.85 ? 'torso' : severity > 0.45 ? 'abdomen' : 'leg'
  const angle = at
    ? Math.atan2(u.y - at.y, u.x - at.x)
    : from
      ? Math.atan2(u.y - from.y, u.x - from.x)
      : 0
  const wound: Wound = {
    part,
    time: b.time,
    severity,
    bleed: burn > 0.4 ? severity * 0.35 : severity * 1.15,
    blunt: burn > 0,
    burn: burn || undefined,
    dressed: false,
    angle,
    organs:
      severity > 1.05
        ? modern && dist < 1.6
          ? ['Lung', 'Bowel']
          : ['Lung']
        : modern && severity > 0.9 && dist < 2.2
          ? ['Bowel']
          : undefined,
  }
  u.wounds.push(wound)
  if (b.revision >= woundCareRevision)
    markWound(wound, b.revision >= woundDepthRevision, b.revision >= woundControlRevision)
  if (b.revision >= lastingRevision) markUnnoticed(wound, severity * 70 + burn * 24)
  if (b.revision >= woundDepthRevision) reopenDressed(u, part)
  u.trauma += severity
  u.injury = part
  u.woundTime = b.time
  u.pain = clamp(u.pain + severity * 70 + burn * 24 - (wound.heldPain ?? 0))
  u.bleeding = b.revision >= woundDepthRevision ? remainingBleed(u) : u.bleeding + wound.bleed
  u.blood = Math.max(0, u.blood - severity * (burn ? 8 : 16))
  u.conscious = clamp(u.conscious - severity * 55 - burn * 12)
  u.stunnedUntil = b.time + 0.7 + severity * 1.4
  u.stress = clamp(u.stress + 18 + severity * 22)
  u.blasted = (u.blasted ?? 0) + 1
  if (burn) u.burned = (u.burned ?? 0) + burn
  alarm(u, 16 + severity * 28)
  if (from && from.side !== u.side) {
    from.hits++
    u.attacker = from
  }
  const lost = modern ? tearLimbs(b, u, at!, severity, dist, angle) : []
  if (modern)
    recordInjury(b, u, wound, {
      x: u.x,
      y: u.y,
      z: altitude(b.terrain, u) + (u.stance === 'Prone' ? 0.28 : 0.9),
    })
  const torn = lost.length > 0
  if (u.blood < 28 || severity >= 1.35 || (modern && dist < 1.15 && severity >= 1.05)) {
    u.dead = true
    u.down = true
    u.conscious = 0
    u.deathAt = b.time
    u.state = 'Killed'
    if (from && from.side !== u.side) from.kills++
    b.log(
      b.name(u) +
        ' killed · ' +
        (burn ? 'Blast and fire' : torn ? 'Blast, limbs lost' : 'Fragmentation blast'),
      u.side ? 'bad' : 'good',
      u,
    )
  } else if (
    !u.down &&
    (u.conscious < 18 || severity > 0.72 || lost.some((limb) => limb.endsWith('leg')))
  ) {
    u.down = true
    u.state = 'Blast casualty'
    b.log(
      b.name(u) + (torn ? ' down · Blast, lost ' + lost.join(' and ') : ' down · Blast'),
      u.side ? 'bad' : 'good',
      u,
    )
  } else {
    b.log(b.name(u) + (torn ? ' hit · Blast, lost ' + lost.join(' and ') : ' hit · Blast'), 'neutral', u)
  }
  if (modern && u.down) beginFall(b, u)
  note(
    b,
    u,
    'Judgment',
    'Blast',
    (burn ? 'Burn and blast. ' : torn ? 'Blast tore ' + lost.join(' and ') + '. ' : 'Blast. ') +
      'Shock and fear rose. Stress ' +
      Math.round(u.stress) +
      '.',
  )
}

const blastLimbs: Limb[] = ['left leg', 'right leg', 'left arm', 'right arm']

function tearLimbs(b: Battle, u: Unit, at: Point, severity: number, dist: number, angle: number) {
  if (dist > 2.6 || severity < 0.78) return []
  const count = dist < 1.2 && severity >= 1.05 ? 3 : dist < 1.8 && severity >= 0.9 ? 2 : 1
  const lost: Limb[] = []
  const order = blastLimbs
    .map((limb, i) => ({
      limb,
      rank: b.rng() + (limb.endsWith('leg') && dist < 1.5 ? -0.35 : 0) + i * 0.001,
    }))
    .sort((a, c) => a.rank - c.rank)
  for (const { limb } of order) {
    if (lost.length >= count || missing(u, limb)) continue
    const wound: Wound = {
      part: limb.endsWith('leg') ? 'leg' : 'arm',
      limb,
      severed: true,
      time: b.time,
      severity: Math.max(severity, 1.05),
      bleed: 2.85,
      blunt: false,
      dressed: false,
      angle,
    }
    u.wounds.push(wound)
    if (b.revision >= woundCareRevision)
      markWound(wound, b.revision >= woundDepthRevision, b.revision >= woundControlRevision)
    if (b.revision >= lastingRevision) {
      markUnnoticed(wound, 90)
      // A lost limb is felt at once. The dead never reach the later notice pass.
      wound.noticed = true
      wound.feltAt = b.time
    }
    u.lost = limb
    u.injuries.push(limb)
    u.bleeding = b.revision >= woundDepthRevision ? remainingBleed(u) : u.bleeding + wound.bleed
    u.conscious = clamp(u.conscious - 36)
    recordInjury(
      b,
      u,
      wound,
      {
        x: u.x,
        y: u.y,
        z: altitude(b.terrain, u) + (limb.endsWith('leg') ? 0.45 : 1.05),
      },
      1.55 + Math.max(0, 1.4 - dist),
    )
    lost.push(limb)
  }
  return lost
}

export function detonate(b: Battle, at: Point, from: Unit | undefined, radius: number, power: number) {
  b.ordnance.blasts.push({ ...at, time: b.time, radius })
  b.environment?.emit(at, 22)
  for (const u of b.units) {
    if (u.reserve || u.evacuatedAt != null || u.dead) continue
    const d = distance(u, at)
    if (from && u === from && d >= 2.4) {
      u.stress = clamp(u.stress + 6)
      alarm(u, 6)
      continue
    }
    if (d > radius) {
      if (d < radius + 10) {
        u.stress = clamp(u.stress + (radius + 10 - d) * 1.6)
        alarm(u, 8)
      }
      if (lifelike(b) && d < radius + 14 && !u.down) {
        // Everybody near an explosion ducks, though not all at once.
        const near = 1 - (d - radius) / 14
        const down = b.time + (0.5 + 1.1 * near) * (1.2 - 0.5 * experience(u))
        u.duckUntil = Math.max(u.duckUntil, down)
        if (d < radius + 6 || sight(b.boxes, b.terrain, u, at, 1.4, 0.4)) u.mind.blastUntil = down
        u.burst = 0
        u.aimed *= 0.3
        u.nextThink = Math.min(u.nextThink, b.time + 0.12 + 0.25 * roll(b, u, b.tick))
      }
      continue
    }
    const exposure = coverFactor(b, at, u)
    const falloff = Math.max(0, 1 - d / radius)
    const severity = power * falloff * falloff * exposure
    if (severity < 0.12) {
      u.stress = clamp(u.stress + 10)
      alarm(u, 10)
      u.stunnedUntil = Math.max(u.stunnedUntil, b.time + 0.35)
      continue
    }
    blastWound(b, u, from, severity, 0, at)
    if (b.revision >= blastRevision && !u.down && d > 0.2 && d < radius) {
      const push = (1 - d / radius) * 0.7
      const next = {
        x: u.x + ((u.x - at.x) / d) * push,
        y: u.y + ((u.y - at.y) / d) * push,
        lift: u.lift,
      }
      if (clear(b.boxes, u, next, 0.2, 0.35)) {
        u.x = next.x
        u.y = next.y
      }
    }
  }
  // Light wood before the burst breaks it. A shattered crate is already gone
  // from the field, and the older pass only scorched what was still standing.
  if (b.revision >= blastRevision && radius >= 6) {
    lightFuel(b, at, radius, power)
    strikeField(b, at, from, radius, power)
  }
  lightFuel(b, at, radius, power)
}

function lightFuel(b: Battle, at: Point, radius: number, power: number) {
  let houseLit = false
  for (const box of b.boxes) {
    if (box.upper || (box.kind !== 'wood' && box.kind !== 'house')) continue
    // A revealed house is four walls. Light the building once, not each face.
    if (b.revision >= blastRevision && box.face) {
      if (houseLit || nearPoint(box, at).d > radius * 0.85) continue
      houseLit = true
      ignite(b, at, 2.4 + power)
      continue
    }
    const cx = box.x + box.w / 2
    const cy = box.y + box.d / 2
    if (Math.hypot(cx - at.x, cy - at.y) > radius * 0.85) continue
    ignite(b, { x: cx, y: cy }, 2.4 + power)
  }
}

function nearPoint(box: Box, at: Point) {
  const x = clamp(at.x, box.x, box.x + box.w)
  const y = clamp(at.y, box.y, box.y + box.d)
  return { x, y, d: Math.hypot(at.x - x, at.y - y) }
}

function openShells(b: Battle, at: Point, radius: number) {
  for (const house of [...b.boxes]) {
    if (!house.shell) continue
    if (nearPoint(house, at).d > radius + 0.4) continue
    const walls = house.shell
    if (b.revision >= 8) connectHouse(walls)
    b.boxes.splice(b.boxes.indexOf(house), 1, ...walls)
    fileBoxes(b.boxes)
    b.dirty = true
  }
}

function blowDoors(b: Battle, at: Point, radius: number) {
  if (!b.environment) return
  for (const door of [...b.boxes]) {
    if (door.part !== 'door') continue
    const seat = { x: door.x + door.w / 2, y: door.y + door.d / 2 }
    if (distance(seat, at) > Math.min(4.4, radius * 0.72)) continue
    b.boxes.splice(b.boxes.indexOf(door), 1)
    fileBoxes(b.boxes)
    startDoor(door, b.time, at)
    b.environment.open.push(door)
    b.environment.changed()
    b.dirty = true
    b.log('Door blown open', 'neutral')
  }
}

function strikeField(b: Battle, at: Point, from: Unit | undefined, radius: number, power: number) {
  openShells(b, at, radius)
  blowDoors(b, at, radius)
  for (const box of [...b.boxes]) {
    if (box.upper || box.integrity == null || box.part === 'deck' || box.part === 'lintel') continue
    const hit = nearPoint(box, at)
    if (hit.d > radius * 0.92) continue
    const falloff = Math.max(0, 1 - hit.d / (radius * 0.92))
    const deposited =
      power *
      falloff *
      falloff *
      (box.kind === 'wood' || box.part === 'door' ? 2.3 : box.kind === 'house' ? 1.75 : 2.15)
    if (deposited < 0.18) continue
    const result = damageCover(
      b.map,
      box,
      { x: hit.x, y: hit.y, z: (box.base ?? 0) + Math.min(box.h * 0.45, 0.7) },
      deposited,
    )
    if (!result) continue
    if (!result.fallen) {
      b.log(
        (box.part === 'door' ? 'Door' : box.kind === 'wood' ? 'Crate' : 'Cover') +
          ' cracked by the blast',
        'neutral',
      )
      continue
    }
    const source = {
      tick: b.tick,
      shooter: from?.s.id ?? -1,
      shot: 0,
      contact: 0,
    }
    b.rubble.push({ ...result.fallen, tick: b.tick, shooter: from?.s.id ?? -1, charge: true })
    removeSection(b, box, result.survivors)
    if (box.kind === 'masonry' || box.kind === 'house')
      checkSupport(b, box, result.damage.section, source, result.fallen)
    b.environment?.emit({ x: hit.x, y: hit.y }, 14)
    b.log(
      box.part === 'door'
        ? 'Door shattered'
        : box.kind === 'wood'
          ? 'Crate shattered'
          : box.kind === 'masonry'
            ? 'Mill wall breached'
            : box.face
              ? box.face + ' house wall breached'
              : 'Barricade breached',
      'neutral',
    )
  }
}

export function ignite(b: Battle, at: Point, fuel: number) {
  const rain = b.plan.conditions?.weather === 'Rain' || b.environment?.conditions.weather === 'Rain'
  if (rain && fuel < 3) return
  const existing = b.ordnance.fires.find((f) => distance(f, at) < 2.2)
  if (existing) {
    existing.fuel = Math.min(8, existing.fuel + fuel * 0.4)
    existing.until = Math.max(existing.until, b.time + 8)
    return
  }
  b.ordnance.fires.push({
    x: at.x,
    y: at.y,
    radius: 2.2,
    fuel,
    until: b.time + (rain ? 6 : 14),
  })
  b.log('Fire started', 'neutral')
}

export function smokeBetween(b: Battle, from: Point, to: Point) {
  if (b.revision < 56 || !b.ordnance.smoke.length) return 1
  let veil = 1
  for (const cloud of b.ordnance.smoke) {
    if (cloud.until <= b.time) continue
    const dx = to.x - from.x
    const dy = to.y - from.y
    const len = Math.hypot(dx, dy) || 1
    const t = clamp(((cloud.x - from.x) * dx + (cloud.y - from.y) * dy) / (len * len), 0, 1)
    const px = from.x + dx * t
    const py = from.y + dy * t
    if (Math.hypot(px - cloud.x, py - cloud.y) >= cloud.radius) continue
    if (b.revision >= blastRevision && !sight(b.boxes, b.terrain, from, cloud, 1.4, 0.8)) continue
    veil = Math.min(veil, 0.28)
  }
  return veil
}

export function advanceOrdnance(b: Battle, dt: number) {
  if (b.revision < 56) return
  const rain = b.environment?.conditions.weather === 'Rain'
  for (const shot of b.ordnance.flying) {
    if (shot.due > b.time) continue
    const thrower = b.units.find((u) => u.s.id === shot.from)
    if (shot.kind === 'smoke') {
      b.ordnance.smoke.push({ x: shot.tx, y: shot.ty, radius: 7.5, until: b.time + 18 })
      b.log('Smoke · screen laid', 'neutral')
    } else {
      // Throws scatter and men dodge, so the burst itself carries farther.
      if (lifelike(b)) detonate(b, { x: shot.tx, y: shot.ty }, thrower, 7.4, 1.75)
      else detonate(b, { x: shot.tx, y: shot.ty }, thrower, 6.5, 1.55)
    }
  }
  b.ordnance.flying = b.ordnance.flying.filter((g) => g.due > b.time)
  // Scorch and the thinning smoke column outlast the burst itself.
  b.ordnance.blasts = b.ordnance.blasts.filter((m) => b.time - m.time < 5.4)
  b.ordnance.smoke = b.ordnance.smoke.filter((c) => c.until > b.time)
  const burned = b.revision >= blastRevision ? new Set<number>() : undefined
  for (const fire of b.ordnance.fires) {
    fire.fuel -= dt * (rain ? 0.55 : 0.18)
    fire.radius = Math.min(4.2, fire.radius + dt * 0.08)
    if (fire.fuel <= 0) fire.until = Math.min(fire.until, b.time)
    for (const u of b.units) {
      if (u.dead || u.reserve || u.evacuatedAt != null) continue
      if (distance(u, fire) > fire.radius) continue
      // The floor between keeps him out of the flames.
      if (lifelike(b) && !!u.lift !== !!fire.lift) continue
      if (burned?.has(u.s.id)) continue
      burned?.add(u.s.id)
      u.stress = clamp(u.stress + dt * 9)
      alarm(u, dt * 6)
      u.pain = clamp(u.pain + dt * 14)
      u.burned = (u.burned ?? 0) + dt
      if (b.tick % 80 === 0 && !u.down) blastWound(b, u, undefined, 0.05, 0.22)
      if (b.revision < 65 && !u.down && !u.pinned && distance(u, fire) < fire.radius) {
        const away = Math.atan2(u.y - fire.y, u.x - fire.x)
        u.goal = { x: u.x + Math.cos(away) * 6, y: u.y + Math.sin(away) * 6 }
        u.path = []
        u.state = 'Leaving fire'
      }
    }
  }
  b.ordnance.fires = b.ordnance.fires.filter((f) => f.until > b.time && f.fuel > 0)
}

export function shotPenetration(r: Round) {
  if (r.sidearm && r.from.sidearm) return sidearmOf(r.from.sidearm.model).penetration
  return weapons[r.from.s.gun].penetration
}

export function issueCarriedKit(u: Unit) {
  const kit = u.s.equipment
  if (!kit) return
  u.frags = kit.frags ?? 0
  u.smokes = kit.smokes ?? 0
  if (!kit.sidearm) return
  const magazines = [...kit.sidearm.magazines]
  u.sidearm = { ...kit.sidearm, magazines }
  u.sideMag = magazines.shift() ?? 0
  u.sideSpare = magazines
}

export function issuePatrolKit(u: Unit, index: number, american: boolean) {
  u.sidearm = { model: american ? 1 : 0, condition: 100, magazines: [] }
  u.sideMag = sidearmOf(u.sidearm.model).mag
  u.sideSpare = [u.sideMag, u.sideMag]
  u.frags = index % 3 === 0 ? 1 : 0
  u.smokes = index % 4 === 1 ? 1 : 0
}
