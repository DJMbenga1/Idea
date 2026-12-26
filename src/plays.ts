import { leaving } from './withdrawal'
import { areaLane } from './areaFire'
import { clear, distance, sight, type Point } from './arena'
import { coverAt, coverNames, protects, stops } from './cover'
import { currentContact } from './perception'
import { underFire } from './firePressure'
import { lifelike, seasoned } from './model'
import type { Battle, Unit } from './sim'

// A man acting on his leader's call. Once he has started he finishes it: he
// gets there, or something stops him for good. He does not keep changing his
// mind on the way, and he does not wander off the moment he arrives.
export function activePlay(b: Battle, u: Unit, occupied: boolean) {
  const p = u.mind.play,
    now = b.time
  if (!lifelike(b) || !p?.point || p.state === 'Dropped') return
  const mode = b.mode(u)
  if (
    mode === 'Hold' ||
    mode === 'Withdraw' ||
    (mode === 'Advance' && p.intent === 'Break') ||
    leaving(b, u) ||
    now >= p.until + (p.state === 'Started' ? 4 : 0)
  )
    return
  if (p.state === 'Arrived') return p
  if (distance(u, p.point) <= (seasoned(b) ? (p.intent === 'Flank' ? 0.5 : 0.8) : 1.5)) {
    p.state = 'Arrived'
    if (seasoned(b)) settle(b, u, p)
    return p
  }
  const fire = underFire(b, u)
  if (p.state === 'Started') {
    const met = u.mind.contacts.some((c) => c.visible && distance(u, c) < 14)
    if (
      occupied ||
      u.pinned ||
      u.woundTime >= p.startedAt! ||
      (p.intent === 'Flank' && (met || (fire && fire.at > p.startedAt!)))
    ) {
      p.state = 'Dropped'
      return
    }
    return p
  }
  // His half waits its turn, unless somebody has already gone and got there.
  if (waitsHisTurn(b, u)) return
  // Nobody gets up into a stream of bullets because somebody shouted.
  if (occupied || u.pinned || fire || now - u.lastThreat < 0.8) return
  return p
}

// The second half of a bound back stays until the first has settled.
export function waitsHisTurn(b: Battle, u: Unit) {
  const p = u.mind.play
  if (!p?.point || p.state || p.after == null || b.time >= p.after || u.woundTime > p.after - 4)
    return false
  return !u.mind.allies.some((a) =>
    b.units.some(
      (v) => v.s.id === a.id && v.mind.play?.intent === p.intent && v.mind.play.state === 'Arrived',
    ),
  )
}

// He was sent here to use the place. Get behind what there is, look, and
// give it a fair while before thinking of anything else.
function settle(b: Battle, u: Unit, p: NonNullable<Unit['mind']['play']>) {
  const m = u.mind
  const c = currentContact(u) ?? p.at
  p.called ??= p.until
  p.until = Math.max(p.until, b.time + (p.intent === 'Flank' ? 9 : 6))
  if (!c) return
  const box = coverAt(b, u, c)
  if (box) {
    u.cover = { x: u.x, y: u.y, lift: u.lift }
    m.shelter = box
    m.coverKind = coverNames[box.kind]
    m.coverGoal = u.goal
    m.settledAt = b.time
    u.leaveAt = p.until
    u.path = []
  }
  m.peekUntil = b.time + 1.7
  m.nextPeek = m.peekUntil + 0.6
}

// The pair goes round only while somebody is keeping the enemy busy.
export function baseIsFiring(b: Battle, u: Unit) {
  return b.units.some(
    (v) =>
      v !== u &&
      v.side === u.side &&
      !v.down &&
      b.time - v.lastShot < 2 &&
      v.lastShot > 0 &&
      distance(u, v) < 45,
  )
}

export function beginPlay(b: Battle, u: Unit) {
  const p = u.mind.play
  if (!p || p.state) return
  p.state = 'Started'
  p.startedAt = b.time
}

// Somewhere to stop near the place he was sent, with something solid between
// him and the enemy if there is anything.
export function stopNear(
  b: Battle,
  u: Unit,
  at: Point,
  from: Point,
  taken: Iterable<Point>,
  use = 'Break',
) {
  const picky = seasoned(b)
  const free = (p: Point) => [...taken].every((q) => distance(p, q) > 1.7)
  let best: Point | undefined,
    cost = picky ? (use === 'Break' ? 8 : 9) : 5
  for (const box of b.boxes) {
    if (box.upper || box.part === 'deck' || box.part === 'lintel' || box.part === 'door') continue
    for (const p of stops(u, box, from, 24)) {
      const away = distance(p, at)
      if (away >= (picky && use === 'Flank' ? 6 : cost)) continue
      // Somewhere to shoot from is worth a few more steps.
      const blind = picky && use === 'Flank' && !sight(b.boxes, b.terrain, p, from, 1.64, 1.2)
      const d = away + (blind ? 4 : 0)
      if (d >= cost || !b.bounds.contains(p) || !free(p) || !clear(b.boxes, p, p, 0, 0.45)) continue
      if (!protects(b, box, p, from)) continue
      // Falling back has to put some ground between them.
      if (picky && use === 'Break' && distance(p, from) < distance(u, from) + 2.5) continue
      cost = d
      best = p
    }
  }
  if (best) return best
  return b.bounds.contains(at) && free(at) && clear(b.boxes, at, at, 0, 0.45) ? at : undefined
}

// The men who stay behind are the other half of a flank. They put a few
// rounds where the leader pointed, in turn, so the pair can get up and go.
export function baseFire(b: Battle, u: Unit) {
  const p = u.mind.play
  if (
    !seasoned(b) ||
    !p?.aim ||
    p.point ||
    p.intent !== 'Flank' ||
    b.time >= p.until ||
    u.suppression ||
    u.moving ||
    u.pinned ||
    u.reload ||
    u.jam ||
    u.mag < 8 ||
    u.cool > 0 ||
    u.stress > 45 ||
    b.time < u.duckUntil ||
    (p.bursts ?? 0) >= 3 ||
    distance(u, p.aim) < 12
  )
    return
  const recent = b.units.some(
    (v) =>
      v !== u &&
      v.side === u.side &&
      !v.down &&
      v.lastShot > 0 &&
      b.time - v.lastShot < 1.1 &&
      distance(u, v) < 30,
  )
  if (recent) return
  const at = { ...p.aim, height: 1.15 }
  if (!areaLane(b, u, at)) {
    // Bring the rifle up over whatever he is lying behind. Somebody has to.
    if (!underFire(b, u) && b.time - u.lastThreat > 1.5 && sight(b.boxes, b.terrain, u, at, 1.5, 1.2))
      u.mind.raisedUntil = Math.max(u.mind.raisedUntil, b.time + 0.8)
    return
  }
  p.bursts = (p.bursts ?? 0) + 1
  u.suppression = { ...at, until: b.time + 2.5, remaining: 3, agreed: true }
}
