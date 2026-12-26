import { leaving } from './withdrawal'
import { distance, durability, foundation, intersect, type Box, type Point } from './arena'
import { removeSection } from './collapse'
import { damageCover } from './destruction'
import { note } from './psychology'
import { detonate } from './ordnance'
import type { Battle, Unit } from './sim'

export type Breach = { box: Box; point: Point; ready: number }

function clearArea(b: Battle, u: Unit, point: Point) {
  return !b.units.some(
    (v) =>
      v !== u &&
      v.side === u.side &&
      !v.reserve &&
      v.evacuatedAt == null &&
      !v.lift &&
      distance(v, point) < 3,
  )
}

// Consider only the first obstruction along this soldier's own approach.
// Buildings, trees and cover already claimed by another specialist stay intact.
function obstruction(b: Battle, u: Unit): Breach | undefined {
  const dx = u.goal.x - u.x,
    dy = u.goal.y - u.y
  let first = 1
  let box: Box | undefined
  for (const candidate of b.boxes) {
    if (candidate.upper) continue
    const t = intersect(u, dx, dy, candidate)
    if (t < first) {
      box = candidate
      first = t
    }
  }
  if (!box || box.part || !box.integrity || (box.kind !== 'wood' && box.kind !== 'stone')) return
  if (b.units.some((v) => v.side === u.side && !v.down && v.breach?.box === box)) return
  const point = { x: u.x + dx * first, y: u.y + dy * first }
  const range = distance(u, point)
  if (range < 3 || range > 10 || !clearArea(b, u, point)) return
  return { box, point, ready: b.time + 1.5 }
}

function readyToBreach(b: Battle, u: Unit) {
  return !(
    !!u.mind.refuge ||
    !u.charges ||
    !u.s.demolition ||
    u.medic ||
    b.roleRevision < 2 ||
    u.post ||
    u.lift ||
    u.stair ||
    u.aid ||
    u.drag ||
    u.target ||
    u.pinned ||
    u.reload ||
    u.jam ||
    u.stress > 32 ||
    u.stunnedUntil > b.time ||
    u.panickedUntil > b.time ||
    u.human.response?.kind === 'Frozen' ||
    b.time - u.lastThreat < 2 ||
    u.mind.team.covering != null ||
    u.mind.team.support != null ||
    b.mode(u) === 'Hold' ||
    leaving(b, u)
  )
}

// A quiet approach must not claim a breachable obstruction as a cover stop.
// This check cannot start a timer or spend a charge.
export function breachAvailable(b: Battle, u: Unit) {
  return readyToBreach(b, u) && !!(u.breach || obstruction(b, u))
}

export function breach(b: Battle, u: Unit, scanning: boolean) {
  if (!u.advancing || u.cover || !readyToBreach(b, u)) {
    u.breach = undefined
    return false
  }
  if (!u.breach && scanning) u.breach = obstruction(b, u)
  if (!u.breach) return false
  const { box, point, ready } = u.breach
  if (
    !b.boxes.includes(box) ||
    !clearArea(b, u, point) ||
    intersect(u, u.goal.x - u.x, u.goal.y - u.y, box) > 1
  ) {
    u.breach = undefined
    return false
  }
  u.moving = false
  u.velocity.x = u.velocity.y = 0
  u.aimed = u.burst = 0
  u.state = 'Breaching'
  if (b.time < ready) return true
  u.breach = undefined
  const result = damageCover(
    b.map,
    box,
    { ...point, z: foundation(b.terrain, box) + box.h / 2 },
    durability(box.kind)!,
  )
  if (!result?.fallen) return false
  u.charges--
  removeSection(b, box, result.survivors)
  b.rubble.push({ ...result.fallen, tick: b.tick, shooter: u.s.id, charge: true })
  b.environment?.emit(point, 18)
  if (b.revision >= 56) detonate(b, point, u, 4.5, 0.7)
  u.path = []
  u.nextThink = b.time
  b.log(
    b.name(u) + ' · Charge cleared ' + (box.kind === 'stone' ? 'a barricade' : 'a crate'),
    'neutral',
    u,
  )
  note(b, u, 'Action', 'Route opened', 'Breach charge used. Remaining ' + u.charges + '.')
  return true
}
