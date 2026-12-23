import { observationSeconds } from './observation'
import assert from 'node:assert/strict'
import { campaignRules, type Conditions, type RecordBattle } from '../src/model'
import { defaults, maps, routes, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'
import { fieldReport } from '../src/warfare'
import { composition } from '../src/director'

// Run a complete 4 maps × 3 objectives × 4 configurations per round.
// Reconstruct from the JSON record, with no dependency on a browser or wall clock.
const rounds = Number(process.argv[2] ?? 1)
assert(Number.isSafeInteger(rounds) && rounds > 0)
const skies: Conditions[] = [
  { light: 'Day', weather: 'Clear' },
  { light: 'Dusk', weather: 'Rain', wind: 'North' },
  { light: 'Night', weather: 'Clear', wind: 'South' },
  { light: 'Day', weather: 'Fog', front: { start: 16, weather: 'Clear' } },
]
const totals = maps.map(([map]) => ({
  map,
  gold: 0,
  red: 0,
  draws: 0,
  ongoing: 0,
  relief: 0,
  shifts: 0,
  withdrawals: 0,
  surrenders: 0,
}))
function snapshot(b: Battle) {
  return [
    b.tick,
    b.outcome,
    b.progress,
    b.center,
    b.events,
    b.signals,
    b.weaponEvents,
    b.units.map((u) => [u.human, u.mind.weapon, u.mind.refuge, u.charges, u.traumaBag]),
    b.units.map((u) => u.shotLog.map((s) => [s.tick, s.coverCall, s.target, s.aim])),
    fieldReport(b),
    b.cut && [b.cut.at, b.cut.subject.s.id, b.cut.label, composition(b, b.cut)],
    b.units.map((u) => [u.s.id, u.x, u.y, u.blood, u.shots, u.mag, u.ammo, u.reserve, u.state]),
  ]
}
for (let n = 0; n < rounds * 48; n++) {
  const map = n % 4,
    objective = Math.floor(n / 4) % 3,
    variant = Math.floor(n / 12) % 4
  const seed = 42822 + n * 7919
  const s = defaults(skies[(variant + map + objective) % 4])
  Object.assign(s, { map, objective, seed, relief: variant >= 2 })
  for (const [side, squad] of s.teams.entries()) {
    squad.roster.length = [2, 3, 4, 4][variant]
    squad.order =
      variant === 0 ? 'Advance' : variant === 3 && !side && objective === 1 ? 'Hold' : 'Balanced'
    squad.route = routes[(variant + side + objective) % 3]
    squad.radio = (side + variant) % 3 === 0 ? 'Reports' : 'Full'
    squad.roster[1].medic = variant === 2
  }
  const plan = toPlan(s, true)
  const b = new Battle(plan, campaignRules)
  for (let t = 0; t < observationSeconds * hz && !b.outcome; t++) {
    if (t === hz * 10 && b.canFlare) b.launchFlare(b.center.x, b.center.y)
    b.step()
    if (b.tick % hz) continue
    for (const u of b.units) {
      assert(
        u.x >= 1 && u.x <= 99 && u.y >= 1 && u.y <= 69 && Number.isFinite(u.blood),
        'position or health, seed ' + seed,
      )
      assert(!u.reserve || (!u.shots && !u.travel && !u.down), 'inactive reserve, seed ' + seed)
      assert(!u.human.surrendered || u.down, 'active surrender, seed ' + seed)
    }
    assert(!b.progress[0] || !b.progress[1])
  }
  assert(b.tick <= hz * b.duration)
  const record: RecordBattle = { plan, tick: b.tick, commands: b.orders, rules: b.rules }
  const replay = resume(JSON.parse(JSON.stringify(record)), false)
  assert.deepEqual(snapshot(b), snapshot(replay), 'replay drift, seed ' + seed)
  const row = totals[map]
  if (!b.outcome) row.ongoing++
  else row[b.outcome === 'Secured' ? 'gold' : b.outcome === 'Defeated' ? 'red' : 'draws']++
  row.relief += Number(b.war!.moments.some((m) => m.cue === 'Reserves'))
  row.withdrawals += Number(!!b.war!.retreat)
  row.shifts += b.war!.phases.length - 1
  row.surrenders += b.units.filter((u) => u.human.surrendered).length
  if (n % 12 === 11) console.log(n + 1, 'verified pairs')
}
console.table(totals)
assert(totals.every((r) => r.relief > 0))
assert(totals.some((r) => r.gold) && totals.some((r) => r.red))
