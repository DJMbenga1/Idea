import type { Facet } from './identity'
import type { Need } from './endeavours'
import type { Custom, Vow } from './lives'
import { note } from './psychology'
import type { Battle, Unit } from './sim'

export type Intentions = {
  need?: Need
  intensity?: number
  vow?: Vow & { name: string }
  custom?: { kind: Custom; day: number; via: string }
  stories?: { id: number; day: number; weight: number; via: string; name: string }[]
  hearsay?: { id: number; facet: Facet; high: boolean; via: string; name: string }[]
}
type Motive = 'Custom' | 'Word of mouth' | 'Preoccupation' | 'Personal vow'
function remember(b: Battle, u: Unit, kind: Motive, origin: number, detail: string, peer?: number) {
  const state = u.reflection
  if (!state || u.down || u.reserve || state.events.some((e) => e.kind === kind && e.peer === peer))
    return
  state.events.push({ kind, time: b.time, origin, detail, ...(peer == null ? {} : { peer }) })
  note(b, u, 'Judgment', kind, detail)
}
export function practice(b: Battle, u: Unit, kind: Custom, effect: string) {
  const habit = u.reflection?.intentions?.custom
  if (habit?.kind !== kind) return false
  remember(b, u, 'Custom', habit.day, kind + ' · ' + habit.via + '. ' + effect)
  return true
}
export function weighStory(b: Battle, u: Unit, id: number, base: number) {
  const tale = u.reflection?.intentions?.stories?.find((t) => t.id === id)
  if (!tale || u.social?.events.some((e) => e.kind === 'Report confirmed' && e.peer === id)) return base
  const weight = Math.max(-18, Math.min(18, base + tale.weight))
  remember(
    b,
    u,
    'Word of mouth',
    tale.day,
    tale.via +
      '. A story about ' +
      tale.name +
      ' changed search priority ' +
      base +
      ' → ' +
      weight +
      '. Still needs confirmation.',
    id,
  )
  return weight
}
const trades: Record<Need, string[]> = {
  Quiet: ['Seek cover', 'Use cover', 'Catch breath'],
  Company: ['Regroup', 'Watch teammate'],
  Mastery: ['Check contact', 'Recheck sector'],
  Purpose: ['Cover advance', 'Watch teammate', 'Guard objective', 'Check request'],
}
// Score only existing options. A need never creates a contact, a movement
// order or a teammate. The caller handles emergency and commitment gates.
export function personalWeights(
  u: Unit,
  title: string,
  factors: Record<string, number>,
  guard?: number,
) {
  const p = u.reflection?.intentions
  if (!p) return
  if (p.need && trades[p.need].includes(title))
    factors['Preoccupied · ' + p.need] = Math.round((p.intensity ?? 60) * 0.13)
  if (p.custom?.kind === 'Second bearing' && (title === 'Check contact' || title === 'Recheck sector'))
    factors['Second bearing'] = 10
  const curious = u.s.identity?.facets.Curiosity
  if (curious != null && curious >= 70 && (title === 'Check contact' || title === 'Recheck sector'))
    factors.Curiosity = 3
  if (title === 'Watch teammate' && guard != null && p.vow?.peer === guard) factors['Personal vow'] = 15
  const heard = guard != null ? p.hearsay?.find((row) => row.id === guard) : undefined
  if (title === 'Watch teammate' && heard?.facet === 'Warmth' && heard.high)
    factors['Heard he looks after people'] = 4
}
export function stoodBy(b: Battle, u: Unit, id: number, action: string) {
  const v = u.reflection?.intentions?.vow
  if (v && v.peer === id)
    remember(b, u, 'Personal vow', v.day, v.kind + ' · ' + v.name + '. ' + action, id)
}
export function actingOn(b: Battle, u: Unit, choice: string, factors: Record<string, number>) {
  const p = u.reflection?.intentions
  if (!p) return
  if (p.need) {
    const bonus = factors['Preoccupied · ' + p.need]
    if (bonus)
      remember(
        b,
        u,
        'Preoccupation',
        0,
        p.need + ' ' + p.intensity + '/100. ' + choice + ' priority +' + bonus + '.',
      )
  }
  if (factors['Second bearing']) practice(b, u, 'Second bearing', choice + ' priority +10.')
}
