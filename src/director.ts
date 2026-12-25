import { altitude, type Point } from './arena'
import { inObjective } from './routeBattle'
import { fieldZoom } from './camera'
import { clamp } from './model'
import type { Battle, Unit } from './sim'

export interface Cut {
  at: number
  subject: Unit
  label: string
  zoom: number
  partner?: Point
}

// Edit in simulation time, independent of drawing speed, pausing and seeking.
// No look-ahead and no combat RNG. Hold a shot through short fluctuations.
export function direct(b: Battle, previous?: Cut): Cut | undefined {
  const age = previous ? b.time - previous.at : Infinity
  if (previous && age < 1.75 && previous.subject.evacuatedAt == null) return previous
  const moment = b.war?.moments.at(-1)
  let best: Cut | undefined
  let high = -Infinity
  for (const u of b.units) {
    if (u.reserve || u.evacuatedAt != null) continue
    function offer(priority: number, label: string, zoom: number, partner?: Point) {
      const same = previous?.subject === u
      const score = priority + (same ? (age < 4.5 ? 12 : -10) : 0)
      if (score <= high) return
      high = score
      best = { subject: u, at: b.time, label, zoom, partner }
    }
    if (moment?.cue && b.time - moment.time < 2.25) {
      if (moment.subject === u.s.id) offer(85, moment.cue, moment.cue === 'Control' ? 4 : 8)
      if (moment.cue === 'Relocation' && !u.down && b.commander(u.side) === u)
        offer(82, 'Zone ' + b.war!.current.zone, 3.5, b.center)
    }
    const handover = b.handovers.at(-1)
    if (handover && handover.next === u.s.id && b.time - handover.at < 2 && !u.down)
      offer(76, 'Command', 8)
    if (b.time - u.woundTime < 1.4) offer(90, 'Impact', 11)
    if (u.down) continue
    if (u.drag || u.aid)
      offer(72, u.drag ? 'Evacuation' : 'First aid', 10, u.drag?.patient ?? u.aid?.patient)
    if (b.war?.retreat?.side === u.side) offer(68, 'Withdrawal', 5)
    if (!b.crew.length && !b.plan.elimination && !b.plan.triageDrill && inObjective(b, u)) {
      offer(b.progress[u.side] > 8 ? 78 : 40, 'Zone ' + (b.war?.current.zone ?? 'A'), 3.5, b.center)
    }
    if (u.target && !u.target.down) offer(52, 'Contact', 7, u.target)
    if (b.time - u.lastShot < 0.75) offer(57, 'Engaging', 8)
    if (u.pinned) offer(48, 'Pinned', 9)
    offer(u.moving ? 12 : 5, u.moving ? 'Movement' : 'Overwatch', 4)
  }
  if (
    best &&
    previous &&
    best.subject === previous.subject &&
    best.label === previous.label &&
    best.partner === previous.partner
  )
    return previous
  return best
}

export function composition(b: Battle, shot: Cut) {
  const { subject: u, partner: v } = shot
  const zoom = Math.min(shot.zoom, fieldZoom)
  const y = (p: Point) => ((p.y - altitude(b.terrain, p) - 1) * 5) / 7
  if (!v) return { x: u.x + Math.cos(u.face) * 1.4, y: y(u) + Math.sin(u.face), zoom }
  return {
    x: (u.x + v.x) / 2,
    y: (y(u) + y(v)) / 2,
    zoom: clamp(
      Math.min(zoom, 78 / (Math.abs(u.x - v.x) + 3), 36 / (Math.abs(y(u) - y(v)) + 3)),
      1,
      zoom,
    ),
  }
}
