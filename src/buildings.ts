import { shortOfTime } from './routeBattle'
import { seasoned } from './model'
import { leaving } from './withdrawal'
import { fleeing, roll, running } from './instinct'
import { combatRole } from './combatRoles'
import { startDoor } from './doorMotion'
import {
  fileBoxes,
  clear,
  distance,
  inside,
  intersect,
  sight,
  storey,
  type Box,
  type Point,
  type Stair,
} from './arena'
import { currentContact, hearDoor } from './perception'
import { protects } from './cover'
import { lastingRevision } from './lasting'
import type { Battle, Unit } from './sim'

// The map editor reserves the entire footprint. In play the walls, sills,
// doors and floor slabs are separate solids from the first frame.
export function interiors(envelopes: Box[]) {
  const stairs: Stair[] = []
  const boxes: Box[] = []
  for (const home of envelopes) {
    if (!home.shell) {
      boxes.push(home)
      continue
    }
    const { x, y, w, d } = home
    const cx = x + w / 2,
      cy = y + d / 2
    const tall = d >= 8
    const base = home.base!
    for (const upper of tall ? [false, true] : [false]) {
      const z = base + (upper ? storey : 0)
      for (const wall of home.shell) {
        if (wall.w > wall.d) {
          boxes.push({
            ...wall,
            base: z,
            upper,
            part: 'wall',
            roof: upper === tall ? wall.roof : undefined,
          })
          continue
        }
        const panel = (start: number, end: number, part: Box['part'], h = storey, rise = 0) => {
          if (end <= start) return
          const door = part === 'door'
          boxes.push({
            ...wall,
            upper,
            y: start,
            d: end - start,
            h,
            base: z + rise,
            part,
            ...(door ? { kind: 'wood', w: 0.16, x: wall.x + 0.13, integrity: 0.42 } : {}),
          })
        }
        // The window has a real low parapet. A crouching figure can peek
        // over it but cannot walk through it. The top room overlooks the road.
        const gap = (mid: number, width: number, door: boolean) => {
          const a = mid - width / 2,
            b = mid + width / 2
          panel(a, b, door ? 'door' : 'sill', door ? 2.35 : 0.86)
          panel(a, b, 'lintel', storey - 2.35, 2.35)
          return b
        }
        let start = wall.y
        if (!upper) {
          const width = Math.min(1.32, d / 2 - 1.75)
          const window = cy - 1.2 - width / 2
          panel(start, window - width / 2, 'wall')
          start = gap(window, width, false)
        }
        const width = upper ? d * 0.54 : 2
        panel(start, cy - width / 2, 'wall')
        start = gap(cy, width, !upper)
        panel(start, wall.y + wall.d, 'wall')
      }
    }
    if (!tall) continue
    const sy = cy - 1.85
    stairs.push({ home, lower: { x: cx - 1.25, y: sy }, upper: { x: cx + 1.25, y: sy, lift: storey } })
    const slab = (x: number, y: number, w: number, d: number) =>
      boxes.push({ kind: 'house', part: 'deck', x, y, w, d, base: base + storey - 0.19, h: 0.19 })
    slab(x, y, w, sy - 0.75 - y)
    slab(x, sy + 0.75, w, y + d - sy - 0.75)
    slab(x, sy - 0.75, w / 2 - 1.25, 1.5)
    slab(cx + 1.25, sy - 0.75, w / 2 - 1.25, 1.5)
    // A rear room has its own door. Offset the opening between houses
    // so the landing never leads straight through every room.
    const opening = cx + (cx < 50 ? -1 : 1)
    const divider = {
      kind: 'house',
      part: 'wall',
      upper: true,
      base: base + storey,
      h: storey,
      integrity: 1.5,
      y: cy + 1.22,
      d: 0.22,
    } as const
    boxes.push(
      { ...divider, x: x + 0.42, w: opening - 1 - x - 0.42 },
      { ...divider, x: opening + 1, w: x + w - 0.42 - opening - 1 },
      { ...divider, kind: 'wood', part: 'door', x: opening - 1, w: 2, h: 2.35, integrity: 0.42 },
      { ...divider, part: 'lintel', x: opening - 1, w: 2, base: base + storey + 2.35, h: storey - 2.35 },
    )
    // Divide the ground floor, leaving a broad passage between rooms.
    boxes.push({
      kind: 'house',
      part: 'wall',
      x: cx - 0.14,
      y: cy + 1.15,
      w: 0.28,
      d: d / 2 - 1.57,
      h: storey,
      base,
      integrity: 1.5,
    })
  }
  return { boxes, stairs }
}

// Give overwatch to a free guard or rifleman. Score actual firing lanes,
// not floor area. A screened window or night fog can rule out a detour.
export function overwatch(b: Battle, side: 0 | 1) {
  const env = b.environment!
  const team = b.units.filter((u) => u.side === side && !u.reserve && !u.down)
  if (team.length < 3 || b.plan.mission.rescue || b.plan.triageDrill) return
  const skill = (u: Unit) =>
    u.s.stats.Marksmanship +
    (u.s.role === 'Guard' ? 20 : 0) -
    u.fatigue / 10 +
    (combatRole(b, u) === 'Marksman' ? 10 : combatRole(b, u) === 'Assault' ? -10 : 0)
  const u = team
    .filter(
      (u) =>
        u !== b.commander(side) &&
        !u.medic &&
        combatRole(b, u) !== 'Demolition' &&
        u.s.role !== 'Mover' &&
        b.mode(u) === 'Balanced',
    )
    .sort((a, b) => skill(b) - skill(a))[0]
  if (!u) return
  let best = 0
  for (const { home, lower } of b.paths.stairs) {
    if (side ? home.x < b.center.x : home.x + home.w > b.center.x) continue
    const x = side ? home.x + 1.12 : home.x + home.w - 1.12
    for (const offset of [0, -1.4, 0.65]) {
      const p = { x, y: home.y + home.d / 2 + offset, lift: storey }
      if (!clear(b.boxes, p, p, 0, 0.4)) continue
      let score = 0
      for (const dy of [0, -6, 6]) {
        const lane = { x: b.center.x, y: b.center.y + dy }
        if (!sight(b.boxes, env, p, lane, 1.55, 1.3)) continue
        const visibility = env.visibility(p, lane, 1.55, 1.3, b.time, b.units)
        score += (dy === 0 ? 2 : 1) * visibility
      }
      score -= (distance(u, lower) + distance(p, b.center)) * 0.016
      if (score > best && b.paths.find(u, p).length) {
        best = score
        u.post = p
      }
    }
  }
}

// Hand the guard back to the squad as it passes the window, or when
// smoke masks the post. A current contact keeps the firing position useful.
export function checkPost(b: Battle, u: Unit) {
  const p = u.post
  if (!p) return
  const ahead = b.units.filter(
    (v) => v.side === u.side && v !== u && !v.down && !v.reserve && (u.side ? v.x < p.x : v.x > p.x),
  ).length
  if (
    b.mode(u) !== 'Balanced' ||
    b.environment!.smokeAt(p) > 0.36 ||
    (!u.target && !u.stair && (b.time > 40 || (ahead >= 2 && b.time > 21 && b.time - u.lastShot > 4)))
  ) {
    u.post = undefined
    u.path = []
  }
}

function threatened(b: Battle, u: Unit) {
  return !!u.target || u.mind.contacts.some((c) => b.time - c.at < 4.5) || b.time - u.lastThreat < 3.5
}

function houseAt(b: Battle, p: Point) {
  return (b.environment?.homes ?? []).find((home) => inside(home, p, -0.15))
}

function enteringHouse(b: Battle, u: Unit, q: Point) {
  // Look a step and a half ahead, not one tick.
  const next = seasoned(b) ? u.path[0] : undefined
  let ahead: Point | undefined
  if (next) {
    const t = Math.min(1, 1.6 / Math.max(0.01, distance(u, next)))
    ahead = { x: u.x + (next.x - u.x) * t, y: u.y + (next.y - u.y) * t }
  }
  const dest = houseAt(b, q) ?? (ahead && houseAt(b, ahead)) ?? houseAt(b, u.goal)
  return !!dest && !inside(dest, u, -0.15)
}

function stackedMate(b: Battle, u: Unit, door: Point) {
  return b.units.find(
    (v) =>
      v !== u &&
      v.side === u.side &&
      !v.down &&
      !v.reserve &&
      distance(v, door) < 2.5 &&
      distance(u, v) < 8 &&
      sight(b.boxes, b.terrain, u, v, 1.4, 1.1),
  )
}

function waitingMate(b: Battle, u: Unit, door: Point) {
  return b.units.find(
    (v) =>
      v !== u &&
      v.side === u.side &&
      !v.down &&
      !v.reserve &&
      distance(u, v) < 8 &&
      distance(v, door) >= 2.5 &&
      sight(b.boxes, b.terrain, u, v, 1.4, 1.1),
  )
}

function pauseFor(u: Unit, threatenedNow: boolean) {
  if (!threatenedNow) return 0.38
  return 0.7 + (u.trait === 'Cautious' ? 0.45 : u.trait === 'Assertive' ? 0.1 : 0.25)
}

export function holdingDrill(b: Battle, u: Unit) {
  if (b.revision < 63) return false
  const door = u.mind.doorCheck
  if (door && !door.opened && b.time < door.until) return true
  if (u.mind.cornerCheck && b.time < u.mind.cornerCheck.until) return true
  if (u.mind.roomCheck && b.time < u.mind.roomCheck.until) return true
  return false
}

export type Corner = Point & { at: number; look: Point; hot: boolean; looked: boolean }

// Slow down before a corner that hides the next stretch, turn the head into it
// first, and stop for a look if somebody may be there. One look per corner.
export function blindCorner(b: Battle, u: Unit): Corner | undefined {
  const m = u.mind,
    at = u.path[0],
    next = u.path[1]
  if (!seasoned(b) || !at || !next || at.lift || next.lift || u.lift || u.stair) return
  if (u.drag || u.aid || m.rush || m.hustle || m.team.support != null || m.play?.intent === 'Break')
    return
  const d = distance(u, at)
  if (d > 2.2 || b.time - u.lastThreat < 2) return
  if (running(b, u) || fleeing(b, u) || leaving(b, u) || shortOfTime(b, u)) return
  const old = m.corner
  if (old && distance(old, at) < 1 && b.time - old.at < 12) return old
  const toward = Math.atan2(at.y - u.y, at.x - u.x),
    beyond = Math.atan2(next.y - at.y, next.x - at.x),
    leg = distance(at, next)
  if (d < 0.5 || leg < 2.5 || Math.cos(beyond - toward) > 0.82) return
  const reach = Math.min(8, leg)
  const look = { x: at.x + Math.cos(beyond) * reach, y: at.y + Math.sin(beyond) * reach }
  if (sight(b.boxes, b.terrain, u, look, 1.6, 1.2)) return
  // Somebody he can see is already round it.
  const cleared = m.allies.some(
    (v) =>
      distance(v, look) < reach + 1 &&
      distance(v, at) < 9 &&
      sight(b.boxes, b.terrain, v, look, 1.5, 1.2),
  )
  if (cleared) return
  const hot =
    m.contacts.some((c) => c.cue !== 'Fallen' && b.time - c.at < 20) || b.time - u.lastThreat < 20
  if (!hot && distance(u, b.center) > 40) return
  return (m.corner = { x: at.x, y: at.y, at: b.time, look, hot, looked: false })
}
export function lookRound(b: Battle, u: Unit) {
  const c = u.mind.corner
  if (!c || c.looked || distance(u, c) > 0.35) return false
  c.looked = true
  if (!c.hot) return false
  const base = u.trait === 'Cautious' ? 0.85 : u.trait === 'Assertive' ? 0.3 : 0.55
  u.mind.cornerCheck = {
    ...c.look,
    until: b.time + base * (0.7 + 0.7 * roll(b, u, c.at * 40 + 11)),
    reason: 'Look round the corner before going on.',
  }
  u.nextThink = Math.min(u.nextThink, b.time)
  u.velocity.x = u.velocity.y = 0
  u.moving = false
  return true
}

export function considerCorner(b: Battle, u: Unit, q: Point) {
  if (b.revision < 63 || holdingDrill(b, u) || u.stair || u.lift) return false
  // A firing peek is already a controlled look around the same corner.
  if (u.mind.firingPeek || u.mind.team.covering != null) return false
  // Pie only when leaving an occupied stop. A man running to cover should
  // keep moving; the drill is the look around the corner he already holds.
  if (!u.cover || distance(u, u.cover) > 0.45) return false
  if (distance(u, q) < 1.8) return false
  const contact = currentContact(u)
  const threat = u.target ?? contact
  if (!threat) return false
  if (!u.target && contact && !contact.visible && b.time - contact.at > 3.2) return false
  const box =
    u.mind.shelter && b.boxes.includes(u.mind.shelter)
      ? u.mind.shelter
      : b.boxes.find(
          (o) =>
            o.part !== 'door' &&
            o.part !== 'lintel' &&
            o.part !== 'deck' &&
            !!o.upper === !!u.lift &&
            distance(u, { x: o.x + o.w / 2, y: o.y + o.d / 2 }) < 3.4 &&
            protects(b, o, u, threat),
        )
  if (!box || !protects(b, box, u, threat) || protects(b, box, q, threat)) return false
  const last = u.mind.cornerCheck
  if (last && b.time < last.until + 1.4) return false
  const corner = {
    x: box.x + (threat.x >= box.x + box.w / 2 ? box.w + 0.7 : -0.7),
    y: box.y + (threat.y >= box.y + box.d / 2 ? box.d + 0.7 : -0.7),
  }
  u.mind.cornerCheck = {
    x: corner.x,
    y: corner.y,
    until: b.time + (u.trait === 'Cautious' ? 0.72 : u.trait === 'Assertive' ? 0.32 : 0.48),
    reason: 'Pie the corner before stepping out of cover.',
  }
  u.nextThink = b.time
  u.velocity.x = u.velocity.y = 0
  return true
}

export function openDoor(b: Battle, u: Unit, q: Point) {
  for (const door of b.boxes) {
    if (
      door.part !== 'door' ||
      !!door.upper !== !!u.lift ||
      intersect(u, q.x - u.x, q.y - u.y, door, 0.52) > 1
    )
      continue
    const point = { x: door.x + door.w / 2, y: door.y + door.d / 2 }
    if (b.revision >= 63 && enteringHouse(b, u, q)) {
      const hot = threatened(b, u)
      const check = u.mind.doorCheck
      if (!check || Math.hypot(check.x - point.x, check.y - point.y) > 0.8) {
        u.mind.doorCheck = {
          x: point.x,
          y: point.y,
          until: b.time + pauseFor(u, hot),
          reason: hot
            ? 'Pause at the door, pie the opening, then enter.'
            : 'Check the doorway before entering.',
        }
        u.nextThink = b.time
        u.velocity.x = u.velocity.y = 0
        return true
      }
      if (b.time < check.until) {
        u.velocity.x = u.velocity.y = 0
        return true
      }
      const mate = waitingMate(b, u, point)
      if (hot && mate && !stackedMate(b, u, point) && !check.stacked) {
        u.mind.doorCheck = {
          ...check,
          until: b.time + 0.85,
          stacked: true,
          reason: 'Hold the door until a teammate stacks on the opening.',
        }
        u.velocity.x = u.velocity.y = 0
        return true
      }
      u.mind.doorCheck = { ...check, opened: true }
      const home = houseAt(b, q) ?? houseAt(b, u.goal)
      if (home)
        u.mind.roomCheck = {
          x: home.x + home.w / 2,
          y: home.y + home.d / 2,
          until: b.time + 0.42,
          reason: 'Clear the near corner of the room before crossing it.',
        }
    }
    b.boxes.splice(b.boxes.indexOf(door), 1)
    fileBoxes(b.boxes)
    startDoor(door, b.time, u)
    b.environment!.open.push(door)
    b.environment!.changed()
    b.log(b.name(u) + ' · Opened door', 'neutral', u, 'door')
    hearDoor(b, u, door)
    return false
  }
  return false
}

// Finish the current flight even if a support failure invalidates the
// remainder of the route. No other movement can change a soldier's level.
export function climb(b: Battle, u: Unit, p: Point | undefined, dt: number) {
  if (!u.stair && p && !!p.lift !== !!u.lift) {
    const lostLeg = u.lost?.includes('leg') || u.wounds.some((w) => w.severed && w.limb?.includes('leg'))
    const blind =
      (u.eyes?.left ?? u.s.sight?.left ?? 0) >= 0.72 && (u.eyes?.right ?? u.s.sight?.right ?? 0) >= 0.72
    if (b.revision >= lastingRevision && (lostLeg || blind)) {
      u.path = []
      return false
    }
    const stair = b.paths.stairs.find((s) => inside(s.home, u) && (s.lower === p || s.upper === p))
    if (!stair) {
      u.path = []
      return true
    }
    u.stair = { from: u.lift ? stair.upper : stair.lower, to: p, progress: 0 }
    u.velocity.x = u.velocity.y = 0
  }
  const step = u.stair
  if (!step) return false
  const { from, to } = step
  const t = (step.progress = Math.min(1, step.progress + dt / 2.5))
  u.moving = true
  u.movingTime += dt
  u.x = from.x + (to.x - from.x) * t
  u.y = from.y + (to.y - from.y) * t
  u.lift = storey * (to.lift ? t : 1 - t)
  u.fatigue = Math.min(100, u.fatigue + dt * (to.lift ? 3 : 1))
  if (t === 1) {
    u.stair = undefined
    u.path = []
    b.log(b.name(u) + (u.lift ? ' · Upstairs' : ' · Ground floor'), 'neutral', u, 'floor change')
  }
  return true
}
