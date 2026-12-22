import type { Placement } from './arena'
export const attributes = [
  'Marksmanship',
  'Composure',
  'Awareness',
  'Fitness',
  'Leadership',
  'Fieldcraft',
] as const
export type Skill = (typeof attributes)[number]
export const weapons = [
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
    name: 'M4A1',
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
    mag: 45,
    interval: 2,
    weight: 5.1,
  },
]
export const temperaments = ['Methodical', 'Assertive', 'Watchful', 'Cautious', 'Protective'] as const
export type Temperament = (typeof temperaments)[number]
export type TeamRole = 'Flexible' | 'Mover' | 'Guard'
export interface Soldier {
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
  focus: Skill
  progress: number
  training: boolean
}
const people = [
  ['Marek Voss', 'Poland', 38, 15, 17, 14, 13, 17, 14],
  ['Evan Hayes', 'United States', 30, 16, 13, 16, 16, 10, 12],
  ['Noah Cole', 'United Kingdom', 32, 13, 14, 11, 14, 11, 14],
  ['Anja Petric', 'Vardania', 28, 14, 11, 18, 13, 9, 15],
  ['Ivan Orlov', 'Bulgaria', 34, 12, 15, 10, 17, 13, 10],
  ['Louis Aubert', 'France', 46, 16, 15, 15, 10, 18, 17],
  ['Jiho Park', 'South Korea', 31, 18, 11, 14, 12, 10, 12],
  ['Lukas Berg', 'Norway', 36, 14, 16, 14, 14, 16, 12],
  ['Rafael Costa', 'Portugal', 25, 11, 10, 13, 17, 7, 13],
  ['Amina Traoré', 'Mali', 29, 13, 15, 16, 15, 10, 14],
  ['Pavel Novak', 'Czechia', 41, 14, 16, 11, 16, 12, 11],
  ['Karim Nasser', 'Lebanon', 32, 16, 13, 11, 15, 10, 14],
  ['Jack Reid', 'Australia', 48, 15, 17, 15, 10, 18, 16],
  ['Devin Reed', 'United States', 25, 12, 10, 14, 18, 9, 11],
  ['Nora Ryan', 'Ireland', 30, 15, 13, 17, 11, 13, 15],
  ['Filip Kral', 'Slovakia', 35, 15, 16, 12, 16, 10, 12],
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
  'Mira',
  'Boris',
  'Lucas',
  'Min',
  'Knut',
  'João',
  'Awa',
  'Tomas',
  'Rami',
  'Ian',
  'Mason',
  'Maeve',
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
export function role(s: Soldier, leader: number) {
  return s.id === leader ? 'Squad leader' : ['Rifleman', 'Assault', 'Marksman', 'Gunner'][s.gun]
}
export const ready = (s: Soldier) => !s.days && s.fitness >= 35
export const last = (s: Soldier) => s.name.split(' ').slice(1).join(' ')
export const cash = (n: number) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US')
export const clock = (seconds: number) =>
  [Math.floor(seconds / 60), Math.floor(seconds % 60)].map((n) => String(n).padStart(2, '0')).join(':')
export const date = (day: number) =>
  new Date(Date.UTC(2005, 2, 13 + day)).toLocaleDateString('en-GB', {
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
export type Order = 'Balanced' | 'Advance' | 'Hold' | 'Withdraw' | 'Reinforce'
export type Route = 'North' | 'Center' | 'South'
export interface Mission {
  defend: boolean
  name: string
  location: string
  client: string
  story: string
  count: number
  pay: number
  level: number
  map: number
  seed: number
  day: number
}
export type RadioMode = 'Full' | 'Reports' | 'Silent'
export type Coordination = 'Squad' | 'Pairs'
export interface Plan {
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
export interface Command {
  order: Order
  tick: number
}
export type Rules = '0.6.5' | '0.6.6' | '0.6.7' | '0.6.8' | '0.6.9' | '0.6.10'
export const currentRules: Rules = '0.6.10'
export interface RecordBattle {
  rules?: Rules
  plan: Plan
  commands: Command[]
  tick: number
}
export const places = ['Karsk Valley', 'Lesna Outskirts', 'Drava Pass']
const jobs = [
  [
    'Dustfall',
    'Karsk Cooperative',
    'Militia have closed the only road into the valley. Take the crossroads to reopen the supply route.',
  ],
  [
    'Iron Gate',
    'Civil Transit Authority',
    'A patrol is closing in on the rail depot. Hold the western approach until the morning convoy gets through.',
  ],
  [
    'Cold Front',
    'Ministry of Works',
    'Survey crews are stranded beyond the pass. Secure the approach so their vehicles can get through.',
  ],
  [
    'Hollow Pine',
    'Karsk Forestry',
    'Armed looters have moved into the logging district. Regain control of the access road.',
  ],
  [
    'Red Signal',
    'Eastern Telecom',
    'A service team is repairing the relay behind the depot. Protect the western approach until the work is done.',
  ],
  [
    'Last Light',
    'Drava Municipal Council',
    'The last bus out of the hills is due shortly. Retake the junction for the evacuation.',
  ],
  [
    'Crosswind',
    'Mountain Energy',
    'A field crew is waiting to repair a power line. Secure the crossroads before they arrive.',
  ],
  [
    'Broken Arrow',
    'Vardan Freight',
    'An armed group is moving on the rail yard. Keep control of the western approach while freight crews pull out.',
  ],
  [
    'Nightjar',
    'Frontier Logistics',
    'With the eastern road flooded, the old pass is the only route left. Reclaim the junction.',
  ],
]
export const rank = (rep: number) => Math.min(5, 1 + Math.floor(rep / 30))
export function missions(day: number, rep: number, seed: number) {
  return [0, 1, 2].map((level) => {
    const index = ((day - 1) * 2 + level) % jobs.length
    const [name, client, story] = jobs[index]
    const count = [2, 3 + rank(rep), 4 + 2 * rank(rep)][level]
    return {
      defend: index % 3 === 1,
      name,
      location: places[index % 3],
      client,
      story,
      count,
      pay: 600 + 900 * count + level * 400,
      level,
      map: index % 3,
      seed: (seed + day * 317 + level * 79) >>> 0,
      day,
    }
  })
}
