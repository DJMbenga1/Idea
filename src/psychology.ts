import { morningResponse } from './alertness'
import { secondThoughts } from './outlook'
import { orient } from './drills'
import { edge } from './attributes'
import { clamp, seasoned } from './model'
import { gaze } from './body'
import type { Battle, Unit } from './sim'
import type { Contact, Option } from './perception'

export type Entry = {
  time: number
  kind: 'Decision' | 'Sight' | 'Radio' | 'Sound' | 'Action' | 'Judgment'
  title: string
  detail: string
}
// Preserve early observations for playback while the inspector keeps its
// rolling window. Rebuilding the battle on a seek also rebuilds this tape.
const early = new WeakMap<Unit, Entry[]>()
export function journal(u: Unit) {
  const past = early.get(u)
  return past ? past.concat(u.mind.journal) : u.mind.journal
}
export function note(b: Battle, u: Unit, kind: Entry['kind'], title: string, detail: string) {
  const m = u.mind
  m.journal.push({ time: b.time, kind, title, detail })
  m.changes++
  if (m.journal.length > 180) {
    const past = early.get(u) ?? []
    past.push(m.journal.shift()!)
    early.set(u, past)
  }
}

// The same seed and soldier always produce the same decisions. Sampling a
// delay must not consume the next ballistics roll, or another soldier's roll.
function roll(b: Battle, u: Unit) {
  const state =
    u.mind.randomState ??
    b.plan.mission.seed ^ Math.imul(u.s.id + 1, 0x9e3779b1) ^ Math.imul(u.side + 1, 0x85ebca6b)
  u.mind.randomState = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return u.mind.randomState / 4294967296
}
export const experience = (u: Unit) => Math.min(1, u.s.ops / 18)
export function strain(u: Unit) {
  return clamp(
    0.11 -
      edge(u.s, 'Discipline') * 0.005 -
      edge(u.s, 'Decisions') * 0.008 +
      (15 - u.s.stats.Composure) * 0.021 +
      (14 - u.s.stats.Awareness) * 0.012 +
      u.stress * 0.006 +
      u.pain * 0.003 +
      u.fatigue * 0.0024 -
      experience(u) * 0.16,
    0,
    0.92,
  )
}

// Woods et al. 2015 measured a hardware-corrected mean of 213 ms for a
// simple visual button response. Added choice costs are game assumptions.
export function reaction(u: Unit) {
  return clamp(
    0.213 +
      0.14 -
      edge(u.s, 'Reflexes') * 0.009 +
      (15 - u.s.stats.Awareness) * 0.011 -
      experience(u) * 0.065 +
      u.stress * 0.0028 +
      u.human.exhaustion * 0.0025 +
      u.human.shock * 0.004 -
      u.human.adrenaline * 0.0009 +
      u.fatigue * 0.0016 +
      u.pain * 0.002 +
      (u.trait === 'Assertive'
        ? -0.04
        : u.trait === 'Cautious'
          ? 0.075
          : u.trait === 'Watchful'
            ? 0.035
            : 0),
    0.2,
    1.12,
  )
}
export type Response = {
  number: number
  at: number
  reason: string
  delay: number
  hesitation: number
  recognition: number
  phase: string
  phases: Record<string, number>
  steps: { at: number; phase: string }[]
  updated: number
  end?: number
  retained: number
  result?: 'Saw fall' | 'Fired' | 'Lost sight' | 'Switched' | 'Down' | 'Battle ended'
}
export function finishResponse(b: Battle, u: Unit, result: Response['result']) {
  const r = u.mind.responses[0]
  if (!r || r.end != null) return
  sample(b, u)
  // A casualty in the projectile phase can finish a response on its first tick.
  if (!r.steps.length) r.steps.push({ at: r.at, phase: r.phase })
  r.end = b.time
  r.result = result
}
function sample(b: Battle, u: Unit) {
  const r = u.mind.responses[0]
  if (!r || r.end != null || b.time <= r.updated) return
  r.phases[r.phase] = (r.phases[r.phase] ?? 0) + (b.time - r.updated)
  r.updated = b.time
}
export function recordResponse(b: Battle, u: Unit) {
  const r = u.mind.responses[0]
  if (!r || r.end != null) return
  if (u.down) {
    finishResponse(b, u, 'Down')
    return
  }
  if (!u.target) {
    finishResponse(b, u, 'Lost sight')
    return
  }
  sample(b, u)
  r.phase =
    u.stunnedUntil > b.time || u.pinned || u.panickedUntil > b.time || b.time < u.duckUntil
      ? 'Pressure'
      : u.aid
        ? 'First aid'
        : u.reload > 0 || u.jam > 0
          ? 'Weapon'
          : b.time < r.at + r.delay
            ? 'Response'
            : b.time < u.mind.readyAt
              ? 'Hesitation'
              : u.state === 'Checking fire'
                ? 'Blocked'
                : u.state === 'Raising weapon'
                  ? 'Clearance'
                  : u.state === 'Turning'
                    ? 'Turning'
                    : u.cool > 0 && u.aimed >= u.mind.aimTime
                      ? 'Cooldown'
                      : u.ammo + u.mag === 0
                        ? 'No ammo'
                        : 'Aiming'
  if (r.steps.at(-1)?.phase !== r.phase) r.steps.push({ at: b.time, phase: r.phase })
  if (r.phase === 'Hesitation' && !r.phases.Hesitation) {
    u.mind.hesitations++
    u.mind.noPauseUntil = b.time + 4.5
    note(
      b,
      u,
      'Judgment',
      'Hesitated',
      r.reason +
        '. ' +
        (u.mind.contacts.filter((c) => c.visible).length > 1
          ? 'Several contacts compete for attention. '
          : u.stress > 25
            ? 'Under pressure. '
            : 'Slow to commit. ') +
        'Delaying the shot.',
    )
  }
}
export function beginResponse(b: Battle, u: Unit, c: Contact, choices: number) {
  const m = u.mind
  finishResponse(b, u, 'Switched')
  const switching = !!u.target
  const familiar = c.lastLost != null && b.time - c.lastLost < 2.4
  const peripheral = Math.cos(Math.atan2(c.y - u.y, c.x - u.x) - gaze(u)) < 0.54
  const anticipated = familiar || c.cued
  const reason = familiar
    ? 'Reacquired'
    : switching
      ? 'Changed focus'
      : c.cued
        ? 'Prior warning'
        : peripheral
          ? 'Peripheral sighting'
          : 'New sighting'
  const competing = Math.min(3, choices - 1)
  const choice =
    (anticipated ? -0.095 : 0) + (peripheral ? 0.09 : 0) + competing * 0.042 + (switching ? 0.045 : 0)
  let delay = clamp(reaction(u) + choice + (roll(b, u) + roll(b, u) - 1) * 0.105, 0.19, 1.18)
  const risk = clamp(
    strain(u) * 0.69 +
      competing * 0.05 +
      (peripheral ? 0.1 : 0) +
      (u.trait === 'Cautious' ? 0.12 : u.trait === 'Assertive' ? -0.08 : 0) -
      (anticipated ? 0.16 : 0),
    0,
    0.72,
  )
  let pause =
    b.time > m.noPauseUntil && roll(b, u) < risk ? 0.24 + roll(b, u) * (0.32 + strain(u) * 0.8) : 0

  // Recover only a fraction of the previous aim on a brief break in sight.
  // The previous focus must match and the weapon must still point nearby.
  const since = c.lastLost == null ? Infinity : b.time - c.lastLost
  if (
    !switching &&
    m.responses[0]?.number === c.number &&
    since < 1.15 &&
    c.lastAim &&
    u.woundTime < c.lastLost! &&
    !u.reload &&
    !u.jam &&
    !u.pinned &&
    !u.aid &&
    b.time >= u.duckUntil &&
    Math.cos(Math.atan2(c.y - u.y, c.x - u.x) - u.face) > 0.965
  ) {
    m.carryAim = c.lastAim * (1 - since / 1.15) * (0.5 + 0.25 * experience(u))
  }
  // He was waiting for him, with the rifle on the very spot.
  const waiting =
    seasoned(b) &&
    !switching &&
    c.lastLost != null &&
    since >= 0.4 &&
    since < 9 &&
    !u.moving &&
    b.time - m.movedAt > 0.8 &&
    b.time - u.lastThreat > 1 &&
    !u.reload &&
    !u.jam &&
    !u.pinned &&
    !u.aid &&
    Math.cos(Math.atan2(c.y - u.y, c.x - u.x) - u.face) > 0.99
  if (waiting) {
    m.carryAim = Math.max(m.carryAim, 0.2 + 0.3 * experience(u))
    delay = Math.max(0.25, delay * 0.8)
    pause *= 0.5
  }
  c.lastAim = undefined
  if (u.study)
    ({ delay, pause } = orient(
      b,
      u,
      !anticipated && !switching,
      delay,
      pause,
      peripheral || switching || competing > 0,
    ))
  if (u.reflection && c.visible) pause += secondThoughts(b, u, c)
  if (b.revision >= 27 && c.visible && !switching && !familiar) delay = morningResponse(b, u, c, delay)
  m.readyAt = b.time + delay + pause
  m.responses.unshift({
    number: c.number,
    retained: 0,
    at: b.time,
    reason,
    delay,
    hesitation: pause,
    recognition: c.recognizedAt === b.time ? c.recognition : 0,
    phase: 'Response',
    phases: {},
    steps: [],
    updated: b.time,
  })
  if (m.responses.length > 10) m.responses.pop()
}
export function hesitating(u: Unit, now: number) {
  const r = u.mind.responses[0]
  return !!u.target && !!r && r.end == null && now >= r.at + r.delay && now < u.mind.readyAt
}

export type Bias = {
  title: string
  label: string
  until: number
  reason: string
  bonus: number
  opportunity: string
  contact: number
}
// A close choice can go wrong. Hold the bias briefly, then compare again
// without it. Hard safety checks and urgent events always take precedence.
export function reconsider(b: Battle, u: Unit, choices: Option[], urgent: boolean) {
  const m = u.mind,
    now = b.time
  const sorted = choices.sort((a, b) => b.score - a.score)
  const preferredNow = choices.find((o) => o.title === m.bias?.title)
  if (
    m.bias &&
    (urgent ||
      now >= m.bias.until ||
      m.primary !== m.bias.contact ||
      !preferredNow ||
      preferredNow.score + m.bias.bonus < sorted[0].score)
  ) {
    note(
      b,
      u,
      'Judgment',
      'Reassessed',
      urgent
        ? 'An urgent event broke the commitment.'
        : sorted[0].title === m.bias.title
          ? 'The current plan still has the highest priority.'
          : 'Changed plan from “' + m.bias.title + '” to “' + sorted[0].title + '”.',
    )
    m.bias = undefined
  }
  if (urgent || !m.primary || m.options.length === 0 || (!m.bias && u.cover)) return
  if (!m.bias && now >= m.reassessAt && sorted[1]) {
    const [first, alt] = sorted
    const gap = first.score - alt.score
    const pressing = alt.title === 'Advance'
    const wary = alt.title === 'Check contact' || alt.title === 'Seek cover'
    const stuck = alt.title === m.options[0]?.title
    const tolerance = 5 + Math.round(strain(u) * 13)
    if (
      gap > 0 &&
      gap <= tolerance &&
      alt.score >= 45 &&
      first.score < 100 &&
      (pressing || wary || stuck)
    ) {
      m.reassessAt = now + 2.8
      const chance =
        0.085 +
        strain(u) * 0.73 +
        ((pressing && u.trait === 'Assertive') ||
        (wary && (u.trait === 'Cautious' || u.trait === 'Watchful'))
          ? 0.2
          : 0)
      if (roll(b, u) < chance) {
        const label = pressing ? 'Overcommitment' : wary ? 'Excess caution' : 'Fixation'
        const reason = pressing
          ? 'Underestimated the risk of moving.'
          : wary
            ? 'Gave too much weight to a possible threat.'
            : 'Stayed with the previous plan too long.'
        const until = now + 0.65 + roll(b, u) * 0.95
        m.bias = {
          title: alt.title,
          label,
          reason,
          until,
          bonus: gap + 2,
          opportunity: first.title,
          contact: m.primary,
        }
        m.mistakes++
        note(
          b,
          u,
          'Judgment',
          label,
          reason + ' Favored “' + alt.title + '” over “' + first.title + '”.',
        )
      }
    }
  }
  const bias = m.bias
  if (!bias) return
  const preferred = sorted.find((o) => o.title === bias.title)
  if (preferred) {
    preferred.factors[bias.label] = bias.bonus
    preferred.score = Math.round(
      clamp(
        Object.values(preferred.factors).reduce((x, y) => x + y, 0),
        1,
        100,
      ),
    )
    sorted.sort((a, b) => b.score - a.score)
  }
}
