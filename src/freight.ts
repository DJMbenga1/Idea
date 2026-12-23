import type { Foreign } from './factions'
// The 14 March emergency stocks are already in Orna. Later imports travel
// on scheduled services. No draw from the battle or daily market RNG.
import type { Company } from './campaign'
import { addAsset, caliber, spec, type Product } from './logistics'
import { roadClosure } from './frontline'
import { weaponFamily, cash, clamp, date, places, weapons } from './model'
import { post } from './ledger'

export const routes = {
  USA: {
    name: 'Atlantic Line',
    mode: 'Airlift',
    gate: 0,
    origin: 'Adriatic staging',
    departures: [0, 3, 5],
    opposite: 'USSR',
  },
  USSR: {
    name: 'Volga Export',
    mode: 'Rail freight',
    gate: 1,
    origin: 'Eastern railhead',
    departures: [1, 4, 6],
    opposite: 'USA',
  },
} as const
export const sponsors = ['USA', 'USSR'] as const
export type Cargo = Product & { condition: number; price: number }
export interface Manifest {
  id: string
  client: Foreign
  ordered: number
  arrival: number
  foreignJobs: number
  items: Cargo[]
  state: 'Booked' | 'Held' | 'Escorted' | 'Rerouted' | 'Received' | 'Returned'
  roadHold?: boolean
  reason?: string
  closed?: number
}
export const openFreight = (c: Company) => (c.freight ?? []).filter((f) => !f.closed)
export const slotsNeeded = (slot: Product['slot']) => (slot === 'Weapon' ? 4 : slot === 'Ammo' ? 0 : 1)
export const reserved = (c: Company) =>
  openFreight(c).reduce((n, f) => n + f.items.reduce((v, i) => v + slotsNeeded(i.slot), 0), 0)
export const invoice = (f: Manifest) => f.items.reduce((n, i) => n + i.price, 0)
export const refund = (f: Manifest) => Math.floor(invoice(f) * 0.8)
export const forwardingFee = (f: Manifest) => Math.max(40, Math.ceil(invoice(f) * 0.1))

export function contents(f: Manifest) {
  const grouped = new Map<string, number>()
  for (const item of f.items) {
    const name = spec(item).name
    grouped.set(name, (grouped.get(name) ?? 0) + 1)
  }
  return [...grouped].map(([name, n]) => (n > 1 ? n + ' × ' + name : name)).join(', ')
}

export function arrival(day: number, client: Foreign) {
  // Friday is day one. Each departure reaches the local depot next morning.
  const runs: readonly number[] = routes[client].departures
  while (!runs.includes((day - 1) % 7)) day++
  return day + 1
}

function customs(c: Company, client: Foreign, foreignJobs?: number) {
  const { gate, opposite } = routes[client]
  const { retainer, work, influence } = c.management
  if (c.control[gate] === opposite) return places[gate] + ' is under ' + opposite + ' control.'
  if (retainer?.client === opposite && retainer.until > c.day)
    return 'An exclusive ' + opposite + ' undertaking is in force.'
  if (c.standing[client] <= -2) return client + ' liaison standing is −2 or lower.'
  if (influence[opposite] - influence[client] >= 0.2)
    return 'The ' + opposite + ' desk has a clear influence lead.'
  if (foreignJobs != null && work[opposite] > foreignJobs)
    return 'Your company accepted payment from ' + opposite + ' while the goods were in transit.'
  return ''
}

export function clearance(c: Company, client: Foreign, foreignJobs?: number) {
  const gate = routes[client].gate
  const end = roadClosure(c, gate)
  return (
    customs(c, client, foreignJobs) ||
    (end ? places[gate] + ' road closed through ' + date(end) + '.' : '')
  )
}

// Recheck only road holds. A political dispute still needs a player's answer.
export function reopen(c: Company, id: string) {
  const f = held(c, id)
  if (!f?.roadHold || c.battle || roadClosure(c, routes[f.client].gate)) return false
  delete f.roadHold
  // Today's arrival pass will screen the shipment again before unloading it.
  f.state = 'Booked'
  delete f.reason
  return true
}

export function book(c: Company, client: Foreign, item: Cargo) {
  const id = (client === 'USA' ? 'AL' : 'VE') + '-' + String(c.day).padStart(3, '0')
  const freight = (c.freight ??= [])
  let f = freight.find((f) => f.id === id)
  if (!f) {
    f = {
      id,
      client,
      ordered: c.day,
      arrival: arrival(c.day, client),
      foreignJobs: c.management.work[routes[client].opposite],
      state: 'Booked',
      items: [],
    }
    freight.unshift(f)
  }
  f.items.push(item)
  return f
}

// Allocate inventory serials only on receipt. A pending consignment cannot be
// issued, sold, repaired or copied into a deployment snapshot.
export function receive(c: Company, item: Cargo, source: string) {
  const { slot, model, condition } = item
  if (slot === 'Ammo') {
    c.stores.loose[caliber(model)] += 60
    return
  }
  const asset = addAsset(c, slot, source, model, undefined, condition)
  if (item.issue) asset.issue = { ...item.issue }
  if (slot === 'Weapon')
    for (let i = 0; i < 3; i++)
      addAsset(c, 'Magazine', source, weaponFamily(model), undefined, 100, weapons[model].mag)
  if (slot === 'Sidearm')
    for (let i = 0; i < 2; i++) addAsset(c, 'Sidearm magazine', source, model)
  return asset
}
function unload(c: Company, f: Manifest) {
  for (const item of f.items) receive(c, item, routes[f.client].name + ' · ' + f.id)
  f.state = 'Received'
  f.closed = c.day
}

// One manifest per supplier per order day. The callback runs only when a
// shipment changes state, even after a save reload or a second morning check.
export function arrivals(c: Company, notify: (f: Manifest) => void) {
  if (!c.freight || c.battle) return
  for (const f of openFreight(c)) {
    if (f.arrival > c.day || f.state === 'Held') continue
    const reason = f.state === 'Booked' && clearance(c, f.client, f.foreignJobs)
    if (reason) {
      f.state = 'Held'
      f.reason = reason
      if (!customs(c, f.client, f.foreignJobs)) f.roadHold = true
    } else unload(c, f)
    notify(f)
  }
  c.freight = c.freight.filter((f) => !f.closed || c.day - f.closed < 14)
}

export function held(c: Company, id?: string) {
  return c.freight?.find((f) => f.id === id && f.state === 'Held')
}
export function resolveFreight(c: Company, id: string, key: string) {
  const f = held(c, id)
  if (!f || c.battle) return
  const opposite = routes[f.client].opposite
  if (key === 'declare') {
    const before = c.standing[opposite]
    c.standing[opposite] = clamp(before - 1, -4, 4)
    delete f.roadHold
    f.state = 'Escorted'
    f.arrival = c.day + 1
    return (
      f.id +
      ' assigned a military escort. Due tomorrow. ' +
      opposite +
      ' standing ' +
      before +
      ' → ' +
      c.standing[opposite] +
      '.'
    )
  }
  if (key === 'reroute') {
    const fee = forwardingFee(f)
    if (c.funds < fee) return
    post(c, 'Neutral freight agent · ' + id, -fee)
    delete f.roadHold
    f.state = 'Rerouted'
    f.arrival = c.day + 2
    return f.id + ' forwarded via neutral carrier for ' + cash(fee) + '. Allow two days.'
  }
  if (key === 'return') {
    delete f.roadHold
    f.state = 'Returned'
    f.closed = c.day
    post(c, 'Returned freight · ' + id, refund(f))
    return f.id + ' sent back. ' + cash(refund(f)) + ' credited after freight charges.'
  }
}
