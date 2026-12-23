// Run identical daylight deployments under both rules. All squads use the
// requested training level. Leave the map, loadouts and temperament intact.
import { distance } from '../src/arena'
import { daylight } from '../src/environment'
import { campaignRules, type Rules } from '../src/model'
import { defaults, levels, maps, toPlan } from '../src/scenario'
import { Battle, hz, type Unit } from '../src/sim'

function study(rules: Rules, level: 0 | 2) {
  let threatened = 0,
    atCover = 0,
    pressing = 0,
    distant = 0,
    shots = 0,
    travel = 0,
    down = 0
  for (const objective of [0, 1]) {
    for (const map of maps.keys()) {
      const setup = defaults(daylight)
      setup.map = map
      setup.objective = objective
      setup.seed = 42822 + (objective * maps.length + map) * 157
      for (const team of setup.teams) for (const slot of team.roster) slot.level = level
      const b = new Battle(toPlan(setup, true), rules)
      // Compare the same signals in both versions. A round stopped by a
      // wall starts a new timer only in v0.25 and would bias the comparison.
      const lastPass = new Map<Unit, number>()
      while (!b.outcome && b.time < 45) {
        b.step()
        for (const u of b.units) {
          if (u.lastThreat === b.time && u.mind.firePressure?.source !== 'Cover hit')
            lastPass.set(u, b.time)
          if (
            u.down ||
            u.reserve ||
            u.aid ||
            u.drag ||
            b.war?.retreat?.side === u.side ||
            b.time - (lastPass.get(u) ?? -Infinity) >= 2.3
          )
            continue
          threatened++
          if (u.cover && u.mind.shelter) {
            if (distance(u, u.cover) < 0.3) atCover++
            if (u.moving && distance(u, u.cover) > 6) distant++
          }
          if (u.moving && (u.advancing || u.mind.coverKind === 'clear lane')) pressing++
        }
      }
      for (const u of b.units) {
        shots += u.shots
        travel += u.travel
        if (u.down) down++
      }
    }
  }
  return {
    rules,
    level: levels[level],
    underFire: threatened / hz,
    atCover: atCover / hz,
    coverPercent: Math.round((1000 * atCover) / threatened) / 10,
    advancing: pressing / hz,
    distantCover: distant / hz,
    metres: Math.round(travel),
    shots,
    down,
  }
}

for (const level of [0, 2] as const) console.table([study('0.24.0', level), study(campaignRules, level)])
