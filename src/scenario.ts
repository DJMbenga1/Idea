import { routeAssignments, planOperation, type Assignment } from './missionRoute'
import { orders } from './operations'
import { sites, type Site } from './sites'
import { fieldSpec } from './terrain'
import { responses, weaponKey, type Pattern } from './outlook'
import type { Drill } from './drills'
import { routine, type Routine } from './links'
import { memories, type MemoryKind, type Habit } from './impressions'
import {
  last,
  normalizeSoldierName,
  currentRules,
  campaignRules,
  surveyedFields,
  weapons,
  type Rules,
  temperaments,
  attributes,
  missions,
  random,
  soldier,
  type Route,
  type TeamRole,
  type Temperament,
  type Plan,
  type Preparation,
  type Conditions,
  type RadioMode,
  type Appearance,
  type Force,
  type Coordination,
} from './model'
import { lifeline, planRecovery } from './lifeline'
import { generateLooks, identity } from './wardrobe'
import type { Placement } from './arena'
import type { modes } from './ui'

export const maps = [
  ['Karsk Valley', 'Village · Two-storey homes'],
  ['Lesna Depot', 'Freight yard · Barricades'],
  ['Drava Pass', 'Woodland · Elevated ridges'],
  ['Belov Mill', 'Industrial compound · Mill floor'],
]
export const objectives = ['Capture', 'Defense', 'Elimination'] as const
export const rules = [
  'Hold A alone for 12s or defeat the other team.',
  'Gold defends A for 60s. Red needs 12s alone.',
  'Defeat the other team by 02:15.',
]
export const routes: Route[] = ['North', 'Center', 'South']
export const traits = temperaments
export const levels = ['Recruit', 'Regular', 'Veteran', 'Elite']
export type Slot = {
  preparation?: Preparation
  name?: string
  morale?: number
  careerKills?: number
  supply?: 'Standard' | 'Short' | 'Last'
  fitting?: 'Standard' | 'Optic' | 'Brake'
  debt?: number
  watch?: boolean
  outlook?: Pattern
  drill?: Drill
  proficiency?: 1 | 2 | 3
  routine?: Routine
  habit?: Habit
  memory?: Exclude<MemoryKind, 'Witnessed loss'>
  rememberFace?: number
  character?: import('./social').Character
  confidence?: number
  attachment?: number
  medic?: boolean
  demolition?: boolean
  deputy?: boolean
  buddy?: number
  role?: TeamRole
  face: number
  level: number
  gun: number
  pouch?: import('./ordnance').Special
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
  assignment?: Assignment
  site?: Site
  fieldTier?: number
  relief?: boolean
  conditions?: Conditions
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
// The archived study presets omit conditions and retain the v0.7.3 defaults.
export function defaults(conditions?: Conditions): Setup {
  const squad = (side: number): Squad => ({
    roster: Array.from({ length: 4 }, (_, i) => slot(i, side)),
    route: 'Center',
    order: 'Balanced',
  })
  return { conditions, map: 3, objective: 0, seed: 42822, teams: [squad(0), squad(1)] }
}
export function lifelineDrill(conditions?: Conditions, rules: Rules = currentRules): Plan {
  const setup = defaults(conditions)
  setup.teams[0].roster.length = 2
  setup.teams[0].roster[0].medic = true
  setup.teams[1].roster.length = 2
  setup.teams[1].order = 'Balanced'
  const plan = toPlan(setup)
  // Keep each version’s demonstration reproducible as perception changes.
  plan.mission = {
    ...lifeline(1, setup.seed),
    seed: !conditions ? 734 : rules === '0.8.0' || rules === '0.8.1' ? 736 : 743,
  }
  return plan
}
export function triageDrill(): Plan {
  const setup = defaults()
  setup.teams[0].roster.length = 3
  setup.teams[0].roster[0].medic = true
  setup.teams[0].order = 'Hold'
  setup.teams[1].roster = []
  const plan = toPlan(setup)
  plan.triageDrill = true
  plan.mission.name = 'Triage drill'
  return plan
}
export function perimeterDrill(): Plan {
  const setup = defaults({ light: 'Day', weather: 'Clear' })
  setup.map = 0
  setup.objective = 1
  const squad = setup.teams[0].roster
  squad.push(slot(4, 0))
  const traits: Temperament[] = ['Methodical', 'Watchful', 'Assertive', 'Cautious', 'Protective']
  squad.forEach((s, i) => (s.trait = traits[i]))
  const plan = toPlan(setup, true)
  plan.mission.name = 'Perimeter drill'
  plan.perimeterDrill = true
  return plan
}
export function rescueDrill(): Plan {
  const setup = defaults({ light: 'Day', weather: 'Clear' })
  setup.map = 0
  setup.objective = 2
  setup.seed = 42825
  setup.placements = []
  const [gold, red] = setup.teams
  gold.roster.length = 3
  red.roster.length = 2
  gold.order = red.order = 'Hold'
  Object.assign(gold.roster[0], { trait: 'Protective', attachment: 90, medic: true })
  Object.assign(red.roster[0], { level: 0, gun: 2 })
  const plan = toPlan(setup, true)
  plan.rescueDrill = true
  plan.mission.name = 'Rescue drill'
  return plan
}
export function sixRoles(): Setup {
  const setup = defaults({ light: 'Day', weather: 'Clear' })
  setup.fieldTier = 0
  setup.teams.forEach(({ roster }, side) => {
    roster.push({ ...slot(4, side), medic: true }, { ...slot(5, side), demolition: true })
  })
  return setup
}
export function breachDrill(): Setup {
  const setup = defaults({ light: 'Day', weather: 'Clear' })
  setup.map = 0
  setup.fieldTier = 0
  for (const team of setup.teams) team.roster.length = 1
  setup.teams[0].roster[0].demolition = true
  setup.placements = [{ x: 14, y: 35, shape: 'vertical' }]
  return setup
}
export function rallyDrill() {
  const setup = defaults({ light: 'Day', weather: 'Clear' })
  setup.seed = 42848
  setup.teams[0].roster[1].morale = 15
  // This demonstration relies on a particular opening exchange of fire.
  return { ...setup, simulation: '0.22.0-open' as const }
}
export function medicDrill() {
  const setup = defaults()
  setup.seed = 42826
  for (const squad of setup.teams) squad.roster[1].medic = true
  return setup
}
export function member(config: Slot, side: number) {
  const s = soldier(config.face)
  if (config.name) s.name = normalizeSoldierName(config.name) || s.name
  const rng = random(122 + config.face * 813)
  for (const k of attributes) s.stats[k] = [7, 11, 14, 17][config.level] + Math.floor(rng() * 4)
  s.ops = [0, 4, 12, 28][config.level]
  s.gun = config.gun
  s.plates = config.plates
  if (config.pouch) s.pouch = config.pouch
  s.temperament = config.trait
  if (config.medic) s.medic = true
  else if (config.demolition) s.demolition = true
  s.buddy = config.buddy
  s.role = config.role
  s.id += side * 100
  return s
}
function detail(
  squad: Squad,
  side: number,
  map: number,
  personal: boolean | '0.9.1' | '0.9.2' | '0.9.3' | '0.9.4' | '0.9.5',
) {
  const group = squad.roster.map((s) => member(s, side))
  if (personal)
    group.forEach((s, i) => {
      const slot = squad.roster[i]
      if (slot.character) s.character = { ...slot.character }
      const mate = group[teammate(squad.roster, i)]
      if (personal !== '0.9.1') {
        if ((personal === true || personal === '0.9.5' || personal === '0.9.4') && slot.drill)
          s.prepared = [{ drill: slot.drill, level: slot.proficiency ?? 1, source: 'Playground' }]
        if (slot.habit) s.habit = slot.habit
        const other =
          slot.rememberFace == null ? mate : group.find((v) => v.face === slot.rememberFace && v !== s)
        if (personal === true && (slot.debt || slot.watch)) {
          s.sleep = {
            day: 0,
            debt: Math.min(8, Math.max(0, Math.round(slot.debt ?? 0))),
            ...(slot.watch && other ? { cover: other.id } : {}),
          }
        }
        if (
          (personal === true || personal === '0.9.5') &&
          slot.outlook &&
          Object.hasOwn(responses, slot.outlook)
        ) {
          const kind = slot.outlook,
            peer = kind === 'Doubt' || kind === 'Safe hands' ? other : undefined
          if (peer || (kind !== 'Doubt' && kind !== 'Safe hands'))
            s.outlook = {
              strain: 0,
              traces: [
                {
                  kind,
                  day: 0,
                  map,
                  operation: 'Playground',
                  ...(kind === 'Weapon doubt' ? { weapon: weaponKey(s) } : {}),
                  peer: peer?.id,
                  name: peer ? last(peer) : kind === 'Grief' ? 'a former teammate' : undefined,
                  strength: 65,
                  count: 1,
                  detail: responses[kind],
                },
              ],
            }
        }
        const kind = slot.memory
        if (personal !== '0.9.2' && other && slot.routine)
          s.links = { [other.id]: { proof: 0, plan: routine(slot.routine, 0) } }
        if (other && kind)
          s.recollections = [
            {
              kind,
              peer: other.id,
              name: last(other),
              day: 0,
              operation: 'Playground',
              left: memories[kind].duration,
            },
          ]
      }
      if (mate) {
        s.trust = { [mate.id]: slot.confidence ?? 65 }
        s.bonds = { [mate.id]: slot.attachment ?? 65 }
        s.partner = mate.id
      }
    })
  return group
}
// Apply to Playground v0.13.0 and later. The snapshot travels with
// its replay. Earlier rules and company inventory keep their own equipment.
export function applyReadiness(settings: Setup, plan: Plan) {
  for (const [side, squad] of settings.teams.entries()) {
    const team = side ? plan.adversary!.team : plan.team
    for (const [i, slot] of squad.roster.entries()) {
      const s = team[i]
      if (slot.preparation) {
        plan.preparations ??= {}
        plan.preparations[s.id] = { ...slot.preparation }
      }
      s.morale = slot.morale ?? s.morale
      s.kills = slot.careerKills ?? s.kills
      const optic = slot.fitting === 'Optic',
        brake = slot.fitting === 'Brake'
      if (!optic && !brake && (!slot.supply || slot.supply === 'Standard')) continue
      const capacity = weapons[s.gun].mag
      const count = slot.supply === 'Last' ? 1 : slot.supply === 'Short' ? 2 : 5
      s.equipment = {
        condition: 100,
        helmet: 0,
        radio: true,
        pack: false,
        optic,
        brake,
        traumaBag: !!s.medic,
        charges: s.demolition ? 2 : 0,
        extraKg: optic ? 0.45 : brake ? 0.2 : 0,
        dressings: s.medic ? 3 : 1,
        ...(s.pouch ? { specials: { [s.pouch]: 1 } } : {}),
        magazines: Array.from({ length: count }, (_, n) => ({
          id: (side ? 'R' : 'G') + String(i + 1).padStart(2, '0') + '-' + String.fromCharCode(65 + n),
          rounds: n === 0 && slot.supply === 'Short' ? Math.min(9, capacity) : capacity,
          capacity,
        })),
      }
    }
  }
}
export function toPlan(
  settings: Setup,
  personal: boolean | '0.9.1' | '0.9.2' | '0.9.3' | '0.9.4' | '0.9.5' = false,
): Plan {
  const { teams, map, objective, seed } = settings
  const [a, b] = teams
  const gold = detail(a, 0, map, personal),
    red = detail(b, 1, map, personal)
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
    conditions: settings.conditions,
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
    ...(settings.relief ? { relief: true } : {}),
    reserve: 0,
    route: a.route,
    start: a.order,
    adversary: { team: red, route: b.route, start: b.order },
    elimination: objective === 2,
  }
}

// Survey the final terrain, including custom cover, with the campaign planner.
// Keep classic scenarios and archived presets independent of these rules.
export function fieldExercise(
  base: Plan,
  tier: number,
  site: Site = 0,
  assignment?: Assignment,
  rules: Rules = campaignRules,
): Plan {
  const { map, seed } = base.mission
  const surveyed = surveyedFields(rules)
  // The two newest sites only exist on surveyed ground.
  if (!surveyed && site > 3) site = 0
  const ground = surveyed && site ? 1 : 0
  const plan: Plan = {
    ...base,
    mission: {
      ...base.mission,
      site,
      ...(ground ? { ground } : {}),
      location: maps[map][0],
      name: sites[map][site][0],
    },
    field: fieldSpec(seed, map, tier, false, site, rules, ground),
  }
  if (assignment && routeAssignments.includes(assignment)) {
    plan.elimination = false
    plan.mission.task = assignment
    plan.mission.defend = orders[assignment].defend
    plan.mission.level = tier >= 5 ? 2 : tier >= 3 ? 1 : 0
    plan.operation = planOperation(plan)
    const recovery = planRecovery(plan)
    if (recovery) plan.recovery = recovery
  }
  return plan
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
