import { headCount } from './aftermath'
import { roll } from './instinct'
import { refuse, acted, resisting } from './resolve'
import { takingRefuge } from './human'
import { recordSignal } from './signals'
import { confidenceIn } from './social'
import { recordDirection, succession } from './command'
import { adjustSlot } from './formation'
export { formationPoint } from './formation'
import { clear, distance, sight, type Point } from './arena'
import { familiarity, knownDown } from './cooperation'
import { clamp, last, lifelike, random, weaponFamily, seasoned } from './model'
import { stopNear } from './plays'
import { speak } from './voice'
import { experience, note, reaction, strain } from './psychology'
import type { Battle, Unit } from './sim'

type Formation = 'Column' | 'Wedge' | 'Line' | 'Hold'
export type SquadIntent = 'Bound' | 'Base of fire' | 'Flank' | 'Hold' | 'Break'
// A call the whole squad works to for a while, with a place for some men.
export type Play = {
  intent: SquadIntent
  until: number
  // When the call itself ran out, once a man has stayed on longer.
  called?: number
  point?: Point
  // How far this man has got with it.
  state?: 'Started' | 'Arrived' | 'Dropped'
  startedAt?: number
  // The second half waits until then before it goes.
  after?: number
  // Where the leader said the enemy is.
  at?: Point
  // The same place, for the men who stay and shoot, and how often they have.
  aim?: Point
  bursts?: number
}
type Direction = {
  sent: number
  due: number
  from: number
  formation: Formation
  interval: number
  point?: Point
  adjusted?: Point
  repeated?: boolean
  misheard: boolean
  intent?: SquadIntent
  play?: Play
  // The slot was accepted, or found to be no use from here.
  taken?: boolean
  dropped?: boolean
}
type Reply = { from: number; sent: number; due: number; repeat: boolean; declined?: boolean }
type Listener = { id: number; point?: Point; reply?: 'Confirmed' | 'Repeated' | 'Declined'; at?: number }
type Distress = { patient: number; from: string; sent: number; due: number }
export interface SquadState {
  // The leader's own running plan. He sticks to it unless something breaks.
  plan?: Play & { losses: number; points: Map<number, Point>; later?: Map<number, number> }
  commander: number
  ready: number
  nextCall: number
  lastChange: number
  cohesion: number
  refusal?: { from: number; until?: number; backing?: number }
  status:
    'Refusing' | 'Assembling' | 'Linked' | 'Unclear' | 'Scattered' | 'Initiative' | 'Taking command'
  listeners: Listener[]
  replies: Reply[]
  history: { at: number; title: string; detail: string }[]
  guide?: { id: number; due: number; active: boolean }
  lastRally: number
  lastRepeat: number
  repeat?: Direction
  pending?: Direction
  order?: Direction
  reports: Distress[]
  casualties: Map<number, number>
  lastHeard: number
  errors: number
}
export function squadState(): SquadState {
  return {
    commander: -1,
    listeners: [],
    replies: [],
    history: [],
    lastRally: -1,
    lastRepeat: -1,
    ready: 0,
    nextCall: 0,
    lastChange: -1,
    cohesion: 65,
    status: 'Assembling',
    lastHeard: 0,
    reports: [],
    casualties: new Map(),
    errors: 0,
  }
}

export const coordinated = (b: Battle, u: Unit) => b.plan.coordination?.[u.side] !== 'Pairs'
export const trust = (u: Unit, id: number) =>
  u.social ? confidenceIn(u, id) : clamp(60 + familiarity(u, id) * 8)
export function inCommand(b: Battle, u: Unit) {
  return (
    !u.down &&
    !u.reserve &&
    !takingRefuge(u) &&
    !u.mind.unaware &&
    (!coordinated(b, u) ||
      (u.squad.ready <= b.time && u.panickedUntil <= b.time && u.stunnedUntil <= b.time))
  )
}

function record(b: Battle, u: Unit, title: string, detail: string) {
  const log = u.squad.history
  log.unshift({ at: b.time, title, detail })
  if (log.length > 16) log.pop()
}

function change(b: Battle, u: Unit, status: SquadState['status'], title: string, detail: string) {
  u.squad.status = status
  u.squad.lastChange = b.time
  record(b, u, title, detail)
  note(b, u, 'Action', title, detail)
}

export function succeed(b: Battle, fallen: Unit) {
  const next = succession(b, fallen)
  if (!next) return
  b.net('Takeover', next, 'Relieved ' + last(fallen.s))
  b.log(b.name(next) + ' takes command', 'neutral', next)
  if (lifelike(b)) next.mind.takingOver = { from: fallen.s.id, at: b.time }
  if (seasoned(b) && coordinated(b, next) && !knownDown(next, fallen.s.id))
    next.mind.unaware = { from: fallen.s.id, at: b.time, pause: next.squad.ready - b.time }
  if (coordinated(b, next)) {
    const pause = next.squad.ready - b.time
    const prepared = b.plan.deputies?.[next.side] === next.s.id && !b.handovers.at(-1)?.bypassed
    change(
      b,
      next,
      'Taking command',
      'Taking command',
      last(fallen.s) +
        ' is down. ' +
        (prepared ? 'Named deputy. ' : '') +
        'Allow ' +
        pause.toFixed(1) +
        's to reorganize.',
    )
  }
  return next
}
// A witness can call for aid. Receipt does not grant sight of the casualty,
// reveal wound severity or bypass the helper's proximity and route checks.
export function callForAid(b: Battle, witness: Unit, patient: Unit) {
  if (
    !coordinated(b, witness) ||
    witness.s.equipment?.radio === false ||
    b.plan.radio?.[witness.side] === 'Silent' ||
    witness.panickedUntil > b.time ||
    witness.stunnedUntil > b.time
  )
    return
  for (const v of b.units) {
    if (
      v.s.equipment?.radio === false ||
      v.side !== witness.side ||
      v.reserve ||
      v.down ||
      v === witness
    )
      continue
    const d = distance(v, witness)
    if (d > 30) continue
    v.squad.reports.push({
      patient: patient.s.id,
      from: last(witness.s),
      sent: b.time,
      due: b.time + 0.25 + d * 0.018 + witness.stress * 0.008 + reaction(v),
    })
  }
}

// The leader picks a contact drill from his own sightings and the player's
// posture. Hold and Advance still bind the choice.
function chooseIntent(b: Battle, leader: Unit, threat: boolean): SquadIntent {
  const mode = b.mode(leader)
  if (mode === 'Hold') return 'Hold'
  const contact = leader.mind.contacts.find((c) => b.time - c.at < 4)
  if (!threat || !contact) return 'Bound'
  const pressed = leader.pinned || leader.stress > 56 || leader.human.fear > 42
  if (mode !== 'Advance' && pressed) return 'Break'
  if (mode !== 'Advance' && leader.stress > 48 && !leader.cover) return 'Hold'
  const lateral = Math.abs(contact.y - leader.y) > 6
  if (lateral && (leader.cover || contact.visible)) return 'Flank'
  if (mode === 'Advance') return 'Bound'
  return 'Base of fire'
}

// Stay with a call long enough for men to act on it. A new casualty, a
// pinned leader or a lost enemy ends it early.
function commitIntent(b: Battle, leader: Unit, threat: boolean): SquadIntent {
  const s = leader.squad
  const losses = s.casualties.size + leader.mind.witnessed.size
  const contact = leader.mind.contacts.find((c) => b.time - c.at < 5)
  const old = s.plan
  if (
    old &&
    contact &&
    b.time < old.until &&
    losses === old.losses &&
    b.mode(leader) !== 'Hold' &&
    (old.intent === 'Break' ? b.mode(leader) !== 'Advance' : !leader.pinned)
  )
    return old.intent
  const intent = chooseIntent(b, leader, threat)
  s.plan = undefined
  if (!threat || !contact || intent === 'Hold') return intent
  const plan: NonNullable<SquadState['plan']> = {
    intent,
    until: b.time + (intent === 'Break' ? 10 : 14),
    losses,
    points: new Map<number, Point>(),
    ...(seasoned(b) ? { at: { x: contact.x, y: contact.y } } : {}),
  }
  s.plan = plan
  const away = Math.atan2(leader.y - contact.y, leader.x - contact.x)
  const team = b.units.filter(
    (v) =>
      v.side === leader.side &&
      !v.reserve &&
      v.convoyIndex == null &&
      !knownDown(leader, v.s.id) &&
      distance(v, leader) < (seasoned(b) ? 34 : 24),
  )
  const send = (v: Unit, x: number, y: number, reach: number) => {
    const p = stopNear(b, v, { x, y }, contact, plan.points.values(), intent)
    if (!p || distance(v, p) > reach || distance(p, contact) < 9) return false
    plan.points.set(v.s.id, p)
    return true
  }
  if (intent === 'Break') {
    for (const v of team) send(v, v.x + Math.cos(away) * 9, v.y + Math.sin(away) * 9, 16)
    if (seasoned(b)) {
      // Every other man stays until the rest have gone.
      const going = team
        .filter((v) => plan.points.has(v.s.id))
        .sort((a, c) => distance(a, contact) - distance(c, contact) || a.slot - c.slot)
      plan.later = new Map(
        going
          .filter((_, i) => i % 2)
          .map((v) => [v.s.id, b.time + 3 + 1.2 * roll(b, v, 640 + b.time * 4)]),
      )
      if (plan.later.size) plan.until += 3
    }
    if (plan.points.size) speak(b, leader, 'back')
  } else if (intent === 'Flank' && distance(leader, contact) > 16 && team.length >= 3) {
    // Two men go wide on the side they already stand on. The rest shoot.
    const side = (v: Unit) => Math.cos(away) * (v.y - leader.y) - Math.sin(away) * (v.x - leader.x)
    const movers = team
      .filter((v) => v !== leader && v.s.role !== 'Guard' && weaponFamily(v.s.gun) < 2 && !v.lift)
      .sort((a, c) => Math.abs(side(c)) - Math.abs(side(a)) || a.slot - c.slot)
    const hand = Math.sign(movers[0] ? side(movers[0]) : 0) || 1
    const range = distance(leader, contact)
    for (const [i, v] of movers.slice(0, 2).entries())
      for (const [turned, share] of [
        [0.95, 0.7],
        [0.7, 0.8],
        [0.7, 0.55],
        [0.45, 0.75],
      ]) {
        const angle = away + hand * turned
        const reach = Math.max(12, range * share) + i * 3
        const x = contact.x + Math.cos(angle) * reach,
          y = contact.y + Math.sin(angle) * reach
        // A few steps is no manoeuvre, and half the map is too far.
        if (distance(v, { x, y }) > 5 && send(v, x, y, 28)) break
      }
    if (plan.points.size) speak(b, leader, 'flank')
  }
  // Nobody can get round. Do not announce something nobody will do.
  if (seasoned(b) && intent === 'Flank' && !plan.points.size) {
    s.plan = undefined
    return 'Base of fire'
  }
  return intent
}

function dispatch(b: Battle, leader: Unit) {
  const s = leader.squad
  s.nextCall = b.time + 3.2 - leader.s.stats.Leadership * 0.04
  s.listeners = []
  const roster = b.units.filter(
    (v) => v.side === leader.side && !v.reserve && !knownDown(leader, v.s.id),
  )
  // Radio silence and reports-only allow short visual signals.
  const visual =
    leader.s.equipment?.radio === false || (b.plan.radio?.[leader.side] ?? 'Full') !== 'Full'
  // A return leg can reverse either squad's approach. Continuing to issue
  // slots toward the old front can repeatedly pull a carrier behind cover.
  const forward = leader.side ? -1 : 1
  const sign =
    b.plan.operation?.revision && b.leg ? Math.sign(b.center.x - leader.x) || forward : forward
  const x = leader.x + sign * 10
  // Preserve the approach lane while converging on the objective.
  const route = leader.side ? b.plan.adversary?.route : b.plan.route
  const y =
    b.center.y +
    (route === 'North' ? -11 : route === 'South' ? 11 : 0) * clamp(((b.center.x - x) * sign) / 32, 0, 1)
  const narrow = [-4, 0, 4].some(
    (offset) => !clear(b.boxes, { x: leader.x, y: y + offset }, { x, y: y + offset }, 0, 0.42),
  )
  const threat = leader.mind.contacts.some((c) => b.time - c.at < 3) || b.time - leader.lastThreat < 3
  const formation: Formation =
    b.mode(leader) === 'Hold' ? 'Hold' : narrow ? 'Column' : threat ? 'Line' : 'Wedge'
  const intent = lifelike(b)
    ? commitIntent(b, leader, threat)
    : b.revision >= 63
      ? chooseIntent(b, leader, threat)
      : undefined
  if (intent) leader.mind.intent = intent === 'Hold' ? undefined : intent
  const interval = formation === 'Column' ? 2 : formation === 'Hold' ? 0 : threat ? 4.6 : 3.4
  let addressed = false
  for (const [i, v] of roster.entries()) {
    const local = visual || v.s.equipment?.radio === false
    const d = distance(v, leader)
    if (
      v !== leader &&
      (local ? d > 9 || !clear(b.boxes, leader, v, 1.55) : d > 14 + leader.s.stats.Leadership * 1.8)
    )
      continue
    const lane = (i % 6) - (Math.min(6, roster.length) - 1) / 2
    const column = formation === 'Column'
    const depth = column ? (i % 6) * interval : formation === 'Wedge' ? Math.abs(lane) * 1.65 : 0
    const point = {
      x: x - sign * (depth + Math.floor(i / 6) * 3),
      y: y + (column ? Math.floor(i / 6) * 2 : lane * interval),
    }
    const slot = formation === 'Hold' ? undefined : point
    if (v !== leader && !local) s.listeners.push({ id: v.s.id, point: slot })
    if (v.down) continue
    if (v !== leader) addressed = true
    const wait = v === leader ? 0 : 0.25 + d * 0.018 + leader.stress * 0.008 + reaction(v)
    // Independent seed: inspecting a call never advances the combat RNG.
    const roll = random(
      b.plan.mission.seed ^ Math.imul(b.tick + 1, 0x9e3779b1) ^ Math.imul(v.s.id + 1, 0x85ebca6b),
    )()
    const risk = clamp(
      strain(v) * 0.32 +
        leader.stress * 0.002 +
        d * 0.003 -
        leader.s.stats.Leadership * 0.006 -
        familiarity(v, leader.s.id) * 0.018 -
        (v.social ? (trust(v, leader.s.id) - 50) * 0.0015 : 0),
      0,
      0.65,
    )
    v.squad.pending = {
      from: leader.s.id,
      sent: b.time,
      due: b.time + wait,
      formation,
      interval,
      point: slot,
      misheard: v !== leader && formation !== 'Hold' && roll < risk,
      intent,
      ...(s.plan
        ? {
            play: {
              intent: s.plan.intent,
              until: s.plan.until,
              point: s.plan.points.get(v.s.id),
              ...(seasoned(b) ? { at: s.plan.at, after: s.plan.later?.get(v.s.id) } : {}),
              ...(seasoned(b) && s.plan.points.size ? { aim: s.plan.at } : {}),
            },
          }
        : {}),
    }
  }
  if (addressed && s.pending) recordSignal(leader, b.time, s.pending, visual || s.listeners.length === 0)
}

// A reply belongs to one broadcast. Neither the request nor the leader's
// clarification changes the other soldier's knowledge until delivery.
function answer(b: Battle, u: Unit, order: Direction, declined = false) {
  if (
    u.s.equipment?.radio === false ||
    order.from === u.s.id ||
    (b.plan.radio?.[u.side] ?? 'Full') !== 'Full' ||
    u.panickedUntil > b.time
  )
    return false
  const leader = b.units.find((v) => v.side === u.side && v.s.id === order.from)
  if (
    !leader ||
    leader.s.equipment?.radio === false ||
    distance(u, leader) > 14 + leader.s.stats.Leadership * 1.8
  )
    return false
  // A sender cannot tell whether an unwitnessed casualty heard the reply.
  if (leader.down) return true
  leader.squad.replies.push({
    from: u.s.id,
    sent: order.sent,
    repeat: order.misheard,
    ...(declined ? { declined: true } : {}),
    due: b.time + 0.2 + distance(u, leader) * 0.018 + u.stress * 0.005,
  })
  return true
}

function handleReplies(b: Battle, leader: Unit) {
  const s = leader.squad
  const order = s.order
  for (const r of s.replies) {
    if (r.due > b.time || !order || order.sent !== r.sent || knownDown(leader, r.from)) continue
    const listener = s.listeners.find((v) => v.id === r.from)
    if (!listener) continue
    const v = b.units.find((v) => v.side === leader.side && v.s.id === r.from)!
    const d = distance(v, leader)
    if (r.declined) {
      listener.reply = 'Declined'
      listener.at = b.time
      if (acted(b, leader, r.from, 'Refusal heard', last(v.s) + ' declined the move. Cohesion −12.')) {
        s.cohesion = clamp(s.cohesion - 12)
        record(b, leader, last(v.s) + ' refused', 'Do not count on him for this move.')
      }
      continue
    }
    if (!r.repeat) {
      listener.reply = 'Confirmed'
      listener.at = b.time
      continue
    }
    if (d > 14 + leader.s.stats.Leadership * 1.8 || listener.reply || b.time >= s.nextCall) continue
    listener.reply = 'Repeated'
    listener.at = s.lastRepeat = b.time
    record(b, leader, 'Repeated to ' + last(v.s), order.formation + ' · Requested clarification')
    // Repeat only the original assignment. A subsequent broadcast supersedes it.
    if (v.down) continue
    v.squad.repeat = {
      from: leader.s.id,
      sent: r.sent,
      formation: order.formation,
      interval: order.interval,
      point: listener.point,
      repeated: true,
      misheard: false,
      intent: order.intent,
      play: order.play && {
        ...order.play,
        point: s.plan?.points.get(r.from),
        // His own turn, and nothing of how far the leader has got with it.
        ...(seasoned(b) && {
          after: s.plan?.later?.get(r.from),
          until: order.play.called ?? order.play.until,
          called: undefined,
          state: undefined,
          startedAt: undefined,
          bursts: undefined,
        }),
      },
      due: b.time + 0.25 + d * 0.018 + leader.stress * 0.008 + reaction(v) * 0.5,
    }
  }
  s.replies = s.replies.filter((r) => r.due > b.time)
}

function receive(b: Battle, u: Unit, order: Direction) {
  const s = u.squad
  if (knownDown(u, order.from) || b.time - order.sent > 4) return
  s.lastHeard = b.time
  s.commander = order.from
  if (order.from !== u.s.id)
    recordSignal(u, b.time, order, (b.plan.radio?.[u.side] ?? 'Full') !== 'Full')
  if (
    s.refusal &&
    (s.refusal.from !== order.from || (s.refusal.until != null && order.formation === 'Hold'))
  )
    delete s.refusal
  if (s.refusal && s.refusal.until == null && resisting(b, u)) {
    // Acknowledging an instruction to stay put does not restore command.
    if (!order.misheard) answer(b, u, order, order.formation !== 'Hold')
    return
  }
  const declined = !order.misheard && refuse(b, u, order.from, order.formation === 'Hold')
  const replied = answer(b, u, order, declined)
  if (declined) {
    recordDirection(b, u, order.from)
    if (s.status !== 'Refusing')
      change(
        b,
        u,
        'Refusing',
        'Refused order',
        replied ? 'Told the leader he will not move.' : 'Holding back. No reply sent.',
      )
    return
  }
  if (order.misheard) {
    if (replied) s.lastRepeat = b.time
    s.errors++
    s.order = undefined
    change(
      b,
      u,
      'Unclear',
      'Misheard direction',
      'Heard a call to slow down instead of ' +
        order.formation.toLowerCase() +
        (replied ? '. Asked for a repeat.' : '. Waiting for a new direction.'),
    )
    return
  }
  const changed =
    s.status !== 'Linked' || s.order?.formation !== order.formation || s.order?.from !== order.from
  if (order.point) order.adjusted = adjustSlot(b, u, order.point)
  s.order = order
  if (lifelike(b)) {
    // The same call repeated is no new call. He carries on where he is.
    const old = u.mind.play
    const same =
      old && (old.called ?? old.until) === order.play?.until && old.intent === order.play.intent
    // Nor does silence about it stop a man who is already on his way.
    if (
      !same &&
      !(old?.state === 'Started' && !order.play) &&
      !(
        seasoned(b) &&
        old &&
        (old.state === 'Started' || (old.state === 'Arrived' && b.time < old.until)) &&
        !order.play?.point
      )
    )
      u.mind.play = order.play
  }
  if (b.revision >= 63) {
    u.mind.intent =
      order.intent === 'Hold' || !order.intent
        ? undefined
        : order.intent === 'Break'
          ? 'Break'
          : order.intent
    if (order.intent && order.from !== u.s.id)
      note(
        b,
        u,
        'Radio',
        'Leader intent · ' + order.intent,
        'The leader called ' + order.intent.toLowerCase() + ' from his own contact.',
      )
  }
  recordDirection(b, u, order.from)
  if (order.repeated) s.lastRepeat = b.time
  const detail =
    (order.from === u.s.id
      ? 'Issued'
      : (order.repeated ? 'Repeat understood' : 'Received') +
        ' after ' +
        (b.time - order.sent).toFixed(2) +
        's') +
    (order.interval ? ' · ' + order.interval + ' m spacing' : ' · Stay in position') +
    (order.adjusted ? ' · Adjusted ' + distance(order.point!, order.adjusted).toFixed(1) + ' m' : '')
  if (changed) change(b, u, 'Linked', order.formation + ' formation', detail)
  else record(b, u, order.formation + ' update', detail)
}

// A scattered soldier can take a cue from a visible veteran. No radio
// messages, contacts or formation orders are transferred by this gesture.
function followVeteran(b: Battle, u: Unit, nearby: Unit[]) {
  const s = u.squad
  const previous = s.guide
  const eligible =
    (b.revision < 39 || !takingRefuge(u)) &&
    s.status === 'Scattered' &&
    !u.aid &&
    !u.pinned &&
    u.panickedUntil <= b.time
  const guides = eligible
    ? nearby.filter(
        (v) =>
          v.squad.status === 'Initiative' &&
          (b.revision < 39 || !takingRefuge(v)) &&
          !v.pinned &&
          !v.aid &&
          v.stunnedUntil <= b.time &&
          v.panickedUntil <= b.time &&
          distance(u, v) <= 9 &&
          sight(b.boxes, b.terrain, u, v, 1.55, 1.55),
      )
    : []
  const score = (v: Unit) => trust(u, v.s.id) * 0.1 + experience(v) * 3 - distance(u, v)
  const guide =
    guides.find((v) => v.s.id === previous?.id) ?? guides.sort((a, c) => score(c) - score(a))[0]
  if (!guide || previous?.id !== guide.s.id) {
    if (previous?.active && s.status === 'Scattered')
      record(b, u, 'Guidance lost', 'Returning to a cautious pace.')
    s.guide = guide
      ? {
          id: guide.s.id,
          active: false,
          due: b.time + reaction(u) + distance(u, guide) * 0.035 + (100 - trust(u, guide.s.id)) * 0.006,
        }
      : undefined
  } else if (!previous.active && previous.due <= b.time) {
    previous.active = true
    s.lastRally = guide.squad.lastRally = b.time
    const title = 'Following ' + last(guide.s)
    const detail = 'Keeping pace by sight while waiting for orders.'
    record(b, u, title, detail)
    note(b, u, 'Action', title, detail)
    record(b, guide, 'Guiding ' + last(u.s), 'A nearby teammate is following by sight.')
  }
}

// The new man in charge says so once he knows the leader has fallen, has his
// wits about him and has somebody near enough to hear it.
function announceCommand(b: Battle, u: Unit) {
  const news = u.mind.takingOver
  if (!news) return
  if (b.commander(u.side) !== u || b.time - news.at > 20) u.mind.takingOver = undefined
  else if (
    knownDown(u, news.from) &&
    b.time >= u.squad.ready &&
    b.time - u.lastThreat > 0.6 &&
    b.units.some(
      (v) => v !== u && v.side === u.side && !v.reserve && !knownDown(u, v.s.id) && distance(u, v) < 28,
    )
  ) {
    u.mind.takingOver = undefined
    speak(b, u, 'command')
  }
}

// Nobody hands him the squad. He sees the leader fall, is told, or notices
// that no order has come for a while. A named deputy notices sooner.
function learnsHeLeads(b: Battle, u: Unit, gap: NonNullable<Unit['mind']['unaware']>) {
  const deputy = b.plan.deputies?.[u.side] === u.s.id
  const patience = (deputy ? 5 : 9) + (deputy ? 1.5 : 5) * roll(b, u, gap.at * 20)
  const told =
    knownDown(u, gap.from) ||
    // Whoever saw it says so as soon as they meet.
    b.units.some(
      (v) =>
        v !== u &&
        v.side === u.side &&
        !v.down &&
        !v.reserve &&
        distance(u, v) < 9 &&
        knownDown(v, gap.from),
    )
  if (!told && b.time - gap.at <= patience) return
  u.mind.unaware = undefined
  u.squad.ready = u.squad.nextCall = b.time + gap.pause
  if (!told)
    note(
      b,
      u,
      'Judgment',
      'No word from the leader',
      'Nobody has answered for a while. Somebody has to give the orders.',
    )
}
export function updateSquad(b: Battle, u: Unit) {
  if (lifelike(b)) announceCommand(b, u)
  if (u.mind.unaware) learnsHeLeads(b, u, u.mind.unaware)
  if (!coordinated(b, u)) return
  const s = u.squad
  if (seasoned(b) && b.commander(u.side) === u && inCommand(b, u)) headCount(b, u)
  if (s.refusal && (!resisting(b, u) || knownDown(u, s.refusal.from))) {
    delete s.refusal
    if (s.status === 'Refusing')
      change(b, u, 'Assembling', 'Rejoining the squad', 'Listening for the next direction.')
  }
  for (const r of s.reports) {
    if (r.due > b.time || knownDown(u, r.patient)) continue
    s.casualties.set(r.patient, r.sent)
    const mate = b.units.find((v) => v.side === u.side && v.s.id === r.patient)!
    record(b, u, last(mate.s) + ' reported down', r.from + ' called for assistance.')
    note(b, u, 'Radio', last(mate.s) + ' reported down', r.from + ' called for assistance.')
  }
  if (s.reports.length) s.reports = s.reports.filter((r) => r.due > b.time)
  if (b.commander(u.side) === u && inCommand(b, u)) {
    if (s.replies.length) handleReplies(b, u)
    if (b.time >= s.nextCall) dispatch(b, u)
  }
  // Keep a repeat in flight until a newer direction actually arrives.
  if (s.pending && s.pending.due <= b.time) {
    receive(b, u, s.pending)
    s.pending = undefined
    s.repeat = undefined
  } else if (s.repeat && s.repeat.due <= b.time) {
    if (s.status === 'Unclear' && s.commander === s.repeat.from) receive(b, u, s.repeat)
    s.repeat = undefined
  }
  if (s.refusal && s.refusal.until == null) {
    s.cohesion = Math.min(s.cohesion, 25)
    return
  }
  const lost = knownDown(u, s.commander) || b.time - s.lastHeard > 4.5
  const initiative = experience(u) >= 0.6 && u.stress < 55 && !u.pinned
  if (lost && s.status !== 'Taking command' && s.status !== (initiative ? 'Initiative' : 'Scattered')) {
    s.order = undefined
    if (initiative)
      change(
        b,
        u,
        'Initiative',
        'Taking initiative',
        'Continue the mission and steady nearby teammates.',
      )
    else change(b, u, 'Scattered', 'Lost direction', 'Slow down and wait for a clear instruction.')
  }
  const nearby = b.units.filter(
    (v) =>
      v !== u &&
      v.side === u.side &&
      !v.reserve &&
      !v.down &&
      distance(u, v) < 11 &&
      clear(b.boxes, u, v, 1.55),
  )
  followVeteran(b, u, nearby)
  const example = nearby.some(
    (v) =>
      v.squad.status === 'Initiative' &&
      (b.revision < 39 || !takingRefuge(v)) &&
      !v.pinned &&
      v.panickedUntil <= b.time,
  )
  const confidence = nearby.reduce((sum, v) => sum + trust(u, v.s.id), 0) / Math.max(1, nearby.length)
  const target = clamp(
    (s.status === 'Linked' ? 45 : 10) +
      confidence * 0.5 +
      Math.min(15, nearby.length * 5) +
      (example ? 18 : 0) -
      u.stress * 0.45,
  )
  s.cohesion += clamp(target - s.cohesion, -6, 3)
}
