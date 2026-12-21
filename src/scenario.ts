import {
  temperaments,
  attributes,
  missions,
  random,
  soldier,
  type Route,
  type Temperament,
  type Plan,
  type RadioMode,
} from './model'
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
export type Slot = { face: number; level: number; gun: number; plates: boolean; trait: Temperament }
export type Squad = { radio?: RadioMode; roster: Slot[]; route: Route; order: (typeof modes)[number] }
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
  return { map: 3, objective: 0, seed: 42817, teams: [squad(0), squad(1)] }
}
export function member(config: Slot, side: number) {
  const s = soldier(config.face)
  const rng = random(122 + config.face * 813)
  for (const k of attributes) s.stats[k] = [7, 11, 14, 17][config.level] + Math.floor(rng() * 4)
  s.ops = [0, 4, 12, 28][config.level]
  s.gun = config.gun
  s.plates = config.plates
  s.temperament = config.trait
  s.id += side * 100
  return s
}
export function toPlan(settings: Setup): Plan {
  const { teams, map, objective, seed } = settings
  const [a, b] = teams
  return {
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
    team: a.roster.map((s) => member(s, 0)),
    reserve: 0,
    route: a.route,
    start: a.order,
    adversary: { team: b.roster.map((s) => member(s, 1)), route: b.route, start: b.order },
    elimination: objective === 2,
  }
}
