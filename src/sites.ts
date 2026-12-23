import type { Company } from './campaign'
import { random, type Mission } from './model'
import type { Task } from './operations'

// Site numbers are stable within a region. Zero is its original battlefield.
// The other sites cover a transport route, a settlement and the outer district.
export type Site = 0 | 1 | 2 | 3
export const sites = [
  [
    ['Karsk Crossroads', 'Orchards & field walls'],
    ['Grain Road', 'Wheat fields & stone walls'],
    ['Parish Green', 'Farmhouses & walled gardens'],
    ['Orna Orchards', 'Fruit rows & shelter belts'],
  ],
  [
    ['Central Depot', 'Rail sidings & freight'],
    ['Freight Junction', 'Four tracks & cargo stacks'],
    ['Station Quarter', 'Railway cottages & sheds'],
    ['Fuel Siding', 'Isolated spur & blast walls'],
  ],
  [
    ['Drava Junction', 'Pine stands & ridges'],
    ['High Saddle', 'Ridge road & cuttings'],
    ['Miners’ Camp', 'Cabins & spoil banks'],
    ['Pine Hollow', 'Forest trails & steep slopes'],
  ],
  [
    ['Turbine Hall', 'Timber yards & brickworks'],
    ['Timber Road', 'Log stacks & haul roads'],
    ['Workers’ Court', 'Tenements & mill walls'],
    ['Old Kilns', 'Brick enclosures & scrub'],
  ],
] as const

// Keep the first four save keys. Town control, intelligence and trade are
// district-wide, while opened doors, fallen walls and craters belong to one site.
export function siteKey(m: Mission) {
  return m.map + (m.site ?? 0) * 4
}

const weights: Record<Task, [number, number, number, number]> = {
  'Convoy escort': [2, 7, 2, 1],
  'Facility protection': [6, 3, 2, 1],
  'Village defense': [2, 1, 8, 1],
  'VIP protection': [3, 3, 5, 1],
  Evacuation: [2, 3, 6, 1],
  Recovery: [2, 3, 1, 6],
  Reconnaissance: [3, 2, 1, 6],
  'Supply drop': [2, 4, 1, 6],
  'Demolition raid': [4, 5, 2, 3],
  'Signal hunt': [1, 2, 3, 8],
  'Road interception': [1, 9, 3, 2],
  'Search and rescue': [1, 4, 1, 6],
}

export function missionSite(c: Company, m: Mission): Site {
  if (!m.task) return 0 // The two opening orders name specific landmarks.
  if (m.stage === 2) return c.world.commitment?.site ?? 0
  const last = c.reports.find((r) => {
    const old = r.record.plan.mission
    return old.map === m.map && (!m.front?.closedThrough || !old.rescue)
  })?.record.plan.mission
  const previous = last && (last.site ?? 0)
  if (m.front?.closedThrough || (m.task === 'Recovery' && last?.day === m.day - 1)) return previous ?? 0
  // A fresh posting avoids the most recently fought site. Use a private
  // draw so checking the register never rerolls the weather, pay or patrol.
  const options = weights[m.task].map((w, i) => (i === previous ? 0 : w))
  const rng = random(Math.imul(m.seed, 0x9e3779b1) ^ Math.imul(m.day, 0x85ebca6b))
  let roll = rng() * options.reduce((sum, w) => sum + w, 0)
  return options.findIndex((w) => (roll -= w) < 0) as Site
}
