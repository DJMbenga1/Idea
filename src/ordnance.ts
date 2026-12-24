import { alarm } from './human'
import { note } from './psychology'
import { distance, sight, type Point } from './arena'
import { eyeHeight, gaze } from './body'
import { clamp, weapons } from './model'
import type { Wound } from './care'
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
    detail: 'Thrown 12–28 m. Blast and fragments wound anyone in the open. Can start a fire in wood.',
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
}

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
  const tx = target.x + scatter
  const ty = target.y + (b.rng() - 0.5) * 1.8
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

  if (rifleDry(u) && sidearmReady(u) && (target || b.time - u.lastThreat < 3)) drawSidearm(b, u)
  else if (target && range < 8 && sidearmReady(u)) drawSidearm(b, u)
  else if (u.drawn === 'sidearm' && !rifleDry(u) && range > 14) holsterSidearm(u)

  if (b.time < u.nextThrow || u.stress > 62) return false
  if (b.units.some((v) => v.side === u.side && v !== u && b.time - v.lastThrow < 8)) return false

  if (
    u.smokes > 0 &&
    target &&
    range > 11 &&
    range < (b.revision >= lastingRevision ? throwReach(u, 36) : 36) &&
    (u.pinned || b.mode(u) === 'Withdraw' || (u.advancing && range > 16)) &&
    friendsClear(b, u, target, 3)
  ) {
    const mid = { x: (u.x + target.x) / 2, y: (u.y + target.y) / 2 }
    u.smokes--
    throwAt(b, u, mid, 'smoke')
    return true
  }

  if (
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

function coverFactor(b: Battle, from: Point, u: Unit) {
  if (sight(b.boxes, b.terrain, from, u, 0.4, 0.9)) return u.stance === 'Prone' ? 0.72 : 1
  return u.cover ? 0.38 : 0.55
}

function blastWound(b: Battle, u: Unit, from: Unit | undefined, severity: number, burn: number) {
  const part = severity > 0.85 ? 'torso' : severity > 0.45 ? 'abdomen' : 'leg'
  const wound: Wound = {
    part,
    time: b.time,
    severity,
    bleed: burn > 0.4 ? severity * 0.35 : severity * 1.15,
    blunt: burn > 0,
    burn: burn || undefined,
    dressed: false,
    angle: from ? Math.atan2(u.y - from.y, u.x - from.x) : 0,
    organs: severity > 1.05 ? ['Lung'] : undefined,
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
  if (u.blood < 28 || severity >= 1.35) {
    u.dead = true
    u.down = true
    u.conscious = 0
    u.deathAt = b.time
    u.state = 'Killed'
    if (from && from.side !== u.side) from.kills++
    b.log(
      b.name(u) + ' killed · ' + (burn ? 'Blast and fire' : 'Fragmentation blast'),
      u.side ? 'bad' : 'good',
      u,
    )
  } else if (!u.down && (u.conscious < 18 || severity > 0.72)) {
    u.down = true
    u.state = 'Blast casualty'
    b.log(b.name(u) + ' down · Blast', u.side ? 'bad' : 'good', u)
  } else {
    b.log(b.name(u) + ' hit · Blast', 'neutral', u)
  }
  note(
    b,
    u,
    'Judgment',
    'Blast',
    (burn ? 'Burn and blast. ' : 'Blast. ') +
      'Shock and fear rose. Stress ' +
      Math.round(u.stress) +
      '.',
  )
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
    blastWound(b, u, from, severity, 0)
  }
  for (const box of b.boxes) {
    if (box.upper || (box.kind !== 'wood' && box.kind !== 'house')) continue
    const cx = box.x + box.w / 2
    const cy = box.y + box.d / 2
    if (Math.hypot(cx - at.x, cy - at.y) > radius * 0.85) continue
    ignite(b, { x: cx, y: cy }, 2.4 + power)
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
    if (Math.hypot(px - cloud.x, py - cloud.y) < cloud.radius) veil = Math.min(veil, 0.28)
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
      detonate(b, { x: shot.tx, y: shot.ty }, thrower, 6.5, 1.55)
    }
  }
  b.ordnance.flying = b.ordnance.flying.filter((g) => g.due > b.time)
  b.ordnance.blasts = b.ordnance.blasts.filter((m) => b.time - m.time < 0.7)
  b.ordnance.smoke = b.ordnance.smoke.filter((c) => c.until > b.time)
  for (const fire of b.ordnance.fires) {
    fire.fuel -= dt * (rain ? 0.55 : 0.18)
    fire.radius = Math.min(4.2, fire.radius + dt * 0.08)
    if (fire.fuel <= 0) fire.until = Math.min(fire.until, b.time)
    for (const u of b.units) {
      if (u.dead || u.reserve || u.evacuatedAt != null) continue
      if (distance(u, fire) > fire.radius) continue
      u.stress = clamp(u.stress + dt * 9)
      alarm(u, dt * 6)
      u.pain = clamp(u.pain + dt * 14)
      u.burned = (u.burned ?? 0) + dt
      if (b.tick % 80 === 0 && !u.down) blastWound(b, u, undefined, 0.05, 0.22)
      if (!u.down && !u.pinned && distance(u, fire) < fire.radius) {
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
