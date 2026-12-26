import { tiredAt } from './habits'
import { leaving, hunted } from './withdrawal'
import { clear, distance, sight, type Point } from './arena'
import { eyeHeight, gaze } from './body'
import { cancelAid, changeStance, impairment } from './care'
import { protects, stops } from './cover'
import { lifelike, seasoned } from './model'
import { moveUnit } from './motion'
import { senses } from './perception'
import { experience, note, reaction } from './psychology'
import { turn } from './tactics'
import { speak } from './voice'
import { hazards, type Flying } from './ordnance'
import type { Battle, Unit } from './sim'

// What a body does before the mind has a plan: run, drop, freeze, get out of
// the flames. These responses take over a soldier's movement for a moment and
// hand him back to his own judgment afterwards.
export type GrenadeScare = {
  due: number
  at: Point
  action: 'Run' | 'Drop' | 'Freeze'
  point?: Point
}

// A personal draw that never advances the shared ballistics stream. Asking
// twice with the same salt gives the same answer.
export function roll(b: Battle, u: Unit, salt: number) {
  const seed = b.plan.mission.seed ^ Math.imul(u.s.id + 1, 7919)
  return (
    ((Math.imul(seed, 0x9e3779b1) ^ Math.imul(Math.round(salt) * 131 + 7, 0x85ebca6b)) >>> 0) /
    4294967296
  )
}

// Somebody steps out in front of him while he runs. The rifle comes up.
function meets(b: Battle, u: Unit, left: number) {
  const m = u.mind
  if (!seasoned(b) || !u.mag || u.reload || u.jam || left < 2) return false
  if (b.time - u.lastThreat < 1.5 || u.human.fear > 60) return false
  // Somebody is covering him across. He keeps running.
  if (m.team.support != null) return false
  if (b.time - m.metAt < 1.5) return true
  const reach = u.trait === 'Assertive' ? 18 : u.trait === 'Cautious' ? 11 : 14
  const ahead = (c: Point) => Math.cos(Math.atan2(c.y - u.y, c.x - u.x) - u.face) > 0.17
  if (!m.contacts.some((c) => c.visible && c.cue !== 'Fallen' && distance(u, c) < reach && ahead(c)))
    return false
  m.metAt = b.time
  return true
}
// Run for cover with the head down and the rifle at the side. The decision
// belongs to one stop, so a passing glimpse cannot turn it back into a walk.
export function running(b: Battle, u: Unit) {
  const m = u.mind
  if (!lifelike(b)) return false
  const open = m.hustle && !u.cover && u.advancing && m.contacts.length > 0
  const flight = !u.cover && hunted(b, u)
  if (
    (!u.cover && !open && !flight) ||
    !u.path.length ||
    u.aid ||
    u.drag ||
    u.pinned ||
    u.stair ||
    u.lift ||
    u.fatigue > tiredAt(b, u, 85, 62) ||
    u.panickedUntil > b.time ||
    u.stunnedUntil > b.time ||
    m.coverKind === 'clear lane' ||
    m.firingPeek ||
    impairment(u, 'leg') > 0.5
  ) {
    m.runTo = undefined
    return false
  }
  if (!u.cover) {
    const rest = distance(u, u.path.at(-1)!)
    return rest >= 0.9 && (flight || !meets(b, u, rest))
  }
  const left = distance(u, u.cover)
  if (meets(b, u, left)) {
    m.runTo = undefined
    return false
  }
  if (m.runTo === u.cover) {
    if (left >= 0.9) return true
    m.runTo = undefined
    return false
  }
  const hot =
    b.time - u.lastThreat < 3 ||
    m.contacts.some((c) => c.source === 'Sight' && (c.visible || b.time - c.at < 2.5))
  if (!hot || left < 1.8 || (u.target && distance(u, u.target) < 8)) return false
  m.runTo = u.cover
  return true
}

// A broken or retreating man turns his back and goes. He does not walk
// backwards with his eyes on the enemy.
export function fleeing(b: Battle, u: Unit) {
  return (
    lifelike(b) &&
    !u.drag &&
    u.moving &&
    !!u.path[0] &&
    distance(u, u.path[0]) > 0.3 &&
    (leaving(b, u) || (!!u.mind.refuge?.moving && u.mind.refuge.purpose !== 'Reload'))
  )
}

function rush(b: Battle, u: Unit, to: Point, dt: number) {
  turn(u, to, dt)
  u.mind.rush = true
  moveUnit(b, u, to, dt)
  u.mind.rush = false
}

function dropEverything(b: Battle, u: Unit) {
  if (u.aid) cancelAid(b, u)
  u.burst = u.aimed = u.mind.carryAim = 0
  u.suppression = undefined
  u.mind.firingPeek = undefined
  u.mind.throwing = undefined
  u.cover = undefined
  u.mind.shelter = undefined
  u.mind.coverKind = ''
  u.path = []
}

// Leave the flames by the nearest clear edge. His task, and the ground he
// was sent to, stay as they were.
export function escapeFire(b: Battle, u: Unit, dt: number) {
  const m = u.mind
  const fires = hazards(b)
  const burning = (p: Point, margin: number) => fires.some((f) => distance(p, f) < f.radius + margin)
  if (!fires.length || !burning(u, m.inFire ? 1.2 : 0)) {
    if (m.inFire) {
      m.inFire = false
      u.nextThink = 0
    }
    return false
  }
  if (u.down || u.stair || u.lift || u.drag || u.stunnedUntil > b.time) return false
  if (!m.inFire) {
    m.inFire = true
    if (!fires.some((f) => f.gas && distance(u, f) < f.radius))
      note(b, u, 'Action', 'Out of the fire', 'The ground is burning. Get clear before anything else.')
  }
  dropEverything(b, u)
  u.pinned = false
  const near = fires.reduce((a, f) => (distance(u, f) - f.radius < distance(u, a) - a.radius ? f : a))
  const away = Math.atan2(u.y - near.y, u.x - near.x)
  const reaches = [near.radius + 1.6 - Math.min(distance(u, near), near.radius), 1.2, 0.6]
  let exit: Point | undefined
  for (const reach of reaches) {
    for (const turned of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7, Math.PI]) {
      const p = { x: u.x + Math.cos(away + turned) * reach, y: u.y + Math.sin(away + turned) * reach }
      if (!b.bounds.contains(p) || !clear(b.boxes, u, p, 0, 0.4)) continue
      if (reach > 1.3 && burning(p, 0.4)) continue
      exit = p
      break
    }
    if (exit) break
  }
  if (u.stance !== 'Standing') changeStance(u, 'Standing', b.time, b.terrain)
  if (exit) rush(b, u, exit, dt)
  u.state = near.gas ? 'Leaving gas' : 'Leaving fire'
  return true
}

// Step around burning ground on the way somewhere else. If neither side is
// open he waits for the fire to die down.
export function skirtFire(b: Battle, u: Unit, p: Point | undefined): Point | undefined {
  if (!p || !lifelike(b)) return p
  for (const fire of hazards(b)) {
    // Gas blows away. Wait at the edge rather than walk round and round.
    if (fire.gas && distance(p, fire) < fire.radius + 0.7 && distance(u, fire) < fire.radius + 1.5)
      return
    const edge = fire.radius + 0.7
    const here = distance(u, fire)
    if (here < fire.radius + 0.2) continue
    const length = distance(u, p)
    if (length < 0.01) continue
    const dx = (p.x - u.x) / length,
      dy = (p.y - u.y) / length
    const along = Math.min(length, (fire.x - u.x) * dx + (fire.y - u.y) * dy)
    if (along <= 0) continue
    const off = { x: u.x + dx * along - fire.x, y: u.y + dy * along - fire.y }
    if (Math.hypot(off.x, off.y) >= edge) continue
    const side = Math.sign(off.x * -dy + off.y * dx) || 1
    for (const k of [side, -side]) {
      const q = {
        x: u.x - dy * 1.2 * k + dx * 0.5,
        y: u.y + dx * 1.2 * k + dy * 0.5,
        lift: u.lift,
      }
      if (
        distance(q, fire) >= Math.min(edge, here) - 0.05 &&
        b.bounds.contains(q) &&
        clear(b.boxes, u, q, 0, 0.4)
      )
        return q
    }
    return
  }
  return p
}

// When a man could first know about this grenade. He has to be looking that
// way with nothing between, or near enough to hear it land. After that it
// depends on how quickly he understands what it is.
function noticed(b: Battle, u: Unit, g: Flying) {
  const known = g.seen!.get(u.s.id)
  if (known != null) return known
  const at = { x: g.tx, y: g.ty }
  const landed = g.born! + 0.85 + distance({ x: g.x, y: g.y }, at) * 0.035
  const slow = (1 - experience(u)) * roll(b, u, g.due * 40) * 0.6
  const d = distance(u, at)
  const facing = Math.cos(Math.atan2(at.y - u.y, at.x - u.x) - gaze(u))
  const looking = d < 0.8 || facing > Math.cos(Math.min(1.9, senses(u).half + 0.2))
  if (looking && sight(b.boxes, b.terrain, u, at, eyeHeight(u, b.time), 0.25)) {
    const when = Math.max(landed, b.time) + 0.1 + reaction(u) * 0.6 + slow
    g.seen!.set(u.s.id, when)
    return when
  }
  // A thud close behind him. He has to turn round and look first.
  if (d < 4 && b.time >= landed && clear(b.boxes, u, at, 0.5)) {
    const when = landed + 0.45 + reaction(u) + slow
    g.seen!.set(u.s.id, when)
    return when
  }
  return Infinity
}

function shield(b: Battle, u: Unit, at: Point, reach: number) {
  let best: Point | undefined,
    nearest = reach
  for (const box of b.boxes) {
    if (box.upper || box.part === 'deck' || box.part === 'lintel' || box.part === 'door') continue
    for (const p of stops(u, box, at, reach)) {
      const d = distance(u, p)
      if (d >= nearest || !b.bounds.contains(p) || !protects(b, box, p, at)) continue
      if (!clear(b.boxes, u, p, 0, 0.4) || (distance(p, at) < 1.5 && distance(u, at) > 1.5)) continue
      nearest = d
      best = p
    }
  }
  if (best) return best
  const away = Math.atan2(u.y - at.y, u.x - at.x)
  for (const turned of [0, 0.7, -0.7, 1.4, -1.4]) {
    const p = { x: u.x + Math.cos(away + turned) * reach, y: u.y + Math.sin(away + turned) * reach }
    if (b.bounds.contains(p) && clear(b.boxes, u, p, 0, 0.4)) return p
  }
}

// One decision for each grenade: run if there is time, drop if there is not.
// Now and then a frightened man only stares at it. The first to understand
// shouts, and a shout is all that men without a view have to go on.
export function dodgeGrenade(b: Battle, u: Unit, dt: number) {
  const m = u.mind
  let scare = m.grenade
  if (scare && b.time > scare.due + 0.3) {
    m.grenade = scare = undefined
    u.nextThink = 0
  }
  if (!scare) {
    if (u.drag || u.stair || u.down || u.stunnedUntil > b.time) return false
    for (const g of b.ordnance.flying) {
      if (g.kind === 'smoke' || g.kind === 'gas' || g.from === u.s.id) continue
      const at = { x: g.tx, y: g.ty, lift: u.lift }
      if (distance(u, at) > 8.5 || g.seen == null) continue
      const shout = g.called?.[u.side]
      const heard = shout && distance(shout, u) < 15 ? shout.at + reaction(u) * 0.8 : Infinity
      if (b.time < Math.min(noticed(b, u, g), heard)) continue
      if (!shout) {
        ;(g.called ??= [])[u.side] = { x: u.x, y: u.y, at: b.time }
        speak(b, u, 'grenade')
      }
      const left = g.due - b.time
      const froze = (experience(u) < 0.2 ? 0.18 : 0.04) + (u.human.fear > 50 ? 0.12 : 0)
      const point =
        left > 0.75 && distance(u, at) < 6.6 && !u.lift
          ? shield(b, u, at, Math.min(7, (left - 0.3) * 3.6))
          : undefined
      const action = roll(b, u, g.due * 40 + 1) < froze ? 'Freeze' : point ? 'Run' : 'Drop'
      dropEverything(b, u)
      m.grenade = scare = { due: g.due, at, action, point }
      note(
        b,
        u,
        'Action',
        action === 'Freeze' ? 'Froze at a grenade' : 'Grenade!',
        action === 'Run'
          ? 'Time to run a few steps before it goes off.'
          : action === 'Drop'
            ? 'No time to run. Flat on the ground.'
            : 'Stared at it instead of moving.',
      )
      break
    }
  }
  if (!scare || u.stunnedUntil > b.time) return false
  if (scare.action === 'Freeze') {
    moveUnit(b, u, undefined, dt)
    u.state = 'Staring at grenade'
  } else if (scare.action === 'Run' && scare.due - b.time > 0.3 && distance(u, scare.point!) > 0.15) {
    if (u.stance !== 'Standing') changeStance(u, 'Standing', b.time, b.terrain)
    rush(b, u, scare.point!, dt)
    u.state = 'Running from grenade'
  } else {
    if (u.stance !== 'Prone') changeStance(u, 'Prone', b.time, b.terrain)
    moveUnit(b, u, undefined, dt)
    u.state = 'Down for grenade'
  }
  return true
}
