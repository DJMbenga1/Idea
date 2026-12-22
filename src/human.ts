import { nerveCost, casualtyRecall } from './outlook'
import { strength } from './impressions'
import { rememberDuring, affinity } from './social'
import { edge } from './attributes'
import { speak } from './voice'
import { distance } from './arena'
import { clamp, last } from './model'
import { cancelAid, changeStance } from './care'
import { experience, note } from './psychology'
import type { Battle, Unit } from './sim'

export type Reaction = 'Frozen' | 'Panicking' | 'Wants to help' | 'Fighting back' | 'Surrendered'
export interface Human {
  shock: number
  fear: number
  adrenaline: number
  exhaustion: number
  surrendered: boolean
  watch?: { id: number; since: number }
  guard?: number
  response?: { kind: Reaction; at: number; until: number; mate?: number; detail: string }
}

export function humanState(): Human {
  return { shock: 0, fear: 0, adrenaline: 0, exhaustion: 0, surrendered: false }
}

// Percentages are game scales. Blood is a reserve, shock is a delayed
// response to depleted reserves and ongoing loss. A dressing stops new
// loss immediately but cannot replace the missing volume.
export function circulation(u: Unit, dt: number) {
  const h = u.human
  const demand = clamp(
    Math.max(0, 94 - u.blood) * 1.7 + u.bleeding * 11 + (u.moving ? u.bleeding * 5 : 0),
  )
  h.shock += (demand - h.shock) * (1 - Math.exp(-dt / (demand > h.shock ? 3 : 9)))
  return h.shock * 0.052 + u.bleeding * 0.62
}

export function breakingPoint(u: Unit) {
  return clamp(
    45 -
      nerveCost(u) +
      edge(u.s, 'Courage') * 0.75 +
      edge(u.s, 'Resilience') * 0.45 +
      u.s.stats.Composure * 1.35 +
      u.s.morale * 0.14 +
      (u.social ? (u.s.promiseEffect?.nerve ?? 0) : 0) +
      experience(u) * 14 +
      (u.trait === 'Cautious' ? -5 : u.trait === 'Assertive' ? 4 : 0) -
      u.human.exhaustion * 0.22 -
      u.human.shock * 0.16 -
      (u.s.history?.trauma ?? 0) * 0.1 -
      (u.s.history?.guilt ?? 0) * 0.08 -
      ((u.social?.values.Sensitivity ?? 50) - 50) * 0.09,
    38,
    98,
  )
}
export function pressure(u: Unit) {
  return clamp(u.stress * 0.75 + u.human.fear * 0.39 + u.pain * 0.14)
}
export function tunnelVision(u: Unit) {
  return clamp((u.human.fear + u.human.adrenaline * 0.55 - 44) / 85, 0, 1)
}
export function alarm(u: Unit, amount: number) {
  const h = u.human
  h.fear = clamp(h.fear + amount * (1.05 - experience(u) * 0.35))
  h.adrenaline = clamp(h.adrenaline + amount * 1.3)
}
export function recover(b: Battle, u: Unit, dt: number) {
  const h = u.human
  const contact = b.time - u.lastThreat < 2 || b.time - u.lastShot < 1.5
  const calm = !contact && !u.target && !u.moving
  h.adrenaline = clamp(h.adrenaline - dt * (contact ? 1 : 6))
  h.fear = clamp(h.fear - dt * (contact ? 1.8 : 3 + u.s.stats.Composure * 0.15))
  h.exhaustion = clamp(
    h.exhaustion + dt * ((contact ? 0.61 : calm ? -0.9 : 0) + h.adrenaline * 0.014 + h.fear * 0.006),
  )
  const r = h.response
  if (
    r &&
    (r.until <= b.time ||
      (r.kind === 'Wants to help' &&
        !b.units.some((v) => v.side === u.side && v.s.id === r.mate && !v.dead && v.bleeding > 0.05)))
  )
    h.response = undefined
}

// Playground pairs start close. Campaign relationships follow stable IDs,
// independent of roster order or a subsequent change of command.
export function bond(b: Battle, u: Unit, mate: Unit) {
  if (b.revision < 12 || u.side !== mate.side || u === mate) return 0
  if (u.social && ((!b.plan.adversary && !u.side) || u.s.bonds?.[mate.s.id] != null))
    return affinity(u.s, mate.s.id)
  const paired = mate.slot === (u.s.buddy ?? u.slot ^ 1)
  return clamp(
    Math.max(u.s.bonds?.[mate.s.id] ?? 0, paired ? (b.plan.adversary || u.side ? 65 : 20) : 0) -
      (u.s.history?.resentment[mate.s.id] ?? 0),
  )
}

function respond(b: Battle, u: Unit, kind: Reaction, duration: number, detail: string, mate?: Unit) {
  u.human.response = { kind, at: b.time, until: b.time + duration, detail, mate: mate?.s.id }
  u.nextThink = b.time
  note(b, u, 'Judgment', kind, detail)
  b.log(b.name(u) + ' · ' + kind + (mate ? ' · ' + last(mate.s) : ''), u.side ? 'neutral' : 'bad', u)
}

function stop(b: Battle, u: Unit) {
  cancelAid(b, u)
  u.moving = false
  u.velocity.x = u.velocity.y = 0
  u.burst = u.aimed = u.mind.carryAim = 0
  u.path = []
}

function loseComposure(b: Battle, u: Unit, frozen: boolean, reason: string, mate?: Unit) {
  stop(b, u)
  const duration = (frozen ? 1.6 : 3.1) + (20 - u.s.stats.Composure) * 0.13 - experience(u)
  u.panickedUntil = b.time + duration
  u.pinned = true
  const kind = frozen ? 'Frozen' : 'Panicking'
  u.state = kind
  u.breakdowns++
  speak(b, u, 'panic')
  respond(b, u, kind, duration, reason, mate)
}

export function witness(b: Battle, u: Unit, mate: Unit, seen: boolean) {
  casualtyRecall(b, u, mate, seen)
  const attachment = bond(b, u, mate)
  alarm(u, (seen ? 14 : 9) + attachment * 0.38)
  const loss = seen ? u.impressions?.memories.find((m) => m.kind === 'Witnessed loss') : undefined
  if (loss && !u.impressions!.recalled.has(loss)) {
    const fear = Math.round(strength(loss) * (0.5 + u.social!.values.Sensitivity / 100))
    u.human.fear = clamp(u.human.fear + fear)
    rememberDuring(b, u, loss, 'Seeing ' + last(mate.s) + ' fall brought it back. Fear +' + fear + '.')
  }
  if (attachment < 50 || u.panickedUntil > b.time || u.human.surrendered) return
  if (mate.dead) speak(b, u, 'loss')
  const detail = (seen ? 'Saw ' : 'Heard ') + last(mate.s) + ' go down. Bond ' + attachment + '%. '
  const veteran = experience(u)
  const steady =
    u.s.stats.Composure +
    veteran * 8 -
    u.human.exhaustion * 0.12 -
    ((u.social?.values.Sensitivity ?? 50) - 50) * 0.11
  if (steady < (u.trait === 'Cautious' ? 18 : 10) || pressure(u) >= breakingPoint(u)) {
    loseComposure(b, u, true, detail + 'Unable to move or fire.', mate)
  } else if (
    (u.trait !== 'Assertive' || (u.social?.values.Empathy ?? 0) >= 70) &&
    u.kit &&
    !mate.dead &&
    mate.bleeding > 0.05 &&
    !u.aid &&
    (u.trait === 'Protective' || steady + ((u.social?.values.Empathy ?? 50) - 50) * 0.14 >= 15)
  ) {
    u.nextAid = b.time
    respond(b, u, 'Wants to help', 10, detail + 'Looking for a safe route to give first aid.', mate)
  } else {
    respond(
      b,
      u,
      'Fighting back',
      8 - veteran * 3,
      detail + 'Pressing the attack on confirmed threats.',
      mate,
    )
  }
}

// Executed after perception. Only currently visible opponents can prompt
// surrender. The common down flag removes a soldier from active duty, while
// surrender has its own pose, journal and campaign outcome.
export function checkNerve(b: Battle, u: Unit) {
  if (u.down || u.reserve || u.panickedUntil || b.time <= u.ralliedAt + 4) return
  const margin = pressure(u) - breakingPoint(u)
  const outmatched =
    b.war &&
    u.mind.contacts.filter((c) => c.visible && distance(u, c) < 12).length >= 2 &&
    ((!u.ammo && !u.mag) || (margin >= -10 && (u.human.fear >= 55 || u.blood < 75)))
  if (margin < 0 && !outmatched) return
  const isolated = !b.units.some(
    (v) => v !== u && v.side === u.side && !v.reserve && !v.down && distance(u, v) < 14,
  )
  const opponentWithin = (range: number) =>
    u.mind.contacts.some((c) => c.visible && distance(u, c) < range)
  const cornered =
    opponentWithin(15) &&
    ((!u.mag && !u.ammo) || (margin > 9 && (u.blood < 82 || u.human.exhaustion > 48 || u.s.morale < 50)))
  // An isolated witness who has already broken once may give up on the next
  // breakdown. A radio report alone cannot establish a captor's location.
  const overwhelmed =
    b.revision >= 13 &&
    u.mind.witnessed.size > 0 &&
    u.human.fear >= 75 &&
    opponentWithin(u.breakdowns > 0 ? 30 : 18)
  if (isolated && (cornered || overwhelmed || outmatched)) {
    stop(b, u)
    u.down = u.human.surrendered = true
    u.fell = b.time
    u.state = 'Surrendered'
    speak(b, u, 'surrender')
    u.target = undefined
    u.cover = undefined
    u.pinned = false
    changeStance(u, 'Crouching', b.time, b.terrain)
    respond(
      b,
      u,
      'Surrendered',
      Infinity,
      'Isolated and overwhelmed by close opposition. Left the fight.',
    )
    return
  }
  if (margin < 0) return
  loseComposure(
    b,
    u,
    u.trait === 'Cautious' || (u.human.fear > 75 && experience(u) < 0.15),
    'Pressure reached ' +
      Math.round(pressure(u)) +
      '% against a breaking point of ' +
      Math.round(breakingPoint(u)) +
      '%.',
  )
}
