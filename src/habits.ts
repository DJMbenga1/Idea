import { startLine } from './startline'
import { leaving } from './withdrawal'
import { clear, distance, radius, sight, type Point } from './arena'
import { holdingDrill } from './buildings'
import { knownDown } from './cooperation'
import { takingRefuge } from './human'
import { roll } from './instinct'
import { lifelike, seasoned } from './model'
import { currentContact, type Contact } from './perception'
import { experience } from './psychology'
import { inObjective, shortOfTime } from './routeBattle'
import type { Battle, Unit } from './sim'

// How long a man stays with something: a hiding place, a rest, a kneel, a
// worry. Every latch here has a way in, a way out and a longest stay, so
// nobody flickers between two plans and nobody waits forever.

const partnerOf = (b: Battle, u: Unit) =>
  b.units.find((v) => v !== u && v.side === u.side && !v.down && !v.reserve && v.slot === (u.slot ^ 1))

// The enemy has just gone out of sight. Stay put and watch the place for a
// few seconds instead of walking out after him.
export function lingers(
  b: Battle,
  u: Unit,
  contact: Contact | undefined,
  hurry: boolean,
  // In a hurry, but not so short of time that he cannot take a look first.
  breath = false,
) {
  const m = u.mind,
    now = b.time
  if (!lifelike(b)) return false
  if (
    !contact ||
    contact.visible ||
    contact.cue === 'Fallen' ||
    (hurry && !breath) ||
    m.team.support != null ||
    leaving(b, u) ||
    !u.cover ||
    !m.shelter ||
    m.coverKind === 'clear lane' ||
    m.settledAt < 0 ||
    distance(u, u.cover) >= 0.2
  )
    return false
  const shotAt = now - u.lastThreat < 10
  const patience =
    (u.trait === 'Assertive' ? 4 : u.trait === 'Cautious' || u.trait === 'Watchful' ? 9 : 6.5) *
      (0.8 + 0.45 * roll(b, u, m.settledAt * 40)) *
      (b.mode(u) === 'Advance' ? 0.6 : 1) +
    (shotAt ? 3 : 0)
  const settled = now - m.settledAt
  if (hurry)
    return (
      contact.source === 'Sight' &&
      now - contact.at < 6 &&
      settled < 2.4 + 1.6 * roll(b, u, m.settledAt * 40 + 1)
    )
  if (settled >= patience * 1.8) return false
  const sure = contact.source === 'Sight' || shotAt
  return settled < 3 || now - contact.at < patience * (sure ? 1 : 0.55)
}

// A noise alone never sends him back the way he came. He stops, gets down on
// a knee and looks.
export function stepsBack(b: Battle, u: Unit, contact: Contact | undefined, p: Point) {
  if (!lifelike(b) || !contact) return false
  if (u.mind.alone && !u.mind.pressOn) return distance(p, contact) < distance(u, contact) - 1
  return (
    contact.source !== 'Sight' &&
    b.time - u.lastThreat > 4 &&
    (distance(p, u.goal) > distance(u, u.goal) + 1.5 || beenThere(b, u, p))
  )
}

// He judged this same report from cover a moment ago and chose to go. The
// report alone is no reason to turn around again.
export function alreadyWeighed(b: Battle, u: Unit, contact: Contact) {
  const left = u.mind.leftCover
  if (!lifelike(b) || !left || contact.source === 'Sight') return false
  // The next noise from the same quarter gets a new number, not a new answer.
  const turned = Math.atan2(contact.y - u.y, contact.x - u.x) - Math.atan2(left.y - u.y, left.x - u.x)
  return (
    b.time - left.at < 12 &&
    (left.number === contact.number || distance(left, contact) < 10 || Math.cos(turned) > 0.88)
  )
}

export function rememberStop(b: Battle, u: Unit) {
  const list = u.mind.stops
  if (!lifelike(b) || !u.cover) return
  if (list[0] && distance(list[0], u.cover) < 0.5) list[0].at = b.time
  else list.unshift({ x: u.cover.x, y: u.cover.y, at: b.time, goal: u.goal })
  if (list.length > 4) list.pop()
}

export const beenThere = (b: Battle, u: Unit, p: Point) =>
  u.mind.stops.some((s) => s.goal === u.goal && b.time - s.at < 30 && distance(s, p) < 2.5)

// The longer he lies in the open under fire, the farther he will crawl to
// get out of it.
export function desperation(b: Battle, u: Unit) {
  const since = u.mind.lowSince
  if (!lifelike(b) || since == null) return 0
  const nerve = u.trait === 'Assertive' ? 1.9 : u.trait === 'Cautious' ? 1.1 : 1.4
  return Math.max(0, b.time - since - 1.2) * nerve
}

// A quick look before a short hidden step, a proper one before open ground.
// One of a pair keeps still while the other crosses.
export function pauseBeforeLeg(b: Battle, u: Unit, normal: number, hurry: boolean) {
  const m = u.mind
  if (hurry || m.settledAt < 0) return normal
  if (m.legFrom !== m.settledAt) {
    m.legFrom = m.settledAt
    const next = b.paths.find(u, u.goal)[0] ?? u.goal
    const length = Math.max(0.1, distance(u, next))
    const axis = { x: b.center.x + (u.side ? -18 : 18), y: b.center.y }
    let open = 0
    for (const d of [2, 4, 6, 8, 10]) {
      const t = Math.min(1, d / length)
      const p = { x: u.x + (next.x - u.x) * t, y: u.y + (next.y - u.y) * t }
      if (sight(b.boxes, b.terrain, p, axis, 1.45, 1.3)) open += 2
    }
    m.legOpen = open
  }
  const pause = m.legOpen >= 8 ? normal * 1.9 + 0.8 : m.legOpen >= 4 ? normal : Math.min(normal, 0.8)
  return pause * (0.6 + 1.1 * roll(b, u, m.settledAt * 40 + 3))
}

export function waitsForPartner(b: Battle, u: Unit, hurry: boolean) {
  const m = u.mind
  if (hurry || m.legOpen < 8 || m.settledAt < 0 || b.time - m.settledAt > 6) return false
  const mate = partnerOf(b, u)
  return !!mate && mate.moving && distance(u, mate) < 16 && m.allies.some((a) => a.id === mate.s.id)
}

// Too tired or frightened to go on. Easy to tip into, slow to come out of.
export function spent(b: Battle, u: Unit) {
  const m = u.mind,
    h = u.human,
    now = b.time
  if (b.mode(u) === 'Hold') {
    m.spentSince = undefined
    return false
  }
  if (m.spentSince == null) {
    const pressed = now - u.lastThreat < 6 || m.contacts.length > 0
    if ((u.fatigue > tiredAt(b, u, 80, 56) && pressed) || h.fear > 48 || h.exhaustion > 55)
      m.spentSince = now
  } else if (
    now - m.spentSince > 4 &&
    u.fatigue < tiredAt(b, u, 62, 38) &&
    h.fear < Math.max(36, (h.dread ?? 0) + 3) &&
    h.exhaustion < 50
  )
    m.spentSince = undefined
  return m.spentSince != null
}

// Somebody he follows is going, or he has lain there long enough. A call
// carries him for a few seconds and then has to be made again.
export function urged(b: Battle, u: Unit) {
  const m = u.mind,
    now = b.time
  if (now < m.urgedUntil) return true
  if (m.spentSince == null || now < m.urgeAgain) return false
  const caller = b.units.some(
    (v) =>
      v !== u &&
      v.side === u.side &&
      !v.down &&
      !v.reserve &&
      v.moving &&
      v.advancing &&
      distance(u, v) < 8 &&
      (v.s.id === u.squad.commander || v.slot === (u.slot ^ 1)),
  )
  if (!caller && now - m.spentSince < 20) return false
  m.urgedUntil = now + 7
  m.urgeAgain = now + 20
  return true
}

// The effort model was made lighter and these limits were not, so nobody was
// ever out of breath. Each man has his own limit now.
export const tiredAt = (b: Battle, u: Unit, old: number, limit: number) =>
  seasoned(b) ? limit + (u.s.stats.Fitness - 12) : old
export function winded(b: Battle, u: Unit, busy: boolean) {
  const m = u.mind
  if (m.windedSince == null) {
    if (u.fatigue > tiredAt(b, u, 85, 50)) m.windedSince = b.time
  } else if (u.fatigue < tiredAt(b, u, 62, 32)) m.windedSince = undefined
  return m.windedSince != null && !busy && !u.target
}

// Kneel and watch for a proper while, then catch up properly. A mate
// stopping for a step no longer ends the watch.
export function keepsOverwatch(b: Battle, u: Unit, wants: boolean, able: boolean, mates: Unit[]) {
  const m = u.mind,
    now = b.time
  const stop = () => {
    if (m.overwatch) m.leftOverwatch = { x: u.x, y: u.y, at: now }
    m.overwatch = undefined
    return false
  }
  if (!able || (!mates.length && !(m.overwatch && now - m.overwatch.at < 4))) return stop()
  if (!mates.length) return true
  const lead = distance(u, b.center) - Math.min(...mates.map((v) => distance(v, b.center)))
  const hurry =
    b.progress[1 - u.side] >= 2 || b.duration - now < 20 || b.mode(u) !== 'Balanced' || shortOfTime(b, u)
  // The watch exists to let the others get ahead. Leave it when they are
  // well ahead, not as soon as they start.
  if (lead >= (m.overwatch ? 14 : 5) || hurry) return stop()
  if (m.overwatch) {
    const age = now - m.overwatch.at
    if (age < 4 || (age < 12 && mates.some((v) => v.moving || now - v.mind.movedAt < 2))) return true
    return stop()
  }
  const left = m.leftOverwatch
  if (!wants || (left && distance(u, left) < 8 && now - left.at < 15)) return false
  m.overwatch = { at: now }
  return true
}

// Nothing to do and nowhere to go: a soldier gets down on one knee. Every
// so often somebody stands up for a look over the grass.
export function kneels(b: Battle, u: Unit) {
  const m = u.mind,
    now = b.time
  if (!m.still || distance(u, m.still) > 0.4) m.still = { x: u.x, y: u.y, at: now }
  if (
    now - m.still.at < 1.2 ||
    u.target ||
    u.moving ||
    u.advancing ||
    u.stair ||
    u.lift ||
    u.aid ||
    u.drag ||
    u.breach ||
    u.human.rally ||
    m.firingPeek ||
    m.raisedUntil > now ||
    m.peekUntil > now ||
    (u.cover && distance(u, u.cover) >= 0.2) ||
    (m.perimeter && distance(u, m.perimeter.stop) > 0.2) ||
    takingRefuge(u) ||
    holdingDrill(b, u)
  )
    return false
  if (seasoned(b)) return onKnee(b, u)
  if ((now + u.s.id * 3.7) % 19 < 2.5 && now - u.lastThreat > 10) return false
  const ahead = m.perimeter?.point ?? { x: u.x + (u.side ? -14 : 14), y: u.y }
  return sight(b.boxes, b.terrain, u, ahead, 1.15, 1.3)
}

// Each man gets up and sits back in his own time. Two heads up side by side
// is one too many, so he waits for the other to come down.
function onKnee(b: Battle, u: Unit) {
  const m = u.mind,
    now = b.time
  const quiet = now - u.lastThreat > 10
  if (!m.rise || now > m.rise.until) {
    const count = (m.rise?.count ?? 0) + 1
    const from = now + 9 + 26 * roll(b, u, 5000 + count)
    m.rise = { from, until: from + 1.6 + 5 * roll(b, u, 6000 + count), count }
  }
  if (now >= m.rise.from && quiet) {
    const other = b.units.some(
      (v) =>
        v !== u &&
        v.side === u.side &&
        !v.down &&
        !v.moving &&
        v.stance === 'Standing' &&
        distance(u, v) < 10 &&
        m.allies.some((a) => a.id === v.s.id),
    )
    if (u.stance === 'Standing' || !other) return false
  }
  const ahead = m.perimeter?.point ?? { x: u.x + (u.side ? -14 : 14), y: u.y }
  if (sight(b.boxes, b.terrain, u, ahead, 1.15, 1.3)) return true
  if (m.perimeter || m.overwatch) return false
  // From down there he sees nothing. He still does not stand for ever.
  if (!m.rest || now > m.rest.until) {
    const count = (m.rest?.count ?? 0) + 1
    const from = now + (u.stance === 'Standing' ? 10 : 4) + 22 * roll(b, u, 8000 + count)
    m.rest = { from, until: from + 6 + 12 * roll(b, u, 9000 + count), count }
  }
  return now >= m.rest.from && quiet
}

export const gravity = (u: Unit) =>
  u.wounds.reduce((worst, w) => (w.blunt ? worst : Math.max(worst, w.severity)), 0)

// A badly hurt man lets the others go first. When nobody is any better off
// and it has been quiet for a while, he goes himself.
export function staysBack(b: Battle, u: Unit) {
  if (gravity(u) < 0.3) return false
  if (u.mind.pressOn) return false
  return (
    b.time - Math.max(u.lastThreat, u.woundTime) < 25 ||
    b.units.some((v) => v !== u && v.side === u.side && !v.down && !v.reserve && gravity(v) < 0.3)
  )
}

// He believes he is the only one left: he has seen or been told of losses,
// nobody has been near him for a while and nobody answers.
export function alone(b: Battle, u: Unit) {
  const m = u.mind
  if (m.allies.length) {
    m.companyAt = b.time
    return false
  }
  const mates = b.units.filter((v) => v !== u && v.side === u.side && !v.evacuatedAt)
  const unsure = mates.filter((v) => !knownDown(u, v.s.id))
  if (
    !mates.length ||
    unsure.length === mates.length ||
    // Reserves on their way, or people he came to fetch, are company.
    mates.some((v) => v.reserve || (v.convoyIndex != null && !v.dead)) ||
    !(currentContact(u) || (u.lastThreat > 0 && b.time - u.lastThreat < 20))
  )
    return false
  if (!unsure.length) return true
  if (b.time - m.companyAt < 8) return false
  // He tries to raise the rest. Anyone alive with a working set answers.
  const silent = (v: Unit) => v.s.equipment?.radio === false || b.plan.radio?.[u.side] === 'Silent'
  return silent(u) || unsure.every((v) => v.down || silent(v) || distance(u, v) > 60)
}

// Close the gap before going in. The man in front waits, the man behind
// hurries. Neither does so for long.
export function gathering(b: Battle, u: Unit, quiet: boolean) {
  const m = u.mind,
    now = b.time
  const line = quiet ? startLine(b, u) : undefined
  if (line) return { kind: 'Wait for the others' as const, mate: line, point: undefined }
  if (
    !lifelike(b) ||
    !quiet ||
    b.mode(u) === 'Hold' ||
    now > 70 ||
    b.leg > 0 ||
    b.progress[0] > 0 ||
    b.progress[1] > 0 ||
    b.plan.elimination ||
    b.plan.mission.rescue ||
    u.convoyIndex != null ||
    b.plan.triageDrill ||
    b.war?.closing ||
    shortOfTime(b, u) ||
    (b.war && b.war.phases.length > 1) ||
    u.post ||
    u.lift ||
    m.gathered > 20 ||
    m.stand
  )
    return
  let mate: Unit | undefined,
    gap = Infinity
  for (const v of b.units) {
    if (v === u || v.side !== u.side || v.reserve || v.convoyIndex != null || knownDown(u, v.s.id))
      continue
    // Nobody waits for a man who was told to stay where he is.
    if (seasoned(b) && (v.mind.stand || (v.mind.errand && v.mind.errand.kind !== 'Flank'))) continue
    const d = distance(u, v)
    if (d < gap) {
      gap = d
      mate = v
    }
  }
  // Once he has set out after the others he goes until he is with them.
  const after = seasoned(b) && u.mind.options[0]?.title === 'Close up'
  if (!mate || gap < (after ? 9 : 14) || gap > 60) return
  const range = distance(u, b.center)
  if (range > distance(mate, b.center)) {
    if (!m.rejoin || distance(m.rejoin, mate) > 4) {
      const p = { x: mate.x, y: mate.y }
      if (!clear(b.boxes, p, p, 0, 0.42)) return
      m.rejoin = p
    }
    return { kind: 'Close up' as const, mate, point: m.rejoin }
  }
  if (range > 42) return
  return { kind: 'Wait for the others' as const, mate }
}

// They are in the zone, it is quiet, and still nobody calls it secure. So
// somebody is hiding here. One man goes to look behind each wall while the
// rest keep watching.
export function searches(b: Battle, u: Unit, quiet: boolean) {
  const m = u.mind,
    now = b.time
  const since = b.war?.contestedSince
  const stop = () => (m.search = undefined)
  if (
    !lifelike(b) ||
    since == null ||
    !quiet ||
    u.reserve ||
    u.post ||
    u.lift ||
    u.stair ||
    b.war!.closing ||
    b.mode(u) === 'Hold' ||
    u.fatigue > tiredAt(b, u, 85, 62) ||
    now - u.lastThreat < 6 ||
    now - since < 10 + 6 * roll(b, u, since * 20) ||
    !inObjective(b, u) ||
    (!m.search && b.units.some((v) => v !== u && v.side === u.side && !v.down && v.mind.search))
  )
    return stop()
  // Ground he can see from where he stands needs no visit.
  m.searched = m.searched.filter((p) => now - p.at < 45)
  const seen = (p: Point) => distance(u, p) < 1 || sight(b.boxes, b.terrain, u, p, 1.6, 0.9)
  const done = (p: Point) => m.searched.some((q) => distance(p, q) < 1.6)
  if (m.search) {
    if (!seen(m.search) && now - m.search.since < 9) return m.search
    m.searched.push({ x: m.search.x, y: m.search.y, at: now })
  }
  let best: Point | undefined,
    least = Infinity
  for (let ring = 2; ring < radius; ring += 2)
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6
      const p = { x: b.center.x + Math.cos(angle) * ring, y: b.center.y + Math.sin(angle) * ring }
      if (seen(p) || done(p) || !b.bounds.contains(p) || !clear(b.boxes, p, p, 0, 0.42)) continue
      if (!inObjective(b, p)) continue
      const path = b.paths.find(u, p)
      if (!path.length) continue
      let length = 0,
        from: Point = u
      for (const step of path) {
        length += distance(from, step)
        from = step
      }
      if (length < least && length < 30) {
        least = length
        best = p
      }
    }
  return best ? (m.search = { ...best, since: now }) : stop()
}

// One round past the ear is remembered longer than it is heard.
export function unsettle(b: Battle, u: Unit) {
  if (!lifelike(b)) return
  const left = Math.max(0, u.mind.wary - b.time)
  u.mind.wary = b.time + Math.min(14, Math.max(left, 6.5 - 3.5 * experience(u)) + 1.2)
}
