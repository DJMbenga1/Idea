// What each printed risk really costs a company. Fights every offer on the
// board with a squad of a given size and reports the soldiers who came home.
// Usage: npm run risk -- [companies] [first] [rules] [levels, such as 0 or 12]
import { advance, campaignPlan, createCompany, hire, offers } from '../src/campaign'
import { fillPositions } from '../src/deployment'
import { campaignRules, type Mission, type Rules } from '../src/model'
import { build } from '../src/management'
import { availableParallelism } from 'node:os'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { observationSeconds } from './observation'
import { blinded } from '../src/lasting'
import { Battle } from '../src/sim'
import { captured } from '../src/warfare'

const companies = Number(process.argv[2] ?? 6)
const first = Number(process.argv[3] ?? 1)
const rules = (process.argv[4] ?? campaignRules) as Rules
const levels = process.argv[5] ?? '012'
const names = ['Low', 'Moderate', 'High']
type Row = {
  fights: number
  won: number
  sent: number
  dead: number
  taken: number
  gone: number
  // Fights with nobody lost, with one or two lost, and with half the squad or more.
  clean: number
  half: number
  wiped: number
  down: number
  patrol: number
  patrolDead: number
  unresolved: number
}
const rows: Record<string, Row> = {}
const causes: Record<string, number> = {}

function fight(c: ReturnType<typeof createCompany>, m: Mission, size: number) {
  const plan = structuredClone(
    campaignPlan(
      c,
      m,
      c.team.slice(0, size),
      { route: 'Center', reserve: 0, start: 'Balanced', deputies: [null, null] },
      rules,
    ),
  )
  const spots = fillPositions(new Battle(plan, rules), [])
  if (plan.field && spots.every((p) => p)) plan.field.positions = spots.map((p) => p!)
  const b = new Battle(plan, rules)
  while (!b.outcome && b.time < observationSeconds) b.step()
  const squad = b.allies.filter((u) => u.convoyIndex == null)
  const patrol = b.units.filter((u) => u.side)
  const dead = squad.filter((u) => u.dead)
  const taken = squad.filter((u) => captured(b, u))
  // Everyone the company does not get back: killed, crippled or taken prisoner.
  const gone = squad.filter((u) => u.dead || u.lost || blinded(u) || captured(b, u)).length
  const row = (rows[names[m.level] + ' · ' + size] ??= {
    fights: 0,
    won: 0,
    sent: 0,
    dead: 0,
    taken: 0,
    gone: 0,
    clean: 0,
    half: 0,
    wiped: 0,
    down: 0,
    patrol: 0,
    patrolDead: 0,
    unresolved: 0,
  })
  row.fights++
  row.won += +(b.outcome === 'Secured')
  row.unresolved += +!b.outcome
  row.sent += squad.length
  row.dead += dead.length
  row.taken += taken.length
  row.gone += gone
  row.clean += +!gone
  row.half += +(gone * 2 >= squad.length)
  row.wiped += +(gone === squad.length)
  row.down += squad.filter((u) => u.down).length
  row.patrol += patrol.length
  row.patrolDead += patrol.filter((u) => u.dead).length
  for (const e of b.events)
    if (/ killed · /.test(e.text) && squad.some((u) => u.s.id === e.subject)) {
      const cause = names[m.level] + ' · ' + e.text.split(' killed · ')[1]
      causes[cause] = (causes[cause] ?? 0) + 1
    }
}
// Companies differ in age, rank and in how far one office has pulled ahead,
// because the patrols of the offices left behind grow with that lead.
function company(seed: number) {
  const c = createCompany(seed * 977)
  c.funds = 90000
  c.rep = [0, 0, 30, 60, 90][seed % 5]
  build(c, 'Quarters')
  for (let day = 0; day < 3 + (seed % 3) || c.team.length < 6; day++) {
    for (const s of [...c.pool]) hire(c, s.id)
    advance(c)
    if (day > 12) break
  }
  const lead = [0, 0.2, 0.45][seed % 3]
  c.management.influence = {
    USA: (1 - lead) / 3 + lead,
    USSR: (1 - lead) / 3,
    Drevnik: (1 - lead) / 3,
  }
  return c
}
function study(from: number, step: number) {
  for (let seed = from; seed < first + companies; seed += step) {
    const c = company(seed)
    for (const m of offers(c)) {
      if (m.rescue || !levels.includes(String(m.level))) continue
      for (const size of [[2, 3, 4], [4, 6], [6]][m.level]) if (c.team.length >= size) fight(c, m, size)
    }
  }
}
function merge(part: { rows: typeof rows; causes: typeof causes }) {
  for (const [k, r] of Object.entries(part.rows)) {
    const row = (rows[k] ??= { ...r, fights: 0 })
    if (!row.fights) row.fights = r.fights
    else for (const f of Object.keys(r) as (keyof Row)[]) row[f] += r[f]
  }
  for (const [k, n] of Object.entries(part.causes)) causes[k] = (causes[k] ?? 0) + n
}
const share = process.env.RISK_SHARE?.split('/').map(Number)
if (share) {
  study(first + share[0], share[1])
  console.log(JSON.stringify({ rows, causes }))
} else {
  // Each fight is independent, so split the companies between the processors.
  const parts = Math.min(companies, availableParallelism())
  await Promise.all(
    Array.from({ length: parts }, async (_, i) => {
      const child = spawn(
        process.execPath,
        [...process.execArgv, fileURLToPath(import.meta.url), ...process.argv.slice(2)],
        { env: { ...process.env, RISK_SHARE: i + '/' + parts }, stdio: ['ignore', 'pipe', 'inherit'] },
      )
      let text = ''
      for await (const chunk of child.stdout) text += chunk
      merge(JSON.parse(text))
    }),
  )
  const percent = (n: number, of: number) => Math.round((100 * n) / of) + '%'
  console.table(
    Object.fromEntries(
      Object.entries(rows)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, r]) => [
          k,
          {
            fights: r.fights,
            won: percent(r.won, r.fights),
            'patrol size': (r.patrol / r.fights).toFixed(1),
            killed: percent(r.dead, r.sent),
            captured: percent(r.taken, r.sent),
            'lost in all': percent(r.gone, r.sent),
            'nobody lost': percent(r.clean, r.fights),
            'half lost': percent(r.half, r.fights),
            'whole squad lost': percent(r.wiped, r.fights),
            'patrol killed': percent(r.patrolDead, r.patrol),
          },
        ]),
    ),
  )
  console.log(causes)
}
