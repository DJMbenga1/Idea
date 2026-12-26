import { leaving } from './withdrawal'
import { clear, distance, sight, type Box, type Point } from './arena'
import { protects } from './cover'
import { underFire } from './firePressure'
import { lifelike, seasoned } from './model'
import { blockedPoint, currentContact, experience, note, tag, type Contact } from './perception'
import { reaction } from './psychology'
import type { Battle, Unit } from './sim'

// Keep the protected stop as the movement goal. Only the temporary firing
// position changes, and a side step uses the same feet and collision as a bound.
export type FiringPeek = {
  box: Box
  home: Point
  edge?: Point
  focus: number
  since: number
  until: number
  extended?: boolean
  // When he turned to a second man from the same position.
  switched?: number
  back?: number
  // Only a look: nobody has been seen, he wants to know what is out there.
  look?: boolean
  shots: number
  reason: string
}

function lane(b: Battle, u: Unit, p: Point, c: Contact) {
  return (
    sight(b.boxes, b.terrain, p, c, 1.64, 1.4) &&
    sight(b.boxes, b.terrain, p, c, 1.39, 1.08) &&
    !blockedPoint(b, u, c, 1.08, p)
  )
}

// Test the two ends of the occupied face against a remembered position,
// never against the hidden opponent. No pathfinding around another obstacle.
function edgeOfCover(b: Battle, u: Unit, box: Box, c: Contact, reach: number) {
  if (u.lift || box.kind === 'tree') return
  const ends: Point[] = []
  if (u.x < box.x || u.x > box.x + box.w)
    for (const y of [box.y - 0.56, box.y + box.d + 0.56]) ends.push({ x: u.x, y })
  if (u.y < box.y || u.y > box.y + box.d)
    for (const x of [box.x - 0.56, box.x + box.w + 0.56]) ends.push({ x, y: u.y })
  const ordered = ends.sort((a, d) => distance(u, a) - distance(u, d))
  // After a near miss, try the other end of the same obstacle.
  if (b.revision >= 63 && b.time - u.lastThreat < 3.2) ordered.reverse()
  return ordered.find(
    (p) =>
      distance(u, p) <= reach &&
      b.bounds.contains(p) &&
      (!u.mind.holdPoint || distance(p, u.mind.holdPoint) <= 5) &&
      clear(b.boxes, u, p, 0, 0.42) &&
      lane(b, u, p, c) &&
      !b.units.some(
        (v) =>
          v !== u &&
          v.side === u.side &&
          !v.down &&
          !v.reserve &&
          (distance(p, v) < 1.35 || (v.cover && distance(p, v.cover) < 1.35)),
      ) &&
      !u.mind.contacts.some(
        (other) =>
          other !== c &&
          (other.visible || b.time - other.at < 1.5) &&
          sight(b.boxes, b.terrain, p, other, 1.45, 1.4),
      ),
  )
}

// He wants to see the ground on that side, not the very spot the noise came
// from. The nearest corner that opens a few more metres of it will do.
function lookingEdge(b: Battle, u: Unit, box: Box, c: Contact) {
  if (u.lift || box.kind === 'tree') return
  const ends: Point[] = []
  if (u.x < box.x || u.x > box.x + box.w)
    for (const y of [box.y - 0.56, box.y + box.d + 0.56]) ends.push({ x: u.x, y })
  if (u.y < box.y || u.y > box.y + box.d)
    for (const x of [box.x - 0.56, box.x + box.w + 0.56]) ends.push({ x, y: u.y })
  return ends
    .sort((a, d) => distance(u, a) - distance(u, d))
    .find((p) => {
      if (distance(u, p) > 3 || !b.bounds.contains(p) || !clear(b.boxes, u, p, 0, 0.42)) return false
      if (u.mind.holdPoint && distance(p, u.mind.holdPoint) > 5) return false
      const taken = b.units.some(
        (v) =>
          v !== u &&
          v.side === u.side &&
          !v.down &&
          !v.reserve &&
          (distance(p, v) < 1.35 ||
            (!!v.mind.firingPeek?.edge && distance(p, v.mind.firingPeek.edge) < 1.6)),
      )
      if (taken) return false
      const d = distance(p, c),
        r = Math.min(9, d * 0.6)
      const far = { x: p.x + ((c.x - p.x) * r) / d, y: p.y + ((c.y - p.y) * r) / d }
      return sight(b.boxes, b.terrain, p, far, 1.6, 1.2) && !sight(b.boxes, b.terrain, u, far, 1.6, 1.2)
    })
}

function peekRoll(b: Battle, u: Unit, salt: number) {
  return (
    ((Math.imul(b.plan.mission.seed ^ u.s.id, 0x9e3779b1) ^
      Math.imul((u.mind.peeks + 1) * 17 + salt, 0x85ebca6b)) >>>
      0) /
    4294967296
  )
}

export function cancelPeek(u: Unit) {
  if (!u.mind.firingPeek) return
  u.mind.firingPeek = undefined
  u.mind.peekUntil = 0
}

export function updatePeek(b: Battle, u: Unit) {
  const m = u.mind,
    t = m.team,
    now = b.time,
    box = m.shelter,
    home = u.cover
  const c = currentContact(u),
    old = m.firingPeek,
    fire = underFire(b, u)
  const cautious = u.trait === 'Cautious',
    bold = u.trait === 'Assertive'
  const helping = t.covering != null || t.requests.length > 0 || !!t.returnTo
  const protective = u.trait === 'Protective' && helping
  const green = 1 - experience(u)
  cancelPeek(u)
  if (
    !box ||
    !home ||
    !b.boxes.includes(box) ||
    u.drag ||
    u.aid ||
    u.breach ||
    u.stair ||
    u.human.rally ||
    u.human.response?.kind === 'Frozen' ||
    u.post ||
    u.convoyIndex != null ||
    m.refuge ||
    u.reload ||
    u.jam ||
    !u.mag ||
    t.support != null ||
    u.panickedUntil > now ||
    b.mode(u) === 'Withdraw' ||
    leaving(b, u) ||
    (m.coverGoal && m.coverGoal !== u.goal) ||
    (fire && !protects(b, box, home, fire.bearing))
  )
    return

  const danger =
    u.pinned ||
    u.human.fear > 45 ||
    u.human.shock > 25 ||
    u.human.exhaustion > 60 ||
    now < u.duckUntil ||
    now - u.lastThreat < 0.72 ||
    now - u.woundTime < 1.25 ||
    (fire && now < fire.lowUntil) ||
    u.stress > (cautious ? 23 : 32)
  if (old && old.home === home && old.box === box) {
    const away = distance(u, home) >= 0.2
    const call = t.covering == null ? undefined : b.signals[t.covering]
    const supporting =
      call?.fire &&
      call.task === 'Move' &&
      now < call.until &&
      call.fire.rounds < call.fire.budget &&
      u.mag > 2 &&
      u.heat < 0.87
    // Hold through the radio round trip. A reply, not the mover's hidden
    // progress, tells the guard to keep this lane open for another burst.
    if (
      supporting &&
      call &&
      old.back == null &&
      c &&
      (c.visible || (c.source === 'Sight' && now - c.at < 1.5))
    ) {
      const acknowledged = call.recipients[0].replyAt != null || call.recipients[0].readyAt != null
      const hold = acknowledged ? (protective ? 3.85 : cautious ? 2.45 : bold ? 3.5 : 3.05) : 1.55
      old.until = Math.max(old.until, Math.min(call.until, call.sent + hold))
    }
    const fired = u.shots > old.shots
    if (lifelike(b) && old.back == null && !danger && !fire && c?.visible && c.number !== old.focus) {
      // Already up with the rifle ready and somebody else appears. Take him
      // if the lane is clear, or see that it is hopeless and go down.
      if (
        !old.switched &&
        !fired &&
        distance(u, c) >= 8 &&
        c.cue !== 'Firing this way' &&
        !(cautious && m.contacts.filter((k) => k.visible).length > 1) &&
        lane(b, u, u, c)
      ) {
        old.focus = c.number
        old.switched = now
        old.until = Math.max(old.until, now + reaction(u) + Math.max(1.4, m.aimTime || 0) + 0.3)
      } else if (!old.switched && distance(u, c) >= 8 && !u.burst) {
        old.focus = c.number
        old.switched = now
        old.until = now + 0.4
      }
    }
    // Give an almost settled aim one short extension, never a new cycle of
    // reaction and aim. The usual exposure and safety checks still apply.
    if (
      !old.extended &&
      old.back == null &&
      now >= old.until &&
      c?.visible &&
      !fired &&
      u.state === 'Aiming' &&
      u.aimed > 0 &&
      m.aimTime - u.aimed < 0.35 &&
      u.cool <= 0
    ) {
      old.until = now + (cautious ? 0.25 : 0.52)
      old.extended = true
    }
    if (
      old.back == null &&
      (danger ||
        (old.edge && fire) ||
        now >= old.until ||
        !c ||
        (c.number !== old.focus && (!old.look || c.visible)) ||
        distance(u, c) < 8 ||
        (fired && !u.burst && !supporting && !t.requests.length) ||
        (old.edge && !clear(b.boxes, u, old.edge, 0, 0.39)))
    ) {
      old.back = now
      old.reason = danger
        ? 'Incoming fire. Get behind cover.'
        : fired
          ? 'Burst finished. Get below the firing line.'
          : 'No clear shot. Break sight and reassess.'
      m.raisedUntil = u.burst = u.aimed = m.carryAim = 0
      u.suppression = undefined
      m.nextPeek =
        now +
        (cautious ? 1.5 : bold ? 0.64 : 1) +
        green * 0.4 +
        (b.revision >= 63
          ? peekRoll(b, u, 3) * (seasoned(b) ? 1.8 : 0.45) + (u.human.fear > 40 ? 0.25 : 0)
          : 0)
      note(b, u, 'Action', 'Ducking back', old.reason)
    }
    if (old.back != null) {
      if ((!away && now >= m.nextPeek) || now - old.back > 2.5) return
    } else m.peekUntil = old.until
    u.leaveAt = Math.max(u.leaveAt, now + 0.55)
    if (old.back == null || m.nextPeek > now)
      u.nextThink = Math.min(u.nextThink, old.back == null ? old.until : m.nextPeek)
    return (m.firingPeek = old)
  }

  // He is safe behind it and can see nothing. After a while he wants to know,
  // and goes to the corner for a look round it.
  const look =
    seasoned(b) &&
    !!c &&
    !c.visible &&
    !fire &&
    !helping &&
    c.cue !== 'Fallen' &&
    now - c.at < 12 &&
    now - u.lastThreat > (cautious ? 7 : bold ? 3 : 5) &&
    m.settledAt >= 0 &&
    now - m.settledAt > (cautious ? 3 : bold ? 1 : 1.8) + 1.5 * peekRoll(b, u, 9) &&
    now > m.nextLook &&
    !sight(b.boxes, b.terrain, u, c, 1.64, 1.3)
  if (
    !c ||
    danger ||
    u.stunnedUntil > now ||
    (u.cool > 0.6 && !helping) ||
    u.moving ||
    u.burst ||
    u.suppression ||
    u.heat > 0.87 ||
    now < m.nextPeek ||
    (m.duckBack && now < m.duckBack.until) ||
    distance(u, home) >= 0.2 ||
    distance(u, c) < 9 ||
    (now - c.at > 4.5 && !look) ||
    (m.blockedStop?.number === c.number && now < m.blockedStop.until) ||
    (!c.visible && c.source !== 'Sight' && !helping && !look) ||
    !protects(b, box, home, c)
  )
    return
  if (m.settledAt < 0) m.settledAt = now
  const delay =
    (cautious ? 0.42 : protective ? 0.08 : bold ? 0.12 : 0.24) + green * 0.24 + u.stress * 0.006
  if (now - m.settledAt < delay) return
  if (b.revision >= 63 && u.human.fear > 46 && !helping && peekRoll(b, u, 4) < 0.14) {
    m.nextPeek = now + 0.45 + peekRoll(b, u, 5) * 0.4
    return
  }
  const over = lane(b, u, u, c)
  // A clear shot from a crouch doesn't require rising to full height.
  if (over && sight(b.boxes, b.terrain, u, c, 0.97, 1.08)) return
  let edge: Point | undefined
  if (!over) {
    if (
      fire ||
      now - u.lastThreat < 2.3 ||
      t.covering != null ||
      (c.source !== 'Sight' && !look) ||
      sight(b.boxes, b.terrain, u, c, 1.39, 1.08)
    )
      return
    const reach = (bold || protective ? 1.6 : cautious ? 0.96 : 1.3) - green * 0.18
    edge = look ? lookingEdge(b, u, box, c) : edgeOfCover(b, u, box, c, reach)
    if (!edge) return
    if (look) m.nextLook = now + 12 + 8 * peekRoll(b, u, 10)
  }
  const base =
    (cautious
      ? 1.9
      : bold
        ? 2.7
        : u.trait === 'Watchful'
          ? 2.55
          : u.trait === 'Methodical'
            ? 2.45
            : 2.2) +
    (protective ? 0.65 : helping ? 0.3 : 0) +
    (edge ? distance(u, edge) / 1.8 : 0)
  const duration =
    b.revision >= 63
      ? Math.max(
          0.9,
          base *
            (0.9 + peekRoll(b, u, 6) * 0.18) *
            (u.human.fear > 40 ? 0.9 : 1) *
            (b.time - u.lastThreat < 2.2 ? 0.88 : 1) *
            (u.mag <= 4 ? 0.92 : 1),
        )
      : base
  const reason =
    (edge ? 'Check the near corner' : 'Rise above the ' + m.coverKind) +
    ' for ' +
    tag(c) +
    (look
      ? ' and see whether they are still there.'
      : helping
        ? ' to cover a teammate.'
        : ' and return fire if clear.')
  m.peeks++
  m.peekUntil = now + duration
  u.leaveAt = Math.max(u.leaveAt, m.peekUntil + 0.5)
  note(b, u, 'Action', edge ? 'Looking around cover' : 'Looking over cover', reason)
  return (m.firingPeek = {
    home,
    box,
    edge,
    look: !!edge && look,
    focus: c.number,
    since: now,
    until: m.peekUntil,
    shots: u.shots,
    reason,
  })
}
