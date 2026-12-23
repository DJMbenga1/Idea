import { observationSeconds } from './observation'
import {
  issued,
  kitProblem,
  outfitted,
  repair,
  roundCount,
  toggleIssue,
  topUp,
  caliber,
} from '../src/logistics'
import { listings, purchase } from '../src/market'
import { debt, relief, takeShift } from '../src/nights'
import { schedule } from '../src/school'
import { assignPair } from '../src/growth'
import {
  advance,
  offers,
  hire,
  available,
  secureReturn,
  settle,
  equip,
  createCompany,
  loadCompany,
  bankrupt,
  counsel,
} from '../src/campaign'
import { campaignRules, ready, type Plan } from '../src/model'
import { Battle } from '../src/sim'
import { forecast } from '../src/environment'
import { nominate, asking, promote, negotiate, trainAs } from '../src/career'
import { specialties } from '../src/attributes'
// A reproducible management run. Save and reload every deployment, including
// all mission damage and casualties. Stdout is the resulting company save.
const rules = process.argv.includes('--school') ? '0.9.4' : campaignRules
const seed = Number(process.argv.slice(2).find((v) => v !== '--school') ?? 1988)
let c = createCompany(seed)
assignPair(c, 0, 1)
// Hayes tutors Voss. Later, Voss takes on a pupil of his own.
// Their progress and decisions come from the same systems as regular play.
schedule(c, 0, { drill: 'Contact check', mentor: 1, pace: 'Standard' })
let last = 0
// Hand control back on the first morning after deployment 50, before
// another rest day can expire the squad’s pending requests.
while (last < 50 && c.day < 230 && !bankrupt(c)) {
  for (const p of c.captives ?? []) secureReturn(c, p.soldier.id)
  const s = c.team.find((s) => s.id === 0)
  if (!s) break
  if (!ready(s) || s.fitness < 63 || s.recovery) {
    advance(c)
    continue
  }
  for (const p of available(c)) {
    if (c.team.length >= 5) break
    if (c.funds > p.fee + 1200) hire(c, p.id)
  }
  for (const p of c.team) {
    if (!p.medic && (p.id === 1 || p.id === 3)) nominate(c, p.id, 'medic')
    if (!p.plates && c.funds > 1300) equip(c, p.id, -1)
    if (c.day >= 2 && c.funds > 2500) equip(c, p.id, 2)
    if (!p.guns.length) equip(c, p.id, 0)
    const kit = issued(c, p.id)
    for (const i of kit) if (i.condition < 55) repair(c, i.id)
    const local = listings(c, 0)
    if (!kit.some((i) => i.slot === 'Dressing')) {
      const dressing =
        c.stores.items.find((i) => i.holder == null && i.slot === 'Dressing') ??
        purchase(c, 0, local.find((o) => o.slot === 'Dressing')!.key)
      if (dressing) toggleIssue(c, p.id, dressing.id)
    }
    if (p.guns.length && !kit.some((i) => i.slot === 'Magazine')) {
      const mag = purchase(c, 0, local.find((o) => o.slot === 'Magazine' && o.model === p.gun)!.key)
      if (mag) toggleIssue(c, p.id, mag.id)
    }
    topUp(c, p.id)
    if (p.guns.length && roundCount(issued(c, p.id)) < 30) {
      purchase(c, 0, local.find((o) => o.slot === 'Ammo' && caliber(o.model) === caliber(p.gun))!.key)
      topUp(c, p.id)
    }
    const f = c.files[p.id]
    if (p.id === 0) promote(c, 0)
    if (f.contract.due <= p.ops) negotiate(c, p.id, asking(p, f, false))
    if (f.qualifications.includes(f.track)) {
      const next = specialties.find((t) => !f.qualifications.includes(t))
      if (next) trainAs(c, p.id, next)
    }
    if (p.history?.trauma && p.history.trauma > 35) counsel(c, p.id)
  }
  if (last === 10) schedule(c, 1, { drill: 'Cover selection', mentor: 0, pace: 'Light' })
  if (last === 15) schedule(c, 4, { drill: 'Regain focus', mentor: 0, pace: 'Standard' })
  if (last >= 5 && c.files[3] && !c.files[3].school?.book['First aid']?.sessions)
    schedule(c, 3, { drill: 'First aid', mentor: 0, pace: 'Standard' })
  const team = c.team
    .filter((v) => ready(v) && !kitProblem(issued(c, v.id)))
    .sort((a, b) => Number(b.id === 0) - Number(a.id === 0))
  if (!team.includes(s) || (team.length < 4 && c.team.length >= 4)) {
    advance(c)
    continue
  }
  // Give a struggling operator a break when a rested teammate volunteers.
  // Keep today's choice open in the playable save, after the last deployment.
  for (const p of [...team].sort((a, b) => debt(b) - debt(a))) {
    const offer = relief(c, p)
    if (offer && !offer.blocked) {
      takeShift(c, p.id, offer.v.id, c.day)
      break
    }
  }
  const ms = offers(c).filter((m) => m.level === 0)
  const m = ms.find((m) => !m.defend && m.map !== 3) ?? ms[0] ?? offers(c)[0]
  const plan: Plan = {
    mission: m,
    team: structuredClone(team.map((v) => outfitted(c, v))),
    route: 'Center',
    start: 'Advance',
    reserve: 0,
    conditions: forecast(m),
    ruins: c.ruins?.[m.map],
    sector: c.sectors?.[m.map],
    deputies: [null, null],
  }
  const b = new Battle(plan, rules)
  c.battle = { plan, rules, tick: 0, commands: [] }
  while (!b.outcome && b.time < observationSeconds) b.step()
  if (!b.outcome) throw Error('Unresolved contract')
  settle(c, b)
  c = loadCompany(JSON.stringify(c))
  last = c.files[0].tours.length
  if (last % 10 === 0 || last === 1) console.error(seed, last, c.day, b.outcome, c.funds, team.length)
}
console.error('Seed', seed, '· Voss', last, 'deployments ·', c.reports.length, 'full reports')
console.log(JSON.stringify(c))
