// One person's experience of a specific colleague. Only this compact state
// travels in a battle plan. Conversation transcripts stay with the company.
import { date, type Soldier } from './model'
export const routines = ['Short calls', 'Buddy check', 'Friction'] as const
export type Routine = (typeof routines)[number]
export type Link = {
  proof: number
  plan?: { kind: Routine; day: number; left: number }
}
export const linkText = {
  'Short calls': 'Recognises his radio calls 35% sooner.',
  'Buddy check': 'Looks for distress sooner. Checking on him costs a short firing pause.',
  Friction: 'Takes an extra 0.35 s to act on his radio calls.',
  'Familiar voice': 'Recognises his radio calls 12% sooner.',
}
export function routine(kind: Routine, day: number) {
  return { kind, day, left: kind === 'Friction' ? 2 : 3 }
}
export function linkLabel(link?: Link) {
  return link?.plan?.kind ?? (link?.proof === 3 ? 'Familiar voice' : undefined)
}
export function radioLink(link?: Link) {
  const kind = link?.plan?.kind
  if (kind === 'Short calls' || kind === 'Friction') return kind
  if (link?.proof === 3) return 'Familiar voice'
}
export function originOf(link: Link) {
  return link.plan ? (link.plan.day ? date(link.plan.day) : 'Playground') : 'Earned in the field'
}
export function strain(a: Soldier, b: Soldier) {
  return a.history?.resentment[b.id] ?? 0
}
