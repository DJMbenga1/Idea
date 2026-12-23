// Compare the same formations and terrain. Only credit rounds on ticks when
// the named partner is actually moving on the agreed leg.
import { daylight } from '../src/environment'
import { campaignRules, type Rules } from '../src/model'
import { defaults, maps, objectives, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'

function study(rules: Rules) {
  let shots = 0,
    peeks = 0,
    fromPeek = 0,
    corner = 0,
    bounds = 0,
    sheltered = 0,
    overlap = 0,
    covered = 0,
    fromPeekDuringMove = 0
  for (const objective of objectives.keys())
    for (const map of maps.keys()) {
      const s = defaults(daylight)
      Object.assign(s, { objective, map, seed: 42822 + (objective * maps.length + map) * 157 })
      const b = new Battle(toPlan(s, true), rules)
      const supported = new Set<number>()
      while (!b.outcome && b.time < 45) {
        b.step()
        for (const u of b.units) {
          if (u.lastShot !== b.time) continue
          shots++
          if (u.mind.firingPeek) {
            fromPeek++
            if (u.mind.firingPeek.edge) corner++
          }
          const id = u.shotLog.at(-1)?.coverCall
          if (id == null) continue
          const call = b.signals[id]
          if (call.task !== 'Move') continue
          const mover = b.units.find((v) => v.side === u.side && v.s.id === call.recipients[0].to)
          if (mover?.moving && mover.mind.team.support === id) {
            overlap++
            if (u.mind.firingPeek) fromPeekDuringMove++
            supported.add(id)
          }
        }
      }
      covered += supported.size
      for (const u of b.units) peeks += u.mind.peeks
      for (const c of b.signals) {
        const r = c.recipients[0]
        if (c.task !== 'Move' || !c.fire || r?.result !== 'Moving') continue
        bounds++
        if (r.completedAt != null && r.destination?.sheltered) sheltered++
      }
    }
  return {
    rules,
    shots,
    peeks,
    bounds,
    sheltered,
    overlap,
    covered,
    ...(rules === campaignRules ? { fromPeek, corner, fromPeekDuringMove } : {}),
  }
}
console.table([study('0.26.0'), study(campaignRules)])
