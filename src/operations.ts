import { currentStop, updateRoute } from './routeBattle'
import { objective } from './arena'
import type { Battle, Unit } from './sim'

// The signed plan carries the objective, so playback never reads today's world.
export const orders = {
  'Convoy escort': {
    defend: true,
    territorial: true,
    story: {
      USA: 'Our M35 trucks are carrying field telephone cable to the Orna line. Meet the drivers at the west checkpoint and get the column through.',
      USSR: 'The railhead has released a column of Ural trucks with fuel for the Workers’ Front. Escort them from the west checkpoint to the crossing.',
      Vardania:
        'The last trucks carrying flour to the district kitchens are pinned at the checkpoint. Get the drivers across the Orna.',
    },
    goal: 'Hold A alone for 6s at each of two stops, west to east. Order Advance to follow the column. Losing contact pauses the escort.',
  },
  'Facility protection': {
    defend: true,
    territorial: true,
    story: {
      USA: 'The district telephone exchange still has a line to the U.S. field hospital. Hold the switchboard while the linemen put it back in service.',
      USSR: 'Our signals battalion has requisitioned the district exchange. Guard the building until the operators restore the trunk line to our rail office.',
      Vardania:
        'The emergency lines to three towns run through this exchange. Hold the switchboard while our technicians reconnect the shelters.',
    },
    goal: 'Deny the patrol 12 consecutive seconds alone at A. Last 60s or eliminate the patrol.',
  },
  'Village defense': {
    defend: true,
    territorial: true,
    story: {
      USA: 'The Home Guard has moved families into the school cellar. Armed scouts are approaching the village. Hold the road until the last family is clear.',
      USSR: 'The Workers’ Front has turned the school into a shelter. A rival patrol is moving up the road. Keep it outside the village.',
      Vardania:
        'The school is the only shelter for miles. Keep the raiders out until our wardens can move the families.',
    },
    goal: 'Deny the patrol 12 seconds alone at A in total. Incursions add up. Last 75s or eliminate the patrol.',
  },
  Recovery: {
    defend: false,
    territorial: true,
    story: {
      USA: 'An OV-1 Mohawk came down carrying a reel of radar film. Retrieve the film canister and bring it west to our intelligence officer.',
      USSR: 'A reconnaissance jet went down before the observer could destroy the camera magazine. Recover the film and deliver it to the liaison car west of the wreck.',
      Vardania:
        'A survey plane photographed a weapons dump before it went down. Recover the film and deliver it to the district magistrate.',
    },
    goal: 'Hold A alone for 6s to recover the film, then 6s at the western handoff. Order Advance to return. Progress pauses outside the zone.',
  },
  'VIP protection': {
    defend: true,
    territorial: false,
    story: {
      USA: 'A Home Guard deputy has the swing vote on access to the Orna bridges. Your field leader must escort her to the council meeting.',
      USSR: 'The Workers’ Front delegate carries the original rail agreement. Escort him to the council meeting before Parliament votes on military traffic.',
      Vardania:
        'The Interior Minister is meeting both parties to negotiate a ceasefire. Your leader must get the minister to the council alive.',
    },
    goal: 'Keep the original leader alive and on their feet. Escort the envoy inside A for 12 uninterrupted seconds with that leader.',
  },
  Reconnaissance: {
    defend: false,
    territorial: false,
    story: {
      USA: 'Our listening post picked up a new call sign. Get close enough to log the next transmission for the signals section.',
      USSR: 'A militia command net has gone back on the air. Our radio section needs a recording to identify the unit at the crossing.',
      Vardania:
        'Someone is passing police routes to gunmen. Record their radio traffic for the district investigators.',
    },
    goal: 'Record 12s inside the marked zone with an unpinned operator. Contested time counts. Success establishes a seven-day intelligence network.',
  },
  Evacuation: {
    defend: true,
    territorial: false,
    story: {
      USA: 'The district hospital has three buses but no drivers willing to cross the militia roadblocks alone. Cover all three boarding points until the last bus leaves.',
      USSR: 'The district motor pool has released three buses for the shelters. Keep the boarding points clear of raiding parties until all three depart.',
      Vardania:
        'Gunmen have cut the road to the shelters. Hold the boarding points until all three evacuation buses leave.',
    },
    goal: 'Hold A alone for 8s per bus. Interruptions reset the current bus. Each bus shelters families. All three must leave for payment.',
  },
  'Supply drop': {
    defend: true,
    territorial: false,
    story: {
      USA: 'Our trucks cannot reach the garrison. Signal the C-130 from the ground, then keep the drop zone clear until the crew can unload the pallets.',
      USSR: 'The field hospital has run short of medical stores. Guide the Antonov in and recover the crates before the rival patrol arrives.',
      Vardania:
        'The pass is closed. Mark a drop zone for the relief flight and secure the medicine for our clinics.',
    },
    goal: 'Mark the approach, cover the drop zone and secure the cargo.',
  },
  'Demolition raid': {
    defend: false,
    territorial: false,
    story: {
      USA: 'Hostile scouts are using the district relay to coordinate fuel deliveries. Disable the relay and get your people out to the west.',
      USSR: 'Rival supply columns depend on a forward dispatch post. Destroy the post and reach the western rendezvous before our transport leaves.',
      Vardania:
        'The raiders use a stolen relay to coordinate attacks on council offices. Destroy it and withdraw west.',
    },
    goal: 'Arm the charges and reach the western rendezvous before transport leaves.',
  },
  'Road interception': {
    defend: false,
    territorial: false,
    story: {
      USA: 'A courier is carrying the new recognition codes west. Find the lookout and block the road as the dispatch car passes.',
      USSR: 'A dispatch car is headed west with the latest flight schedules. Get its route from our observer and intercept it.',
      Vardania:
        'A courier is carrying the names of our informants. Meet the lookout and stop the car before it reaches the border.',
    },
    goal: 'Find the lookout and control the road when the courier arrives.',
  },
  'Signal hunt': {
    defend: false,
    territorial: false,
    story: {
      USA: 'A clandestine radio van is moving between farms. Calibrate the receiver, then record the short calls it makes before it goes silent.',
      USSR: 'A lookout transmits in brief bursts. Get a bearing and copy the signal before the station shuts down.',
      Vardania:
        'A mobile transmitter is directing attacks on the district posts. Get a bearing and record the bursts for our investigators.',
    },
    goal: 'Record twelve seconds across three short transmissions.',
  },
  'Search and rescue': {
    defend: false,
    territorial: false,
    story: {
      USA: 'A Huey crew put out a Mayday and disappeared from the net. Two survival beacons are still transmitting. Get both men to the ambulance.',
      USSR: 'A Mi-8 made a forced landing behind a roadblock. Two wounded airmen are calling on their emergency sets. Bring them to the ambulance.',
      Vardania:
        'A police helicopter went down while mapping illegal checkpoints. Two beacons are active. Get the crew to the ambulance.',
    },
    goal: 'Evacuate both casualties within 75s.',
  },
}
export type Task = keyof typeof orders
// Write the return from the completed battle while its checkpoint is still known.
export function operationReturn(task: Task, win: boolean, leg: number) {
  switch (task) {
    case 'Convoy escort':
      return win
        ? 'The last truck cleared the crossing.'
        : leg
          ? 'The column left the checkpoint but never reached the crossing.'
          : 'The drivers could not form up at the checkpoint.'
    case 'Facility protection':
      return win
        ? 'The operators have the field telephones working again.'
        : 'The switchboard is still dead. Field telephone lines remain down.'
    case 'Village defense':
      return win
        ? 'The school reports all families clear of the road.'
        : 'The school lost its safe route out of the village.'
    case 'Recovery':
      return win
        ? 'The intelligence officer signed for the film.'
        : leg
          ? 'The film left the wreck but never reached the handoff.'
          : 'The camera film is still at the wreck.'
    case 'VIP protection':
      return win ? 'The parliamentary delegate arrived for the vote.' : 'The delegate missed the vote.'
    case 'Reconnaissance':
      return win
        ? 'The signals section identified the command net.'
        : 'The signals section needs a longer recording.'
    case 'Evacuation':
      return [
        'No buses got through.',
        'One bus reached the shelters.',
        'Two buses reached the shelters.',
        'All three buses reached the shelters.',
      ][leg]
    case 'Supply drop':
      return win ? 'The garrison received the supplies.' : 'The delivery failed to reach the garrison.'
    case 'Demolition raid':
      return win
        ? 'The raid cut enemy supply traffic.'
        : 'The raiding party missed its objective or extraction.'
    case 'Road interception':
      return win
        ? 'The dispatch papers reached our intelligence desk.'
        : 'The courier slipped through the cordon.'
    case 'Signal hunt':
      return win
        ? 'Signals identified the mobile station.'
        : 'The recording was too short to locate the station.'
    case 'Search and rescue':
      return 'Aircrew recovery detail.'
  }
}
export const duration = (task: Task) => {
  switch (task) {
    case 'Village defense':
    case 'Search and rescue':
      return 75
    case 'VIP protection':
      return 90
    case 'Facility protection':
      return 60
    case 'Evacuation':
      return 90
    default:
      return 135
  }
}
export function objectiveLabel(b: Battle) {
  if (b.plan.operation) {
    const stop = currentStop(b)
    return (b.war?.current.zone ?? 'A') + ' · ' + stop.name + ' · ' + stop.seconds + 's'
  }
  const task = b.plan.mission.task
  switch (task) {
    case 'Recovery':
      return b.leg ? 'Deliver film · 6s' : 'Collect film · 6s'
    case 'Convoy escort':
      return b.leg ? 'Crossing · 6s' : 'Form column · 6s'
    case 'Evacuation':
      return 'Bus ' + (Math.min(2, b.leg) + 1) + '/3 · 8s'
    case 'Reconnaissance':
      return 'Listen at ' + (b.war?.current.zone ?? 'A') + ' · 12s'
    case 'VIP protection':
      return 'Leader in A · 12s'
    case 'Village defense':
      return 'Village · 75s'
    default:
      return 'Facility · 60s'
  }
}
export function timedDefense(task: Task) {
  return task === 'Facility protection' || task === 'Village defense'
}
export function updateObjective(b: Battle, present: Unit[], dt: number) {
  if (b.plan.operation) return updateRoute(b, present, dt)
  const task = b.plan.mission.task!
  const allies = present.filter((u) => !u.side)
  const enemy = present.some((u) => u.side)
  if (task === 'VIP protection' && b.units[0].down) {
    b.log('Protective detail lost its leader', 'bad')
    b.finish('Defeated')
    return
  }
  if (enemy && !allies.length) b.progress[1] += dt
  else if (task !== 'Village defense') b.progress[1] = 0
  if (enemy && !allies.length && b.progress[1] >= 6 && b.progress[1] - dt < 6) b.net('Breach')
  if (b.progress[1] >= 12 - 1e-8) {
    b.log('Patrol overran ' + (b.war?.current.zone ?? 'A'), 'bad')
    b.finish('Defeated')
    return
  }
  if (timedDefense(task)) {
    if (b.time >= b.duration / 2 && b.time - dt < b.duration / 2)
      b.net(task === 'Village defense' ? 'School' : 'Switchboard', b.leader)
    if (b.time >= b.duration || !b.units.some((u) => u.side && !u.down)) b.finish('Secured')
    return
  }
  const securing =
    task === 'Reconnaissance'
      ? allies.some((u) => !u.pinned)
      : task === 'VIP protection'
        ? allies.includes(b.units[0]) && !enemy
        : allies.length && !enemy
  if (securing) {
    if (!b.progress[0]) {
      if (task === 'Reconnaissance')
        b.net(
          'Recording',
          allies.find((u) => !u.pinned),
        )
      else if (task === 'VIP protection') b.net('Envoy', b.units[0])
      else b.net('Securing', allies[0])
    }
    for (const u of allies) u.hold += dt
    // Both the map ring and the squad monitor use a 12-unit scale.
    b.progress[0] += task === 'Evacuation' ? dt / 2 : dt
    if (task === 'Evacuation' && b.progress[0] >= (b.leg + 1) * 4 - 1e-8) {
      b.leg++
      if (b.leg <= 2) b.net(b.leg === 1 ? 'BusOne' : 'BusTwo', allies[0])
      b.log('Bus ' + b.leg + ' clear', 'good')
    }
    if ((task === 'Convoy escort' || task === 'Recovery') && !b.leg && b.progress[0] >= 6 - 1e-8) {
      b.leg = 1
      b.net(task === 'Recovery' ? 'Film' : 'Column', allies[0])
      b.center = objective(task === 'Recovery')
      b.log(
        task === 'Recovery' ? 'Film recovered · Return west to A' : 'Column rolling · Escort east to A',
        'good',
      )
      for (const u of b.units) {
        u.goal = { ...b.center }
        u.post = undefined
        u.cover = undefined
        u.path = []
        u.mind.team.leg = undefined
        u.nextThink = 0
      }
    }
    if (b.progress[0] >= 12 - 1e-8) {
      b.finish('Secured')
      return
    }
  } else if (task === 'Evacuation') b.progress[0] = b.leg * 4
  else if (task === 'VIP protection') b.progress[0] = 0
  if (b.time >= b.duration) b.finish('Timed out')
}
