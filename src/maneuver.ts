import { leaving } from './withdrawal'
import { lifelike, weaponFamily } from './model'
import type { combatRole } from './combatRoles'
import { clear, distance, radius, sight, type Point } from './arena'
import { coverAt, stops } from './cover'
import { crossingPace } from './temperament'
import type { Leg } from './cooperation'
import type { TeamCall } from './team'
import type { Battle, Unit } from './sim'

export function squadPlay(b: Battle, u: Unit) {
  return (
    b.revision >= 36 &&
    b.plan.coordination?.[u.side] !== 'Pairs' &&
    (b.plan.radio?.[u.side] ?? 'Full') === 'Full' &&
    u.s.equipment?.radio !== false &&
    !b.plan.triageDrill &&
    !b.plan.mission.rescue
  )
}

// A radio announcement records intended ground only. Its listener gets
// neither the mover's live position nor the guard's target.
export type Announcement = {
  from: number
  until: number
  stop: Point
  origin: Point
  sector: Point
  flank?: Leg['flank']
}

// A crossed offer and partner selection should agree on which soldier
// takes the moving role. Explicit player preferences take priority.
export function roleFit(u: Unit, specialty?: ReturnType<typeof combatRole>) {
  if (u.s.role === 'Mover') return 8
  if (u.s.role === 'Guard') return -8
  if (weaponFamily(u.s.gun) === 3) return -6
  const role = specialty === 'Assault' ? 4 : specialty === 'Marksman' ? -3 : 0
  const trait =
    u.trait === 'Assertive'
      ? 5
      : u.trait === 'Watchful'
        ? 2
        : u.trait === 'Protective'
          ? -4
          : u.trait === 'Cautious'
            ? -3
            : -1
  return Math.max(-7, Math.min(7, trait + role))
}

// Check the entire segment in the guard's frame, including its endpoints.
// Left and right are relative to the guard looking toward the reported sector.
export function lane(origin: Point, sector: Point) {
  const angle = Math.atan2(sector.y - origin.y, sector.x - origin.x)
  const dx = Math.cos(angle),
    dy = Math.sin(angle)
  const along = (p: Point) => (p.x - origin.x) * dx + (p.y - origin.y) * dy
  const across = (p: Point) => (p.y - origin.y) * dx - (p.x - origin.x) * dy
  const crosses = (a: Point, b: Point) => {
    const x = along(a),
      y = along(b)
    if (Math.max(x, y) <= 0) return false
    // Clip at the muzzle plane. Crossing behind the guard is safe.
    const start = across(a),
      end = across(b)
    const atMuzzle = () => start + (end - start) * (-x / (y - x))
    const l = x < 0 ? atMuzzle() : start,
      r = y < 0 ? atMuzzle() : end
    if (l * r <= 0) return true
    return Math.min(Math.abs(l) - Math.max(x, 0) * 0.045, Math.abs(r) - Math.max(y, 0) * 0.045) < 1.15
  }
  return { angle, along, across, crosses }
}

// Give a moving partner room even when following an ordinary formation order.
// Leave room for braking. A late message must never stop someone already
// crossing the lane, or keep them in danger when they need to get out.
export function yieldToRoute(b: Battle, u: Unit, next: Point) {
  if (
    u.lift ||
    u.aid ||
    u.drag ||
    u.cover ||
    u.pinned ||
    u.stair ||
    b.time - u.lastThreat < 2.3 ||
    b.time - u.woundTime < 4.8 ||
    leaving(b, u)
  )
    return false
  for (const r of u.mind.team.routes) {
    if (r.until <= b.time) continue
    if (distance(next, r.stop) < 1.85 && distance(u, r.stop) >= 1.85) return true
    if (r.origin.lift || r.sector.lift) continue
    const axis = lane(r.origin, r.sector)
    const inside = (p: Point) => {
      const d = axis.along(p)
      return d >= 0 && d < distance(r.origin, r.sector) + 3 && Math.abs(axis.across(p)) < 1.7 + d * 0.045
    }
    if (inside(next) && !inside(u)) return true
  }
  return false
}

export function planManeuver(
  b: Battle,
  u: Unit,
  call: Pick<TeamCall, 'origin' | 'point' | 'until'>,
): Leg | undefined {
  if (u.lift || u.stair || u.post || u.drag || u.aid) return
  const contact = call.point,
    axis = lane(call.origin, contact)
  const next = b.paths.find(u, u.goal)[0]
  if (!next) return
  const pace = crossingPace(u, b.revision)
  const speed = (2 + u.s.stats.Fitness * 0.06) * (1 - u.fatigue * 0.004) * (1 - u.pain * 0.003)
  // Under covering fire he runs, and gets farther in the same few seconds.
  // A careful man still picks a short bound.
  const run = lifelike(b) && u.trait !== 'Cautious' ? 1.45 : 1
  const reach = Math.min(5.5 * run + pace * 1.65, (call.until - b.time - 0.3) * speed * run * 0.83)
  if (reach < 1.6) return
  const mates = b.units.filter((v) => v !== u && v.side === u.side && !v.reserve && !v.down)
  const routes = u.mind.team.routes.filter((a) => a.until > b.time)
  const others = u.mind.contacts.filter((c) => b.time - c.at < 2.5 && distance(c, contact) > 6.5)
  const urgent = b.progress[1 - u.side] >= 2 || b.duration - b.time < 20
  const here = distance(u, b.center),
    goal = distance(u, u.goal),
    range = distance(u, contact)
  const fromCover = b.revision >= 52 && !!coverAt(b, u, contact)
  const start = Math.abs(axis.across(u))
  const startAngle = Math.atan2(start, Math.sqrt(Math.max(0, range * range - start * start)))
  const proposals: Point[] = []
  for (const box of b.boxes) {
    if (box.upper || box.part === 'lintel' || box.part === 'deck' || box.part === 'door') continue
    proposals.push(...stops(u, box, contact, reach))
  }
  const heading = Math.atan2(next.y - u.y, next.x - u.x)
  const bearing = Math.atan2(contact.y - u.y, contact.x - u.x)
  for (const d of [reach, reach * 0.68, 3]) {
    for (const a of [
      heading,
      axis.angle,
      bearing - 1.26,
      bearing + 1.26,
      ...[0.58, 1.02, 1.32].flatMap((d) => [axis.angle - d, axis.angle + d]),
    ]) {
      proposals.push({ x: u.x + d * Math.cos(a), y: u.y + d * Math.sin(a) })
    }
  }

  let best: Leg | undefined,
    high = -Infinity
  for (const p of proposals) {
    const length = distance(u, p),
      d = distance(p, contact)
    let gain = goal - distance(p, u.goal)
    // The way round a wall can lead away from the objective at first.
    if (lifelike(b) && next !== u.goal) gain = Math.max(gain, distance(u, next) - distance(p, next))
    if (
      length < 1.5 ||
      length > reach + 0.001 ||
      d < 9 ||
      gain < -1 ||
      (urgent && gain < 1.5) ||
      !b.bounds.contains(p) ||
      (!b.plan.elimination && here <= radius && distance(p, b.center) > radius) ||
      axis.crosses(u, p) ||
      !clear(b.boxes, u, p, 0, 0.42) ||
      mates.some((v) => distance(v, p) < 1.8) ||
      routes.some((r) => distance(p, r.stop) < 2.5 || lane(r.origin, r.sector).crosses(u, p))
    )
      continue
    const side = axis.across(p),
      offset = Math.abs(side)
    const separation = Math.atan2(offset, Math.sqrt(Math.max(0, d * d - offset * offset))) - startAngle
    const sheltered = !sight(b.boxes, b.terrain, p, contact, 0.73, 1.45)
    const protectedStop = b.revision >= 52 && sheltered && !!coverAt(b, p, contact)
    if (fromCover && !protectedStop && (u.trait === 'Cautious' || (u.s.ops < 4 && !lifelike(b))))
      continue
    const view = sight(b.boxes, b.terrain, p, contact, 1.43, 1.05)
    const flank =
      !urgent && view && offset - start >= 1.9 && separation >= 0.115
        ? side < 0
          ? 'Left'
          : 'Right'
        : undefined
    if (!flank && gain < 1) continue
    if (flank && routes.some((a) => a.flank === flank && distance(contact, a.sector) < 9)) continue
    if (!view && !sheltered) continue
    let exposure = 0,
      uncovered = 0
    for (const t of [0.33, 0.67, 1]) {
      const q = { x: u.x + t * (p.x - u.x), y: u.y + t * (p.y - u.y) }
      for (const c of others)
        if (sight(b.boxes, b.terrain, q, c, 1.35, 1.4)) exposure += (c.visible ? 1 : 0.48) / 3
      if (sight(b.boxes, b.terrain, q, contact, 1.35, 1.4)) uncovered += length / 3
    }
    if (
      exposure > 1.05 ||
      (!sheltered && (exposure > 0.5 || (u.trait === 'Cautious' && uncovered > 3.5)))
    )
      continue
    const risk = exposure * 9 + uncovered * (0.56 - 0.22 * pace)
    const score =
      gain * (urgent ? 2 : 0.82) +
      (flank ? 4.2 + separation * 11 + pace * 1.8 : 0) +
      (protectedStop ? (fromCover ? 14 : 9) + (view ? 3 : 0) : 0) +
      (sheltered ? 5 - pace * 2 : 0) +
      (view ? 1.5 : 0) -
      risk
    if (score <= high) continue
    high = score
    best = {
      point: p,
      length,
      risk,
      exposure,
      crossing: false,
      flank,
      sheltered,
      reason:
        (flank ? 'Flank ' + flank.toLowerCase() + ' for a second angle' : 'Bound forward') +
        (sheltered ? ' behind cover' : ' clear of the supporting lane'),
    }
  }
  return best
}
