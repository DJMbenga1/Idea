import { groups } from './factions'
import { reliefSize } from './warfare'
import { roadReport } from './frontline'
import { warning, requisition } from './civilDefence'
import type { Company, Report } from './campaign'
import {
  campaignRules,
  patrolKit,
  finalCap,
  patrolCap,
  type Rules,
  type Mission,
  type Route,
  clamp,
  random,
  weapons,
} from './model'
import { orders } from './operations'
import { forecast } from './environment'
import { forecastText } from './weather'
import { dispatch, openCase } from './management'
import scripts from './shortwave/bulletins.json'

export const stations = {
  USA: {
    frequency: 6005,
    name: 'Forces Radio Europe',
    desk: 'U.S. liaison',
    source: 'American convoy logs',
  },
  Orna: {
    frequency: 6115,
    name: 'Radio Orna',
    desk: 'District service',
    source: 'Road crews and weather stations',
  },
  USSR: {
    frequency: 6205,
    name: 'Moscow Service',
    desk: 'Soviet liaison',
    source: 'Soviet railway reports',
  },
}
export type Station = keyof typeof stations
export const band = Object.keys(stations) as Station[]
export const lower = 5950,
  upper = 6250
export const onAir = (c: Company) =>
  c.management.watch?.day === c.day ? c.management.watch.station : undefined
export const hasWire = (c: Company) => (c.management.wireUntil ?? 0) > c.day

export function reception(khz: number) {
  const nearest = band.reduce((a, b) =>
    Math.abs(khz - stations[b].frequency) < Math.abs(khz - stations[a].frequency) ? b : a,
  )
  const offset = khz - stations[nearest].frequency
  const strength = clamp(1 - Math.abs(offset) / 12, 0, 1)
  return { nearest, offset, strength, station: Math.abs(offset) <= 2 ? nearest : undefined }
}

export function headline(c: Company): Exclude<keyof typeof scripts.USA, 'id'> {
  const r = c.reports[0]
  if (c.day === 1) return 'crossing'
  if (!r || r.day !== c.day - 1) {
    if (c.freight?.some((f) => f.state === 'Held')) return 'freight'
    return c.day % 2 ? 'quiet' : 'night'
  }
  const m = r.record.plan.mission
  if (m.rescue && !m.task)
    return r.outcome === 'Secured' ? 'rescue' : r.outcome === 'Partial rescue' ? 'partial' : 'lost'
  if (r.outcome === 'Timed out') return 'disputed'
  if (c.captives?.some((p) => p.since === r.day)) return 'detainees'
  if (c.prisoners?.some((p) => p.since === r.day)) return 'prisoners'
  const victor = r.outcome === 'Secured' ? m.client : groups[m.enemy].backer
  const prior = c.reports[1]
  const last = prior?.record.plan.mission
  const repeated =
    prior?.day === r.day - 1 &&
    last &&
    !last.rescue &&
    (!last.task || orders[last.task].territorial) &&
    prior.outcome !== 'Timed out' &&
    victor === (prior.outcome === 'Secured' ? last.client : groups[last.enemy].backer)
  // A second success can make the district news even if this particular
  // assignment took no territory. Otherwise report the local garrison.
  if (repeated && !m.rescue && victor && victor !== 'Drevnik')
    return victor === 'USA' ? 'westAgain' : 'eastAgain'
  if (m.task && !orders[m.task].territorial) {
    const held = c.control[m.map]
    if (held === 'Drevnik') return 'government'
    return held === 'USA' ? 'west' : held === 'USSR' ? 'east' : 'disputed'
  }
  if (victor === 'Drevnik') return 'government'
  return victor === 'USA' ? 'west' : victor === 'USSR' ? 'east' : 'disputed'
}

function localNotice(c: Company) {
  const w = warning(c)
  if (w) return (['warning0', 'warning1', 'warning2', 'warning3'] as const)[w.map]
  const prior = requisition(c, c.day - 1)
  if (prior) return prior.dispatch?.choice === 'shelter' ? 'thanks' : 'lamps'
}

export function broadcast(c: Company, station: Station) {
  const key = headline(c)
  const notice = station === 'Orna' ? localNotice(c) : undefined
  const text = scripts[station][key] + (notice ? ' ' + scripts.Orna[notice] : '')
  return { key, id: scripts[station].id, text, notice }
}

const strengthCap = (m: Mission) => (m.finale ? finalCap : patrolCap)

// An independent draw fixes the actual starting lane before the player picks
// a listening watch. Weather, field RNG and the original quoted fees are unchanged.
export function patrol(m: Mission, intel = false): Mission {
  if (m.rescue && !m.task) return m
  const rng = random(m.seed ^ Math.imul(m.map + 1, 0x9e3779b1) ^ Math.imul(m.day, 0x85ebca6b))
  const lanes: Route[] = ['North', 'Center', 'South']
  const approach = lanes[Math.floor(rng() * lanes.length)]
  const count = m.level ? clamp(m.count + Math.floor(rng() * 3) - 1, 3, strengthCap(m)) : m.count
  const guide = intel && m.level ? 1 : 0
  return {
    ...m,
    patrol: approach,
    estimate: m.count - guide,
    count: count - guide,
    ...(guide ? { guided: true } : {}),
  }
}

export const localSpot = (c: Company, list: Mission[]) => {
  // Honour a watch already logged before the government desk opened.
  if (onAir(c) === 'Orna') return list.find((m) => m.map === c.management.watch?.sector) ?? list[0]
  // District crews cover the government order.
  return list.find((m) => m.client === 'Drevnik') ?? list[0]
}

export function listen(c: Company, khz: number, list: Mission[]) {
  const station = reception(khz).station
  if (!station || onAir(c) || c.battle) return
  if (station !== 'Orna' && !list.some((m) => m.client === station)) return
  const local = localSpot(c, list)
  if (!local || local.day !== c.day) return
  const h = c.management
  h.watch = { day: c.day, station, sector: local.map }
  if (
    station === 'Orna' &&
    !hasWire(c) &&
    !openCase(c, 'weather') &&
    (!h.wireOffered || c.day - h.wireOffered >= 7)
  ) {
    h.wireOffered = c.day
    dispatch(
      c,
      'weather',
      'The line to Orna Hill',
      'The telephone wire to the hill observatory came down in last night’s shelling. Chief observer Ilija Petrov can send wind and front reports straight to our office if we give his crew a field radio or rent a circuit at the exchange. That leaves the receiver free for a military watch.',
      'Shortwave',
      2,
    )
  }
}
export function sourceFor(c: Company, m: Mission): Station | undefined {
  if (!m.patrol || m.day !== c.day) return
  const station = onAir(c)
  if (station === m.client || (station === 'Orna' && c.management.watch?.sector === m.map))
    return station
}

export function minimumStrength(m: Mission, source?: Station) {
  if (source || !m.estimate || m.level === 0) return m.count
  return Math.max(m.guided ? 2 : 3, m.estimate - 1)
}

export function strengthLabel(m: Mission, source?: Station) {
  if (source || !m.estimate || m.level === 0) return String(m.count)
  const guide = m.guided ? 1 : 0
  const low = minimumStrength(m, source)
  // An order signed under the older, larger limit still prints a sound range.
  return low + '–' + Math.max(low, Math.min(strengthCap(m) - guide, m.estimate + 1))
}

// Everyone can see that the sky will turn. When, and to what, takes the
// district forecast. Older orders never announced it.
export const turning = (m: Mission, sky = forecast(m)) => !!m.sky && !!sky.front

export function outlook(c: Company, m: Mission) {
  const sky = forecast(m)
  return !m.patrol || onAir(c) === 'Orna' || hasWire(c)
    ? forecastText(sky, m.seed)
    : sky.light + ' · ' + sky.weather + ' at departure' + (turning(m, sky) ? ' · Changing' : '')
}

export function fieldNote(m: Mission, rules: Rules = campaignRules) {
  const models = new Map<number, number>()
  let armour = 0,
    medics = 0,
    demolition = 0
  for (let i = 0; i < m.count; i++) {
    const kit = patrolKit(m, i, rules)
    if (kit.medic) medics++
    if (kit.demolition) demolition++
    models.set(kit.gun, (models.get(kit.gun) ?? 0) + 1)
    if (kit.plates) armour++
  }
  const arms = [...models].map(([id, n]) => n + ' × ' + weapons[id].name).join(' · ')
  const relief = m.front && reliefSize(m.count) ? ' · Reserves by ' + m.front.reliefAt + 's' : ''
  return (
    m.patrol +
    ' approach · ' +
    arms +
    (medics ? ' · ' + medics + (medics === 1 ? ' medic' : ' medics') : '') +
    (demolition
      ? ' · ' + demolition + (demolition === 1 ? ' demolition specialist' : ' demolition specialists')
      : '') +
    (armour ? ' · ' + armour + ' in body armour' : '') +
    relief
  )
}

export function previous(c: Company) {
  const r: Report | undefined = c.reports[0]
  if (!r)
    return c.day === 1 ? 'Orna bridge · First contact, 0540Z' : 'District command · No field return'
  const m = r.record.plan.mission
  const note = ['Day ' + r.day, m.location, m.client + ' contract', r.outcome]
  if (r.field?.retreat?.side === 1) note.push(m.enemy + ' withdrew')
  if (r.field?.forces[1].prisoners) note.push(r.field.forces[1].prisoners + ' taken prisoner')
  if (r.aftermath) note.push(roadReport(r.aftermath))
  return note.join(' · ')
}
