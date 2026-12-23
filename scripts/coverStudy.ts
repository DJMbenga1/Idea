import { observationSeconds } from './observation'
import { distance, radius, sight } from '../src/arena'
import { daylight } from '../src/environment'
import { campaignRules, type Rules } from '../src/model'
import { defaults, maps, toPlan } from '../src/scenario'
import { Battle, hz, type Unit } from '../src/sim'
import { fieldSpec } from '../src/terrain'

const tier = Number(process.argv[2] ?? 0)
if (![0, 1, 4, 6].includes(tier)) throw new Error('Choose a Playground field size (0, 1, 4 or 6).')

// Compare the same capture scenarios. Sample only the soldier's own observations.
// Protection means terrain interrupts a ray to the lower torso from every recent
// estimate. It does not guarantee that a projectile will stop there.
function study(rules: Rules) {
  let seconds = 0,
    battles = 0,
    ongoing = 0,
    timeouts = 0
  const sides = ['Gold', 'Red'].map((side) => ({
    side,
    seen: 0,
    moving: 0,
    tracked: 0,
    protected: 0,
    entered: 0,
    deployed: 0,
  }))
  for (const seed of [42822, 43809]) {
    for (const map of maps.keys()) {
      for (const order of ['Balanced', 'Advance'] as const) {
        const setup = defaults(daylight)
        for (const team of setup.teams) team.order = order
        const plan = toPlan({ ...setup, seed, map }, true)
        if (tier) plan.field = fieldSpec(seed, map, tier)
        const b = new Battle(plan, rules)
        const entered = new Set<Unit>()
        while (!b.outcome && b.time < observationSeconds) {
          b.step()
          if (b.tick % (hz / 4)) continue
          for (const u of b.units) {
            if (u.down || u.reserve) continue
            const row = sides[u.side]
            if (!u.lift && distance(u, b.center) <= radius && !entered.has(u)) {
              entered.add(u)
              row.entered++
            }
            const recent = u.mind.contacts.filter((c) => c.visible || b.time - c.at < 2)
            if (!recent.length) continue
            row.tracked++
            if (recent.every((c) => !sight(b.boxes, b.terrain, u, c, 0.73, 1.45))) row.protected++
            if (recent.some((c) => c.visible)) {
              row.seen++
              if (u.moving && !u.cover) row.moving++
            }
          }
        }
        for (const u of b.units) sides[u.side].deployed++
        seconds += b.time
        battles++
        if (!b.outcome) ongoing++
        if (b.outcome === 'Timed out') timeouts++
      }
    }
  }
  console.log(rules, { tier, battles, timeouts, ongoing, meanSeconds: +(seconds / battles).toFixed(2) })
  const percent = (n: number, d: number) => (d ? ((100 * n) / d).toFixed(1) + '%' : '—')
  console.table(
    sides.map((s) => ({
      side: s.side,
      'Protected on recent contact': percent(s.protected, s.tracked),
      'Moving without cover destination on sight': percent(s.moving, s.seen),
      'Entered zone': s.entered + '/' + s.deployed,
    })),
  )
}

const previous = process.argv[3] ?? '0.10.0'
if (previous !== '0.10.0' && previous !== '0.11.0' && previous !== '0.11.1')
  throw new Error('Choose a comparison version (0.10.0, 0.11.0 or 0.11.1).')
study(previous)
study(campaignRules)
