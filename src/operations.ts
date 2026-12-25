import { currentStop, updateRoute } from './routeBattle'
import { objective } from './arena'
import type { Battle, Unit } from './sim'

// The signed plan carries the objective, so playback never reads today's world.
export const orders = {
  'Convoy escort': {
    defend: true,
    territorial: true,
    story: {
      USA: [
        'Our M35 trucks are carrying field telephone cable to the Orna line. Meet the drivers at the west checkpoint and get the column through.',
        'Six drivers have waited two nights for an escort. They are carrying generators for the field hospital. Take them east before they turn around.',
        'The Home Guard is down to its last crates of rifle rounds. Our trucks are loaded and the road is open for an hour. Get the column across.',
      ],
      USSR: [
        'The railhead has released a column of Ural trucks with fuel for the Workers’ Front. Escort them from the west checkpoint to the crossing.',
        'A repair column has parts for the pumping station. The drivers heard shooting ahead and stopped. Walk them through to the crossing.',
        'Winter coats and lamp oil for the railway families are standing at the checkpoint. The last escort did not arrive. Bring the trucks in.',
      ],
      Drevnik: [
        'The last trucks carrying flour to the district kitchens are pinned at the checkpoint. Get the drivers across the Orna.',
        'The seed potatoes have to be in the ground this week. Militia have turned the trucks back twice. See them across this time.',
        'A column with coal for the hospital boilers left at dawn and stopped at the first roadblock. Open the road and keep it open until the last truck is through.',
      ],
    },
    goal: 'Hold A alone for 6s at each of two stops, west to east. Order Advance to follow the column. Losing contact pauses the escort.',
  },
  'Facility protection': {
    defend: true,
    territorial: true,
    story: {
      USA: [
        'The district telephone exchange still has a line to the U.S. field hospital. Hold the switchboard while the linemen put it back in service.',
        'The linemen need twenty minutes with the relay cabinet and nobody shooting at them. Give them that.',
        'Someone cut the trunk cable twice this week. Our technicians are going back in. Stay with them until the board lights up.',
      ],
      USSR: [
        'Our signals battalion has requisitioned the district exchange. Guard the building until the operators restore the trunk line to our rail office.',
        'The substation feeds the signal boxes on the whole line. A repair crew is on its way. Keep the raiders off them until the current is back.',
        'The militia plans to burn the switch room before our engineers can use it. Get there first and hold it.',
      ],
      Drevnik: [
        'The emergency lines to three towns run through this exchange. Hold the switchboard while our technicians reconnect the shelters.',
        'The pumping station has one set of spare valves and two men who can fit them. Guard both until the water runs.',
        'The night operator is still at her post and still taking calls. Keep her line open until relief arrives.',
      ],
    },
    goal: 'Deny the patrol 12 consecutive seconds alone at A. Last 60s or eliminate the patrol.',
  },
  'Village defense': {
    defend: true,
    territorial: true,
    story: {
      USA: [
        'The Home Guard has moved families into the school cellar. Armed scouts are approaching the village. Hold the road until the last family is clear.',
        'The village let our medics use the clinic. A patrol is coming to make an example of them. Stand in the road.',
        'Forty people are waiting for the evening bus. The scouts will reach the houses first. Hold them at the edge of the village.',
      ],
      USSR: [
        'The Workers’ Front has turned the school into a shelter. A rival patrol is moving up the road. Keep it outside the village.',
        'The families of the signalmen live at the end of this road. The militia has a list of names. Keep them out until everyone has gone.',
        'The cooperative voted to keep its grain. Armed men are coming to collect it. Hold the village until the carts are away.',
      ],
      Drevnik: [
        'The school is the only shelter for miles. Keep the raiders out until our wardens can move the families.',
        'The mayor refused to hand over the village radio. A raiding party is on its way to take it. Hold the road out.',
        'The wardens have moved the old people into the church hall. They need time to bring the carts round. Buy it for them.',
      ],
    },
    goal: 'Deny the patrol 12 seconds alone at A in total. Incursions add up. Last 75s or eliminate the patrol.',
  },
  Recovery: {
    defend: false,
    territorial: true,
    story: {
      USA: [
        'An OV-1 Mohawk came down carrying a reel of radar film. Retrieve the film canister and bring it west to our intelligence officer.',
        'The pilot walked out. The camera did not. Bring the film west before somebody else develops it.',
        'A courier plane came down with a sealed canister aboard. Our officer is waiting on the west road with the engine running.',
      ],
      USSR: [
        'A reconnaissance jet went down before the observer could destroy the camera magazine. Recover the film and deliver it to the liaison car west of the wreck.',
        'Our drone landed in the wrong field. The film shows every gun position in the valley. Collect it and get it back to the car.',
        'The observer hid the canister before he was picked up. We have the place. Bring it west tonight.',
      ],
      Drevnik: [
        'A survey plane photographed a weapons dump before it went down. Recover the film and deliver it to the district magistrate.',
        'A crop plane photographed men burying crates in the woods. The pilot landed badly. We need his film, not his aircraft.',
        'The film shows who opened fire on the ferry. Both sides would like it lost. Bring it to the magistrate.',
      ],
    },
    goal: 'Hold A alone for 6s to recover the film, then 6s at the western handoff. Order Advance to return. Progress pauses outside the zone.',
  },
  'VIP protection': {
    defend: true,
    territorial: false,
    story: {
      USA: [
        'A Home Guard deputy has the swing vote on access to the Orna bridges. Your field leader must escort her to the council meeting.',
        'The deputy has agreed to testify about the arms flights. She will not travel without your leader beside her.',
        'A banker with the militia’s account book wants to cross over. Get him to the council building in one piece.',
      ],
      USSR: [
        'The Workers’ Front delegate carries the original rail agreement. Escort him to the council meeting before Parliament votes on military traffic.',
        'The rail union has chosen a new chairman. Two men have already tried to stop him from taking the chair. Walk him in.',
        'A defecting officer will read his statement to Parliament today. Your leader is the only escort he trusts.',
      ],
      Drevnik: [
        'The Interior Minister is meeting both parties to negotiate a ceasefire. Your leader must get the minister to the council alive.',
        'The returning officer has the sealed ballots from four villages. Get him to the count.',
        'The judge has signed eleven warrants and slept in a different house every night since. See her to the courthouse.',
      ],
    },
    goal: 'Keep the original leader alive and on their feet. Escort the envoy inside A for 12 uninterrupted seconds with that leader.',
  },
  Reconnaissance: {
    defend: false,
    territorial: false,
    story: {
      USA: [
        'Our listening post picked up a new call sign. Get close enough to log the next transmission for the signals section.',
        'A new battery has been firing by the clock. Somebody is giving it corrections. Find the frequency and bring us a recording.',
        'The net went quiet the night our convoy was hit. It is talking again. Get close and listen.',
      ],
      USSR: [
        'A militia command net has gone back on the air. Our radio section needs a recording to identify the unit at the crossing.',
        'An officer with a foreign accent is running the net in this district. Record his voice. Our people will put a name to it.',
        'The other company changes codes at noon. We need the last transmission before and the first one after.',
      ],
      Drevnik: [
        'Someone is passing police routes to gunmen. Record their radio traffic for the district investigators.',
        'The gunmen knew about the last police raid an hour before it began. Find out who they talk to.',
        'Farmers hear voices on their radios after dark. Take a receiver out there and write down everything.',
      ],
    },
    goal: 'Record 12s inside the marked zone with an unpinned operator. Contested time counts. Success establishes a seven-day intelligence network.',
  },
  Evacuation: {
    defend: true,
    territorial: false,
    story: {
      USA: [
        'The district hospital has three buses but no drivers willing to cross the militia roadblocks alone. Cover all three boarding points until the last bus leaves.',
        'The militia has given the residents until dark to leave. We have three buses. Do not let any of them go half empty.',
        'The dam road is mined and the bridge will not last. Three buses can still get through. Cover the stops.',
      ],
      USSR: [
        'The district motor pool has released three buses for the shelters. Keep the boarding points clear of raiding parties until all three depart.',
        'The railway families were promised a train. They are getting three buses. Keep the raiders off until the doors close.',
        'Shells are falling on the workers’ blocks. Our drivers will make one trip each. Hold the road for all three.',
      ],
      Drevnik: [
        'Gunmen have cut the road to the shelters. Hold the boarding points until all three evacuation buses leave.',
        'The children’s home has no cellar and the guns are getting closer. Three buses, one trip. Hold every stop.',
        'The council has found beds for two hundred people in the next valley. Get them on the buses.',
      ],
    },
    goal: 'Hold A alone for 8s per bus. Interruptions reset the current bus. Each bus shelters families. All three must leave for payment.',
  },
  'Supply drop': {
    defend: true,
    territorial: false,
    story: {
      USA: [
        'Our trucks cannot reach the garrison. Signal the C-130 from the ground, then keep the drop zone clear until the crew can unload the pallets.',
        'The garrison has been eating cold rations for nine days. One aircraft can make the run. Mark the field and guard what lands.',
        'Batteries, plasma and mail are already in the air. Light the approach and be standing there when it comes down.',
      ],
      USSR: [
        'The field hospital has run short of medical stores. Guide the Antonov in and recover the crates before the rival patrol arrives.',
        'The road is cut at both ends. The pilot can hold for ten minutes over a marked field. Mark it.',
        'Our aircrew will not drop on a dark field again. Show them a light and stay with the crates.',
      ],
      Drevnik: [
        'The pass is closed. Mark a drop zone for the relief flight and secure the medicine for our clinics.',
        'The clinic has no insulin left. The relief flight has some. Keep the field clear until it is on the ground.',
        'The army has lent us one aircraft for one hour. Put out the markers and bring in the flour.',
      ],
    },
    goal: 'Mark the approach, cover the drop zone and secure the cargo.',
  },
  'Demolition raid': {
    defend: false,
    territorial: false,
    story: {
      USA: [
        'Hostile scouts are using the district relay to coordinate fuel deliveries. Disable the relay and get your people out to the west.',
        'Trucks leave this depot every night with their lights off. Put it out of business and come home west.',
        'A repeater on this ground is the reason our patrols keep walking into trouble. Take it down.',
      ],
      USSR: [
        'Rival supply columns depend on a forward dispatch post. Destroy the post and reach the western rendezvous before our transport leaves.',
        'The other side has set up a workshop to mend its captured trucks. Wreck the tools and leave.',
        'Fuel for their whole advance passes through one pump house. We have the charges. You have the evening.',
      ],
      Drevnik: [
        'The raiders use a stolen relay to coordinate attacks on council offices. Destroy it and withdraw west.',
        'Mortar bombs are being stacked in a farm building. The nearest school is across the road. Destroy them where they are.',
        'The gunmen print their passes on a stolen press. Break the press and withdraw west.',
      ],
    },
    goal: 'Arm the charges and reach the western rendezvous before transport leaves.',
  },
  'Road interception': {
    defend: false,
    territorial: false,
    story: {
      USA: [
        'A courier is carrying the new recognition codes west. Find the lookout and block the road as the dispatch car passes.',
        'A paymaster is driving west with a month’s wages for the militia. Stop the car. The money can go to the district.',
        'Their liaison officer changes cars but never changes roads. Our lookout has the time. Be there first.',
      ],
      USSR: [
        'A dispatch car is headed west with the latest flight schedules. Get its route from our observer and intercept it.',
        'A car with false plates leaves at the same hour every week. Tonight it will be carrying our stolen rail plans.',
        'The courier burns his papers if he sees a roadblock too soon. Wait for the lookout and close the road behind him.',
      ],
      Drevnik: [
        'A courier is carrying the names of our informants. Meet the lookout and stop the car before it reaches the border.',
        'A man wanted for the market bombing is being driven to the border. Put a roadblock in front of him.',
        'Someone sold the relief convoy’s timetable. The buyer is on the west road tonight. Stop his car.',
      ],
    },
    goal: 'Find the lookout and control the road when the courier arrives.',
  },
  'Signal hunt': {
    defend: false,
    territorial: false,
    story: {
      USA: [
        'A clandestine radio van is moving between farms. Calibrate the receiver, then record the short calls it makes before it goes silent.',
        'Three short calls every night, never from the same place. We need twelve seconds of tape to fix it.',
        'Our aircraft are being tracked by somebody with a good radio and a better view. Find his frequency.',
      ],
      USSR: [
        'A lookout transmits in brief bursts. Get a bearing and copy the signal before the station shuts down.',
        'A numbers station has started up inside our own lines. It never talks for long. Be listening when it does.',
        'The transmitter moves by cart and hides in barns. Take the bearing first. The voice comes after.',
      ],
      Drevnik: [
        'A mobile transmitter is directing attacks on the district posts. Get a bearing and record the bursts for our investigators.',
        'Someone reads out the patrol roster every evening. The bursts are short. Record enough of them for a warrant.',
        'A pirate set is sending ambulances to the wrong roads. Get a bearing and put the operator on tape.',
      ],
    },
    goal: 'Record twelve seconds across several short transmissions.',
  },
  'Search and rescue': {
    defend: false,
    territorial: false,
    story: {
      USA: [
        'A Huey crew put out a Mayday and disappeared from the net. Two survival beacons are still transmitting. Get both men to the ambulance.',
        'An observation plane lost its engine over the lines. Both men got out and both are hurt. Their beacons are fading.',
        'The medevac went to fetch a casualty and became two more. Find the crew before the patrol does.',
      ],
      USSR: [
        'A Mi-8 made a forced landing behind a roadblock. Two wounded airmen are calling on their emergency sets. Bring them to the ambulance.',
        'A transport hit the trees in fog. The pilot is answering his radio. The navigator is not. Bring out both.',
        'Two airmen have been hiding since last night with one dressing between them. The ambulance can reach the west road.',
      ],
      Drevnik: [
        'A police helicopter went down while mapping illegal checkpoints. Two beacons are active. Get the crew to the ambulance.',
        'The post plane was shot down by people who will say they never saw it. The crew are still out there. Hurry.',
        'A survey helicopter came down with two civilians aboard. They have a beacon and not much time.',
      ],
    },
    goal: 'Evacuate both casualties within 75s.',
  },
}
export type Task = keyof typeof orders

// A single circle and nothing else. The opening day has its own two orders.
export const captureStory = {
  USA: [
    'A patrol has set up on ground we need by morning. Move them off it.',
    'Our supply officer wants to park twelve trucks here tomorrow. Somebody else is standing on the spot.',
    'The Home Guard lost this position last night and wants it back. You are closer.',
  ],
  USSR: [
    'A handful of scouts are counting our trucks from here. Take their place.',
    'The survey team needs an hour on this ground without company. Clear it for them.',
    'The Workers’ Front held this position for a week. A patrol slipped in at the change of shift. Remove it.',
  ],
  Drevnik: [
    'Armed men are stopping farmers on their way to market. Take the ground from under them.',
    'The district wants a police post here. Clear the present tenants.',
    'Two constables were turned back from this spot at gunpoint. Go and stand on it.',
  ],
}

// A second day grows out of the first. Whoever signs can read it in advance.
export const sequels: Record<Task, readonly Task[]> = {
  Reconnaissance: ['Demolition raid', 'Road interception', 'Recovery'],
  'Signal hunt': ['Road interception', 'Demolition raid'],
  'Convoy escort': ['Facility protection', 'Village defense'],
  'Facility protection': ['VIP protection', 'Convoy escort'],
  'Village defense': ['Evacuation', 'Supply drop'],
  Recovery: ['VIP protection', 'Signal hunt'],
  'VIP protection': ['Facility protection', 'Village defense'],
  Evacuation: ['Convoy escort', 'Supply drop'],
  'Supply drop': ['Village defense', 'Convoy escort'],
  'Demolition raid': ['Village defense', 'Reconnaissance'],
  'Road interception': ['Signal hunt', 'Recovery'],
  'Search and rescue': ['Evacuation', 'Recovery'],
}

// What the squad will actually be doing, for comparing jobs on the register.
const summaries: Record<Task | 'Capture' | 'Entrance', string> = {
  Capture: 'One circle. Take it from the patrol.',
  Entrance: 'One circle. Hold it for a minute.',
  'Convoy escort': 'Walk the trucks east, clearing each stop.',
  'Facility protection': 'Guard the repair crew at each stop.',
  'Village defense': 'Hold the village, then its exit road.',
  Recovery: 'Fetch the film and carry it back west.',
  'VIP protection': 'Your leader escorts the envoy. Keep him alive.',
  Reconnaissance: 'Get close and record at each stop.',
  Evacuation: 'Cover three buses. All three must leave.',
  'Supply drop': 'Mark the field, then hold it for the crates.',
  'Demolition raid': 'Plant charges, then get back west in time.',
  'Road interception': 'Meet the lookout, then block the road.',
  'Signal hunt': 'Take a bearing, then tape the short calls.',
  'Search and rescue': 'Two wounded airmen. Bring both to the ambulance.',
}
export const summary = ({ task, defend }: { task?: Task; defend: boolean }) =>
  summaries[task ?? (defend ? 'Entrance' : 'Capture')]

// The opening line of a briefing. The full stops in U.S. do not end it.
export const opening = (story: string) => story.match(/^.*?(?<!\b[A-Z])[.!?](?=\s|$)/)?.[0] ?? story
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
