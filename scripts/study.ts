// Keep this benchmark portable across releases. A first sighting here is
// a confirmed focus, and first-shot latency includes lost and changed targets.
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, type Unit } from '../src/sim'

const runs = 24
let soldiers = 0,
  changes = 0,
  shots = 0,
  seconds = 0,
  cover = 0,
  timeouts = 0,
  reversals = 0,
  trackedTicks = 0
const firstSight: number[] = [],
  delays: number[] = []
for (let i = 0; i < runs; i++) {
  const setup = defaults()
  setup.map = i % 4
  setup.seed = 42817 + i
  const b = new Battle(toPlan(setup))
  const plans = new Map<Unit, { previous: string; current: string; tick: number }>()
  const seen = new Map<Unit, number>(),
    fired = new Set<Unit>(),
    last = new Map<Unit, string>()
  while (!b.outcome) {
    b.step()
    for (const u of b.units) {
      if (!seen.has(u) && u.target) {
        seen.set(u, b.tick)
        firstSight.push(b.tick)
      }
      if (!fired.has(u) && u.shots && seen.has(u)) {
        fired.add(u)
        delays.push(b.tick - seen.get(u)!)
      }
      if (!u.down && last.has(u) && u.mind.current !== last.get(u)) changes++
      last.set(u, u.mind.current)
      if (u.down) continue
      if (u.cover && u.mind.shelter) cover++
      // Count A → B → A among voluntary plans, ignoring target number
      // and excluding brief involuntary events such as a flinch.
      const plan = u.mind.options[0]?.title.split(' #')[0]
      const prev = plans.get(u)
      if (plan) {
        trackedTicks++
        if (prev?.current !== plan) {
          if (prev?.previous === plan && b.tick - prev.tick < 0.8 * hz) reversals++
          plans.set(u, { current: plan, previous: prev?.current ?? '', tick: b.tick })
        }
      }
    }
  }
  timeouts += +(b.outcome === 'Timed out')
  seconds += b.time
  soldiers += b.units.length
  shots += b.units.reduce((x, u) => x + u.shots, 0)
}
function median(ticks: number[]) {
  if (!ticks.length) return null
  ticks.sort((a, b) => a - b)
  const mid = Math.floor(ticks.length / 2)
  return (ticks[mid] + ticks[Math.floor((ticks.length - 1) / 2)]) / (2 * hz)
}
console.log({
  runs,
  soldiers,
  timeouts,
  quickPlanReversals: reversals,
  quickReversalsPerActiveMinute: (reversals * 60 * hz) / trackedTicks,
  secondsPerMatch: seconds / runs,
  firstSightMedianSeconds: median(firstSight),
  soldiersWhoFired: delays.length,
  firstShotAfterSightMedianSeconds: median(delays),
  shotsPerSoldier: shots / soldiers,
  changesPerSoldier: changes / soldiers,
  seekingOrUsingCoverSecondsPerSoldier: cover / soldiers / hz,
})
