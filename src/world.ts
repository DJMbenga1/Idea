import { finalOrders, finalist, held, territorial } from './war'
import { groups, opposition, resistance } from './factions'
import { missionSite, type Site } from './sites'
import { nightOrder } from './civilDefence'
import { briefFront } from './frontline'
import { patrol } from './shortwave'
import { stations, cable } from './liaison'
import type { Company } from './campaign'
import { post } from './ledger'
import { clamp, missions, places, random, rate, type Faction, type Mission } from './model'
import type { Outcome } from './sim'
import { orders, type Task } from './operations'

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
  commitment?: { site?: Site; due: number; map: number; client: Faction; task: Task; name: string }
}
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

function assignment(c: Company, m: Mission, assigned: Set<Task>): Task | undefined {
  const { map, client } = m
  const { policy, regions } = c.world
  const r = regions[map]
  // Keep both opening patrols as simple capture jobs.
  if (c.day === 1 && !m.level) return
  const rng = random(m.seed ^ 0x713ca5)
  const attacked = !!c.control[map] && c.control[map] === groups[m.enemy].backer
  if (attacked && r.lastAction === c.day - 1 && !assigned.has('Recovery')) return 'Recovery'
  const needs: [Task, number][] = [
    ['Convoy escort', (68 - r.supply) * 1.3],
    ['Facility protection', (map === 1 ? 22 : 0) + (policy === 'Rail strike' ? 22 : 0)],
    ['Village defense', (c.control[map] === client ? 24 : 0) + (55 - r.trust)],
    ['Recovery', attacked ? 32 : 5],
    ['VIP protection', policy === 'Curfew' || policy === 'General levy' ? 30 : 7],
    ['Reconnaissance', 12],
    [
      'Evacuation',
      r.displaced === 0
        ? -100
        : Math.min(38, r.displaced / 14) + (policy === 'Relief corridors' ? 16 : 0),
    ],
    ['Search and rescue', Math.abs(r.pressure) / 4 + (r.lastAction === c.day - 1 ? 12 : 0)],
  ]
  // Once the front has moved, isolated garrisons request air supply and
  // both liaison offices start targeting the opposing supply network.
  if (c.day >= 4)
    needs.push(
      ['Supply drop', 12 + Math.max(0, 55 - r.supply) * 0.55 + (policy === 'Rail strike' ? 9 : 0)],
      ['Demolition raid', attacked ? 24 : map === 3 || map === 1 ? 13 : 6],
    )
  // In the second week the rival offices begin hunting each other's dispatches.
  if (c.day >= 8)
    needs.push(
      ['Road interception', (map === 1 || map === 3 ? 14 : 8) + (attacked ? 8 : 0)],
      ['Signal hunt', (map === 0 || map === 2 ? 14 : 8) + (r.intel ? 0 : 7)],
    )
  return needs
    .filter(([task]) => !assigned.has(task))
    .map(([task, weight]) => ({ task, score: weight + rng() * 48 }))
    .sort((a, b) => b.score - a.score)[0].task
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

function prepareMission(c: Company, m: Mission) {
  const order = briefFront(
    c,
    patrol(resistance(m, c.management.influence), c.world.regions[m.map].intel > 0),
  )
  return { ...order, site: missionSite(c, order) }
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

export function assignments(c: Company) {
  const chain = c.world.commitment
  const list = missions(c.day, c.rep, c.seed, c.standing).sort((a, b) => a.level - b.level)
  if (chain) {
    const m = list.find((m) => m.map === chain.map)!
    Object.assign(m, {
      client: chain.client,
      enemy: opposition(chain.client, c.day, 1),
      level: 1,
      count: list.find((j) => j.level === 1)!.count,
      name: chain.name,
    })
    list.splice(0, list.length, m)
  }
  // When a rival proxy holds the checkpoint, its network is the first target.
  for (const m of list) {
    const held = c.control[m.map]
    if (held && held !== 'Drevnik' && held !== m.client && groups[m.enemy].backer !== held)
      m.enemy = held === 'USA' ? 'Northstar' : 'Vympel'
  }
  // The most depleted region gets first call on a convoy. Each office
  // covers a different need instead of posting four identical contracts.
  const assigned = new Set<Task>()
  const priority = (m: Mission) => {
    const r = c.world.regions[m.map]
    if (r.lastAction === c.day - 1 && c.control[m.map] && c.control[m.map] === groups[m.enemy].backer)
      return -1
    return r.supply
  }
  for (const m of [...list].sort((a, b) => priority(a) - priority(b))) {
    const task = chain?.task ?? assignment(c, m, assigned)
    if (!task) {
      m.story =
        m.client === 'USA'
          ? 'Militia scouts are marking targets at the Orna bridge. Secure the Karsk crossroads before their reinforcements arrive.'
          : 'A rival patrol is watching the river from Belov Mill. Clear the main hall so our trucks can cross.'
      continue
    }
    const r = c.world.regions[m.map]
    assigned.add(task)
    m.task = task
    m.defend = orders[task].defend
    m.rescue = task === 'Search and rescue'
    if (m.level === 1) m.stage = chain ? 2 : 1
    const district = districts[m.map]
    const context =
      task === 'Convoy escort'
        ? district.trade + ' supply stands at ' + r.supply + '%. '
        : task === 'Evacuation'
          ? r.displaced + ' residents are displaced. '
          : ''
    m.story = context + orders[task].story[m.client]
    const urgent = Math.max(0, 60 - r.supply) + Math.min(40, Math.floor(r.displaced / 15))
    const base =
      600 +
      900 * m.count +
      m.level * 400 +
      (m.level ? Math.floor(urgent / 2) * 40 : 0) +
      (chain ? 1600 : 0)
    m.adjustment = (base * rate(c.standing[m.client])) / 100
    m.pay = base + m.adjustment
  }
  // Quotes use budgeted manpower. Resolve the lane and sentry count once
  // for both receivers, the signed plan and the deployment preview.
  return list.map((m) => prepareMission(c, m))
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
export function fieldImpact(c: Company, m: Mission, outcome: Outcome, destruction: number, leg = 0) {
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
  const trust = win ? (aid ? 13 : 4) : partial ? 5 : buses ? buses * 3 : -9
  r.trust = clamp(r.trust + trust - damage)
  const relief =
    m.task === 'Convoy escort'
      ? 28
      : m.task === 'Facility protection'
        ? 18
        : m.task === 'Supply drop'
          ? 22
          : 5
  r.supply = clamp(r.supply + (win ? relief : partial ? 0 : -12) - damage)
  const displaced = buses ? -80 * buses : win ? (aid ? -240 : -45) : partial ? -65 : 160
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
    const task = m.task === 'Convoy escort' ? 'Facility protection' : 'Convoy escort'
    w.commitment = { site: m.site, due: c.day + 1, client: m.client, map: m.map, name: m.name, task }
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
