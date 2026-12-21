import { distance, intersect, type Point, type Box, elevation } from './arena'
import { clamp } from './model'
import { bodyHit, type Strike, type Limb } from './body'
import { noticeCasualty, observeFall } from './perception'
import { react } from './tactics'
import { cancelAid, bloodLossRate } from './care'
import type { Battle, Unit, Round } from './sim'

export type Impact = Point & {
  z: number
  time: number
  angle: number
  type: 'blood' | 'dust' | 'splinter' | 'spark' | 'armor'
  limb?: Limb
  side?: number
}

function casualty(b: Battle, u: Unit, killed: boolean, reason: string) {
  const first = !u.down
  if (first) {
    cancelAid(b, u)
    u.fell = b.time
    u.moving = false
    u.down = true
    u.burst = 0
    u.target = undefined
    for (const mate of b.units) {
      if (mate.side === u.side) noticeCasualty(b, mate, u, true)
      else observeFall(b, mate, u)
    }
  }
  if (killed && !u.dead) {
    u.dead = true
    u.conscious = 0
    if (u.attacker && u.attacker.side !== u.side) u.attacker.kills++
  }
  u.state = u.dead ? 'Killed' : u.bleeding > 0.05 ? 'Bleeding out' : 'Unconscious'
  b.log(b.name(u) + (u.dead ? ' killed' : ' down') + ' · ' + reason, u.side ? 'good' : 'bad', u)
}
export function vitals(b: Battle, u: Unit, dt: number) {
  if (u.dead || !u.trauma) return
  u.blood = Math.max(0, u.blood - bloodLossRate(u) * dt)
  const floor = Math.min(50, u.trauma * 16 + u.bleeding * 10)
  u.pain = Math.max(floor, u.pain - dt * (u.moving ? 0.9 : 2))
  const shock = u.bleeding * 1.15 + Math.max(0, 80 - u.blood) * 0.09
  u.conscious = clamp(u.conscious + dt * ((u.down ? 0 : 0.86) - shock), 0, u.blood)
  if (u.blood < 35) casualty(b, u, true, 'Blood loss')
  else if (!u.down && (u.conscious <= 12 || u.blood < 60)) casualty(b, u, false, 'Lost consciousness')
}
export function wound(b: Battle, u: Unit, r: Round, hit: Strike) {
  const { part, limb } = hit
  const armor = part === 'torso' && u.s.plates && u.plateHealth > 0
  const amount =
    (part === 'head'
      ? 1.55
      : part === 'torso'
        ? 1.04
        : part === 'abdomen'
          ? 0.85
          : part === 'arm'
            ? 0.42
            : 0.54) *
    r.energy *
    (armor ? 0.38 : 1)
  if (armor) u.plateHealth = Math.max(0, u.plateHealth - r.energy * 0.62)
  if (r.from.side !== u.side) r.from.hits++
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
  u.stunnedUntil = b.time + recovery * delay * (0.58 + 0.48 * r.energy)
  u.threatAngle = Math.atan2(r.vy, r.vx)
  react(b, u, r.from, amount * 58, u.threatAngle)
  const sever =
    limb &&
    r.energy > 0.73 &&
    ((u.injuries.includes(limb) && r.energy >= 0.995) ||
      b.rng() < (u.injuries.includes(limb) ? 0.18 : r.from.s.gun === 2 ? 0.045 : 0.016))
  if (limb) u.injuries.push(limb)
  if (sever) u.lost = limb
  u.conscious = clamp(u.conscious - amount * 82 - (sever ? 50 : 0))
  const bleed = armor ? 0 : sever ? 2.85 : amount * (limb ? 1.45 : 1.86)
  u.wounds.push({
    time: b.time,
    part,
    limb,
    bleed,
    blunt: armor,
    severity: amount,
    dressed: false,
    angle: u.threatAngle,
  })
  u.bleeding += bleed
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
    (armor ? 'Vest hit' : sever ? 'Lost ' + limb : (limb ?? part) + ' hit') +
    (u.side === r.from.side ? ' · Friendly fire' : '')
  const killed = amount >= 1.3 || u.trauma >= 1.65 || (amount >= 0.92 && b.rng() < 0.19)
  if (killed || sever || u.conscious <= 12 || u.trauma >= 1.05) casualty(b, u, killed, detail)
  else {
    u.state = armor
      ? 'Winded'
      : part === 'leg'
        ? 'Buckling'
        : part === 'arm'
          ? 'Guarding arm'
          : 'Reeling'
    b.log(
      b.name(u) +
        ' · ' +
        detail +
        (armor
          ? ' · Winded'
          : part === 'leg'
            ? ' · Stumbles'
            : part === 'arm'
              ? ' · Grip lost'
              : ' · Staggers'),
      u.side ? 'neutral' : 'bad',
      u,
    )
  }
}
function breakCover(b: Battle, box: Box, r: Round) {
  if (box.integrity == null) return
  box.integrity -= r.energy
  if (box.integrity > 0) return
  b.rubble.push({ ...box })
  b.boxes.splice(b.boxes.indexOf(box), 1)
  b.dirty = true
  b.log(box.kind === 'wood' ? 'Crate shattered' : 'Stone barricade collapsed')
  for (const unit of b.units) {
    if (
      unit.cover &&
      distance(unit.cover, { x: box.x + box.w / 2, y: box.y + box.d / 2 }) <
        Math.max(box.w, box.d) / 2 + 1.5
    ) {
      unit.cover = undefined
      unit.mind.shelter = undefined
      unit.mind.coverKind = ''
      unit.path = []
      unit.nextCover = 0
      unit.nextThink = 0
    }
  }
}
// Integrate a round to the first surface, then spend the remaining tick after penetration or a bounce.
export function fly(b: Battle, r: Round, dt: number, depth = 0): boolean {
  const dx = r.vx * dt,
    dy = r.vy * dt,
    dz = (r.vz - 4.905 * dt) * dt
  let end = 1,
    box: Box | undefined,
    ground = false,
    normal: 'x' | 'y' | 'z' = 'z'
  const len2 = dx * dx + dy * dy
  if (len2 < 1e-10) return true
  const samples = b.map === 2 ? Math.max(1, Math.ceil(Math.sqrt(len2))) : 1
  for (let i = 1; i <= samples; i++) {
    const t = i / samples
    if (r.z + t * dz > elevation(b.map, r.x + t * dx, r.y + t * dy)) continue
    let lo = (i - 1) / samples,
      hi = t
    for (let j = 0; j < 8; j++) {
      const mid = (lo + hi) * 0.5
      if (r.z + mid * dz > elevation(b.map, r.x + mid * dx, r.y + mid * dy)) lo = mid
      else hi = mid
    }
    end = hi
    ground = true
    break
  }
  for (const o of b.boxes) {
    if (r.pierced.has(o)) continue
    let t = intersect(r, dx, dy, o)
    if (t > end) continue
    const top = o.h + elevation(b.map, o.x + o.w / 2, o.y + o.d / 2)
    let n: 'x' | 'y' | 'z' =
      Math.min(Math.abs(r.x + dx * t - o.x), Math.abs(r.x + dx * t - o.x - o.w)) < 0.0001 ? 'x' : 'y'
    if (r.z + dz * t > top) {
      if (dz >= 0) continue
      t = (top - r.z) / dz
      if (t > end || intersect({ x: r.x + t * dx, y: r.y + t * dy }, 0, 0, o) !== 0) continue
      n = 'z'
    }
    box = o
    end = t
    normal = n
    ground = false
  }
  let target: Unit | undefined, strike: Strike | undefined
  const near: { v: Unit; t: number; d: number }[] = []
  for (const v of b.units) {
    if (v.down || v.reserve || v === r.from) continue
    const x = r.x - v.x,
      y = r.y - v.y
    const t = clamp(-(x * dx + y * dy) / len2, 0, end)
    const d = Math.hypot(x + t * dx, y + t * dy)
    if (d > 2.6) continue
    const z = r.z - elevation(b.map, v.x, v.y)
    if (d < 1.5) {
      const c = Math.cos(v.face),
        s = Math.sin(v.face)
      const hit = bodyHit(
        v,
        b.time,
        [x * c + y * s, y * c - x * s, z],
        [dx * c + dy * s, dy * c - dx * s, dz],
        end,
      )
      if (hit) {
        strike = hit
        target = v
        end = hit.t
        continue
      }
    }
    if (z + dz * t < 3.25 && v.side !== r.from.side && !r.near.has(v)) near.push({ v, t, d })
  }
  for (const { v, t, d } of near)
    if (t <= end) {
      const amt = (21 - d * 6) * (1.24 - v.s.stats.Composure * 0.026) * r.energy
      if (d < 1.2 && b.time - v.lastThreat > 1.25) {
        v.duckUntil = b.time + (0.58 - v.s.stats.Composure * 0.014)
        v.burst = 0
        v.aimed *= 0.55
      }
      react(b, v, r.from, amt * 1.54, Math.atan2(r.vy, r.vx))
      r.near.add(v)
      r.from.pins += amt
    }
  const a = { x: r.x, y: r.y },
    z = r.z
  r.x += dx * end
  r.y += dy * end
  r.z += dz * end
  r.vz -= 9.81 * dt * end
  r.energy *= 1 - 0.00075 * Math.sqrt(len2) * end
  b.traces.push({
    a,
    b: { x: r.x, y: r.y },
    z,
    end: r.z,
    when: b.time,
    side: r.from.side,
    impact: !!box || ground || !!strike,
  })
  if (target && strike) {
    wound(b, target, r, strike)
    return false
  }
  if (ground || box) {
    const splinter = box?.kind === 'wood'
    const glance =
      box &&
      (box.kind === 'masonry' || box.kind === 'stone') &&
      Math.abs(normal === 'x' ? dx : normal === 'y' ? dy : dz) < Math.sqrt(len2) * 0.32 &&
      r.energy > 0.56
    b.effects.push({
      time: b.time,
      x: r.x,
      y: r.y,
      z: r.z,
      type: splinter ? 'splinter' : glance ? 'spark' : 'dust',
      angle: Math.atan2(dy, dx),
    })
    if (!box) return false
    breakCover(b, box, r)
    if (splinter) {
      r.energy *= 0.54
      r.pierced.add(box)
      r.vx *= 0.76
      r.vy *= 0.76
      r.vz *= 0.76
    } else if (glance) {
      const angle = (b.rng() - 0.5) * 0.15
      const vx = r.vx * (normal === 'x' ? -1 : 1),
        vy = r.vy * (normal === 'y' ? -1 : 1)
      r.vx = (vx - vy * angle) * 0.52
      r.vy = (vy + vx * angle) * 0.52
      r.vz *= normal === 'z' ? -0.52 : 0.52
      r.x += r.vx * 0.00002
      r.y += r.vy * 0.00002
      r.z += r.vz * 0.00002
      r.energy *= 0.32
    } else return false
    if (r.energy < 0.22 || depth >= 3) return false
    if (end < 0.99999) return fly(b, r, dt * (1 - end), depth + 1)
  }
  return r.x > 0 && r.x < 100 && r.y > 0 && r.y < 70 && r.z > 0
}
