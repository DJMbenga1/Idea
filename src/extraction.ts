import { loyalty } from './resolve'
import { clear, distance, sight, type Point } from './arena'
import { rescueReplyTime } from './cooperation'
import { stops } from './cover'
import { bond } from './human'
import { last } from './model'
import { currentContact, note } from './perception'
import { chooseWeapon } from './readiness'
import { requestCover } from './team'
import { untreatedSeconds } from './triage'
import type { Drag } from './evacuation'
import type { Battle, Unit } from './sim'

export interface Rescue {
  threat: Point
  track: number
  rest: Point
  request?: number
  detail: string
  limit: number
  needsGuard: boolean
  personal?: { reason: string; unguarded: boolean }
  waitUntil: number
}

export const gripLength = 1.04

// The rescuer stops farther into cover than the casualty. Reserve the whole
// pull, including a little room for braking, before leaving the casualty's side.
export function sheltered(b: Battle, p: Point, u: Point, threat: Point) {
  return (
    !sight(b.boxes, b.terrain, p, threat, 0.48, 1.45) &&
    !sight(b.boxes, b.terrain, u, threat, 0.83, 1.45)
  )
}

function pullRoute(b: Battle, u: Unit, p: Unit, threat: Point, reach: number) {
  let best: { pickup: Point; exit: Point; rest: Point; seconds: number; cost: number } | undefined
  const mates = b.units.filter(
    (v) => v !== u && v.side === u.side && !v.down && !v.reserve && !!v.lift === !!p.lift,
  )
  const other = u.mind.contacts.filter((c) => c.visible && c !== threat)
  for (const box of b.boxes) {
    if (!!box.upper !== !!p.lift || box.part === 'deck' || box.part === 'door' || box.part === 'lintel')
      continue
    for (const q of stops(p, box, threat, 8)) {
      const exit = { ...q, lift: p.lift }
      const d = distance(p, exit)
      if (
        d < 1.85 ||
        d > 8 ||
        !b.bounds.contains(exit) ||
        distance(exit, threat) < distance(p, threat) - 2.5 ||
        !clear(b.boxes, p, exit, 0, 0.4)
      )
        continue
      const dx = (exit.x - p.x) / d,
        dy = (exit.y - p.y) / d
      const pickup = { x: p.x + dx * gripLength, y: p.y + dy * gripLength, lift: p.lift }
      const rest = {
        x: exit.x - dx * (gripLength + 0.2),
        y: exit.y - dy * (gripLength + 0.2),
        lift: p.lift,
      }
      if (
        !sheltered(b, rest, exit, threat) ||
        other.some((c) => !sheltered(b, rest, exit, c)) ||
        mates.some(
          (v) =>
            distance(v, exit) < 1 ||
            distance(v, rest) < 1 ||
            (v.drag?.rescue && distance(v.drag.exit, exit) < 2),
        )
      )
        continue
      const path = b.paths.find(u, pickup)
      if (!path.length || path.some((q) => !!q.lift !== !!p.lift)) continue
      const approach = path.reduce((sum, q, i) => sum + distance(i ? path[i - 1] : u, q), 0)
      if (approach > reach) continue
      const seconds = approach / 2.35 + (d - gripLength) / 1.05 + 0.7
      const fragile = box.kind === 'wood' || box.kind === 'tree'
      const cost = seconds + (fragile ? (u.trait === 'Cautious' ? 3 : 1) : 0)
      if (!best || cost < best.cost) best = { pickup, exit, rest, seconds, cost }
    }
  }
  return best
}

// Compare the exposed approach and the slow return with the time left
// for pressure. Friendship can change the risk budget, never the hard stops.
export function planRescue(b: Battle, u: Unit, p: Unit): Drag | undefined {
  const t = u.mind.team
  if (
    u.breach ||
    u.reload ||
    u.jam ||
    u.pinned ||
    u.bleeding > 0.15 ||
    u.human.response?.kind === 'Reckless attack' ||
    b.time - u.woundTime < 2 ||
    t.covering != null ||
    t.support != null ||
    t.duty != null ||
    !!u.lift !== !!p.lift ||
    p.compression ||
    distance(u, p) > 18
  )
    return
  const focus = currentContact(u)
  const exposed = (c: Point) => sight(b.boxes, b.terrain, p, c, 0.48, 1.45)
  const c =
    focus && (focus.visible || b.time - focus.at <= 3) && exposed(focus)
      ? focus
      : u.mind.contacts.find((v) => v.visible && exposed(v))
  if (
    !c ||
    distance(p, c) < 9 ||
    distance(u, c) < 9 ||
    u.mind.contacts.some((v) => v.visible && (distance(p, v) < 9 || distance(u, v) < 9))
  )
    return
  const attachment = bond(b, u, p)
  const close = attachment >= 60
  const empathy = u.social?.values.Empathy ?? 50
  const resolve =
    { Protective: 4, Assertive: 2, Watchful: 0, Methodical: -1, Cautious: -3 }[u.trait] +
    (empathy - 50) * 0.07 +
    (u.medic ? 3 : 0) +
    (close ? attachment * 0.085 : 0)
  const extra = loyalty(u, p.s.id)
  const ordinaryReach = Math.min(18, 9 + resolve * 0.75)
  const reach = Math.min(18, ordinaryReach + extra * 0.55)
  if (distance(u, p) > reach) return
  const route = pullRoute(b, u, p, c, reach)
  if (!route || untreatedSeconds(p) < route.seconds + 2) return
  const risk =
    route.seconds +
    u.stress * 0.16 +
    Math.max(0, 20 - distance(c, p)) * 0.6 +
    (b.time - u.lastThreat < 1.2 ? 5 : 0) +
    (c.cue.startsWith('Firing') ? 3 : 0)
  const budget = 10 + resolve
  const limit = Math.min(55, 43 + resolve + extra)
  if (risk > budget + extra + 6 || u.stress > limit) return
  const needsGuard = risk > budget + extra
  // Only attribute a decision to loyalty if it actually changed a limit.
  let personal: Rescue['personal']
  if (extra) {
    if (u.stress > 46 || u.stress > 43 + resolve)
      personal = { reason: 'Went out under pressure that would usually stop him.', unguarded: false }
    else if (distance(u, p) > ordinaryReach || risk > budget + 6)
      personal = { reason: 'Accepted an exposed route outside his usual limits.', unguarded: false }
    else if (risk > budget && !needsGuard)
      personal = { reason: 'Crossed without confirmed cover.', unguarded: true }
  }
  const detail =
    (close ? 'Close friend · bond ' + Math.round(attachment) + '%. ' : '') +
    u.trait +
    ' · ' +
    (needsGuard ? 'Wait for covering fire.' : 'Willing to risk the exposed approach.') +
    ' Pull ' +
    last(p.s) +
    ' behind cover before applying pressure.'
  return {
    patient: p,
    pickup: route.pickup,
    exit: route.exit,
    linked: false,
    lastMove: b.time,
    rescue: {
      rest: route.rest,
      track: c.number,
      threat: { x: c.x, y: c.y, lift: c.lift },
      detail,
      limit,
      ...(personal ? { personal } : {}),
      needsGuard,
      waitUntil:
        b.time + Math.min(needsGuard ? rescueReplyTime : 1.65, untreatedSeconds(p) - route.seconds - 1),
    },
  }
}

export function beginRescue(b: Battle, u: Unit, drag: Drag) {
  const plan = drag.rescue!
  const contact = u.mind.contacts.find((c) => c.number === plan.track)
  plan.request = requestCover(b, u, contact, 'Rescue')
  if (plan.needsGuard && plan.request == null) {
    note(
      b,
      u,
      'Action',
      'Rescue held',
      'No guard available for the crossing to ' + last(drag.patient.s) + '.',
    )
    u.nextAid = b.time + 1
    return
  }
  u.mind.perimeter = undefined
  u.drag = drag
  drag.patient.draggedBy = u
  u.mind.weapon = chooseWeapon(b, u)
  u.cover = u.mind.shelter = u.mind.watch = undefined
  u.path = []
  u.suppression = undefined
  u.burst = u.aimed = u.mind.carryAim = 0
  u.advancing = false
  u.state = 'Reaching ' + last(drag.patient.s)
  note(b, u, 'Action', 'Rescue ' + last(drag.patient.s), plan.detail)
  b.log(b.name(u) + ' · Moving to pull ' + last(drag.patient.s) + ' to cover', 'neutral', u)
}
