import { leaving } from './withdrawal'
import { distance, sight } from './arena'
import { knownDown } from './cooperation'
import { gravity } from './habits'
import { roll } from './instinct'
import { clamp, last, seasoned } from './model'
import { experience, note } from './psychology'
import { patrolStance } from './stance'
import { radioMode } from './team'
import { speak } from './voice'
import type { Battle, Unit } from './sim'

// What a man does with the first enemy he sees go down to his own rifle. It
// happens on the fall, before anybody can know whether the man is dead.
export function felled(b: Battle, u: Unit, v: Unit) {
  if (!seasoned(b) || v.attacker !== u || u.down) return
  const h = u.human,
    m = u.mind
  h.felled = (h.felled ?? 0) + 1
  const busy = m.contacts.some((c) => c.visible) || b.time - u.lastThreat < 1.5 || u.pinned || !!m.refuge
  if (h.felled > 1 || busy) return
  const sensitive = (u.social?.values.Sensitivity ?? 50) - 50
  const raw = 1 - experience(u) + sensitive * 0.006 + (u.trait === 'Cautious' ? 0.15 : 0)
  if (roll(b, u, 9100 + v.s.id) < raw * 0.5) {
    m.stareUntil = b.time + 1 + 1.2 * roll(b, u, 9200 + v.s.id)
    h.fear = clamp(h.fear + 6)
    note(b, u, 'Judgment', 'Looked too long', 'The first one he has seen fall to his own rifle.')
  } else if (u.trait === 'Assertive') {
    u.stress = clamp(u.stress - 5)
    note(b, u, 'Judgment', 'Got him', 'Steadier for it. Looking for the next one.')
  }
}
export const staring = (b: Battle, u: Unit) =>
  b.time < u.mind.stareUntil && b.time - u.lastThreat > 0.5 && !u.mind.contacts.some((c) => c.visible)

// An enemy lying on the ground whom he never saw fall. He cannot tell at a
// glance whether that man is dead, so he stops on him for a moment, once.
export function noticeBody(b: Battle, u: Unit, v: Unit) {
  const m = u.mind
  if (!seasoned(b) || m.bodies.has(v.s.id) || v.human.surrendered || u.target) return false
  const d = distance(u, v)
  if (d > 18 || !!v.lift !== !!u.lift || b.time - u.lastThreat < 2 || u.aid || u.drag) return false
  const off = Math.atan2(v.y - u.y, v.x - u.x) - u.face
  if (Math.cos(off) < 0.5 || !sight(b.boxes, b.terrain, u, v, 1.6, 0.35)) return false
  m.bodies.add(v.s.id)
  return !m.contacts.some((c) => c.visible || b.time - c.at < 3)
}

// After a fight somebody asks who is still there. Once for each fight, from
// the man in charge, and never while the enemy may be close enough to hear.
export function headCount(b: Battle, u: Unit) {
  const m = u.mind,
    now = b.time
  if (!seasoned(b) || b.outcome) return
  if (m.count) return finishCount(b, u)
  const fight = Math.max(u.lastShot, u.lastThreat, m.fightAt)
  if (
    fight <= 0 ||
    fight <= m.countedAt ||
    now - fight < 7 + 5 * roll(b, u, Math.round(fight * 40) + 91)
  )
    return
  if (m.contacts.some((c) => c.cue !== 'Fallen' && now - c.at < 15)) return
  if (
    u.pinned ||
    u.aid ||
    u.drag ||
    m.refuge ||
    radioMode(b, u) === 'Silent' ||
    leaving(b, u) ||
    (u.side === 1 && !b.plan.adversary && patrolStance(b.plan) === 'Ambush')
  )
    return
  const about = [...m.mates].filter(([id, p]) => !knownDown(u, id) && distance(u, p) < 30)
  m.countedAt = now
  if (!about.length) return
  m.count = { at: now, asked: about.map(([id]) => id), heard: new Set() }
  speak(b, u, 'check')
}
function finishCount(b: Battle, u: Unit) {
  const m = u.mind,
    count = m.count!
  if (b.time - count.at < 5) return
  m.count = undefined
  const silent = count.asked.filter(
    (id) => !count.heard.has(id) && !knownDown(u, id) && !m.allies.some((a) => a.id === id),
  )
  if (!silent.length) return
  // The nearest man with his hands free goes to look. No answer is not a
  // casualty report: he may only have missed the question.
  const id = silent[0],
    place = m.mates.get(id)!
  const free = b.units
    .filter(
      (v) =>
        v.side === u.side &&
        !v.down &&
        !v.reserve &&
        !v.aid &&
        !v.drag &&
        !v.pinned &&
        !v.target &&
        v.s.id !== id &&
        (v === u || (count.heard.has(v.s.id) && distance(u, v) < 34)),
    )
    .sort((a, c) => distance(a, place) - distance(c, place) || a.s.id - c.s.id)[0]
  if (!free) return
  const mate = b.units.find((v) => v.s.id === id)!
  free.mind.missing = {
    id,
    name: last(mate.s),
    x: place.x,
    y: place.y,
    lift: place.lift,
    until: b.time + 20,
  }
  free.nextThink = Math.min(free.nextThink, b.time)
  note(
    b,
    u,
    'Judgment',
    last(mate.s) + ' did not answer',
    'Sent ' + (free === u ? 'nobody else. Going himself.' : last(free.s) + ' to look.'),
  )
}

// The question reached him. He answers when he has the breath for it.
export function hearCount(b: Battle, u: Unit, asker: Unit) {
  if (!seasoned(b) || u.conscious < 20) return
  u.mind.answerAt = b.time + 0.4 + 2.2 * roll(b, u, Math.round(b.time * 40) + 17)
  u.mind.answerTo = asker.s.id
}
export function answerCount(b: Battle, u: Unit) {
  const m = u.mind
  if (m.answerTo == null || b.time < m.answerAt) return
  m.answerTo = undefined
  if (b.time - m.answerAt > 2) return
  speak(b, u, gravity(u) > 0.15 || u.bleeding > 0.05 ? 'wounded' : 'fine')
}
export function hearAnswer(b: Battle, u: Unit, speaker: Unit, line: 'fine' | 'wounded') {
  u.mind.count?.heard.add(speaker.s.id)
  if (line === 'wounded') u.mind.heardDown.set(speaker.s.id, { x: speaker.x, y: speaker.y, at: b.time })
}

// Going to look for a man who did not answer.
export function looksForMate(b: Battle, u: Unit, quiet: boolean) {
  const w = u.mind.missing
  if (!w) return
  const found = u.mind.allies.some((a) => a.id === w.id) || knownDown(u, w.id)
  if (found || b.time > w.until || distance(u, w) < 2.5 || b.mode(u) === 'Hold') {
    u.mind.missing = undefined
    return
  }
  return quiet ? w : undefined
}
