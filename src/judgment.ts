import { clear, distance, radius, sight, type Box, type Point } from './arena'
import { clamp, last, weapons, type Temperament } from './model'
import { condition } from './care'
import { bearing, certainty, currentContact, experience, note, tag, type Option } from './perception'
import type { Battle, Unit } from './sim'

export const personalities: Record<Temperament, string> = {
  Methodical: 'Waits for a clear shot, remembers positions longer and changes magazines early.',
  Assertive: 'Reacts quickly and favors closing the distance, even under pressure.',
  Watchful: 'Looks farther to the sides, checks uncertain sounds and prefers sheltered positions.',
}

type Shelter = { point: Point; box: Box; cost: number; protectedFrom: number }
const names = {
  house: 'building',
  masonry: 'brick wall',
  wood: 'crate',
  stone: 'stone wall',
  tree: 'tree',
}
function shelter(b: Battle, u: Unit, hurt: boolean) {
  const primary = currentContact(u)
  if (!primary) return
  const field = u.s.stats.Fieldcraft,
    mode = b.mode(u)
  const here = distance(u, b.center)
  const reach = mode === 'Hold' ? 5 : Math.min(16, 6 + field * 0.48 + experience(u) * 2)
  const threats = u.mind.contacts.filter((c) => c === primary || certainty(c, b.time) > 0.36)
  let best: Shelter | undefined
  for (const box of b.boxes) {
    const mid = box.x + box.w * 0.5,
      cy = box.y + box.d * 0.5
    if (distance(u, { x: mid, y: cy }) > reach + Math.max(box.w, box.d)) continue
    const x = primary.x > mid ? box.x - 0.82 : box.x + box.w + 0.82
    const y = primary.y > cy ? box.y - 0.82 : box.y + box.d + 0.82
    const options = [
      { x, y: box.y + 0.18 },
      { x, y: box.y + box.d - 0.18 },
      { x, y: cy },
      { x: box.x + 0.18, y },
      { x: box.x + box.w - 0.18, y },
      { x: mid, y },
    ]
    for (const p of options) {
      const d = distance(u, p)
      if (d > reach || p.x < 1 || p.x > 99 || p.y < 1 || p.y > 69 || !clear(b.boxes, u, p, 0, 0.39))
        continue
      if (
        clear([box], p, primary, 0.59) ||
        b.units.some(
          (m) =>
            m !== u && m.side === u.side && !m.down && !m.reserve && distance(m.cover ?? m, p) < 1.85,
        )
      )
        continue
      const forward = distance(p, b.center) - here
      if (!hurt && mode === 'Advance' && forward > -0.6) continue
      if (sight(b.boxes, b.map, p, primary, 0.73, 1.45)) continue
      if (!hurt && !b.plan.elimination && here < radius && distance(p, b.center) > radius) continue
      const hidden = !sight(b.boxes, b.map, p, primary, 1.66, 1.4)
      const weak =
        (box.kind === 'wood' ? 1.4 : box.kind === 'tree' ? 1.1 : 0) +
        (box.integrity != null && box.integrity < 1 ? 2 : 0)
      let exposed = 0,
        protectedFrom = 0
      for (const c of threats) {
        if (!sight(b.boxes, b.map, p, c, 0.73, 1.45)) protectedFrom++
        else exposed += certainty(c, b.time)
      }
      // A route that crosses open space is less attractive to skilled readers of terrain.
      const midRoute = { x: (p.x + u.x) / 2, y: (p.y + u.y) / 2 }
      const crossing =
        d > 4 && sight(b.boxes, b.map, midRoute, primary, 1.3, 1.45) ? d * field * 0.013 : 0
      const cost =
        d * (hurt ? 0.9 : 0.51) +
        weak +
        crossing +
        exposed * (1.5 + field * 0.12) +
        (hidden ? (hurt ? -3 : 4) : 0) +
        forward * (hurt ? 0.03 : mode === 'Hold' ? 0.08 : u.trait === 'Assertive' ? 0.76 : 0.41) +
        b.rng() * (20 - field) * 0.1
      if (!best || cost < best.cost) best = { point: p, box, cost, protectedFrom }
    }
  }
  return best
}
function patrol(b: Battle, u: Unit) {
  const m = u.mind
  if (
    !b.plan.elimination ||
    b.mode(u) === 'Hold' ||
    u.target ||
    b.time < m.nextPatrol ||
    distance(u, u.goal) > 1.3
  )
    return
  // Search last known ground, then sweep a lane. No access to enemy positions.
  const clue = currentContact(u)
  const lane = ((m.patrol + u.slot) % 3) - 1
  const x = [67, 87, 51, 28, 49][m.patrol % 5]
  const p =
    clue && distance(u, clue) > 5
      ? { x: clue.x, y: clue.y }
      : { x: u.side ? 100 - x : x, y: 35 + lane * 12 }
  m.patrol++
  m.nextPatrol = b.time + 2
  if (clear(b.boxes, p, p, 0, 0.43) && p.x >= 1 && p.x <= 99 && p.y >= 1 && p.y <= 69) u.goal = p
}

export function decide(b: Battle, u: Unit, supported: boolean) {
  const m = u.mind,
    now = b.time,
    mode = b.mode(u)
  const contact = currentContact(u),
    seen = m.contacts.filter((c) => c.visible).length
  const incoming = now - u.lastThreat < 2.3,
    injured = now - u.woundTime < 4.8 || u.bleeding > 0.28
  const danger = injured || incoming || u.stress > 38 || !!u.reload || u.mag === 0
  const veteran = experience(u),
    watch = u.trait === 'Watchful',
    bold = u.trait === 'Assertive'
  const mates = b.units.filter(
    (v) => v !== u && v.side === u.side && !v.down && !v.reserve && distance(u, v) < 18,
  )
  const support = mates.some(
    (v) => !!v.target && !v.pinned && !v.aid && v.mag && !v.reload && now - v.lastShot < 2.6,
  )
  const gun = weapons[u.s.gun]
  m.confidence = Math.round(
    clamp(
      18 +
        u.s.morale * 0.23 +
        u.s.stats.Composure * 1.6 +
        veteran * 11 +
        (supported ? 5 : 0) +
        Math.min(mates.length * 3, 9) +
        (bold ? 5 : 0) -
        u.stress * 0.44 -
        u.fatigue * 0.16 -
        u.pain * 0.31 -
        Math.max(0, seen - 1) * 4 -
        (u.mag + u.ammo === 0 ? 34 : u.mag <= gun.burst ? 9 : 0),
    ),
  )
  if (
    !u.target &&
    u.mag > 0 &&
    u.ammo >= gun.mag &&
    !u.reload &&
    !u.jam &&
    !u.aid &&
    !u.pinned &&
    !incoming &&
    now - u.lastShot > 2.4 &&
    u.mag / gun.mag < (bold ? 0.15 : watch ? 0.24 : 0.31)
  ) {
    u.reload = 3.45 - u.s.stats.Fieldcraft * 0.06
    u.burst = 0
    note(b, u, 'Action', 'Early reload', u.mag + ' rounds left and no visible threat.')
  }
  const shift = m.coverKind === 'clear lane'
  if (
    u.cover &&
    (!contact ||
      now >= u.leaveAt ||
      (m.shelter && !b.boxes.includes(m.shelter)) ||
      (m.shelter && clear([m.shelter], u.cover, contact, 0.59)) ||
      !clear(b.boxes, u.cover, u.cover, 0, 0.38))
  ) {
    u.cover = undefined
    m.shelter = undefined
    m.coverKind = ''
    u.path = []
    u.nextCover = now + (danger ? 0.25 : 1.9)
  }
  patrol(b, u)
  const arrived = distance(u, u.goal) < 0.2
  const advance = mode === 'Advance'
  const far = !b.plan.elimination && distance(u, b.center) > radius
  const lowAmmo = u.mag + u.ammo === 0
  const confidence = (m.confidence - 55) * 0.25
  const weights: Option[] = []
  function add(title: string, reason: string, factors: Record<string, number>) {
    const persist = m.options[0]?.title === title && now - m.chosenAt < 1.4 && !injured && !incoming
    if (persist) factors['Continue current plan'] = 6
    const sum = Object.values(factors).reduce((a, b) => a + b, 0)
    weights.push({ title, reason, factors, score: Math.round(clamp(sum, 1, 100)) })
  }
  const hint = contact ? tag(contact) + ' to the ' + bearing(u, contact) : ''
  const fresh = contact && !contact.visible && now - contact.at < (watch ? 2.85 : bold ? 0.8 : 1.65)
  if (mode !== 'Hold' && !arrived && !lowAmmo) {
    const go = advance ? 83 : 61
    const advanceReason = b.plan.elimination
      ? 'Sweep the assigned lane.'
      : far
        ? 'Move toward zone A.'
        : 'Move into position inside zone A.'
    add(
      'Advance',
      support
        ? 'A nearby teammate is firing. Use the opening to move.'
        : advance
          ? advanceReason + ' Orders favor movement.'
          : bold && contact
            ? 'Press forward despite the contact.'
            : advanceReason + (contact ? ' Keep watching ' + hint + '.' : ' No confirmed threat.'),
      {
        [mode + ' orders']: go,
        Confidence: confidence,
        [u.trait]: bold ? 12 : watch ? -5 : 0,
        'Supporting fire': support ? 10 : 0,
        'Outside objective': far ? 3 : 0,
        'Incoming fire': incoming ? -13 : 0,
        Wounded: injured ? -25 : 0,
        'Moving shot': u.target ? (u.s.gun === 3 ? -21 : -7) : 0,
        Fatigue: -u.fatigue * 0.18,
      },
    )
  }
  if (u.target && contact && !lowAmmo) {
    const reason =
      contact.cue === 'Firing this way'
        ? 'Incoming fire makes this the most urgent threat.'
        : u.s.gun === 3
          ? 'Brace the support weapon for a steadier burst.'
          : distance(u, contact) < 12
            ? 'The contact is close. Stop for a clear shot.'
            : 'Stop moving to steady the weapon.'
    add(
      'Engage ' + tag(contact),
      reason + ' ' + Math.round(distance(u, contact)) + ' m ' + bearing(u, contact) + '.',
      {
        'Visible target': 70,
        'Close range': distance(u, contact) < 12 ? 17 : 0,
        'Firing this way': contact.cue === 'Firing this way' ? 11 : 0,
        'Brace weapon': u.s.gun === 3 ? 8 : 0,
        Methodical: u.trait === 'Methodical' ? 5 : 0,
        Reloading: u.reload > 0 ? -34 : 0,
      },
    )
  }
  if (!u.target && contact) {
    add(
      'Check contact',
      (contact.source === 'Sight'
        ? 'Lost sight of '
        : contact.source === 'Radio'
          ? 'Check the reported position of '
          : 'Turn toward ') +
        hint +
        '. Wait for visual confirmation.',
      {
        [fresh ? 'Recent evidence' : 'Old evidence']: fresh ? 65 : 27,
        [u.trait]: watch ? 10 : bold ? -7 : 0,
        'Incoming fire': incoming ? 7 : 0,
      },
    )
  }
  if (!u.target && u.fatigue > 64 && !incoming && !advance) {
    add('Catch breath', 'Fatigue is slowing movement. Rest while the sector is quiet.', {
      Fatigue: u.fatigue * 0.93,
    })
  }
  add(
    'Hold position',
    lowAmmo
      ? 'Out of ammunition. Wait for a nearby teammate with a compatible weapon.'
      : mode === 'Hold'
        ? 'Orders are to hold this position. Scan the approaches.'
        : arrived
          ? 'Reached the assigned position. Watch the approaches.'
          : 'Pause and scan the route ahead.',
    {
      [lowAmmo
        ? 'Out of ammunition'
        : mode === 'Hold'
          ? 'Hold orders'
          : arrived
            ? 'In position'
            : 'Base priority']: lowAmmo ? 69 : mode === 'Hold' || arrived ? 46 : 22,
    },
  )
  let candidate: Shelter | undefined
  if (contact && !u.aid && !u.pinned && !u.cover && now >= u.nextCover) {
    u.nextCover = now + (danger ? 0.52 : 1.05)
    candidate = shelter(b, u, danger)
  }
  const point = u.cover ?? candidate?.point
  if (point && contact) {
    const settled = distance(u, point) < 0.2
    const kind = candidate ? names[candidate.box.kind] : m.coverKind
    const count =
      candidate?.protectedFrom ??
      m.contacts.filter(
        (c) =>
          (c === contact || certainty(c, now) > 0.36) && !sight(b.boxes, b.map, point, c, 0.73, 1.45),
      ).length
    const pressure = injured
      ? 'Wounded'
      : incoming
        ? 'Under fire'
        : u.reload > 0
          ? 'Reloading'
          : watch
            ? 'Keeping a low profile'
            : seen > 1
              ? 'Multiple threats'
              : 'Contact ' + tag(contact)
    if (shift && u.cover)
      add('Clear firing lane', 'A teammate is in the line of fire. Step aside to get a clear angle.', {
        'Line blocked': 96,
      })
    else
      add(
        settled ? 'Use cover' : 'Seek cover',
        pressure +
          '. ' +
          (settled ? 'Stay by the ' : 'Move to the ') +
          kind +
          (count > 1
            ? ' for protection from ' + count + ' directions.'
            : ' for protection from ' + tag(contact) + '.'),
        {
          Shelter: 69,
          [u.trait]: watch ? 9 : bold ? -4 : 0,
          'Incoming fire': incoming ? 15 : 0,
          [injured ? 'Wounded' : 'Out of ammunition']: injured || lowAmmo ? 22 : 0,
          'Multiple threats': seen > 1 ? 6 : 0,
          Reloading: u.reload > 0 ? 11 : 0,
          'Position chosen': u.cover ? 12 : 0,
          'Route and protection': -(candidate?.cost ?? 0) * 1.7,
          'Advance orders': advance ? -12 : 0,
          'No immediate threat': settled && !u.target && !fresh && !danger ? -43 : 0,
          'Old evidence': !contact.visible && !fresh ? -22 : 0,
        },
      )
  }
  weights.sort((a, b) => b.score - a.score)
  const choice = weights[0].title
  if (m.options[0]?.title !== choice) m.chosenAt = now
  m.evaluatedAt = now
  m.options = weights
  if (choice === 'Seek cover' || choice === 'Use cover' || choice === 'Clear firing lane') {
    if (candidate) {
      u.cover = candidate.point
      u.leaveAt = now + (watch ? 7 : bold ? 3.6 : 5.1) + veteran
      m.shelter = candidate.box
      m.coverKind = names[candidate.box.kind]
      u.path = []
    }
  } else if (u.cover && !u.pinned) {
    u.cover = undefined
    m.coverKind = ''
    m.shelter = undefined
    u.path = []
    u.nextCover = now + 1.3
  }
  u.advancing = choice === 'Advance'
  if (now >= m.nextSweep) {
    m.nextSweep = now + 0.8 + b.rng() * 0.65
    m.sweep = (m.sweep <= 0 ? 1 : -1) * (0.32 + b.rng() * 0.36) * (watch ? 1.4 : bold ? 0.67 : 1)
  }
}

export function lookAt(b: Battle, u: Unit) {
  if (u.target) return u.target
  const c = currentContact(u)
  const ahead = u.moving ? u.heading : u.side ? Math.PI : 0
  let angle = ahead,
    offset = u.mind.sweep
  if (c && (b.time - c.at < 3.2 || !u.moving)) {
    angle = Math.atan2(c.y - u.y, c.x - u.x)
    offset *= b.time - c.at < 0.6 ? 0 : 0.57
  } else if (u.moving) offset *= 0.64
  return { x: u.x + Math.cos(angle + offset), y: u.y + Math.sin(angle + offset) }
}

// Interruptions preempt voluntary choices. Use the same state for the live
// explanation and the journal so the inspector cannot affect decisions.
export function intention(b: Battle, u: Unit) {
  if (u.down)
    return {
      title: condition(u),
      reason: 'No further decisions. Review the last observations in History.',
    }
  if (u.stunnedUntil > b.time)
    return {
      title: 'Recover from impact',
      reason: 'The hit interrupted movement and aim. Regain control before acting.',
    }
  if (u.panickedUntil > b.time)
    return { title: 'Regain composure', reason: 'Overwhelmed by incoming fire. Waiting to recover.' }
  if (u.aid) {
    const patient = u.aid.patient
    return {
      title: patient === u ? 'Dress own wound' : (u.aid.started ? 'Treat ' : 'Reach ') + last(patient.s),
      reason: 'Bleeding requires attention. Stop treatment if the danger returns.',
    }
  }
  if (u.pinned)
    return { title: 'Stay low', reason: 'Pressure is too high to move or fire safely. Wait for a lull.' }
  if (b.time < u.duckUntil)
    return { title: 'Flinch', reason: 'A close pass broke concentration. Rebuild aim before firing.' }
  if (u.jam > 0)
    return {
      title: 'Clear malfunction',
      reason: 'Weapon jammed. Restore the action before firing again.',
    }
  if (u.reload > 0)
    return {
      title: 'Reload',
      reason: u.mag
        ? 'A lull gives time to replace a low magazine.'
        : 'Magazine empty. Load from reserves.',
    }
  if (u.state === 'Checking fire')
    return { title: 'Hold fire', reason: 'A teammate is crossing the line of fire.' }
  if (u.target && b.time < u.mind.readyAt)
    return { title: 'React to contact', reason: 'Orient toward the new threat and identify the shot.' }
  if (!u.target && u.mind.options[0]?.title.startsWith('Engage'))
    return { title: 'Check contact', reason: 'Line of sight broken. Reassess the last known position.' }
  return u.mind.options[0] ?? { title: 'Deploy', reason: 'Survey the assigned sector.' }
}
export function recordIntent(b: Battle, u: Unit) {
  const intent = intention(b, u)
  if (u.mind.current === intent.title) return
  u.mind.current = intent.title
  note(b, u, 'Decision', intent.title, intent.reason)
}
