import { clear, distance, type Point } from './arena'
import { familiarity, knownDown } from './cooperation'
import { clamp, last, random } from './model'
import { experience, note, reaction, strain } from './psychology'
import type { Battle, Unit } from './sim'

type Formation = 'Column' | 'Wedge' | 'Line' | 'Hold'
type Direction = {
  sent: number
  due: number
  from: number
  formation: Formation
  interval: number
  point?: Point
  misheard: boolean
}
type Distress = { patient: number; from: string; sent: number; due: number }
export interface SquadState {
  commander: number
  ready: number
  nextCall: number
  lastChange: number
  cohesion: number
  status: 'Assembling' | 'Linked' | 'Unclear' | 'Scattered' | 'Initiative' | 'Taking command'
  pending?: Direction
  order?: Direction
  reports: Distress[]
  casualties: Map<number, number>
  lastHeard: number
  errors: number
}
export function squadState(): SquadState {
  return {
    commander: -1,
    ready: 0,
    nextCall: 0,
    lastChange: -1,
    cohesion: 65,
    status: 'Assembling',
    lastHeard: 0,
    reports: [],
    casualties: new Map(),
    errors: 0,
  }
}

export const coordinated = (b: Battle, u: Unit) => b.plan.coordination?.[u.side] !== 'Pairs'
export const trust = (u: Unit, id: number) => clamp(60 + familiarity(u, id) * 8)
export function inCommand(b: Battle, u: Unit) {
  return (
    !u.down &&
    !u.reserve &&
    (!coordinated(b, u) ||
      (u.squad.ready <= b.time && u.panickedUntil <= b.time && u.stunnedUntil <= b.time))
  )
}

function change(b: Battle, u: Unit, status: SquadState['status'], title: string, detail: string) {
  u.squad.status = status
  u.squad.lastChange = b.time
  note(b, u, 'Action', title, detail)
}

export function succeed(b: Battle, fallen: Unit) {
  const candidates = b.units.filter((v) => v.side === fallen.side && !v.down && !v.reserve)
  const score = (v: Unit) =>
    v.s.stats.Leadership +
    (coordinated(b, v) ? experience(v) * 2 - v.stress * 0.04 - (v.panickedUntil > b.time ? 12 : 0) : 0)
  const next = candidates.sort((a, c) => score(c) - score(a))[0]
  if (!next) return
  b.log(b.name(next) + ' takes command', 'neutral', next)
  if (coordinated(b, next)) {
    const s = next.squad
    s.pending = s.order = undefined
    s.commander = next.s.id
    const pause = clamp(4.6 - score(next) * 0.15, 1, 6)
    s.ready = s.nextCall = b.time + pause
    change(
      b,
      next,
      'Taking command',
      'Taking command',
      last(fallen.s) + ' is down. Allow ' + pause.toFixed(1) + 's to reorganize.',
    )
  }
  return next
}

// A witness can call for aid. Receipt does not grant sight of the casualty,
// reveal wound severity or bypass the helper's proximity and route checks.
export function callForAid(b: Battle, witness: Unit, patient: Unit) {
  if (
    !coordinated(b, witness) ||
    b.plan.radio?.[witness.side] === 'Silent' ||
    witness.panickedUntil > b.time ||
    witness.stunnedUntil > b.time
  )
    return
  for (const v of b.units) {
    if (v.side !== witness.side || v.reserve || v.down || v === witness) continue
    const d = distance(v, witness)
    if (d > 30) continue
    v.squad.reports.push({
      patient: patient.s.id,
      from: last(witness.s),
      sent: b.time,
      due: b.time + 0.25 + d * 0.018 + witness.stress * 0.008 + reaction(v),
    })
  }
}

function dispatch(b: Battle, leader: Unit) {
  const s = leader.squad
  s.nextCall = b.time + 3.2 - leader.s.stats.Leadership * 0.04
  const roster = b.units.filter(
    (v) => v.side === leader.side && !v.reserve && !knownDown(leader, v.s.id),
  )
  // Radio silence and reports-only allow short visual signals.
  const local = (b.plan.radio?.[leader.side] ?? 'Full') !== 'Full'
  const sign = leader.side ? -1 : 1
  const x = leader.x + sign * 10
  // Preserve the approach lane while converging on the objective.
  const route = leader.side ? b.plan.adversary?.route : b.plan.route
  const y =
    35 +
    (route === 'North' ? -11 : route === 'South' ? 11 : 0) * clamp(((b.center.x - x) * sign) / 32, 0, 1)
  const narrow = [-4, 0, 4].some(
    (offset) => !clear(b.boxes, { x: leader.x, y: y + offset }, { x, y: y + offset }, 0, 0.42),
  )
  const threat = leader.mind.contacts.some((c) => b.time - c.at < 3) || b.time - leader.lastThreat < 3
  const formation: Formation =
    b.mode(leader) === 'Hold' ? 'Hold' : narrow ? 'Column' : threat ? 'Line' : 'Wedge'
  const interval = formation === 'Column' ? 2 : formation === 'Hold' ? 0 : threat ? 4.6 : 3.4
  for (const [i, v] of roster.entries()) {
    if (v.down) continue
    const d = distance(v, leader)
    if (
      v !== leader &&
      (local ? d > 9 || !clear(b.boxes, leader, v, 1.55) : d > 14 + leader.s.stats.Leadership * 1.8)
    )
      continue
    const lane = (i % 6) - (Math.min(6, roster.length) - 1) / 2
    const column = formation === 'Column'
    const depth = column ? (i % 6) * interval : formation === 'Wedge' ? Math.abs(lane) * 1.65 : 0
    const point = {
      x: x - sign * (depth + Math.floor(i / 6) * 3),
      y: y + (column ? Math.floor(i / 6) * 2 : lane * interval),
    }
    const wait = v === leader ? 0 : 0.25 + d * 0.018 + leader.stress * 0.008 + reaction(v)
    // Independent seed: inspecting a call never advances the combat RNG.
    const roll = random(
      b.plan.mission.seed ^ Math.imul(b.tick + 1, 0x9e3779b1) ^ Math.imul(v.s.id + 1, 0x85ebca6b),
    )()
    const risk = clamp(
      strain(v) * 0.32 +
        leader.stress * 0.002 +
        d * 0.003 -
        leader.s.stats.Leadership * 0.006 -
        familiarity(v, leader.s.id) * 0.018,
      0,
      0.65,
    )
    v.squad.pending = {
      from: leader.s.id,
      sent: b.time,
      due: b.time + wait,
      formation,
      interval,
      point: formation === 'Hold' ? undefined : point,
      misheard: v !== leader && formation !== 'Hold' && roll < risk,
    }
  }
}

function receive(b: Battle, u: Unit, order: Direction) {
  const s = u.squad
  s.pending = undefined
  if (knownDown(u, order.from) || b.time - order.sent > 4) return
  s.lastHeard = b.time
  s.commander = order.from
  if (order.misheard) {
    s.errors++
    s.order = undefined
    change(
      b,
      u,
      'Unclear',
      'Misheard direction',
      'Heard a call to slow down instead of ' +
        order.formation.toLowerCase() +
        '. Waiting for a repeat.',
    )
    return
  }
  const changed =
    s.status !== 'Linked' || s.order?.formation !== order.formation || s.order?.from !== order.from
  s.order = order
  if (changed)
    change(
      b,
      u,
      'Linked',
      order.formation + ' formation',
      (order.from === u.s.id
        ? 'Issued direction. '
        : 'Direction received after ' + (b.time - order.sent).toFixed(2) + 's. ') +
        (order.interval ? order.interval + ' m spacing.' : 'Stay in position.'),
    )
}

export function updateSquad(b: Battle, u: Unit) {
  if (!coordinated(b, u)) return
  const s = u.squad
  for (const r of s.reports) {
    if (r.due > b.time || knownDown(u, r.patient)) continue
    s.casualties.set(r.patient, r.sent)
    const mate = b.units.find((v) => v.side === u.side && v.s.id === r.patient)!
    note(b, u, 'Radio', last(mate.s) + ' reported down', r.from + ' called for assistance.')
  }
  if (s.reports.length) s.reports = s.reports.filter((r) => r.due > b.time)
  if (b.commander(u.side) === u && inCommand(b, u) && b.time >= s.nextCall) dispatch(b, u)
  if (s.pending && s.pending.due <= b.time) receive(b, u, s.pending)
  const lost = knownDown(u, s.commander) || b.time - s.lastHeard > 4.5
  const initiative = experience(u) >= 0.6 && u.stress < 55 && !u.pinned
  if (lost && s.status !== 'Taking command' && s.status !== (initiative ? 'Initiative' : 'Scattered')) {
    s.order = undefined
    if (initiative)
      change(
        b,
        u,
        'Initiative',
        'Taking initiative',
        'Continue the mission and steady nearby teammates.',
      )
    else change(b, u, 'Scattered', 'Lost direction', 'Slow down and wait for a clear instruction.')
  }
  const nearby = b.units.filter(
    (v) =>
      v !== u &&
      v.side === u.side &&
      !v.reserve &&
      !v.down &&
      distance(u, v) < 11 &&
      clear(b.boxes, u, v, 1.55),
  )
  const example = nearby.some(
    (v) => v.squad.status === 'Initiative' && !v.pinned && v.panickedUntil <= b.time,
  )
  const confidence = nearby.reduce((sum, v) => sum + trust(u, v.s.id), 0) / Math.max(1, nearby.length)
  const target = clamp(
    (s.status === 'Linked' ? 45 : 10) +
      confidence * 0.5 +
      Math.min(15, nearby.length * 5) +
      (example ? 18 : 0) -
      u.stress * 0.45,
  )
  s.cohesion += clamp(target - s.cohesion, -6, 3)
}

// Short, disposable waypoints never replace mission goals or supported moves.
export function formationPoint(b: Battle, u: Unit) {
  const p = u.squad.order?.point
  if (
    !p ||
    u.target ||
    u.pinned ||
    b.mode(u) === 'Hold' ||
    b.time - u.lastThreat < 2 ||
    distance(u, u.goal) < 10 ||
    distance(u, p) < 0.8 ||
    distance(p, u.goal) >= distance(u, u.goal) - 0.6 ||
    p.x < 1 ||
    p.x > 99 ||
    p.y < 1 ||
    p.y > 69 ||
    !clear(b.boxes, u, p, 0, 0.42)
  )
    return
  return p
}
