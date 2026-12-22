import { objective } from './arena'
import type { Battle, Unit } from './sim'

// The signed plan carries the objective, so playback never reads today's world.
export const orders = {
  'Convoy escort': {
    defend: true,
    territorial: true,
    story:
      'A supply column is stranded on the approach road. Clear the first checkpoint and escort the trucks through the crossing.',
    goal: 'Hold A alone for 6s at each of two stops, west to east. Order Advance to follow the column. Losing contact pauses the escort.',
  },
  'Facility protection': {
    defend: true,
    territorial: true,
    story:
      'Engineers are restarting the district power feed. Protect the switching station until the grid comes back online.',
    goal: 'Deny the patrol 12 consecutive seconds alone at A. Last 60s or eliminate the patrol.',
  },
  'Village defense': {
    defend: true,
    territorial: true,
    story:
      'The village council has opened the school as a shelter. Keep hostile troops outside the cordon.',
    goal: 'Deny the patrol 12 seconds alone at A in total. Incursions add up. Last 75s or eliminate the patrol.',
  },
  Recovery: {
    defend: false,
    territorial: true,
    story:
      'A downed signals aircraft carried a classified recorder. Recover the case and bring it back to the liaison team.',
    goal: 'Hold A alone for 6s to recover the recorder, then 6s at the western handoff. Order Advance to return. Progress pauses outside the zone.',
  },
  'VIP protection': {
    defend: true,
    territorial: false,
    story:
      'A parliamentary envoy is meeting the local council. Your field leader is personally responsible for the protective detail.',
    goal: 'Keep the original leader alive and on their feet. Escort the envoy inside A for 12 uninterrupted seconds with that leader.',
  },
  Reconnaissance: {
    defend: false,
    territorial: false,
    story:
      'The liaison office needs the call signs of units using the crossing. Get a scout into the listening area.',
    goal: 'Record 12s inside A with an unpinned operator. Contested time counts. Success establishes a seven-day intelligence network.',
  },
  Evacuation: {
    defend: true,
    territorial: false,
    story:
      'Buses are waiting for an armed detail to load displaced families. Keep the pickup point open for three departures.',
    goal: 'Hold A alone for 8s per bus. Interruptions reset the current bus. Each bus shelters families. All three must leave for payment.',
  },
  'Search and rescue': {
    defend: false,
    territorial: false,
    story:
      'Two missing aircrew have signalled from the crash site. Locate both beacons and bring the wounded to the ambulance.',
    goal: 'Evacuate both casualties within 75s.',
  },
}
export type Task = keyof typeof orders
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
  const task = b.plan.mission.task
  switch (task) {
    case 'Recovery':
      return b.leg ? 'Deliver case · 6s' : 'Collect case · 6s'
    case 'Convoy escort':
      return b.leg ? 'Crossing · 6s' : 'Form column · 6s'
    case 'Evacuation':
      return 'Bus ' + (Math.min(2, b.leg) + 1) + '/3 · 8s'
    case 'Reconnaissance':
      return 'Listen at A · 12s'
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
  if (b.progress[1] >= 12 - 1e-8) {
    b.log('Patrol overran A', 'bad')
    b.finish('Defeated')
    return
  }
  if (timedDefense(task)) {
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
    for (const u of allies) u.hold += dt
    // Both the map ring and the squad monitor use a 12-unit scale.
    b.progress[0] += task === 'Evacuation' ? dt / 2 : dt
    if (task === 'Evacuation' && b.progress[0] >= (b.leg + 1) * 4 - 1e-8) {
      b.leg++
      b.log('Bus ' + b.leg + ' clear', 'good')
    }
    if ((task === 'Convoy escort' || task === 'Recovery') && !b.leg && b.progress[0] >= 6 - 1e-8) {
      b.leg = 1
      b.center = objective(task === 'Recovery')
      b.log(
        task === 'Recovery' ? 'Case recovered · Return west to A' : 'Column rolling · Escort east to A',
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
