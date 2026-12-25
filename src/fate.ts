import { condition, type Wound } from './care'
import { last, timecode } from './model'
import type { Entry } from './psychology'
import type { Battle, Unit } from './sim'
import { criticalBlood } from './triage'
import { careLabel, woundCareRevision, woundKind } from './wounds'

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// Older battles recorded only one of these times, and a blast death leaves
// the time of the fall at zero.
export const deathTime = (u: Unit) => u.deathAt || u.fell || u.woundTime
export const leftFight = (u: Unit) => u.evacuatedAt || u.deathAt || u.fell || 0

// All a soldier's own page still says about him once he has left the fight.
export function fate(b: Battle, u: Unit) {
  const at = leftFight(u)
  const who = (v?: Unit) => v && last(v.s)
  const guard = who(b.units.find((v) => v.s.id === u.human.guard))
  const bled = u.dead && u.deathAt != null && u.fell > 0 && u.deathAt > u.fell && u.blood < criticalBlood
  const cause = u.dead
    ? bled
      ? 'Blood loss'
      : u.attacker && u.attacker !== u && 'Hit by ' + who(u.attacker)
    : u.human.surrendered && guard && 'Guarded by ' + guard
  const time = at && (u.dead || u.evacuatedAt != null ? '' : 'Since ') + timecode(at)
  return { title: condition(u), line: [time, cause].filter(Boolean).join(' · ') }
}

// The journal as his page shows it. What a blast did to his body and nerves is
// on his wounds while he lives, and no longer matters once he is dead.
export function history(u: Unit): Entry[] {
  const at = deathTime(u)
  return u.mind.journal
    .filter((e) => !u.dead || e.time !== at || (e.kind !== 'Judgment' && e.title !== 'Under fire'))
    .map((e) => {
      if (e.kind !== 'Judgment' || e.title !== 'Blast') return e
      const detail = e.detail.replace(/ ?Shock and fear rose\..*$/, '')
      return { ...e, detail: u.dead || detail === 'Blast.' ? '' : detail }
    })
}

// Place, severity and what the wound still needs.
export function woundLine(b: Battle, w: Wound, down = false) {
  const kind = w.kind ?? woundKind(w)
  const place = w.severed ? w.limb : w.organs?.join(' + ').toLowerCase() || w.limb || w.region
  const grade = w.severity >= 0.7 ? 'Severe' : w.severity >= 0.25 ? 'Moderate' : 'Minor'
  const care =
    b.revision >= woundCareRevision
      ? careLabel(w).replace(/^[\d.]+%\/s · n/, 'N')
      : w.dressed
        ? 'Dressed'
        : !w.blunt && w.bleed > 0.04 && 'Bleeding'
  return [
    capital(place || w.part),
    kind === 'amputation' || kind === 'graze'
      ? capital(kind)
      : grade +
        ' ' +
        (kind === 'organ' || kind === 'penetrating' ? 'wound' : kind === 'blunt' ? 'bruise' : kind),
    w.noticed === false && !down ? 'Not yet felt' : care !== kind && care !== 'Watched' && care,
  ]
    .filter(Boolean)
    .join(' · ')
}

// Identical neighbours in a log become one entry with a count.
export function mergeRepeats<T>(list: T[], key: (item: T) => string) {
  const runs: { item: T; count: number }[] = []
  for (const item of list) {
    const previous = runs.at(-1)
    if (previous && key(previous.item) === key(item)) previous.count++
    else runs.push({ item, count: 1 })
  }
  return runs
}
