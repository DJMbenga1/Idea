import { original } from './bounds'
import { visibleFraction } from './environment'
import { sameLevel } from './evidence'
import { clear, distance, inside, sight, type Point } from './arena'
import { eyeHeight, gaze } from './body'
import { clamp } from './model'
import { experience, note } from './psychology'
import type { Contact } from './perception'
import type { Battle, Unit } from './sim'

// An area can stay worth checking long after a track has expired. It has no
// actor ID and never becomes an aim point or a live sensor.
export type Sector = Point & { at: number; until: number; reports: number; clearSince?: number }
export function relevance(c: Sector, now: number) {
  return clamp((c.until - now) / (c.until - c.at), 0, 1) * Math.min(1, 0.48 + 0.18 * c.reports)
}
export function projected(c: Contact, seconds: number, b?: Battle): Point {
  // Extend *observed* motion briefly. Never read a hidden actor's heading.
  const t = clamp(seconds, 0, 1.25)
  const bounds = b?.bounds ?? original
  const p: Point = {
    x: clamp(c.x + c.vx * t, bounds.left + 1, bounds.right - 1),
    y: clamp(c.y + c.vy * t, bounds.top + 1, bounds.bottom - 1),
  }
  if (b && b.revision >= 18 && c.lift != null) {
    p.lift = c.lift
    if (c.lift && !b.paths.stairs.some((s) => inside(s.home, c) && inside(s.home, p)))
      return { x: c.x, y: c.y, lift: c.lift }
  }
  return p
}
export function rememberArea(b: Battle, u: Unit, c: Contact) {
  const m = u.mind
  const p = projected(c, 0.8, b)
  const match = m.sectors.find((s) => sameLevel(p, s) && distance(p, s) < 8)
  const duration =
    19 + u.s.stats.Awareness * 0.53 + experience(u) * 12 + (u.trait === 'Methodical' ? 8 : 0)
  if (match) {
    if (b.time - match.at > 1) match.reports = Math.min(4, match.reports + 1)
    match.at = b.time
    match.until = b.time + duration + match.reports * 1.6
    match.clearSince = undefined
    match.x = 0.65 * match.x + 0.35 * p.x
    match.y = 0.65 * match.y + 0.35 * p.y
  } else {
    // Round the area to a coarse patch. Exact positions live in the short-term track.
    const room = p.lift && b.paths.stairs.find((s) => inside(s.home, p))?.home
    m.sectors.push({
      ...(p.lift != null ? { lift: p.lift } : {}),
      x: clamp(
        Math.round(p.x / 5) * 5,
        room ? room.x + 0.5 : b.bounds.left + 2,
        room ? room.x + room.w - 0.5 : b.bounds.right - 2,
      ),
      y: clamp(
        Math.round(p.y / 5) * 5,
        room ? room.y + 0.5 : b.bounds.top + 2,
        room ? room.y + room.d - 0.5 : b.bounds.bottom - 2,
      ),
      at: b.time,
      until: b.time + duration,
      reports: 1,
    })
  }
  m.sectors.sort((a, c) => relevance(c, b.time) - relevance(a, b.time))
  if (m.sectors.length > 5) m.sectors.pop()
}

export function updateAreas(b: Battle, u: Unit, range: number) {
  const m = u.mind
  m.sectors = m.sectors.filter((s) => {
    if (s.until <= b.time) return false
    if (m.contacts.some((c) => sameLevel(c, s) && distance(c, s) < 8)) {
      s.clearSince = undefined
      return true
    }
    if (distance(u, s) < 3 && sameLevel({ x: u.x, y: u.y, lift: u.lift ?? 0 }, s)) return false
    const angle = Math.atan2(s.y - u.y, s.x - u.x)
    const dx = Math.sin(angle) * 4,
      dy = Math.cos(angle) * 4
    const checked =
      distance(u, s) < range * 0.72 * visibleFraction(b, u, s, eyeHeight(u, b.time), 0.6) &&
      Math.cos(angle - gaze(u)) > 0.86 &&
      [-1, 0, 1].every((i) =>
        sight(
          b.boxes,
          b.terrain,
          u,
          { x: s.x + dx * i, y: s.y - dy * i, lift: s.lift },
          eyeHeight(u, b.time),
          0.6,
        ),
      )
    if (!checked) s.clearSince = undefined
    else if (s.clearSince == null) s.clearSince = b.time
    else if (b.time - s.clearSince > 1.15) {
      note(b, u, 'Sight', 'Area checked', 'A second look found no movement. Dropping the old warning.')
      return false
    }
    return true
  })
  if (m.recheck && (!m.sectors.includes(m.recheck) || m.contacts.length || m.checkUntil <= b.time))
    m.recheck = undefined
  if (m.contacts.length || !m.sectors.length || b.time < m.nextCheck || u.pinned || u.aid) return
  m.nextCheck = b.time + (u.trait === 'Watchful' ? 2 : u.trait === 'Assertive' ? 5 : 3.3)
  const point = m.sectors.find(
    (s) =>
      relevance(s, b.time) > 0.1 &&
      distance(u, s) < range &&
      Math.cos(Math.atan2(s.y - u.y, s.x - u.x) - gaze(u)) > -0.38,
  )
  if (!point) return
  m.recheck = point
  m.checkUntil = b.time + (u.trait === 'Watchful' ? 1.6 : 1)
  note(
    b,
    u,
    'Action',
    'Rechecking ground',
    'Looking back at a sector last active ' +
      (b.time - point.at).toFixed(1) +
      's ago. No confirmed target.',
  )
}

export function searchPoint(b: Battle, u: Unit, c: Contact) {
  const estimate = projected(c, b.time - c.at + 0.32, b)
  return clear(b.boxes, c, estimate, 1.8) ? estimate : c
}
