import { recordRescue } from './rescue'
import { changingAction, transferPose } from './animation'
import { clear, distance, type Point } from './arena'
import { handoff } from './lifeline'
import { changeStance } from './care'
import { clamp, last } from './model'
import { moveUnit } from './motion'
import { note } from './psychology'
import type { Battle, Unit } from './sim'
import { speak } from './voice'

export interface Drag {
  patient: Unit
  pickup: Point
  exit: Point
  linked: boolean
  linkedAt?: number
  lastMove: number
}

// A casualty needs a clear pickup point and a walkable route back to the
// team's collection line. Keep both ends of the drag inside the arena.
export function collect(b: Battle, u: Unit) {
  if (
    b.revision < 13 ||
    u.drag ||
    u.aid ||
    u.down ||
    u.reserve ||
    u.pinned ||
    u.stress > 36 ||
    u.panickedUntil > b.time ||
    u.stunnedUntil > b.time ||
    b.time - u.lastThreat < 1.6 ||
    (u.target && distance(u, u.target) < 16)
  )
    return
  for (const p of b.units) {
    if (
      p.side !== u.side ||
      p.reserve ||
      !p.down ||
      p.dead ||
      p.human.surrendered ||
      p.evacuatedAt != null ||
      p.draggedBy ||
      p.bleeding > 0.05 ||
      b.time - p.fell < 0.8
    )
      continue
    if (
      p.convoyIndex == null &&
      !u.medic &&
      (p.treatedBy !== u.s.id ||
        (u.s.bonds?.[p.s.id] ?? 0) - (u.s.history?.resentment[p.s.id] ?? 0) < 50)
    )
      continue
    const d = distance(u, p)
    if (
      p.convoyIndex == null &&
      (d > (u.medic ? 18 : 4) ||
        (d > 2.5 && !u.mind.witnessed.has(p.s.id) && !u.squad.casualties.has(p.s.id)))
    )
      continue
    const back = u.side ? 1 : -1
    const pickup = b.environment
      ? [
          { x: p.x + back * 1.04, y: p.y, lift: p.lift },
          { x: p.x, y: p.y - 1.04, lift: p.lift },
          { x: p.x, y: p.y + 1.04, lift: p.lift },
          { x: p.x - back * 1.04, y: p.y, lift: p.lift },
        ].find((q) => clear(b.boxes, p, q, 0.1, 0.28) && b.paths.find(u, q).length)
      : { x: p.x + back * 1.04, y: p.y }
    if (
      !pickup ||
      (p.convoyIndex == null && !b.environment
        ? !clear(b.boxes, u, pickup, 0, 0.39)
        : !b.paths.find(u, pickup).length) ||
      !clear(b.boxes, p, pickup, 0, 0.32)
    )
      continue
    const x = u.side
      ? Math.min(b.bounds.right - 2, Math.max(78, p.x + 4))
      : Math.max(b.bounds.left + 2, Math.min(22, p.x - 4))
    if ((x - pickup.x) * back < 0) continue
    const exit =
      p.convoyIndex != null
        ? handoff(p, b.pickup)
        : [0, 3, -3, 6, -6]
            .map((dy) => ({ x, y: clamp(p.y + dy, b.bounds.top + 2, b.bounds.bottom - 2) }))
            .find((q) => clear(b.boxes, q, q, 0, 0.42) && b.paths.find(pickup, q).length)
    if (!exit) continue
    u.drag = { patient: p, pickup, exit, linked: false, lastMove: b.time }
    p.draggedBy = u
    u.path = []
    u.cover = undefined
    u.burst = u.aimed = u.mind.carryAim = 0
    u.state = 'Going to evacuate'
    note(b, u, 'Action', 'Collect ' + last(p.s), 'Move to the head of the casualty before pulling back.')
    return
  }
}

export function releasePatient(b: Battle, u: Unit) {
  if (!u.drag) return
  const p = u.drag.patient
  if (u.drag.linked) changingAction(b, u)
  if (u.drag.linked && p.evacuatedAt == null) transferPose(b, p)
  // If the grip breaks mid-flight, the patient comes to rest on a landing.
  if (u.drag.linked && u.stair) {
    const stop = u.stair.progress < 0.5 ? u.stair.from : u.stair.to
    Object.assign(p, { x: stop.x, y: stop.y, lift: stop.lift })
  }
  if (u.drag.linked && p.evacuatedAt == null && !b.outcome) recordRescue(b, u, p, 'Grip lost')
  p.draggedBy = undefined
  if (!p.dead && p.evacuatedAt == null) {
    if (u.drag.linked) p.state = p.treatedAt != null ? 'Stabilized' : 'Unconscious'
    if (!b.outcome) b.log(b.name(u) + ' · Evacuation interrupted · ' + last(p.s), 'neutral', u)
  }
  u.drag = undefined
  u.path = []
  u.nextThink = b.time
  u.nextAid = b.time + 2
  u.moving = false
  u.velocity.x = u.velocity.y = 0
  u.state = 'Holding'
}

export function advanceDrag(b: Battle, u: Unit, dt: number) {
  const drag = u.drag
  if (!drag) return false
  const p = drag.patient
  if (
    u.down ||
    p.dead ||
    p.bleeding > 0.05 ||
    u.stunnedUntil > b.time ||
    u.panickedUntil > b.time ||
    u.stress > 55 ||
    b.time - u.lastThreat < 0.45 ||
    b.time - drag.lastMove > 2.5 ||
    (u.target && distance(u, u.target) < 9)
  ) {
    releasePatient(b, u)
    return false
  }
  if (!drag.linked && !u.stair && !!u.lift === !!drag.pickup.lift && distance(u, drag.pickup) < 0.16) {
    changingAction(b, u, 0.36)
    transferPose(b, p)
    recordRescue(b, u, p, 'Lift')
    drag.linked = true
    drag.linkedAt = b.time
    p.state = 'Being evacuated'
    u.state = 'Dragging ' + last(p.s)
    u.path = []
    b.log(b.name(u) + ' · ' + u.state, 'neutral', u)
    note(b, u, 'Action', u.state, 'Both hands occupied. Heading for the collection line.')
    speak(b, u, 'drag')
  }
  const target = drag.linked ? drag.exit : drag.pickup
  if (!u.stair && (!u.path.length || u.path.at(-1) !== target)) u.path = b.paths.find(u, target)
  changeStance(u, drag.linked ? 'Crouching' : 'Standing', b.time, b.terrain)
  moveUnit(b, u, u.path[0], dt)
  if (u.moving) drag.lastMove = b.time
  if (!drag.linked) {
    u.face = u.heading
    return true
  }
  // A taut grip pulls the casualty along the rescuer's track, without
  // letting the trailing body cut across a wall at a corner.
  const d = distance(p, u)
  // Shorten the grip on the stairs. Both bodies must finish the flight
  // before a ground-floor handoff can take place.
  const grip = u.stair ? 1.04 * Math.max(0, 1 - u.stair.progress * 4) : 1.04
  const t = Math.max(0, 1 - grip / Math.max(0.01, d))
  const next = { x: p.x + (u.x - p.x) * t, y: p.y + (u.y - p.y) * t, lift: u.lift }
  if (!clear(b.boxes, p, next, 0, 0.28) || !clear(b.boxes, next, u, 0, 0.18)) {
    releasePatient(b, u)
    return false
  }
  if (b.environment) p.lift = u.lift
  p.x = next.x
  p.y = next.y
  u.face = p.face = Math.atan2(p.y - u.y, p.x - u.x)
  if (!u.lift && !u.stair && distance(u, drag.exit) < 0.18) {
    recordRescue(b, u, p, 'Evacuated')
    p.evacuatedAt = b.time
    if (b.revision >= 14) p.evacuatedBy = u.s.id
    p.state = 'Evacuated'
    u.evacuations++
    b.net('Evacuated', u, last(p.s))
    b.log(b.name(p) + ' · Evacuated by ' + last(u.s), u.side ? 'neutral' : 'good', p)
    note(
      b,
      u,
      'Action',
      'Medical evacuation',
      last(p.s) + ' reached the collection line. Released to field care.',
    )
    speak(b, u, 'safe')
    releasePatient(b, u)
  }
  return true
}
