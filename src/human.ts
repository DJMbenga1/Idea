import { leaving } from './withdrawal'
import { fieldNerve } from './identity'
import { nerveCost, casualtyRecall } from './outlook'
import { strength } from './impressions'
import { rememberDuring, affinity } from './social'
import { edge } from './attributes'
import { speak } from './voice'
import { distance } from './arena'
import { clamp, last, lifelike, random, seasoned } from './model'
import { alone, gravity } from './habits'
import { roll } from './instinct'
import { cancelAid, changeStance } from './care'
import { experience, note } from './psychology'
import type { Battle, Unit } from './sim'

export type Reaction =
  | 'Frozen'
  | 'Panicking'
  | 'Wants to help'
  | 'Fighting back'
  | 'Surrendered'
  | 'Broken'
  | 'Fleeing'
  | 'Grieving'
  | 'Reckless attack'
export interface Human {
  // How far his fear can fall in the present situation.
  dread?: number
  losses?: number[]
  concern?: { event: 'Panic' | 'Loss'; mate: number; detail: string; at: number; until: number }
  rally?: { mate: number; name: string; episode: number; at: number; due: number }
  nextRally?: number
  steadied?: { by: string; episode: number; at: number; saved: number }
  confirmed?: number
  // Enemies he saw go down to his own rifle, dead or not.
  felled?: number
  momentum?: { until: number; reckless: boolean; detail: string }
  shock: number
  fear: number
  adrenaline: number
  exhaustion: number
  surrendered: boolean
  watch?: { id: number; since: number }
  guard?: number
  response?: { kind: Reaction; at: number; until: number; mate?: number; detail: string }
}

// A firefight is frightening before anything hits. What he can see and hear
// sets how low his fear can sink. It never reaches the level of panic.
function dread(b: Battle, u: Unit) {
  const m = u.mind
  if (m.witnessed.size !== m.lossCount) {
    m.lossCount = m.witnessed.size
    m.lossAt = b.time
  }
  const seen = m.contacts.filter((c) => c.visible)
  const near = seen.reduce((low, c) => Math.min(low, distance(u, c)), 99)
  const noise =
    b.time - u.lastThreat < 6 ||
    (!!m.heard[0] && b.time - m.heard[0].time < 6 && m.heard[0].cue !== 'Footsteps')
  const lonely = !m.allies.length && (noise || seen.length > 0 || m.witnessed.size > 0)
  // Quiet and a dressed wound let a man come down again, though never all
  // the way for as long as he is out there.
  const quiet = b.time - Math.max(u.lastThreat, u.woundTime, m.lossAt, m.contacts[0]?.at ?? 0)
  const fade = seen.length ? 1 : clamp(1.33 - quiet / 60, 0.3, 1)
  const raw =
    (seen.length ? 5 + 5 * seen.length + (near < 20 ? 8 : 0) : 0) +
    (noise ? 6 : 0) +
    ((lonely ? 10 : 0) + Math.min(18, m.witnessed.size * 6) + gravity(u) * 22) * fade
  const nerve = u.trait === 'Cautious' ? 1.15 : u.trait === 'Assertive' ? 0.85 : 1
  return Math.min(40, raw * (1.25 - 0.55 * experience(u)) * nerve)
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

export function breakingPoint(u: Unit, revision = 0) {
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
      ((u.social?.values.Sensitivity ?? 50) - 50) * 0.09 +
      fieldNerve(u.s, revision),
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
  const relief = contact ? 1.8 : 3 + u.s.stats.Composure * 0.15
  if (lifelike(b)) {
    if (h.dread == null || (b.tick + u.slot) % 10 === 0) h.dread = dread(b, u)
    const slow = contact ? 1 : 1 + u.s.stats.Composure * 0.08
    h.fear =
      h.fear < h.dread
        ? Math.min(h.dread, h.fear + dt * 6)
        : Math.max(h.dread, h.fear - dt * (h.fear > 42 ? relief : slow))
  } else h.fear = clamp(h.fear - dt * relief)
  h.exhaustion = clamp(
    h.exhaustion + dt * ((contact ? 0.61 : calm ? -0.9 : 0) + h.adrenaline * 0.014 + h.fear * 0.006),
  )
  const r = h.response
  if (h.concern && h.concern.until <= b.time) h.concern = undefined
  if (h.steadied && !r && b.time - h.steadied.at >= 4) h.steadied = undefined
  if (
    h.momentum &&
    (b.time >= h.momentum.until || u.stress > 40 || b.time - u.woundTime < 2 || u.down)
  ) {
    if (!u.down)
      note(
        b,
        u,
        'Judgment',
        'Confidence settles',
        b.time >= h.momentum.until
          ? 'The rush of success passed.'
          : 'Pressure broke the run of confidence.',
      )
    h.momentum = undefined
    u.nextThink = b.time
  }
  if (
    r &&
    r.until <= b.time &&
    (r.kind === 'Reckless attack' || (b.revision >= 39 && u.panickedUntil > 0))
  )
    u.nextThink = b.time
  if (r && !u.down && r.until <= b.time && takingRefuge(u)) {
    u.ralliedAt = b.time
    u.nextThink = b.time
    u.stress *= 0.74
    h.fear *= 0.8
    const title = h.steadied?.episode === r.at ? 'Rallied by ' + h.steadied.by : 'Regrouped'
    note(b, u, 'Judgment', title, 'Ready to follow orders again.')
    b.log(
      b.name(u) + ' · ' + title + ' after ' + (r.kind === 'Fleeing' ? 'fleeing' : 'hiding'),
      'neutral',
      u,
    )
  }
  if (
    r &&
    (r.until <= b.time ||
      (r.kind === 'Wants to help' &&
        !b.units.some(
          (v) =>
            v.side === u.side &&
            v.s.id === r.mate &&
            (v.dead ? !sureOfDeath(b, u, v) : v.bleeding > 0.05),
        )))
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
  if (b.revision >= 39) u.human.steadied = undefined
  u.human.response = { kind, at: b.time, until: b.time + duration, detail, mate: mate?.s.id }
  u.nextThink = b.time
  note(b, u, 'Judgment', kind, detail)
  const message =
    kind === 'Broken'
      ? 'Morale broke · seeking shelter'
      : kind === 'Fleeing' && mate
        ? 'Fleeing after losing ' + last(mate.s)
        : kind + (mate ? ' · ' + last(mate.s) : '')
  b.log(b.name(u) + ' · ' + message, u.side ? 'neutral' : 'bad', u)
}

function stop(b: Battle, u: Unit) {
  if (b.revision >= 39) {
    u.human.rally = undefined
    u.human.concern = undefined
  }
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

export const takingRefuge = (u: Unit) =>
  u.human.response?.kind === 'Broken' || u.human.response?.kind === 'Fleeing'

// A single draw per observation, independent of scan frequency and the
// sequence of recoil, injury and weapon rolls.
function impulse(b: Battle, u: Unit, key: number) {
  const seed =
    Math.imul(b.plan.mission.seed, 0x85ebca6b) ^
    Math.imul(u.s.id + 3, 0x9e3779b1) ^
    Math.imul(key, 0xc2b2ae35)
  return random(seed)()
}

function breakAway(b: Battle, u: Unit, detail: string, mate?: Unit) {
  stop(b, u)
  u.breakdowns++
  u.pinned = false
  u.human.momentum = undefined
  u.cover = undefined
  u.mind.shelter = undefined
  u.nextCover = 0
  speak(b, u, 'panic')
  respond(
    b,
    u,
    mate ? 'Fleeing' : 'Broken',
    (mate ? 8 : 5) + (50 - Math.min(50, u.s.morale)) * 0.06,
    detail,
    mate,
  )
}

// This short-lived change in priorities is separate from a breakdown or
// bereavement. Multiple witnesses never manufacture a contact or a bearing.
export function reactToSquad(b: Battle, u: Unit, mate: Unit, event: 'Loss' | 'Panic') {
  const h = u.human
  if (takingRefuge(u) || u.panickedUntil > b.time || h.surrendered) return
  if (event === 'Loss') h.momentum = undefined
  if (event === 'Panic' && h.concern?.event === 'Loss' && h.concern.until > b.time) return
  const response = {
    Assertive: 'Ready to return fire on visible threats.',
    Cautious: 'More reluctant to cross open ground.',
    Watchful: 'More alert to signs of movement in the sector.',
    Methodical: 'Prefers to hold a steady firing position.',
    Protective: 'More inclined to cover the squad.',
  }[u.trait]
  const detail = last(mate.s) + (event === 'Loss' ? ' was killed. ' : ' lost composure. ') + response
  const duration = (event === 'Loss' ? 4 : 2) + (u.social?.values.Sensitivity ?? 50) * 0.02
  h.concern = { event, mate: mate.s.id, detail, at: b.time, until: b.time + duration }
  note(b, u, 'Judgment', event === 'Loss' ? 'Squadmate killed' : 'Panic nearby', detail)
  u.nextThink = Math.min(u.nextThink, b.time)
}

// Nobody is told who is dead. Somebody has to kneel down and look, unless the
// wound leaves no doubt or he has been lying there far too long.
export function sureOfDeath(b: Battle, u: Unit, mate: Unit) {
  if (!mate.dead) return false
  if (!seasoned(b)) return true
  const d = distance(u, mate),
    word = mate.pronounced
  if (word && (word.by === u.s.id || (b.time > word.at + 0.4 && d < 24))) return true
  if (b.time - Math.max(mate.fell, mate.deathAt ?? 0) > 30) return true
  return d < 9 && mate.wounds.some((w) => w.severed || (w.part === 'head' && w.severity > 0.7))
}
// A witnessed death is distinct from seeing a friend fall unconscious.
// Handle delayed blood loss once, even if the initial fall was already seen.
export function recognizeLoss(b: Battle, u: Unit, mate: Unit) {
  if (b.revision < 38 || !mate.dead || u.down || u.reserve || u.side !== mate.side || u === mate) return
  if (!sureOfDeath(b, u, mate)) return
  const lost = (u.human.losses ??= [])
  if (lost.includes(mate.s.id)) return
  lost.push(mate.s.id)
  const attachment = bond(b, u, mate)
  if (attachment < 60) {
    if (b.revision >= 39) reactToSquad(b, u, mate, 'Loss')
    return
  }
  speak(b, u, 'loss')
  const detail = 'Saw ' + last(mate.s) + ' die. Bond ' + Math.round(attachment) + '%. '
  note(b, u, 'Judgment', 'Lost a friend', detail)
  if (takingRefuge(u) || u.panickedUntil > b.time || u.drag || u.stair || leaving(b, u)) return
  u.human.momentum = undefined
  const roll = impulse(b, u, mate.s.id)
  const flee = 0.025 + (u.trait === 'Cautious' ? 0.035 : 0) + Math.max(0, 55 - u.s.morale) * 0.001
  const rush = 0.025 + (u.trait === 'Assertive' ? 0.045 : u.trait === 'Protective' ? 0.02 : 0)
  if (roll < flee) {
    breakAway(b, u, detail + 'Breaking contact to find somewhere to hide.', mate)
  } else if (roll < flee + rush && u.mag && !u.aid && !u.reload && !u.jam && u.bleeding < 0.28) {
    respond(
      b,
      u,
      'Reckless attack',
      5.5,
      detail + 'Rushing visible enemies and firing before settling the weapon.',
      mate,
    )
  } else {
    respond(b, u, 'Grieving', 6, detail + 'Shaken by the loss. Taking extra care.', mate)
  }
}

// Count only personally observed lethal hits. Scoreboard credit for an
// unseen death must never tell a soldier that a threat has disappeared.
export function confirmKill(b: Battle, u: Unit, v: Unit) {
  if (b.revision < 38 || !v.dead || v.attacker !== u || u.side === v.side || u.down) return
  const h = u.human
  h.confirmed = (h.confirmed ?? 0) + 1
  if (
    h.confirmed < 2 ||
    takingRefuge(u) ||
    h.response?.kind === 'Grieving' ||
    h.response?.kind === 'Reckless attack' ||
    u.panickedUntil > b.time ||
    u.stress > 40 ||
    b.time - u.woundTime < 2
  )
    return
  const chance = clamp(
    0.22 +
      0.12 * (h.confirmed - 2) +
      (u.trait === 'Assertive' ? 0.25 : u.trait === 'Cautious' ? -0.14 : 0) +
      ((u.social?.values.Initiative ?? 50) - 50) * 0.003 -
      experience(u) * 0.12,
    0.06,
    0.78,
  )
  const reckless = impulse(b, u, -10000 - h.confirmed) < chance
  const detail =
    h.confirmed +
    ' confirmed kills this battle. ' +
    (reckless ? 'Taking risks in the open and rushing shots.' : 'More willing to move and engage.')
  h.momentum = { until: b.time + 14, reckless, detail }
  const title = reckless ? 'Overconfident' : 'Confident'
  note(b, u, 'Judgment', title, detail)
  b.log(
    b.name(u) + ' · ' + title + ' · ' + h.confirmed + ' confirmed kills',
    u.side ? 'neutral' : reckless ? 'bad' : 'good',
    u,
  )
  u.nextThink = b.time
}
export function confidenceBonus(u: Unit) {
  return (
    (u.human.momentum ? Math.min(25, 10 + 4 * (u.human.confirmed ?? 0)) : 0) +
    Math.min(9, Math.floor(u.s.kills / 3) * 2)
  )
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
  if (b.revision >= 38 && sureOfDeath(b, u, mate)) {
    if (seen) recognizeLoss(b, u, mate)
    return
  }
  if (takingRefuge(u) || u.human.response?.kind === 'Reckless attack') return
  if (attachment < 50 || u.panickedUntil > b.time || u.human.surrendered) return
  if (mate.dead && !seasoned(b)) speak(b, u, 'loss')
  const detail = (seen ? 'Saw ' : 'Heard ') + last(mate.s) + ' go down. Bond ' + attachment + '%. '
  const veteran = experience(u)
  const steady =
    u.s.stats.Composure +
    veteran * 8 -
    u.human.exhaustion * 0.12 -
    ((u.social?.values.Sensitivity ?? 50) - 50) * 0.11
  if (steady < (u.trait === 'Cautious' ? 18 : 10) || pressure(u) >= breakingPoint(u, b.revision)) {
    loseComposure(b, u, true, detail + 'Unable to move or fire.', mate)
  } else if (
    (u.trait !== 'Assertive' || (u.social?.values.Empathy ?? 0) >= 70) &&
    u.kit &&
    (mate.dead ? seasoned(b) : mate.bleeding > 0.05) &&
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

// The last man decides once what to do with himself: get away, go to ground
// or make a stand. He changes his mind only when he finds the others again.
function lastStanding(b: Battle, u: Unit) {
  const m = u.mind
  if (u.down || u.reserve || u.convoyIndex != null || leaving(b, u)) return
  const left = alone(b, u)
  if (m.alone && m.companyAt > m.aloneAt) {
    m.alone = undefined
    m.pressOn = false
  }
  // Nobody has come for him. After a while, or once he hears the enemy has
  // gone, he gets up and finishes the job.
  if (m.alone && !m.pressOn) {
    const last = Math.max(m.aloneAt, u.lastThreat, u.lastShot, m.contacts[0]?.at ?? 0)
    const gone = b.war?.routed || b.war?.retreat?.side === 1 - u.side
    if (b.time - last > (gone ? 8 : 30)) {
      m.pressOn = true
      note(b, u, 'Judgment', 'Carries on', 'It has gone quiet. Somebody has to finish this.')
    }
  }
  if (!left) return
  if (m.alone || u.drag || u.stair || takingRefuge(u) || u.panickedUntil) return
  const pull =
    roll(b, u, 900) +
    (u.trait === 'Assertive' ? 0.35 : u.trait === 'Cautious' ? -0.3 : 0) -
    (u.blood < 80 ? 0.25 : 0) -
    (u.human.fear > 35 ? 0.15 : 0) -
    (!u.mag && !u.ammo ? 0.5 : 0)
  m.aloneAt = b.time
  m.alone = pull > 0.7 ? 'Stand' : pull > 0.35 ? 'Hide' : 'Slip away'
  note(
    b,
    u,
    'Judgment',
    'Last man',
    m.alone === 'Stand'
      ? 'Nobody else is left. He stays and fights.'
      : m.alone === 'Hide'
        ? 'Nobody else is left. Get behind something and stay there.'
        : 'Nobody else is left. Get away from here.',
  )
  if (m.alone === 'Slip away' && b.mode(u) !== 'Hold' && b.progress[1 - u.side] < 2) {
    stop(b, u)
    u.cover = m.shelter = undefined
    respond(b, u, 'Fleeing', 9, 'Alone against all of them. Slipping away.')
  }
}

// Executed after perception. Only currently visible opponents can prompt
// surrender. The common down flag removes a soldier from active duty, while
// surrender has its own pose, journal and campaign outcome.
export function checkNerve(b: Battle, u: Unit) {
  if (lifelike(b)) lastStanding(b, u)
  if (u.down || u.reserve || u.panickedUntil || takingRefuge(u) || b.time <= u.ralliedAt + 4) return
  const margin = pressure(u) - breakingPoint(u, b.revision)
  const outmatched =
    b.war &&
    u.mind.contacts.filter((c) => c.visible && distance(u, c) < 12).length >= 2 &&
    ((!u.ammo && !u.mag) || (margin >= -10 && (u.human.fear >= 55 || u.blood < 75)))
  const low =
    b.revision >= 38 &&
    u.s.morale < 45 &&
    !u.drag &&
    !u.stair &&
    u.convoyIndex == null &&
    !leaving(b, u) &&
    (u.target || b.time - u.lastThreat < 3 || u.human.fear >= 38) &&
    pressure(u) >= 32 &&
    margin >= -8 - (45 - u.s.morale) * 0.55
  if (margin < 0 && !outmatched && !low) return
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
  // Twice broken, nobody beside him and an enemy looking at him.
  const finished = lifelike(b) && u.breakdowns >= 2 && u.human.fear >= 55 && opponentWithin(30)
  if (isolated && (cornered || overwhelmed || outmatched || finished)) {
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
  if (low) {
    breakAway(
      b,
      u,
      'Morale ' +
        Math.round(u.s.morale) +
        '% under ' +
        Math.round(pressure(u)) +
        '% pressure. Breaking contact to hide.',
    )
    return
  }
  if (margin < 0) return
  // Panic in the open runs. Only the timid and the very green lock up.
  if (
    lifelike(b) &&
    !(u.cover && distance(u, u.cover) < 0.3) &&
    !u.drag &&
    !u.stair &&
    !u.lift &&
    b.time - u.woundTime > 1.2 &&
    u.trait !== 'Cautious' &&
    !(u.human.fear > 75 && experience(u) < 0.15 && u.breakdowns === 0)
  ) {
    breakAway(b, u, 'Pressure broke him in the open. Running for shelter.')
    return
  }
  loseComposure(
    b,
    u,
    u.trait === 'Cautious' || (u.human.fear > 75 && experience(u) < 0.15),
    'Pressure reached ' +
      Math.round(pressure(u)) +
      '% against a breaking point of ' +
      Math.round(breakingPoint(u, b.revision)) +
      '%.',
  )
}
