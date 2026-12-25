import { advance, createCompany, offers } from '../src/campaign'
import { cash } from '../src/model'
import { siteKey, siteName } from '../src/sites'
import { fieldImpact } from '../src/world'
import { forecast } from '../src/environment'

// Read the contract register for many companies without fighting any battles.
// Use this after changing a weight to see what the player will be offered.
//
//   node --import tsx scripts/register.ts [companies] [days] [show]
const [companies = 40, days = 30, show = 0] = process.argv.slice(2).map(Number)
const counts = new Map<string, Map<string, number>>()
function tally(table: string, key: unknown) {
  const rows = counts.get(table) ?? counts.set(table, new Map()).get(table)!
  rows.set(String(key), (rows.get(String(key)) ?? 0) + 1)
}
for (let n = 0; n < companies; n++) {
  const c = createCompany(n * 7919 + 17)
  const seen = new Set<number>()
  let yesterday: string[] = []
  for (let day = 1; day <= days; day++) {
    c.funds = 50000
    const list = offers(c)
    const jobs = list.map((m) => m.task ?? 'Capture')
    for (const m of list) {
      tally('Job', m.task ?? 'Capture')
      tally('Enemy', m.enemy)
      tally('Side goal', m.bonus?.kind ?? '-')
      tally('Twist', m.twist ?? '-')
      tally('Site', m.site)
      tally('Stage', m.stage ?? '-')
      const { light, weather, front } = forecast(m)
      tally('Sky', light + ' ' + weather + (front ? ' changing' : ''))
      if (yesterday.includes(m.task ?? 'Capture')) tally('Repeat', 'offered yesterday')
      if (n < show)
        console.log(
          [
            day,
            'LMH'[m.level] + m.count,
            m.name,
            m.client,
            m.enemy,
            m.task ?? 'Capture',
            m.stage ? m.stage + '/2 → ' + (m.next ?? 'done') : '',
            siteName(m),
            cash(m.pay),
            m.twist ?? '',
            m.bonus?.kind ?? '',
          ].join(' | '),
        )
    }
    yesterday = jobs
    // Take one job of four and win two of every three.
    const m = list[(day * 5 + n) % list.length]
    if (seen.has(siteKey(m))) tally('Ground', 'fought before')
    else tally('Ground', 'new')
    seen.add(siteKey(m))
    c.rep += 7
    const won = (day + n) % 3 > 0
    fieldImpact(c, m, won ? 'Secured' : 'Defeated', 0, 0)
    c.reports.unshift({ day: c.day, record: { plan: { mission: m, field: { seed: 1 } } } } as never)
    c.reports.length = Math.min(30, c.reports.length)
    advance(c, [], false, false, false, false, false)
  }
}
for (const [table, rows] of counts) {
  const total = [...rows.values()].reduce((a, b) => a + b, 0)
  console.log('\n' + table)
  for (const [key, count] of [...rows].sort((a, b) => b[1] - a[1]))
    console.log(((count / total) * 100).toFixed(1).padStart(6) + '%  ' + key + ' (' + count + ')')
}
