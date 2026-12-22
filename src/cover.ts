import { integrityAt } from './destruction'
import { clear, distance, radius, sight, inside, type Box, type Point } from './arena'
import { certainty, currentContact, experience } from './perception'
import { projected, relevance } from './memory'
import type { Battle, Unit } from './sim'

const names = {
  house: 'building',
  masonry: 'brick wall',
  wood: 'crate',
  stone: 'stone wall',
  tree: 'tree',
}
export type RouteOption = {
  point: Point
  via?: Point
  length: number
  kind: string
  cost: number
  factors: Record<string, number>
  exposure: number
  protectedFrom: number
  threats: number
  changing: boolean
  weak: boolean
}
export type CoverReview = { origin: Point; at: number; choices: RouteOption[]; accepted: boolean }
export type Shelter = RouteOption & { box: Box }
function route(b: Battle, u: Unit, p: Point, reach: number) {
  if (clear(b.boxes, u, p, 0, 0.39)) return { length: distance(u, p) }
  // Short moves may round a corner, but should never turn into a long detour.
  let via: Point | undefined
  let length = reach + 0.001
  for (const corner of b.paths.nodes) {
    const d = distance(u, corner) + distance(corner, p)
    if (d >= length || corner.x < 1 || corner.x > 99 || corner.y < 1 || corner.y > 69) continue
    if (!clear(b.boxes, u, corner, 0, 0.39) || !clear(b.boxes, corner, p, 0, 0.39)) continue
    length = d
    via = corner
  }
  if (via) return { length, via }
}
function along(a: Point, b: Point, t: number) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, lift: a.lift }
}
export function shelter(b: Battle, u: Unit, hurt: boolean) {
  const primary = currentContact(u)
  if (!primary || u.stair) return
  const room = u.lift ? b.paths.stairs.find((s) => inside(s.home, u))?.home : undefined
  if (u.lift && !room) return
  const field = u.s.stats.Fieldcraft,
    mode = b.mode(u),
    cautious = u.trait === 'Cautious'
  const here = distance(u, b.center)
  const reach = mode === 'Hold' ? 5 : Math.min(16, 6 + field * 0.48 + experience(u) * 2)
  const mates = b.units.filter((v) => v !== u && v.side === u.side && !v.down && !v.reserve)
  const contacts = [
    primary,
    ...u.mind.contacts
      .filter((c) => c !== primary && certainty(c, b.time) > 0.36)
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 3),
  ]
  const threats = contacts.map((c) => {
    const future = projected(c, 1.25, b)
    return {
      c,
      weight: certainty(c, b.time),
      future: distance(future, c) > 0.6 && clear(b.boxes, c, future, 1.8) ? future : undefined,
    }
  })
  const old = u.mind.sectors.filter((s) => !contacts.some((c) => distance(c, s) < 8))
  const options: Shelter[] = []
  for (const box of b.boxes) {
    if (!!box.upper !== !!u.lift || box.part === 'deck' || box.part === 'lintel' || box.part === 'door')
      continue
    const mid = box.x + box.w * 0.5,
      cy = box.y + box.d * 0.5
    if (distance(u, { x: mid, y: cy }) > reach + Math.max(box.w, box.d)) continue
    const x = primary.x > mid ? box.x - 0.82 : box.x + box.w + 0.82
    const y = primary.y > cy ? box.y - 0.82 : box.y + box.d + 0.82
    const points: Point[] = [
      { x, y: box.y + 0.18 },
      { x, y: box.y + box.d - 0.18 },
      { x, y: cy },
      { x: box.x + 0.18, y },
      { x: box.x + box.w - 0.18, y },
      { x: mid, y },
    ]
    for (const p of points) {
      if (room) {
        if (!inside(room, p, 0.8)) continue
        p.lift = u.lift
      }
      if (distance(u, p) > reach || p.x < 1 || p.x > 99 || p.y < 1 || p.y > 69) continue
      const forward = distance(p, b.center) - here
      if (!hurt && mode === 'Advance' && forward > -0.6) continue
      if (!hurt && !b.plan.elimination && here < radius && distance(p, b.center) > radius) continue
      if (
        clear([box], p, { ...primary, lift: p.lift }, 0.59) ||
        !clear(b.boxes, p, p, 0, 0.39) ||
        sight(b.boxes, b.terrain, p, primary, 0.73, 1.45)
      )
        continue
      if (mates.some((m) => distance(m, p) < 1.45 || (m.cover && distance(m.cover, p) < 1.85))) continue
      const path = route(b, u, p, reach)
      if (!path) continue
      const { via, length } = path
      const hidden = !sight(b.boxes, b.terrain, p, primary, 1.66, 1.4)
      const weakness =
        (box.kind === 'wood' ? 1.4 : box.kind === 'tree' ? 1.1 : 0) +
        ((integrityAt(box, p) ?? Infinity) < 1 ? 2 : 0)
      let exposed = 0,
        protectedFrom = 0,
        changing = false
      for (const { c, weight, future } of threats) {
        if (sight(b.boxes, b.terrain, p, c, 0.73, 1.45)) exposed += weight
        else if (future && sight(b.boxes, b.terrain, p, future, 0.73, 1.45)) {
          exposed += weight * 0.65
          changing = true
        } else protectedFrom++
      }
      // Probe the actual path at equal distance intervals. Old, anonymous
      // warnings can discourage a crossing but never count as confirmed threats.
      let exposure = 0,
        warning = 0
      const first = via ? distance(u, via) : length
      const samples = length > 6 ? 5 : 3
      for (let i = 0; i < samples; i++) {
        const d = (length * (i + 0.5)) / samples
        const q =
          via && d > first
            ? along(via, p, (d - first) / (length - first))
            : along(u, via ?? p, d / Math.max(first, 0.001))
        let seen = 0
        for (const t of threats) {
          if (t.weight <= seen) continue
          if (sight(b.boxes, b.terrain, q, t.c, 1.35, 1.45)) seen = t.weight
          else if (t.future && sight(b.boxes, b.terrain, q, t.future, 1.35, 1.45))
            seen = Math.max(seen, t.weight * 0.65)
        }
        exposure += seen / samples
        for (const s of old) if (distance(q, s) < 12) warning += relevance(s, b.time) / samples
      }
      const isolated =
        u.trait === 'Protective' &&
        mates.some((m) => distance(m, u) < 12) &&
        !mates.some((m) => distance(m, p) < 9)
      const factors = {
        ...(b.environment ? { Vegetation: -b.environment.density(p) * 1.8 } : {}),
        Distance: length * (hurt ? 0.86 : 0.46),
        'Fragile cover': weakness,
        'Earlier sightings': Math.min(2, warning) * 1.4,
        'Route exposure':
          exposure * length * (0.08 + field * 0.012 + (cautious ? 0.26 : 0) + u.fatigue * 0.0015),
        'Unblocked contacts': exposed * (1.5 + field * 0.12),
        'Distance from teammates': isolated ? 2 : 0,
        [hurt || cautious ? 'Concealment' : 'Limited view']: hidden ? (hurt || cautious ? -2.5 : 4) : 0,
        'Objective distance':
          forward * (hurt ? 0.03 : mode === 'Hold' ? 0.08 : u.trait === 'Assertive' ? 0.76 : 0.41),
      }
      const cost = Object.values(factors).reduce((n, v) => n + v, 0)
      options.push({
        box,
        point: p,
        via,
        length,
        kind: names[box.kind],
        cost,
        factors,
        exposure,
        protectedFrom,
        threats: threats.length,
        changing,
        weak: weakness > 0,
      })
    }
  }
  options.sort((a, b) => a.cost - b.cost)
  // Keep distinct stops for comparison, without references to mutable terrain.
  const choices: RouteOption[] = []
  for (const { box, ...option } of options) {
    if (choices.every((o) => distance(o.point, option.point) > 1.25)) choices.push(option)
    if (choices.length >= 3) break
  }
  u.mind.coverReview = {
    origin: { x: u.x, y: u.y, ...(u.lift ? { lift: u.lift } : {}) },
    at: b.time,
    choices,
    accepted: false,
  }
  return options[0]
}
