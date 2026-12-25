// Short descriptions of a soldier for the battle displays.
import { lostLimbText } from './body'
import { injuryName, type Wound } from './care'
import { sightLabel } from './lasting'
import type { Unit } from './sim'
import { careLabel, openWounds, priorityWound, usesWoundCare } from './wounds'

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// Nothing about his body matters once a man is dead or out of the fight.
export const outOfFight = (u: Unit) => u.dead || u.evacuatedAt != null || u.human.surrendered

// Only readings that affect how he fights, worst case three at a time.
export function vitalSigns(u: Unit) {
  if (outOfFight(u)) return []
  const { shock, fear, exhaustion } = u.human
  const signs: [string, number, boolean][] = [
    ['Blood', u.blood, u.blood < 90 || (u.down && u.bleeding > 0.05)],
    ['Pain', u.pain, u.pain >= 25],
    ['Shock', shock, shock >= 25],
    ['Stress', u.stress, stressed(u)],
    ['Fear', fear, fear >= 40],
    ['Exhaustion', exhaustion, exhaustion >= 60],
    ['Alertness', u.conscious, !u.down && u.conscious < 70],
  ]
  return signs
    .filter(([, , shown]) => shown)
    .slice(0, 3)
    .map(([name, value]) => name + ' ' + Math.round(value) + '%')
}

// 'leg' on its own reads like a slip, so a plain hit says what it is.
function woundTitle(w: Wound) {
  const name = capital(injuryName(w))
  return name === capital(w.limb ?? w.part) ? name + ' wound' : name
}

export const stressed = (u: Unit) => u.stress >= 40

export function woundNames(u: Unit) {
  if (outOfFight(u)) return ''
  return [...new Set(u.wounds.map(woundTitle))].join(', ')
}

// One lasting or latest injury for a roster row.
export function injury(u: Unit) {
  if (outOfFight(u)) return ''
  if (u.lost) return 'Lost ' + lostLimbText(u)
  const hit = u.wounds.at(-1)
  return sightLabel(u) || (hit ? woundTitle(hit) : '')
}

// The wound a helper would treat next, and what it needs.
export function pressingWound(u: Unit) {
  if (outOfFight(u)) return ''
  const w = priorityWound(u) ?? u.wounds.at(-1)
  if (!w) return u.injury ? capital(u.injury) : ''
  const name = woundTitle(w)
  if (!usesWoundCare(u)) return name
  const more = openWounds(u).length - 1
  const need = /needs (a tourniquet|a splint)$/i.exec(careLabel(w))
  return name + (need ? ' · Needs ' + need[1] : '') + (more > 0 ? ' · ' + more + ' more' : '')
}
