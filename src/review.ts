import type { Battle, Unit } from './sim'

export const stops = [
  'decision',
  'formation',
  'command',
  'rally',
  'repeat',
  'sighting',
  'report',
  'radio',
  'request',
  'support',
  'bound',
  'assist',
  'handoff',
  'shot',
  'breach',
  'collapse',
  'malfunction',
  'reload',
  'cover',
  'peek',
  'judgment',
  'reaction',
  'wound',
  'aid',
  'evacuation',
] as const
export type Stop = (typeof stops)[number]
export function fieldEvent(stop: Stop) {
  return (
    stop === 'evacuation' ||
    stop === 'collapse' ||
    stop === 'breach' ||
    stop === 'malfunction' ||
    stop === 'reload'
  )
}

export function weaponStop(b: Battle, stop: 'reload' | 'malfunction') {
  if (b.weaponEvents.at(-1)?.tick !== b.tick) return
  return b.weaponEvents.find(
    (e) =>
      e.tick === b.tick &&
      (stop === 'reload' ? e.kind === 'Reload' : e.kind === 'Misfire' || e.kind === 'Feed jam'),
  )
}

// Inspect the just-completed tick without consuming random numbers or
// changing the selected soldier's plans or observations.
export function occurred(b: Battle, u: Unit, stop: Stop) {
  const m = u.mind
  switch (stop) {
    case 'evacuation':
      return b.units.some((v) => v.drag?.linkedAt === b.time || v.evacuatedAt === b.time)
    case 'command':
      return b.handovers.some(
        (h) => h.side === u.side && (h.at === b.time || h.candidates.some((c) => c.received === b.time)),
      )
    case 'rally':
      return u.squad.lastRally === b.time
    case 'repeat':
      return u.squad.lastRepeat === b.time
    case 'formation':
      return u.squad.lastChange === b.time
    case 'radio':
      return m.team.lastRadio === b.time
    case 'request':
      return m.team.lastRequest === b.time
    case 'assist':
      return m.team.lastGuard === b.time
    case 'handoff':
      return m.team.lastReturn === b.time
    case 'support':
      return m.team.lastOffer === b.time
    case 'bound':
      return m.team.lastMove === b.time
    case 'reload':
    case 'malfunction':
      return !!weaponStop(b, stop)
    case 'collapse':
      return b.collapses.at(-1)?.tick === b.tick
    case 'breach':
      return b.rubble.at(-1)?.tick === b.tick
    case 'shot':
      return u.lastShot === b.time
    case 'wound':
      return u.woundTime === b.time
    case 'cover':
      return m.coverReview?.at === b.time && m.coverReview.accepted
    case 'sighting':
      return m.contacts.some((c) => c.recognizedAt === b.time)
    case 'peek':
      return m.journal.some((e) => e.time === b.time && e.title === 'Looking over cover')
    case 'report':
      return m.contacts.some((c) => c.trail.some((e) => e.time === b.time && e.source !== 'Sight'))
    case 'reaction':
      return u.human.response?.at === b.time
    case 'judgment':
      return m.journal.some(
        (e) => e.time === b.time && e.kind === 'Judgment' && e.title !== 'Reassessed',
      )
    case 'aid':
      return m.journal.some(
        (e) => e.time === b.time && e.kind === 'Decision' && /^(Treat |Reach |Dress own)/.test(e.title),
      )
    case 'decision':
      return m.journal.some((e) => e.time === b.time && e.kind === 'Decision')
  }
}
