// The same signed orders with and without specialists in the patrol, to see
// what the callings cost the player. Usage: npm run patrols -- [seeds] [first seed] [both|drilled] [level]
// "drilled" skips the ordinary patrols, which never change with a calling.
import { advance, campaignPlan, createCompany, hire, offers } from '../src/campaign'
import { fillPositions } from '../src/deployment'
import { campaignRules, type Mission } from '../src/model'
import { observationSeconds } from './observation'
import { Battle } from '../src/sim'

const seeds = Number(process.argv[2] ?? 6)
const first = Number(process.argv[3] ?? 1)
const control = process.argv[4] !== 'drilled'
const only = process.argv[5] === undefined ? undefined : Number(process.argv[5])
type Row = { n: number; won: number; lost: number; dead: number; down: number; seconds: number }
const blank = (): Row => ({ n: 0, won: 0, lost: 0, dead: 0, down: 0, seconds: 0 })
const totals: Record<string, Row> = {}
const seen: Record<string, number> = {}
const count = (key: string, by = 1) => (seen[key] = (seen[key] ?? 0) + by)

function fight(c: ReturnType<typeof createCompany>, m: Mission, label: string) {
  const size = Math.min(c.team.length, m.level === 2 ? 8 : m.level ? 6 : 4)
  const plan = structuredClone(
    campaignPlan(c, m, c.team.slice(0, size), { route: 'Center', reserve: 0, start: 'Balanced' }),
  )
  const spots = fillPositions(new Battle(plan, campaignRules), [])
  if (plan.field && spots.every((p) => p)) plan.field.positions = spots.map((p) => p!)
  const b = new Battle(plan, campaignRules)
  const flown = new Set<object>()
  const states = new Set<string>()
  while (!b.outcome && b.time < Math.min(420, observationSeconds)) {
    b.step()
    for (const g of b.ordnance.flying) if (!flown.has(g)) (count(label + ' ' + g.kind), flown.add(g))
    if (b.tick % 20 === 0)
      for (const u of b.units) if (u.side && u.mind.errand) states.add(u.s.id + ' ' + u.mind.errand.kind)
  }
  for (const s of states) count(label + ' errand ' + s.split(' ')[1])
  if (!b.outcome) count(label + ' unresolved')
  for (const u of b.units) {
    if (!u.side || !u.s.calling) continue
    count('calling ' + u.s.calling)
    count('calling ' + u.s.calling + ' kills', u.kills)
  }
  const row = (totals[m.level + ' ' + label] ??= blank())
  row.n++
  row.won += +(b.outcome === 'Secured')
  row.lost += +(b.outcome === 'Defeated')
  row.dead += b.allies.filter((u) => u.dead).length
  row.down += b.allies.filter((u) => u.down).length
  row.seconds += b.time
}
for (let seed = first; seed < first + seeds; seed++) {
  const c = createCompany(seed * 977)
  c.funds = 90000
  for (let i = 0; i < 3 + (seed % 4); i++) {
    for (const s of [...c.pool]) hire(c, s.id)
    advance(c)
  }
  for (const m of offers(c)) {
    if (m.rescue || (only !== undefined && m.level !== only)) continue
    fight(c, m, 'drilled')
    if (control) fight(c, { ...m, drilled: undefined }, 'plain')
  }
}
console.log(JSON.stringify({ totals, seen }))
