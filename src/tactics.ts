import { clear, distance, radius, sight, type Point } from './arena'
import { clamp, last, type Order } from './model'
import { eyeHeight } from './body'
import type { Battle, Unit } from './sim'

export function receive(u: Unit, now: number, point: Point, kind: 'Sight' | 'Radio' | 'Sound') {
  if (kind !== 'Sight' && u.target && !u.target.down) return
  u.memory = { x: point.x, y: point.y }
  u.memoryTime = now
  u.source = kind
}
function callContact(b: Battle, u: Unit, v: Unit) {
  if (u.nextCall > b.time) return
  u.nextCall = b.time + 3.6
  const skill = b.commander(u.side)?.s.stats.Leadership ?? 6
  for (const mate of b.units) {
    if (mate === u || mate.side !== u.side || mate.down || mate.reserve || mate.target) continue
    const d = distance(u, mate)
    if (d > 14 + skill * 1.8) continue
    mate.message = { at: b.time + 0.25 + d * 0.018 + u.stress * 0.008, point: { x: v.x, y: v.y } }
  }
}
function cover(b: Battle, u: Unit, mode: Order) {
  if (!u.memory) return
  const field = u.s.stats.Fieldcraft
  let best = Infinity,
    choice: Point | undefined
  const here = distance(u, b.center)
  const reach = mode === 'Hold' ? 6 : Math.min(16, 7 + field * 0.5)
  for (const box of b.boxes) {
    if (box.kind === 'house' || box.kind === 'masonry') continue
    const mid = box.x + box.w / 2
    const x = u.memory.x > mid ? box.x - 0.82 : box.x + box.w + 0.82
    for (const y of [box.y + 0.18, box.y + box.d - 0.18, box.y + box.d * 0.5]) {
      const p = { x, y }
      const d = distance(u, p)
      if (d > reach || d < 0.48 || !clear(b.boxes, u, p, 0, 0.39)) continue
      if (
        clear([box], p, u.memory, 0.59) ||
        b.units.some((m) => m !== u && !m.down && !m.reserve && distance(m.cover ?? m, p) < 2.1)
      )
        continue
      const forward = distance(p, b.center) - here
      if (mode === 'Advance' && forward > -0.9) continue
      const danger = box.kind === 'wood' ? 1.8 : box.kind === 'tree' ? 1 : 0
      const hidden = !sight(b.boxes, b.map, p, u.memory, 1.68, 1.4)
      const score =
        d * 0.56 +
        danger +
        (hidden ? 2.2 : 0) +
        forward * (mode === 'Hold' ? 0.1 : u.trait === 'Assertive' ? 0.83 : 0.46) +
        b.rng() * (20 - field) * 0.14
      if (score < best) {
        best = score
        choice = p
      }
    }
  }
  return choice
}

export function think(b: Battle, u: Unit) {
  const now = b.time,
    skill = u.s.stats,
    experience = Math.min(1, u.s.ops / 16)
  u.nextThink = now + 0.7 - skill.Awareness * 0.022 - experience * 0.07 + b.rng() * 0.13
  if (u.memory && now - u.memoryTime > 3.5 + skill.Awareness * 0.22 + experience * 2) {
    u.memory = undefined
    u.source = undefined
  }
  if (u.message && u.message.at <= now) {
    if (!u.target && u.memoryTime <= u.message.at) receive(u, now, u.message.point, 'Radio')
    u.message = undefined
  }
  const mode = b.mode(u)
  let best: Unit | undefined,
    score = Infinity
  for (const v of b.units) {
    if (v.down || v.reserve || v.side === u.side) continue
    const d = distance(u, v)
    const firing = now - v.lastShot < 1.6
    const alerted = !!u.memory && distance(u.memory, v) < 6
    const range =
      36 +
      skill.Awareness * 1.35 +
      (firing ? 22 : 0) +
      (alerted ? 6 : 0) +
      (v.moving ? 4 : 0) -
      (v.stance === 'Prone' ? 14 : v.stance === 'Crouching' ? 5 : 0) -
      u.stress * 0.11
    if (d > range) continue
    const facing = ((v.x - u.x) * Math.cos(u.face) + (v.y - u.y) * Math.sin(u.face)) / Math.max(0.01, d)
    if (d > 10 && !firing && !alerted && facing < -0.18 - experience * 0.28) continue
    if (!sight(b.boxes, b.map, u, v, eyeHeight(u, now), eyeHeight(v, now))) continue
    const value = d - (u.target === v ? 9 : 0) - (firing ? 4 : 0) - (v.s.gun === 3 ? 3 : 0)
    if (value < score) {
      score = value
      best = v
    }
  }
  if (best !== u.target) {
    u.aimed = 0
    u.burst = 0
  }
  u.target = best
  if (best) {
    if (!u.side && !b.contact) {
      b.contact = true
      b.log(b.name(u) + ' · Contact, ' + Math.round(distance(u, best)) + ' m', 'neutral', u)
    }
    receive(u, now, best, 'Sight')
    callContact(b, u, best)
  } else if (u.memory) u.face = Math.atan2(u.memory.y - u.y, u.memory.x - u.x)

  if (u.cover && (!u.memory || now > u.leaveAt || !clear(b.boxes, u.cover, u.cover, 0, 0.38))) {
    u.cover = undefined
    u.path = []
    u.nextCover = now + 2.5
  }
  // Teams alternate moving and providing cover. Experience shortens hesitation.
  const leader = b.commander(u.side)
  const supported = leader && distance(leader, u) < 27
  const pulse = Math.floor(now / 4.2)
  const bounding = mode === 'Balanced' && supported && u.s.gun !== 3 && pulse % 2 === u.slot % 2
  u.advancing =
    mode === 'Advance' ||
    (mode === 'Balanced' && (bounding || u.trait === 'Assertive' || u.ammo + u.mag === 0))
  if (
    u.memory &&
    !u.cover &&
    now >= u.nextCover &&
    distance(u, b.center) > radius * 0.8 &&
    (!u.advancing || u.stress > 37)
  ) {
    u.nextCover = now + 1.3
    u.cover = cover(b, u, mode)
    u.leaveAt =
      mode === 'Hold' ? Infinity : now + 4 + skill.Fieldcraft * 0.22 + (u.trait === 'Watchful' ? 2 : 0)
  }
  const pinned = u.stress > 31 + skill.Composure + u.s.morale * 0.09 + experience * 6
  const alarm = u.stress > 68 + skill.Composure * 0.68 + experience * 8
  if (alarm && u.panickedUntil === 0 && now > u.ralliedAt + 4) {
    u.panickedUntil = now + 2.25 + (20 - skill.Composure) * 0.19
    b.log(b.name(u) + ' · Shaken', u.side ? 'neutral' : 'bad', u)
  }
  if (u.panickedUntil > 0 && now >= u.panickedUntil) {
    u.ralliedAt = now
    u.panickedUntil = 0
    u.stress *= supported ? 0.48 : 0.72
    b.log(
      b.name(u) + (supported && leader !== u ? ' · Rallied by ' + last(leader.s) : ' · Regrouped'),
      u.side ? 'neutral' : 'good',
      u,
    )
  }
  const behind = !!u.cover && distance(u, u.cover) < 0.2
  const shouldDuck = pinned || u.panickedUntil > now || (behind && (u.reload > 0 || u.stress > 32))
  const brace = !u.advancing && !!best && !u.cover
  let next: Unit['stance'] =
    shouldDuck || (brace && u.s.gun === 3) ? 'Prone' : brace || u.stress > 30 ? 'Crouching' : 'Standing'
  // A calm gunner stays high enough to see over the obstacle while bracing.
  if (!shouldDuck && best && next !== 'Standing') {
    const height = eyeHeight(best, now)
    if (next === 'Prone' && !sight(b.boxes, b.map, u, best, 0.42, height)) next = 'Crouching'
    if (next === 'Crouching' && !sight(b.boxes, b.map, u, best, 1.15, height)) next = 'Standing'
  }
  if (next !== u.stance) {
    u.previousStance = u.stance
    u.stanceAt = now
    u.stance = next
    u.aimed *= 0.8
  }
  if (shouldDuck && !u.pinned) b.log(b.name(u) + ' · Pinned down', u.side ? 'neutral' : 'bad', u)
  u.pinned = shouldDuck
  if (u.mag + u.ammo === 0) {
    const donor = b.units.find(
      (m) =>
        m !== u &&
        !m.reserve &&
        m.side === u.side &&
        m.s.gun === u.s.gun &&
        m.ammo >= 30 &&
        distance(u, m) < 5,
    )
    if (donor) {
      const n = Math.min(30, donor.ammo)
      donor.ammo -= n
      u.ammo += n
      b.log(b.name(u) + ' · Ammunition received', 'neutral', u)
    }
  }
}
export function react(b: Battle, u: Unit, from: Unit, amount: number) {
  const jump = b.time - u.lastThreat > 4
  u.lastThreat = b.time
  u.stress = clamp(u.stress + amount + (jump && u.trait === 'Watchful' ? 5 : 0))
  if (!u.target) {
    const noise = 6 - u.s.stats.Awareness * 0.21
    receive(
      u,
      b.time,
      { x: from.x + (b.rng() - 0.5) * noise, y: from.y + (b.rng() - 0.5) * noise },
      'Sound',
    )
    if (jump) {
      u.nextThink = Math.min(u.nextThink, b.time + 0.1)
      u.nextCover = 0
    }
  }
}
