import { clear, distance, elevation, sight, type Point } from './arena'
import { inWater } from './battlefield'
import { callings, type Calling } from './callings'
import type { Order, Route } from './model'
import { send, slot } from './momentum'
import { note } from './psychology'
import type { Battle, Unit } from './sim'
import { lying, patrolStance, type Stance } from './stance'

// How enemy specialists use the ground. They work from the objective, the
// lane they were given and what they have seen for themselves. Nothing here
// reads the squad's position. Generated patrols only, from v0.43.0.
export type Errand = {
  kind: 'Watch' | 'Overwatch' | 'Flank'
  // The errand lasts as long as this is still where he was told to go. A new
  // order, a withdrawal or the next stop replaces the goal and ends it.
  goal: Point
  since: number
  shots: number
  moves: number
}

const alerted = (b: Battle, u: Unit) =>
  b.time - u.lastThreat < 1.5 || u.mind.contacts.some((c) => c.visible && c.cue !== 'Fallen')

// Which side of the map each flanker takes. Scouts lead on the reported lane
// and raiders come from the other one.
function flankOf(route: Route | undefined, calling: Calling, index: number) {
  const lane = route === 'North' ? -1 : route === 'South' ? 1 : index % 2 ? 1 : -1
  return calling === 'Raider' ? -lane : lane
}

// Where he would like to start. Patrols with a common plan keep to it, except
// for the men whose work takes them away from it.
export function startingPost(
  b: Battle,
  u: Unit,
  index: number,
  stop: Point,
  stance: Stance | undefined,
): Point | undefined {
  const { calling } = u.s
  if (!calling || (lying(stance) && calling !== 'Sharpshooter')) return
  const { height } = b.bounds
  const flank = flankOf(b.plan.mission.patrol, calling, index)
  switch (calling) {
    case 'Sentry':
      return { x: stop.x + 30, y: stop.y + (index % 2 ? 1 : -1) * 13 }
    case 'Scout':
      return { x: stop.x + 32, y: 35 + flank * height * 0.36 }
    case 'Raider':
      return { x: stop.x + 40, y: 35 + flank * height * 0.38 }
    case 'Sharpshooter':
      return { x: stop.x + 52, y: stop.y + (index % 2 ? 1 : -1) * 16 }
    case 'Heavy':
      return { x: stop.x + 36, y: stop.y }
    case 'Conscript':
      // They stay together, and well back.
      return { x: stop.x + 54, y: stop.y + ((index % 4) - 1.5) * 5 }
  }
}
// What makes one sheltered spot better than another for this man.
export function likes(u: Unit | undefined, stance: Stance | undefined, high: number, watches: boolean) {
  const marksman = u?.s.calling === 'Sharpshooter'
  if (!marksman && stance !== 'High ground') return 0
  return Math.min(high, 6) * (marksman ? 2.2 : 1.8) + (watches ? (marksman ? 6 : 3) : 0)
}

const usable = (b: Battle, u: Unit, p: Point) =>
  b.bounds.contains(p, 4) &&
  clear(b.boxes, p, p, 0, 0.5) &&
  !inWater(b.environment?.land, p, 0.6) &&
  b.paths.find(u, p).length > 0

function begin(b: Battle, u: Unit, kind: Errand['kind'], goal: Point, moves = 0) {
  send(b, u, goal)
  u.mind.errand = { kind, goal, since: b.time, shots: u.shots, moves }
}
function finish(b: Battle, u: Unit) {
  u.mind.errand = undefined
  // With news on its way he stays with what he knows until it reaches him.
  if (!u.mind.word) send(b, u, slot(b, u))
}

function wayRound(b: Battle, u: Unit, index: number): Point | undefined {
  const flank = flankOf(b.plan.mission.patrol, u.s.calling!, index)
  for (const wide of [24, 19, 28, 15])
    for (const x of [6, 14, 0]) {
      const p = { x: b.center.x + x, y: b.center.y + flank * wide }
      if (usable(b, u, p)) return p
    }
}

// Given once, when he takes the field. Reserves get theirs on arrival.
function brief(b: Battle, u: Unit) {
  const m = u.mind
  m.briefed = true
  note(b, u, 'Judgment', u.s.calling!, callings[u.s.calling!].note)
  if (u.s.calling === 'Sharpshooter') {
    // A few starting places already have the view. The rest walk to one.
    if (distance(u, b.center) < 46 && sight(b.boxes, b.terrain, u, b.center, 1.5, 1.2))
      begin(b, u, 'Overwatch', { x: u.x, y: u.y })
  } else if (lying(patrolStance(b.plan)) && !b.sprung) return
  else if (u.s.calling === 'Sentry') {
    if (!b.tick) begin(b, u, 'Watch', { x: u.x, y: u.y })
  } else if (u.s.calling === 'Raider' || u.s.calling === 'Scout') {
    const p = wayRound(b, u, u.slot)
    if (p) begin(b, u, 'Flank', p)
  }
}
export function assignErrands(b: Battle) {
  for (const u of b.units) if (u.s.calling && !u.reserve) brief(b, u)
  runErrands(b)
}

export function goAgain(b: Battle, u: Unit) {
  if (u.s.calling !== 'Raider' && u.s.calling !== 'Scout') return
  const p = wayRound(b, u, u.slot)
  if (p && distance(u, p) > 12 && distance(u, p) < distance(u, b.center) + 20) begin(b, u, 'Flank', p)
}
// A place on his own side with a view of the zone, not too long a walk away.
function firstVantage(b: Battle, u: Unit): Point | undefined {
  let best: Point | undefined,
    value = -Infinity
  for (const reach of [25, 31, 38])
    for (let i = -4; i <= 4; i++) {
      const angle = i * 0.3
      const p = { x: b.center.x + Math.cos(angle) * reach, y: b.center.y + Math.sin(angle) * reach }
      if (!sight(b.boxes, b.terrain, p, b.center, 1.5, 1.2) || !usable(b, u, p)) continue
      const score = Math.min(elevation(b.terrain, p.x, p.y), 6) * 1.5 - distance(u, p) * 0.3
      if (score > value) {
        value = score
        best = p
      }
    }
  return best
}

// Another place with a view, a short walk away. Never closer to the zone.
function nextVantage(b: Battle, u: Unit): Point | undefined {
  let best: Point | undefined,
    value = -Infinity
  const range = distance(u, b.center)
  for (const reach of [10, 16, 22])
    for (let i = 0; i < 10; i++) {
      const angle = (i * Math.PI) / 5 + 0.3
      const p = { x: u.x + Math.cos(angle) * reach, y: u.y + Math.sin(angle) * reach }
      const away = distance(p, b.center)
      if (away < Math.min(24, range - 6) || away > 70 || !usable(b, u, p)) continue
      if (!sight(b.boxes, b.terrain, p, b.center, 1.5, 1.2)) continue
      const score =
        Math.min(elevation(b.terrain, p.x, p.y), 6) * 1.5 - reach * 0.15 - Math.abs(away - range) * 0.1
      if (score > value) {
        value = score
        best = p
      }
    }
  return best
}

// Once a second. Each errand has a way out, so nobody waits for ever.
export function runErrands(b: Battle) {
  for (const u of b.units) {
    if (!u.s.calling || u.down || u.reserve) continue
    if (!u.mind.briefed) brief(b, u)
    const job = u.mind.errand
    if (!job) {
      // The fight has moved. He finds another window on it, and does not walk
      // into the middle with a long rifle.
      if (
        u.s.calling === 'Sharpshooter' &&
        !u.mind.word &&
        u.mind.vantages < 6 &&
        !b.war?.retreat &&
        b.progress[0] < 2 &&
        !u.pinned &&
        !u.aid &&
        !u.drag
      ) {
        u.mind.vantages++
        const p = firstVantage(b, u)
        if (p) begin(b, u, 'Overwatch', p)
      }
      continue
    }
    if (u.goal !== job.goal) {
      u.mind.errand = undefined
      continue
    }
    if (u.human.surrendered || u.drag || u.aid || u.pinned) continue
    const age = b.time - job.since
    if (job.kind === 'Watch') {
      if (alerted(b, u) || age > 50) finish(b, u)
    } else if (job.kind === 'Flank') {
      const there = distance(u, job.goal) < 5
      if (there || age > 45 || alerted(b, u)) {
        note(
          b,
          u,
          'Action',
          'Closing in',
          there ? 'Round the side. Now the objective.' : 'Contact on the way round.',
        )
        finish(b, u)
      }
    } else {
      const fired = u.shots - job.shots
      const found = b.time - u.lastThreat < 4
      if (job.moves < 3 && fired >= (found ? 3 : 6)) {
        const p = nextVantage(b, u)
        if (p) {
          note(b, u, 'Action', 'Changing position', 'They know where the shots came from.')
          begin(b, u, 'Overwatch', p, job.moves + 1)
        } else job.shots = u.shots
      } else if (age > 45 && b.time - u.lastShot > 25 && !u.mind.contacts.length) {
        u.mind.vantages = 99
        finish(b, u)
      }
    }
  }
}

// A man on watch looks at the ground he was sent to cover, a little to either
// side in turn.
export function watching(b: Battle, u: Unit): Point | undefined {
  const job = u.mind.errand
  if (!job || job.kind === 'Flank' || u.moving) return
  const angle = Math.atan2(b.center.y - u.y, b.center.x - u.x) + u.mind.sweep * 0.4
  return { x: u.x + Math.cos(angle) * 10, y: u.y + Math.sin(angle) * 10 }
}

// His own order, when it differs from the patrol's. A threatened zone always
// comes first.
export function callingOrder(b: Battle, u: Unit): Order | undefined {
  if (!u.s.calling || b.progress[0] >= 2 || b.duration - b.time < 20 || b.war?.retreat) return
  const job = u.mind.errand
  if (job && job.goal === u.goal) {
    if (job.kind === 'Flank') return 'Advance'
    return distance(u, job.goal) > 1.5 ? 'Advance' : 'Hold'
  }
  switch (u.s.calling) {
    case 'Raider':
      return 'Advance'
    case 'Heavy':
      return u.cover ? 'Balanced' : 'Advance'
    case 'Conscript':
      return b.plan.mission.defend ? undefined : 'Balanced'
  }
}
