import { clamp, seasoned } from './model'
import { distance, storey, type Point } from './arena'
import type { Contact, Source } from './perception'
import type { Battle, Unit } from './sim'

// An absent height means the floor is unknown. A reported ground-floor
// sighting has an explicit zero so it cannot absorb a 2F sighting.
export function fix(b: Battle, p: Point): Point {
  return b.revision >= 18 && p.lift != null ? { x: p.x, y: p.y, lift: p.lift } : { x: p.x, y: p.y }
}
export function sameLevel(a: Point, b: Point) {
  return a.lift == null || b.lift == null || a.lift > storey / 2 === b.lift > storey / 2
}
export const levelLabel = (p: Point) => (p.lift == null ? '' : p.lift > storey / 2 ? ' · 2F' : ' · G')

// Snapshots belong to the observer. There are no references to other actors.
export type Observation = Point & {
  number: number
  time: number
  observed: number
  source: Source
  label: string
  precision: number
  confidence: number
}
export type Closed = {
  number: number
  reason: 'Cleared' | 'Expired' | 'Saw fall'
  at: number
  trail: Observation[]
  point: Point
}
export const certainty = (c: Contact, now: number) =>
  c.visible ? 1 : c.strength * clamp((c.expires - now) / (c.expires - c.at), 0, 1)
export const spread = (c: Contact, now: number) =>
  c.visible ? 0 : Math.min(18, c.precision + Math.max(0, now - c.at) * 1.45)
export function stamp(b: Battle, c: Contact, label: string, source = c.source, observed = c.at) {
  c.trail.unshift({
    number: c.number,
    time: b.time,
    observed,
    source,
    label,
    ...fix(b, c),
    precision: spread(c, b.time),
    confidence: certainty(c, b.time),
  })
  if (c.trail.length > 10) c.trail.pop()
}
export function closeTrack(b: Battle, u: Unit, c: Contact, reason: Closed['reason']) {
  const archive = u.mind.archive
  archive.unshift({ number: c.number, reason, at: b.time, trail: c.trail, point: fix(b, c) })
  if (archive.length > 10) archive.pop()
}

// A late message must not resurrect an area the recipient has since checked.
export function superseded(u: Unit, p: Point, observed: number) {
  return u.mind.archive.some(
    (a) =>
      a.reason !== 'Expired' && observed <= a.at && sameLevel(a.point, p) && distance(p, a.point) < 3,
  )
}

// Only geometric agreement can link an anonymous clue. Prefer the closest
// compatible estimate over array order. Separate visual identities stay separate.
export function nearest(list: Contact[], p: Point, at: number, radius: number, anonymous = false) {
  let best: Contact | undefined,
    smallest = Infinity
  for (const c of list) {
    if ((anonymous && c.id != null) || c.expires < at || !sameLevel(c, p)) continue
    const d = distance(c, p)
    const age = Math.max(0, at - c.at)
    const gate = Math.max(3, Math.min(10, Math.max(radius, c.precision) + Math.min(3, age * 0.8)))
    if (d < gate && d < smallest) {
      best = c
      smallest = d
    }
  }
  return best
}

export function corroborate(
  b: Battle,
  c: Contact,
  p: Point,
  source: 'Sound' | 'Radio',
  at: number,
  cue: string,
  radius: number,
  strength: number,
  life: number,
) {
  // A weaker clue can support a sighting without replacing the last visual fix.
  if (
    c.visible ||
    at < c.at ||
    c.trail.some((e) => e.source === source && e.label === cue && at - e.observed < 0.8)
  )
    return false
  // Nobody argues him out of what he saw himself a moment ago.
  if (
    seasoned(b) &&
    source === 'Radio' &&
    c.source === 'Sight' &&
    c.lastLost != null &&
    at - c.lastLost < 10
  )
    return false
  const age = at - c.at
  const independent = source !== c.source
  if ((c.source === 'Sight' && age < 1.6) || (age < 0.8 && !independent)) return false
  const oldPrecision = spread(c, at)
  const oldStrength = certainty(c, at)
  const w = clamp(oldPrecision / (oldPrecision + radius), 0.15, 0.9)
  const gap = distance(c, p)
  c.x += (p.x - c.x) * w
  c.y += (p.y - c.y) * w
  if (b.revision >= 18 && source === 'Radio' && p.lift != null) c.lift = p.lift
  c.vx = c.vy = 0
  c.precision = Math.max(1.5, Math.min(oldPrecision, radius) * (independent ? 0.84 : 1) + gap * 0.22)
  c.strength = Math.min(0.88, Math.max(oldStrength, strength) + (independent ? 0.08 : 0))
  c.at = at
  c.expires = Math.max(c.expires, at + life)
  c.source = source
  c.cue = cue
  c.cued = true
  c.clearedSince = undefined
  stamp(b, c, cue, source, at)
  return true
}

// Temporary masking affects hearing only. Nearby loud shots and the listener's
// own weapon reduce sensitivity, particularly to footsteps, then fade.
export function masking(u: Unit, now: number) {
  return clamp((u.mind.noiseUntil - now) / 1.6, 0, 1)
}
export function footRange(u: Unit, now: number, standing = true) {
  return Math.max(
    0,
    (standing ? 6 : 2) +
      u.s.stats.Awareness * 0.34 -
      u.stress * 0.05 -
      (u.moving ? 3 : 0) +
      (u.trait === 'Watchful' ? 2 : 0) -
      masking(u, now) * 8 -
      (u.mind.headTurn != null && u.target ? (u.trait === 'Watchful' ? 1.5 : 3) : 0),
  )
}
