import { letters } from './missionRoute'
import { stirred } from './battlefield'
import type { Plan } from './model'

// How the patrol means to fight. The same contract on the same ground can meet
// a picket line one day and a prepared position the next. It comes from the
// signed seed, so a recording always meets the same plan.
export type Stance = 'Screen' | 'Ambush' | 'Strongpoint' | 'Sweep' | 'Push' | 'Pincer'
const attack: Stance[] = ['Screen', 'Ambush', 'Strongpoint', 'Sweep']
const defence: Stance[] = ['Screen', 'Push', 'Pincer', 'Sweep']

export function patrolStance(plan: Plan): Stance | undefined {
  const { mission: m, field, adversary } = plan
  if (!field?.ground || adversary || plan.elimination || plan.triageDrill || plan.rescueDrill) return
  const choices = m.defend || m.rescue ? defence : attack
  return choices[Math.floor(stirred(m.seed, 0x5a17)() * choices.length)]
}
const notes: Record<Stance, string> = {
  Screen: 'The patrol is spread out to watch every approach.',
  Ambush: 'The patrol has gone quiet. Expect an ambush on the way in.',
  Strongpoint: 'The patrol has dug in east of the circle.',
  Sweep: 'The patrol is moving together along one flank.',
  Push: 'The patrol is massing for one push up the middle.',
  Pincer: 'The patrol has split to come from both sides.',
}
// Never the doorstep of a western pickup. They keep the farthest stop.
export const heldStop = <T extends { x: number }>(stops: T[]) =>
  stops.reduce((p, q) => (q.x > p.x ? q : p), stops[stops.length - 1])
export function stanceNote(plan: Plan) {
  const stance = patrolStance(plan)
  const stops = plan.operation?.stops
  if (stance === 'Strongpoint' && stops)
    return 'The patrol has dug in around stop ' + letters[stops.indexOf(heldStop(stops))] + '.'
  return stance && notes[stance]
}
// Waiting patrols hold their ground until they meet someone.
export const lying = (stance?: Stance) => stance === 'Ambush' || stance === 'Strongpoint'
