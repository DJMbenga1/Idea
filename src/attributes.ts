import { attributes, clamp, random, type Soldier, type Skill } from './model'

// Fitness remains the original stat key for endurance in saved battle plans.
// The separate fitness percentage is today's readiness.
export const disciplines = {
  Combat: [
    'Rifle proficiency',
    'Marksmanship',
    'Machine guns',
    'Explosives',
    'Medical',
    'Fieldcraft',
    'Stealth',
    'Weapon handling',
  ],
  Mental: [
    'Composure',
    'Decisions',
    'Leadership',
    'Awareness',
    'Discipline',
    'Courage',
    'Teamwork',
    'Adaptability',
  ],
  Physical: [
    'Strength',
    'Fitness',
    'Agility',
    'Reflexes',
    'Recovery',
    'Resilience',
    'Coordination',
    'Stamina',
  ],
} as const
export type Attribute = (typeof disciplines)[keyof typeof disciplines][number]
export type Additional = Exclude<Attribute, Skill>
export const labelOf = (k: Attribute) => (k === 'Fitness' ? 'Endurance' : k)
export const effects: Record<Attribute, string> = {
  'Rifle proficiency': 'Reduces shot dispersion with rifles and carbines.',
  Marksmanship: 'Steadies aim and shortens time to a deliberate shot.',
  'Machine guns': 'Improves accuracy with the RPK.',
  Explosives: 'Qualifies engineers to inspect damaged sites for a fee.',
  Medical: 'Shortens first aid, including self-treatment.',
  Fieldcraft: 'Aids equipment care, treatment and use of cover.',
  Stealth: 'Makes footsteps carry a shorter distance.',
  'Weapon handling': 'Speeds recoil recovery and clearing a jam.',
  Composure: 'Helps manage stress and recover under pressure.',
  Decisions: 'Reduces errors of judgment when choices are close.',
  Leadership: 'Helps transmit orders and rally nearby teammates.',
  Awareness: 'Helps locate, identify and remember threats.',
  Discipline: 'Helps maintain judgment under strain.',
  Courage: 'Raises the threshold for a breakdown.',
  Teamwork: 'Makes coordinating by radio faster.',
  Adaptability: 'Speeds learning when moving between specialties.',
  Strength: 'Offsets the movement cost of heavy equipment.',
  Fitness: 'Sustains pace over ground and reduces fatigue.',
  Agility: 'Improves acceleration, braking and turns.',
  Reflexes: 'Shortens reaction time to a new contact.',
  Recovery: 'Restores more fitness on days at base.',
  Resilience: 'Helps resist pressure and lasting injury.',
  Coordination: 'Limits the loss of balance while changing pace.',
  Stamina: 'Reduces the fatigue cost of movement.',
}
export const paths = {
  Rifleman: ['Rifle proficiency', 'Weapon handling'],
  Marksman: ['Marksmanship', 'Stealth'],
  Gunner: ['Machine guns', 'Strength'],
  Medic: ['Medical', 'Composure'],
  Scout: ['Fieldcraft', 'Awareness'],
  Engineer: ['Explosives', 'Discipline'],
  Commander: ['Leadership', 'Decisions'],
} as const satisfies Record<string, readonly Attribute[]>
export type Specialty = keyof typeof paths
export const specialties = Object.keys(paths) as Specialty[]
// A short professional history and a personal detail for each original face.
const records: [Specialty, string, string][] = [
  [
    'Commander',
    'Infantry platoon sergeant',
    'Taught night navigation before leaving the service. Keeps the map case his first section gave him.',
  ],
  [
    'Rifleman',
    'Airborne infantry signalman',
    'Worked his way through a radio repair course after discharge. Sends part of each pay packet to his younger brother.',
  ],
  [
    'Gunner',
    'Mechanised infantry gunner',
    'Spent two years instructing recruits. Still writes to the men from his first crew.',
  ],
  [
    'Scout',
    'Mountain border patrol',
    'Grew up near the Orna crossing. His family ran a workshop beside the mill before the war.',
  ],
  [
    'Engineer',
    'Railway engineer battalion',
    'Inspected bridges in winter. Keeps a notebook of the towns where his crews reopened a line.',
  ],
  [
    'Commander',
    'Marine infantry instructor',
    'Trained three successive intakes at the same depot. Plans to buy a small fishing boat when his contracts end.',
  ],
  [
    'Marksman',
    'Divisional shooting team',
    'Left the team to care for his father. Repairs watches between contracts.',
  ],
  [
    'Scout',
    'Northern reconnaissance patrol',
    'Guided lost hikers as a volunteer. Carries a compass with a cracked lid.',
  ],
  [
    'Rifleman',
    'Light infantry section',
    'Learned to drive on mountain roads. Saving to join his cousins in the haulage business.',
  ],
  [
    'Medic',
    'Field ambulance orderly',
    'Spent two seasons on an isolated aid post. Trades letters with the nurse who taught him there.',
  ],
  [
    'Engineer',
    'Construction and rescue company',
    'Supervised a bridge repair crew before going private. Carves small wooden birds on days off.',
  ],
  [
    'Medic',
    'Garrison medical section',
    'Started as a stretcher bearer. Keeps a list of books for a clinic he hopes to open.',
  ],
  [
    'Commander',
    'Reserve company instructor',
    'Led a flood relief detail late in his service. His children send him the cricket scores.',
  ],
  [
    'Gunner',
    'Motorised infantry crew',
    'Worked docks after discharge. Still shares a room with an old friend when on leave.',
  ],
  [
    'Marksman',
    'Infantry competition squad',
    'Worked as a gamekeeper between postings. Takes a battered field camera on every journey.',
  ],
  [
    'Scout',
    'Frontier observation post',
    'Learned to ski on long winter patrols. His last civilian job was surveying forest roads.',
  ],
]
export function biography(s: Soldier) {
  const [specialty, posting, bio] = records[s.face]
  const cycle = Math.floor(s.id / 16)
  const background = cycle
    ? [
        'After demobilisation he repaired lorries with his uncle. He still goes home for the harvest.',
        'A posting far from home left him with a taste for travel. He sends postcards to his old section.',
        'Worked night shifts on a freight line after leaving the service. Hopes to run a depot of his own.',
        'Spent a winter with a volunteer rescue party. Keeps their photograph inside his pay book.',
        'Turned down a desk job to work abroad. His family still keeps a place for him in the shop.',
      ][(s.face + cycle) % 5]
    : bio
  const years = Math.min(s.age - 19, 4 + ((s.id * 7 + 3) % 15))
  return { specialty, posting, bio: background, years }
}
export const core = (k: Attribute): k is Skill => attributes.some((v) => v === k)
export function issueSkills(s: Soldier) {
  if (s.skills) return
  const rand = random(Math.imul(s.id + 1, 901113) + 4897)
  const related: Record<Additional, Skill> = {
    'Rifle proficiency': 'Marksmanship',
    'Machine guns': 'Marksmanship',
    Explosives: 'Fieldcraft',
    Medical: 'Composure',
    Stealth: 'Fieldcraft',
    'Weapon handling': 'Marksmanship',
    Decisions: 'Awareness',
    Discipline: 'Composure',
    Courage: 'Composure',
    Teamwork: 'Leadership',
    Adaptability: 'Awareness',
    Strength: 'Fitness',
    Agility: 'Fitness',
    Reflexes: 'Awareness',
    Recovery: 'Fitness',
    Resilience: 'Composure',
    Coordination: 'Marksmanship',
    Stamina: 'Fitness',
  }
  const primary: readonly Attribute[] = paths[biography(s).specialty]
  const extra = {} as Record<Additional, number>
  for (const k of Object.keys(related) as Additional[]) {
    const bonus = primary.includes(k) ? 4 : 0
    extra[k] = clamp(Math.round(s.stats[related[k]] * 0.52 + 1 + rand() * 7 + bonus), 4, 19)
  }
  s.skills = extra
}
export function rating(s: Soldier, k: Attribute) {
  return core(k) ? s.stats[k] : (s.skills?.[k] ?? 12)
}
export function adjust(s: Soldier, k: Attribute, by: number) {
  const n = clamp(rating(s, k) + by, 1, 20)
  if (core(k)) s.stats[k] = n
  else {
    issueSkills(s)
    s.skills![k] = n
  }
  return n
}
// No extra modifiers on legacy plans or calibrated playground presets.
export const edge = (s: Soldier, k: Additional) => (s.skills?.[k] ?? 12) - 12
