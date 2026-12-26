import { leaving } from './withdrawal'
import { distance, sight, type Box } from './arena'
import { eyeHeight, stanceProgress } from './body'
import { protects } from './cover'
import { currentContact, experience } from './perception'
import { stuckBarrel } from './posture'
import { aggression } from './readiness'
import type { Battle, Unit } from './sim'

export type DuckBack = {
  since: number
  until: number
  focus: number
  box: Box
  stance: 'Crouching' | 'Prone'
  reason: string
}

// A voluntary break in exposure. Being hit, handling the weapon and squad
// tasks already have their own rules and can interrupt this at any scan.
export function duckBack(b: Battle, u: Unit, avoid: boolean) {
  const m = u.mind,
    box = m.shelter,
    c = currentContact(u),
    now = b.time
  const previous = m.duckBack
  m.duckBack = undefined
  if (
    avoid ||
    !box ||
    !u.cover ||
    distance(u, u.cover) >= 0.2 ||
    u.moving ||
    !c ||
    u.aid ||
    u.drag ||
    u.breach ||
    u.human.rally ||
    u.human.response?.kind === 'Frozen' ||
    u.reload ||
    u.jam ||
    !u.mag ||
    u.burst ||
    u.suppression ||
    m.refuge ||
    m.team.covering != null ||
    m.team.leg ||
    m.watch?.ally != null ||
    leaving(b, u) ||
    aggression(b, u) ||
    !b.boxes.includes(box) ||
    m.contacts.some((t) => t.visible && (t.allyAtRisk || distance(t, u) <= 10))
  )
    return
  if (previous && previous.until > now && previous.box === box && previous.focus === c.number) {
    u.nextThink = Math.min(u.nextThink, previous.until)
    m.duckBack = previous
    return previous
  }

  const v = u.target
  if (
    !v ||
    !c.visible ||
    c.id !== v.s.id ||
    now < m.nextDuck ||
    u.stance === 'Prone' ||
    stanceProgress(u, now) < 1
  )
    return

  const blocked = stuckBarrel(b, u)
  const cautious = u.trait === 'Cautious'
  const pressure =
    c.cue === 'Firing this way' ||
    now - u.lastThreat < 2.3 ||
    m.contacts.some((t) => t !== c && t.visible)
  if (!blocked) {
    // Use the gap after a completed burst at this particular contact.
    // Never abandon a burst or borrow the cooldown from a previous target.
    if (m.lastFireFocus !== c.number || now - u.lastShot > 0.6 || u.cool < 1.05) return
    if (u.trait === 'Assertive' && (!pressure || distance(u, c) < 20)) return
    if (u.trait === 'Watchful' && !pressure) return
    if (u.trait === 'Protective' && m.allies.some((a) => a.busy)) return
  }

  // Use the lowest necessary change of posture. A cover label alone does
  // not mean that this obstacle hides the eyes from this particular angle.
  if (!protects(b, box, u, c)) return
  const height = eyeHeight(v, now)
  const stance = !sight([box], b.terrain, u, c, 1.15, height) ? 'Crouching' : 'Prone'
  if (stance === u.stance || sight([box], b.terrain, u, c, 0.42, height)) return

  const delay =
    (cautious ? 1.25 : u.trait === 'Methodical' ? 0.96 : 0.76) +
    (pressure ? 0.16 : 0) +
    u.stress * 0.005 -
    experience(u) * 0.1
  const duration = blocked ? delay : Math.min(delay, u.cool - 0.35)
  const reason = blocked
    ? 'The barrel still cannot clear the obstacle. Get low before looking again.'
    : 'The burst is over. Stay below the sightline while the weapon settles.'
  const pause: DuckBack = { since: now, until: now + duration, box, focus: c.number, stance, reason }
  m.duckBack = pause
  m.nextDuck = pause.until + (blocked ? 3 : 1)
  m.peekUntil = m.raisedUntil = u.aimed = m.carryAim = 0
  m.nextPeek = pause.until
  m.laneSince = -1
  u.nextThink = Math.min(u.nextThink, pause.until)
  return pause
}
