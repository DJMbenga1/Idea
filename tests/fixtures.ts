import { defaults, toPlan } from '../src/scenario'

// The v0.4.4 replay examples depend on the original pair-based approach routes.
export function pairsReplay(seed = 42822, map = 3) {
  const setup = defaults()
  for (const team of setup.teams) team.coordination = 'Pairs'
  return toPlan({ ...setup, seed, map })
}
