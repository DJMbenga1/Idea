import { practice } from './convictions'
// Only active associations travel in a battle plan. All decisions use the
// observer's own experience and local cues. Nothing here consumes a random roll.
import { distance, sight } from './arena'
import { eyeHeight } from './body'
import { clamp, date, last, places, weapons, type Soldier } from './model'
import type { Battle, Unit } from './sim'
import { note } from './psychology'

export const responses = {
  'Weapon doubt':
    'Pauses to check this weapon before a clear shot at range. A clean outing with it helps restore confidence.',
  'War weariness':
    'With a contact ahead and nobody covering the move, favours shelter over advancing. Urgent orders take priority.',
  Purpose:
    'Looks farther for a chance to help a wounded teammate and more readily guards someone occupied nearby.',
  'Second thoughts':
    'Rechecks a visible target before committing to a shot, unless the threat is close or he is already under fire.',
  'Under fire': 'The first sudden burst interrupts aim. Familiar ground makes the reaction stronger.',
  Isolation:
    'When fire arrives with nobody in sight nearby, fear rises and the soldier ducks for longer.',
  Grief: 'Seeing another casualty may draw him towards the wounded or make him pull back.',
  Doubt:
    'Gives less weight to radio sightings from this teammate. Direct verification can rebuild confidence.',
  'Safe hands':
    'A familiar helper can steady him earlier and provide more relief when close enough to speak.',
  'Self-belief': 'Having withstood pressure before, he sheds some of the first shock of incoming fire.',
} as const
export type Pattern = keyof typeof responses
export const patterns = Object.keys(responses) as Pattern[]
export const recentPattern = (p: Pattern) =>
  p === 'Weapon doubt' || p === 'War weariness' || p === 'Purpose'
export const positive = (p: Pattern) => p === 'Purpose' || p === 'Self-belief' || p === 'Safe hands'
export type Trace = {
  kind: Pattern
  day: number
  operation: string
  map: number
  peer?: number
  name?: string
  weapon?: string
  quote?: string
  listener?: number
  incident?: import('./reflections').Incident
  strength: number
  count: number
  detail: string
}
export type Outlook = { strain: number; traces: Trace[] }
export type Recall = {
  kind:
    | Pattern
    | import('./resolve').Motive
    | 'Preoccupation'
    | 'Custom'
    | 'Word of mouth'
    | 'Personal vow'
    | 'Stoppage'
    | 'Trauma reminder'
    | 'Sleep loss'
    | 'Watch partner'
  time: number
  detail: string
  origin: number
  weapon?: string
  peer?: number
}
export type Reflection = {
  before: number
  after: number
  peak: number
  pinned: number
  notes: string[]
  events: Recall[]
}
export const pressureLabel = (n: number) =>
  n >= 65 ? 'Overloaded' : n >= 35 ? 'Strained' : n >= 15 ? 'Unsettled' : 'Settled'
export const source = (t: Trace) =>
  t.day ? t.operation + ' · ' + date(t.day) : 'Playground · ' + places[t.map]
export const nameOf = (t: Trace) => t.kind + (t.name ? ' · ' + t.name : '')
export type Reminder = Pick<Recall, 'kind' | 'peer' | 'weapon'>
export function sameReminder(a: Reminder, b?: Reminder) {
  return a.kind === b?.kind && a.peer === b.peer && a.weapon === b.weapon
}
export const weaponKey = (s: Soldier) => s.equipment?.serial ?? weapons[s.gun].name
export function weaponMemory(s: Soldier, weapon = weaponKey(s)) {
  return s.outlook?.traces.find((t) => t.kind === 'Weapon doubt' && t.weapon === weapon)
}
export function strongest(s: Soldier, kind: Pattern, peer?: number) {
  return s.outlook?.traces.find((t) => t.kind === kind && (peer == null || t.peer === peer))
}
export function fieldOutlook() {
  return {
    events: [] as Recall[],
    ties: undefined as Soldier['ties'],
    intentions: undefined as Soldier['intentions'],
    peak: 0,
    pinned: 0,
    underFire: 0,
    breached: false,
    checkUntil: 0,
    shockUntil: 0,
    fault: undefined as Unit['fault'],
    protectUntil: 0,
    patient: undefined as number | undefined,
    alone: false,
    saw: new Set<number>(),
  }
}
export type FieldOutlook = ReturnType<typeof fieldOutlook>
export function observePressure(u: Unit, dt: number) {
  const state = u.reflection
  if (!state || u.down || u.reserve) return
  state.peak = Math.max(state.peak, u.stress)
  if (u.pinned) state.pinned += dt
  if (u.stress >= 28) state.underFire += dt
}
const inContact: Partial<Record<Pattern, string[]>> = {
  'Second thoughts': [
    'Look at the hands. Be sure.',
    'There’s time for one more look.',
    'What can I actually see?',
    'Easy on that trigger.',
    'Give him another second.',
    'If I am wrong, I cannot take it back.',
    'Wait. Let the shape become a man or not.',
    'I have been wrong about a shape before.',
    'One breath. Then decide.',
    'Don’t make me live with a hurried shot.',
    'If the face is wrong, I keep the round.',
    'Let him move first. Then I will know.',
  ],
  Isolation: [
    'Where is everybody?',
    'Somebody say something.',
    'Too far out. Too far.',
    'I can’t see our lot.',
    'Anyone still with me?',
    'I have lost the interval.',
    'If I call, will anyone hear it?',
    'The ground feels wider than it did.',
    'Keep talking. Anyone.',
    'I don’t know which way is back.',
    'A voice. Any voice I know.',
    'I am too far from the others.',
  ],
  Grief: [
    'No. I know this bit.',
    'I can’t lose another one.',
    'Oh, God. Here we go again.',
    'I’ve seen somebody fall like that before.',
    'Don’t let it end the same way.',
    'Not him. Not like that.',
    'I should have been closer.',
    'Keep moving. Don’t look yet.',
    'I know that silence after a man goes down.',
    'Get him out. Get somebody out.',
    'I cannot do this twice in one day.',
    'Stay with him. I will cover.',
  ],
  Doubt: [
    'I want a second look at that.',
    'Let me check that myself.',
    'Who else has seen it?',
    'How sure are you?',
    'I’ll believe it when I see it.',
    'Say it again. Slower.',
    'That call cost us last time.',
    'Show me the ground, not the story.',
    'I heard you. I still want my own eyes.',
    'If you are wrong, we both pay for it.',
    'I need my own look before I move.',
    'That is a story until I see the ground.',
  ],
  'Safe hands': [
    'I know that voice.',
    'Stay there a second, will you?',
    'All right. I hear you.',
    'Good to have you here.',
    'I can breathe now.',
    'Keep talking. I’ve got the rest.',
    'That’s the voice I needed.',
    'Stay close enough that I can hear you.',
    'All right. I’m with you.',
    'Don’t go quiet on me.',
    'I can do the next bit if you stay.',
    'Your voice is enough. Keep it coming.',
  ],
  'Self-belief': [
    'Been here before. Got through it.',
    'I can work with this.',
    'Steady. I know what to do.',
    'It passes. Let it pass.',
    'My hands are all right. I’m all right.',
    'Same fear. Same way through.',
    'I have done the next step before.',
    'Hold. Then the next small thing.',
    'I know this feeling. It ends.',
    'Keep the job small enough to finish.',
    'I have been this frightened and still worked.',
    'The fear can wait. The job cannot.',
  ],
  'War weariness': [
    'Who’s covering this one?',
    'This ground again. Where’s the cover?',
    'Let somebody come up with me.',
    'A few yards at a time will do.',
    'I’d like to get home in one piece.',
    'How many more of these roads?',
    'I have crossed this kind of field before.',
    'Give me a reason that is not the map.',
    'I am tired of being brave on schedule.',
    'Let the next bound be a short one.',
    'I want a reason that is not another map.',
    'Give me cover and I will give you the yards.',
  ],
  'Weapon doubt': [
    'Bolt home? All right.',
    'Just let me check it.',
    'Come on, old thing.',
    'Please work this time.',
    'One look at the feed.',
    'Don’t you dare click.',
    'I felt that catch. Check it.',
    'Give me a second with the magazine.',
    'If it fails now, I have nothing.',
    'Seat it. Seat it properly.',
    'Not now. Please not now.',
    'One more check. Then I trust it.',
  ],
  Purpose: [
    'Somebody still needs a hand.',
    'Keep him in the corner of my eye.',
    'I can do this bit for him.',
    'Stay where he can find me.',
    'One more useful thing, then rest.',
    'If he falls I want to be close enough.',
    'Keep him where I can reach him.',
  ],
  'Under fire': [
    'Down. Stay down.',
    'Find the sound. Then move.',
    'Not yet. Not into that.',
    'Breathe. The next one is coming.',
    'Keep something solid in front.',
    'Count the shots. Then move.',
    'Stay small until it lifts.',
  ],
}

function recall(b: Battle, u: Unit, t: Trace, line: string) {
  const words = b.revision >= 45 && inContact[t.kind]
  const thought = words ? '“' + words[Math.abs(u.s.id + u.s.ops) % words.length] + '” ' : ''
  const detail = source(t) + '. ' + thought + line
  u.reflection!.events.push({
    time: b.time,
    kind: t.kind,
    origin: t.day,
    ...(t.weapon ? { weapon: t.weapon } : {}),
    ...(t.peer == null ? {} : { peer: t.peer }),
    detail,
  })
  note(b, u, 'Judgment', nameOf(t), detail)
}
function available(u: Unit, kind: Pattern, id?: number) {
  if (
    !u.reflection ||
    u.down ||
    u.reserve ||
    u.reflection.events.some((e) => e.kind === kind && (id == null || e.peer === id))
  )
    return
  return strongest(u.s, kind, id)
}
export const canSteady = (p: Pattern) =>
  p === 'Under fire' || p === 'Weapon doubt' || p === 'War weariness'

// Use the last visible ally snapshot, never the unseen unit's current position.
function confidant(u: Unit, t: Trace) {
  const id = t.listener
  if (id == null || (u.social?.trust[id] ?? 50) < 40) return
  return u.mind.allies.find((a) => a.id === id && !a.busy && distance(a, u) <= 8)
}

function separated(b: Battle, u: Unit) {
  return !b.units.some(
    (v) =>
      v.side === u.side &&
      v !== u &&
      !v.down &&
      !v.reserve &&
      distance(v, u) <= 12 &&
      Math.abs((v.lift ?? 0) - (u.lift ?? 0)) < 0.6 &&
      sight(b.boxes, b.terrain, u, v, eyeHeight(u, b.time), eyeHeight(v, b.time)),
  )
}
export function incomingRecall(b: Battle, u: Unit, jump: boolean) {
  const state = u.reflection
  if (!state || u.down || u.reserve) return
  observePressure(u, 0)
  if (!jump) return
  if (separated(b, u)) {
    state.alone = true
    const alone = available(u, 'Isolation')
    if (alone) {
      const fear = Math.round(6 + alone.strength * 0.12)
      const previous = u.human.fear
      u.human.fear = clamp(previous + fear)
      u.duckUntil = Math.max(u.duckUntil, b.time + 0.55)
      recall(
        b,
        u,
        alone,
        'No friendly face within sight nearby. Fear +' +
          Math.round(u.human.fear - previous) +
          '. Ducked for 0.55 s.',
      )
    }
  }
  const hurt = available(u, 'Under fire')
  if (hurt) {
    const here = hurt.map === b.plan.mission.map
    const base = 0.15 + hurt.strength * 0.003 + (here ? 0.18 : 0)
    const response = b.revision >= 45 ? reactions[u.trait] : undefined
    const friend = response && confidant(u, hurt)
    // Judge the protection issued at deployment, not the unobserved
    // condition of individual plate zones after a shot.
    const vest = u.s.equipment?.armor
    const sound = u.s.plates && (!vest || Math.min(...vest.front, ...vest.back) >= 0.6)
    const plate = response && (hurt.incident === 'breach' || hurt.incident === 'stopped')
    let delay = response
      ? (base * response.duck + (plate && !sound ? 0.2 : 0)) * (friend ? 0.65 : 1)
      : base
    if (practice(b, u, 'Count to four', 'Cut the interruption from sudden fire by 20%.')) delay *= 0.8
    const seconds = friend ? 3 : 5
    if (response) state.shockUntil = b.time + seconds
    const was = u.stress
    u.stress = clamp(was + Math.round(2 + hurt.strength * 0.08 + (here ? 4 : 0)))
    u.aimed = u.burst = u.mind.carryAim = 0
    u.duckUntil = Math.max(u.duckUntil, b.time + delay)
    recall(
      b,
      u,
      hurt,
      (response ? '“' + reactionLine(u) + '” ' + response.effect + ' for ' + seconds + ' s. ' : '') +
        (friend ? 'Seeing ' + friend.name + ' after their talk shortened the reaction. ' : '') +
        (plate && !sound ? 'No sound plate set at issue. Stayed down longer. ' : '') +
        (here ? 'Back at ' + places[hurt.map] + '. ' : '') +
        'Sudden fire interrupted aim for ' +
        delay.toFixed(2) +
        ' s. Stress +' +
        Math.round(u.stress - was) +
        '.',
    )
  }
  const steady = available(u, 'Self-belief')
  if (steady) {
    const relief = Math.min(u.stress, Math.round(2 + steady.strength * 0.085))
    u.stress -= relief
    u.human.fear = clamp(u.human.fear - relief * 0.65)
    recall(b, u, steady, 'Remembered holding together under fire. Stress −' + Math.round(relief) + '.')
  }
  observePressure(u, 0)
}
export function casualtyRecall(b: Battle, u: Unit, mate: Unit, seen: boolean) {
  if (!seen || !u.reflection || u.down || u.reserve) return
  u.reflection.saw.add(mate.s.id)
  const t = available(u, 'Grief')
  if (u.panickedUntil > b.time) return
  if (!t && b.revision >= 45 && !mate.dead && mate.bleeding > 0.05 && u.kit) {
    const purpose = available(u, 'Purpose')
    if (purpose) {
      u.reflection.protectUntil = b.time + 9
      u.reflection.patient = mate.s.id
      u.nextAid = b.time
      recall(
        b,
        u,
        purpose,
        '“Hang on, ' + last(mate.s) + '.” Will look 3 m farther for a safe way to help for 9 s.',
      )
    }
  }
  if (!t) return
  const empathy = u.social!.values.Empathy
  const protective = empathy + u.s.stats.Composure - (u.s.outlook?.strain ?? 0) * 0.28 >= 65
  if (protective && !mate.dead && mate.bleeding > 0.05 && u.kit) {
    u.reflection.protectUntil = b.time + 9
    u.reflection.patient = mate.s.id
    u.nextAid = b.time
    recall(
      b,
      u,
      t,
      'Remembered ' +
        t.name +
        ' as ' +
        last(mate.s) +
        ' fell. Will look 3 m farther for a safe way to help for 9 s.',
    )
  } else {
    const prior = u.human.fear
    u.human.fear = clamp(prior + Math.round(5 + t.strength * 0.13))
    u.duckUntil = Math.max(b.time + 0.5, u.duckUntil)
    recall(
      b,
      u,
      t,
      'Seeing ' +
        last(mate.s) +
        ' fall brought back the loss of ' +
        t.name +
        '. Fear +' +
        Math.round(u.human.fear - prior) +
        '. Ducked for 0.50 s.',
    )
  }
}
export function cautionWith(b: Battle, u: Unit, id: number, normal: number) {
  if (!u.reflection) return normal
  const t = strongest(u.s, 'Doubt', id)
  if (!t) return normal
  const weight = Math.max(-22, normal - Math.round(4 + t.strength * 0.105))
  if (available(u, 'Doubt', id))
    recall(
      b,
      u,
      t,
      'Hesitated over ' + t.name + '’s radio call. Search priority ' + normal + ' → ' + weight + '.',
    )
  return weight
}
export function reassurance(u: Unit, id: number) {
  if (!u.reflection || (u.social?.trust[id] ?? u.s.trust?.[id] ?? 50) < 35) return 0
  const t = strongest(u.s, 'Safe hands', id)
  return t ? Math.round(2 + t.strength * 0.075) : 0
}
export function familiarHelp(b: Battle, u: Unit, v: Unit) {
  const bonus = reassurance(u, v.s.id)
  const t = available(u, 'Safe hands', v.s.id)
  if (t && bonus)
    recall(b, u, t, last(v.s) + ' helped before. Recognised his voice. Relief +' + bonus + '.')
  return bonus
}
export function nerveCost(u: Unit) {
  return u.reflection ? Math.round((u.s.outlook?.strain ?? 0) * 0.105) : 0
}
export function secondThoughts(b: Battle, u: Unit, target: { x: number; y: number }) {
  const t = available(u, 'Second thoughts')
  if (!t || b.time - u.lastThreat < 1.5 || distance(u, target) < 10) return 0
  const pause = Math.round(10 + t.strength * 0.32) / 100
  recall(b, u, t, 'Checked the target again before committing. Hesitation +' + pause.toFixed(2) + ' s.')
  return pause
}

// Short-lived priorities, applied only to options that the normal planner
// already considers. A startle neither creates a target nor orders a move.
const reactions = {
  Methodical: {
    duck: 1.05,
    lines: [
      'Back to the first step. Check the ground.',
      'Stop. Get my bearings first.',
      'One breath. Then start again.',
      'Name the drill. Then do the drill.',
      'Hands first. Panic after.',
    ],
    effect: 'Pauses to regroup',
    scores: { 'Hold position': 14, Advance: -6 },
    blocked: 'Hands know this one. Go through it in order.',
    clearance: -0.22,
    strain: 2,
  },
  Assertive: {
    duck: 0.72,
    lines: [
      'Get me a look at him. I can still shoot.',
      'Give me a clear shot this time.',
      'I’m through lying here. Where’s he firing from?',
      'I am not staying flat for this.',
      'Point me at it and get out of the way.',
    ],
    effect: 'Favours returning fire',
    scores: { Engage: 11 },
    blocked: 'Oh, come on! Work, damn you.',
    clearance: -0.12,
    strain: 6,
  },
  Watchful: {
    duck: 1,
    lines: [
      'Where did that come from? Check the sides.',
      'One sound at a time. Listen.',
      'Look round. What did I miss?',
      'That was closer than the last one.',
      'Don’t bunch up. Watch the gaps.',
    ],
    effect: 'Favours checking contacts',
    scores: { 'Check contact': 16, 'Recheck sector': 13 },
    blocked: 'Eyes down for a second. What am I missing?',
    clearance: 0.12,
    strain: 4,
  },
  Cautious: {
    duck: 1.42,
    lines: [
      'Lower. There’s room to get lower.',
      'Something solid. Anything solid.',
      'Get down before it starts up again.',
      'I can wait this out. I cannot outrun it.',
      'Keep your head below the noise.',
    ],
    effect: 'Favours shelter',
    scores: { 'Seek cover': 14, 'Use cover': 14, Advance: -10 },
    blocked: 'Don’t drop it. Please don’t drop it.',
    clearance: 0.32,
    strain: 7,
  },
  Protective: {
    duck: 0.9,
    lines: [
      'Who’s still out? Let me cover them.',
      'Anybody need a hand?',
      'Please let them all be down.',
      'Call if you are hit. I am listening.',
      'Stay where I can reach you.',
    ],
    effect: 'Favours helping the team',
    scores: { 'Watch teammate': 16, 'Check request': 15, 'Cover advance': 12 },
    blocked: 'Hold up, I can’t cover you!',
    clearance: 0.05,
    strain: 5,
  },
}

export function responseToFire(trait: Unit['trait']) {
  return reactions[trait].effect
}
function reactionLine(u: Unit) {
  const lines = reactions[u.trait].lines
  const prior = u.reflection!.events.filter(
    (e) => e.kind === 'Under fire' || e.kind === 'Trauma reminder',
  ).length
  return lines[Math.abs(u.s.id + u.s.ops + prior) % lines.length]
}

export function traumaReminder(b: Battle, u: Unit) {
  const state = u.reflection
  if (!state || state.shockUntil > b.time || u.down || u.reserve) return
  const r = reactions[u.trait]
  state.shockUntil = b.time + 5
  const detail = '“' + reactionLine(u) + '” Previous trauma interrupted aim. ' + r.effect + ' for 5 s.'
  state.events.push({ kind: 'Trauma reminder', origin: 0, time: b.time, detail })
  note(b, u, 'Judgment', 'Trauma reminder', detail)
}

export function memoryPriorities(
  b: Battle,
  u: Unit,
  title: string,
  factors: Record<string, number>,
  unsupported: boolean,
) {
  const state = u.reflection
  if (!state || u.down || u.reserve || u.panickedUntil > b.time) return
  if (state.shockUntil > b.time) {
    const scores: Record<string, number> = reactions[u.trait].scores
    const value = scores[title.startsWith('Engage') ? 'Engage' : title]
    if (value) factors['After sudden fire'] = value
  }
  if (!unsupported || (title !== 'Advance' && title !== 'Seek cover' && title !== 'Use cover')) return
  const weary = strongest(u.s, 'War weariness')
  if (!weary) return
  const friend = confidant(u, weary)
  const penalty = Math.round(
    (4 + weary.strength * 0.1 + (u.trait === 'Cautious' ? 3 : 0)) * (friend ? 0.5 : 1),
  )
  factors['War weariness'] = title === 'Advance' ? -penalty : penalty
  if (available(u, 'War weariness'))
    recall(
      b,
      u,
      weary,
      (friend ? '“There’s ' + friend.name + '.” Their talk halved the penalty. ' : '') +
        'No covering fire. Advance −' +
        penalty +
        ', shelter +' +
        penalty +
        '.',
    )
}

export function purposeGuard(b: Battle, u: Unit, reason: string) {
  const t = available(u, 'Purpose')
  if (t) recall(b, u, t, '“Take your time. I’ve got this side.” ' + reason + '.')
}

// Resolve the reaction before recording the clearing time. Never roll again,
// clear the fault here, or put a round back into the chamber.
export function reactToFault(b: Battle, u: Unit) {
  const state = u.reflection
  if (!state || !u.fault || u.down || u.reserve) return
  const r = reactions[u.trait]
  const repeated = u.jams > 0 || !!weaponMemory(u.s)
  const tension = repeated ? 3 : 0
  const stress = u.stress
  const delay = u.jam
  u.stress = clamp(stress + r.strain + tension)
  const chalk = practice(b, u, 'Chalk mark', 'Cleared the fault 0.25 s sooner.')
  u.jam = Math.max(0.35, delay + r.clearance + (repeated ? 0.15 : 0) - (chalk ? 0.25 : 0))
  observePressure(u, 0)
  const line = u.jams ? 'Again? I just cleared it.' : r.blocked
  const detail =
    '“' +
    line +
    '” ' +
    u.fault +
    ' · ' +
    weaponKey(u.s) +
    '. Stress +' +
    Math.round(u.stress - stress) +
    '. Clearance ' +
    delay.toFixed(2) +
    ' → ' +
    u.jam.toFixed(2) +
    ' s.'
  state.fault = u.fault
  state.events.push({ kind: 'Stoppage', origin: 0, time: b.time, detail, weapon: weaponKey(u.s) })
  note(b, u, 'Judgment', 'Stoppage', detail)
}

export function checkWeapon(b: Battle, u: Unit, target: Unit) {
  const state = u.reflection
  if (
    !state ||
    u.down ||
    u.reserve ||
    u.burst ||
    u.mind.team.covering != null ||
    b.time - u.lastThreat < 1.5 ||
    distance(u, target) < 12 ||
    u.mind.weapon?.haste
  )
    return false
  if (state.checkUntil > b.time) return true
  if (state.checkUntil || u.shots >= 3) return false
  const t = weaponMemory(u.s)
  if (!t) return false
  const friend = confidant(u, t)
  const delay = (0.1 + t.strength * 0.003 + (u.trait === 'Cautious' ? 0.1 : 0)) * (friend ? 0.5 : 1)
  state.checkUntil = b.time + delay
  recall(
    b,
    u,
    t,
    (friend ? 'Seeing ' + friend.name + ' after their talk halved the pause. ' : '') +
      'Checked ' +
      weaponKey(u.s) +
      ' before firing. Paused for ' +
      delay.toFixed(2) +
      ' s.',
  )
  return true
}
