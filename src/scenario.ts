import {
  temperaments,
  attributes,
  missions,
  random,
  soldier,
  type Route,
  type TeamRole,
  type Temperament,
  type Plan,
  type RadioMode,
  type Appearance,
  type Force,
  type Coordination,
} from './model'
import { generateLooks, identity } from './wardrobe'
import type { Placement } from './arena'
import type { modes } from './ui'

export const maps = [
  ['Karsk Valley', 'Open fields · Farmhouses'],
  ['Lesna Depot', 'Freight yard · Barricades'],
  ['Drava Pass', 'Woodland · Elevated ridges'],
  ['Belov Mill', 'Interior · Multiple entrances'],
]
export const objectives = ['Capture', 'Defense', 'Elimination'] as const
export const rules = [
  'Control A alone for 12 seconds or defeat the opposing force.',
  'Gold defends A for one minute. Red needs 12 seconds of uncontested control.',
  'Take the opposing force out of action before 02:15. No capture zone.',
]
export const routes: Route[] = ['North', 'Center', 'South']
export const traits = temperaments
export const levels = ['Recruit', 'Regular', 'Veteran', 'Elite']
export type Slot = {
  deputy?: boolean
  buddy?: number
  role?: TeamRole
  face: number
  level: number
  gun: number
  plates: boolean
  trait: Temperament
}
export type Squad = {
  force?: Force
  appearanceSeed?: number
  cast?: Record<number, Appearance>
  coordination?: Coordination
  radio?: RadioMode
  roster: Slot[]
  route: Route
  order: (typeof modes)[number]
}
export interface Setup {
  placements?: Placement[]
  map: number
  objective: number
  seed: number
  teams: [Squad, Squad]
}
export const teamName = ['Gold', 'Red']
export function slot(i: number, side: number): Slot {
  const face = (side * 8 + i) % 16
  return { face, level: 1, gun: [1, 0, 3, 2][i % 4], plates: i === 0, trait: traits[i % 3] }
}
export function defaults(): Setup {
  const squad = (side: number): Squad => ({
    roster: Array.from({ length: 4 }, (_, i) => slot(i, side)),
    route: 'Center',
    order: 'Balanced',
  })
  return { map: 3, objective: 0, seed: 42822, teams: [squad(0), squad(1)] }
}
export function member(config: Slot, side: number) {
  const s = soldier(config.face)
  const rng = random(122 + config.face * 813)
  for (const k of attributes) s.stats[k] = [7, 11, 14, 17][config.level] + Math.floor(rng() * 4)
  s.ops = [0, 4, 12, 28][config.level]
  s.gun = config.gun
  s.plates = config.plates
  s.temperament = config.trait
  s.buddy = config.buddy
  s.role = config.role
  s.id += side * 100
  return s
}
export function toPlan(settings: Setup): Plan {
  const { teams, map, objective, seed } = settings
  const [a, b] = teams
  const gold = a.roster.map((s) => member(s, 0)),
    red = b.roster.map((s) => member(s, 1))
  // Keep existing identities when adding a soldier or regenerating just one team.
  const original = !a.appearanceSeed && (!a.force || a.force === 'PMC')
  const assigned = original ? [...gold] : []
  const squads = [
    { squad: a, people: gold, force: a.force ?? ('PMC' as const) },
    { squad: b, people: red, force: b.force ?? ('USSR' as const) },
  ].slice(original ? 1 : 0)
  for (const { squad, people, force } of squads) {
    for (const s of people) {
      const saved = squad.cast?.[s.id]
      if (
        saved?.force === force &&
        !assigned.some((other) => identity(other).portrait === saved.portrait)
      ) {
        s.appearance = saved
        assigned.push(s)
      }
    }
  }
  for (const { squad, people, force } of squads) {
    const fresh = people.filter((s) => !s.appearance)
    generateLooks(fresh, force, squad.appearanceSeed ?? 0, assigned)
    assigned.push(...fresh)
  }
  const deputy = (team: Squad, side: number) => {
    if (team.coordination === 'Pairs') return null
    const assigned = team.roster.find((v, i) => i > 0 && v.deputy)
    return assigned ? member(assigned, side).id : null
  }
  return {
    deputies: [deputy(a, 0), deputy(b, 1)],
    coordination: [a.coordination ?? 'Squad', b.coordination ?? 'Squad'],
    radio: [a.radio ?? 'Full', b.radio ?? 'Full'],
    placements: settings.placements,
    mission: {
      ...missions(1, 0, seed)[0],
      seed,
      map,
      defend: objective === 1,
      count: b.roster.length,
      name: maps[map][0],
    },
    team: gold,
    reserve: 0,
    route: a.route,
    start: a.order,
    adversary: { team: red, route: b.route, start: b.order },
    elimination: objective === 2,
  }
}

// Save the unchanged men by permanent ID, including the other team.
// A new appearance seed discards only that squad's previous cast.
export function changeSquad(setup: Setup, plan: Plan, side: number, next: Squad): Setup['teams'] {
  const teams: Setup['teams'] = [...setup.teams]
  teams[side] = next
  for (const [i, people] of [plan.team, plan.adversary!.team].entries()) {
    const squad = teams[i],
      old = setup.teams[i]
    const regenerate = squad.force !== old.force || squad.appearanceSeed !== old.appearanceSeed
    const cast: Record<number, Appearance> = {}
    if (!regenerate) for (const man of people) if (man.appearance) cast[man.id] = man.appearance
    teams[i] = { ...squad, cast }
  }
  return teams
}

// Pairing is mutual. Reconnect the two former partners, preserving everyone
// else's assignments and keeping deployment and command order independent.
export function teammate(roster: Slot[], i: number) {
  const j = roster[i].buddy ?? i ^ 1
  return j !== i && roster[j] ? j : -1
}
export function pair(roster: Slot[], i: number, j: number) {
  const partners = roster.map((_, k) => teammate(roster, k))
  if (i === j || partners[i] === j) return roster
  const a = partners[i],
    d = partners[j] ?? -1
  if (a >= 0) partners[a] = d
  if (d >= 0) partners[d] = a
  partners[i] = j
  if (j >= 0) partners[j] = i
  return roster.map((s, k) => ({ ...s, buddy: partners[k] }))
}
export function promote(roster: Slot[], i: number) {
  const order = [i, ...roster.map((_, k) => k).filter((k) => k !== i)]
  return order.map((k) => ({
    ...roster[k],
    deputy: k === i ? undefined : roster[k].deputy,
    buddy: order.indexOf(teammate(roster, k)),
  }))
}
export function resize(roster: Slot[], added?: Slot) {
  const next = added ? [...roster, added] : roster.slice(0, -1)
  if (!roster.some((s) => s.buddy != null)) return next
  return next.map((s, i) => ({ ...s, buddy: i === roster.length ? -1 : teammate(next, i) }))
}
