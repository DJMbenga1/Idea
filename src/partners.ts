import { confidenceIn } from './social'
import type { Battle, Unit } from './sim'

// Resolve service numbers against the current reconstruction. Units are
// replaced on rewind, but the people in the two monitors should not switch.
export function teammates(b: Battle, u: Unit) {
  return b.units.filter((v) => v.side === u.side && v.s.id !== u.s.id && v.convoyIndex == null)
}

export function partnerFor(b: Battle, u: Unit, preferred?: number) {
  if (u.convoyIndex != null) return
  const roster = teammates(b, u).filter((v) => !v.reserve && v.evacuatedAt == null)
  const choices = [preferred, u.s.partner, u.social?.events.at(-1)?.peer, u.squad.commander]
  for (const id of choices) {
    const match = roster.find((v) => v.s.id === id)
    if (match) return match
  }
  return roster.sort(
    (a, v) => Number(a.down) - Number(v.down) || confidenceIn(u, v.s.id) - confidenceIn(u, a.s.id),
  )[0]
}
export function pairedAngles(u: Unit, reverse = false) {
  return { yaw: (reverse ? 144 : 36) - (u.face * 180) / Math.PI, tilt: 23 }
}
