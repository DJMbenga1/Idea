// Keep this benchmark portable across releases. A first sighting here is
// a confirmed focus, and first-shot latency includes lost and changed targets.
import { distance } from '../src/arena'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz, type Unit } from '../src/sim'

const runs = 24
let offers = 0,
  accepted = 0,
  delivered = 0,
  advanced = 0,
  travel = 0,
  contactCalls = 0
let activeTicks = 0,
  crowded = 0,
  touch = 0,
  blockedTicks = 0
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
      activeTicks++
      if (u.state === 'Checking fire') blockedTicks++
      let nearest = Infinity
      for (const v of b.units) {
        if (v !== u && v.side === u.side && !v.reserve && !v.down)
          nearest = Math.min(nearest, distance(u, v))
      }
      if (nearest < 1.4) crowded++
      if (nearest < 0.7) touch++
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
  for (const call of b.signals ?? []) {
    if (call.kind === 'Contact') {
      contactCalls++
      continue
    }
    offers++
    const r = call.recipients[0]
    if (r.arrived != null) delivered++
    if (r.result === 'Moving') {
      accepted++
      travel += r.progress ?? 0
      if ((r.progress ?? 0) >= 1) advanced++
    }
  }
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
  percentWithin1_4m: (100 * crowded) / activeTicks,
  percentWithin0_7m: (100 * touch) / activeTicks,
  percentCheckingFire: (100 * blockedTicks) / activeTicks,
  team: {
    contactCalls,
    offers,
    delivered,
    accepted,
    movedAtLeastOneMeter: advanced,
    distanceMoved: travel,
  },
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
