import { finalOrders, finalist, held, territorial } from './war'
import { groups, resistance, targets, type Opponent } from './factions'
import { offerBonus } from './bonus'
import { forecast } from './environment'
import { lastFight, missionGround, type Site } from './sites'
import { applyTwist, dealTwist, twists, type Twist } from './twists'
import { nightOrder } from './civilDefence'
import { briefFront } from './frontline'
import { patrol } from './shortwave'
import { stations, cable } from './liaison'
import type { Company } from './campaign'
import { post } from './ledger'
import {
  clamp,
  dealer,
  missions,
  places,
  quote,
  random,
  rate,
  type Faction,
  type Mission,
} from './model'
import type { Outcome } from './sim'
import { mail } from './management'
import { orders, captureStory, sequels, type Task } from './operations'

export const districts = [
  {
    trade: 'Grain',
    source: 'Orna ferrymen',
    shelter: 'Parish hall',
    population: 18500,
    supply: 68,
    neighbors: [1, 3],
  },
  {
    trade: 'Fuel',
    source: 'Rail dispatchers',
    shelter: 'Station canteen',
    population: 9200,
    supply: 57,
    neighbors: [0, 2],
  },
  {
    trade: 'Ore',
    source: 'Mountain guides',
    shelter: 'Road crew hostel',
    population: 6400,
    supply: 38,
    neighbors: [1, 3],
  },
  {
    trade: 'Timber',
    source: 'Mill stewards',
    shelter: 'Union hall',
    population: 12700,
    supply: 63,
    neighbors: [0, 2],
  },
]
const policies = {
  'Open roads': 'Parliament lets civilian lorries cross militia checkpoints.',
  'Rail strike': 'Workers’ Front halts fuel trains. Vympel scouts take the yard.',
  Curfew: 'The Home Guard closes night markets and guides Northstar patrols.',
  'Relief corridors': 'Aid trucks restock shops. Families come home.',
  'General levy': 'Reservists report for duty. Mills and farms lose workers.',
}
type Policy = keyof typeof policies
export type Region = {
  supply: number
  displaced: number
  trust: number
  intel: number
  pressure: number
  lastAction: number
}
type Yesterday = Pick<Region, 'supply' | 'displaced' | 'trust' | 'pressure'> & { held?: Faction }
export interface World {
  previous?: Yesterday[]
  regions: Region[]
  guard: number
  policy: Policy
  until: number
  rivals: { name: string; client: Faction; wins: number; losses: number; map: number }[]
  dispatches: { day: number; map?: number; text: string; from?: string }[]
  commitment?: {
    site?: Site
    ground?: number
    due: number
    map: number
    client: Faction
    task: Task
    name: string
  }
  // What the register offered today and yesterday, so tomorrow can differ.
  board?: Job[]
  recent?: Job[]
}
type Job = Task | 'Capture'
const garrisonPressure = 78
const withdrawalPressure = 23
const direction = (army?: Faction) => (army === 'USA' ? 1 : army === 'USSR' ? -1 : 0)
export function startWorld(control: Company['control'], day: number): World {
  return {
    regions: districts.map(({ supply }, i) => ({
      supply,
      displaced: [180, 90, 260, 340][i],
      trust: 50,
      intel: 0,
      pressure: control[i] ? direction(control[i]) * 70 : [20, 0, 0, -20][i],
      lastAction: -1,
    })),
    guard: 50,
    policy: 'Open roads',
    until: day + 3,
    rivals: [
      { name: 'Northstar', client: 'USA', wins: 0, losses: 0, map: 2 },
      { name: 'Vympel Group', client: 'USSR', wins: 0, losses: 0, map: 1 },
    ],
    dispatches: [
      {
        day,
        from: 'Radio Drevnik',
        text:
          day === 1
            ? 'Foreign-backed militias clash on the Orna. The government calls for help.'
            : 'Orna district service resumes. Check local control before travel.',
      },
      {
        day,
        from: 'HQ',
        text: 'Liaison net open. USA on CEDAR. USSR on VOLNA. Drevnik on LINDEN.',
      },
    ],
  }
}
export const policyText = (w: World) => policies[w.policy]
function dispatch(c: Company, text: string, map?: number, from = 'HQ') {
  const list = c.world.dispatches
  list.unshift({ day: c.day, text, from, ...(map == null ? {} : { map }) })
  list.length = Math.min(48, list.length)
}
export const sourceCost = (r: Region) => 400 - 2 * r.trust
export function recruitSource(c: Company, map: number) {
  const r = c.world.regions[map]
  if (!r || c.battle || r.intel > 0 || c.funds < sourceCost(r)) return
  post(c, districts[map].source + ' · intelligence', -sourceCost(r))
  r.intel = 5
  dispatch(c, 'First report received. Contact good for five days.', map, districts[map].source)
}
// Dealer order is Orna, Atlantic, Volga, Karsk. Opening quotes are guaranteed.
export const supplyRoute = [3, 1, 2, 0]
export function freight(c: Company, network: number) {
  const r = c.world.regions[supplyRoute[network]]
  return c.day === 1 ? 0 : Math.round((60 - r.supply) / 3 + (50 - r.trust) / 5)
}

// The front has to move before isolated garrisons ask for air supply, and the
// offices only start hunting each other's couriers in the second week.
const opens: Partial<Record<Job, number>> = {
  'Supply drop': 4,
  'Demolition raid': 4,
  'Road interception': 8,
  'Signal hunt': 8,
}
function assignment(c: Company, m: Mission, assigned: Set<Job>): Task | undefined {
  const { map, client } = m
  const { policy, regions, recent } = c.world
  const r = regions[map]
  // Keep both opening patrols as simple capture jobs.
  if (c.day === 1 && !m.level) return
  const attacked = !!c.control[map] && c.control[map] === groups[m.enemy].backer
  // Lost here yesterday: the client wants it back, one way or another.
  const lost = attacked && r.lastAction === c.day - 1 ? 40 : 0
  const needs: [Job, number][] = [
    ['Convoy escort', 5 + (68 - r.supply) * 1.3],
    ['Facility protection', 6 + (map === 1 ? 16 : 0) + (policy === 'Rail strike' ? 16 : 0)],
    ['Village defense', 14 + (c.control[map] === client ? 16 : 0) + (55 - r.trust) * 0.7],
    ['Recovery', (attacked ? 24 : 12) + lost],
    ['VIP protection', policy === 'Curfew' || policy === 'General levy' ? 26 : 12],
    ['Reconnaissance', 19],
    [
      'Evacuation',
      r.displaced === 0
        ? -100
        : Math.min(24, r.displaced / 14) + (policy === 'Relief corridors' ? 14 : 0),
    ],
    ['Search and rescue', 8 + Math.abs(r.pressure) / 6 + (r.lastAction === c.day - 1 ? 8 : 0)],
    ['Supply drop', 14 + Math.max(0, 55 - r.supply) * 0.45 + (policy === 'Rail strike' ? 9 : 0)],
    ['Demolition raid', (attacked ? 20 : map === 3 || map === 1 ? 17 : 13) + lost],
    ['Road interception', (map === 1 || map === 3 ? 21 : 17) + (attacked ? 6 : 0)],
    ['Signal hunt', map === 0 || map === 2 ? 22 : 18],
  ]
  // A plain fight for one circle, now and then, without a route to learn.
  if (!m.level && !assigned.has('Capture')) needs.push(['Capture', 22])
  // Yesterday's register, the last fight and this week's work all count
  // against a repeat. A need has to be pressing to come straight back.
  const jobOf = (v: Mission): Job => v.task ?? 'Capture'
  const last = c.reports[0]?.record.plan.mission
  const lately = new Set(
    c.reports.filter((v) => c.day - v.day <= 3).map((v) => jobOf(v.record.plan.mission)),
  )
  const stale = (job: Job) =>
    (last && jobOf(last) === job ? 30 : lately.has(job) ? 18 : 0) + (recent?.includes(job) ? 14 : 0)
  const { rng } = dealer(m.seed, m.day, 0x713ca5)
  const [{ job }] = needs
    .filter(([job]) => !assigned.has(job) && c.day >= (opens[job] ?? 0))
    .map(([job, weight]) => ({ job, score: weight - stale(job) + rng() * 60 }))
    .sort((a, b) => b.score - a.score)
  return job === 'Capture' ? undefined : job
}
function applyBlackout<T extends Mission>(c: Company, m: T) {
  const order = nightOrder(c)
  if (order?.map === m.map) {
    const { siren, cut, circuit } = order
    m.blackout = { siren, cut, circuit }
  }
  return m
}

export function contracts(c: Company) {
  return assignments(c).map((m) => applyBlackout(c, m))
}

export const secondDayPay = 1600
const allTwists = Object.keys(twists) as Twist[]
function prepareMission(c: Company, m: Mission, used?: (Twist | undefined)[]) {
  const budget: Mission = {
    ...resistance(m, c.management.influence),
    sky: 1,
    // The opening day teaches the ordinary patrol.
    ...(m.day > 1 ? { drilled: 1 as const } : {}),
  }
  const dark = forecast(budget).light === 'Night' || nightOrder(c)?.map === m.map
  const twist = used && dealTwist(budget, dark, used)
  const order = applyTwist(
    briefFront(c, patrol(budget, c.world.regions[m.map].intel > 0)),
    twist,
    c.standing[m.client],
  )
  const bonus = offerBonus(order, c.reports[0]?.record.plan.mission.bonus?.kind)
  return { ...order, ...(bonus ? { bonus } : {}), ...missionGround(c, order) }
}

// A separate commission leaves all four daily offers available. Never
// replace a signed follow-up or force the player to take the ending.
export function finalMission(c: Company): Mission | undefined {
  const client = finalist(c)
  if (!client) return
  const { name, map, task, story } = finalOrders[client]
  const enemy =
    client === 'USA'
      ? 'Vympel'
      : client === 'USSR'
        ? 'Northstar'
        : c.management.influence.USA > c.management.influence.USSR
          ? 'Northstar'
          : 'Vympel'
  const base = 16000
  const adjustment = (base * rate(c.standing[client])) / 100
  return applyBlackout(
    c,
    prepareMission(c, {
      finale: true,
      client,
      task,
      enemy,
      name,
      map,
      story,
      level: 2,
      defend: orders[task].defend,
      location: places[map],
      count: 11 - held(c, client),
      adjustment,
      pay: base + adjustment,
      day: c.day,
      seed: (c.seed + c.day * 317 + 4 * 79) >>> 0,
    }),
  )
}

// Two-word names from the signals office. One long stride through the whole
// list keeps a name from coming back for more than a year of offers.
const first =
  'Cold Copper Quiet Late Paper Silver Broken Winter Second Hollow Amber Distant Iron Blue Empty Early Narrow Grey Hidden Slow White Rusted Double Open Salt Burnt Tall Lucky Borrowed Pale Bitter Northern Steady Folded Glass Heavy Sunday Wet Last Bright'.split(
    ' ',
  )
const second =
  'Lantern Ferry Orchard Ledger Signal Harbour Kettle Window Bridge Sparrow Anvil Candle Garden Hammer Station Ladder Whistle Meadow Compass Barrel Chapel Needle Harvest Mirror Button Furnace Letter Tower Saddle Anchor Curtain Magpie Shovel Thunder Valley Wagon Bell Cellar Fiddle Clover'.split(
    ' ',
  )
function codename(c: Company, slot: number) {
  const start = Math.floor(dealer(c.seed, 0, 0x1b873).rng() * 1600)
  const k = (start + (c.day * 4 + slot) * 611) % 1600
  return first[Math.floor(k / 40)] + ' ' + second[k % 40]
}

// Two different patrols can hold a checkpoint for the same sponsor. The one
// that beat the company there last time is still in the guardhouse.
function garrison(c: Company, m: Mission, backer: Faction): Opponent {
  const last = lastFight(c, m)?.record.plan.mission.enemy
  if (last && groups[last].backer === backer) return last
  if (groups[m.enemy].backer === backer) return m.enemy
  if (c.day === 1) return backer === 'USA' ? 'Northstar' : 'Vympel'
  const { pick } = dealer(m.seed, m.day, 0x2c1b3c)
  return pick(backer === 'USA' ? ['Northstar', 'Home Guard'] : ['Vympel', 'Workers’ Front'])
}

// Pick one of the three accounts of this kind of job, but not the one the
// player read the last time this client sent him on it.
function storyFor(c: Company, m: Mission) {
  const list: readonly string[] = (m.task ? orders[m.task].story : captureStory)[m.client]
  const last = c.reports.find(({ record: { plan } }) => {
    const old = plan.mission
    return old.task === m.task && old.client === m.client && !(old.rescue && !old.task)
  })?.record.plan.mission.story
  const { pick } = dealer(m.seed, m.day, 0x3c6ef3)
  return pick(list.filter((text) => !last?.startsWith(text)))
}

// A second day already agreed keeps its own client and size of job. Trade both
// with another district, so the board still has all three clients and one job of
// every size it was dealt.
function agree(list: Mission[], job: NonNullable<World['commitment']>) {
  const follow = list.find((m) => m.map === job.map)!
  const sized = list.find((m) => m.level === 1)
  if (sized && follow.level !== 1) {
    const { level, count } = follow
    Object.assign(follow, { level: 1, count: sized.count })
    Object.assign(sized, { level, count })
  }
  const other = list.find((m) => m !== follow && m.client === job.client)
  if (follow.client !== job.client) {
    if (other) other.client = follow.client
    follow.client = job.client
    for (const m of [follow, other])
      if (m) m.enemy = dealer(m.seed, m.day, 0x68e31d).pick(targets[m.client])
  }
  follow.name = job.name
  return follow
}

export function assignments(c: Company) {
  const chain = c.world.commitment
  const list = missions(c.day, c.rep, c.seed, c.standing)
  if (c.day > 1) list.forEach((m, slot) => (m.name = codename(c, slot)))
  const follow = chain && agree(list, chain)
  list.sort((a, b) => Number(b === follow) - Number(a === follow) || a.level - b.level)
  for (const m of list) {
    const held = c.control[m.map]
    // When a rival proxy holds the checkpoint, its network is the first target.
    if (held && held !== 'Drevnik' && held !== m.client) {
      m.enemy = garrison(c, m, held)
    } else if (c.day > 1 && m !== follow) {
      // Elsewhere, neither side's patrols keep the independent gunmen away.
      const { rng, pick } = dealer(m.seed, m.day, 0x4cf5ad)
      if (rng() < 0.2) m.enemy = pick(['Red Hand', 'Free Orna'])
    }
  }
  // The most depleted region gets first call on a convoy. Each office
  // covers a different need instead of posting four identical contracts.
  const assigned = new Set<Job>(chain ? [chain.task] : [])
  const priority = (m: Mission) => {
    const r = c.world.regions[m.map]
    if (r.lastAction === c.day - 1 && c.control[m.map] && c.control[m.map] === groups[m.enemy].backer)
      return -1
    return r.supply
  }
  for (const m of [...list].sort((a, b) => priority(a) - priority(b))) {
    const task = m === follow ? chain!.task : assignment(c, m, assigned)
    assigned.add(task ?? 'Capture')
    if (!task) {
      if (c.day === 1)
        m.story =
          m.client === 'USA'
            ? 'Militia scouts are marking targets at the Orna bridge. Secure the Karsk crossroads before their reinforcements arrive.'
            : 'A rival patrol is watching the river from Belov Mill. Clear the main hall so our trucks can cross.'
      else {
        m.defend = false
        m.story = storyFor(c, m)
        // The agreed second day may have traded size or client with this job.
        const base = quote(m.level, m.count)
        m.adjustment = Math.round((base * rate(c.standing[m.client])) / 100)
        m.pay = base + m.adjustment
      }
      continue
    }
    const r = c.world.regions[m.map]
    m.task = task
    m.defend = orders[task].defend
    m.rescue = task === 'Search and rescue'
    if (m === follow) m.stage = 2
    else if (m.level === 1) {
      // Every medium job on the first day teaches the two-day contract. After
      // that most of them are finished in one.
      const { rng, pick } = dealer(m.seed, m.day, 0x1f83d9)
      if (c.day === 1 || rng() < 0.4) {
        m.stage = 1
        m.next = pick(sequels[task].filter((v) => c.day + 1 >= (opens[v] ?? 0)))
      }
    }
    const district = districts[m.map]
    const context =
      task === 'Convoy escort'
        ? ' ' + district.trade + ' supply stands at ' + r.supply + '%.'
        : task === 'Evacuation'
          ? ' ' + r.displaced + ' residents are displaced.'
          : ''
    m.story = storyFor(c, m) + context
    const urgent = Math.max(0, 60 - r.supply) + Math.min(40, Math.floor(r.displaced / 15))
    const extra = (m.level ? Math.floor(urgent / 2) * 40 : 0) + (m === follow ? secondDayPay : 0)
    const base = quote(m.level, m.count, extra)
    m.adjustment = (base * rate(c.standing[m.client])) / 100
    m.pay = base + m.adjustment
  }
  // Quotes use budgeted manpower. Resolve the lane and sentry count once
  // for both receivers, the signed plan and the deployment preview.
  const used = [c.reports[0]?.record.plan.mission.twist]
  // Deal the changes to the larger jobs first, then return to the printed order.
  const signed = [...list].reverse().map((m) => {
    const order = prepareMission(c, m, used)
    if (order.twist) used.push(order.twist)
    // Two changed jobs on a board of four leave something ordinary to choose.
    if (used.length > 2) used.push(...allTwists)
    return order
  })
  return signed.reverse()
}

// Remember the register the player actually saw. Work it out once in the
// morning, because the day's own fight changes what every district needs.
export function postBoard(c: Company) {
  if (c.world.board) c.world.recent = c.world.board
  c.world.board = assignments(c).map((m) => m.task ?? 'Capture')
}

// The office withdraws a second day that was agreed and never fought.
export function lapse(c: Company) {
  const job = c.world.commitment
  if (!job) return
  c.standing[job.client] = clamp(c.standing[job.client] - 1, -4, 4)
  delete c.world.commitment
  mail(
    c,
    'Contract lapsed · ' + job.name,
    job.client + ' withdrew the second stage. Standing lost with that office.',
    'Contracts',
  )
}

// Keep a single morning-to-morning comparison. Include both the company's
// field result and the subsequent night, even if the player goes straight to bed.
function rememberFront(c: Company) {
  c.world.previous = c.world.regions.map(({ supply, displaced, trust, pressure }, map) => ({
    supply,
    displaced,
    trust,
    pressure,
    ...(c.control[map] ? { held: c.control[map] } : {}),
  }))
}
function moveFamilies(r: Region, map: number, delta: number) {
  r.displaced = clamp(r.displaced + delta, 0, districts[map].population)
}
const signed = (n: number) => (n > 0 ? '+' : '') + n
export function fieldImpact(
  c: Company,
  m: Mission,
  outcome: Outcome,
  destruction: number,
  leg = 0,
  share = 0,
) {
  rememberFront(c)
  const w = c.world
  const r = w.regions[m.map]
  const before = { ...r }
  const win = outcome === 'Secured'
  const partial = outcome === 'Partial rescue'
  const aid = m.rescue || m.task === 'Evacuation' || m.task === 'Village defense'
  if (territorial(m)) {
    const holder = win ? m.client : groups[m.enemy].backer
    if (!holder || outcome === 'Timed out') delete c.control[m.map]
    else c.control[m.map] = holder
    r.pressure = direction(c.control[m.map]) * garrisonPressure
  }
  r.lastAction = c.day
  const damage = Math.min(12, destruction * 2)
  // A failed evacuation still shelters the families on buses already dispatched.
  const buses = m.task === 'Evacuation' ? leg : 0
  // The district loses less when most of the work was done.
  const short = win ? 0 : 1 - share
  const trust = win ? (aid ? 13 : 4) : partial ? 5 : buses ? buses * 3 : -Math.round(9 * short)
  r.trust = clamp(r.trust + trust - damage)
  const relief =
    m.task === 'Convoy escort'
      ? 28
      : m.task === 'Facility protection'
        ? 18
        : m.task === 'Supply drop'
          ? 22
          : 5
  r.supply = clamp(r.supply + (win ? relief : partial ? 0 : -Math.round(12 * short)) - damage)
  const displaced = buses
    ? -80 * buses
    : win
      ? aid
        ? -240
        : -45
      : partial
        ? -65
        : Math.round(160 * short)
  moveFamilies(r, m.map, displaced + damage * 10)
  if (win) {
    const reports =
      m.task === 'Reconnaissance'
        ? 8
        : m.task === 'Signal hunt'
          ? 7
          : m.task === 'Road interception'
            ? 5
            : aid
              ? 4
              : 2
    r.intel = Math.max(r.intel, reports)
    if (m.task === 'Demolition raid') {
      const shift = m.client === 'Drevnik' ? -clamp(r.pressure, -14, 14) : direction(m.client) * 14
      r.pressure = clamp(r.pressure + shift, -100, 100)
    }
    if (m.task === 'VIP protection') {
      const shift = m.client === 'Drevnik' ? clamp(50 - w.guard, -12, 12) : direction(m.client) * 12
      w.guard = clamp(w.guard + shift)
    }
  }
  let note =
    'Trust ' +
    signed(r.trust - before.trust) +
    ' · Supply ' +
    signed(r.supply - before.supply) +
    ' · Displaced ' +
    signed(r.displaced - before.displaced)
  if (m.task === 'Evacuation') note += ' · Buses clear ' + buses + '/3'
  if (damage) note += ' · Includes structural damage'
  if (win && m.task === 'Demolition raid') note += ' · Enemy supply line cut'
  if (win && m.task === 'VIP protection')
    note +=
      m.client === 'Drevnik'
        ? ' · Council mediates between the parties'
        : ' · Parliament shifts toward ' + (m.client === 'USA' ? 'the Home Guard' : 'the Workers’ Front')
  if (r.intel > before.intel) note += ' · Sources active for ' + (r.intel - 1) + 'd after return'
  if (win && m.stage === 1) {
    // Orders signed before 0.40.0 never named the second day's job.
    const task = m.next ?? (m.task === 'Convoy escort' ? 'Facility protection' : 'Convoy escort')
    // Only one agreement can be open. Taking this one breaks any other due today.
    if (w.commitment && w.commitment.due <= c.day) lapse(c)
    w.commitment = {
      site: m.site,
      ...(m.ground ? { ground: m.ground } : {}),
      due: c.day + 1,
      client: m.client,
      map: m.map,
      name: m.name,
      task,
    }
    note += ' · Due tomorrow — ' + task
  } else if (m.stage === 2) delete w.commitment
  dispatch(c, m.name + ' · ' + note, m.map, cable(m))
  // Use the net number after damage, capped by the actual displaced population.
  const change = r.displaced - before.displaced
  if (change) {
    const message =
      change > 0
        ? 'We need beds for ' + change + ' more ' + (change === 1 ? 'person.' : 'people.')
        : 'We found shelter for ' + Math.abs(change) + (change === -1 ? ' resident.' : ' residents.')
    dispatch(c, message, m.map, districts[m.map].shelter)
  }
  return note
}

function parliament(c: Company) {
  const w = c.world
  const need = w.regions.reduce((sum, r) => sum + r.displaced, 0)
  const rng = random(c.seed ^ Math.imul(c.day, 0x54f13))
  const options: Policy[] = [
    w.guard >= 50 ? 'Curfew' : 'Rail strike',
    'General levy',
    need > 800 ? 'Relief corridors' : 'Open roads',
  ]
  const candidates = options.filter((p) => p !== w.policy)
  w.policy = candidates[Math.floor(rng() * candidates.length)]
  w.until = c.day + 3
  dispatch(c, policyText(w), undefined, 'Radio Drevnik')
}

// Orders resolve against yesterday's front. No sector can reinforce another
// with ground it has only just taken, and a fresh field result gets a respite.
export function nextMorning(c: Company) {
  const w = c.world
  // Freight and old saves use c.control as the authoritative checkpoint
  // owner. Reconcile a changed flag before applying overnight pressure.
  w.regions.forEach((r, map) => {
    const side = direction(c.control[map])
    if (side && r.pressure * side < withdrawalPressure) r.pressure = side * garrisonPressure
  })
  if (!w.regions.some((r) => r.lastAction === c.day - 1)) rememberFront(c)
  const rng = random(c.seed ^ Math.imul(c.day, 0x9e3779b1))
  if (c.day >= w.until) parliament(c)
  const front = { ...c.control }
  // More garrisons stretch an army's field reserves across the district.
  // This offsets the advantage of adjacent friendly sectors on a wide front.
  const overextension = 2 * Object.values(front).reduce((sum, army) => sum + direction(army), 0)
  const push = w.regions.map(() => 0)
  for (const rival of w.rivals) {
    const { map, client } = rival
    const r = w.regions[map]
    const roll = rng()
    const win =
      r.lastAction !== c.day - 1 && roll < 0.42 + r.supply / 400 + Math.min(0.14, rival.wins * 0.015)
    if (win) {
      rival.wins++
      push[map] += direction(client) * 31
      r.supply = clamp(r.supply + 6)
    } else rival.losses++
    dispatch(
      c,
      rival.name +
        (r.lastAction === c.day - 1
          ? ' stood down. Your company took the field.'
          : win
            ? ' reports the supply road open.'
            : ' reports the column turned back.'),
      map,
      stations[client].call,
    )
    const targets = districts[map].neighbors
    rival.map = targets[Math.floor(rng() * targets.length)]
  }
  let politics = 0
  w.regions.forEach((r, map) => {
    const roads = districts[map].neighbors
    const support = roads.reduce((sum, i) => sum + direction(front[i]), 0)
    const side = direction(front[map])
    const patrol = w.policy === 'Curfew' ? 7 : w.policy === 'Rail strike' ? -7 : 0
    const shift =
      push[map] -
      overextension +
      Math.round(rng() * 46 - 23) +
      support * 4 +
      patrol +
      Math.round((w.guard - 50) / 7)
    if (r.lastAction < c.day - 2) {
      r.pressure = clamp(r.pressure + shift - Math.round(r.pressure / 9), -100, 100)
      if (Math.abs(r.pressure) >= 55) c.control[map] = r.pressure > 0 ? 'USA' : 'USSR'
      // A government checkpoint sits between the two proxy networks.
      else if (side && r.pressure * side < withdrawalPressure) delete c.control[map]
    }
    const held = c.control[map]
    const change = front[map] !== held
    if (change)
      dispatch(
        c,
        held === 'USA'
          ? 'US-backed militia took the checkpoint.'
          : held === 'USSR'
            ? 'Soviet-backed militia took the checkpoint.'
            : 'Garrison withdrew. Sector contested.',
        map,
        'Radio Drevnik',
      )
    const relief = w.policy === 'Relief corridors'
    const disrupted = w.policy === 'Rail strike' || w.policy === 'General levy' || w.policy === 'Curfew'
    const traffic = roads.filter((i) => front[i] && front[i] === held).length
    const production = 4 + traffic + Math.round((60 - r.supply) / 8)
    r.supply = clamp(
      r.supply + production - (held ? 2 : 6) - (change ? 10 : 0) + (relief ? 6 : disrupted ? -4 : 0),
    )
    moveFamilies(
      r,
      map,
      (change ? 130 : held ? -32 : 26) + (r.supply < 40 ? 45 : 0) - (relief ? 100 : 0),
    )
    r.intel = Math.max(0, r.intel - 1)
    politics += direction(held) + (r.supply < 38 ? -1 : r.supply > 80 ? 1 : 0)
  })
  w.guard = clamp(w.guard + politics - Math.round((w.guard - 50) / 8), 5, 95)
}
