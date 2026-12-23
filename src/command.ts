import { takingRefuge } from './human'
import { clamp } from './model'
import { experience } from './psychology'
import type { Battle, Unit } from './sim'

type Candidate = {
  id: number
  leadership: number
  experience: number
  pressure: number
  score: number
  unavailable?: string
  received?: number
}

// Observer snapshots. Decisions never read the observer's record of who has
// heard a new leader, and later injuries cannot change the original ranking.
export interface Handover {
  side: Unit['side']
  at: number
  fallen: number
  next: number
  deputy?: number
  bypassed?: string
  candidates: Candidate[]
  ready: number
  issued?: number
}

function unavailable(b: Battle, u: Unit) {
  if (u.down) return 'Down'
  if (u.reserve) return 'In reserve'
  if (u.panickedUntil > b.time || (b.revision >= 39 && takingRefuge(u))) return 'Shaken'
  if (u.stunnedUntil > b.time) return 'Recovering from impact'
}

export function succession(b: Battle, fallen: Unit) {
  const side = fallen.side
  const roster = b.units.filter((v) => v.side === side)
  const active = roster.filter((v) => !v.down && !v.reserve && v !== fallen)
  if (!active.length) return
  if (b.plan.coordination?.[side] === 'Pairs')
    return active.sort((a, c) => c.s.stats.Leadership - a.s.stats.Leadership)[0]
  const named = roster.find((v) => v.s.id === b.plan.deputies?.[side] && v !== fallen)
  const candidates = active.map((v) => {
    const leadership = v.s.stats.Leadership
    const training = experience(v) * 2
    const pressure = v.stress * 0.04 + (v.panickedUntil > b.time ? 12 : 0)
    return {
      id: v.s.id,
      leadership,
      experience: training,
      pressure,
      score: leadership + training - pressure,
      unavailable: unavailable(b, v),
    }
  })
  // A shaken last survivor can still take over once they recover.
  candidates.sort((a, c) => Number(!!a.unavailable) - Number(!!c.unavailable) || c.score - a.score)
  const bypassed = named && unavailable(b, named)
  const prepared = named && !bypassed
  const winner = prepared ? candidates.find((v) => v.id === named.s.id)! : candidates[0]
  const next = active.find((v) => v.s.id === winner.id)!
  const pause = clamp(4.6 - winner.score * 0.15, 1, 6) * (prepared ? 0.6 : 1)
  const s = next.squad
  s.repeat = s.pending = s.order = undefined
  s.guide = undefined
  delete s.refusal
  s.commander = winner.id
  s.ready = s.nextCall = b.time + pause
  b.handovers.push({
    side,
    at: b.time,
    fallen: fallen.s.id,
    next: winner.id,
    deputy: named?.s.id,
    bypassed,
    candidates,
    ready: s.ready,
  })
  return next
}

export function recordDirection(b: Battle, u: Unit, from: number) {
  const h = b.handovers.findLast((v) => v.side === u.side)
  if (!h || h.next !== from) return
  if (u.s.id === from) h.issued ??= b.time
  const candidate = h.candidates.find((v) => v.id === u.s.id)
  if (candidate) candidate.received ??= b.time
}
