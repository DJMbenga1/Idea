import type { Unit, Battle } from './sim'

// From v0.44.0 the risk printed on a contract is the risk to the squad. It sets
// how well a patrol shoots and what it carries, not only how many men it has.
export const riskRevision = 69
type Patrol = {
  // Widens every shot. 1 is the aim of the patrols before v0.44.0.
  scatter: number
  // Extra seconds before a shot is ready.
  delay: number
  // How much of the usual grenade pouch is issued.
  grenades: 'None' | 'Usual'
}
const patrols: Patrol[] = [
  { scatter: 1.75, delay: 0.3, grenades: 'None' },
  { scatter: 1.3, delay: 0.12, grenades: 'Usual' },
  { scatter: 1, delay: 0, grenades: 'Usual' },
]

// Company soldiers are trained, fit and look after each other. The same hit
// does them less harm, and a man who is down lasts longer until help comes.
export const hardiness = {
  // Share of the usual injury from a bullet or a blast.
  injury: 0.68,
  // Share of the usual blood loss once he is down.
  bleeding: 0.4,
}

// Signed contracts only. Both Playground squads fight on equal terms, and a
// rescued crew is no tougher than it was.
export function applyRisk(b: Battle) {
  const { adversary, mission } = b.plan
  if (b.revision < riskRevision || adversary) return
  const patrol = patrols[mission.level] ?? patrols[2]
  for (const u of b.units) {
    if (!u.side) {
      if (u.convoyIndex == null) u.hardy = true
      continue
    }
    u.scatter = patrol.scatter
    u.aimDelay = patrol.delay
    if (patrol.grenades === 'None') u.frags = 0
  }
}
export const harm = (u: Unit) => (u.hardy ? hardiness.injury : 1)
export const bleedShare = (u: Pick<Unit, 'hardy' | 'down'>) =>
  u.hardy && u.down ? hardiness.bleeding : 1
