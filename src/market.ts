import { arsenalTier, influenceLead } from './factions'
import { fits } from './management'
import { freight } from './world'
import type { Company } from './campaign'
import { post } from './ledger'
import { arrival, book, receive, routes } from './freight'
import { factionGear, slots, spec, type Product, type Asset, type Issue, loadRounds } from './logistics'
import { random } from './model'

export const dealers = [
  { name: 'Orna Supply', note: 'Drevnik · immediate pickup' },
  { name: routes.USA.name, note: 'U.S. imports · rates follow U.S. standing', faction: 'USA' },
  { name: routes.USSR.name, note: 'Eastern imports · rates follow Soviet standing', faction: 'USSR' },
  { name: 'Karsk Surplus', note: 'Used equipment · limited lots, variable condition' },
] as const
const line = (slot: Product['slot'], ...models: number[]): Product[] =>
  models.map((model) => ({ slot, model }))
const catalogs: Product[][] = [
  [
    ...line('Ammo', 0, 1, 2),
    ...line('Magazine', 0, 1, 2, 3),
    ...line('Dressing', 0),
    ...line('Pack', 0),
    ...line('Radio', 0),
    ...line('Trauma bag', 0),
    ...line('Charge', 0),
    ...line('Sidearm', 0, 1),
    ...line('Sidearm magazine', 0, 1),
    ...line('Grenade', 0, 1),
  ],
  [
    ...line('Weapon', 1, 2),
    ...line('Vest', 0),
    ...line('Optic', 0),
    ...line('Ammo', 1, 2),
    ...line('Dressing', 0),
    ...line('Sidearm', 1),
    ...line('Sidearm magazine', 1),
    ...line('Grenade', 0, 1),
  ],
  [
    ...line('Weapon', 0, 3),
    ...line('Helmet', 0),
    ...line('Brake', 0),
    ...line('Ammo', 0),
    ...line('Pack', 0),
    ...line('Sidearm', 0),
    ...line('Sidearm magazine', 0),
    ...line('Grenade', 0, 1),
  ],
  [
    ...line('Weapon', 0, 1, 2, 3),
    ...slots.filter((s) => s !== 'Weapon' && s !== 'Magazine').map((slot) => ({ slot, model: 0 })),
    ...line('Sidearm', 1),
    ...line('Sidearm magazine', 1),
    ...line('Grenade', 1),
  ],
]
// Added in v0.43.0. These lots have their own keys and rolls, so an existing
// save keeps the stock and prices it already had today.
const newLot = 50
const newer: Product[][] = [
  // Orna sells rifles only with Civil Guard backing.
  line('Grenade', 2, 5),
  [...line('Weapon', 13, 14, 15, 16), ...line('Grenade', 3, 5)],
  [...line('Weapon', 10, 11, 19, 20), ...line('Grenade', 2, 4)],
  [...line('Weapon', 12, 17, 18, 21), ...line('Grenade', 3, 4)],
]
const civilGuard = [...line('Weapon', 0, 1), ...line('Vest', 0), ...line('Helmet', 0)]

export function supplier(network: number) {
  const dealer = dealers[network]
  return network === 0 ? 'Drevnik' : dealer && 'faction' in dealer ? dealer.faction : undefined
}

export function rivalTerms(c: Company, network: number) {
  const side = supplier(network)
  const balance = c.management.influence
  const lead = influenceLead(balance)
  if (!side || !lead || lead.leader === side) return
  const gap = balance[lead.leader] - balance[side]
  return { gap, markup: Math.round(90 * gap) }
}

export function supplyTerms(c: Company, network: number) {
  const faction = supplier(network)
  const lead = influenceLead(c.management.influence)
  if (!lead || !faction || lead.leader !== faction) return
  const issue: Issue = { faction, grade: lead.gap > 0.45 ? 2 : 1 }
  return { issue, discount: 5 + Math.round(25 * lead.gap), extra: 1 + Math.floor(4 * lead.gap) }
}

export function listings(c: Company, network: number, view: 'shop' | 'faction' = 'shop') {
  const dealer = dealers[network]
  if (!dealer) return []
  const seed = c.seed ^ Math.imul(c.day, 0x9e3779b1) ^ Math.imul(network, 0x85ebca6b)
  const daily = random(seed)
  const side = supplier(network)
  const rival = rivalTerms(c, network)
  const tier = side ? arsenalTier(c.management.arsenal[side]) : 0
  const standing = 'faction' in dealer ? c.standing[dealer.faction] : 0
  const terms = supplyTerms(c, network)
  // Append government stores so old sale keys keep their original meaning.
  const catalog = network === 0 && terms ? [...catalogs[0], ...civilGuard] : catalogs[network]
  function offer({ slot, model }: Product, index: number, required = 0) {
    // Exclusive lots have their own keys and rolls. Changing tabs, unlocking
    // a model or losing Civil Guard access never refreshes an existing lot.
    const lot = required ? 100 + required : index
    const separate = required > 0 || index >= newLot
    const key = [c.day, network, lot].join('-')
    const lotSeed = seed ^ Math.imul(lot + 1, 0x27d4eb2d)
    const rng = separate ? random(lotSeed) : daily
    const locked = required > tier
    const surplus = network === 3
    const condition =
      surplus && ['Weapon', 'Vest', 'Helmet', 'Sidearm'].includes(slot)
        ? 45 + Math.floor(rng() * 41)
        : 100
    const factor = surplus ? 0.44 + 0.17 * rng() : 1 + (rng() - 0.5) * 0.24 - standing * 0.04
    const base = spec({ slot, model }).price
    const opening = c.day === 1 && !surplus
    const rate = opening ? 1 : factor * (1 + freight(c, network) / 100)
    const adjustment = ((rival?.markup ?? 0) - (terms?.discount ?? 0)) / 100
    const price = Math.round(base * (surplus ? rate : Math.max(0.55, rate * 0.88) * (1 + adjustment)))
    const common = ['Ammo', 'Magazine', 'Dressing', 'Charge'].includes(slot)
    // Roll both values independently of sponsorship. Comparing two offers
    // must not reroll other goods when a sponsor guarantees this shipment.
    const unavailable = !opening && network !== 0 && rng() < (surplus ? 0.48 : 0.16 - standing * 0.03)
    const stock = surplus ? 1 : (common ? 9 : 2) + Math.floor(rng() * (common ? 9 : 3))
    let quantity = unavailable && !terms ? 0 : stock + (terms?.extra ?? 0) * (common ? 3 : 1)
    let withheld = false
    if (rival && quantity) {
      // Preserve access to basic resupply at Orna, even at maximum hostility.
      withheld = !common && random(lotSeed ^ 0x51eef)() < 0.55 * rival.gap
      quantity = withheld ? 0 : Math.max(1, Math.floor(quantity * (1 - 0.75 * rival.gap)))
    }
    const issue =
      terms && (slot === 'Weapon' || (!required && (slot === 'Vest' || slot === 'Helmet')))
        ? terms.issue
        : undefined
    return {
      key,
      slot,
      model,
      price,
      condition,
      issue,
      required,
      locked,
      withheld,
      left: locked ? 0 : Math.max(0, quantity - (c.stores.sold[key] ?? 0)),
    }
  }
  const exclusive = side ? factionGear[side].map((product, i) => offer(product, i, i + 1)) : []
  if (view === 'faction') return exclusive
  return [
    ...catalog.map((product, i) => offer(product, i)),
    ...newer[network].map((product, i) => offer(product, newLot + i)),
    ...exclusive.filter((o) => !o.locked),
  ]
}
// Immediate release of pre-positioned imports is available on mobilisation day.
// An order placed with the same dealer draws down the same finite allocation.
export function quotes(c: Company, network: number, price: number) {
  const dealer = dealers[network]
  if (!('faction' in dealer)) return [{ price, delivery: c.day }]
  const shipment = {
    price: c.day === 1 ? Math.round(price * 0.8) : price,
    delivery: arrival(c.day, dealer.faction),
  }
  return c.day === 1 ? [{ price, delivery: c.day }, shipment] : [shipment]
}

export function purchase(c: Company, network: number, key: string, scheduled = false) {
  const offer = listings(c, network).find((o) => o.key === key)
  if (c.battle || !offer || !fits(c, offer.slot) || offer.left <= 0) return
  const choices = quotes(c, network, offer.price)
  const quote = scheduled ? choices.find((q) => q.delivery > c.day) : choices[0]
  if (!quote || c.funds < quote.price) return
  const { slot, model, condition } = offer
  const dealer = dealers[network]
  const item = { slot, model, condition, price: quote.price, ...(offer.issue && { issue: offer.issue }) }
  c.stores.sold[key] = (c.stores.sold[key] ?? 0) + 1
  if ('faction' in dealer && quote.delivery > c.day) {
    const manifest = book(c, dealer.faction, item)
    post(c, manifest.id + ' · ' + dealer.name + ' · ' + spec(offer).name, -quote.price)
    return
  }
  post(c, dealer.name + ' · ' + spec(offer).name, -quote.price)
  return receive(c, item, dealer.name)
}
export const resale = (item: Asset) => Math.floor(spec(item).price * item.condition * 0.003)
export function sell(c: Company, serial: string) {
  const i = c.stores.items.find((i) => i.id === serial)
  if (!i || c.battle || i.holder != null || !resale(i)) return
  loadRounds(c, i.id, true)
  post(c, 'Karsk Surplus · sold ' + spec(i).name + ' ' + i.id, resale(i))
  c.stores.items.splice(c.stores.items.indexOf(i), 1)
}
