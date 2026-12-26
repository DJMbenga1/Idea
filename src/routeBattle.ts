import { tell } from './posts'
import { engaged, setOff } from './idle'
import { clear, distance, radius, type Point } from './arena'
import {
  letters,
  march,
  overrunSeconds,
  pacedRoute,
  patrolOverruns,
  surveyedRoute,
  type Operation,
  type Stop,
} from './missionRoute'
import { last, lifelike, type Plan, seasoned } from './model'
import type { Battle, Unit } from './sim'

// Only corners within the capture radius can contribute to a short walk.
// Work out their cost from the marker once per stop. A breach replaces the
// walking graph, while opening a door removes a box without replacing it.
function approaches(b: Battle) {
  const { center, paths, boxes } = b
  const corners = paths.nodes.filter((p) => distance(center, p) < radius)
  const costs = new Map<Point, number>([[center, 0]])
  const pending = [center]
  for (const from of pending) {
    for (const to of corners) {
      const cost = costs.get(from)! + distance(from, to)
      if (cost >= (costs.get(to) ?? radius) || !clear(boxes, from, to, 0.1, 0.38)) continue
      costs.set(to, cost)
      pending.push(to)
    }
  }
  costs.delete(center)
  return { center, paths, count: boxes.length, costs }
}

const cachedApproaches = new WeakMap<Battle, ReturnType<typeof approaches>>()

export function inObjective(b: Battle, u: Point) {
  if (u.lift || distance(u, b.center) > radius) return false
  if (!surveyedRoute(b.plan.operation?.revision) || clear(b.boxes, u, b.center, 0.1, 0.38)) return true
  // A tree or a crate may block the straight line without cutting off access.
  let routes = cachedApproaches.get(b)
  if (routes?.center !== b.center || routes.paths !== b.paths || routes.count !== b.boxes.length) {
    routes = approaches(b)
    cachedApproaches.set(b, routes)
  }
  for (const [corner, cost] of routes.costs)
    if (cost + distance(u, corner) <= radius && clear(b.boxes, u, corner, 0.1, 0.38)) return true
  return false
}

export function currentStop(b: Battle): Stop {
  const stops = b.plan.operation!.stops
  return b.droppedFilm ?? stops[Math.min(b.leg, stops.length - 1)]
}

// Subtracting fractional timestamps can round a whole second slightly upward.
function countdown(seconds: number) {
  return Math.max(0, Math.ceil(seconds - 1e-8)) + 's'
}

function worked(b: Battle, side: number) {
  const progress = Math.min(12, b.progress[side])
  const patrol = pacedRoute(b.plan.operation) ? (progress / 12) * overrunSeconds : progress
  return side ? patrol : (progress / 12) * currentStop(b).seconds
}

// Only show tenths already earned. Leaving even one tick early can reset a hold.
export function routeProgress(b: Battle, side: number) {
  return (Math.floor(worked(b, side) * 10 + 1e-7) / 10).toFixed(1)
}

// The map and the instructions should both withdraw the shortcut as soon
// as the remaining work can no longer fit before the deadline.
export function shortcutAvailable(b: Battle) {
  const deadline = b.plan.operation?.bypassBy
  return (
    !!deadline &&
    !b.leg &&
    !b.outcome &&
    b.time + (currentStop(b).seconds - worked(b, 0)) / workPace(b) <= deadline + 1e-8
  )
}

function burstStart(signal: NonNullable<Operation['signal']>, index: number) {
  return signal.delay + index * (signal.gap + signal.length)
}

// Use the phase's simulation clock for both the HUD and adjudication. Sampling
// at the start of a step means an eight-second transmission yields exactly 8s.
export function missionWindow(b: Battle, at = b.time) {
  const { traffic, signal } = b.plan.operation!
  const elapsed = at - (b.war?.current.start ?? 0)
  const work = currentStop(b).work
  if (traffic && work === 'intercept') {
    const left = traffic.travel[b.leg - 1] - elapsed
    return {
      kind: 'car' as const,
      left,
      label: 'Car arrives in ' + countdown(left),
    }
  }
  if (signal && work === 'record') {
    const { count, length } = signal
    for (let i = 0; i < count; i++) {
      const start = burstStart(signal, i)
      const prefix = 'Burst ' + (i + 1) + '/' + count
      if (elapsed < start - 1e-8)
        return {
          kind: 'quiet' as const,
          left: start - elapsed,
          label: prefix + ' in ' + countdown(start - elapsed),
        }
      if (elapsed < start + length - 1e-8)
        return {
          kind: 'live' as const,
          left: start + length - elapsed,
          label: prefix + ' · On air ' + countdown(start + length - elapsed),
        }
    }
    return { kind: 'ended' as const, left: 0, label: 'Station silent' }
  }
}

// The whole squad was told when the station signs off and when the car is
// due. Once the walk only just fits, nobody waits for a better moment.
export function shortOfTime(b: Battle, u: Unit) {
  const { operation } = b.plan
  if (!lifelike(b) || u.side || !operation || b.war?.closing) return false
  const window = missionWindow(b)
  if (!window || window.kind === 'ended' || distance(u, b.center) < radius - 1) return false
  const { signal } = operation
  const left =
    window.kind === 'car' || !signal
      ? window.left
      : burstStart(signal, signal.count - 1) + signal.length - (b.time - (b.war?.current.start ?? 0))
  return left < distance(u, b.center) / 1.7 + 14
}

// Work goes twice as fast once nobody is left to interrupt it. Men who broke
// off and left the field do not come back.
function workPace(b: Battle) {
  if (!pacedRoute(b.plan.operation)) return 1
  return b.units.some((u) => u.side && !u.down && !(u.reserve && b.war?.routed)) ? 1 : 2
}

// Check only hard deadlines. Movement, combat and possible interruptions
// are up to the player, and finishing on the last tick is still a success.
export function deadlineWarning(b: Battle) {
  if (b.outcome || !b.plan.operation || b.war?.closing) return
  const { signal, traffic } = b.plan.operation
  const stop = currentStop(b)
  const paced = pacedRoute(b.plan.operation)
  const left = paced ? overrunLeft(b) : undefined
  if (left != null && left < overrunSeconds - 0.5)
    return 'Patrol holds ' + (b.war?.current.zone ?? 'A') + ' · Get inside within ' + countdown(left)
  // Half the hold is enough to stop a car on a paced route.
  const share = paced && stop.work === 'intercept' ? 0.5 : 1
  const needed = Math.max(0, stop.seconds * share - worked(b, 0)) / workPace(b)
  const remaining = b.duration - b.time
  if (signal && stop.work === 'record') {
    let airtime = 0
    for (let i = 0; i < signal.count; i++) {
      const start = (b.war?.current.start ?? 0) + burstStart(signal, i)
      airtime += Math.max(0, Math.min(start + signal.length, b.duration) - Math.max(start, b.time))
    }
    if (airtime + 1e-8 < needed) return 'Too little airtime left to finish'
  }
  if (traffic && stop.work === 'intercept') {
    const arrival = missionWindow(b)!.left
    if (arrival > remaining + 1e-8) return 'Car arrives after mission ends'
    const missed = arrival + 1e-8 < needed
    const fallback = b.leg === 1 && (paced || !traffic.twoCars)
    if (missed && !fallback) return 'Too late to stop the car'
    if (b.leg === 1 && (traffic.twoCars || missed) && arrival + traffic.travel[1] > remaining + 1e-8)
      return 'Second car arrives after mission ends'
    if (missed) return 'Too late for B · Move to C'
  }
  if (b.dropAt && Math.max(b.time, b.dropAt) + needed > b.duration + 1e-8)
    return 'Too late to secure the cargo'
  if (b.extractBy && b.time + needed > b.extractBy + 1e-8) return 'Too late to finish extraction'
}

// The envoy travels with the leader. On a paced route a deputy can take over once.
export function envoyEscort(b: Battle) {
  return b.deputy ?? b.units[0]
}

// Seconds before the patrol's clock can start at this stop. Someone inside the
// circle ends the wait early.
export function graceLeft(b: Battle) {
  return b.arrived ? 0 : Math.max(0, b.graceUntil - b.time)
}
export function openStop(b: Battle) {
  if (!pacedRoute(b.plan.operation)) return
  const near = b.allies
    .filter((u) => !u.down && !u.reserve && u.convoyIndex == null)
    .reduce((n, u) => Math.min(n, distance(u, b.center)), Infinity)
  b.arrived = false
  b.graceUntil = b.time + 12 + (Number.isFinite(near) ? march(near) : 0)
}
// Seconds until the patrol takes the stop, while it holds the circle alone.
export function overrunLeft(b: Battle) {
  if (!b.plan.operation || !patrolOverruns(b.plan) || b.progress[1] <= 0) return
  const seconds = pacedRoute(b.plan.operation) ? overrunSeconds : 12
  return Math.max(0, (1 - b.progress[1] / 12) * seconds)
}

// Share of the fee earned by the stages that were finished. A squad that pulls
// out after the second bus is still paid for two buses.
export function routeShare(b: Battle) {
  const op = b.plan.operation
  if (!pacedRoute(op)) return b.outcome === 'Secured' ? 1 : 0
  const { task, stops, signal } = op!
  let share: number
  if (b.outcome === 'Secured') share = b.missedCar ? 0.6 : 1
  else if (task === 'Evacuation') share = 0.3 * b.worked
  else {
    const stages = stops.length > 2 ? [0, 0.25, 0.5] : [0, 0.4]
    share = stages[Math.min(b.worked, stages.length - 1)]
    // Half a recording is worth something to the signals section.
    if (signal && currentStop(b).work === 'record' && b.progress[0] >= 6)
      share += (1 - share) * (b.progress[0] / 12) * 0.8
  }
  // Leaving on the first good excuse should never be the best paid plan.
  if (b.outcome === 'Withdrawn') share *= 0.5
  if (b.deputy) share *= 0.8
  return Math.round(share * 20) / 20
}

// What the client owes for part of the job, in one line for the briefing.
export function stagePay(plan: Plan) {
  const op = plan.operation
  if (!pacedRoute(op) || plan.mission.finale || plan.elimination) return
  const { task, stops } = op!
  if (task === 'Evacuation') return 'Each bus pays 30% of the fee.'
  if (stops.length < 3) return `${stops[0].name} alone pays 40% of the fee.`
  return `Finishing A pays 25% of the fee and B 50%, even if the rest fails.`
}

function assigned(b: Battle, u: Unit, stop: Stop) {
  return (
    (stop.work !== 'escort' || u === envoyEscort(b)) &&
    (stop.work !== 'deliver' || u === b.carrier) &&
    (!b.raiders || b.raiders.includes(u))
  )
}

// Keep the countdown and carrier name visible while someone rounds a wall.
export function accessBlocked(b: Battle) {
  if (!surveyedRoute(b.plan.operation?.revision) || b.outcome || b.droppedFilm) return false
  const stop = currentStop(b)
  const near = b.allies.filter(
    (u) => !u.down && !u.reserve && !u.lift && assigned(b, u, stop) && distance(u, b.center) <= radius,
  )
  return near.length > 0 && !near.some((u) => inObjective(b, u))
}

export function routeHint(b: Battle) {
  const { bypassBy, stops } = b.plan.operation!
  if (b.outcome) return b.outcome === 'Secured' ? 'Route complete' : b.outcome
  const window = missionWindow(b)
  if (window) return window.label
  if (b.extractBy) {
    const survivors = b.raiders?.filter((u) => !u.down)
    const rider = survivors?.length === 1 ? last(survivors[0].s) + ' · ' : ''
    return rider + 'Transport leaves in ' + countdown(b.extractBy - b.time)
  }
  if (b.dropAt && b.time < b.dropAt - 1e-8) return 'Cargo lands in ' + countdown(b.dropAt - b.time)
  if (b.droppedFilm) {
    const close = b.allies.filter((u) => !u.down && !u.reserve && !u.lift && distance(u, b.center) <= 3)
    if (close.length && !close.some((u) => canReachCase(b, u))) return 'Case blocked · Move around cover'
    return 'Get within 3 m of the case'
  }
  if (bypassBy && shortcutAvailable(b)) return 'Skip B · Finish A in ' + countdown(bypassBy - b.time)
  if (b.carrier) return 'Film · ' + last(b.carrier.s)
  if (currentStop(b).work === 'escort')
    return (b.deputy ? 'Deputy · ' : 'Leader · ') + last(envoyEscort(b).s)
  const next = stops[b.leg + 1]
  if (next) return 'Next ' + letters[b.leg + 1] + ' · ' + next.name
  if (pacedRoute(b.plan.operation)) {
    const wait = graceLeft(b)
    if (wait > 1 && patrolOverruns(b.plan)) return 'Patrol cannot take it for ' + countdown(wait)
    const paced = {
      extract: 'Get anyone to the transport',
      cargo: 'Cargo down · Hold the zone',
      guard: 'Contest pauses the work',
      board: 'Contest pauses boarding',
      repair: 'Repairs decay when nobody is there',
      escort: 'Protect the envoy',
    }[currentStop(b).work as string]
    if (paced) return paced
  }
  return {
    intercept: 'Hold through arrival',
    record: 'Record the signal',
    extract: 'Get to the transport',
    cargo: 'Cargo down · Hold the zone',
    listen: 'Contested time counts',
    repair: 'Repairs decay if interrupted',
    secure: 'Secure the zone',
    guard: 'Hold without interruption',
    board: 'Hold without interruption',
    escort: 'Protect the leader',
    collect: 'Retrieve the film',
    deliver: 'Bring the carrier inside',
  }[currentStop(b).work]
}

function redirect(b: Battle, message: string) {
  const stop = currentStop(b)
  const zone = b.droppedFilm ? 'F' : letters[b.leg]
  b.center = { x: stop.x, y: stop.y }
  b.progress[0] = 0
  if (b.plan.operation!.task !== 'Village defense' || pacedRoute(b.plan.operation)) b.progress[1] = 0
  b.war?.nextStop(b, zone, message + ' · ' + zone + ' / ' + stop.name)
  openStop(b)
  for (const u of b.units) {
    // A patrol that has already broken off keeps going.
    if (u.side && b.war?.retreat?.rout) continue
    if (u.side && seasoned(b) && !b.plan.adversary && !u.reserve) {
      // Nobody on the other side has told them. Word comes round in its own time.
      const place = { x: stop.x + 3, y: stop.y + ((u.slot % 5) - 2) * 2 }
      const open = clear(b.boxes, place, b.center, 0.1, 0.45) && b.paths.find(u, place).length
      tell(b, u, open ? place : { ...b.center })
      continue
    }
    const p = { x: stop.x + (u.side ? 3 : -3), y: stop.y + ((u.slot % 5) - 2) * 2 }
    // A reachable slot behind a wall can leave both squads standing still
    // on opposite sides of a contested checkpoint.
    const revision = b.plan.operation!.revision
    const open = clear(b.boxes, p, revision ? b.center : p, surveyedRoute(revision) ? 0.1 : 0, 0.45)
    u.goal = !b.droppedFilm && open && b.paths.find(u, p).length ? p : { ...b.center }
    u.path = []
    // The next stop can wait until he is out of this.
    if (!(seasoned(b) && engaged(b, u))) u.post = u.cover = u.mind.team.leg = undefined
    setOff(b, u)
    u.mind.perimeter = undefined
    u.squad.pending = u.squad.order = u.squad.repeat = undefined
    u.squad.nextCall = u.nextThink = 0
  }
}

function dropPoint(b: Battle, u: Unit): Point {
  // A fallen carrier can be on a staircase or against a fresh collapse.
  // Leave the case at the closest accessible ground-floor approach.
  const p = { x: u.x, y: u.y }
  if (clear(b.boxes, p, p, 0, 0.4) && b.paths.find(b.center, p).length) return p
  return (
    b.paths.nodes
      .slice()
      .sort((a, c) => distance(a, p) - distance(c, p))
      .find((q) => b.paths.find(b.center, q).length) ?? b.center
  )
}

function canReachCase(b: Battle, u: Unit) {
  // A route around a wall is enough to approach the case, but the actual
  // pickup needs an unobstructed reach, including through a doorway.
  return !b.plan.operation?.revision || clear(b.boxes, u, b.center, 0.1)
}

function ready(b: Battle, u: Unit) {
  return (
    !u.pinned &&
    !u.aid &&
    !u.drag &&
    u.stunnedUntil <= b.time &&
    u.panickedUntil <= b.time &&
    u.human.response?.kind !== 'Frozen'
  )
}

function complete(b: Battle, worker: Unit, allies: Unit[]) {
  const { task, stops, bypassBy, flightSeconds, extractionSeconds } = b.plan.operation!
  const stop = currentStop(b)
  if (stop.work === 'collect') {
    b.carrier = worker
    b.net('Film', worker)
    if (b.droppedFilm) {
      b.droppedFilm = undefined
      redirect(b, last(worker.s) + ' recovered the film')
      return
    }
  }
  if (stop.work === 'board') {
    if (b.leg < 2) b.net(b.leg ? 'BusTwo' : 'BusOne', worker)
    b.log('Bus ' + (b.leg + 1) + ' clear', 'good')
  }
  if (stop.work === 'intercept' && !b.plan.operation!.traffic!.twoCars) {
    b.worked++
    b.finish('Secured')
    return
  }
  b.worked++
  if (b.leg === stops.length - 1) {
    // The relief ledger counts completed buses even on a later withdrawal.
    if (task === 'Evacuation') b.leg++
    b.finish('Secured')
    return
  }
  if (task === 'Convoy escort' && !b.leg) b.net('Column', worker)
  if (task === 'Village defense' && !b.leg) b.net('School', worker)
  const bypass = !b.leg && bypassBy != null && b.time <= bypassBy
  b.leg += bypass ? 2 : 1
  redirect(b, bypass ? 'Shortcut open · B bypassed' : stop.name + ' complete')
  if (currentStop(b).work === 'intercept') b.net(b.leg === 1 ? 'Courier' : 'NextCar', worker)
  if (currentStop(b).work === 'record') b.net('Bearing', worker)
  if (currentStop(b).work === 'cargo' && flightSeconds) {
    b.dropAt = b.time + flightSeconds
    b.net('Inbound', worker)
    b.log('Drop inbound · ' + flightSeconds + 's')
  }
  if (currentStop(b).work === 'extract' && extractionSeconds) {
    if (b.plan.operation!.requireRaider) b.raiders = allies
    b.extractBy = Math.min(b.duration, b.time + extractionSeconds)
    b.net('Extract', worker)
    b.log('Transport leaving in ' + countdown(b.extractBy - b.time), 'bad')
  }
  if (seasoned(b) && b.war && !b.plan.adversary)
    b.war.reliefAt ??= b.time + 6 + (b.plan.mission.seed % 7)
  else b.war?.deploy(b, 1, 'Counterattack at ' + letters[b.leg])
}

export function updateRoute(b: Battle, present: Unit[], dt: number) {
  const { task, bypassBy } = b.plan.operation!
  if (b.raiders?.every((u) => u.down)) {
    b.log('No one from the raiding party can reach transport', 'bad')
    b.finish('Defeated')
    return
  }
  if (task === 'VIP protection' && envoyEscort(b).down) {
    const heir =
      pacedRoute(b.plan.operation) && !b.deputy
        ? b.allies
            .filter((u) => !u.down && !u.reserve)
            .sort((a, c) => distance(a, b.units[0]) - distance(c, b.units[0]))[0]
        : undefined
    if (!heir) {
      b.log(b.deputy ? 'The envoy has no escort left' : 'Protective detail lost its leader', 'bad')
      b.finish('Defeated')
      return
    }
    b.deputy = heir
    b.progress[0] = 0
    b.log(
      last(heir.s) +
        ' takes over the envoy' +
        (b.plan.mission.finale || b.plan.adversary ? '' : ' · Fee down 20%'),
      'bad',
      heir,
    )
  }
  if (b.carrier?.down) {
    b.droppedFilm = {
      ...dropPoint(b, b.carrier),
      name: 'Recover case',
      work: 'collect',
      seconds: 3,
      landmark: 'Dropped film',
    }
    b.carrier = undefined
    redirect(b, 'Film dropped')
    b.net('Dropped')
    present = []
  }
  if (!b.leg && bypassBy && b.time > bypassBy && b.time - dt <= bypassBy + 1e-8)
    b.log('Shortcut closed · ' + b.plan.operation!.stops[1].name + ' at B required', 'bad')
  const stop = currentStop(b)
  const allies = present.filter((u) => !u.side)
  const paced = pacedRoute(b.plan.operation)
  // A pinned man or one bandaging a friend cannot dispute the ground.
  const enemy = present.some((u) => u.side && (!paced || (!b.war?.routed && ready(b, u))))
  if (allies.length) b.arrived = true
  if (paced) {
    if (enemy && !allies.length && patrolOverruns(b.plan)) {
      if (!graceLeft(b)) {
        const before = b.progress[1]
        b.progress[1] = Math.min(12, before + (dt * 12) / overrunSeconds)
        if (!before) b.net('Breach')
        if (b.progress[1] >= 12 - 1e-8) {
          b.log('Patrol overran ' + b.war?.current.zone, 'bad')
          b.finish('Defeated')
          return
        }
      }
    } else b.progress[1] = Math.max(0, b.progress[1] - (dt * 12) / overrunSeconds / 2)
  } else if (enemy && !allies.length) {
    if (patrolOverruns(b.plan)) {
      b.progress[1] += dt
      if (b.progress[1] >= 6 && b.progress[1] - dt < 6) b.net('Breach')
      if (b.progress[1] >= 12 - 1e-8) {
        b.log('Patrol overran ' + b.war?.current.zone, 'bad')
        b.finish('Defeated')
        return
      }
    }
  } else if (task !== 'Village defense') b.progress[1] = 0

  const worker = allies.find(
    (u) =>
      ready(b, u) &&
      assigned(b, u, stop) &&
      (!b.droppedFilm || (distance(u, b.center) <= 3 && canReachCase(b, u))),
  )
  const rate = workPace(b) * (12 / stop.seconds)
  if (b.dropAt && Math.abs(b.time - b.dropAt) < 1e-8) {
    b.net('Landed')
    b.log('Cargo down · Secure the crates')
  }
  const window = missionWindow(b, b.time - dt)
  const listening = stop.work === 'listen' || stop.work === 'record'
  const active = window?.kind !== 'quiet' && window?.kind !== 'ended'
  if (worker && active && (!b.dropAt || b.time > b.dropAt + 1e-8) && (!enemy || listening)) {
    if (!b.progress[0])
      b.net(
        listening
          ? 'Recording'
          : stop.work === 'escort' && b.leg === b.plan.operation!.stops.length - 1
            ? 'Envoy'
            : 'Securing',
        worker,
        stop.name,
      )
    for (const u of allies) if (ready(b, u)) u.hold += dt
    b.progress[0] = Math.min(12, b.progress[0] + dt * rate)
    if (b.progress[0] >= 12 - 1e-8 && (!window || window.kind !== 'car' || window.left <= dt + 1e-8))
      complete(b, worker, allies)
  } else if (paced) {
    // A contest holds the work where it is. Walking away loses it slowly.
    if (!listening && stop.work !== 'secure' && !allies.length)
      b.progress[0] = Math.max(0, b.progress[0] - (dt * rate) / (enemy ? 1 : 2))
  } else if (stop.work === 'repair') b.progress[0] = Math.max(0, b.progress[0] - (dt * rate) / 2)
  else if (!listening && stop.work !== 'secure') b.progress[0] = 0
  if (b.outcome) return
  if (window?.kind === 'car' && window.left <= dt + 1e-8 && currentStop(b) === stop) {
    // Half the hold with someone still on the road is enough to stop a car.
    if (paced && worker && b.progress[0] >= 6) {
      complete(b, worker, allies)
      return
    }
    if (b.leg === 1 && (paced || !b.plan.operation!.traffic!.twoCars)) {
      b.missedCar = b.plan.operation!.traffic!.twoCars
      b.leg++
      redirect(b, 'Car got through · Last chance')
      b.net('Missed')
    } else {
      b.log('Courier escaped the roadblock', 'bad')
      b.finish('Timed out')
      return
    }
  }
  if (window?.kind === 'quiet' && window.left <= dt + 1e-8) {
    b.net('Burst')
    b.log('Transmitter on air')
  }
  if (window?.kind === 'live' && window.left <= dt + 1e-8 && missionWindow(b)?.kind === 'ended') {
    b.log('Station went silent', 'bad')
    b.finish('Timed out')
    return
  }
  if (!b.outcome && b.extractBy && b.time >= b.extractBy - 1e-8) {
    b.log('Transport departed', 'bad')
    b.finish('Timed out')
  }
  if (!b.outcome && b.time >= b.duration) b.finish('Timed out')
}
