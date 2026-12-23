// Run identical initial situations under each decision model. Later fights
// can diverge, so report the denominators alongside the raw counts.
import { daylight } from '../src/environment'
import { campaignRules, type Rules } from '../src/model'
import { defaults, maps, toPlan } from '../src/scenario'
import { Battle, hz } from '../src/sim'

function study(rules: Rules) {
  let moving = 0,
    backwards = 0,
    changes = 0,
    quick = 0,
    reversals = 0
  for (const objective of [0, 1]) {
    for (const map of maps.keys()) {
      const setup = defaults(daylight)
      setup.map = map
      setup.objective = objective
      setup.seed = 42822 + (objective * maps.length + map) * 157
      const b = new Battle(toPlan(setup, true), rules)
      const previous = b.units.map((u) => ({ face: u.face, rate: 0, stance: u.stance, changed: -1 }))
      while (b.time < 45 && !b.outcome) {
        b.step()
        b.units.forEach((u, i) => {
          if (u.down || u.reserve) return
          const last = previous[i]
          const delta = u.face - last.face
          const rate = Math.atan2(Math.sin(delta), Math.cos(delta)) * hz
          if (Math.abs(rate) > 1.5 && Math.abs(last.rate) > 1.5 && rate * last.rate < 0) reversals++
          last.face = u.face
          last.rate = rate
          if (last.stance !== u.stance) {
            changes++
            if (b.time - last.changed < 0.45) quick++
            last.changed = b.time
            last.stance = u.stance
          }
          if (!u.moving) return
          moving++
          if (Math.hypot(u.velocity.x, u.velocity.y) > 2 && Math.cos(u.face - u.heading) < -0.5)
            backwards++
        })
      }
    }
  }
  return {
    rules,
    movingSeconds: moving / hz,
    fastBackwardsSeconds: backwards / hz,
    fastBackwardsPercent: ((100 * backwards) / moving).toFixed(2),
    changes,
    quick,
    reversals,
  }
}

console.table([study('0.16.0'), study(campaignRules)])
