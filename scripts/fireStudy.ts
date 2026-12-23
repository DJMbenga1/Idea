// Compare the same deployments, daylight and time window. Shots and movement
// time are reported separately since the engagements can unfold differently.
import { distance } from '../src/arena'
import { daylight } from '../src/environment'
import { campaignRules, type Rules } from '../src/model'
import { defaults, maps, toPlan } from '../src/scenario'
import { Battle, hz } from '../src/sim'

function study(rules: Rules) {
  let shots = 0,
    hits = 0,
    running = 0,
    held = 0,
    stops = 0,
    restarts = 0,
    moving = 0
  for (const objective of [0, 1]) {
    for (const map of maps.keys()) {
      const setup = defaults(daylight)
      setup.map = map
      setup.objective = objective
      setup.seed = 42822 + (objective * maps.length + map) * 157
      const b = new Battle(toPlan(setup, true), rules)
      const last = b.units.map(() => ({ moving: false, stopped: -1, shots: 0 }))
      while (b.time < 45 && !b.outcome) {
        b.step()
        b.units.forEach((u, i) => {
          if (u.down || u.reserve) return
          const prev = last[i]
          if (u.moving) {
            moving++
            if (!prev.moving && b.time - prev.stopped < 0.45) restarts++
          } else if (prev.moving) {
            prev.stopped = b.time
            stops++
          }
          prev.moving = u.moving
          if (u.mind.firePause?.since === b.time) held++
          if (
            prev.shots !== u.shots &&
            u.target &&
            distance(u, u.target) > 12 &&
            Math.hypot(u.velocity.x, u.velocity.y) > 1.6
          )
            running++
          prev.shots = u.shots
        })
      }
      for (const u of b.units) {
        shots += u.shots
        hits += u.hits
      }
    }
  }
  return { rules, shots, hits, running, held, movingSeconds: moving / hz, stops, restarts }
}

console.table([study('0.17.0'), study(campaignRules)])
