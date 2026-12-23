import { yieldToRoute } from './maneuver'
import { protects } from './cover'
import { currentContact } from './perception'
import { clear, distance, Paths, type Point } from './arena'
import type { Battle, Unit } from './sim'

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
    nearby.push(v)
    if (gap < closest) {
      mate = v
      closest = gap
    }
  }
  if (!mate) return next
  if (u.lift) return closest >= Math.min(distance(u, mate), 0.86) ? next : undefined
  const heading = Math.atan2(p.y - u.y, p.x - u.x)
  const side = (mate.x - u.x) * Math.sin(heading) - (mate.y - u.y) * Math.cos(heading) > 0 ? 1 : -1
  const wait = u.mind.yieldSince < 0 ? 0 : b.time - u.mind.yieldSince
  // Leave more room on formation approaches, relaxing at stalled doorways.
  const order = u.squad.order
  const following = order?.point && u.advancing && !u.aid && !u.cover && !u.mind.team.leg
  // Once the column closes up to get through a gap, keep the shorter
  // interval for a few strides. A single successful step must not force a
  // fresh stop at the wider formation interval on the very next tick.
  if (b.revision >= 43 && wait > 0.28) u.mind.passing = { mate: mate.s.id, until: b.time + 0.85 }
  const spacing = following ? Math.min(2.1, order.interval * 0.86) : 1.43
  const pass = u.mind.passing
  const free = (q: Point) =>
    nearby.every((v) => {
      const close = wait > 0.28 || (pass?.mate === v.s.id && b.time < pass.until)
      return distance(v, q) >= Math.min(close ? 0.86 : spacing, distance(u, v))
    })
  function detour(angle: number) {
    const q = {
      x: u.x + step * Math.cos(heading + side * angle),
      y: u.y + step * Math.sin(heading + side * angle),
    }
    if (!b.bounds.contains(q) || !free(q)) return
    if (clear(b.boxes, u, q, 0, 0.38) && clear(b.boxes, q, p, 0, 0.38)) return q
  }
  if (d > 2.5) {
    const alt = detour(0.86)
    if (alt) return alt
  }
  if (free(next)) return next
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
    const q = detour(angle)
    if (q && distance(q, p) < d) return q
  }
}
