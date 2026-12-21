// Compare only the first leadership change in a match. After the first
// handover, movement can diverge and later falls need not be the same.
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'

const results = []
for (let i = 0; i < 16; i++) {
  const setup = { ...defaults(), seed: 42822 + i, map: (i + 3) % 4 }
  function first(named: boolean) {
    for (const team of setup.teams) team.roster[1].deputy = named
    const battle = new Battle(toPlan(setup))
    while (!battle.outcome && battle.handovers.length === 0) battle.step()
    const first = battle.handovers[0]
    if (!first) return
    while (!battle.outcome && first.issued == null && battle.commander(first.side)?.s.id === first.next)
      battle.step()
    return first
  }
  const auto = first(false)
  if (!auto) continue
  const deputy = first(true)!
  if (deputy.at !== auto.at || deputy.fallen !== auto.fallen)
    throw Error('Diverged before first succession')
  results.push({
    seed: setup.seed,
    at: auto.at,
    appointed: deputy.deputy === deputy.next && !deputy.bypassed,
    automatic: auto.issued == null ? null : auto.issued - auto.at,
    named: deputy.issued == null ? null : deputy.issued - deputy.at,
  })
}
console.table(results)
const both = results.filter((r) => r.automatic != null && r.named != null)
console.log({
  handover: results.length,
  appointed: results.filter((v) => v.appointed).length,
  both: both.length,
  automatic: both.length ? both.reduce((s, r) => s + r.automatic!, 0) / both.length : null,
  named: both.length ? both.reduce((s, r) => s + r.named!, 0) / both.length : null,
})
