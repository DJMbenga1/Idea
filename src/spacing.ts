import { leaving } from './withdrawal'
import { yieldToRoute } from './maneuver'
import { protects } from './cover'
import { currentContact } from './perception'
import { clear, distance, Paths, type Point } from './arena'
import { fieldRoom } from './identity'
import { crossingPace } from './temperament'
import { aggression } from './readiness'
import type { Battle, Unit } from './sim'

export type Pace = {
  mate: number
  startTick: number
  tick: number
  speed: number
  crossing: boolean
  reason: string
}

// Ignore momentary changes of speed as a foot clears a corner.
export const paceTicks = 5
export function adjustedPace(b: Battle, u: Unit) {
  const pace = u.mind.pace
  if (pace?.tick === b.tick && b.tick - pace.startTick >= paceTicks && u.moving && !u.down) return pace
}

function interval(u: Unit) {
  const order = u.squad.order
  return order?.point && u.advancing && !u.aid && !u.cover && !u.mind.team.leg
    ? Math.min(2.1, order.interval * 0.86)
    : 1.43
}

// Work in the mover's frame. Predict from the last visible stride, never
// from the other soldier's orders, unseen position or future waypoints.
export function matchPace(b: Battle, u: Unit, p: Point, d: number, speed: number) {
  const m = u.mind
  if (
    d < 0.8 ||
    u.aid ||
    u.drag ||
    u.stair ||
    u.pinned ||
    u.breach ||
    u.reload ||
    u.jam ||
    m.refuge ||
    m.team.support != null ||
    m.team.covering != null ||
    b.time - u.lastThreat < 2.3 ||
    b.time - u.woundTime < 4.8 ||
    leaving(b, u) ||
    u.human.response ||
    aggression(b, u) ||
    (u.target && distance(u, u.target) < 10)
  )
    return
  const dx = (p.x - u.x) / d,
    dy = (p.y - u.y) / d
  let choice: Pace | undefined
  for (const mate of m.allies) {
    const v = mate.stride
    if (!v || !!mate.lift !== !!u.lift || Math.hypot(v.x, v.y) < 0.5) continue
    const age = b.time - v.at
    if (age < 0 || age > 0.38) continue
    const x = mate.x - u.x + v.x * age,
      y = mate.y - u.y + v.y * age
    const ahead = x * dx + y * dy,
      across = y * dx - x * dy
    if (ahead < 0.45 || ahead > Math.min(d + 0.8, 4)) continue
    const forward = v.x * dx + v.y * dy,
      lateral = v.y * dx - v.x * dy
    const urgent = mate.busy === 'drag' || mate.busy === 'wounded'
    const careful = urgent || (mate.bond ?? 0) >= 60 || u.trait === 'Protective'
    const room =
      interval(u) +
      0.18 -
      crossingPace(u, b.revision) * 0.24 +
      (careful ? 0.24 : 0) +
      fieldRoom(b.revision, u.s)
    const crossing = Math.abs(lateral) > Math.abs(forward)
    let limit: number
    if (crossing) {
      // Let the person already entering the crossing clear it. At a tie
      // yield to the right, so two movers don't both wait for each other.
      const arrives = -across / lateral
      const intersection = ahead + arrives * forward
      if (arrives < 0 || arrives > 1.25 || intersection < 0.5 || intersection > d) continue
      const lead = intersection / speed - arrives
      if (!urgent && (lead < -0.15 || (Math.abs(lead) <= 0.15 && across < 0))) continue
      limit = intersection / (arrives + room / Math.abs(lateral))
    } else {
      if (forward < 0.45 || Math.abs(across) > 1.1 || Math.abs(across + lateral * 0.6) > 1.2) continue
      limit = forward + (ahead - room) / 0.7
    }
    limit = Math.max(0.45, limit)
    const previous = m.pace
    const same =
      previous &&
      previous.tick === b.tick - 1 &&
      previous.mate === mate.id &&
      previous.crossing === crossing
    if (limit >= speed - (same ? 0.05 : 0.22) || (choice && choice.speed <= limit)) continue
    const reason = urgent
      ? 'Give ' + mate.name + ' room to get through.'
      : crossing
        ? 'Let ' + mate.name + ' cross first, then pass behind.'
        : 'Ease off behind ' + mate.name + ' to keep the file moving.'
    choice = {
      mate: mate.id,
      speed: limit,
      crossing,
      reason,
      startTick: same ? previous.startTick : b.tick,
      tick: b.tick,
    }
  }
  return choice
}

// Steer around the nearest teammate. At doorways and corners a soldier may
// wait, but must keep a clear route to the next waypoint after any detour.
export function spacedStep(b: Battle, u: Unit, p: Point, d: number, step: number) {
  const next = { x: u.x + ((p.x - u.x) * step) / d, y: u.y + ((p.y - u.y) * step) / d }
  if (u.mind.team.routes.length && yieldToRoute(b, u, next)) return
  let mate: Unit | undefined,
    closest = 2.35
  const nearby: Unit[] = []
  for (const v of b.units) {
    if (v === u || !!v.lift !== !!u.lift || v.side !== u.side || v.down || v.reserve) continue
    const gap = distance(v, next)
    if (gap > 2.35) continue
    if (b.revision >= 44 && !clear(b.boxes, u, v, 0)) continue
    nearby.push(v)
    if (gap < closest) {
      mate = v
      closest = gap
    }
  }
  if (!mate) return next
  if (u.lift) return closest >= Math.min(distance(u, mate), 0.86) ? next : undefined
  const heading = Math.atan2(p.y - u.y, p.x - u.x)
  const dx = Math.cos(heading),
    dy = Math.sin(heading)
  const side = (mate.x - u.x) * dy - (mate.y - u.y) * dx > 0 ? 1 : -1
  const wait = u.mind.yieldSince < 0 ? 0 : b.time - u.mind.yieldSince
  // Leave more room on formation approaches, relaxing at stalled doorways.
  // Once the column closes up to get through a gap, keep the shorter
  // interval for a few strides. A single successful step must not force a
  // fresh stop at the wider formation interval on the very next tick.
  if (b.revision >= 43 && wait > 0.28) u.mind.passing = { mate: mate.s.id, until: b.time + 0.85 }
  const spacing = interval(u)
  const pass = u.mind.passing
  const clearance = (v: Unit) =>
    wait > 0.28 || (pass?.mate === v.s.id && b.time < pass.until) || u.mind.pace?.mate === v.s.id
      ? 0.86
      : spacing
  const free = (q: Point) =>
    nearby.every((v) => distance(v, q) >= Math.min(clearance(v), distance(u, v)))
  function detour(angle: number) {
    const q = {
      x: u.x + step * Math.cos(heading + angle),
      y: u.y + step * Math.sin(heading + angle),
    }
    if (
      !b.bounds.contains(q) ||
      !free(q) ||
      (b.revision >= 44 && u.mind.team.routes.length && yieldToRoute(b, u, q))
    )
      return
    if (clear(b.boxes, u, q, 0, 0.38) && clear(b.boxes, q, p, 0, 0.38)) return q
  }
  if (b.revision >= 44 && d > 2.5) {
    // Steer just enough to pass the nearest obstruction on our route.
    // Someone behind or abreast must not pull us sideways each stride.
    let turn = 0
    let nearest = Infinity
    for (const other of nearby) {
      if (u.mind.pace?.mate === other.s.id) continue
      const x = other.x - u.x,
        y = other.y - u.y
      const ahead = x * dx + y * dy
      const across = y * dx - x * dy
      const room = clearance(other)
      if (ahead <= 0 || ahead >= nearest || Math.abs(across) >= room) continue
      // Don't swerve around someone already moving out of the way.
      // The physical clearance check still applies if they slow down.
      const observed = u.mind.allies.find((a) => a.id === other.s.id)?.stride
      if (observed && b.time - observed.at <= 0.38) {
        const forward = observed.x * dx + observed.y * dy
        const lateral = observed.y * dx - observed.x * dy
        if (
          (forward >= Math.hypot(u.velocity.x, u.velocity.y) && forward > 0.45) ||
          (Math.abs(across + lateral * 0.5) >= room && across * lateral >= 0)
        )
          continue
      }
      nearest = ahead
      const tangent =
        Math.asin(Math.min(1, room / Math.hypot(x, y))) - Math.atan2(Math.abs(across), ahead)
      turn = (across < 0 ? 1 : -1) * Math.min(1.42, tangent + 0.05)
    }
    if (turn) {
      const alt = detour(turn)
      if (alt) return alt
    }
  } else if (d > 2.5) {
    const alt = detour(side * 0.86)
    if (alt) return alt
  }
  if (free(next)) return next
  // People carrying a casualty squeeze past teammates who stand in a narrow gap.
  if (b.revision >= 65 && u.drag && wait > 0.5) return next
  // If the assigned stop is occupied, settle alongside it. Never move
  // the objective, the aid point or the route belonging to another soldier.
  if (
    d < 1.65 &&
    u.goal === p &&
    distance(mate, p) < 1.45 &&
    !mate.moving &&
    (!b.plan.elimination || wait > 0.55)
  ) {
    u.goal = { x: u.x, y: u.y }
    u.path = []
    return
  }
  if (d < 1.65 && u.path.length > 1 && clear(b.boxes, u, u.path[1], 0, 0.38)) {
    u.path.shift()
    return
  }
  const occupied = b.revision >= 43 && !mate.moving && distance(mate, p) < 0.86
  if (
    occupied &&
    wait > 0.4 &&
    d < 1 &&
    u.cover === p &&
    u.mind.shelter &&
    !u.aid &&
    !u.drag &&
    !u.mind.refuge &&
    u.mind.team.support == null
  ) {
    // The last metre is occupied. Settle alongside the teammate only if
    // the chosen obstacle already shields us from the observed threat.
    const threat = currentContact(u)
    if (threat && protects(b, u.mind.shelter, u, threat)) {
      u.cover = { x: u.x, y: u.y }
      u.path = []
      u.mind.yieldSince = -1
      return
    }
  }
  if (wait > (occupied ? 0.45 : 1.15) && !u.cover && u.path.length > 1) {
    // Replan around this person's footprint without modifying the shared graph.
    const detour = new Paths(
      [...b.boxes, { kind: 'stone', x: mate.x - 0.18, y: mate.y - 0.18, w: 0.36, d: 0.36, h: 1 }],
      b.paths.stairs,
      undefined,
      b.environment?.field?.ground ? { water: b.environment.land!.water } : undefined,
    )
    const path = detour.find(u, u.path.at(-1)!)
    if (path.length) u.path = path
    u.mind.yieldSince = -1
    return
  }
  if (wait > 0.42) {
    // Route around a stationary blocker when the direct approach stalls.
    for (const turn of [1.45, -1.45, 2.1, -2.1, 0.9, -0.9]) {
      const a = heading + side * turn
      const via = { x: mate.x + Math.cos(a) * 1.85, y: mate.y + Math.sin(a) * 1.85 }
      if (!b.bounds.contains(via) || distance(u, via) < 0.4 || !free(via)) continue
      if (
        u.path.length < 8 &&
        clear(b.boxes, u, via, 0, 0.39) &&
        clear(b.boxes, via, p, 0, 0.39) &&
        distance(mate, p) > 1
      ) {
        u.path.unshift(via)
        u.mind.yieldSince = -1
        return
      }
    }
  }
  for (const angle of [0.75, -0.75, 1.14, -1.14, 1.55, -1.55]) {
    const q = detour(side * angle)
    if (q && distance(q, p) < d) return q
  }
}
