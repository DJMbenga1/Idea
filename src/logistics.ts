import type { Faction } from './factions'
import { freshArmor, type Armor } from './armor'
import type { Company } from './campaign'
import { post } from './ledger'
import { weaponFamily, acceptsMagazine, magazineKg, weapons, type Soldier } from './model'
import { grenadeKinds, sidearms, specialKinds, type Special } from './ordnance'

export const slots = [
  'Weapon',
  'Magazine',
  'Optic',
  'Brake',
  'Helmet',
  'Vest',
  'Radio',
  'Pack',
  'Dressing',
  'Trauma bag',
  'Charge',
  'Sidearm',
  'Sidearm magazine',
  'Grenade',
] as const
export type Slot = (typeof slots)[number]
export const calibers = ['7.62×39', '5.56×45', '7.62×51'] as const
export type Caliber = (typeof calibers)[number]
export function caliber(model: number) {
  const family = weaponFamily(model)
  return calibers[family === 3 ? 0 : family]
}
// The purchase fixes the issue grade. Changing clients cannot modify items
// already shipped, stored, issued or recorded in a replay.
export type Issue = { faction: Faction; grade: 1 | 2 }
export type Product = { slot: Slot | 'Ammo'; model: number; issue?: Issue }
export function tuning({ faction, grade }: Issue) {
  return {
    spread: (faction === 'USA' ? 8 : faction === 'Drevnik' ? 5 : 0) * grade,
    recoil: (faction === 'USSR' ? 10 : faction === 'Drevnik' ? 5 : 0) * grade,
  }
}
export const issueName = (issue: Issue) => issue.faction + (issue.grade === 2 ? ' · Elite' : ' · Select')
export const plateBonus = (grade = 0) => grade * 8
export const helmetBlock = (grade = 0) => 28 + grade * 4

export type Asset = {
  formerOwners?: { id: number; name: string; day: number; operation: string }[]
  id: string
  slot: Slot
  model: number
  holder?: number
  condition: number
  rounds: number
  armor?: Armor
  source: string
  issue?: Issue
}
export interface Stores {
  next: number
  items: Asset[]
  loose: Record<Caliber, number>
  sold: Record<string, number>
}

// Only deployment plans and the inspection model carry a snapshot. No mutable
// store references travel into a saved match or its replay.
export interface Equipment {
  serial?: string
  weaponTuning?: ReturnType<typeof tuning>
  opticFactor?: number
  brakeFactor?: number
  vestKg?: number
  vestGrade?: number
  helmetGrade?: number
  variants?: Partial<Record<Slot, number>>
  condition: number
  magazines: { id: string; rounds: number; capacity?: number }[]
  dressings: number
  traumaBag?: boolean
  charges?: number
  sidearm?: { model: number; condition: number; magazines: number[] }
  frags?: number
  smokes?: number
  specials?: Partial<Record<Special, number>>
  armor?: Armor
  helmet: number
  radio: boolean
  pack: boolean
  optic: boolean
  brake: boolean
  extraKg: number
}
export function emptyStores(): Stores {
  return { next: 1, items: [], loose: { '7.62×39': 0, '5.56×45': 0, '7.62×51': 0 }, sold: {} }
}

export const chargeKg = 1.5
export const bagKg = 1
const gear = {
  'Trauma bag': [
    'Trauma bag',
    240,
    bagKg,
    'Reusable. Medics treat casualties 25% faster. Requires dressings.',
  ],
  Charge: [
    'Breach charge',
    110,
    chargeKg,
    'Demolition only. Clears one obstructing crate or barricade section. Carry up to two.',
  ],
  Optic: ['4× optic', 340, 0.45, 'Reduces spread by 14%.'],
  Brake: ['Muzzle brake', 180, 0.2, 'Reduces recoil by 20%.'],
  Vest: ['Ballistic vest', 900, 6, 'Front and back plates retain local damage.'],
  Helmet: ['Steel helmet', 240, 1.2, 'Reduces head impact energy by up to 28%.'],
  Radio: ['Field radio', 310, 0.9, 'Enables squad calls and long-range orders.'],
  Pack: ['Field pack', 185, 1, 'Raises carrying capacity from 12 to 22 kg.'],
  Dressing: ['Field dressing', 28, 0.3, 'One treatment. Carry up to four.'],
  Sidearm: [
    'PM',
    260,
    0.73,
    'Service pistol. Drawn when the rifle is empty, jammed, or the fight is inside 7 m.',
  ],
  'Sidearm magazine': ['PM magazine', 18, 0.08, '9×18 · 8 rounds · sold loaded'],
  Grenade: ['Fragmentation grenade', 48, 0.6, 'Thrown 12–28 m. Blast and fragments. Can start a fire.'],
} as const
// Permanent unlocks in order of increasing sponsor trust. Model
// numbers are local to their slot, just like standard gear (model zero).
export const factionGear: Record<Faction, Product[]> = {
  USA: [
    { slot: 'Optic', model: 1 },
    { slot: 'Weapon', model: 4 },
    { slot: 'Helmet', model: 1 },
    { slot: 'Weapon', model: 5 },
  ],
  USSR: [
    { slot: 'Brake', model: 1 },
    { slot: 'Weapon', model: 6 },
    { slot: 'Vest', model: 1 },
    { slot: 'Weapon', model: 7 },
  ],
  Drevnik: [
    { slot: 'Pack', model: 1 },
    { slot: 'Weapon', model: 8 },
    { slot: 'Vest', model: 2 },
    { slot: 'Weapon', model: 9 },
  ],
}
type SpecialKit = {
  name: string
  price: number
  kg: number
  detail: string
  grade?: number
  capacity?: number
  factor?: number
}
const special: Partial<Record<Slot, SpecialKit[]>> = {
  Optic: [
    {
      name: 'Starfire 4×',
      price: 510,
      kg: 0.4,
      factor: 0.75,
      detail: 'Reduces spread by 25% when sighted.',
    },
  ],
  Helmet: [
    {
      name: 'PASGT helmet',
      price: 440,
      kg: 1.4,
      grade: 3,
      detail: 'Reduces head impact energy by up to 40%.',
    },
  ],
  Brake: [{ name: 'Buran brake', price: 320, kg: 0.23, factor: 0.65, detail: 'Reduces recoil by 35%.' }],
  Vest: [
    {
      name: '6B3 vest',
      price: 1340,
      kg: 7.4,
      grade: 3,
      detail: 'Heavy plates with 24% more resistance.',
    },
    {
      name: 'Civil Guard vest',
      price: 1150,
      kg: 4.2,
      grade: 1,
      detail: 'Light plates with 8% more resistance. Saves 1.8 kg.',
    },
  ],
  Pack: [
    {
      name: 'Drava patrol pack',
      price: 295,
      kg: 0.8,
      capacity: 26,
      detail: 'Raises carrying capacity to 26 kg.',
    },
  ],
}
function kit(item?: Pick<Asset, 'slot' | 'model'>) {
  return item?.model ? special[item.slot]?.[item.model - 1] : undefined
}

export function spec(product: Product) {
  const data = baseSpec(product)
  const { slot, issue } = product
  if (!issue) return data
  const { spread, recoil } = tuning(issue)
  const benefit =
    slot === 'Weapon'
      ? [spread && '−' + spread + '% spread', recoil && '−' + recoil + '% recoil']
          .filter(Boolean)
          .join(' · ')
      : slot === 'Vest'
        ? '+' + plateBonus(issue.grade) + '% plate resistance'
        : 'Up to ' + helmetBlock(issue.grade) + '% head impact protection'
  const detail = slot === 'Helmet' ? benefit : data.detail + ' · ' + benefit
  return { ...data, name: data.name + ' · ' + issueName(issue), detail }
}

const compatibleNames = weapons.map((_, model) =>
  weapons
    .filter((_, gun) => acceptsMagazine(gun, model))
    .map((w) => w.name)
    .join(' / '),
)
function baseSpec({ slot, model, issue }: Product) {
  const w = weapons[model]
  switch (slot) {
    case 'Weapon':
      return {
        name: w.name,
        price: w.price || 630,
        kg: w.weight,
        detail:
          w.type +
          ' · ' +
          caliber(model) +
          ' · ' +
          w.mag +
          ' rd · ' +
          w.speed +
          ' m/s · ' +
          (issue && tuning(issue).spread ? '' : Math.round(w.spread * 100) + '% spread · ') +
          (w.burst === 1 ? 'Single shot' : w.burst + '-shot burst'),
      }
    case 'Magazine':
      return {
        name: w.name + ' magazine',
        price: 35,
        kg: magazineKg(w.mag),
        detail: caliber(model) + ' · ' + w.mag + ' rounds · sold empty · ' + compatibleNames[model],
      }
    case 'Ammo':
      return {
        name: caliber(model) + ' × 60',
        price: 120,
        kg: 0,
        detail: compatibleNames[model],
      }
    case 'Sidearm': {
      const gun = sidearms[model] ?? sidearms[0]
      return {
        name: gun.name,
        price: gun.price,
        kg: gun.weight,
        detail:
          gun.type +
          ' · ' +
          gun.caliber +
          ' · ' +
          gun.mag +
          ' rd · drawn at close range or when the rifle cannot fire',
      }
    }
    case 'Sidearm magazine': {
      const gun = sidearms[model] ?? sidearms[0]
      return {
        name: gun.name + ' magazine',
        price: 18,
        kg: gun.magKg,
        detail: gun.caliber + ' · ' + gun.mag + ' rounds · sold loaded',
      }
    }
    case 'Grenade': {
      const grenade = grenadeKinds[model] ?? grenadeKinds[0]
      return { name: grenade.name, price: grenade.price, kg: grenade.kg, detail: grenade.detail }
    }
    default: {
      const variant = kit({ slot, model })
      if (variant) return variant
      const [name, price, kg, detail] = gear[slot as keyof typeof gear]
      return { name, price, kg, detail }
    }
  }
}
export function addAsset(
  c: Company,
  slot: Slot,
  source: string,
  model = 0,
  holder?: number,
  condition = 100,
  rounds = 0,
) {
  const id = 'BR-' + String(c.stores.next++).padStart(5, '0')
  const item: Asset = {
    slot,
    id,
    source,
    model,
    ...(holder == null ? {} : { holder }),
    condition,
    rounds: slot === 'Sidearm magazine' && !rounds ? (sidearms[model] ?? sidearms[0]).mag : rounds,
  }
  if (slot === 'Vest') {
    item.armor = freshArmor()
    for (const zones of Object.values(item.armor)) zones.fill(condition / 100)
  }
  c.stores.items.push(item)
  return item
}
export function initialIssue(c: Company, s: Soldier) {
  const source = 'Joining kit'
  for (const model of new Set([...s.guns, s.gun])) {
    const holder = model === s.gun ? s.id : undefined
    addAsset(c, 'Weapon', source, model, holder)
    for (let i = 0; i < 5; i++)
      addAsset(c, 'Magazine', source, weaponFamily(model), holder, 100, weapons[model].mag)
  }
  if (s.plates) addAsset(c, 'Vest', source, 0, s.id)
  for (const slot of ['Radio', 'Pack', 'Dressing'] as const) addAsset(c, slot, source, 0, s.id)
  const pistol = s.origin === 'United States' ? 1 : 0
  addAsset(c, 'Sidearm', source, pistol, s.id)
  addAsset(c, 'Sidearm magazine', source, pistol, s.id)
  addAsset(c, 'Sidearm magazine', source, pistol, s.id)
  addAsset(c, 'Grenade', source, 0, s.id)
  addAsset(c, 'Grenade', source, 1, s.id)
  if (s.medic) for (let i = 0; i < 2; i++) addAsset(c, 'Dressing', source, 0, s.id)
  s.guns = [s.gun]
}
export function provision(c: Company) {
  for (const s of c.team) initialIssue(c, s)
  // Before physical inventory, captured operators owned their entire weapon
  // collection. Preserve their purchases in stores when importing those saves.
  for (const { soldier: s } of c.captives ?? []) {
    initialIssue(c, s)
    for (const i of issued(c, s.id)) delete i.holder
    s.guns = []
    s.plates = false
  }
  addAsset(c, 'Helmet', 'Founding stock')
  addAsset(c, 'Dressing', 'Founding stock')
  addAsset(c, 'Dressing', 'Founding stock')
  c.stores.loose['7.62×39'] = 180
}
// Older companies used a 45-round RPK. Keep excess live cartridges as
// loose stock. For a battle in progress the snapshot owns these rounds
// until check-in, so defer the conversion until then.
export function reconcileMagazines(c: Company) {
  for (const m of c.stores.items) {
    if (m.slot !== 'Magazine' || m.model !== 3 || m.rounds <= weapons[3].mag) continue
    c.stores.loose[caliber(m.model)] += m.rounds - weapons[3].mag
    m.rounds = weapons[3].mag
  }
}
export const issued = (c: Company, id: number) => c.stores.items.filter((i) => i.holder === id)
export const mass = (item: Asset) =>
  spec(item).kg +
  item.rounds *
    (item.slot === 'Sidearm magazine'
      ? (sidearms[item.model]?.roundWeight ?? 0.01)
      : weapons[item.model].roundWeight)
export const weight = (items: Asset[]) => items.reduce((n, i) => n + mass(i), 0)
export function capacity(items: Asset[]) {
  const pack = items.find((i) => i.slot === 'Pack')
  return pack ? (kit(pack)?.capacity ?? 22) : 12
}
export const roundCount = (items: Asset[]) =>
  items.reduce((n, i) => n + (i.slot === 'Magazine' ? i.rounds : 0), 0)
export function kitProblem(items: Asset[]) {
  const gun = items.find((i) => i.slot === 'Weapon')
  if (!gun) return 'No weapon'
  if (!gun.condition) return 'Repair weapon'
  if (weight(items) > capacity(items) + 1e-8) return 'Over capacity'
  if (!roundCount(items)) return 'No loaded magazine'
  return ''
}
export function outfitted(c: Company, s: Soldier): Soldier {
  const items = issued(c, s.id)
  const get = (slot: Slot) => items.find((i) => i.slot === slot)
  const gun = get('Weapon')
  const vest = get('Vest')
  const helmet = get('Helmet')
  const armor = vest?.armor
  const variants = items.filter(kit).map((i) => [i.slot, i.model])
  const plates = kit(vest)
  const optic = get('Optic')
  const brake = get('Brake')
  const vestGrade = plates?.grade ?? vest?.issue?.grade
  const helmetGrade = kit(helmet)?.grade ?? helmet?.issue?.grade
  const specials = specialKinds.flatMap((kind) => {
    const n = items.filter((i) => i.slot === 'Grenade' && grenadeKinds[i.model]?.kind === kind).length
    return n ? [[kind, n] as const] : []
  })
  return {
    ...s,
    gun: gun?.model ?? 0,
    plates: !!armor,
    equipment: {
      serial: gun?.id,
      condition: gun?.condition ?? 0,
      ...(gun?.issue && { weaponTuning: tuning(gun.issue) }),
      ...(vestGrade && { vestGrade }),
      ...(helmetGrade && { helmetGrade }),
      ...(variants.length && { variants: Object.fromEntries(variants) }),
      ...(plates && { vestKg: plates.kg }),
      magazines: items
        .filter((i) => i.slot === 'Magazine')
        .map(({ id, rounds, model }) => ({ id, rounds, capacity: weapons[model].mag }))
        .sort((a, b) => b.rounds - a.rounds),
      traumaBag: !!get('Trauma bag'),
      charges: items.filter((i) => i.slot === 'Charge').length,
      ...(get('Sidearm') && {
        sidearm: {
          model: get('Sidearm')!.model,
          condition: get('Sidearm')!.condition,
          magazines: items
            .filter((i) => i.slot === 'Sidearm magazine' && i.model === get('Sidearm')!.model)
            .map((i) => i.rounds)
            .sort((a, b) => b - a),
        },
      }),
      frags: items.filter((i) => i.slot === 'Grenade' && i.model === 0).length,
      smokes: items.filter((i) => i.slot === 'Grenade' && i.model === 1).length,
      ...(specials.length && { specials: Object.fromEntries(specials) }),
      dressings: items.filter((i) => i.slot === 'Dressing').length,
      ...(armor ? { armor: structuredClone(armor) } : {}),
      helmet: helmet?.condition ?? 0,
      radio: !!get('Radio'),
      pack: !!get('Pack'),
      optic: !!optic,
      brake: !!brake,
      ...(optic?.model && { opticFactor: kit(optic)?.factor }),
      ...(brake?.model && { brakeFactor: kit(brake)?.factor }),
      extraKg: weight(
        items.filter((i) => ['Helmet', 'Radio', 'Pack', 'Optic', 'Brake'].includes(i.slot)),
      ),
    },
  }
}
export function syncIssue(c: Company, s: Soldier) {
  const items = issued(c, s.id)
  const gun = items.find((i) => i.slot === 'Weapon')
  s.gun = gun?.model ?? 0
  s.guns = gun ? [s.gun] : []
  s.plates = items.some((i) => i.slot === 'Vest')
}

// Preview and apply exactly the same exchange. Remove incompatible magazines
// on a weapon change and draw the fullest matching ones that fit.
export function exchange(c: Company, id: number, item: Asset) {
  const items = issued(c, id)
  const taking = item.holder == null
  const slot = item.slot
  const gun = items.find((i) => i.slot === 'Weapon')
  const group = items.filter((i) => i.slot === slot)
  let next = items.filter((i) => i !== item)
  if (taking) {
    if (slot === 'Magazine' && (!gun || !acceptsMagazine(gun.model, item.model)))
      return 'Weapon mismatch'
    if ((slot === 'Brake' || slot === 'Optic') && !gun) return 'Issue a weapon first'
    if (slot === 'Magazine' && group.length >= 8) return 'Eight magazines maximum'
    if (slot === 'Dressing' && group.length >= 4) return 'Four dressings maximum'
    if (slot === 'Charge' && group.length >= 2) return 'Two charges maximum'
    if (slot === 'Sidearm magazine') {
      const side = items.find((i) => i.slot === 'Sidearm')
      if (!side || side.model !== item.model) return 'Sidearm mismatch'
      if (group.length >= 3) return 'Three sidearm magazines maximum'
    }
    if (slot === 'Grenade' && group.filter((i) => i.model === item.model).length >= 2)
      return 'Two grenades of each kind maximum'
    if (
      slot !== 'Magazine' &&
      slot !== 'Dressing' &&
      slot !== 'Charge' &&
      slot !== 'Sidearm magazine' &&
      slot !== 'Grenade'
    )
      next = next.filter((i) => i.slot !== slot)
    next.push(item)
  } else if (item.holder !== id) return 'Already assigned'
  if (slot === 'Weapon') {
    next = next.filter((i) => {
      if (i.slot === 'Magazine') return taking && acceptsMagazine(item.model, i.model)
      if (i.slot === 'Optic' || i.slot === 'Brake') return taking
      return true
    })
  }
  if (slot === 'Sidearm') {
    next = next.filter((i) => i.slot !== 'Sidearm magazine' || (taking && i.model === item.model))
    if (taking) {
      let count = next.filter((i) => i.slot === 'Sidearm magazine').length
      const mags = c.stores.items
        .filter(
          (i) => i.slot === 'Sidearm magazine' && i.holder == null && i.model === item.model && i.rounds,
        )
        .sort((a, b) => b.rounds - a.rounds)
      for (const m of mags) {
        if (count >= 2) break
        if (weight(next) + mass(m) <= capacity(next)) {
          next.push(m)
          count++
        }
      }
    }
  }
  if (slot === 'Weapon' && taking) {
    {
      let count = next.filter((i) => i.slot === 'Magazine').length
      const mags = c.stores.items
        .filter(
          (i) =>
            i.slot === 'Magazine' &&
            i.holder == null &&
            acceptsMagazine(item.model, i.model) &&
            i.rounds,
        )
        .sort((a, b) => b.rounds - a.rounds)
      for (const m of mags) {
        if (count >= 5) break
        if (weight(next) + mass(m) <= capacity(next)) {
          next.push(m)
          count++
        }
      }
    }
  }
  if (weight(next) > capacity(next) + 1e-8) return 'Over capacity'
  return next
}
export function toggleIssue(c: Company, id: number, serial: string) {
  const s = c.team.find((v) => v.id === id)
  const item = c.stores.items.find((i) => i.id === serial)
  if (c.battle || !s || !item) return
  const next = exchange(c, id, item)
  if (typeof next === 'string') return
  for (const i of issued(c, id)) delete i.holder
  for (const i of next) i.holder = id
  syncIssue(c, s)
}
export function loadable(c: Company, m: Asset) {
  if (m.slot !== 'Magazine') return 0
  const w = weapons[m.model]
  const items = m.holder == null ? [] : issued(c, m.holder)
  const room = Math.floor((capacity(items) - weight(items) + 1e-8) / w.roundWeight)
  return Math.max(0, Math.min(room, w.mag - m.rounds, c.stores.loose[caliber(m.model)]))
}
export function loadRounds(c: Company, serial: string, unload = false) {
  const m = c.stores.items.find((i) => i.id === serial)
  if (c.battle || m?.slot !== 'Magazine') return
  const delta = unload ? -m.rounds : loadable(c, m)
  c.stores.loose[caliber(m.model)] -= delta
  m.rounds += delta
}
export function topUp(c: Company, id: number) {
  for (const i of issued(c, id)) if (i.slot === 'Magazine') loadRounds(c, i.id)
}
export const repairCost = (i: Asset) => Math.ceil(spec(i).price * (100 - i.condition) * 0.004)
export function repair(c: Company, serial: string) {
  const i = c.stores.items.find((v) => v.id === serial)
  if (c.battle || !i || i.condition === 100 || c.funds < repairCost(i)) return
  post(c, 'Service · ' + spec(i).name + ' ' + i.id, -repairCost(i))
  i.condition = 100
  if (i.armor) i.armor = freshArmor()
}
