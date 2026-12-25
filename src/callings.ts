import type { Opponent } from './factions'
import type { Special } from './ordnance'
import { clamp, dealer, type Mission, type Skill, type Soldier, type Temperament } from './model'

// Who an enemy is, apart from the weapon he carries. A calling changes his
// training, his kit, where he starts and what he tries to do. The combat role
// still comes from the weapon, so teammates read him the same way as before.
type Profile = {
  many: string
  note: string
  trait: Temperament
  ops: number
  stats: Partial<Record<Skill, number>>
}
export const callings = {
  Sentry: {
    many: 'sentries',
    note: 'Holds a forward post until he meets someone.',
    trait: 'Watchful',
    ops: 3,
    stats: { Awareness: 3 },
  },
  Scout: {
    many: 'scouts',
    note: 'Light and quick. Goes round the side to find the squad.',
    trait: 'Watchful',
    ops: 6,
    stats: { Awareness: 3, Fitness: 3, Fieldcraft: 2, Marksmanship: -1 },
  },
  Raider: {
    many: 'raiders',
    note: 'Comes in from the flank with a stun grenade and keeps coming.',
    trait: 'Assertive',
    ops: 8,
    stats: { Composure: 2, Fitness: 3, Marksmanship: -1 },
  },
  Grenadier: {
    many: 'grenadiers',
    note: 'Carries a full pouch and throws early at anyone behind cover.',
    trait: 'Assertive',
    ops: 5,
    stats: { Fitness: 1, Marksmanship: -1 },
  },
  Sharpshooter: {
    many: 'sharpshooters',
    note: 'Watches from high or distant ground and moves after a few shots.',
    trait: 'Methodical',
    ops: 8,
    stats: { Marksmanship: 2, Fitness: -2 },
  },
  Heavy: {
    many: 'heavy gunners',
    note: 'Helmet, plates and a support gun. Slow, and hard to stop.',
    trait: 'Assertive',
    ops: 6,
    stats: { Composure: 1, Fitness: -3, Awareness: -2 },
  },
  Veteran: {
    many: 'veterans',
    note: 'An experienced leader who keeps the patrol together.',
    trait: 'Protective',
    ops: 16,
    stats: { Leadership: 4, Composure: 2 },
  },
  Conscript: {
    many: 'conscripts',
    note: 'Little training. Stays close to his friends and frightens easily.',
    trait: 'Cautious',
    ops: 0,
    stats: { Marksmanship: -3, Composure: -4, Awareness: -2, Fieldcraft: -2 },
  },
} as const satisfies Record<string, Profile>
export type Calling = keyof typeof callings

type Pouch = { frags: number; smokes: number; specials: Partial<Record<Special, number>> }
type Character = {
  // Relative numbers of each calling. Every force fights in its own way.
  mix: Partial<Record<Calling, number>>
  // What its grenadiers were given.
  special: Special
}
const professional: Character['mix'] = { Sentry: 2, Scout: 2, Raider: 3, Grenadier: 3, Conscript: 1 }
const militia: Character['mix'] = { Sentry: 3, Scout: 1, Raider: 1, Grenadier: 2, Conscript: 5 }
const characters: Record<Opponent, Character> = {
  Northstar: { mix: professional, special: 'stun' },
  Vympel: { mix: professional, special: 'incendiary' },
  'Home Guard': { mix: militia, special: 'concussion' },
  'Workers’ Front': { mix: militia, special: 'incendiary' },
  'Civil Guard': { mix: { Sentry: 5, Scout: 1, Grenadier: 4, Conscript: 3 }, special: 'gas' },
  'Red Hand': { mix: { Scout: 2, Raider: 5, Grenadier: 3, Conscript: 3 }, special: 'incendiary' },
  'Free Orna': { mix: { Sentry: 2, Scout: 5, Raider: 2, Conscript: 4 }, special: 'concussion' },
  USA: { mix: professional, special: 'stun' },
  USSR: { mix: professional, special: 'concussion' },
}
// Organisations that keep experienced leaders.
const trained: Opponent[] = ['Northstar', 'Vympel', 'USA', 'USSR', 'Red Hand']

// Other weapons on the same magazine. Faction exclusives stay off the field,
// so a captured rifle never skips the sponsor's own unlocks.
const arms = {
  short: [11, 14],
  line: [
    [10, 11, 12],
    [13, 14, 15],
  ],
  marksman: [16, 17, 18],
  support: [19, 20, 21],
}
type Kit = Pick<Soldier, 'gun' | 'plates' | 'medic' | 'demolition'>
export type PatrolKit = Kit & Pick<Soldier, 'calling'>

// Deal the whole patrol at once from the signed order, never from the battle's
// own random stream. The first and third weapons still identify the sponsor.
export function dealCallings(m: Mission, kits: Kit[]): PatrolKit[] {
  const { rng, pick } = dealer(m.seed, m.day, 0x3c9d21)
  const { mix } = characters[m.enemy]
  const names = (Object.keys(mix) as Calling[]).filter(
    // An attacking patrol leaves nobody behind on guard.
    (name) => name !== 'Sentry' || !m.defend,
  )
  const share = [0.6, 0.6, 0.7][m.level]
  const used: Partial<Record<Calling, number>> = {}
  const limit = Math.max(1, Math.ceil(kits.length / 4))
  function choose(index: number, family: number): Calling | undefined {
    const wanted = rng() < share
    const draw = rng()
    if (family === 2) return wanted || m.twist === 'Marksmen' ? 'Sharpshooter' : undefined
    // Two gunners in plates would be a wall. One is a problem to solve.
    if (family === 3) return wanted && m.level > 0 && !used.Heavy ? 'Heavy' : undefined
    if (!index) return trained.includes(m.enemy) && m.level > 0 && wanted ? 'Veteran' : undefined
    if (!wanted) return
    const open = names.filter((n) => n === 'Conscript' || (used[n] ?? 0) < limit)
    // Routine patrols are small. Leave the flanking parties to larger ones.
    const pool = m.level ? open : open.filter((n) => n !== 'Raider' && n !== 'Grenadier')
    let left = draw * pool.reduce((sum, n) => sum + mix[n]!, 0)
    return pool.find((n) => (left -= mix[n]!) < 0)
  }
  return kits.map((kit, i) => {
    const calling = kit.medic || kit.demolition ? undefined : choose(i, kit.gun)
    if (calling) used[calling] = (used[calling] ?? 0) + 1
    const other = rng() < 0.6
    const list =
      calling === 'Scout' || calling === 'Raider'
        ? [arms.short[kit.gun]]
        : kit.gun === 2
          ? arms.marksman
          : kit.gun === 3
            ? arms.support
            : arms.line[kit.gun]
    const swap = pick(list)
    const gun = i === 0 || i === 2 || calling === 'Conscript' || !other ? kit.gun : swap
    return {
      ...kit,
      gun,
      ...(calling ? { calling } : {}),
      ...(calling === 'Heavy' ? { plates: true } : {}),
    }
  })
}

// Applied after the ordinary draw for each skill, without a draw of its own.
export function trainFor(s: Soldier) {
  if (!s.calling) return
  const { stats, trait, ops } = callings[s.calling] as Profile
  for (const [k, n] of Object.entries(stats) as [Skill, number][])
    s.stats[k] = clamp(s.stats[k] + n, 3, 20)
  s.temperament = trait
  s.ops = ops
}

export function pouch(calling: Calling, enemy: Opponent): Pouch {
  const { special } = characters[enemy]
  const none = { frags: 0, smokes: 0, specials: {} }
  switch (calling) {
    case 'Grenadier':
      return { frags: 2, smokes: 0, specials: { [special]: 2 } }
    case 'Raider':
      return { frags: 0, smokes: 1, specials: { stun: 1 } }
    case 'Heavy':
      return { ...none, specials: { concussion: 1 } }
    case 'Veteran':
      return { ...none, frags: 1, smokes: 1 }
    case 'Sentry':
      return { ...none, frags: 1 }
    case 'Scout':
    case 'Sharpshooter':
      return { ...none, smokes: 1 }
    default:
      return none
  }
}

// "2 raiders · 1 sharpshooter", in the order the callings are listed.
export function callingCount(kits: PatrolKit[]) {
  return (Object.keys(callings) as Calling[]).flatMap((name) => {
    const n = kits.filter((k) => k.calling === name).length
    const one = name === 'Heavy' ? 'heavy gunner' : name.toLowerCase()
    return n ? [n + ' ' + (n === 1 ? one : callings[name].many)] : []
  })
}
