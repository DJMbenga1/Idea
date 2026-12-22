import { fits } from './management'
import { freight } from './world'
import type { Company } from './campaign'
import { post } from './ledger'
import { arrival, book, receive, routes } from './freight'
import { slots, spec, type Product, type Asset, loadRounds } from './logistics'
import { random } from './model'

export const dealers = [
  { name: 'Orna Supply', note: 'Local essentials · fresh stock daily' },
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
  ],
  [
    ...line('Weapon', 1, 2),
    ...line('Vest', 0),
    ...line('Optic', 0),
    ...line('Ammo', 1, 2),
    ...line('Dressing', 0),
  ],
  [
    ...line('Weapon', 0, 3),
    ...line('Helmet', 0),
    ...line('Brake', 0),
    ...line('Ammo', 0),
    ...line('Pack', 0),
  ],
  [
    ...line('Weapon', 0, 1, 2, 3),
    ...slots.filter((s) => s !== 'Weapon' && s !== 'Magazine').map((slot) => ({ slot, model: 0 })),
  ],
]
export function listings(c: Company, network: number) {
  const dealer = dealers[network]
  if (!dealer) return []
  const rng = random(c.seed ^ Math.imul(c.day, 0x9e3779b1) ^ Math.imul(network, 0x85ebca6b))
  const standing = 'faction' in dealer ? c.standing[dealer.faction] : 0
  return catalogs[network].map(({ slot, model }, index) => {
    const key = [c.day, network, index].join('-')
    const surplus = network === 3
    const condition =
      surplus && ['Weapon', 'Vest', 'Helmet'].includes(slot) ? 45 + Math.floor(rng() * 41) : 100
    const factor = surplus ? 0.44 + 0.17 * rng() : 1 + (rng() - 0.5) * 0.24 - standing * 0.04
    const base = spec({ slot, model }).price
    const opening = c.day === 1 && !surplus
    const price = opening
      ? base
      : Math.max(1, Math.round(base * factor * (1 + freight(c, network) / 100)))
    const common = ['Ammo', 'Magazine', 'Dressing', 'Charge'].includes(slot)
    const unavailable = !opening && network !== 0 && rng() < (surplus ? 0.48 : 0.23 - standing * 0.04)
    const quantity = unavailable
      ? 0
      : surplus
        ? 1
        : (common ? 6 : 1) + Math.floor(rng() * (common ? 9 : 3))
    return { key, slot, model, price, condition, left: quantity - (c.stores.sold[key] ?? 0) }
  })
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
  const item = { slot, model, condition, price: quote.price }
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
