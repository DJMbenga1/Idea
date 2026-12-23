import { distance } from '../src/arena'
import { daylight } from '../src/environment'
import { campaignRules, type Rules } from '../src/model'
import { defaults, maps, toPlan } from '../src/scenario'
import { Battle, hz } from '../src/sim'
import { fieldSpec } from '../src/terrain'

// Same terrain and orders on both versions. Count physical shots on the agreed
// sector during a move, even on versions that didn't tag supporting rounds.
function study(rules: Rules) {
  const rows = ['Gold', 'Red'].map((side) => ({
    rules,
    side,
    moves: 0,
    arrivals: 0,
    flanks: 0,
    flanksFinished: 0,
    withFire: 0,
    shots: 0,
    lastSighting: 0,
  }))
  for (const seed of [42822, 43809]) {
    for (const [map] of maps.entries()) {
      const setup = defaults(daylight)
      Object.assign(setup, { seed, map })
      const plan = toPlan(setup, true)
      plan.field = fieldSpec(seed, map, 4)
      const b = new Battle(plan, rules)
      while (!b.outcome && b.time < 80) b.step()
      for (const c of b.signals) {
        const r = c.recipients[0]
        if (c.kind !== 'Cover' || r.result !== 'Moving') continue
        const guard = b.units.find((u) => u.s.id === c.from)!
        const row = rows[guard.side]
        row.moves++
        if (r.completedAt != null) row.arrivals++
        if (r.destination?.flank) {
          row.flanks++
          if (r.completedAt != null) row.flanksFinished++
        }
        const end = Math.min(c.ended ?? c.until, r.stopped ?? b.time)
        const supporting = guard.shotLog.filter(
          (s) =>
            s.tick / hz >= (r.departed ?? r.arrived!) &&
            s.tick / hz <= end &&
            distance(s.aim, c.point) <= 6.5,
        )
        if (supporting.length) row.withFire++
        row.shots += supporting.length
        row.lastSighting += supporting.filter((s) => s.target === 'Last sighting').length
      }
    }
  }
  return rows
}

console.log('First 80 seconds of each district battle · four maps · two seeds per map')
console.table([...study('0.11.1'), ...study(campaignRules)])
