import { defaults, toPlan } from '../src/scenario'

// Use pair-based approach routes for coordination scenarios.
export function pairsReplay(seed = 42822, map = 3) {
  const setup = defaults()
  for (const team of setup.teams) team.coordination = 'Pairs'
  return toPlan({ ...setup, seed, map })
}
