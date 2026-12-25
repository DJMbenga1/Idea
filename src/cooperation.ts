import { combatRole } from './combatRoles'
import { roleFit, squadPlay } from './maneuver'
import { coverMemory, strength } from './impressions'
import { favour, rememberDuring, rapport, exchange, signed } from './social'
import { sameLevel } from './evidence'
import { clear, distance, sight, type Point } from './arena'
import { weaponFamily, clamp, last, lifelike } from './model'
import { experience, note } from './psychology'
import type { Battle, Unit } from './sim'
import type { Contact } from './perception'
import type { TeamCall } from './team'

// A rescue reply waits for a shot on the requested lane, including time to turn and aim.
export const rescueReplyTime = 3.5
export type Task = 'Move' | 'Aid' | 'Reload' | 'Rescue'
export type Partner = {
  last?: Point & { time: number }
  busyUntil: number
  helped: number
  missed: number
}
export type Leg = {
  flank?: 'Left' | 'Right'
  sheltered?: boolean
  point: Point
  length: number
  risk: number
  reason: string
  exposure: number
  crossing: boolean
}
export const xy = (v: Point) => ({ x: v.x, y: v.y })
// Support decisions can use reports without treating them as sightings.
export function knownDown(u: Unit, id: number) {
  return u.mind.witnessed.has(id) || u.squad.casualties.has(id)
}
export function buddy(b: Battle, u: Unit) {
  return b.units.find(
    (v) =>
      v.side === u.side && v.slot === (u.s.buddy ?? u.slot ^ 1) && !v.reserve && !knownDown(u, v.s.id),
  )
}
export function recall(u: Unit, id: number) {
  const mates = u.mind.team.mates
  if (!mates.has(id)) mates.set(id, { busyUntil: 0, helped: 0, missed: 0 })
  return mates.get(id)!
}
// A response changes expectations only for the person who actually received it.
export function learn(u: Unit, id: number, now: number, positive: boolean) {
  const a = recall(u, id)
  if (positive) {
    a.helped++
    a.busyUntil = 0
  } else {
    a.missed++
    a.busyUntil = now + 2.8 + experience(u)
  }
}
export function familiarity(u: Unit, id: number) {
  const a = u.mind.team.mates.get(id)
  return (
    (a ? clamp(a.helped * 2 - a.missed, -4, 5) : 0) -
    Math.round((u.s.history?.resentment[id] ?? 0) * 0.14)
  )
}
export type Candidate = { id: number; score?: number; reason: string }
export function participant(b: Battle, u: Unit, c: Contact, asking: boolean) {
  const pair = buddy(b, u)
  const squad = squadPlay(b, u)
  const ranking: Candidate[] = []
  let best = -Infinity,
    mate: Unit | undefined
  for (const v of b.units) {
    if (
      v === u ||
      v.s.equipment?.radio === false ||
      v.reserve ||
      v.side !== u.side ||
      knownDown(u, v.s.id)
    )
      continue
    const id = v.s.id
    const d = distance(u, v)
    const known = u.mind.team.mates.get(id)
    const shared =
      known?.last &&
      b.time - known.last.time < 4.2 &&
      sameLevel(c, known.last) &&
      distance(c, known.last) < 6.5
    const nearby = d < 12 + u.s.stats.Leadership * 0.48 && clear(b.boxes, u, v, 1.55)
    // Both ends of a radio exchange can stay behind their respective walls.
    // An offer across an obstructed lane needs a recent matching report.
    const radioReach = asking ? 24 : b.revision >= 52 && squad ? 17 : 0
    // Do not consult that teammate's private tracks or weapon readiness.
    const skip =
      squad && !asking && nearby && (v.post || v.stair || v.lift)
        ? 'Holding upper position'
        : known && known.busyUntil > b.time
          ? 'Waiting after missed support'
          : !nearby && !(shared && d < radioReach)
            ? 'Out of contact'
            : nearby && (v.down || v.drag || v.aid?.started || v.reload || v.pinned)
              ? 'Unavailable nearby'
              : squad && nearby && v.breach
                ? 'Breaching'
                : undefined
    if (skip) {
      ranking.push({ id, reason: skip })
      continue
    }
    const firing = nearby && b.time - v.lastShot < (asking ? 1.6 : 1.2)
    const suitable = nearby
      ? asking
        ? (v.moving ? (lifelike(b) ? -8 : -4) : 2) +
          (weaponFamily(v.s.gun) === 3 ? 3 : 0) +
          (firing ? 4 : 0)
        : (v.moving ? 4 : 0) - (weaponFamily(v.s.gun) === 3 ? 4 : 0) - (firing ? 4 : 0)
      : 0
    // Ask the man who can see down the lane before one with a wall in front of
    // him. If there is nobody else, ask anyway.
    const blind =
      lifelike(b) && asking && nearby && !sight(b.boxes, b.terrain, v, c, 1.43, 1.3) ? -12 : 0
    const role = v.s.role === 'Guard' ? 1 : v.s.role === 'Mover' ? -1 : 0
    const specialty = nearby && !role ? combatRole(b, v) : undefined
    const preference = squad ? 0 : specialty === 'Assault' ? -4 : specialty === 'Marksman' ? 3 : 0
    const coverPush =
      b.roleRevision >= 3 &&
      (asking
        ? specialty === 'Rifleman' && combatRole(b, u) === 'Assault'
        : specialty === 'Assault' && combatRole(b, u) === 'Rifleman')
    const previous = familiarity(u, id)
    const link = rapport(u, id)
    const memory = coverMemory(u, id, asking)
    const history = strength(memory)
    const owed = asking ? 0 : favour(u, id, squad)
    const fit = squad ? (asking ? -1 : 1) * roleFit(v, specialty) : 0
    const score =
      fit +
      (v === pair ? 5 : 0) +
      role * (asking ? 5 : -5) +
      (asking ? preference : -preference) +
      (coverPush ? 5 : 0) +
      (shared ? 7 : 0) +
      suitable +
      blind +
      previous +
      owed +
      link +
      history -
      d * 0.31
    const reason = [
      v === pair && 'Partner',
      fit !== 0 && 'Role fit ' + signed(fit),
      link !== 0 && 'Relationship ' + signed(link),
      memory && memory.kind + ' ' + signed(history),
      owed > 0 && 'Returning a favour ' + signed(owed),
      role !== 0 && v.s.role,
      (specialty === 'Marksman' || specialty === 'Assault') && specialty,
      coverPush && 'Rifleman covering assault',
      shared && 'Reported this area',
      nearby && (v.moving ? 'Moving' : 'Stationary'),
      nearby && weaponFamily(v.s.gun) === 3 && 'Heavy weapon',
      firing && 'Recently fired',
      (u.s.history?.resentment[id] ?? 0) >= 25
        ? 'Rivalry'
        : previous > 0
          ? 'Past support'
          : previous < 0
            ? 'Missed support'
            : '',
      nearby && Math.round(d) + ' m',
    ]
      .filter(Boolean)
      .join(' · ')
    ranking.push({ id, score, reason })
    if (score > best) {
      best = score
      mate = v
    }
  }
  if (!mate) return
  // Store the evidence at dispatch. The inspector must not re-evaluate
  // these scores against a teammate's future movements or condition.
  ranking.sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity))
  if (u.social) {
    // Only claim a changed partner when removing the remembered scores
    // would change the ranking of available teammates.
    const selected = mate
    const base = (v: Candidate) =>
      v.score == null ? -Infinity : v.score - strength(coverMemory(u, v.id, asking))
    const alternative = ranking.reduce((a, d) => (base(a) >= base(d) ? a : d))
    if (alternative.id !== selected.s.id) {
      const old = coverMemory(u, alternative.id, asking),
        current = coverMemory(u, selected.s.id, asking)
      const detail =
        'Chose ' + last(selected.s) + ' over ' + partnerName(b, alternative.id) + ' for cover.'
      if (strength(old) < 0) rememberDuring(b, u, old, detail)
      if (strength(current) > 0) rememberDuring(b, u, current, detail)
    }
    const other = ranking.find(
      (v) =>
        v.id !== mate!.s.id &&
        v.score != null &&
        v.score - rapport(u, v.id) > best - rapport(u, mate!.s.id),
    )
    if (other)
      exchange(
        b,
        u,
        mate.s.id,
        'Partner chosen',
        'Chose ' +
          last(mate.s) +
          ' over ' +
          partnerName(b, other.id) +
          ' for cover after weighing trust and friendship.',
      )
  }
  return { mate, ranking }
}
// Pick a short reachable stretch, testing the intended line of fire against
// the position sent by the guard. Only the mover's own contacts add exposure.
export function planLeg(b: Battle, u: Unit, call: TeamCall): Leg | undefined {
  if (u.lift) return
  const path = b.paths.find(u, u.goal)
  const next = path[0]
  if (!next) return
  const time = call.until - b.time
  const heading = Math.atan2(next.y - u.y, next.x - u.x)
  const pace = (2 + u.s.stats.Fitness * 0.06) * (1 - u.fatigue * 0.004) * (1 - u.pain * 0.003)
  const reach = Math.min(distance(u, next), time * pace * 0.89, u.trait === 'Cautious' ? 4.4 : 6.4)
  if (reach < 0.7) return
  const a = call.origin,
    theta = Math.atan2(call.point.y - a.y, call.point.x - a.x)
  const dx = Math.cos(theta),
    dy = Math.sin(theta)
  const side = (p: Point) => (p.y - a.y) * dx - (p.x - a.x) * dy
  const ahead = (p: Point) => (p.x - a.x) * dx + (p.y - a.y) * dy
  const known = u.mind.contacts.filter((v) => b.time - v.at < 2.5)
  let best: Leg | undefined,
    bestCost = Infinity
  for (const turn of [0, 0.41, -0.41, 0.78, -0.78]) {
    const point = {
      x: u.x + reach * Math.cos(heading + turn),
      y: u.y + reach * Math.sin(heading + turn),
    }
    if (
      !b.bounds.contains(point) ||
      !clear(b.boxes, u, point, 0, 0.38) ||
      !clear(b.boxes, point, next, 0, 0.38)
    )
      continue
    if (
      b.units.some(
        (v) => v !== u && !v.reserve && !v.down && v.side === u.side && distance(point, v) < 1.5,
      )
    )
      continue
    const crossing =
      Math.max(ahead(u), ahead(point)) > 0 &&
      (side(point) * side(u) < 0 || Math.abs(side(point)) < 1.05 + Math.max(0, ahead(point)) * 0.04)
    let exposure = 0
    for (const v of known) {
      if (distance(v, call.point) < 6.5) continue
      for (const t of [0.5, 1]) {
        const p = { x: u.x * (1 - t) + point.x * t, y: u.y * (1 - t) + point.y * t }
        if (sight(b.boxes, b.terrain, p, v, 1.48, 1.45)) exposure += v.visible ? 0.5 : 0.24
      }
    }
    const risk =
      (crossing ? 14 : 0) + exposure * (3 + experience(u) * 2 + (u.trait === 'Cautious' ? 3 : 0))
    const cost = risk + Math.abs(turn) * 4
    if (cost < bestCost) {
      bestCost = cost
      best = {
        point,
        length: reach,
        risk,
        crossing,
        exposure,
        reason: crossing
          ? 'Crosses the supporting lane'
          : turn
            ? 'Offset to reduce exposure or keep the lane clear'
            : 'Direct route with a clear supporting lane',
      }
    }
  }
  return best
}

// A near miss during a move is a short-lived lesson about a particular patch
// of ground. A change of direction, time or new support can overcome it.
export function caution(u: Unit, now: number, p: Point) {
  const memory = u.mind.team.danger
  if (!memory || memory.until <= now || distance(u, memory) > 9) return 0
  const toward = (p.x - u.x) * memory.dx + (p.y - u.y) * memory.dy
  if (toward <= 0) return 0
  return Math.round(
    ((u.trait === 'Assertive' ? 7 : u.trait === 'Cautious' ? 19 : 13) * (memory.until - now)) /
      memory.duration,
  )
}
export function rememberRisk(b: Battle, u: Unit, p: Point) {
  const duration = 3.1 + experience(u) * 1.4 + (u.trait === 'Cautious' ? 1 : 0)
  u.mind.team.danger = { ...xy(u), dx: p.x - u.x, dy: p.y - u.y, duration, until: b.time + duration }
  note(b, u, 'Action', 'Exposed route', 'Incoming fire interrupted the move. Reconsider this direction.')
}
export function matching(u: Unit, point: Point, now: number, age = 2.6) {
  let best: Contact | undefined,
    score = Infinity
  for (const c of u.mind.contacts) {
    const d = distance(c, point)
    if (!sameLevel(c, point) || now - c.at > age || d > 6.5) continue
    const cost = d + (now - c.at) * 1.2 + (c.visible ? 0 : 2)
    if (cost < score) {
      best = c
      score = cost
    }
  }
  return best
}
export function taskName(task?: Task) {
  return task === 'Rescue'
    ? 'Rescue'
    : task === 'Aid'
      ? 'First aid'
      : task === 'Reload'
        ? 'Reload'
        : 'Movement'
}
export function partnerName(b: Battle, id: number) {
  const v = b.units.find((v) => v.s.id === id)
  return v ? last(v.s) : 'Teammate'
}

export function originCall(b: Battle, c: TeamCall) {
  return c.request == null ? c : b.signals[c.request]
}
export function activeCall(b: Battle, c: TeamCall) {
  return c.response == null ? c : b.signals[c.response]
}
