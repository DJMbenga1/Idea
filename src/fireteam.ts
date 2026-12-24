import { distance, sight } from './arena'
import { eyeHeight } from './body'
import { last } from './model'
import { note } from './psychology'
import type { Battle, Unit } from './sim'

export function fireteamMate(b: Battle, u: Unit) {
  const pair = u.slot ^ 1
  return b.units.find(
    (v) => v !== u && v.side === u.side && !v.down && !v.reserve && v.slot === pair,
  )
}

function knowsMate(b: Battle, u: Unit, mate: Unit) {
  if (distance(u, mate) > 16) return false
  if (distance(u, mate) < 9) return true
  return sight(b.boxes, b.terrain, u, mate, eyeHeight(u, b.time), eyeHeight(mate, b.time))
}

// Pair partners split watch and movement from what they can see of each other.
// Formation slots still come from the squad leader. This only decides who
// holds the lane while the other man works the contact.
export function updateFireteam(b: Battle, u: Unit) {
  if (b.revision < 59) return
  const mate = fireteamMate(b, u)
  if (!mate || !knowsMate(b, u, mate)) {
    u.mind.fireteam = undefined
    return
  }
  const lead = Math.min(u.slot, mate.slot) === u.slot ? u.s.id : mate.s.id
  const contact = !!u.target || u.mind.contacts.some((c) => b.time - c.at < 3)
  const mateMoving = mate.moving || mate.advancing
  const busy =
    u.mind.team.support != null ||
    u.mind.team.covering != null ||
    !!u.mind.team.crossing ||
    !!u.mind.firingPeek
  const watch =
    contact &&
    !busy &&
    (u.s.role === 'Guard' ||
      (!u.moving && mateMoving) ||
      (u.slot % 2 === 0 && !u.advancing && mate.advancing) ||
      (u.s.id === lead && !!mate.target && !u.moving))
  u.mind.fireteam = { lead, mate: mate.s.id, watch }
  if (watch && !u.mind.journal.some((e) => e.title === 'Fireteam watch' && b.time - e.time < 6))
    note(b, u, 'Action', 'Fireteam watch', 'Watch ' + last(mate.s) + ' while the pair works the contact.')
}
