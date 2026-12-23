// Same eight daylight deployments and observation window as fireStudy.
// Compare exposure along an actual sightline, not time spent in a stance.
import { distance, sight } from '../src/arena'
import { eyeHeight } from '../src/body'
import { protects } from '../src/cover'
import { daylight } from '../src/environment'
import { campaignRules, type Rules } from '../src/model'
import { defaults, maps, toPlan } from '../src/scenario'
import { Battle, hz } from '../src/sim'

function study(rules: Rules) {
  let shots = 0,
    sheltered = 0,
    visible = 0,
    waiting = 0,
    blocked = 0,
    ducks = 0,
    instant = 0,
    longBlocks = 0,
    exposedBursts = 0,
    stayedUp = 0
  for (const objective of [0, 1]) {
    for (const map of maps.keys()) {
      const setup = defaults(daylight)
      setup.map = map
      setup.objective = objective
      setup.seed = 42822 + (objective * maps.length + map) * 157
      const b = new Battle(toPlan(setup, true), rules)
      const previous = b.units.map(() => ({ shots: 0, blocked: 0, burstAt: -1 }))
      while (b.time < 45 && !b.outcome) {
        b.step()
        b.units.forEach((u, i) => {
          if (u.down || u.reserve) return
          const p = previous[i],
            v = u.target,
            box = u.mind.shelter
          const fired = u.shots > p.shots
          if (fired) {
            shots++
            if (p.blocked >= hz * 0.2) instant++
          }
          p.shots = u.shots
          if (v && (u.state === 'Raising weapon' || u.state === 'Checking fire')) {
            if (++p.blocked === hz * 0.2) longBlocks++
          } else p.blocked = 0
          if (u.mind.duckBack?.since === b.time) ducks++
          const settled = !u.moving && u.cover && distance(u, u.cover) < 0.2 && box
          if (settled && fired) sheltered++
          if (
            !settled ||
            !v ||
            !protects(b, box, u, v) ||
            !sight(b.boxes, b.terrain, v, u, eyeHeight(v, b.time), eyeHeight(u, b.time))
          ) {
            p.burstAt = -1
            return
          }
          visible++
          if (p.blocked) blocked++
          if (!u.burst && u.cool > 0.35) waiting++
          if (fired && !u.burst) {
            exposedBursts++
            p.burstAt = b.tick
          }
          if (p.burstAt >= 0 && b.tick - p.burstAt > hz * 0.7) {
            stayedUp++
            p.burstAt = -1
          }
        })
      }
    }
  }
  return {
    rules,
    shots,
    sheltered,
    visibleSeconds: visible / hz,
    waitingSeconds: waiting / hz,
    blockedSeconds: blocked / hz,
    ducks,
    exposedBursts,
    stayedUp,
    longBlocks,
    instant,
  }
}
console.table([study('0.21.0'), study(campaignRules)])
