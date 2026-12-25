// Watch complete battles for moments no soldier would choose. The observer
// reads ground truth, so it can compare what a man did with what was there.
// It never writes to the battle.
//
//   npx tsx scripts/humanStudy.ts [battles] [rules] [--show detector]
import { fork } from 'node:child_process'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { clear, distance, sight, type Point } from '../src/arena'
import { eyeHeight } from '../src/body'
import { takingRefuge } from '../src/human'
import { campaignRules, type Conditions, type Rules } from '../src/model'
import { defaults, fieldExercise, routes, toPlan } from '../src/scenario'
import { Battle, hz, type Unit } from '../src/sim'

export type Incident = { detector: string; run: number; time: number; who: string; detail: string }
export type Totals = Record<string, number>
const skies: Conditions[] = [
  { light: 'Day', weather: 'Clear' },
  { light: 'Dusk', weather: 'Rain', wind: 'North' },
  { light: 'Day', weather: 'Clear' },
  { light: 'Night', weather: 'Clear', wind: 'South' },
]
export const horizon = 150

// Runs 0-3 are skirmishes across the four maps. The next four use wide
// campaign terrain, and the pattern repeats with new seeds and setups.
export function scenario(run: number, rules: Rules = campaignRules) {
  const map = run % 4,
    round = Math.floor(run / 4)
  const setup = defaults(skies[(round + map) % 4])
  Object.assign(setup, { map, objective: (round + map) % 3, seed: 42822 + run * 7919 })
  for (const [side, squad] of setup.teams.entries()) {
    const size = [4, 6, 4, 5][round % 4]
    squad.roster = Array.from({ length: size }, (_, i) => ({
      ...squad.roster[i % 4],
      face: (side * 8 + i) % 16,
      level: (round + i) % 4,
      medic: i === 2,
    }))
    squad.route = routes[(run + side) % 3]
    squad.order = (['Balanced', 'Advance', 'Balanced', 'Hold'] as const)[(round + side * 2) % 4]
  }
  const base = toPlan(setup, true)
  const plan = round % 2 ? fieldExercise(base, 2 + (run % 4), 0, undefined, rules) : base
  return new Battle(plan, rules)
}

type Track = {
  title: string
  titles: { at: number; title: string }[]
  stances: number[]
  heading?: number
  headingAt: number
  open: number
  frozen: number
  stuck: number
  from: Point
  away: number
  crowd: number
  dry: number
  seenAt: Map<Unit, number>
  answered: Set<Unit>
  shots: number
  grenade: number
  fired: Set<string>
}
export function observe(b: Battle, run: number, seconds = horizon) {
  const incidents: Incident[] = []
  const totals: Totals = { battles: 1, manSeconds: 0, contactSeconds: 0, shots: 0, kills: 0 }
  const reactions: number[] = []
  const tracks = new Map<Unit, Track>()
  const add = (name: string, n = 1) => (totals[name] = (totals[name] ?? 0) + n)
  const report = (detector: string, u: Unit, detail: string) => {
    add(detector)
    incidents.push({ detector, run, time: b.time, who: b.name(u) + '#' + u.s.id, detail })
  }
  let quiet = 0
  while (!b.outcome && b.time < seconds) {
    b.step()
    const dt = 1 / hz
    const flying = b.ordnance.flying.filter((f) => f.kind === 'frag')
    let engaged = false
    for (const u of b.units) {
      if (u.reserve || u.down || u.convoyIndex != null || b.time < 2) continue
      let t = tracks.get(u)
      if (!t)
        tracks.set(
          u,
          (t = {
            title: '',
            titles: [],
            stances: [],
            headingAt: 0,
            open: 0,
            frozen: 0,
            stuck: 0,
            from: { x: u.x, y: u.y },
            away: 0,
            crowd: 0,
            dry: 0,
            seenAt: new Map(),
            answered: new Set(),
            shots: u.shots,
            grenade: -9,
            fired: new Set(),
          }),
        )
      add('manSeconds', dt)
      const visible = u.mind.contacts.filter((c) => c.visible)
      const foes = b.units.filter((v) => v.side !== u.side && !v.down && !v.reserve)
      const contact = visible.length > 0
      const busy =
        !!u.aid ||
        !!u.drag ||
        !!u.human.response ||
        u.stunnedUntil > b.time ||
        u.panickedUntil > b.time ||
        !!u.human.rally ||
        !!u.stair
      if (contact) {
        engaged = true
        add('contactSeconds', dt)
      }
      const exposed = foes.some(
        (v) =>
          distance(u, v) < 45 &&
          sight(b.boxes, b.terrain, v, u, eyeHeight(v, b.time), eyeHeight(u, b.time)),
      )
      // The same plan returning within three seconds is indecision, not judgment.
      const title = u.mind.options[0]?.title ?? ''
      if (title !== t.title) {
        const again = t.titles.find((v) => v.title === title && b.time - v.at < 3)
        if (again && !busy) report('dither', u, title + ' <- ' + t.title)
        if (t.title) t.titles.unshift({ title: t.title, at: b.time })
        t.titles.length = Math.min(t.titles.length, 3)
        t.title = title
        add('decisions')
      }
      if (u.stanceAt === b.time) {
        t.stances = t.stances.filter((v) => b.time - v < 3)
        t.stances.push(b.time)
        if (t.stances.length === 4) report('stanceFlicker', u, u.stance + ' · ' + u.state)
      }
      const speed = Math.hypot(u.velocity.x, u.velocity.y)
      if (u.moving && speed > 0.8) {
        const h = Math.atan2(u.velocity.y, u.velocity.x)
        if (t.heading == null || b.time - t.headingAt >= 0.5) {
          if (t.heading != null && b.time - t.headingAt < 1.2 && Math.cos(h - t.heading) < -0.5)
            report('aboutFace', u, title + ' · ' + u.state + ' · ' + u.mind.coverKind)
          t.heading = h
          t.headingAt = b.time
        }
      }
      // Upright, seen, seeing the enemy, and doing nothing about it.
      const standing =
        contact && exposed && !busy && !u.moving && u.stance === 'Standing' && b.time - u.lastShot > 1.5
      t.open = standing ? t.open + dt : 0
      if (Math.abs(t.open - 2) < dt / 2) report('statue', u, title + ' · ' + u.state)
      // Nothing useful for a long time while a visible enemy is in the lane.
      const passive =
        contact &&
        !busy &&
        !u.moving &&
        !u.pinned &&
        !u.reload &&
        !u.jam &&
        !takingRefuge(u) &&
        u.mag > 0 &&
        b.time - u.lastShot > 4
      t.frozen = passive ? t.frozen + dt : 0
      if (Math.abs(t.frozen - 4) < dt / 2)
        report(
          'idleInContact',
          u,
          title + ' · ' + u.state + ' · d=' + distance(u, visible[0]).toFixed(0),
        )
      if (u.moving) {
        t.stuck += dt
        if (t.stuck >= 2.5) {
          if (distance(u, t.from) < 0.5 && !u.stair)
            report('treadmill', u, title + ' · ' + u.state + ' · ' + u.stance)
          t.stuck = 0
          t.from = { x: u.x, y: u.y }
        }
      } else {
        t.stuck = 0
        t.from = { x: u.x, y: u.y }
      }
      // Back turned on a contact he knows is there.
      const known = visible[0]
      const turned =
        known && !busy && !u.moving && Math.cos(Math.atan2(known.y - u.y, known.x - u.x) - u.face) < 0
      t.away = turned ? t.away + dt : 0
      if (Math.abs(t.away - 1) < dt / 2) report('backTurned', u, title + ' · ' + u.state)
      const near = b.units.find(
        (v) =>
          v !== u &&
          v.side === u.side &&
          !v.down &&
          !v.reserve &&
          !u.aid &&
          !v.aid &&
          distance(u, v) < 0.75,
      )
      t.crowd = near ? t.crowd + dt : 0
      if (Math.abs(t.crowd - 2) < dt / 2) report('stacked', u, title + ' · with ' + b.name(near!))
      // An empty rifle in the open with the enemy looking at him.
      const dry = (u.reload > 0 || !u.mag) && exposed && contact && !u.moving && u.stance === 'Standing'
      t.dry = dry ? t.dry + dt : 0
      if (Math.abs(t.dry - 1.5) < dt / 2) report('openReload', u, title + ' · ' + u.state)
      // Run from a live grenade that landed close enough to see.
      const live = flying.find((f) => f.due - b.time < 0.8 && distance(u, { x: f.tx, y: f.ty }) < 5)
      if (live && b.time - t.grenade > 4) {
        t.grenade = b.time
        add('grenadeNear')
        if (!u.moving && u.stance === 'Standing') report('ignoredGrenade', u, title + ' · ' + u.state)
      }
      for (const v of foes) {
        const c = visible.some((c) => c.id === v.s.id)
        if (c && !t.seenAt.has(v)) t.seenAt.set(v, b.time)
      }
      if (u.shots > t.shots) {
        add('shots', u.shots - t.shots)
        const s = u.shotLog.at(-1)!
        const v = u.target
        if (v) {
          const at = t.seenAt.get(v)
          if (at != null && !t.answered.has(v)) {
            t.answered.add(v)
            reactions.push(b.time - at)
            if (b.time - at < 0.35) report('robotReflex', u, (b.time - at).toFixed(2) + 's')
          }
          if (v.down || v.human.surrendered) report('shotDowned', u, b.name(v))
        } else add('areaShots', u.shots - t.shots)
        const mate = b.units.find((m) => {
          if (m === u || m.side !== u.side || m.down || m.reserve) return false
          const dx = s.aim.x - u.x,
            dy = s.aim.y - u.y,
            n = Math.hypot(dx, dy)
          const along = ((m.x - u.x) * dx + (m.y - u.y) * dy) / n
          return (
            along > 0.8 &&
            along < n &&
            Math.abs((m.x - u.x) * dy - (m.y - u.y) * dx) / n < 0.45 &&
            !(s.deliberate != null) &&
            clear(b.boxes, u, m, 1.2)
          )
        })
        if (mate) report('muzzledMate', u, b.name(mate) + ' · ' + u.state)
        t.shots = u.shots
      }
    }
    quiet = engaged ? 0 : quiet + dt
    if (Math.abs(quiet - 45) < dt / 2) {
      add('stalemate')
      const u = b.units.find((v) => !v.down && !v.reserve)!
      incidents.push({
        detector: 'stalemate',
        run,
        time: b.time,
        who: b.name(u),
        detail: b.units
          .filter((v) => !v.down && !v.reserve)
          .map(
            (v) =>
              v.side +
              ':' +
              (v.mind.options[0]?.title ?? '') +
              '@' +
              v.x.toFixed(0) +
              ',' +
              v.y.toFixed(0),
          )
          .join(' | '),
      })
    }
  }
  for (const u of b.units) totals.kills += u.kills
  add(
    'friendlyHits',
    b.units.reduce((n, u) => n + u.friendlyHits.length, 0),
  )
  add('seconds', b.time)
  add('gold', Number(b.outcome === 'Secured'))
  add('red', Number(b.outcome === 'Defeated'))
  add('ongoing', Number(!b.outcome))
  add('down', b.units.filter((u) => u.down).length)
  return { incidents, totals, reactions }
}

export const detectors = [
  'dither',
  'stanceFlicker',
  'aboutFace',
  'statue',
  'idleInContact',
  'treadmill',
  'backTurned',
  'stacked',
  'openReload',
  'ignoredGrenade',
  'robotReflex',
  'shotDowned',
  'muzzledMate',
  'stalemate',
  'friendlyHits',
]
type Result = ReturnType<typeof observe>
async function main() {
  const args = process.argv.slice(2)
  const at = args.indexOf('--show')
  const show = at < 0 ? undefined : args.splice(at, 2)[1]
  const count = Number(args[0] ?? 32)
  const rules = (args[1] ?? campaignRules) as Rules
  const workers = Math.min(count, Math.max(1, availableParallelism()))
  const results: Result[] = []
  let next = 0
  await Promise.all(
    Array.from(
      { length: workers },
      () =>
        new Promise<void>((done, fail) => {
          const child = fork(fileURLToPath(import.meta.url), ['--worker', rules], {
            execArgv: process.execArgv,
          })
          const feed = () => (next < count ? child.send(next++) : child.disconnect())
          child.on('message', (r: Result) => (results.push(r), feed()))
          child.on('exit', (code) => (code ? fail(new Error('worker failed')) : done()))
          feed()
        }),
    ),
  )
  const totals: Totals = {}
  for (const r of results)
    for (const [k, v] of Object.entries(r.totals)) totals[k] = (totals[k] ?? 0) + v
  const reactions = results.flatMap((r) => r.reactions).sort((a, c) => a - c)
  const hours = totals.manSeconds / 60
  console.log(rules, '·', count, 'battles ·', hours.toFixed(0), 'soldier-minutes')
  console.table(
    Object.fromEntries(
      detectors.map((d) => [
        d,
        {
          total: totals[d] ?? 0,
          perSoldierMinute: Number(((totals[d] ?? 0) / hours).toFixed(3)),
        },
      ]),
    ),
  )
  const q = (p: number) => reactions[Math.floor(p * (reactions.length - 1))]?.toFixed(2)
  console.log('First shot after sighting · p10', q(0.1), '· median', q(0.5), '· p90', q(0.9))
  const { gold, red, ongoing, down, shots, areaShots, decisions, seconds, grenadeNear } = totals
  console.log({
    gold,
    red,
    ongoing,
    down,
    shots,
    areaShots,
    decisions,
    seconds: Math.round(seconds),
    grenadeNear,
  })
  if (show)
    for (const i of results
      .flatMap((r) => r.incidents)
      .filter((i) => i.detector === show)
      .sort((a, c) => a.run - c.run || a.time - c.time)
      .slice(0, 60))
      console.log('run ' + i.run + ' · ' + i.time.toFixed(2) + 's · ' + i.who + ' · ' + i.detail)
}
if (process.argv[2] === '--worker') {
  const rules = process.argv[3] as Rules
  process.on('message', (run: number) => process.send!(observe(scenario(run, rules), run)))
} else if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
