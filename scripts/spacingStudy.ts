// Keep the same starting squads and seeds as the fire and attention studies.
// Count actual movement after braking and collisions, not planned waypoints.
import { distance } from '../src/arena'
import { daylight } from '../src/environment'
import { campaignRules, type Rules } from '../src/model'
import { paceChange } from '../src/review'
import { defaults, maps, toPlan } from '../src/scenario'
import { Battle, hz } from '../src/sim'

function study(rules: Rules) {
  let moving = 0,
    restarts = 0,
    reversals = 0,
    matching = 0,
    crossing = 0,
    waiting = 0
  for (const objective of [0, 1]) {
    for (const map of maps.keys()) {
      const setup = defaults(daylight)
      setup.map = map
      setup.objective = objective
      setup.seed = 42822 + (objective * maps.length + map) * 157
      const b = new Battle(toPlan(setup, true), rules)
      const last = b.units.map(() => ({ moving: false, stopped: -1, side: 0, turned: -1 }))
      while (b.time < 45 && !b.outcome) {
        b.step()
        const pace = paceChange(b)?.mind.pace
        if (pace?.crossing) crossing++
        else if (pace) matching++
        b.units.forEach((u, i) => {
          if (u.down || u.reserve) return
          const prev = last[i]
          if (u.mind.yieldSince >= 0) waiting++
          if (!u.moving) {
            if (prev.moving) prev.stopped = b.time
            prev.moving = false
            return
          }
          moving++
          if (!prev.moving && b.time - prev.stopped < 0.45) restarts++
          prev.moving = true
          const p = u.path[0]
          if (!p || distance(u, p) < 1.6 || Math.hypot(u.velocity.x, u.velocity.y) < 0.6) return
          if (
            !b.units.some(
              (v) =>
                v !== u &&
                !v.down &&
                !v.reserve &&
                v.side === u.side &&
                !!v.lift === !!u.lift &&
                distance(u, v) < 2.45,
            )
          )
            return
          const delta = u.heading - Math.atan2(p.y - u.y, p.x - u.x)
          const angle = Math.atan2(Math.sin(delta), Math.cos(delta))
          if (Math.abs(angle) <= 0.47) return
          if (prev.side * angle < 0 && b.time - prev.turned < 0.65) reversals++
          prev.side = angle
          prev.turned = b.time
        })
      }
    }
  }
  return {
    rules,
    movingSeconds: moving / hz,
    yieldingSeconds: waiting / hz,
    restarts,
    reversals,
    matching,
    crossing,
  }
}
console.table([study('0.18.0'), study(campaignRules)])
