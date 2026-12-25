import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { distance } from '../src/arena'
import { campaignPlan, createCompany } from '../src/campaign'
import { opposition } from '../src/factions'
import {
  campaignRules,
  surveyedFields,
  places,
  random,
  soldier,
  type Mission,
  type Rules,
} from '../src/model'
import { orders, type Task } from '../src/operations'
import { patrol } from '../src/shortwave'
import { routeShare } from '../src/routeBattle'
import type { Site } from '../src/sites'
import { Battle } from '../src/sim'

// Fight every kind of contract across the districts with an unattended squad
// and report where the design, rather than the shooting, decides the result.
//
//   node --import tsx scripts/missionAudit.ts [seeds] [stage] [task] [rules]
//
// The squad gets a sensible standing order and nothing else. A player who moves
// people, calls reserves and reads the ground should beat these numbers.
const stages = {
  opening: { rep: 0, level: 0, squad: 3 },
  routine: { rep: 30, level: 0, squad: 4 },
  standard: { rep: 30, level: 1, squad: 6 },
  hard: { rep: 60, level: 2, squad: 9 },
  veteran: { rep: 120, level: 2, squad: 12 },
} as const
type Stage = keyof typeof stages
type Label = Task | 'Capture' | 'Entrance'
type Job = { label: Label; map: number; site: Site; seed: number; stage: Stage; rules: Rules }
export type Sample = Job & {
  outcome: string
  reason: string
  seconds: number
  contact: number
  quiet: number
  strength: number
  patrol: number
  dead: number
  leg: number
  stops: number
  walk: number
  share: number
  cpu: number
}
// Beyond this a player would have given up or withdrawn. A field where nobody
// has fired or worked an objective for ninety seconds is not going to move.
const patience = 420
const idle = 90

function mission(job: Job): Mission {
  const { label, map, site, seed, stage } = job
  const { rep, level } = stages[stage]
  const task = label === 'Capture' || label === 'Entrance' ? undefined : label
  const rng = random(seed * 7919 + map * 31 + site)
  const client = (['USA', 'USSR', 'Drevnik'] as const)[Math.floor(rng() * 3)]
  const step = Math.floor(rep / 30)
  const count = [2, 4 + step, 6 + 2 * step][level]
  return patrol({
    map,
    site,
    client,
    enemy: opposition(client, seed, level),
    location: places[map],
    name: label,
    story: '',
    task,
    defend: task ? orders[task].defend : label === 'Entrance',
    rescue: task === 'Search and rescue',
    ...(level === 1 ? { stage: 1 as const } : {}),
    level,
    count,
    pay: 0,
    adjustment: 0,
    day: 1 + (seed % 20),
    seed: Math.floor(rng() * 4294967296),
    ...(site ? { ground: 1 + (seed % 4) } : {}),
  })
}

export function play(job: Job): Sample {
  const c = createCompany(job.seed * 101 + 7)
  c.rep = stages[job.stage].rep
  const m = mission(job)
  const team = Array.from({ length: stages[job.stage].squad }, (_, i) => c.team[i] ?? soldier(i))
  for (const s of team) if (!c.team.includes(s)) c.team.push(s)
  const plan = campaignPlan(
    { ...c, files: new Proxy(c.files, { get: (t, k) => t[k as never] ?? { qualifications: [] } }) },
    m,
    team,
    { reserve: 0, route: 'Center', start: m.defend || m.rescue ? 'Balanced' : 'Advance' },
    job.rules,
  )
  // The padded roster owns no stores. Give everyone the standard issue, with
  // one trained medic in any squad large enough to have one.
  plan.team = plan.team.map((s, i) => ({
    ...s,
    equipment: undefined,
    ...(i === 3 ? { medic: true } : {}),
  }))
  const began = performance.now()
  const b = new Battle(plan, job.rules)
  if (b.allies.some((u) => u.convoyIndex == null && !u.mag)) throw new Error('Unarmed squad')
  let contact = -1,
    last = 0,
    quiet = 0,
    moved = 0,
    before = 0
  while (!b.outcome && b.time < patience && b.time - Math.max(moved, last) < idle) {
    b.step()
    const work = b.leg * 100 + b.progress[0] + b.progress[1]
    if (Math.abs(work - before) > 0.01) moved = b.time
    before = work
    if (b.units.some((u) => u.lastShot === b.time)) {
      if (contact < 0) contact = b.time
      quiet = Math.max(quiet, b.time - last)
      last = b.time
    }
  }
  quiet = Math.max(quiet, b.time - last)
  const loss = b.events.findLast((e) => e.tone === 'bad' && !e.text.startsWith('Operation ended'))
  const stops = b.plan.operation?.stops ?? []
  const up = b.allies.filter((u) => !u.down && u.convoyIndex == null).length
  return {
    ...job,
    outcome: b.outcome ?? 'Stalled',
    reason:
      b.outcome === 'Secured'
        ? ''
        : !b.outcome
          ? 'Stalled'
          : !up
            ? 'Squad down'
            : (loss?.text ?? '').replace(/^.*·\s/, '').replace(/ [ABCF]$/, ''),
    seconds: b.time,
    contact,
    quiet,
    strength: team.length,
    patrol: m.count,
    dead: b.allies.filter((u) => u.dead && u.convoyIndex == null).length,
    leg: b.leg,
    share: b.plan.operation ? routeShare(b) : Number(b.outcome === 'Secured'),
    cpu: (performance.now() - began) / 1000,
    stops: stops.length,
    walk: stops.reduce((n, p, i) => n + distance(p, stops[i - 1] ?? { x: 12, y: 35 }), 0),
  }
}

if (!isMainThread) {
  parentPort!.on('message', (job: Job) => {
    try {
      parentPort!.postMessage(play(job))
    } catch (e) {
      parentPort!.postMessage({ ...job, error: (e as Error).stack })
    }
  })
} else if (process.argv[1]?.endsWith('missionAudit.ts')) {
  const [seeds = '4', stage = 'standard', filter = 'all', rules = campaignRules] = process.argv.slice(2)
  const labels = (['Capture', 'Entrance', ...Object.keys(orders)] as Label[]).filter(
    (l) => filter === 'all' || filter.split(',').includes(l),
  )
  const jobs: Job[] = []
  for (const label of labels)
    for (let i = 0; i < +seeds * 4; i++) {
      const map = i % 4
      const site = (
        surveyedFields(rules as Rules) ? 1 + ((i + Math.floor(i / 4)) % 5) : (i + Math.floor(i / 4)) % 4
      ) as Site
      jobs.push({ label, map, site, seed: 100 + i, stage: stage as Stage, rules: rules as Rules })
    }
  const results: Sample[] = []
  const queue = jobs.slice()
  await Promise.all(
    Array.from({ length: Math.max(1, +(process.env.AUDIT_JOBS ?? availableParallelism() - 1)) }, () => {
      return new Promise<void>((done) => {
        const w = new Worker(new URL(import.meta.url), { workerData })
        const next = () => {
          const job = queue.shift()
          if (job) w.postMessage(job)
          else void w.terminate().then(() => done())
        }
        w.on('message', (r) => {
          if (r.error) console.error(r.label, r.map, r.site, r.seed, r.error)
          else {
            results.push(r)
            if (process.env.AUDIT_TRACE)
              console.error(
                `${r.label} ${r.map}/${r.site} ${r.outcome} ${r.reason} t=${r.seconds.toFixed(0)} contact=${r.contact.toFixed(0)} quiet=${r.quiet.toFixed(0)} dead=${r.dead} leg=${r.leg}/${r.stops} share=${r.share} cpu=${r.cpu.toFixed(1)}`,
              )
          }
          next()
        })
        next()
      })
    }),
  )
  const mean = (list: Sample[], f: (s: Sample) => number) =>
    list.length ? Math.round((list.reduce((n, s) => n + f(s), 0) / list.length) * 10) / 10 : 0
  console.table(
    labels.map((label) => {
      const list = results.filter((r) => r.label === label)
      const reasons = new Map<string, number>()
      for (const r of list) if (r.reason) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1)
      const wins = list.filter((r) => r.outcome === 'Secured')
      return {
        label,
        n: list.length,
        'win %': Math.round((100 * wins.length) / list.length),
        paid: mean(list, (r) => 100 * r.share),
        seconds: mean(list, (r) => r.seconds),
        contact: mean(
          list.filter((r) => r.contact >= 0),
          (r) => r.contact,
        ),
        quiet: mean(list, (r) => r.quiet),
        dead: mean(list, (r) => r.dead),
        walk: mean(list, (r) => r.walk),
        lost: [...reasons]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([k, v]) => k + ' ' + v)
          .join(', '),
      }
    }),
  )
  console.table(
    places.map((name, map) => {
      const list = results.filter((r) => r.map === map)
      return {
        name,
        n: list.length,
        'win %': Math.round((100 * list.filter((r) => r.outcome === 'Secured').length) / list.length),
        seconds: mean(list, (r) => r.seconds),
        contact: mean(
          list.filter((r) => r.contact >= 0),
          (r) => r.contact,
        ),
        dead: mean(list, (r) => r.dead),
      }
    }),
  )
  if (process.env.AUDIT_JSON)
    (await import('node:fs')).writeFileSync(process.env.AUDIT_JSON, JSON.stringify(results))
}
