import { tiredAt } from './habits'
import { distance } from './arena'
import { fleeing, running } from './instinct'
import type { Battle, Unit } from './sim'

// From v0.42.0 a man who knows somebody is out there bends low between running
// and going flat, instead of walking upright until he has to drop.
export const crouchRevision = 67

export const watched = (b: Battle, u: Unit, seconds: number) =>
  u.mind.contacts.some((c) => c.source === 'Sight' && b.time - c.at < seconds)

const known = (b: Battle, u: Unit, range: number) =>
  u.mind.contacts.some((c) => b.time - c.at < 12 && distance(u, c) < range)

export function staysLow(b: Battle, u: Unit) {
  if (b.revision < crouchRevision || u.stair || u.drag || u.breach) return false
  // Running, breaking off and an all-out advance are upright work.
  if (running(b, u) || fleeing(b, u) || u.mind.rush || u.fatigue > tiredAt(b, u, 78, 64)) return false
  if (u.injury === 'leg') return false
  const shotAt = b.time - u.lastThreat < 7
  if (u.path.length) {
    const left = distance(u, u.path.at(-1)!)
    // The last steps into cover are always taken low if anyone may be watching.
    if (u.cover && left < 5 && (shotAt || watched(b, u, 14))) return true
    // A known enemy close by is enough, even one he has only heard. Far from
    // him, an advance keeps its pace.
    if (shotAt) return true
    return known(b, u, u.advancing ? 22 : 34)
  }
  // Halted in the open, a man takes a knee while the danger is fresh.
  return !u.cover && (shotAt || watched(b, u, 10))
}
