import type { Company } from './campaign'
import { dealer, type Mission } from './model'
import type { Task } from './operations'
import { fieldSpec } from './terrain'

// Site numbers are stable within a region. Zero is its original battlefield.
// The other sites cover a transport route, a settlement, the outer district,
// a crossing and a commanding height or post.
export type Site = 0 | 1 | 2 | 3 | 4 | 5
export const sites = [
  [
    ['Karsk Crossroads', 'Orchards & field walls'],
    ['Grain Road', 'Wheat fields & stone walls'],
    ['Parish Green', 'Farmhouses & walled gardens'],
    ['Orna Orchards', 'Fruit rows & shelter belts'],
    ['Orna Bridges', 'River crossings & mills'],
    ['Chapel Hill', 'Chapels & bare ridges'],
  ],
  [
    ['Central Depot', 'Rail sidings & freight'],
    ['Freight Junction', 'Four tracks & cargo stacks'],
    ['Station Quarter', 'Railway cottages & sheds'],
    ['Fuel Siding', 'Isolated spur & blast walls'],
    ['Canal Basin', 'Canal, quays & warehouses'],
    ['Customs Post', 'Checkpoints & walled depots'],
  ],
  [
    ['Drava Junction', 'Pine stands & ridges'],
    ['High Saddle', 'Ridge road & cuttings'],
    ['Miners’ Camp', 'Cabins & spoil banks'],
    ['Pine Hollow', 'Forest trails & steep slopes'],
    ['Torrent Bridge', 'Mountain river & boulders'],
    ['Radar Station', 'Walled post & high ridges'],
  ],
  [
    ['Turbine Hall', 'Timber yards & brickworks'],
    ['Timber Road', 'Log stacks & haul roads'],
    ['Workers’ Court', 'Tenements & mill walls'],
    ['Old Kilns', 'Brick enclosures & scrub'],
    ['Mill Race', 'Mill river & timber yards'],
    ['Clay Pits', 'Quarries & spoil heaps'],
  ],
] as const

// Each site has been surveyed in four places. A name on the order lets the
// player recognise ground he has already fought over.
const grounds = [
  [
    ['Upper Kosna', 'Lower Kosna', 'Radinec', 'Dolec'],
    ['Sveta Mara', 'Branik', 'Old Karsk', 'Zelenik'],
    ['Hrastov', 'Lipnik', 'Three Pears', 'Medinka'],
    ['Orna Ford', 'Kosna Mouth', 'Ferry Row', 'Topolno'],
    ['Saint Vid', 'Goric', 'Crow Hill', 'Bela Glava'],
  ],
  [
    ['Lesna East', 'Lesna West', 'Kilometre 14', 'Brod Yard'],
    ['Signal Street', 'Zorin Row', 'Engine Court', 'Novi Dom'],
    ['Spur Four', 'Tankov', 'Suhodol', 'Black Siding'],
    ['Lock Two', 'Lock Five', 'Barge Quay', 'Kanalec'],
    ['Route Nine', 'Old Weighbridge', 'Rampa', 'Seal House'],
  ],
  [
    ['Kamenik', 'Upper Drava', 'Wolf Cutting', 'Vrhovec'],
    ['Shaft Three', 'Rudna', 'Jasenik', 'Upper Rudna'],
    ['Smrekov', 'Tisovec', 'Charcoal Track', 'Dark Pines'],
    ['Studena', 'Skok', 'Bear Falls', 'Lower Studena'],
    ['Point 1140', 'Point 1306', 'Ledenik', 'Eagle Post'],
  ],
  [
    ['Mile Nine', 'Borik', 'Sawpit Lane', 'Jelsov'],
    ['Block C', 'Number Six Row', 'Tkalec', 'New Belov'],
    ['Cinder Bank', 'Pecina', 'Zarov', 'Red Stack'],
    ['Belov Weir', 'Upper Race', 'Mlinec', 'Sluice House'],
    ['North Pit', 'South Pit', 'Glinik', 'Pale Quarry'],
  ],
] as const
export function siteName({ map, site = 0, ground }: Pick<Mission, 'map' | 'site' | 'ground'>) {
  const place = site && ground ? grounds[map][site - 1][ground - 1] : undefined
  return sites[map][site][0] + (place ? ' · ' + place : '')
}

// Town control, intelligence and trade are district-wide. Opened doors, fallen
// walls and craters belong to one survey of one site. Fields drawn before the
// surveys keep their original keys.
export function siteKey({ map, site = 0, ground = 0 }: Pick<Mission, 'map' | 'site' | 'ground'>) {
  return map + site * 4 + (site ? 32 * ground : 0)
}

// Transport route, settlement, outer district, crossing, height.
const weights: Record<Task | 'Capture', [number, number, number, number, number]> = {
  Capture: [3, 2, 2, 3, 3],
  'Convoy escort': [6, 2, 1, 4, 1],
  'Facility protection': [4, 3, 2, 3, 3],
  'Village defense': [1, 8, 2, 2, 1],
  'VIP protection': [3, 5, 1, 2, 2],
  Evacuation: [3, 6, 1, 3, 1],
  Recovery: [3, 1, 5, 3, 3],
  Reconnaissance: [2, 1, 4, 2, 5],
  'Supply drop': [3, 1, 5, 1, 4],
  'Demolition raid': [4, 2, 3, 3, 4],
  'Signal hunt': [1, 3, 5, 1, 4],
  'Road interception': [6, 2, 1, 4, 3],
  'Search and rescue': [3, 1, 5, 3, 3],
}

// The most recent fight in the district. A rescue never closes a road.
export function lastFight(c: Company, m: Pick<Mission, 'map' | 'front'>) {
  return c.reports.find((r) => {
    const old = r.record.plan.mission
    return old.map === m.map && (!m.front?.closedThrough || !old.rescue)
  })
}

// Orders signed before the surveys carry no ground number. Their field can only
// be fought over again if today's rules would still draw exactly the same one.
function returnable(c: Company, report?: Company['reports'][number]) {
  const plan = report?.record.plan
  if (!plan) return
  const { map, site = 0, ground } = plan.mission
  if (!ground) {
    const same = fieldSpec(c.seed, map, plan.field?.tier ?? 0, false, site)
    if (!plan.field?.expanded || !same.expanded || plan.field.seed !== same.seed) return
  }
  return { site, ...(ground ? { ground } : {}) }
}
// An enemy who took the district yesterday is still dug in on the same field.
const counterattack = (m: Mission) => m.task === 'Recovery' || m.task === 'Demolition raid'

export type Ground = Pick<Mission, 'ground'> & { site: Site }
export function missionGround(c: Company, m: Mission): Ground {
  // The two opening orders name specific landmarks.
  if (!m.task && m.day === 1) return { site: 0 }
  const report = lastFight(c, m)
  const last = report?.record.plan.mission
  const job = c.world.commitment
  if (m.stage === 2 && job?.ground && job.site) return { site: job.site, ground: job.ground }
  if (
    m.front?.closedThrough ||
    (m.stage === 2 && job && last?.name === job.name) ||
    (counterattack(m) && last?.day === m.day - 1)
  ) {
    const same = returnable(c, report)
    if (same) return same
  }
  // A fresh posting avoids the most recently fought site and survey. Use a
  // private draw so checking the register never rerolls the weather or patrol.
  const previous = last?.site
  const options = weights[m.task ?? 'Capture'].map((w, i) => (i + 1 === previous ? 0 : w))
  const { rng, pick } = dealer(m.seed, m.day, 0x6d2b79)
  let roll = rng() * options.reduce((sum, w) => sum + w, 0)
  const site = (options.findIndex((w) => (roll -= w) < 0) + 1) as Site
  // Each site has four surveys. Go back to one only once the others have all
  // been fought over, and never straight back to the last number used here.
  const fresh = [1, 2, 3, 4].filter((n) => n !== last?.ground)
  const fought = new Set(c.reports.map((r) => siteKey(r.record.plan.mission)))
  const unseen = fresh.filter((ground) => !fought.has(siteKey({ map: m.map, site, ground })))
  return { site, ground: pick(unseen.length ? unseen : fresh) }
}
export const missionSite = (c: Company, m: Mission) => missionGround(c, m).site

// Tell the player whether he has seen this field before, and what is left of it.
export function groundNote(c: Company, m: Mission) {
  const key = siteKey(m)
  const fought = c.reports.find((r) => siteKey(r.record.plan.mission) === key)
  const damaged = !!(c.sectors?.[key] || c.ruins?.[key]?.length)
  if (!fought) return damaged ? 'Fought over earlier · Damage remains' : 'New ground'
  const days = c.day - fought.day
  return (
    'Fought over ' +
    (days === 1 ? 'yesterday' : days + ' days ago') +
    (damaged ? ' · Damage remains' : '')
  )
}

// Each report also carries a copy of its field, so a long campaign cannot keep
// every survey it has touched. Forget the oldest ground first, but never the
// field of an agreed second day or a road still waiting to be reopened.
export const keptGrounds = 20
export function forgetGrounds(c: Company) {
  const day = new Map<number, number>()
  for (const r of c.reports) {
    const m = r.record.plan.mission
    const key = siteKey(m)
    if (!day.has(key)) day.set(key, r.day)
  }
  const job = c.world.commitment
  if (job?.site != null) day.set(siteKey(job), Infinity)
  for (const map of sites.keys()) {
    const r = c.reports.find(({ record: { plan } }) => !plan.mission.rescue && plan.mission.map === map)
    if (r?.aftermath?.closedThrough && r.aftermath.closedThrough >= c.day)
      day.set(siteKey(r.record.plan.mission), Infinity)
  }
  const keys = [...new Set([...Object.keys(c.sectors ?? {}), ...Object.keys(c.ruins ?? {})])].map(Number)
  keys.sort((a, b) => (day.get(b) ?? 0) - (day.get(a) ?? 0) || a - b)
  for (const key of keys.slice(keptGrounds)) {
    delete c.sectors?.[key]
    delete c.ruins?.[key]
  }
}
