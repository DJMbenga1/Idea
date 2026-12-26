import {
  factions,
  groups,
  opposition,
  targets,
  type Balance,
  type Faction,
  type Foreign,
  type Opponent,
} from './factions'
export type { Faction } from './factions'
import { dealCallings, type PatrolKit } from './callings'
import type { Box, Placement } from './arena'
export const attributes = [
  'Marksmanship',
  'Composure',
  'Awareness',
  'Fitness',
  'Leadership',
  'Fieldcraft',
] as const
export type Skill = (typeof attributes)[number]
export const standardWeapons = [
  {
    name: 'AKM',
    length: 0.98,
    kick: 0.024,
    penetration: 1,
    roundWeight: 0.016,
    type: 'Service rifle',
    price: 0,
    speed: 700,
    spread: 1,
    burst: 2,
    mag: 30,
    interval: 1.65,
    weight: 3.5,
  },
  {
    name: 'CAR-15',
    length: 0.86,
    kick: 0.016,
    penetration: 0.88,
    roundWeight: 0.012,
    type: 'Carbine',
    price: 1100,
    speed: 830,
    spread: 0.91,
    burst: 3,
    mag: 30,
    interval: 1.55,
    weight: 3,
  },
  {
    name: 'M14',
    length: 1.15,
    kick: 0.034,
    penetration: 1.25,
    roundWeight: 0.024,
    type: 'Marksman rifle',
    price: 1550,
    speed: 850,
    spread: 0.55,
    burst: 1,
    mag: 20,
    interval: 1.9,
    weight: 4.6,
  },
  {
    name: 'RPK',
    length: 1.19,
    kick: 0.021,
    penetration: 1.04,
    roundWeight: 0.016,
    type: 'Support gun',
    price: 1850,
    speed: 745,
    spread: 1.2,
    burst: 5,
    mag: 40,
    interval: 2,
    weight: 5.1,
  },
]
// Weapon IDs are stored in saves and recordings. Each new model shares a
// platform with a standard weapon for magazines, role, sound and animation.
const variants = [
  {
    family: 1,
    name: 'M16A2',
    type: 'Assault rifle',
    stock: 0x29372d,
    price: 1390,
    length: 1.0,
    weight: 3.5,
    speed: 925,
    spread: 0.74,
    kick: 0.014,
    penetration: 0.96,
  },
  {
    family: 2,
    name: 'M21',
    stock: 0x4f3525,
    price: 2010,
    length: 1.12,
    weight: 5.15,
    speed: 865,
    spread: 0.39,
    kick: 0.028,
    interval: 1.8,
  },
  {
    family: 0,
    name: 'AKMS',
    stock: 0x493633,
    price: 1120,
    length: 0.88,
    weight: 3.3,
    spread: 0.92,
    kick: 0.019,
    interval: 1.48,
  },
  {
    family: 3,
    name: 'Sokol-82',
    stock: 0x7d3921,
    price: 2080,
    weight: 5.5,
    speed: 775,
    spread: 1.06,
    kick: 0.016,
    burst: 6,
    interval: 1.86,
    penetration: 1.12,
  },
  {
    family: 1,
    name: 'Orna K-80',
    stock: 0x666338,
    price: 1270,
    length: 0.79,
    weight: 2.65,
    speed: 805,
    spread: 0.88,
    kick: 0.013,
    interval: 1.36,
  },
  {
    family: 2,
    name: 'Drava M83',
    stock: 0x656446,
    price: 1800,
    length: 1.04,
    weight: 3.95,
    speed: 835,
    spread: 0.51,
    kick: 0.029,
    interval: 1.6,
  },
  // Carried by every side from v0.43.0. Three more for each kind of soldier.
  {
    family: 0,
    name: 'Zastava M70',
    stock: 0x6b4427,
    price: 820,
    length: 0.94,
    weight: 3.85,
    speed: 720,
    spread: 0.94,
    kick: 0.022,
  },
  {
    family: 0,
    name: 'AMD-65',
    type: 'Short rifle',
    stock: 0x3f4447,
    price: 760,
    length: 0.85,
    weight: 3.2,
    speed: 670,
    spread: 1.12,
    kick: 0.025,
    burst: 3,
    interval: 1.42,
    penetration: 0.95,
  },
  {
    family: 0,
    name: 'Valmet Rk 62',
    stock: 0x33403a,
    price: 1240,
    length: 0.91,
    weight: 4.0,
    speed: 715,
    spread: 0.8,
    kick: 0.021,
    interval: 1.7,
  },
  {
    family: 1,
    name: 'FN FNC',
    type: 'Assault rifle',
    stock: 0x35393a,
    price: 1340,
    length: 1.0,
    weight: 3.8,
    speed: 915,
    spread: 0.8,
    kick: 0.014,
    interval: 1.6,
    penetration: 0.94,
  },
  {
    family: 1,
    name: 'XM177E2',
    type: 'Short carbine',
    stock: 0x2b2f31,
    price: 980,
    length: 0.76,
    weight: 2.6,
    speed: 790,
    spread: 1.04,
    kick: 0.018,
    interval: 1.34,
    penetration: 0.82,
  },
  {
    family: 1,
    name: 'L85A1',
    type: 'Bullpup rifle',
    stock: 0x4a5340,
    price: 1290,
    length: 0.79,
    weight: 4.3,
    speed: 920,
    spread: 0.72,
    kick: 0.012,
    burst: 2,
    interval: 1.66,
    penetration: 0.95,
  },
  {
    family: 2,
    name: 'M1A Match',
    stock: 0x7a4d29,
    price: 1880,
    length: 1.13,
    weight: 4.9,
    speed: 855,
    spread: 0.46,
    kick: 0.03,
    interval: 1.95,
  },
  {
    family: 2,
    name: 'Type 57',
    type: 'Battle rifle',
    stock: 0x5d3b22,
    price: 1290,
    weight: 4.5,
    speed: 840,
    spread: 0.64,
    kick: 0.035,
    interval: 1.75,
  },
  {
    family: 2,
    name: 'Drava M85',
    stock: 0x4d5138,
    price: 2140,
    length: 1.2,
    weight: 5.4,
    speed: 880,
    spread: 0.42,
    kick: 0.027,
    interval: 2.15,
    penetration: 1.32,
  },
  {
    family: 3,
    name: 'RPKS',
    stock: 0x53382b,
    price: 1760,
    length: 1.14,
    weight: 4.8,
    spread: 1.24,
    interval: 1.92,
  },
  {
    family: 3,
    name: 'Zastava M72',
    stock: 0x6b4427,
    price: 1990,
    length: 1.03,
    weight: 5.5,
    speed: 750,
    spread: 1.1,
    kick: 0.018,
    interval: 2.05,
  },
  {
    family: 3,
    name: 'Valmet M78',
    stock: 0x33403a,
    price: 2160,
    length: 1.06,
    weight: 4.95,
    speed: 720,
    spread: 1.14,
    kick: 0.018,
    burst: 7,
    interval: 2.2,
  },
]
export const weapons = [
  ...standardWeapons,
  ...variants.map((v) => ({ ...standardWeapons[v.family], ...v })),
]
export const weaponFamily = (model: number) => variants[model - standardWeapons.length]?.family ?? model
export const weaponStock = (model: number) => variants[model - standardWeapons.length]?.stock
// The 7.62×39 AKM and RPK accept each other's box magazines. A shared
// cartridge alone is not sufficient to establish magazine compatibility.
export function acceptsMagazine(gun: number, model: number) {
  const a = weaponFamily(gun)
  const b = weaponFamily(model)
  return a === b || (a === 0 && b === 3) || (a === 3 && b === 0)
}
// Nominal empty box mass in kilograms. The longer 40-round box has a
// heavier body. The old 45-round simulation retains its original mass.
export const magazineKg = (capacity?: number) => (capacity === 40 ? 0.26 : 0.18)
export const temperaments = ['Methodical', 'Assertive', 'Watchful', 'Cautious', 'Protective'] as const
export type Temperament = (typeof temperaments)[number]
export type TeamRole = 'Flexible' | 'Mover' | 'Guard'
export interface Recovery {
  part: import('./body').Part
  limb?: import('./body').Limb
  name: string
  severity: number
  days: number
  kind?: import('./wounds').WoundKind
  fieldCare?: 'dressed' | 'untreated' | 'none'
  need?: string
  infection?: boolean
  splinted?: boolean
  tourniquet?: boolean
  pressure?: boolean
  aggravated?: boolean
  late?: boolean
  operation?: string
  day?: number
}
export interface ServiceHistory {
  trauma: number
  guilt: number
  ptsd: boolean
  exposures: number
  lastLoss?: string
  rescues?: number
  counselledDay?: number
  shift?: { from: Temperament; day: number; reason: string }
  resentment: Record<number, number>
}
export type Force = 'PMC' | Foreign
export type Appearance = { force: Force; seed: number; portrait: number }
export interface Soldier {
  // Set on generated patrols only. See callings.ts.
  calling?: import('./callings').Calling
  // One extra grenade of this kind for a Playground soldier.
  pouch?: import('./ordnance').Special
  strike?: number
  stoodDown?: number
  ties?: import('./resolve').Allegiance
  intentions?: import('./convictions').Intentions
  appearance?: Appearance
  equipment?: import('./logistics').Equipment
  outlook?: import('./outlook').Outlook
  restDay?: boolean
  sleep?: import('./nights').Sleep
  prepared?: import('./drills').Prepared[]
  setback?: import('./drills').Setback
  course?: import('./school').Course
  links?: Record<number, import('./links').Link>
  habit?: import('./impressions').Habit
  recollections?: import('./impressions').Recollection[]
  character?: import('./social').Character
  identity?: import('./identity').Identity
  trust?: Record<number, number>
  partner?: number
  promiseEffect?: { nerve: number; deployments: number }
  history?: ServiceHistory
  medic?: boolean
  demolition?: boolean
  bonds?: Record<number, number>
  recovery?: Recovery[]
  sight?: { left: number; right: number }
  limits?: { limp?: boolean; grip?: boolean }
  buddy?: number
  role?: TeamRole
  temperament?: Temperament
  id: number
  face: number
  name: string
  age: number
  origin: string
  stats: Record<Skill, number>
  gun: number
  guns: number[]
  plates: boolean
  fee: number
  pay: number
  fitness: number
  morale: number
  injury: string
  days: number
  ops: number
  kills: number
  skills?: Record<import('./attributes').Additional, number>
  focus: import('./attributes').Attribute
  progress: number
  training: boolean
}
const people = [
  ['Marek Voss', 'Poland', 38, 15, 17, 14, 13, 17, 14],
  ['Evan Hayes', 'United States', 30, 16, 13, 16, 16, 10, 12],
  ['Noah Cole', 'United Kingdom', 32, 13, 14, 11, 14, 11, 14],
  ['Andrej Petric', 'Drevnik', 28, 14, 11, 18, 13, 9, 15],
  ['Ivan Orlov', 'Bulgaria', 34, 12, 15, 10, 17, 13, 10],
  ['Louis Aubert', 'France', 46, 16, 15, 15, 10, 18, 17],
  ['Jiho Park', 'South Korea', 31, 18, 11, 14, 12, 10, 12],
  ['Lukas Berg', 'Norway', 36, 14, 16, 14, 14, 16, 12],
  ['Rafael Costa', 'Portugal', 25, 11, 10, 13, 17, 7, 13],
  ['Moussa Traoré', 'Mali', 29, 13, 15, 16, 15, 10, 14],
  ['Pavel Novak', 'Czechoslovakia', 41, 14, 16, 11, 16, 12, 11],
  ['Karim Nasser', 'Lebanon', 32, 16, 13, 11, 15, 10, 14],
  ['Jack Reid', 'Australia', 48, 15, 17, 15, 10, 18, 16],
  ['Devin Reed', 'United States', 25, 12, 10, 14, 18, 9, 11],
  ['Sean Ryan', 'Ireland', 30, 15, 13, 17, 11, 13, 15],
  ['Filip Kral', 'Czechoslovakia', 35, 15, 16, 12, 16, 10, 12],
] as const
const surnames = [
  'Kowal',
  'Cooper',
  'Evans',
  'Jovic',
  'Dimitrov',
  'Mercier',
  'Choi',
  'Lund',
  'Silva',
  'Keita',
  'Svoboda',
  'Said',
  'Gibson',
  'Parker',
  'Burke',
  'Kovac',
]
const givenNames = [
  'Jakub',
  'Nathan',
  'Miles',
  'Stefan',
  'Boris',
  'Lucas',
  'Min',
  'Knut',
  'João',
  'Idrissa',
  'Tomas',
  'Rami',
  'Ian',
  'Mason',
  'Patrick',
  'Jan',
]
export function soldier(id: number): Soldier {
  const face = id % 16
  const [name, origin, age, ...values] = people[face]
  const cycle = Math.floor(id / 16)
  const rng = random(id * 8353)
  if (cycle > 0)
    for (let i = 0; i < values.length; i++)
      (values as number[])[i] = clamp(values[i] + Math.floor(rng() * 5) - 2, 7, 19)
  const stats = Object.fromEntries(attributes.map((a, i) => [a, values[i]])) as Record<Skill, number>
  const pay = 70 + 5 * (values.reduce<number>((a, b) => a + b, 0) - 70)
  return {
    id,
    face,
    name: id < 16 ? name : givenNames[face] + ' ' + surnames[(face + cycle - 1) % 16],
    origin,
    age,
    stats,
    gun: 0,
    guns: [0],
    plates: false,
    fee: pay * 10,
    pay,
    fitness: 100,
    morale: 85,
    injury: '',
    days: 0,
    ops: 0,
    kills: 0,
    focus: 'Marksmanship',
    progress: 0,
    training: false,
  }
}
export const weaponRoles = ['Rifleman', 'Assault', 'Marksman', 'Gunner'] as const
export function soldierRole(s: Pick<Soldier, 'medic' | 'demolition' | 'gun'>) {
  return s.medic ? 'Medic' : s.demolition ? 'Demolition' : weaponRoles[weaponFamily(s.gun)]
}
export function role(s: Soldier, leader: number) {
  if (!s.guns.length) return 'Unarmed'
  if (s.id === leader) return 'Leader · ' + soldierRole(s)
  return s.medic ? 'Field medic' : soldierRole(s)
}
export const ready = (s: Soldier) =>
  s.strike == null && !s.stoodDown && !s.restDay && !s.days && s.fitness >= 35
export const soldierNameLimit = 24
export function normalizeSoldierName(input: string) {
  return input.replace(/\s+/g, ' ').trim().slice(0, soldierNameLimit).trimEnd()
}
export const last = (s: Soldier) => s.name.slice(s.name.lastIndexOf(' ') + 1)
export const cash = (n: number) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US')
export const clock = (seconds: number) =>
  [Math.floor(seconds / 60), Math.floor(seconds % 60)].map((n) => String(n).padStart(2, '0')).join(':')
export const timecode = (s: number) =>
  clock(s) + '.' + (Math.floor(s * 100 + 0.00001) % 100).toString().padStart(2, '0')
export const date = (day: number) =>
  new Date(Date.UTC(1986, 2, 13 + day)).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
export const clamp = (n: number, min = 0, max = 100) => Math.min(max, Math.max(min, n))
export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
// Offers are dealt again on every render, so each choice needs its own private
// stream. The generator above is linear: neighbouring seeds would draw nearly
// the same first numbers. Stir the company, the day and the purpose together.
export function dealer(seed: number, day: number, salt: number) {
  let n = (Math.imul(seed ^ salt, 0x9e3779b1) ^ Math.imul(day, 0x85ebca6b)) >>> 0
  n = Math.imul(n ^ (n >>> 15), 0xc2b2ae35) >>> 0
  n = Math.imul(n ^ (n >>> 13), 0x27d4eb2f) >>> 0
  const rng = random((n ^ (n >>> 16)) >>> 0)
  return {
    rng,
    pick: <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)],
    shuffle<T>(list: readonly T[]) {
      const cards = [...list]
      for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1))
        ;[cards[i], cards[j]] = [cards[j], cards[i]]
      }
      return cards
    },
  }
}
export type Order = 'Balanced' | 'Advance' | 'Hold' | 'Withdraw' | 'Reinforce'
export type Route = 'North' | 'Center' | 'South'
export type ReserveTrigger = 'Contact' | 'Casualty' | 'Zone threatened'
export interface Mission {
  finale?: true
  site?: import('./sites').Site
  // Which survey of that site. Absent on the districts drawn before 0.40.0.
  ground?: number
  front?: import('./frontline').Front
  // Absent in previous saves and in fixed scenarios.
  blackout?: { siren: number; cut: number; circuit: 'Off' | 'Yard' | 'Hall' }
  patrol?: Route
  estimate?: number
  guided?: boolean
  task?: import('./operations').Task
  stage?: 1 | 2
  // The second day of a two-day contract, fixed when the first is offered.
  next?: import('./operations').Task
  // An optional goal with its own fee, judged once from the finished battle.
  bonus?: import('./bonus').Bonus
  // One change to the usual job. Absent on every order signed before 0.40.0.
  twist?: import('./twists').Twist
  // Weather can turn in the middle of the fight instead of at the start.
  sky?: 1
  // The patrol has specialists and the newer battle plans. Absent on every
  // order signed before 0.43.0.
  drilled?: 1
  rescue?: boolean
  defend: boolean
  name: string
  location: string
  client: Faction
  enemy: Opponent
  resistance?: number
  adjustment: number
  story: string
  count: number
  pay: number
  level: number
  map: number
  seed: number
  day: number
}
export function mixedPatrol(m: Mission, rules: Rules) {
  return (
    warfareRules(rules) &&
    warfareVersions[rules].roles >= 4 &&
    m.level > 0 &&
    m.count >= 3 &&
    !(m.rescue && !m.task)
  )
}

// Slot order matters. The last quarter may start in reserve, so put the
// specialists in the first element. Never draw from the battle's random stream.
function regularKit(
  m: Mission,
  index: number,
  rules: Rules,
): Pick<Soldier, 'gun' | 'plates' | 'medic' | 'demolition'> {
  const american = groups[m.enemy].backer === 'USA'
  const line = american ? 1 : 0
  const support = american ? 2 : 3
  const plates = m.level === 2 && index % 3 === 1
  const gun = m.level > 0 && index % 4 === 2 ? support : line
  if (index === 2 || !mixedPatrol(m, rules)) return { gun, plates }

  // Defend describes the player's job. The opposing force is attacking.
  const both = m.count >= 6 || (m.count === 5 && m.level === 2)
  if ((index === 1 && m.count >= 4) || (index === 3 && both) || (index === 6 && m.count >= 10)) {
    const breach = index === 3 ? !m.defend : m.defend
    return breach ? { gun: line, plates, demolition: true } : { gun: line, plates, medic: true }
  }
  // Fill the complementary line and support jobs around the faction's
  // regular carbine/rifle and its marksman/gunner in the third slot.
  const otherLine = m.count === 3 ? 1 : both ? 4 : 3
  if (index === otherLine) return { gun: american ? 0 : 1, plates }
  if (index === otherLine + 1) return { gun: american ? 3 : 2, plates }
  return { gun, plates }
}
// A signed twist can change what the patrol carries. The first and third men
// keep their usual weapons, so a report still identifies the sponsor.
function issuedKit(m: Mission, index: number, rules: Rules) {
  const kit = regularKit(m, index, rules)
  if (m.twist === 'Flak vests') return { ...kit, plates: index % 3 !== 0 }
  if (m.twist === 'Marksmen' && index !== 0 && index !== 2 && !kit.medic && !kit.demolition) {
    let before = 0
    for (let i = 1; i < index; i++) {
      const other = regularKit(m, i, rules)
      if (i !== 2 && !other.medic && !other.demolition) before++
    }
    if (before < 2) return { ...kit, gun: 2 }
  }
  return kit
}
export const drilledPatrol = (m: Mission, rules: Rules) =>
  !!m.drilled &&
  !(m.rescue && !m.task) &&
  warfareRules(rules) &&
  warfareVersions[rules].revision >= arsenalRevision
export function patrolKits(m: Mission, rules: Rules = campaignRules): PatrolKit[] {
  const kits = Array.from({ length: m.count }, (_, i) => issuedKit(m, i, rules))
  return drilledPatrol(m, rules) ? dealCallings(m, kits) : kits
}
export const patrolKit = (m: Mission, index: number, rules: Rules = campaignRules): PatrolKit =>
  drilledPatrol(m, rules) ? patrolKits(m, rules)[index] : issuedKit(m, index, rules)
export type RadioMode = 'Full' | 'Reports' | 'Silent'
export type Coordination = 'Squad' | 'Pairs'
// Persist the footprint and level, not live structural graphs or shot references.
export type Ruin = Pick<Box, 'x' | 'y' | 'w' | 'd' | 'kind' | 'part' | 'upper'>
export type Weather = 'Clear' | 'Rain' | 'Fog'
export type Wind = 'North' | 'East' | 'South' | 'West' | 'Calm'
export type Conditions = {
  light: 'Day' | 'Dusk' | 'Night'
  weather: Weather
  wind?: Wind
  front?: { weather: Weather; start: number }
}
export interface Preparation {
  pace: 'Normal' | 'Conserve' | 'Hustle'
  fire: 'Adaptive' | 'Deliberate' | 'Snap'
}
export interface Plan {
  preparations?: Record<number, Preparation>
  recovery?: import('./lifeline').RecoveryPlan
  operation?: import('./missionRoute').Operation
  // Missing on archived contracts and scripted drills.
  field?: {
    seed: number
    tier: number
    inherited: boolean
    expanded?: true
    ground?: number
    positions?: import('./arena').Point[]
  }
  engineers?: number[]
  reserveTrigger?: ReserveTrigger
  conditions?: Conditions
  ruins?: Ruin[]
  sector?: import('./sector').Sector
  relief?: boolean
  triageDrill?: boolean
  rescueDrill?: boolean
  perimeterDrill?: boolean
  deputies?: [number | null, number | null]
  coordination?: [Coordination, Coordination]
  radio?: [RadioMode, RadioMode]
  placements?: Placement[]
  adversary?: { team: Soldier[]; start: Order; route: Route }
  elimination?: boolean
  mission: Mission
  team: Soldier[]
  reserve: number
  route: Route
  start: Order
}
export type Command =
  | { order: 'Flare'; x: number; y: number; tick: number }
  | { order: 'Pickup'; route: Route; tick: number }
  | { order: Order; tick: number }
  | { order: 'Triage'; patient: number | null; tick: number }
export type Rules =
  | '0.6.5'
  | '0.6.6'
  | '0.6.7'
  | '0.6.8'
  | '0.6.9'
  | '0.6.10'
  | '0.6.11'
  | '0.6.12'
  | '0.7.0'
  | '0.7.1'
  | '0.7.2'
  | '0.7.3'
  | '0.8.0'
  | '0.8.1'
  | '0.8.2'
  | '0.8.3'
  | '0.8.4'
  | '0.9.0'
  | '0.9.1'
  | '0.9.2'
  | '0.9.3'
  | '0.9.4'
  | '0.9.5'
  | '0.9.6'
  | '0.9.5-visual'
  | '0.9.6-visual'
  | '0.9.7'
  | '0.9.8'
  | '0.9.9'
  | '0.10.0'
  | '0.10.1'
  | '0.10.2'
  | '0.10.3'
  | '0.11.0'
  | '0.11.1'
  | '0.12.0'
  | '0.12.1'
  | '0.12.2'
  | '0.13.0'
  | '0.14.0'
  | '0.15.0'
  | '0.16.0'
  | '0.17.0'
  | '0.18.0'
  | '0.19.0'
  | '0.20.0'
  | '0.21.0'
  | '0.22.0'
  | '0.23.0'
  | '0.22.0-open'
  | '0.23.0-wide'
  | '0.24.0'
  | '0.25.0'
  | '0.26.0'
  | '0.27.0'
  | '0.28.0'
  | '0.29.0'
  | '0.30.0'
  | '0.31.0'
  | '0.32.0'
  | '0.33.0'
  | '0.34.0'
  | '0.35.0'
  | '0.36.0'
  | '0.37.0'
  | '0.38.0'
  | '0.39.0'
  | '0.40.0'
  | '0.41.0'
  | '0.42.0'
  | '0.43.0'
  | '0.45.0'
  | '0.46.0'
export const campaignRules: Rules = '0.46.0'
// The role and squad AI branches developed independently. Only the combined
// rules enable both. Keep each recorded version's original feature set.
export const warfareVersions = {
  '0.10.0': { revision: 30, roles: 0 },
  '0.10.1': { revision: 31, roles: 1 },
  '0.10.2': { revision: 32, roles: 2 },
  '0.10.3': { revision: 33, roles: 3 },
  '0.11.0': { revision: 34, roles: 0 },
  '0.11.1': { revision: 35, roles: 0 },
  '0.12.0': { revision: 36, roles: 0 },
  '0.12.1': { revision: 37, roles: 3 },
  // Mixed patrols and equipment decisions shipped separately.
  '0.12.2': { revision: 37, roles: 4 },
  '0.13.0': { revision: 38, roles: 3 },
  '0.14.0': { revision: 39, roles: 4 },
  '0.15.0': { revision: 40, roles: 4 },
  '0.16.0': { revision: 41, roles: 4 },
  '0.17.0': { revision: 42, roles: 4 },
  '0.18.0': { revision: 43, roles: 4 },
  '0.19.0': { revision: 44, roles: 4 },
  '0.20.0': { revision: 45, roles: 4 },
  '0.21.0': { revision: 46, roles: 4 },
  '0.22.0': { revision: 47, roles: 4 },
  '0.23.0': { revision: 48, roles: 4 },
  // The two standalone previews branched before Ducking back and Divided loyalties.
  '0.22.0-open': { revision: 46, roles: 4 },
  '0.23.0-wide': { revision: 46, roles: 4 },
  '0.24.0': { revision: 49, roles: 4 },
  '0.25.0': { revision: 50, roles: 4 },
  '0.26.0': { revision: 51, roles: 4 },
  '0.27.0': { revision: 52, roles: 4 },
  '0.28.0': { revision: 53, roles: 4 },
  '0.29.0': { revision: 54, roles: 4 },
  '0.30.0': { revision: 55, roles: 4 },
  '0.31.0': { revision: 56, roles: 4 },
  '0.32.0': { revision: 57, roles: 4 },
  '0.33.0': { revision: 58, roles: 4 },
  '0.34.0': { revision: 59, roles: 4 },
  '0.35.0': { revision: 60, roles: 4 },
  '0.36.0': { revision: 61, roles: 4 },
  '0.37.0': { revision: 62, roles: 4 },
  '0.38.0': { revision: 63, roles: 4 },
  '0.39.0': { revision: 64, roles: 4 },
  '0.40.0': { revision: 65, roles: 4 },
  '0.41.0': { revision: 66, roles: 4 },
  '0.42.0': { revision: 67, roles: 4 },
  '0.43.0': { revision: 68, roles: 4 },
  '0.45.0': { revision: 70, roles: 4 },
  '0.46.0': { revision: 71, roles: 4 },
} as const
// From here on soldiers run, flinch, linger and shoot like frightened people.
// Every behaviour behind this gate leaves earlier recordings untouched.
export const humanRevision = 66
// Specialist grenades and enemy callings.
export const arsenalRevision = 68
export const lifelike = (b: { revision: number }) => b.revision >= humanRevision
// From 0.45.0 a man acts on what he has seen or been told himself, in his own
// time, and remembers it long enough to matter.
export const seasonedRevision = 70
export const seasoned = (b: { revision: number }) => b.revision >= seasonedRevision
export const warfareRules = (rules?: Rules): rules is keyof typeof warfareVersions =>
  rules != null && Object.hasOwn(warfareVersions, rules)
export const expandedFields = (rules: Rules) =>
  rules === '0.23.0-wide' || (warfareRules(rules) && warfareVersions[rules].revision >= 49)
// Fresh ground for each contract, with rivers, named places and more room.
export const surveyedFields = (rules: Rules) =>
  warfareRules(rules) && warfareVersions[rules].revision >= 65
export const openBattles = (rules: Rules) => rules === '0.22.0-open' || expandedFields(rules)
export const currentRules: Rules = '0.8.4'
export const livingRules = (rules: Rules) =>
  rules === '0.8.0' ||
  rules === '0.8.1' ||
  rules === '0.8.2' ||
  rules === '0.8.3' ||
  rules === '0.8.4' ||
  rules === '0.9.0' ||
  rules === '0.9.1' ||
  rules === '0.9.2' ||
  rules === '0.9.3' ||
  rules === '0.9.4' ||
  rules === '0.9.5' ||
  rules === '0.9.6' ||
  rules === '0.9.5-visual' ||
  rules === '0.9.6-visual' ||
  rules === '0.9.7' ||
  rules === '0.9.8' ||
  rules === '0.9.9' ||
  warfareRules(rules)
export interface RecordBattle {
  rules?: Rules
  plan: Plan
  commands: Command[]
  tick: number
}
export type Standing = Balance
export const armies = { USA: 'U.S. Army', USSR: 'Soviet Army' }
export const places = ['Karsk Valley', 'Lesna Depot', 'Drava Pass', 'Belov Mill']
const jobs = [
  [
    [
      'Dustfall',
      'Armor is massing beyond the valley. Take the crossroads before the first tanks reach the river.',
    ],
    [
      'Hollow Pine',
      'A field hospital is cut off east of Karsk. Clear the junction for the ambulance column.',
    ],
    ['Crosswind', 'A transport went down in the orchards. Hold the crossroads for the recovery crew.'],
  ],
  [
    [
      'Iron Gate',
      'The last fuel train is still loading. Defend the west entrance until it clears the yard.',
    ],
    [
      'Red Signal',
      'A radio crew is changing frequencies in the signal box. Hold the depot until the new link is up.',
    ],
    [
      'Static Line',
      'Our engineers are pulling the switches on the main line. Keep the depot in our hands.',
    ],
  ],
  [
    [
      'Cold Front',
      'A patrol controls the road to the radar station. Take the fork before our relief column arrives.',
    ],
    [
      'Last Light',
      'The high road is the last way out for our wounded. Secure the junction before nightfall.',
    ],
    [
      'Nightjar',
      'Fog has grounded the helicopters. Seize the mountain junction to open a resupply route.',
    ],
  ],
  [
    [
      'Sawmill',
      'Enemy scouts are using the mill to watch the river. Take the crossing inside the main hall.',
    ],
    [
      'Paper Trail',
      'Our courier left a cipher case in the turbine hall. Hold the central aisle for the pickup.',
    ],
    [
      'Black Water',
      'The dam controls are inside the mill. Secure the main floor before the river crossing floods.',
    ],
  ],
]
export const rankStep = 30
export const maxRank = 5
export const rank = (rep: number) => Math.min(maxRank, 1 + Math.floor(rep / rankStep))
export const rate = (standing: number) => standing * 5
// Routine work grows a little with the company. Hard work stays below the
// twelve soldiers a full company can field against it.
export const patrolCap = 12
export const finalCap = 14
const strengths = [
  [2, 2, 3, 3, 4],
  [4, 5, 6, 6, 7],
  [6, 7, 9, 10, 11],
]
// Every regular fee starts here. Hard jobs carry a premium on top of the
// rate per soldier, or the extra casualties would never be worth it.
export const quote = (level: number, count: number, extra = 0) =>
  600 + 900 * count + [0, 500, 2400][level] + extra

// Deal the hardest job around all four districts every four days without
// sending it to the same one twice in a row. Looking back one undisturbed deal
// is enough, because the swap never moves the last card.
function hardDistrict(seed: number, day: number) {
  const deal = (block: number) => (block < 0 ? [2] : dealer(seed, block, 0x51ab3d).shuffle([0, 1, 2, 3]))
  const block = Math.floor((day - 2) / 4)
  const maps = deal(block)
  if (maps[0] === deal(block - 1).at(-1)) [maps[0], maps[1]] = [maps[1], maps[0]]
  return maps[(day - 2) % 4]
}
// Hardest first, to match the district dealt above.
const boards = [
  { share: 0.5, levels: [2, 1, 0, 0] },
  { share: 0.25, levels: [2, 1, 1, 0] },
  { share: 0.15, levels: [1, 1, 0, 0] },
  { share: 0.1, levels: [2, 2, 1, 0] },
]
// One job per district and at least one from each client. The opening day is
// always the same. Later days are dealt from the company's own seed.
function openingBoard(day: number) {
  return [0, 1, 2, 0].map((level, slot) => {
    const client: Faction = slot === 1 ? 'Drevnik' : (Math.ceil(day / 2) + slot) % 2 ? 'USA' : 'USSR'
    return { level, map: slot, client, enemy: opposition(client, day, level) }
  })
}
function dailyBoard(seed: number, day: number) {
  const { rng, pick, shuffle } = dealer(seed, day, 0x2f6e2b1)
  let roll = rng()
  const { levels } = boards.find((b) => (roll -= b.share) < 0) ?? boards[0]
  const hard = hardDistrict(seed, day)
  const maps = [hard, ...shuffle([0, 1, 2, 3].filter((map) => map !== hard))]
  const clients = shuffle([...factions, pick(factions)])
  return maps.map((map, slot) => {
    const client = clients[slot]
    return { level: levels[slot], map, client, enemy: pick(targets[client]) }
  })
}
export function missions(
  day: number,
  rep: number,
  seed: number,
  standing: Standing = { USA: 0, USSR: 0, Drevnik: 0 },
): Mission[] {
  const board = day > 1 ? dailyBoard(seed, day) : openingBoard(day)
  return board.map<Mission>(({ level, map, client, enemy }, slot) => {
    const [name, story] = jobs[map][(day - 1) % jobs[map].length]
    const count = strengths[level][rank(rep) - 1]
    const base = quote(level, count)
    const adjustment = Math.round((base * rate(standing[client])) / 100)
    return {
      defend: map === 1,
      name,
      location: places[map],
      client,
      enemy,
      story,
      count,
      adjustment,
      pay: base + adjustment,
      level,
      map,
      seed: (seed + day * 317 + slot * 79) >>> 0,
      day,
    }
  })
}
