import { defaults, toPlan } from '../src/scenario'

// These replays check specific decisions, shots and rescue poses at recorded
// ticks. Keep the original movement and sight lines when campaign AI changes.
export const millRules = '0.10.0'

// Use pair-based approach routes for coordination scenarios.
export function pairsReplay(seed = 42822, map = 3) {
  const setup = defaults()
  for (const team of setup.teams) team.coordination = 'Pairs'
  return toPlan({ ...setup, seed, map })
}
