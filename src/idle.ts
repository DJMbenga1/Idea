import { leaving } from './withdrawal'
import { distance, type Point } from './arena'
import { roll } from './instinct'
import { seasoned } from './model'
import type { Battle, Unit } from './sim'

// Where a man lets his eyes go when nothing has his attention. One choice for
// each look, from his own habits and what he has seen lately, never from a
// clock and never from where the enemy really is.
export type Look = {
  kind: 'Front' | 'Sector' | 'Wide' | 'Mate' | 'Back'
  offset: number
  at?: Point
  seconds: number
}
export function nextLook(b: Battle, u: Unit): Look {
  const m = u.mind,
    now = b.time
  const r = (k: number) => roll(b, u, m.scanStep * 16 + k)
  const hand = u.slot % 2 ? -1 : 1
  m.lastBack ??= now - 12 * roll(b, u, 77)
  const near = [...m.mates.values()].filter(
    (p) => now - p.at < 25 && distance(u, p) < 18 && distance(u, p) > 1.2,
  )
  const way = u.moving ? Math.atan2(u.velocity.y, u.velocity.x) : u.side ? Math.PI : 0
  // With somebody behind him the rear is watched. The last man has to turn.
  const last = !near.some((p) => Math.cos(Math.atan2(p.y - u.y, p.x - u.x) - way) < -0.4)
  const quiet = now - m.lastBack
  const wary =
    u.trait === 'Watchful' ? 1.4 : u.trait === 'Cautious' ? 1.2 : u.trait === 'Assertive' ? 0.6 : 1
  const old = m.idle?.kind
  const weights: [Look['kind'], number][] = [
    ['Front', old === 'Front' ? 3 : 5],
    ['Sector', 3.4],
    ['Wide', old === 'Wide' ? 0.3 : 1.3 * wary],
    ['Mate', !near.length || old === 'Mate' ? 0 : u.moving ? 0.7 : 1.3],
    ['Back', quiet < 9 ? 0 : (last ? 2.2 : 0.35) * wary * Math.min(2.5, quiet / 14)],
  ]
  let pick = r(1) * weights.reduce((sum, [, w]) => sum + w, 0)
  const kind = weights.find(([, w]) => (pick -= w) <= 0)?.[0] ?? 'Front'
  const a = r(2),
    c = r(3)
  if (kind === 'Mate') {
    const { x, y } = near[Math.floor(a * near.length)]
    return { kind, offset: 0, at: { x, y }, seconds: 0.5 + c * 0.7 }
  }
  if (kind === 'Back') {
    m.lastBack = now
    return { kind, offset: (c < 0.5 ? 1 : -1) * (2.1 + a * 0.75), seconds: 0.8 + r(4) * 0.9 }
  }
  if (kind === 'Wide')
    return { kind, offset: (c < 0.35 ? -hand : hand) * (0.95 + a * 0.75), seconds: 0.9 + r(4) * 1.4 }
  if (kind === 'Sector') return { kind, offset: hand * (0.15 + a * 0.75), seconds: 1.1 + c * c * 3.2 }
  return { kind, offset: (a + r(5) - 1) * 0.42, seconds: 1.3 + c * c * 4 }
}

export const engaged = (b: Battle, u: Unit) =>
  b.time > 0 &&
  (b.time - u.lastThreat < 5 || u.mind.contacts.some((c) => c.visible || b.time - c.at < 4))

// Nobody steps off on the same foot. The leader gets up, the men beside him
// follow, and the far end of the line notices last.
export function setOff(b: Battle, u: Unit) {
  if (!seasoned(b)) return
  const lead = b.commander(u.side)
  const far = lead ? Math.min(20, distance(u, lead)) : 0
  const r = roll(b, u, 7000 + Math.round(b.time * 4))
  const wait = lead === u ? 0.3 + r * 0.7 : 0.7 + far * 0.05 + r * 1.9
  u.mind.setOff = b.time + wait * (u.trait === 'Assertive' ? 0.75 : 1)
}
export const waitsToGo = (b: Battle, u: Unit) =>
  b.time < u.mind.setOff && !u.escape && !u.aid && !u.drag && !engaged(b, u) && !leaving(b, u)

// It has gone quiet. A part-used magazine goes back in the pouch and a full
// one goes in, one man of a pair at a time.
export function tidiesUp(b: Battle, u: Unit) {
  const now = b.time,
    m = u.mind,
    held = u.inserted
  if (!seasoned(b) || !held?.capacity || !u.mag || !u.shots) return false
  if (u.reload || u.jam || u.aid || u.drag || u.pinned || u.stair || u.moving || m.throwing) return false
  if (leaving(b, u)) return false
  const wait = 5 + 6 * roll(b, u, Math.round(u.lastShot * 40)) + (u.trait === 'Assertive' ? 5 : 0)
  if (now - u.lastShot < wait || now - u.lastThreat < wait) return false
  if (m.contacts.some((c) => c.visible || now - c.at < 4)) return false
  const keep =
    u.trait === 'Assertive' ? 0.4 : u.trait === 'Methodical' || u.trait === 'Cautious' ? 0.75 : 0.6
  const best = Math.max(0, ...u.spares.map((v) => v.rounds))
  if (u.mag / held.capacity > keep || best < u.mag + 4) return false
  return !m.allies.some((a) => a.busy === 'reload' && distance(u, a) < 14)
}
