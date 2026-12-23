import type { Company } from './campaign'
import { type Faction, type Mission, places } from './model'
import { strengthLabel, sourceFor } from './shortwave'
import { lifeline } from './lifeline'
import { stations } from './liaison'
import type { Task } from './operations'
import { districts, type World, contracts, policyText } from './world'

// The sets are preset by Blackridge. Frequencies belong to the fictional Orna district.
export const channels = [
  { name: 'Radio Vardania', dial: 39 },
  { name: stations.USA.call, dial: 52 },
  { name: stations.USSR.call, dial: 69 },
  { name: 'District net', dial: 77 },
  { name: stations.Vardania.call, dial: 86 },
] as const
export type Preset = 0 | 1 | 2 | 3 | 4
export const liaisonPreset = (side: Faction) => (side === 'USA' ? 1 : side === 'USSR' ? 2 : 4)

// Each numbered recording has a matching printed transcript. See scripts/receiver.ts.
export const news = {
  invasion:
    'This is Radio Vardania. Foreign backed militias are fighting along the Orna. The government is calling for help.',
  'Open roads': 'Drivers, keep your papers ready. Militia checkpoints are open to civilian freight.',
  'Rail strike':
    'The rail unions have stopped the fuel trains. Petrol stations are closing across the district.',
  Curfew: 'The Home Guard has announced a curfew. Market stalls must close before dark.',
  'Relief corridors': 'The first relief trucks have arrived. Families are returning to the valley.',
  'General levy':
    'Parliament has called up the reserves. Mills are cutting shifts to keep the farms running.',
  USA: 'The morning bulletin. American backed fighters have taken the checkpoint. Keep your papers ready.',
  USSR: 'The morning bulletin. A Soviet backed militia holds the checkpoint. Patrols are on the road.',
  Vardania:
    'The morning bulletin. District police have taken charge of the checkpoint. Keep your papers ready.',
  contested: 'The garrison has pulled out. No patrol controls the road. Drivers should turn back.',
}
type Request = Task | 'Capture' | 'Waiting'
export const requests = {
  USA: {
    Capture:
      'Blackridge, this is Cedar. We need that crossroads before the next column gets across the bridge.',
    'Convoy escort':
      'Cedar here. The drivers are waiting at the west checkpoint. Stay with those trucks all the way through.',
    'Facility protection':
      'Cedar to Blackridge. That exchange is our last line to the hospital. Keep the linemen covered.',
    'Village defense':
      'Blackridge, the families are still in the school cellar. Hold that road until they get clear.',
    Recovery:
      'Cedar calling. One of our Mohawks went down. Bring the radar film back before the raiders get to it.',
    'VIP protection': 'Cedar here. The deputy has to make that vote. Keep your team leader with her.',
    Reconnaissance: 'Cedar to Blackridge. We picked up a new call sign. Get us a clean recording.',
    Evacuation: 'Blackridge, three buses are waiting. Cover each stop until the last one pulls out.',
    'Supply drop': 'Cedar calling. Mark the approach and hold the drop zone until the cargo is secure.',
    'Demolition raid': 'Blackridge, this is Cedar. Take out the relay and get back to the trucks.',
    'Road interception': 'Cedar to Blackridge. Get the route from our lookout and stop the courier.',
    'Signal hunt': 'Cedar here. We have a radio van in the district. Get those short calls on tape.',
    'Search and rescue':
      'Cedar calling. Our helicopter is down. We still have two beacons. Bring those boys home.',
    Waiting:
      'Cedar to Blackridge. No orders while you are on another detail. We will call again tomorrow.',
    Lifeline:
      'Blackridge, this is Cedar. Two men wounded at the mill. The ambulance cannot wait. Get them out.',
  },
  USSR: {
    Capture:
      'Blackridge, this is Volna. Armed scouts are watching the bridge. Take the mill before the crossing.',
    'Convoy escort': 'Volna calling. The mill needs fuel. Escort the trucks east from the checkpoint.',
    'Facility protection':
      'This is Volna. The trunk line is down. Guard the exchange until our operators restore contact.',
    'Village defense':
      'Volna to Blackridge. The school is a shelter now. Keep the raiders outside the village.',
    Recovery:
      'This is Volna. A reconnaissance aircraft is missing. Recover the film and deliver it to our officer.',
    'VIP protection':
      'Volna calling. The delegate has the rail agreement. Your leader will escort him to the meeting.',
    Reconnaissance: 'Volna to Blackridge. The raiders are transmitting again. Record their command net.',
    Evacuation:
      'This is Volna. Three buses are ready. Keep the boarding points clear until all three have left.',
    'Supply drop':
      'Volna here. Our transport is on the way. Signal the pilot and bring those crates in.',
    'Demolition raid': 'Blackridge, Volna calling. Destroy the dispatch post and get your squad out.',
    'Road interception': 'This is Volna. Find our observer and catch the dispatch car on the west road.',
    'Signal hunt': 'Volna calling. Locate the hidden transmitter. Listen for short bursts.',
    'Search and rescue':
      'Volna calling. Two airmen are down beyond the roadblocks. Get them to the ambulance.',
    Waiting: 'This is Volna. Your company is committed elsewhere. Call us when the assignment is over.',
  },
  Vardania: {
    Capture: 'Linden to Blackridge. Clear the checkpoint for our district patrol.',
    'Convoy escort': 'Linden here. Our kitchens need that flour. See the trucks across the river.',
    'Facility protection': 'This is Linden. The shelters need their emergency line. Guard the exchange.',
    'Village defense': 'Linden calling. Families are sheltering at the school. Keep the raiders away.',
    Recovery: 'Linden here. Recover the film from the survey plane and bring it to the magistrate.',
    'VIP protection': 'Linden to Blackridge. Your leader must get the minister to the meeting.',
    Reconnaissance: 'Linden here. We have a leak. Record the next transmission.',
    Evacuation: 'This is Linden. We need a clear road for three buses. Hold the boarding points.',
    'Supply drop':
      'Linden calling. Medicine is coming by air. Mark the drop zone and secure the crates.',
    'Demolition raid': 'Linden to Blackridge. Destroy the stolen relay and withdraw west.',
    'Road interception': 'Linden here. Meet our lookout and stop the courier before the border.',
    'Signal hunt': 'Linden calling. Find the mobile transmitter. Record those short bursts.',
    'Search and rescue': 'Linden to Blackridge. A police helicopter is down. Get the crew out.',
    Waiting: 'This is Linden. Call the district office when your current contract ends.',
  },
} satisfies Record<Faction, Record<Request, string> & { Lifeline?: string }>
export const districtNet = {
  Northstar: 'Blackridge, I saw Northstar on the road. Expect their patrol here tonight.',
  Vympel: 'Blackridge, I saw the trucks. The Vympel company is coming through here tonight.',
  both: 'Both companies are heading this way. Northstar and Vympel. It will be a long night.',
  quiet: 'All quiet on the road. No sign of the other contractors. I will keep watch.',
  grain:
    'This is the ferry office. The grain carts are lined up at the river. We need a clear crossing.',
  fuel: 'Station master calling. The fuel tanks are running low. We need those wagons moving.',
  ore: 'The mine is short of supplies. We need the pass kept open.',
  timber: 'Mill office calling. Timber stocks are low. The next load has to come in by road.',
  shelter: 'We need more beds here. Families are sleeping on the floor. Can anybody help?',
  clear: 'District service calling. We have room at the shelter. Send families here if they need a bed.',
}
export const transcripts = [news, requests.USA, requests.USSR, districtNet, requests.Vardania] as const

export type Transmission = {
  map: number
  title: string
  detail: string
  clip: string
  words: string
  order?: Mission
}
export const clipId = (preset: number, key: string) =>
  preset + '-' + key.toLowerCase().replaceAll(' ', '-')
function recording<P extends Preset>(preset: P, key: keyof (typeof transcripts)[P] & string) {
  return {
    clip: clipId(preset, key),
    words: transcripts[preset][key] as string,
  }
}
function changed(c: Company) {
  const before = c.world.previous
  return before ? districts.flatMap((_, map) => (before[map].held !== c.control[map] ? [map] : [])) : []
}
const total = (c: Company) => c.world.regions.reduce((sum, r) => sum + r.displaced, 0)
const urgent = (w: World) =>
  w.regions.reduce((a, r, i) => (r.displaced > w.regions[a].displaced ? i : a), 0)
export function morning(c: Company) {
  const w = c.world
  if (w.commitment) {
    const { client, name, task, map } = w.commitment
    return (
      stations[client].call +
      ' is calling us back to ' +
      places[map] +
      '. ' +
      name +
      ', day two. ' +
      task +
      ' is due today. Resting breaks the agreement.'
    )
  }
  if (c.day === 1) return 'Foreign-backed militias clash along the Orna. Vardania wants its roads back.'
  const changes = changed(c)
  if (changes.length) {
    const map = changes[0]
    const side = c.control[map]
    const headline = side
      ? (side === 'Vardania' ? 'District police' : side + '-backed fighters') +
        ' now hold ' +
        places[map] +
        '.'
      : 'The garrison has withdrawn from ' + places[map] + '.'
    return (
      headline +
      ' ' +
      (changes.length > 1 ? 'More fighting along the Orna. ' : '') +
      total(c).toLocaleString('en-US') +
      ' displaced across the district.'
    )
  }
  const delta = w.previous ? total(c) - w.previous.reduce((s, r) => s + r.displaced, 0) : 0
  return (
    policyText(w) +
    ' ' +
    (delta > 0
      ? delta + ' more residents need beds.'
      : delta < 0
        ? -delta + ' fewer people need shelter today.'
        : 'No change on the front.')
  )
}
export function transmissions(c: Company, preset: Preset): Transmission[] {
  const w = c.world
  if (preset === 0) {
    const reports: Transmission[] = changed(c).map((map) => ({
      map,
      title: places[map] + ' · Front report',
      detail:
        'Garrison yesterday · ' +
        (w.previous?.[map].held ?? 'Contested') +
        ' / Today · ' +
        (c.control[map] ?? 'Contested'),
      ...recording(0, c.control[map] ?? 'contested'),
    }))
    const map = c.day === 1 ? 0 : urgent(w)
    reports.push({
      map,
      title: c.day === 1 ? 'Crossing on the Orna' : w.policy,
      detail:
        'Relief desk · ' +
        places[map] +
        ' reports ' +
        w.regions[map].displaced.toLocaleString('en-US') +
        ' displaced.',
      ...recording(0, c.day === 1 ? 'invasion' : w.policy),
    })
    return reports
  }
  if (preset === 3) {
    return w.regions.map((r, map) => {
      const d = districts[map]
      const rivals = w.rivals.filter((v) => v.map === map)
      const key = r.intel
        ? rivals.length === 2
          ? 'both'
          : rivals.length
            ? rivals[0].client === 'USA'
              ? 'Northstar'
              : 'Vympel'
            : 'quiet'
        : r.supply < 45
          ? (['grain', 'fuel', 'ore', 'timber'] as const)[map]
          : r.displaced
            ? 'shelter'
            : 'clear'
      return {
        map,
        title: r.intel ? d.source : r.supply < 45 ? d.trade + ' office' : d.shelter,
        ...recording(3, key),
        detail: r.intel
          ? 'Source active · ' + r.intel + 'd left. One fewer sentry on larger jobs.'
          : d.trade +
            ' ' +
            r.supply +
            '% · ' +
            r.displaced +
            ' displaced. Recruit a source for patrol reports.',
      }
    })
  }
  const client = preset === 1 ? 'USA' : preset === 2 ? 'USSR' : 'Vardania'
  const offers = contracts(c).filter((m) => m.client === client)
  if (!offers.length)
    return [
      {
        map: w.commitment!.map,
        title: 'No orders today',
        detail: w.commitment!.name + ' · Other work resumes tomorrow.',
        ...recording(preset, 'Waiting'),
      },
    ]
  const calls: Transmission[] = offers.map((order) => ({
    map: order.map,
    order,
    title: 'Operation ' + order.name,
    detail:
      (order.task ?? 'Capture') +
      ' · ' +
      strengthLabel(order, sourceFor(c, order)) +
      ' hostiles · ' +
      order.enemy +
      (order.stage ? ' · Day ' + order.stage + '/2' : ''),
    ...recording(preset, order.task ?? 'Capture'),
  }))
  if (client === 'USA' && !c.lifeline && !w.commitment) {
    const order = lifeline(c.day, c.seed, c.standing.USA, c.management.influence)
    calls.push({
      order,
      map: order.map,
      title: 'Operation Lifeline',
      detail: 'One-time rescue · Two wounded',
      ...recording(1, 'Lifeline'),
    })
  }
  return calls
}
