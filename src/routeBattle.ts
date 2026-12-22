import { clear, distance, type Point } from './arena'
import { letters, type Stop } from './missionRoute'
import { last } from './model'
import type { Battle, Unit } from './sim'

export function currentStop(b: Battle): Stop {
  const stops = b.plan.operation!.stops
  return b.droppedFilm ?? stops[Math.min(b.leg, stops.length - 1)]
}

export function routeHint(b: Battle) {
  const { bypassBy, stops } = b.plan.operation!
  if (b.outcome) return b.outcome === 'Secured' ? 'Route complete' : b.outcome
  if (b.extractBy) return 'Transport leaves in ' + Math.max(0, Math.ceil(b.extractBy - b.time)) + 's'
  if (b.dropAt && b.time < b.dropAt) return 'Cargo lands in ' + Math.ceil(b.dropAt - b.time) + 's'
  if (b.droppedFilm) return 'Get within 3 m of the case'
  if (!b.leg && bypassBy && b.time <= bypassBy)
    return 'Skip B · Finish A in ' + Math.ceil(bypassBy - b.time) + 's'
  if (b.carrier) return 'Film · ' + last(b.carrier.s)
  if (currentStop(b).work === 'escort') return 'Leader · ' + last(b.units[0].s)
  const next = stops[b.leg + 1]
  if (next) return 'Next ' + letters[b.leg + 1] + ' · ' + next.name
  return {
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
  if (b.plan.operation!.task !== 'Village defense') b.progress[1] = 0
  b.war?.nextStop(b, zone, message + ' · ' + zone + ' / ' + stop.name)
  for (const u of b.units) {
    const p = { x: stop.x + (u.side ? 3 : -3), y: stop.y + ((u.slot % 5) - 2) * 2 }
    u.goal =
      !b.droppedFilm && clear(b.boxes, p, p, 0, 0.45) && b.paths.find(u, p).length ? p : { ...b.center }
    u.path = []
    u.post = u.cover = u.mind.team.leg = undefined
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

function complete(b: Battle, worker: Unit) {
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
  if (currentStop(b).work === 'cargo' && flightSeconds) {
    b.dropAt = b.time + flightSeconds
    b.net('Inbound', worker)
    b.log('Drop inbound · ' + flightSeconds + 's')
  }
  if (currentStop(b).work === 'extract' && extractionSeconds) {
    b.extractBy = Math.min(b.duration, b.time + extractionSeconds)
    b.net('Extract', worker)
    b.log('Transport leaving in ' + Math.ceil(b.extractBy - b.time) + 's', 'bad')
  }
  b.war?.deploy(b, 1, 'Counterattack at ' + letters[b.leg])
}

export function updateRoute(b: Battle, present: Unit[], dt: number) {
  const { task, bypassBy } = b.plan.operation!
  if (task === 'VIP protection' && b.units[0].down) {
    b.log('Protective detail lost its leader', 'bad')
    b.finish('Defeated')
    return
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
  const enemy = present.some((u) => u.side)
  if (enemy && !allies.length) {
    b.progress[1] += dt
    if (b.progress[1] >= 6 && b.progress[1] - dt < 6) b.net('Breach')
    if (b.progress[1] >= 12 - 1e-8) {
      b.log('Patrol overran ' + b.war?.current.zone, 'bad')
      b.finish('Defeated')
      return
    }
  } else if (task !== 'Village defense') b.progress[1] = 0

  const worker = allies.find(
    (u) =>
      ready(b, u) &&
      (stop.work !== 'escort' || u === b.units[0]) &&
      (stop.work !== 'deliver' || u === b.carrier) &&
      (!b.droppedFilm || distance(u, b.center) <= 3),
  )
  const rate = 12 / stop.seconds
  if (b.dropAt && Math.abs(b.time - b.dropAt) < 1e-8) {
    b.net('Landed')
    b.log('Cargo down · Secure the crates')
  }
  if (worker && (!b.dropAt || b.time > b.dropAt + 1e-8) && (!enemy || stop.work === 'listen')) {
    if (!b.progress[0])
      b.net(
        stop.work === 'listen' ? 'Recording' : stop.work === 'escort' && b.leg ? 'Envoy' : 'Securing',
        worker,
        stop.name,
      )
    for (const u of allies) if (ready(b, u)) u.hold += dt
    b.progress[0] = Math.min(12, b.progress[0] + dt * rate)
    if (b.progress[0] >= 12 - 1e-8) complete(b, worker)
  } else if (stop.work === 'repair') b.progress[0] = Math.max(0, b.progress[0] - (dt * rate) / 2)
  else if (stop.work !== 'listen' && stop.work !== 'secure') b.progress[0] = 0
  if (!b.outcome && b.extractBy && b.time >= b.extractBy - 1e-8) {
    b.log('Transport departed', 'bad')
    b.finish('Timed out')
  }
  if (!b.outcome && b.time >= b.duration) b.finish('Timed out')
}
