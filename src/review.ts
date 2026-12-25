import { flareEvent } from './flare'
import { adjustedPace, paceTicks } from './spacing'
import { weatherEvent } from './weather'
import type { Battle, Unit, TerrainEvent } from './sim'

const terrainStops = ['door', 'floor change', 'smoke'] as const satisfies readonly TerrainEvent[]
export function terrainStop(stop: Stop): stop is TerrainEvent {
  return terrainStops.some((s) => s === stop)
}
export function terrainActor(b: Battle, stop: TerrainEvent) {
  // Only scan this tick. Event labels are display text and can change.
  for (let i = b.events.length - 1; i >= 0 && b.events[i].time === b.time; i--) {
    const event = b.events[i]
    if (event.terrain === stop) return b.units.find((u) => u.s.id === event.subject)
  }
}

// Grouped for the menu that chooses what to pause on.
export const stopGroups = {
  Command: [
    'decision',
    'judgment',
    'command',
    'formation',
    'rally',
    'repeat',
    'radio',
    'request',
    'support',
    'assist',
    'handoff',
  ],
  Movement: [
    'bound',
    'pace change',
    'cover',
    'cover lost',
    'wait for fire',
    'duck back',
    'perimeter',
    'door',
    'floor change',
  ],
  Contact: ['sighting', 'sound', 'report', 'glance', 'peek'],
  Fire: ['shot', 'held shot', 'firing peek', 'under fire', 'reload', 'malfunction'],
  Field: ['flare', 'smoke', 'weather change', 'breach', 'collapse'],
  Medical: ['wound', 'aid', 'casualty', 'rescue', 'pressure', 'stabilization', 'evacuation'],
  People: ['reaction', 'interaction', 'bond', 'lesson', 'reminder', 'memory', 'habit'],
} as const
export type Stop = (typeof stopGroups)[keyof typeof stopGroups][number]
export const stops: Stop[] = Object.values(stopGroups).flat()
export const medicalStops: Stop[] = ['casualty', 'rescue', 'pressure', 'stabilization', 'evacuation']
export function careEvent(b: Battle, stop: Stop) {
  return b.units.find((v) =>
    stop === 'casualty'
      ? v.fell === b.time && v.down && !v.human.surrendered
      : stop === 'pressure'
        ? v.pressureAt === b.time
        : stop === 'stabilization'
          ? v.treatedAt === b.time
          : stop === 'rescue'
            ? !!v.drag?.rescue && v.drag.linkedAt === b.time
            : (!v.drag?.rescue && v.drag?.linkedAt === b.time) || v.evacuatedAt === b.time,
  )
}
// A new assignment only counts as a perimeter if a second guard is
// responsible for a different approach to this same objective.
export function perimeterEvent(b: Battle, side: number) {
  const guards = b.units.filter(
    (v) => v.side === side && !v.down && !v.reserve && v.mind.perimeter?.center === b.center,
  )
  return guards.find(
    (v) =>
      v.mind.perimeter?.since === b.time &&
      guards.some((other) => other.mind.perimeter!.lane !== v.mind.perimeter!.lane),
  )
}
export function heldShot(b: Battle) {
  return b.units.find((v) => !v.down && v.mind.firePause?.since === b.time && v.target)
}

export function paceChange(b: Battle) {
  return b.units.find((u) => adjustedPace(b, u)?.startTick === b.tick - paceTicks)
}

export function duckBackEvent(b: Battle) {
  return b.units.find((u) => !u.down && u.state === 'Ducking back' && u.mind.duckBack?.since === b.time)
}

export function crossingEvent(b: Battle, stop: 'wait for fire' | 'cover lost') {
  return b.units.find((u) => {
    const move = u.mind.team.crossing
    return !u.down && !u.aid && move?.at === b.time && move.kind.toLowerCase() === stop
  })
}

export function firingPeekEvent(b: Battle) {
  return b.units.find(
    (u) =>
      !u.down && !u.aid && u.mind.firingPeek?.since === b.time && u.cover === u.mind.firingPeek.home,
  )
}

export function underFireEvent(b: Battle) {
  return b.units.find((u) => !u.down && u.mind.firePressure?.decided === b.time)
}

export function fieldEvent(stop: Stop) {
  return (
    stop === 'held shot' ||
    stop === 'pace change' ||
    stop === 'duck back' ||
    stop === 'under fire' ||
    stop === 'firing peek' ||
    stop === 'wait for fire' ||
    stop === 'cover lost' ||
    stop === 'perimeter' ||
    stop === 'weather change' ||
    stop === 'flare' ||
    terrainStop(stop) ||
    medicalStops.includes(stop) ||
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
  if (terrainStop(stop)) return !!terrainActor(b, stop)
  switch (stop) {
    case 'casualty':
    case 'rescue':
    case 'pressure':
    case 'stabilization':
    case 'evacuation':
      return !!careEvent(b, stop)
    case 'command':
      return b.handovers.some(
        (h) => h.side === u.side && (h.at === b.time || h.candidates.some((c) => c.received === b.time)),
      )
    case 'held shot':
      return !!heldShot(b)
    case 'wait for fire':
    case 'cover lost':
      return !!crossingEvent(b, stop)
    case 'firing peek':
      return !!firingPeekEvent(b)
    case 'under fire':
      return !!underFireEvent(b)
    case 'duck back':
      return !!duckBackEvent(b)
    case 'pace change':
      return !!paceChange(b)
    case 'glance':
      return b.revision >= 42 && !u.down && m.glanceAt === b.time
    case 'perimeter':
      return !!perimeterEvent(b, u.side)
    case 'rally':
      return (
        u.squad.lastRally === b.time || u.human.rally?.at === b.time || u.human.steadied?.at === b.time
      )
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
    case 'flare':
      return !!b.environment?.flare && !!flareEvent(b.environment.flare, b.time)
    case 'weather change':
      return !!b.environment && !!weatherEvent(b.environment.conditions, b.time)
    case 'sound':
      return m.heard[0]?.time === b.time
    case 'sighting':
      return m.contacts.some((c) => c.recognizedAt === b.time)
    case 'peek':
      return m.journal.some(
        (e) =>
          e.time === b.time && (e.title === 'Looking over cover' || e.title === 'Looking around cover'),
      )
    case 'report':
      return m.contacts.some((c) => c.trail.some((e) => e.time === b.time && e.source !== 'Sight'))
    case 'memory':
    case 'habit':
      return (
        !!u.impressions &&
        !!u.social?.events.some(
          (e) => e.time === b.time && e.kind === (stop === 'memory' ? 'Remembered' : 'Field habit'),
        )
      )
    case 'reminder':
      return !!u.reflection?.events.some((e) => e.time === b.time)
    case 'lesson':
      return !!u.study?.events.some((e) => e.time === b.time)
    case 'bond':
      return !!u.social?.events.some(
        (e) =>
          e.time === b.time &&
          ['Buddy check', 'Short calls', 'Friction', 'Familiar voice', 'Returned favour'].includes(
            e.kind,
          ),
      )
    case 'interaction':
      return u.social?.events.at(-1)?.time === b.time
    case 'reaction':
      return u.human.response?.at === b.time || u.human.concern?.at === b.time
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
