import assert from 'node:assert/strict'
import {
  advance,
  available,
  campaignPlan,
  createCompany,
  hire,
  loadCompany,
  offers,
  settle,
  type Company,
} from '../src/campaign'
import { issued, kitProblem } from '../src/logistics'
import { campaignRules, places, ready, type ReserveTrigger, type Route, type Rules } from '../src/model'
import { fillPositions, placementError } from '../src/deployment'
import { Battle, hz, resume } from '../src/sim'
import { fieldReport } from '../src/warfare'

// Run two consecutive contracts in each district. The second deployment draws
// from actual survivors, stocks and terrain after a complete save and reload.
const triggers: ReserveTrigger[] = ['Contact', 'Casualty', 'Zone threatened']
const lanes: Route[] = ['North', 'Center', 'South']
const totals = places.map((map) => ({
  map,
  contracts: 0,
  wins: 0,
  withdrawn: 0,
  calls: 0,
  closed: 0,
  cleared: 0,
}))
function squad(c: Company, size: number) {
  const team = c.team.filter((s) => ready(s) && !kitProblem(issued(c, s.id)))
  for (const s of available(c)) {
    if (team.length >= size) break
    hire(c, s.id)
    if (c.team.includes(s)) team.push(s)
  }
  return team.slice(0, size)
}
for (const [map, row] of totals.entries()) {
  const cases = triggers.map((trigger, variant) => ({
    variant,
    trigger,
    seed: 1986 + 101 * map + 37 * (variant - 1),
    rep: 0,
    spacing: 0,
    rules: campaignRules as Rules,
  }))
  // Include a rank-five deployment across the pass, with a manual starting
  // position outside the old map. Retain the original twelve campaigns.
  if (map === 2)
    cases.push({
      variant: 1,
      trigger: 'Casualty',
      seed: 2002,
      rep: 120,
      spacing: 0,
      rules: campaignRules,
    })
  // Keep the squad AI mill scenario with its default deployment.
  if (map === 3)
    cases.push({ variant: 1, trigger: 'Casualty', seed: 2001, rep: 0, spacing: 0, rules: campaignRules })
  // Compare three starting intervals on the same reinforced return.
  // Retain the successful 0.17.0 column as a replay regression case.
  if (map === 3) {
    const mill = { variant: 1, trigger: 'Casualty' as const, seed: 2289, rep: 0 }
    for (const spacing of [3, 4, 5]) cases.push({ ...mill, spacing, rules: campaignRules })
    cases.push({ ...mill, spacing: 3, rules: '0.17.0' })
  }
  for (const { variant, trigger, seed, rep, spacing, rules } of cases) {
    let c = createCompany(seed)
    c.rep = rep
    if (variant === 0) advance(c)
    for (const returning of [false, true]) {
      const team = squad(c, spacing && returning ? 4 : 3)
      assert(team.length, 'no deployable operator for ' + seed)
      const m = offers(c).find((v) => v.map === map)!
      assert.equal(!!m.front, returning && !m.rescue && !!c.reports[0]?.field)
      const plan = structuredClone(
        campaignPlan(c, m, team, {
          reserve: team.length > 1 ? 1 : 0,
          reserveTrigger: m.front?.closedThrough ? 'Contact' : trigger,
          route: lanes[variant],
          start: m.front?.closedThrough ? 'Advance' : variant === 2 && !returning ? 'Hold' : 'Balanced',
          deputies: [null, null],
        }),
      )
      if (spacing && returning) {
        const setup = new Battle(plan, rules)
        assert(m.front?.closedThrough && plan.operation)
        const positions = setup.allies
          .filter((u) => !u.reserve)
          .map((_, i) => ({
            x: 14 - i,
            y: setup.center.y + (i - 1) * spacing,
          }))
        assert(positions.every((p, i) => !placementError(setup, p, positions.slice(0, i))))
        plan.field.positions = positions
      }
      if (rep && !returning) {
        const setup = new Battle(plan, rules)
        assert.equal(plan.field.tier, 6)
        const positions = fillPositions(setup, [{ x: setup.bounds.left + 6, y: 35 }])
        assert.ok(positions.every((p) => !!p))
        plan.field.positions = positions
      }
      c.battle = { plan, commands: [], tick: 0, rules }
      const b = new Battle(plan, rules)
      while (!b.outcome && b.tick < hz * b.duration) {
        if (variant === 0 && !returning && b.tick === 3 * hz) assert(b.command('Withdraw'))
        b.step()
      }
      assert(b.outcome, 'timeout in ' + seed)
      settle(c, b)
      const saved = JSON.stringify(c)
      settle(c, b)
      assert.equal(JSON.stringify(c), saved, 'settled twice for ' + seed)
      c = loadCompany(saved)
      const r = c.reports[0]
      if (returning && (spacing === 5 || rules === '0.17.0')) {
        assert.equal(r.outcome, 'Secured')
        assert.ok(r.aftermath?.bonus && r.aftermath.clearedBy)
      }
      const replay = resume(r.record, false)
      assert.equal(replay.outcome, r.outcome)
      assert.equal(replay.tick, b.tick)
      assert.deepEqual(replay.events, b.events)
      const field = fieldReport(replay)
      assert.deepEqual(field && JSON.parse(JSON.stringify(field)), r.field)
      assert.deepEqual(replay.fieldCalls, r.fieldTape?.calls)
      assert.deepEqual(replay.center, b.center)
      assert.equal(
        r.income,
        c.ledger
          .filter(
            (e) =>
              e.day === r.day &&
              e.amount > 0 &&
              (e.text.startsWith(m.name + ' · ') ||
                e.text.startsWith('Site inspection · ') ||
                e.text.startsWith('Road clearance · ')),
          )
          .reduce((sum, e) => sum + e.amount, 0),
      )
      row.contracts++
      row.wins += Number(b.outcome === 'Secured')
      row.withdrawn += Number(b.outcome === 'Withdrawn')
      row.calls += Number(!!r.field?.moments.some((e) => e.cue === 'Reserve call'))
      row.closed += Number(!!r.aftermath?.closedThrough)
      row.cleared += Number(!!r.aftermath?.bonus)
    }
  }
  console.log(row.map, 'verified')
}
console.table(totals)
assert(totals.every((r) => Number.isInteger(r.calls)))
assert(totals.every((r) => r.withdrawn >= 1))
assert(totals.some((r) => r.calls))
assert(
  totals.some((r) => r.cleared),
  'no road reopened on a return contract',
)
