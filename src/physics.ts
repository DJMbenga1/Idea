import { helmetBlock, plateBonus, spec } from './logistics'
import { shotPenetration } from './ordnance'
import { recordInjury, injuryEffect } from './trauma'
import { recordFlyby } from './experience'
import { harm } from './risk'
import { changingAction, beginFall } from './animation'
import { criticalBlood } from './triage'
import { speak } from './voice'
import { releasePatient } from './evacuation'
import { circulation } from './human'
import { splitPieces } from './fragmentation'
import { advanceFluid, initialFlow } from './fluid'
import { flightPieces, fragmentContact, strikeFragment } from './debrisFlight'
import { puncture, roofContact } from './roof'
import { resolveLayers, tile } from './material'
import { permanentTrack, responseAt } from './deformation'
import { connectHouse } from './structure'
import { passages, type Passage } from './passages'
import { traceAnatomy } from './anatomy'
import { damageCover } from './destruction'
import { removeSection, checkSupport } from './collapse'
import { strikePlate } from './armor'
import { fileBoxes, storey, altitude, distance, sight, type Point, type Box, elevation } from './arena'
import { record, response, surface, type Surface } from './ballistics'
import { weaponFamily, clamp, lifelike } from './model'
import { roll } from './instinct'
import { missing, tissuePath, bodyHit, eyeHeight, type Strike, type BodyStrike, type Limb } from './body'
import { noticeCasualty, observeFall } from './perception'
import { coverStrike } from './firePressure'
import { react } from './tactics'
import { cancelAid, bloodLossRate } from './care'
import {
  markWound,
  remainingBleed,
  reopenDressed,
  woundCareRevision,
  woundControlRevision,
  woundDepthRevision,
} from './wounds'
import {
  applyEyeHit,
  keepsArmFight,
  lastingRevision,
  lostLeg,
  markUnnoticed,
  recoverCrawler,
} from './lasting'
import type { Battle, Unit, Round } from './sim'

export type Impact = Point & {
  face?: number
  ground?: boolean
  z: number
  time: number
  angle: number
  type: 'blood' | 'dust' | 'splinter' | 'spark' | 'armor'
  limb?: Limb
  side?: number
}

function casualty(b: Battle, u: Unit, killed: boolean, reason: string) {
  const first = !u.down
  if (u.drag) releasePatient(b, u)
  if (u.draggedBy) releasePatient(b, u.draggedBy)
  if (killed && !u.dead) {
    u.dead = true
    if (b.revision >= 14) {
      u.deathAt = b.time
      if (u.compression) cancelAid(b, u.compression)
    }
    u.conscious = 0
    u.human.surrendered = false
    if (u.attacker && u.attacker.side !== u.side) u.attacker.kills++
  }
  u.human.response = undefined
  if (b.revision >= 39) u.human.rally = undefined
  if (first) {
    cancelAid(b, u)
    u.fell = b.time
    if (u.stair) {
      const stop = u.stair.progress < 0.5 ? u.stair.from : u.stair.to
      Object.assign(u, { x: stop.x, y: stop.y, lift: stop.lift, stair: undefined })
    }
    beginFall(b, u)
    u.moving = false
    u.velocity.x = u.velocity.y = 0
    u.down = true
    u.burst = 0
    u.target = undefined
    for (const mate of b.units) {
      if (mate.side === u.side) noticeCasualty(b, mate, u, true)
      else observeFall(b, mate, u)
    }
  }
  u.state = u.dead ? 'Killed' : u.bleeding > 0.05 ? 'Bleeding out' : 'Unconscious'
  b.log(b.name(u) + (u.dead ? ' killed' : ' down') + ' · ' + reason, u.side ? 'good' : 'bad', u)
}
// Not everyone who goes down goes quiet. He calls a few times, and the
// calls stop when help comes or his strength runs out.
function callForHelp(b: Battle, u: Unit) {
  const m = u.mind
  if (
    !u.down ||
    u.human.surrendered ||
    m.calls >= 3 ||
    u.conscious <= 12 ||
    u.bleeding <= 0.05 ||
    u.compression ||
    b.time - u.fell < 1.6 + roll(b, u, 40) * 2 ||
    (m.calls > 0 && b.time - u.spokeAt < 8 + roll(b, u, 41 + m.calls) * 4) ||
    u.wounds.some((w) => w.part === 'head')
  )
    return
  m.calls++
  speak(b, u, m.calls === 1 ? 'hurt' : 'medic')
}
export function vitals(b: Battle, u: Unit, dt: number) {
  if (u.evacuatedAt != null || u.dead || !u.trauma) return
  const before = u.blood
  u.blood = Math.max(0, u.blood - bloodLossRate(u) * dt)
  const pressure = b.revision >= 11 ? advanceFluid(u, b.time, dt, before - u.blood) : 0
  const floor = Math.min(50, Math.max(u.trauma * 16 + u.bleeding * 10, pressure))
  u.pain = Math.max(floor, u.pain - dt * (u.moving ? 0.9 : 2))
  const shock =
    b.revision >= 12 ? circulation(u, dt) : u.bleeding * 1.15 + Math.max(0, 80 - u.blood) * 0.09
  // A man who lost a leg can come round once the bleeding has stopped.
  // He stays weak, but does not faint again unless something new happens.
  const steadied =
    lifelike(b) &&
    lostLeg(u) &&
    u.blood >= 62 &&
    u.bleeding <= 0.18 &&
    !u.wounds.some((w) => w.part === 'head')
  const waking = steadied && u.down && u.conscious < 45
  const awake = u.conscious
  u.conscious = clamp(u.conscious + (waking ? dt * 0.8 : dt * ((u.down ? 0 : 0.86) - shock)), 0, u.blood)
  if (steadied && !u.down) u.conscious = Math.max(u.conscious, Math.min(26, awake))
  if (lifelike(b)) callForHelp(b, u)
  if (u.blood < criticalBlood) casualty(b, u, true, 'Blood loss')
  else if (
    b.battlefieldTrauma &&
    !u.down &&
    u.wounds.some((w) => {
      if (w.dressed || b.time - w.time < 0.85) return false
      const effect = injuryEffect(w)
      return effect === 'Evisceration' || effect === 'Open chest'
    })
  )
    casualty(b, u, false, 'Traumatic shock')
  else if (!u.down && (u.conscious <= 12 || u.blood < 60)) casualty(b, u, false, 'Lost consciousness')
  if (b.revision >= lastingRevision) recoverCrawler(b, u)
}
function loseEnergy(r: Round, after: number) {
  const scale = Math.sqrt(after / r.energy)
  r.energy = after
  r.vx *= scale
  r.vy *= scale
  r.vz *= scale
}
function platePower(r: Round, wearer: Unit) {
  return shotPenetration(r) / (1 + plateBonus(wearer.s.equipment?.vestGrade) / 100)
}
function friendlyLabel(u: Unit, r: Round) {
  if (u.side !== r.from.side) return ''
  return r.intended === u && r.shot.deliberate === u.s.id ? ' · Deliberate fire' : ' · Friendly fire'
}
export function wound(b: Battle, u: Unit, r: Round, hit: Strike | BodyStrike) {
  const { part, limb } = hit
  const plate = u.s.plates && part === 'torso' ? hit.plate : undefined
  const owner = b.name(u)
  if (part === 'head' && u.helmet > 0) {
    const residual = r.energy * (1 - ((helmetBlock(u.s.equipment?.helmetGrade) / 100) * u.helmet) / 100)
    u.helmet = Math.max(0, u.helmet - 35)
    record(
      b,
      r,
      owner + ' · ' + spec({ slot: 'Helmet', model: u.s.equipment?.variants?.Helmet ?? 0 }).name,
      'Penetrated',
      residual,
      {
        remaining: u.helmet / 100,
      },
    )
    loseEnergy(r, residual)
  }
  const incident = r.energy
  let armor = false
  if (plate) {
    const contact = hit.contact ?? { face: plate, zone: 4, x: 0.5, y: 0.5, incidence: 1 }
    const zones = u.armor[plate]
    if (zones[contact.zone] > 0) {
      const residual = strikePlate(zones, contact, incident, platePower(r, u))
      armor = residual === 0
      if (b.revision >= 45 && u.reflection && !armor) u.reflection.breached = true
      record(b, r, owner + ' · ' + plate + ' plate', armor ? 'Stopped' : 'Penetrated', residual, {
        remaining: zones[contact.zone],
      })
      if (!armor) loseEnergy(r, residual)
    }
  }
  if (!armor) {
    if (b.revision >= 7 && 'body' in hit) hit.tissue = traceAnatomy(hit, r.energy)
    const region = hit.region ? (limb ? limb.split(' ')[0] + ' ' : '') + hit.region : (limb ?? part)
    const coverage =
      !u.s.plates || part !== 'torso' ? '' : plate ? ' · breached zone' : ' · outside plate'
    const carried = b.revision >= 8 ? (hit.tissue?.track?.remainder ?? 0) : 0
    record(b, r, owner + ' · ' + region + coverage, carried ? 'Through' : 'Hit', carried)
  }
  // Nothing about him helps against a teammate who means to kill him.
  const betrayed = r.intended === u && r.shot.deliberate === u.s.id
  const factor =
    (betrayed ? 1 : harm(u)) *
    (part === 'head'
      ? 1.55
      : part === 'torso'
        ? 1.04
        : part === 'abdomen'
          ? 0.85
          : part === 'arm'
            ? 0.42
            : 0.54)
  // A perforated plate still transfers some of the absorbed energy as blunt
  // trauma. Only the penetrating component causes bleeding.
  // A shallow edge clip transfers less trauma than a strike through the
  // region. A plate still transfers its blunt component independently.
  const graze = hit.tissue?.graze
  const penetrating = armor ? 0 : r.energy
  const transfer = graze ? 0.25 + (0.75 * hit.tissue!.depth) / 0.045 : 1
  const track = hit.tissue?.track
  const deposited = penetrating - (b.revision >= 8 ? (track?.remainder ?? 0) : 0)
  // A completely open path without plate work makes no new injury or accuracy credit.
  if (b.revision >= 10 && track && deposited <= 1e-10 && incident === penetrating) return
  const amount = factor * (deposited * transfer + (track?.trauma ?? 0) + (incident - penetrating) * 0.38)
  changingAction(b, u, 0.092)
  u.balance = Math.max(0, u.balance - amount * (part === 'leg' ? 1.3 : 0.75))
  // Accuracy counts successful shots. A through shot may produce several wounds.
  if (r.from.side !== u.side && !r.credited) {
    r.from.hits++
    r.credited = true
  }
  if (u.drag) releasePatient(b, u)
  if (
    b.revision >= 13 &&
    u.side === r.from.side &&
    u !== r.from &&
    !u.friendlyHits.includes(r.from.s.id)
  )
    u.friendlyHits.push(r.from.s.id)
  if (b.revision >= 53) {
    u.deliberateWound = r.intended === u && r.shot.deliberate === u.s.id
    if (u.deliberateWound && r.from.feud?.peer === u.s.id) r.from.feud.hit = true
  }
  u.attacker = r.from
  u.trauma += amount
  u.injury = part
  u.woundTime = b.time
  cancelAid(b, u)
  u.burst = 0
  u.aimed = u.mind.carryAim = 0
  u.nextThink = b.time + 0.08
  u.cover = undefined
  u.mind.shelter = undefined
  u.mind.coverKind = ''
  u.nextCover = 0
  u.path = []
  u.pain = clamp(u.pain + amount * (armor ? 71 : 95))
  const recovery = 1.12 - u.s.stats.Composure * 0.021 - Math.min(0.14, u.s.ops * 0.01)
  const delay = armor ? 0.77 : part === 'leg' ? 1.24 : part === 'arm' ? 0.83 : 1.06
  u.stunnedUntil = b.time + recovery * delay * (0.58 + 0.48 * incident)
  u.threatAngle = Math.atan2(r.vy, r.vx)
  react(b, u, r.from, amount * 58, u.threatAngle)
  const legacySever =
    limb &&
    !graze &&
    deposited > 0.73 &&
    ((u.injuries.includes(limb) && deposited >= 0.995) ||
      b.rng() < (u.injuries.includes(limb) ? 0.18 : weaponFamily(r.from.s.gun) === 2 ? 0.045 : 0.016))
  // Keep the random draw above in the original order for older tapes.
  const joint = hit.region === 'knee' || hit.region === 'elbow'
  const shattered =
    (hit.region === 'forearm' || hit.region === 'shin') && track?.layers.some((l) => l.kind === 'Bone')
  const sever = !b.battlefieldTrauma
    ? legacySever
    : limb &&
      !missing(u, limb) &&
      !graze &&
      // A single hit on a joint seldom costs a company soldier the limb.
      (legacySever ||
        (deposited > 0.73 && (u.injuries.includes(limb) || (!u.hardy && (joint || shattered)))))
  const absorbed = incident - penetrating
  const burn = b.battlefieldTrauma && plate && absorbed >= 0.32 ? Math.min(1, absorbed) : 0
  if (burn) u.pain = clamp(u.pain + burn * 19)
  if (limb) u.injuries.push(limb)
  if (sever) u.lost = limb
  u.conscious = clamp(u.conscious - amount * 82 - (sever ? 50 : 0))
  const bleed = sever
    ? 2.85
    : factor * (deposited * transfer + (track?.bleeding ?? 0)) * (limb ? 1.45 : 1.86)
  if (b.revision >= 9 && 'body' in hit) hit.response = responseAt(hit, incident - penetrating, b.time)
  if (b.revision >= 10 && 'body' in hit && hit.response && !armor)
    hit.response.channel = permanentTrack(hit, b.revision >= 11)
  const flow =
    b.revision >= 11 && 'body' in hit && hit.response?.channel && track
      ? initialFlow(hit.response.channel, track, track.remainder > 0, b.physicsRevision >= 12)
      : undefined
  u.wounds.push({
    entry: plate ? (plate === 'back' ? -1 : 1) : Math.cos(u.threatAngle - u.face) > 0 ? -1 : 1,
    ...(sever ? { severed: true } : {}),
    ...(burn ? { burn } : {}),
    ...(flow ? { flow } : {}),
    region: hit.region,
    response: 'body' in hit ? hit.response : undefined,
    time: b.time,
    part,
    limb,
    bleed,
    blunt: armor,
    organs: track
      ? [...new Set(track.layers.filter((l) => l.kind === 'Organ').map((l) => l.name))]
      : undefined,
    severity: amount,
    dressed: false,
    angle: u.threatAngle,
  })
  if (b.revision >= woundCareRevision)
    markWound(u.wounds.at(-1)!, b.revision >= woundDepthRevision, b.revision >= woundControlRevision)
  const injury = u.wounds.at(-1)!
  if (b.revision >= lastingRevision) {
    markUnnoticed(injury, armor ? 0 : amount * 95)
    if (injury.heldPain) u.pain = clamp(u.pain - injury.heldPain)
  }
  if (b.revision >= lastingRevision) applyEyeHit(u, part, hit.region, amount, armor, u.threatAngle)
  if (b.revision >= woundDepthRevision) reopenDressed(u, part)
  recordInjury(b, u, injury, r)
  u.bleeding = b.revision >= woundDepthRevision ? remainingBleed(u) : u.bleeding + bleed
  const type = armor ? 'armor' : 'blood'
  b.effects.push({
    type,
    time: b.time,
    x: r.x,
    y: r.y,
    z: r.z,
    angle: Math.atan2(r.vy, r.vx),
    side: u.side,
    limb: sever ? limb : undefined,
  })
  const detail =
    (burn ? 'Plate flash burn' : armor ? 'Vest hit' : sever ? 'Lost ' + limb : (limb ?? part) + ' hit') +
    friendlyLabel(u, r)
  if (u.dead) return
  const killed = amount >= 1.3 || u.trauma >= 1.65 || (amount >= 0.92 && b.rng() < 0.19)
  if (
    killed ||
    (sever && !(b.revision >= lastingRevision && keepsArmFight(limb, u.conscious, u.trauma))) ||
    (b.battlefieldTrauma && injuryEffect(injury) === 'Open skull') ||
    u.conscious <= 12 ||
    // Hardy or not, nobody fights on after a square hit to the head.
    (u.hardy && part === 'head' && amount >= 0.5) ||
    u.trauma >= 1.05
  )
    casualty(b, u, killed, detail)
  else if (!u.down) {
    const felt = b.revision < lastingRevision || injury.noticed !== false
    if (felt) {
      speak(b, u, amount >= 0.5 ? 'cry' : bleed > 0.35 ? 'medic' : 'hurt')
      u.state = armor
        ? 'Winded'
        : part === 'leg'
          ? 'Buckling'
          : part === 'arm'
            ? 'Guarding arm'
            : 'Reeling'
    }
    b.log(
      b.name(u) +
        ' · ' +
        detail +
        (felt
          ? armor
            ? ' · Winded'
            : part === 'leg'
              ? ' · Stumbles'
              : part === 'arm'
                ? ' · Grip lost'
                : ' · Staggers'
          : ' · Not yet felt'),
      u.side ? 'neutral' : 'bad',
      u,
    )
  }
}
// Replace the closed footprint atomically. Pending rounds replan against
// the walls and soldiers using the building keep their nearest shelter.
function revealWalls(b: Battle, house: Box, walls: Box[]) {
  if (b.revision >= 8) connectHouse(walls)
  b.boxes.splice(b.boxes.indexOf(house), 1, ...walls)
  fileBoxes(b.boxes)
  b.dirty = true
  for (const unit of b.units) {
    if (unit.mind.shelter !== house) continue
    const p = unit.cover ?? unit
    const gap = (o: Box) =>
      Math.hypot(clamp(p.x, o.x, o.x + o.w) - p.x, clamp(p.y, o.y, o.y + o.d) - p.y)
    unit.mind.shelter = walls.reduce((a, c) => (gap(a) <= gap(c) ? a : c))
    unit.nextThink = 0
  }
}

function breakCover(b: Battle, r: Round, box: Box, deposited: number) {
  const result = damageCover(b.map, box, r, deposited)
  if (!result) return
  const { damage } = result
  const source = {
    tick: b.tick,
    shooter: r.from.s.id,
    shot: r.from.shotLog.indexOf(r.shot),
    contact: r.shot.contacts.length,
  }
  if (result.fallen) {
    if (box.kind === 'wood' || box.kind === 'stone')
      b.environment?.emit({ ...r, lift: box.upper ? storey : 0 }, 12)
    b.rubble.push({ ...result.fallen, ...source })
    removeSection(b, box, result.survivors)
    const label =
      box.kind === 'masonry' ? 'Mill wall' : box.face ? box.face + ' house wall' : 'Stone barricade'
    b.log(
      box.part === 'door'
        ? 'Door shattered'
        : box.kind === 'wood'
          ? 'Crate shattered'
          : label + ' breached',
      'neutral',
      r.from,
    )
  }
  if (b.rules !== '0.6.5' && (box.kind === 'masonry' || box.kind === 'house'))
    checkSupport(b, box, damage.section, source, result.fallen)
  return damage
}
// Plan only up to the next impact. No reaction, random draw or change to
// the world is allowed until this segment reaches the front of the queue.
function segment(
  b: Battle,
  r: Round,
  dt: number,
  elapsed: number,
  pieces: ReturnType<typeof flightPieces>,
) {
  const dx = r.vx * dt,
    dy = r.vy * dt,
    dz = (r.vz - 4.905 * dt) * dt
  const boundary = Math.min(
    dx > 0 ? (b.bounds.right - r.x) / dx : dx < 0 ? (b.bounds.left - r.x) / dx : Infinity,
    dy > 0 ? (b.bounds.bottom - r.y) / dy : dy < 0 ? (b.bounds.top - r.y) / dy : Infinity,
  )
  let end = clamp(boundary, 0, 1),
    box: Box | undefined,
    ground = false,
    hitSurface: Surface | undefined
  const len2 = dx * dx + dy * dy
  const samples = b.environment || b.map === 2 ? Math.max(1, Math.ceil(Math.sqrt(len2))) : 1
  for (let i = 1; i <= samples; i++) {
    const t = (end * i) / samples
    if (r.z + t * dz > elevation(b.terrain, r.x + t * dx, r.y + t * dy)) continue
    let lo = (end * (i - 1)) / samples,
      hi = t
    for (let j = 0; j < 16; j++) {
      const mid = (lo + hi) * 0.5
      if (r.z + mid * dz > elevation(b.terrain, r.x + mid * dx, r.y + mid * dy)) lo = mid
      else hi = mid
    }
    end = hi
    ground = true
    break
  }
  for (const o of b.boxes) {
    const hit = surface(b.map, r, [dx, dy, dz], o, end)
    if (!hit) continue
    box = o
    hitSurface = hit
    end = hit.t
    ground = false
  }
  const roof = b.revision >= 9 ? roofContact(b.boxes, r, [dx, dy, dz], end, b.unstable) : undefined
  if (roof) {
    end = roof.t
    box = undefined
    hitSurface = undefined
    ground = false
  }
  const fragment = pieces.length ? fragmentContact(pieces, r, [dx, dy, dz], dt, elapsed, end) : undefined
  if (fragment) {
    end = fragment.t
    box = undefined
    hitSurface = undefined
    ground = false
  }
  let target: Unit | undefined, strike: BodyStrike | undefined, transit: Passage | undefined
  const near: { v: Unit; t: number; d: number }[] = []
  for (const v of b.units) {
    const path = r.passages?.get(v)
    if (path) {
      const next = path[0]
      if (next) {
        const t = Math.max(0, next.at - r.shot.meters) / Math.hypot(dx, dy, dz)
        if (t <= end) {
          target = v
          transit = next
          end = t
          strike = next.strike
        }
      }
      continue
    }
    if (v.down || v.reserve || v === r.from) continue
    const x = r.x - v.x,
      y = r.y - v.y
    const closest = len2 ? -(x * dx + y * dy) / len2 : 0
    const t = clamp(closest, 0, end)
    const d = Math.hypot(x + t * dx, y + t * dy)
    if (d > 2.6 && v !== r.intended) continue
    const z = r.z - altitude(b.terrain, v)
    if (d < 1.5) {
      const c = Math.cos(v.face),
        s = Math.sin(v.face)
      const hit = bodyHit(
        v,
        b.time,
        [x * c + y * s, y * c - x * s, z],
        [dx * c + dy * s, dy * c - dx * s, dz],
        end,
        b.revision >= 8,
      )
      if (hit) {
        transit = undefined
        strike = hit
        target = v
        end = hit.t
        continue
      }
    }
    // Only crossing the target's plane counts as a pass. A segment
    // ending at a wall or tick boundary short of it doesn't count.
    if (closest !== t || r.near.has(v) || v.side === r.from.side) continue
    const gap = Math.hypot(d, Math.max(0, z + dz * t - eyeHeight(v, b.time) - 0.13))
    if (gap < 2.6 || (v === r.intended && !r.shot.pass)) near.push({ v, t, d: gap })
  }
  near.sort((a, b) => a.t - b.t)
  return {
    r,
    dt,
    elapsed,
    dx,
    dy,
    dz,
    end,
    boundary,
    box,
    hitSurface,
    fragment,
    roof: fragment ? undefined : roof,
    ground,
    target,
    woundCount: target?.wounds.length,
    strike,
    transit,
    near: near.filter((n) => n.t <= end),
  }
}
type Segment = ReturnType<typeof segment>

function passUnit(b: Battle, s: Segment) {
  const { v, t, d } = s.near.shift()!
  if (v.down) return
  const { r, dx, dy, dz } = s
  const point = { x: r.x + t * dx, y: r.y + t * dy, z: r.z + t * dz }
  const height = point.z - altitude(b.terrain, v)
  // Record the intended target's offset even on a wide miss. This is
  // spectator data and never feeds the shooter's decisions.
  if (v === r.intended && !r.shot.pass) {
    r.shot.pass = {
      ...point,
      meters: r.shot.meters + t * Math.hypot(dx, dy, dz),
      movement: distance(v, r.shot.aim),
      side: Math.sign(dx * (r.y - v.y) - dy * (r.x - v.x)),
      gap: distance(point, v),
      height,
    }
  }
  // Another round may have broken the intervening cover earlier this tick.
  if (
    d >= 2.6 ||
    !sight(
      b.boxes,
      b.terrain,
      point,
      v,
      point.z - elevation(b.terrain, point.x, point.y),
      Math.min(height, eyeHeight(v, b.time) + 0.13),
    )
  )
    return
  const amt = (21 - d * 6) * (1.24 - v.s.stats.Composure * 0.026) * r.energy
  if (d < 1.2 && b.time - v.lastThreat > 1.25) {
    v.duckUntil = b.time + (0.58 - v.s.stats.Composure * 0.014)
    v.burst = 0
    v.aimed *= 0.55
  }
  react(b, v, r.from, amt * 1.54, Math.atan2(r.vy, r.vx))
  recordFlyby(
    v,
    b.time,
    point,
    altitude(b.terrain, v) + eyeHeight(v, b.time),
    d,
    Math.hypot(r.vx, r.vy, r.vz),
  )
  r.near.add(v)
  r.from.pins += amt
  r.shot.closePasses.push({ name: b.name(v), gap: d, seconds: r.shot.seconds + s.dt * t, tick: b.tick })
}

function resolve(b: Battle, s: Segment) {
  const { r, dt, dx, dy, dz, end, boundary, box, hitSurface, ground, target, strike } = s
  const a = { x: r.x, y: r.y },
    z = r.z
  r.x += dx * end
  r.y += dy * end
  r.z += dz * end
  r.vz -= 9.81 * dt * end
  const meters = Math.hypot(dx, dy, dz) * end
  r.shot.meters += meters
  r.shot.seconds += dt * end
  const drag = Math.exp(-0.000375 * meters)
  r.vx *= drag
  r.vy *= drag
  r.vz *= drag
  r.energy *= drag * drag
  r.shot.path.push({
    x: r.x,
    y: r.y,
    z: r.z,
    meters: r.shot.meters,
    seconds: r.shot.seconds,
    energy: r.energy,
  })
  b.traces.push({
    a,
    b: { x: r.x, y: r.y },
    z,
    end: r.z,
    when: b.time,
    side: r.from.side,
    impact: !!s.fragment || !!s.roof || !!box || ground || !!strike,
  })
  if (target && strike) {
    if (s.transit) r.passages!.get(target)!.shift()
    const exit = s.transit?.exit
    if (exit) {
      const zones = target.armor[exit.face]
      if (zones[exit.zone] === 0) return true
      const after = strikePlate(zones, exit, r.energy, platePower(r, target))
      record(
        b,
        r,
        b.name(target) + ' · ' + exit.face + ' plate on exit',
        after ? 'Penetrated' : 'Stopped',
        after,
        { remaining: zones[exit.zone] },
      )
      if (after) loseEnergy(r, after)
      return after > 0
    }
    const { contact } = strike
    const before = target.s.plates && contact ? target.armor[contact.face][contact.zone] : undefined
    const incident = r.energy
    if (b.rules === '0.6.6') strike.tissue = tissuePath(strike)
    wound(b, target, r, strike)
    if (r.shot.contacts.at(-1)?.result === 'Stopped') strike.tissue = undefined
    const impact = r.shot.contacts.at(-1)!
    // Copy the plate state now. A second strike can change it even on this same tick.
    const review = {
      contactIndex: r.shot.contacts.length - 1,
      victim: target.s.id,
      name: b.name(target),
      stance: target.stance,
      strike,
      armor: target.s.plates
        ? { front: target.armor.front.slice(), back: target.armor.back.slice() }
        : undefined,
      before,
      incident,
      residual: impact.result === 'Stopped' ? 0 : impact.before,
    }
    r.shot.impact ??= review
    r.shot.impacts ??= []
    r.shot.impacts.push(review)
    impact.outcome =
      b.revision >= 10 && !strike.response
        ? 'Open channel · No new injury'
        : target.state + friendlyLabel(target, r)
    if (impact.result === 'Through') {
      if (!s.transit) {
        r.passages ??= new Map()
        r.passages.set(target, passages(strike, r.shot.meters, target.s.plates))
      }
      loseEnergy(r, impact.after)
      return true
    }
    return false
  }
  if (s.fragment) {
    const { thickness, incidence, piece } = s.fragment
    const incident = { ...r }
    const { name, after, result, fragment, material } = strikeFragment(
      r,
      s.fragment,
      shotPenetration(r),
      b.physicsRevision >= 12 ? 'geometry' : b.revision >= 11,
    )
    record(b, incident, name + ' debris · piece ' + (piece + 1), result, after, {
      fragment,
      material,
      thickness,
      incidence,
    })
    b.effects.push({
      time: b.time,
      x: r.x,
      y: r.y,
      z: r.z,
      type: result === 'Deflected' ? 'spark' : name === 'Timber' ? 'splinter' : 'dust',
      angle: Math.atan2(dy, dx),
    })
    return after > 0
  }
  if (s.roof) {
    const {
      roof,
      panel,
      face,
      normal: [nx, ny, nz],
      incidence,
      thickness,
      path,
    } = s.roof
    const { after, result, material } = resolveLayers(
      r.energy,
      shotPenetration(r),
      incidence,
      path,
      tile,
    )
    record(b, r, face + ' roof · strip ' + (1 + Math.floor(panel / 2)), result, after, {
      material,
      thickness,
      incidence,
      roof: {
        face,
        section: Math.floor(panel / 2),
        ...(b.revision >= 10 ? { hole: puncture(s.roof, material.layers, b.revision >= 11) } : {}),
      },
    })
    b.effects.push({
      time: b.time,
      x: r.x,
      y: r.y,
      z: r.z,
      type: result === 'Deflected' ? 'spark' : 'splinter',
      angle: Math.atan2(dy, dx),
    })
    if (!after) return false
    loseEnergy(r, after)
    if (result === 'Deflected') {
      r.passages?.clear()
      const v = 2 * (r.vx * nx + r.vy * ny + r.vz * nz)
      r.vx -= v * nx
      r.vy -= v * ny
      r.vz -= v * nz
      const outside = -Math.sign(v) * 1e-7
      r.x += nx * outside
      r.y += ny * outside
      r.z += nz * outside
    } else {
      const paid = (r.roofPass ??= new Map())
      if (!paid.has(roof)) paid.set(roof, new Set())
      paid.get(roof)!.add(panel)
    }
    return true
  }
  if (ground) {
    record(b, r, 'Ground', 'Stopped')
    b.effects.push({
      time: b.time,
      x: r.x,
      y: r.y,
      z: r.z,
      ground: true,
      type: 'dust',
      angle: Math.atan2(dy, dx),
    })
    return false
  }
  if (box && hitSurface) {
    const wall = hitSurface.box
    if (box.shell) revealWalls(b, box, box.shell)
    const { after, result, material } = response(r, hitSurface, b.rules !== '0.6.5')
    const bounce = result === 'Deflected'
    b.effects.push({
      time: b.time,
      x: r.x,
      y: r.y,
      z: r.z,
      // Outward surface bearing for the particle renderer.
      face:
        hitSurface.normal === 0
          ? dx > 0
            ? Math.PI
            : 0
          : hitSurface.normal === 1
            ? dy > 0
              ? -Math.PI / 2
              : Math.PI / 2
            : undefined,
      type: box.kind === 'wood' || box.kind === 'tree' ? 'splinter' : bounce ? 'spark' : 'dust',
      angle: Math.atan2(dy, dx),
    })
    if (b.revision >= 50 && !after) coverStrike(b, r, wall)
    const damage = breakCover(b, r, wall, r.energy - after)
    record(b, r, wall.kind, result, after, {
      material,
      thickness: hitSurface.thickness,
      incidence: hitSurface.incidence,
      damage,
      remaining: damage?.health[damage.section],
    })
    if (!after) return false
    loseEnergy(r, after)
    if (bounce) {
      r.passages?.clear()
      const axis = (['vx', 'vy', 'vz'] as const)[hitSurface.normal]
      r[axis] *= -1
      const coord = (['x', 'y', 'z'] as const)[hitSurface.normal]
      r[coord] += Math.sign(r[axis]) * 1e-7
    } else r.pierced.add(wall)
    return true
  }
  if (boundary <= 1) {
    record(b, r, 'Boundary', 'Left map', r.energy)
    return false
  }
  return true
}

// Rounds can compete for the same piece of cover or plate within 25 ms.
// Interleave individual contacts (including those after a bounce), preserving
// launch order for exact ties. Replan paths through freshly changed geometry.
export function advanceRounds(b: Battle, rounds: Round[], dt: number) {
  const pieces = b.revision >= 10 ? flightPieces(b) : []
  const pending = rounds.map((r) => segment(b, r, dt, 0, pieces))
  const surviving = new Set<Round>()
  let now = 0
  while (pending.length) {
    let index = 0,
      earliest = Infinity
    for (let i = 0; i < pending.length; i++) {
      let s = pending[i]
      if (
        (s.roof && (s.roof.roof.holes?.get(s.roof.panel)?.length ?? 0) !== s.roof.previous) ||
        (b.revision >= 10 && s.target && !s.transit && s.woundCount !== s.target.wounds.length) ||
        (s.target?.down && !s.transit) ||
        (s.box && !b.boxes.includes(s.box))
      ) {
        s = pending[i] = segment(b, s.r, s.dt, s.elapsed, pieces)
        // A later collapse cannot expose a previously shielded soldier retroactively.
        s.near = s.near.filter((n) => s.elapsed + s.dt * n.t >= now)
      }
      const at = s.elapsed + s.dt * (s.near[0]?.t ?? s.end)
      if (at < earliest) {
        earliest = at
        index = i
      }
    }
    now = earliest
    const s = pending[index]
    if (s.near.length) {
      passUnit(b, s)
      continue
    }
    if (resolve(b, s)) {
      if (s.end < 1) {
        pending[index] = segment(b, s.r, s.dt * (1 - s.end), earliest, pieces)
        continue
      }
      surviving.add(s.r)
    }
    pending.splice(index, 1)
  }
  if (b.revision >= 11) splitPieces(pieces, rounds)
  return rounds.filter((r) => surviving.has(r))
}

export function fly(b: Battle, r: Round, dt: number) {
  return advanceRounds(b, [r], dt).length > 0
}
