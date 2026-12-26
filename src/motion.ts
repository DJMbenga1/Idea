import { leaving } from './withdrawal'
import { inObjective } from './routeBattle'
import { crouchRevision } from './lowWalk'
import { running } from './instinct'
import { marchingEffort } from './momentum'
import { footfall } from './footfalls'
import { checkBump } from './attention'
import { edge } from './attributes'
import {
  blindCorner,
  lookRound,
  climb as takeStairs,
  considerCorner,
  holdingDrill,
  openDoor,
} from './buildings'
import { stanceProgress } from './body'
import { onRubble } from './collapse'
import { clear, distance, elevation, type Point } from './arena'
import { impairment } from './care'
import { loadKg } from './handling'
import { clamp, seasoned } from './model'
import { matchPace, spacedStep } from './spacing'
import type { Battle, Unit } from './sim'

function stride(b: Battle, u: Unit, p: Point, d: number, load: number, dash: boolean) {
  // Use the normal Advance pace for an assault push, including its fatigue cost.
  const mode = b.mode(u)
  const march = u.preparation?.pace
  const pressing = mode === 'Balanced' && u.assaulting && !u.cover && !u.aid && !u.drag && !leaving(b, u)
  const grade =
    elevation(b.terrain, u.x + (p.x - u.x) / d, u.y + (p.y - u.y) / d) - elevation(b.terrain, u.x, u.y)
  const pace =
    u.aid || u.cover || u.mind.team.leg
      ? 1
      : u.squad.status === 'Scattered'
        ? u.squad.guide?.active
          ? 0.86
          : 0.58
        : u.squad.status === 'Unclear'
          ? 0.74
          : 1
  return (
    (march === 'Conserve' ? 0.88 : march === 'Hustle' ? 1.1 : 1) *
    (u.drag?.linked ? 0.64 : 1) *
    (2.34 + u.s.stats.Fitness * 0.081 - load * 0.061 * (1 - edge(u.s, 'Strength') * 0.024)) *
    (1 - u.fatigue * 0.004) *
    (1 - u.human.shock * 0.005 - u.human.exhaustion * 0.002) *
    (1 - impairment(u, 'leg') * 0.77) *
    (1 - u.pain * 0.0026) *
    (1 - impairment(u, 'abdomen') * 0.18) *
    (u.lost?.includes('leg') || u.wounds.some((w) => w.severed && w.limb?.includes('leg')) ? 0.42 : 1) *
    ((u.eyes?.left ?? u.s.sight?.left ?? 0) >= 0.72 && (u.eyes?.right ?? u.s.sight?.right ?? 0) >= 0.72
      ? 0.55
      : 1) *
    (u.stance === 'Prone'
      ? 0.2
      : u.stance === 'Crouching'
        ? b.revision >= crouchRevision
          ? 0.76
          : 0.62
        : dash
          ? 1.65
          : 1) *
    (u.mind.lifelike && u.previousStance === 'Prone' && u.stance !== 'Prone'
      ? 0.15 + 0.85 * stanceProgress(u, b.time)
      : 1) *
    (1 - clamp(grade, 0, 0.4)) *
    (mode === 'Advance' || pressing ? 1.23 : 1) *
    pace *
    (onRubble(b, u) ? 0.72 : 1) *
    (b.environment?.pace(u) ?? 1)
  )
}

// One free step does not mean that the way is clear. He is still being held up
// for as long as he has not got anywhere.
const stuck = (b: Battle, u: Unit) =>
  seasoned(b) &&
  u.mind.yieldSince >= 0 &&
  b.time - u.mind.yieldSince < 5 &&
  !!u.mind.yieldAt &&
  distance(u, u.mind.yieldAt) < 0.5

// The path planner requests a velocity. Braking and steering share a finite
// acceleration budget. A collision overrides momentum, even between waypoints.
export function moveUnit(b: Battle, u: Unit, p: Point | undefined, dt: number) {
  if (holdingDrill(b, u)) {
    u.velocity.x = u.velocity.y = 0
    u.mind.pace = undefined
    if (seasoned(b)) u.moving = false
    return
  }
  const corner = p ? blindCorner(b, u) : undefined
  if (corner && lookRound(b, u)) return
  if ((u.stair || u.lift || p?.lift) && takeStairs(b, u, p, dt)) {
    u.mind.pace = undefined
    return
  }
  const load = loadKg(u)
  const acceleration =
    ((14 + u.s.stats.Fitness * 0.25 + edge(u.s, 'Agility') * 0.38) / (1 + load * 0.042)) *
    (0.65 + 0.35 * u.balance) *
    (1 - impairment(u, 'leg') * 0.4)
  const d = p ? distance(u, p) : 0
  const rush = u.mind.rush || running(b, u)
  let speed =
    p && d > 0.001
      ? Math.min(stride(b, u, p, d, load, rush), Math.sqrt(2 * acceleration * d), rush ? 4.6 : Infinity)
      : 0
  if (b.revision >= 42 && p && speed && !rush) {
    // Backpedal to keep a threat in sight. Looking aside with the head alone
    // costs no speed. Braking still uses the normal acceleration budget.
    const forward = ((p.x - u.x) * Math.cos(u.face) + (p.y - u.y) * Math.sin(u.face)) / d
    const back = 1.05 + u.s.stats.Fitness * 0.025
    speed = Math.min(speed, back + Math.max(0, forward + 0.65) * 1.8)
  }
  if (corner && !corner.looked && speed) speed = Math.min(speed, corner.hot ? 1.15 : 1.6)
  if (b.revision >= 44 && rush) u.mind.pace = undefined
  else if (b.revision >= 44) {
    u.mind.pace = p && speed ? matchPace(b, u, p, d, speed) : undefined
    if (u.mind.pace) speed = u.mind.pace.speed
  }
  const next = speed && p ? spacedStep(b, u, p, d, Math.min(d, speed * dt)) : undefined
  if (p && !next && u.path[0] === p && d > 0.001) {
    if (u.mind.yieldSince < 0) {
      u.mind.yieldSince = b.time
      u.mind.yieldAt = { x: u.x, y: u.y }
    }
    // The place he was making for is taken. This one will do.
    if (
      seasoned(b) &&
      b.time - u.mind.yieldSince > 2.4 &&
      !u.cover &&
      !u.aid &&
      !u.drag &&
      !u.mind.going &&
      u.path.at(-1) === u.goal &&
      b.war &&
      inObjective(b, u)
    ) {
      u.goal = { x: u.x, y: u.y }
      u.path = []
      u.nextThink = b.time
    }
    if (b.time - u.mind.yieldSince > 1.1 && u.cover && !u.aid) {
      u.cover = undefined
      u.mind.shelter = undefined
      u.mind.coverKind = ''
      u.path = []
      u.nextCover = b.time + 0.8
      u.nextThink = b.time
    }
  } else if (!(p && stuck(b, u))) u.mind.yieldSince = -1
  const v = u.velocity
  const dx = (next ? (next.x - u.x) / dt : 0) - v.x
  const dy = (next ? (next.y - u.y) / dt : 0) - v.y
  const change = Math.hypot(dx, dy)
  const fraction = change ? Math.min(1, (acceleration * dt) / change) : 0
  const x = v.x + dx * fraction,
    y = v.y + dy * fraction
  const q = { x: u.x + x * dt, y: u.y + y * dt, lift: u.lift }
  u.moving = false
  if (p && d <= 0.001 && u.path[0] === p) u.path.shift()
  if (
    Math.hypot(x, y) < 0.001 ||
    !b.bounds.contains(q) ||
    !clear(b.boxes, u, q, 0, 0.38) ||
    (p && !clear(b.boxes, q, p, 0, 0.38))
  ) {
    v.x = v.y = 0
    // A detour or a cut corner can leave the next leg grazing a wall. Plan again
    // from here instead of standing there until the order changes.
    if (b.revision >= 65 && p && u.path[0] === p && Math.floor(b.time) > Math.floor(b.time - dt))
      if (!clear(b.boxes, u, p, 0, 0.38)) u.path = []
    return
  }
  const blocker = b.units.find(
    (m) =>
      m !== u &&
      (b.revision >= 44 || m.side === u.side) &&
      !!m.lift === !!u.lift &&
      !m.reserve &&
      !m.down &&
      distance(m, q) < Math.min(0.86, distance(m, u)),
  )
  if (blocker) {
    if (blocker.side !== u.side && clear(b.boxes, u, blocker, 0)) {
      checkBump(b, u, blocker)
      checkBump(b, blocker, u)
    }
    v.x = v.y = 0
    return
  }
  if (b.environment) {
    if (considerCorner(b, u, q) || openDoor(b, u, q) || holdingDrill(b, u)) {
      u.velocity.x = u.velocity.y = 0
      return
    }
  }
  const step = distance(u, q)
  const climb = Math.max(0, elevation(b.terrain, q.x, q.y) - elevation(b.terrain, u.x, u.y))
  const march = u.preparation?.pace
  const effort =
    (march === 'Conserve' ? 0.7 : march === 'Hustle' ? 1.3 : 1) *
    (rush ? 2.2 : 1) *
    marchingEffort(b, u) *
    (step * 0.45 + climb * 1.9 + change * fraction * 0.056) *
    (1 + load * 0.045) *
    (1 - edge(u.s, 'Stamina') * 0.024) *
    (1.25 - u.s.stats.Fitness * 0.033) *
    (u.stance === 'Standing' ? 1 : 1.45)
  u.fatigue = clamp(u.fatigue + effort)
  u.balance = clamp(
    u.balance -
      change * fraction * (0.045 + load * 0.0015) * (1 - edge(u.s, 'Coordination') * 0.03) -
      climb * 0.15,
    0,
    1,
  )
  if (u.bleeding > 0.16 && u.travel - u.lastDrop > 0.58 / Math.min(1, u.bleeding)) {
    b.drops.push({ side: u.side, x: u.x, y: u.y, lift: u.lift })
    u.lastDrop = u.travel
  }
  v.x = x
  v.y = y
  u.heading = Math.atan2(y, x)
  u.x = q.x
  u.y = q.y
  u.travel += step
  footfall(b, u, step)
  u.moving = true
  u.movingTime += dt
  if (p && u.path[0] === p && distance(u, p) <= (b.environment ? 0.08 : 0.001)) {
    // Take the corner exactly when the next leg only just clears it.
    const onward = u.path[1]
    if (b.revision < 65 || !onward || onward.lift || clear(b.boxes, u, onward, 0, 0.38)) u.path.shift()
  }
}
