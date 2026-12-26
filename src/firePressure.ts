import { leaving } from './withdrawal'
import { roll } from './instinct'
import { altitude, clear, distance, type Box, type Point } from './arena'
import { clamp, lifelike } from './model'
import { experience, reaction } from './psychology'
import type { Battle, Round, Unit } from './sim'

// Directional evidence for choosing shelter only. No identity, range, or
// live target is added to the soldier's contact list by a wall strike.
export type FirePressure = {
  bearing: Point
  source: 'Cover hit' | 'Incoming fire' | 'Observed fire'
  at: number
  lowUntil: number
  until: number
  exposedLimit: number
  decided?: number
}

export function underFire(b: Battle, u: Unit) {
  const fire = u.mind.firePressure
  if (
    fire &&
    b.time < fire.until &&
    !u.aid &&
    !u.drag &&
    !u.stair &&
    !u.breach &&
    u.convoyIndex == null &&
    b.mode(u) !== 'Withdraw' &&
    !leaving(b, u)
  )
    return fire
}

export function takeFire(b: Battle, u: Unit, angle: number, source: FirePressure['source']) {
  const m = u.mind,
    now = b.time,
    last = m.firePressure
  const novice = 1 - experience(u)
  const careful = u.trait === 'Cautious' ? 0.5 : u.trait === 'Assertive' ? -0.35 : 0
  const repeated = last && now - last.at < 1.6
  const delay =
    2.3 +
    novice * 1.6 +
    careful +
    (14 - u.s.stats.Composure) * 0.035 +
    Math.min(0.55, u.stress * 0.01) +
    (repeated ? 0.45 : 0)
  // The incoming trajectory gives a rough bearing, even if nobody saw a shooter.
  const sector = (Math.round((angle * 8) / Math.PI) * Math.PI) / 8
  const bearing = { x: u.x - 24 * Math.cos(sector), y: u.y - 24 * Math.sin(sector), lift: u.lift }
  m.firePressure = {
    bearing,
    source,
    at: now,
    lowUntil:
      now +
      (source === 'Observed fire' ? 0.35 : 0.75) +
      novice * 0.85 +
      careful * 0.5 +
      (repeated ? 0.35 : 0),
    until: now + (source === 'Observed fire' ? delay * 0.75 : delay),
    exposedLimit: 6.5 - novice * 2.5 - careful,
    decided: last && now < last.until ? last.decided : undefined,
  }
  // Reassess on the first shot and when the sector changes. Repeated hits
  // extend the wait without constantly restarting a short scramble.
  if (lifelike(b)) {
    if (source !== 'Observed fire') {
      const lane = m.lanes.find((l) => distance(l, bearing) < 10)
      if (lane) Object.assign(lane, bearing, { at: now })
      else m.lanes.unshift({ ...bearing, at: now })
      if (m.lanes.length > 2) m.lanes.pop()
    }
    // The first round out of nowhere takes a moment to understand. A second
    // one does not, and neither does a round on a wall he is already behind.
    if ((!last || now - last.at > 4) && !(u.cover && distance(u, u.cover) < 0.2)) {
      const slow = 0.16 + reaction(u) * 0.3 + novice * 0.6 * roll(b, u, b.tick)
      m.startleUntil = now + (source === 'Observed fire' ? Math.max(0.2, slow * 0.8) : slow)
    } else if (last && now - last.at > 0.02) m.startleUntil = Math.min(m.startleUntil, now + 0.05)
  }
  if (source !== 'Observed fire') u.nextThink = Math.min(u.nextThink, now + 0.075)
  if (!last || now >= last.until || distance(last.bearing, bearing) > 10) u.nextCover = 0
}

// A promise of supporting fire does not guarantee a safe crossing. React
// to a witnessed muzzle pointing this way, never to unseen enemy orders.
export function observeFire(b: Battle, u: Unit) {
  if (underFire(b, u) || u.aid || u.drag || u.mind.team.covering != null) return
  const c = u.mind.contacts.find((c) => c.visible && c.cue === 'Firing this way' && !c.allyAtRisk)
  // With the sights already on the man who fired, a steady soldier finishes
  // the shot. The nervous ones still drop.
  if (
    lifelike(b) &&
    c &&
    u.target?.s.id === c.id &&
    b.time - u.lastThreat > 2.5 &&
    u.stress < 32 &&
    (u.aimed > 0 || u.burst > 0) &&
    u.trait !== 'Cautious' &&
    !(experience(u) < 0.2 && u.s.id % 3 === 0)
  )
    return
  if (c) takeFire(b, u, Math.atan2(u.y - c.y, u.x - c.x), 'Observed fire')
}

// A bullet that stops in cover never passes the person behind it. Only
// defenders close to the impact, on the protected side and floor, feel it.
export function coverStrike(b: Battle, r: Round, wall: Box) {
  const angle = Math.atan2(r.vy, r.vx)
  for (const u of b.units) {
    if (
      u.side === r.from.side ||
      u.down ||
      u.reserve ||
      r.near.has(u) ||
      !!u.lift !== !!wall.upper ||
      distance(u, r) > 2.35 ||
      Math.abs(r.z - altitude(b.terrain, u) - 1) > 1.25 ||
      (u.x - r.x) * r.vx + (u.y - r.y) * r.vy <= 0
    )
      continue
    const beyond = { x: r.x - Math.cos(angle), y: r.y - Math.sin(angle), lift: u.lift }
    if (clear([wall], u, beyond, 0.59)) continue
    u.lastThreat = b.time
    u.stress = clamp(u.stress + 4 + 4 * (1 - experience(u)))
    takeFire(b, u, angle, 'Cover hit')
  }
}
