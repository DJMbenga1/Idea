import type { Battle, Unit } from './sim'
import { route } from './experience'
import { last, type Mission, type Soldier } from './model'
import { stations } from './liaison'

// Captions and the optional English voice bank share this script.
export const fieldLines = {
  Cedar: ['Radio check', 'Blackridge, this is Cedar. You are clear to move.'],
  Linden: ['Radio check', 'Blackridge, this is Linden. District office has cleared your team.'],
  Volna: ['Radio check', 'Blackridge, Volna here. Begin the operation.'],
  Contact: ['First contact', 'Contact. Patrol in sight.'],
  Hold: ['Hold order', 'Copy. Holding here.'],
  Advance: ['Advance order', 'Roger. Moving up.'],
  Balanced: ['Balanced order', 'Copy. Cover to cover.'],
  Reinforce: ['Reserves', 'Reserve detail moving in.'],
  Takeover: ['Command', 'I have the lead. Stay on my channel.'],
  Relief: ['Relief', 'First team is down. Reserve taking over.'],
  Securing: ['On station', 'On the objective. Cover me.'],
  Breach: ['Overrun risk', 'Patrol on the objective. We are losing ground.'],
  Courier: ['Courier inbound', 'We have the route. Move to the first roadblock.'],
  Missed: ['Car through', 'The car got through. Fall back to the second roadblock.'],
  NextCar: ['Second car', 'First car stopped. A second courier is on the west road.'],
  Bearing: ['Bearing fixed', 'We have a bearing. Move the receiver up and listen for the signal.'],
  Burst: ['On air', 'Station on the air. Record now.'],
  Inbound: ['Drop inbound', 'Aircraft inbound. Move to the drop zone and keep it clear.'],
  Landed: ['Cargo down', 'The cargo is down. Secure those crates.'],
  Extract: ['Fall back', 'Charges set. Get to the transport before it pulls out.'],
  Dropped: ['Film dropped', 'We have lost the carrier. Get that film back.'],
  Column: ['Escort east', 'The trucks are rolling. Stay with them to the crossing.'],
  Film: ['Return west', 'Film secure. Moving back to the handoff.'],
  BusOne: ['Bus one clear', 'First bus clear. Two more to go.'],
  BusTwo: ['Bus two clear', 'Second bus clear. Bring the last one up.'],
  Recording: ['Listening', 'We have their signal. Keep recording.'],
  Envoy: ['At the meeting', 'The delegate is with us. Keep the entrance clear.'],
  Switchboard: ['Halfway', 'The linemen need another thirty seconds.'],
  School: ['Halfway', 'Families still coming out. Hold the road.'],
  Evacuated: ['Handoff', 'One aboard the ambulance.'],
  SuccessUS: ['Secured', 'Cedar copies. Objective secure. Bring your people home.'],
  SuccessVA: ['Secured', 'Linden copies. District patrols will take it from here.'],
  SuccessSU: ['Secured', 'Volna acknowledges. Your assignment is complete.'],
  Defeated: ['Defeated', 'The operation has failed. All stations stand down.'],
  Withdrawn: ['Withdrawn', 'Understood. Break contact and return to base.'],
  Expired: ['Time expired', 'The window is closed. Call it off.'],
  Partial: ['Partial rescue', 'One survivor confirmed. The ambulance has left.'],
} as const
export type Cue = keyof typeof fieldLines
export type FieldCall = {
  tick: number
  cue: Cue
  subject?: number
  detail?: string
  sighting?: [number, number]
  zone?: string
  target?: [number, number]
  flank?: [number, number]
}
export const fieldClip = (cue: Cue) => 'field-' + cue.toLowerCase()
export const liaisonCues = {
  USA: { opening: 'Cedar', success: 'SuccessUS' },
  USSR: { opening: 'Volna', success: 'SuccessSU' },
  Vardania: { opening: 'Linden', success: 'SuccessVA' },
} as const
const deskCalls = new Set<Cue>(Object.values(liaisonCues).flatMap((c) => [c.opening, c.success]))
export const liaisonCall = (cue: Cue) => deskCalls.has(cue)
export function sender(m: Mission, call: FieldCall, team: Soldier[]) {
  if (liaisonCall(call.cue)) return stations[m.client].call
  const operator = team.find((s) => s.id === call.subject)
  return operator ? last(operator) : 'Blackridge'
}

export type PlotPoint = [tick: number, x: number, y: number]
export type FieldTape = {
  calls: FieldCall[]
  tracks: { id: number; points: PlotPoint[] }[]
}

// Preserve one fix each second, the nearest preceding fix for each call,
// and the last fix on the recorded field grid. No enemy movements or unseen positions are filed.
export function archiveNet(b: Battle, hz: number): FieldTape {
  const tracks = b.units
    .filter((u) => !u.side && u.convoyIndex == null && !u.reserve)
    .map((u) => {
      const points: PlotPoint[] = []
      function mark(tick: number, p: Pick<Unit, 'x' | 'y'>) {
        const x = Math.round(p.x * 10) / 10,
          y = Math.round(p.y * 10) / 10
        const previous = points.at(-1)
        if (previous && previous[1] === x && previous[2] === y) return
        points.push([tick, x, y])
      }
      const path = route(u)
      const reports = new Set(b.fieldCalls.map((c) => path.findLast((p) => p.tick <= c.tick)))
      for (const fix of path) {
        if (!points.length || fix.tick % hz === 0 || reports.has(fix)) mark(fix.tick, fix)
      }
      mark(b.tick, u)
      return { id: u.s.id, points }
    })
  return { calls: b.fieldCalls.slice(), tracks }
}
