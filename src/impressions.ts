// A battle sees only the experiences the individual brought into the field.
// The rest of the service file stays at base, including private attributes.
import { date, type Soldier } from './model'
import type { Unit } from './sim'

export const memories = {
  'Kept cover': {
    context: 'Cover',
    duration: 4,
    impact: 7,
    thought: 'I can count on him to stay with me.',
    effect: 'Favours this teammate for cover and moves more readily under his protection.',
  },
  'Lost cover': {
    context: 'Cover',
    duration: 4,
    impact: -11,
    thought: 'Last time I moved, his cover stopped.',
    effect: 'Seeks a different partner and hesitates under his cover.',
  },
  'Friendly fire': {
    context: 'Cover',
    duration: 6,
    impact: -14,
    thought: 'I remember where that round came from.',
    effect: 'Strongly avoids relying on his cover.',
  },
  'Verified call': {
    context: 'Radio',
    duration: 3,
    impact: 7,
    thought: 'He spotted something I missed.',
    effect: 'Checks this voice’s reports sooner. Still needs his own sighting.',
  },
  Lifesaver: {
    context: 'Rescue',
    duration: 6,
    impact: 8,
    thought: 'He got me through it. I owe him.',
    effect: 'Offers him cover more readily and will travel up to two metres farther to help.',
  },
  'Steady voice': {
    context: 'Nerves',
    duration: 4,
    impact: 4,
    thought: 'I know that voice. I can breathe again.',
    effect: 'Responds more strongly to reassurance from this teammate.',
  },
  'Shared panic': {
    context: 'Nerves',
    duration: 3,
    impact: 6,
    thought: 'When he broke, I nearly went with him.',
    effect: 'Feels more fear if this teammate panics again.',
  },
  'Witnessed loss': {
    context: 'Loss',
    duration: 3,
    impact: 9,
    thought: 'Every time someone falls I’m back there.',
    effect: 'The first teammate he sees fall brings the loss back.',
  },
} as const
export type MemoryKind = keyof typeof memories
export type Recollection = {
  kind: MemoryKind
  peer: number
  name: string
  day: number
  operation: string
  left: number
  discussed?: boolean
}
export const habits = {
  'Checks reports': {
    evidence: 'Verified a radio call by sight',
    effect: 'Pauses to verify reports. Slower to move on an uncertain contact.',
  },
  'Moves in bounds': {
    evidence: 'Completed a cover exchange',
    effect: 'Moves early under covering fire. Holds back without it.',
  },
  'Finds shelter': {
    evidence: 'Was wounded or broke under pressure',
    effect: 'Prefers shelter on contact. Gives up some momentum.',
  },
  'Looks after others': {
    evidence: 'Gave aid, evacuated or steadied a teammate',
    effect: 'Notices distress sooner. Slows down to check requests for cover.',
  },
  'Takes the lead': {
    evidence: 'Held the objective for at least three seconds without breaking',
    effect: 'Advances decisively when calm, giving less weight to shelter.',
  },
} as const
export type Habit = keyof typeof habits
export const habitNames = Object.keys(habits) as Habit[]
export const memoryNames = Object.keys(memories) as MemoryKind[]
export const adverse = (m: Recollection) =>
  ['Friendly fire', 'Lost cover', 'Shared panic', 'Witnessed loss'].includes(m.kind)
export const origin = (m: Recollection) => (m.day ? m.operation + ' · ' + date(m.day) : 'Playground')
export const contextOf = (m: Recollection) => memories[m.kind].context
export const strength = (m?: Recollection) => {
  if (!m) return 0
  const { impact, duration } = memories[m.kind]
  return Math.round(impact * (0.5 + (0.5 * m.left) / duration) * (m.discussed ? 0.5 : 1))
}
export function impressions(s: Soldier) {
  return {
    habit: s.habit,
    memories: s.recollections ?? [],
    recalled: new Set<Recollection>(),
    applied: false,
  }
}
export type Impressions = ReturnType<typeof impressions>
export function memoryOf(u: Unit, id: number, context: ReturnType<typeof contextOf>) {
  return u.impressions?.memories.find((m) => m.peer === id && contextOf(m) === context)
}
export function coverMemory(u: Unit, id: number, asking: boolean) {
  const cover = memoryOf(u, id, 'Cover')
  if (!asking && (!cover || !adverse(cover))) return memoryOf(u, id, 'Rescue') ?? cover
  return cover
}
export function preference(
  habit: Habit,
  action: string,
  radio: boolean,
  supported: boolean,
  request: boolean,
) {
  const move = action === 'Advance',
    hide = action === 'Seek cover' || action === 'Use cover'
  switch (habit) {
    case 'Checks reports':
      return radio ? (action === 'Check contact' ? 9 : move ? -4 : 0) : 0
    case 'Moves in bounds':
      return move ? (supported ? 9 : -4) : 0
    case 'Finds shelter':
      return hide ? 9 : move ? -5 : 0
    case 'Looks after others':
      return request ? (action === 'Check request' ? 12 : move ? -7 : 0) : 0
    case 'Takes the lead':
      return move ? 7 : hide ? -4 : 0
  }
}
