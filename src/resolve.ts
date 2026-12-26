import { leaving } from './withdrawal'
// Only field observations and the frozen briefing reach these decisions.
// Reading a plan, listing a target or scoring a route records nothing.
import { clamp, last } from './model'
import { note } from './psychology'
import type { Battle, Unit } from './sim'

export type FieldTie = {
  name: string
  day: number
  circle?: boolean
  heat?: number
  previous?: boolean
  feud?: boolean
  cause?: string
  incident?: import('./loyalties').Grudge['cause']
  chasing?: number
  loyalty?: number
  reason?: string
}
export type Allegiance = { peers: Record<number, FieldTie>; discipline: number }
export const motives = [
  'Aimed at teammate',
  'Turned on teammate',
  'Lowered weapon',
  'Witnessed attack',
  'Called out',
  'Ignored warning',
  'Insubordination',
  'Mutiny',
  'Refused order',
  'Refusal heard',
  'Risked rescue',
  'Rivalry',
  'Grudge',
  'Clique',
] as const
export type Motive = (typeof motives)[number]
export const relation = (u: Unit, id: number) => u.reflection?.ties?.peers[id]

// A bystander can care about either man, including the one holding the
// rifle. Share this check with the briefing. Sight and nerve come later.
export function reasonToIntervene(ties: Allegiance | undefined, a: number, b: number) {
  if (!ties) return
  const friend = [ties.peers[a], ties.peers[b]].sort((x, y) => (y?.loyalty ?? 0) - (x?.loyalty ?? 0))[0]
  if (friend?.loyalty && friend.reason)
    return { name: friend.name, loyalty: friend.loyalty, reason: friend.reason }
}

export function acted(b: Battle, u: Unit, id: number, kind: Motive, detail: string) {
  const state = u.reflection
  if (!state || u.down || u.reserve || state.events.some((e) => e.kind === kind && e.peer === id)) return
  state.events.push({ time: b.time, kind, detail, origin: relation(u, id)?.day ?? 0, peer: id })
  note(b, u, 'Judgment', kind, detail)
  return true
}
export function resisting(b: Battle, u: Unit) {
  const r = u.squad.refusal
  return !!r && (r.until == null || b.time < r.until) && r.from === u.squad.commander && !leaving(b, u)
}
export function refuse(b: Battle, u: Unit, from: number, hold: boolean) {
  const state = u.reflection
  if (
    !state?.ties ||
    !u.social ||
    u.side ||
    from === u.s.id ||
    hold ||
    b.order === 'Hold' ||
    b.war?.retreat ||
    u.down ||
    u.reserve
  )
    return false
  if (resisting(b, u)) return true
  if (
    u.stunnedUntil > b.time ||
    u.panickedUntil > b.time ||
    u.pinned ||
    u.aid ||
    u.drag ||
    u.human.response?.kind === 'Frozen' ||
    u.mind.team.duty != null ||
    u.mind.team.covering != null ||
    u.mind.team.support != null ||
    state.events.some((e) => e.kind === 'Refused order')
  )
    return false
  const leader = relation(u, from)
  const heat = leader?.heat ?? 0
  // A visible stop signal can tip a fence-sitter. It tells him nothing
  // about the other man's grievance or the leader's actual position.
  const friend = u.mind.allies.find((a) => a.stopping && relation(u, a.id)?.circle)
  // A visible public break can draw in a friend. The observer weighs his
  // own loyalties and sees a signal, never the other soldier's memories.
  const back =
    b.revision >= 51 &&
    u.mind.allies.find(
      (a) => a.rebelAgainst === from && relation(u, a.id)?.circle && !relation(u, a.id)?.heat,
    )
  const pressure = b.time - u.lastThreat < 3 || u.mind.contacts.some((v) => v.visible) || u.stress >= 30
  const trust =
    u.social.trust[from] ?? u.s.trust?.[from] ?? (u.s.id < 2 && from === 1 - u.s.id ? 65 : 50)
  const joins =
    !!back &&
    pressure &&
    !leader?.loyalty &&
    trust < 60 &&
    (u.social.trust[back.id] ?? u.s.trust?.[back.id] ?? 50) -
      trust +
      (relation(u, back.id)?.loyalty ?? 0) * 4 +
      heat * 0.4 +
      u.social.values.Cooperation * 0.18 +
      u.stress * 0.25 >=
      17 + state.ties.discipline
  if (!joins && heat < 25 && !(friend && trust < 50 && pressure)) return false
  // A close round while the same officer orders another crossing brings
  // back the particular failure. Seeing a contact alone is not a repeat.
  const exposedAgain = leader?.incident === 'Broken cover' && b.time - u.lastThreat < 2.3
  const cost =
    heat +
    (exposedAgain ? Math.min(16, heat * 0.35) : 0) +
    (50 - trust) * 0.65 +
    u.stress * 0.38 +
    (pressure ? 18 : 0) +
    (b.order === 'Advance' ? 12 : 0) +
    (friend ? 38 : 0) +
    (b.revision >= 51 && leader?.previous ? 10 : 0)
  const obedience = 46 + state.ties.discipline * 1.15 + u.social.values.Cooperation * 0.16
  if (!joins && (cost < obedience || (!pressure && b.order !== 'Advance'))) return false
  const breaks =
    b.revision >= 51 &&
    (joins ||
      exposedAgain ||
      leader?.previous ||
      (heat >= 50 && trust < 35) ||
      (heat >= 25 && cost - obedience >= 22))
  const duration = clamp(3 + Math.round((cost - obedience) / 10), 3, 8)
  u.squad.refusal = breaks
    ? { from, ...(joins && { backing: back.id }) }
    : { from, until: b.time + duration }
  if (breaks) u.squad.guide = undefined
  u.squad.order = undefined
  u.advancing = false
  u.path = []
  u.mind.options = []
  u.nextThink = 0
  const name = leader?.name ?? last(b.units.find((v) => !v.side && v.s.id === from)!.s)
  const lines = {
    'Witnessed attack': [
      'I saw what you did to him. I’m staying here.',
      'I’m not turning my back on you.',
    ],
    'Deliberate fire': ['Keep that rifle where I can see it.', 'You took aim. I saw you.'],
    Recriminations: ['We settled this in the yard.', 'I’ve had enough of taking the blame.'],
    'Friendly fire': [
      'You want me to walk in front of your gun again?',
      'I’ll go when I can see where your barrel is pointing.',
    ],
    'Broken cover': [
      'You left me out there once. Find someone else.',
      'You said you had me covered last time. I remember the silence.',
    ],
    'Walked away': [
      'I took my turn when you wouldn’t. Yours now.',
      'You left a gap last time. You can fill this one.',
    ],
    'Left out': [
      'Now you’ve got a place for me?',
      'I seem to be the first man you think of when it’s time to cross.',
    ],
    'Took sides': [
      'I heard what happened the last time somebody trusted you.',
      'I’ve heard enough about your idea of cover.',
    ],
    Upstaged: ['Go on then. I’ll watch you do it.', 'Let’s see how far you get without me.'],
    Friction: [
      'I meant what I said in the yard. I’m staying put.',
      'I’m done letting you set the pace.',
    ],
    Theft: [
      'You had your hand in my things. I’m staying where I can see you.',
      'Count your money. Then count mine.',
    ],
    'False accusation': [
      'You called me a thief in front of them all. I’m still here.',
      'You owe me a sentence, and you know which one.',
    ],
    'Fist fight': ['We can finish it here if you like.', 'My jaw still clicks when I think about you.'],
    'Unpaid debt': [
      'I’ll stay until I’m paid, then.',
      'You owe me money. You don’t get to give me orders as well.',
    ],
    'Gave him away': [
      'I told you one thing. One. Everybody knows it now.',
      'Go on, tell them about this as well.',
    ],
    'Made a fool of him': ['Have your laugh. I’m staying.', 'Is this one a joke too?'],
    'Broke his work': [
      'You burned it. I’m not going anywhere with you.',
      'It took me nine nights. It took you a minute.',
    ],
  }
  const line = joins
    ? '“' + back.name + ' has put his hand up. You’ll have to write both our names down.”'
    : friend
      ? '“I can see ' + friend.name + ' waving me down. I’m staying with him.”'
      : exposedAgain
        ? '“Hear that? That’s when your gun went quiet last time. I’m staying here.”'
        : '“' +
          (leader?.incident
            ? lines[leader.incident][Number(u.social.values.Initiative >= 50)]
            : 'I heard you, ' + name + '. You go first.') +
          '”'
  const detail =
    (leader?.cause ? leader.cause + '. ' : '') +
    line +
    ' Refused ' +
    name +
    (breaks
      ? '’s command. Will defend this position until relieved or withdrawn.'
      : '’s move. Holding for ' + duration + ' s.')
  acted(b, u, from, 'Refused order', detail)
  if (breaks) {
    const kind = joins ? 'Mutiny' : 'Insubordination'
    acted(b, u, joins ? back.id : from, kind, detail)
    b.log(b.name(u) + ' · ' + kind + ' · rejecting ' + name + '’s command', 'neutral', u)
  } else b.log(b.name(u) + ' · Refused ' + name + '’s move · holding ' + duration + ' s', 'neutral', u)
  return true
}

export function responseBias(u: Unit, id: number) {
  const rel = relation(u, id)
  return !rel ? 0 : (rel.circle ? 4 : 0) - Math.round((rel.heat ?? 0) * 0.12)
}
export function weighVoice(b: Battle, u: Unit, id: number, base: number) {
  const rel = relation(u, id)
  if (!rel || (!rel.heat && !rel.circle)) return base
  const next = clamp(base + responseBias(u, id), -18, 18)
  if (next !== base)
    acted(
      b,
      u,
      id,
      next < base ? 'Grudge' : 'Clique',
      rel.name +
        ' · ' +
        (next < base ? rel.cause : 'A familiar voice from his circle') +
        '. Search priority ' +
        base +
        ' → ' +
        next +
        '.',
    )
  return next
}
export function rivalry(u: Unit) {
  if (!u.reflection?.ties) return
  return u.mind.allies.find(
    (a) =>
      a.stride &&
      !a.busy &&
      relation(u, a.id)?.chasing &&
      (a.x - u.x) * (u.goal.x - u.x) + (a.y - u.y) * (u.goal.y - u.y) > 0 &&
      a.stride.x * (u.goal.x - u.x) + a.stride.y * (u.goal.y - u.y) > 0,
  )
}
export function loyalty(u: Unit, id: number) {
  const t = relation(u, id)
  if (!t?.loyalty) return 0
  return clamp(t.loyalty + (u.trait === 'Protective' ? 1 : u.trait === 'Cautious' ? -1 : 0), 1, 10)
}
export function hazard(b: Battle, u: Unit, p: Unit, why: string) {
  const rel = relation(u, p.s.id)
  if (!rel?.loyalty) return
  const quote =
    rel.reason === 'We always eat together'
      ? '“Somebody’s got to bring him back for supper.”'
      : rel.reason?.startsWith('He saved')
        ? '“He did it for me. I remember exactly what it cost him.”'
        : rel.circle
          ? '“I couldn’t go back and tell the others I’d sat here.”'
          : '“I know how far it is. I’m going.”'
  if (acted(b, u, p.s.id, 'Risked rescue', rel.name + ' · ' + rel.reason + '. ' + why + ' ' + quote))
    b.log(b.name(u) + ' · Risked a rescue for ' + last(p.s), 'neutral', u)
}
