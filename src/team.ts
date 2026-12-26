import { tiredAt } from './habits'
import { leaving } from './withdrawal'
import { roll } from './instinct'
import { breakCrossing, lostSupport, waitForFire, type Crossing } from './crossing'
import { coverAt, coverNames } from './cover'
import { stoodBy } from './convictions'
import {
  callDelay,
  heardCall,
  returnFavour,
  exchange,
  signed,
  supportBias,
  supportResult,
  weighReport,
} from './social'
import { combatRole } from './combatRoles'
import { planManeuver, roleFit, squadPlay, type Announcement } from './maneuver'
import { edge } from './attributes'
import { takingRefuge } from './human'
import {
  recall,
  rescueReplyTime,
  knownDown,
  participant,
  learn,
  xy,
  matching,
  planLeg,
  rememberRisk,
  taskName,
  type Task,
  type Leg,
  type Partner,
  type Candidate,
} from './cooperation'
import { fix, sameLevel } from './evidence'
import { inCommand } from './squad'
import { distance, sight, type Point } from './arena'
import { lifelike, weaponFamily, last, seasoned } from './model'
import { areaLane } from './areaFire'
import { underFire } from './firePressure'
import { blockedPoint } from './perception'
import { experience, note, reaction } from './psychology'
import type { Contact, Message } from './perception'
import { hz, type Battle, type Unit } from './sim'
import { speak } from './voice'

export type ReportResult =
  | 'New estimate'
  | 'Updated estimate'
  | 'Already visible'
  | 'Older evidence'
  | 'Duplicate'
  | 'Cleared area'
  | 'Expired'
export type Receipt = {
  to: number
  expected: number
  adjustment?: number
  arrived?: number
  waited?: number
  readyAt?: number
  heard?: number
  burstAt?: number
  departed?: number
  departure?: Point
  heardAtDeparture?: number
  position?: Point
  result?: ReportResult | 'Moving' | 'Staying' | 'Interrupted' | 'Agreed' | 'Declined' | 'Assisted'
  reason?: string
  track?: number
  replyAt?: number
  stopped?: number
  stopReason?: string
  trail?: Point[]
  progress?: number
  startTravel?: number
  destination?: Leg
  completedAt?: number
  closeHeard?: number
  activeDistance?: number
  supportedTime?: number
  checking?: number
  decided?: number
  timedOut?: number
}
export type TeamCall = {
  id: number
  kind: 'Contact' | 'Cover' | 'Request'
  task?: Task
  request?: number
  response?: number
  candidates?: Candidate[]
  returnedFor?: number
  fire?: {
    rounds: number
    inBurst?: number
    area: number
    last: number
    budget: number
    lastTrack?: number
    focus: number
  }
  notified?: number[]
  tracking?: { lost: number; regained?: number }[]
  reason?: string
  from: number
  sent: number
  origin: Point
  point: Point
  track: number
  recipients: Receipt[]
  until: number
  ended?: number
  endReason?: string
  recalled?: number
}
export function station() {
  return {
    routes: [] as Announcement[],
    requesting: undefined as number | undefined,
    requests: [] as number[],
    nextRequest: 0,
    crossing: undefined as Crossing | undefined,
    nextService: 0,
    lastRequest: -1,
    lastGuard: -1,
    lastSet: -1,
    lastReturn: -1,
    duty: undefined as number | undefined,
    mates: new Map<number, Partner>(),
    leg: undefined as Leg | undefined,
    returnTo: undefined as { mate: number; call: number; until: number } | undefined,
    danger: undefined as
      (Point & { dx: number; dy: number; until: number; duration: number }) | undefined,
    settleUntil: 0,
    covering: undefined as number | undefined,
    voiceUntil: 0,
    voiceMate: undefined as number | undefined,
    voicePoint: undefined as Point | undefined,
    // Bursts fired down an agreed lane with nobody showing in it.
    laneBursts: 0,
    bracedUntil: 0,
    support: undefined as number | undefined,
    pending: [] as number[],
    nextOffer: 0,
    withheld: 0,
    lastReport: undefined as (Point & { time: number; firing: boolean }) | undefined,
    lastRadio: -1,
    lastOffer: -1,
    lastMove: -1,
    log: [] as number[],
  }
}
function record(b: Battle, u: Unit, call: TeamCall) {
  const t = u.mind.team
  t.lastRadio = b.time
  if (call.kind === 'Request') t.lastRequest = b.time
  if (call.kind === 'Cover') t.lastOffer = b.time
  t.log.unshift(call.id)
  if (t.log.length > 80) t.log.pop()
}
// "Two hundred, left of the barn." Nobody reads out a grid reference. The
// bearing is fair, the range is a guess, and the guess stays the same for a
// while.
function describe(b: Battle, u: Unit, c: Point & { number: number }) {
  const salt = 700 + c.number * 31 + Math.floor(b.time / 12) * 7
  const skill = 1.3 - 0.02 * u.s.stats.Awareness
  const off = (n: number) => (roll(b, u, salt + n) * 2 - 1) * skill
  const range = distance(u, c) * (1 + off(0) * 0.2)
  const angle = Math.atan2(c.y - u.y, c.x - u.x) + off(1) * 0.1
  return {
    x: Math.max(b.bounds.left, Math.min(b.bounds.right, u.x + Math.cos(angle) * range)),
    y: Math.max(b.bounds.top, Math.min(b.bounds.bottom, u.y + Math.sin(angle) * range)),
    lift: c.lift,
  }
}
export function transmit(
  b: Battle,
  u: Unit,
  c: Point & { number: number },
  kind: TeamCall['kind'],
  listeners: Unit[],
  task?: Task,
) {
  if (!listeners.length) return
  const told = seasoned(b) && kind === 'Contact' ? describe(b, u, c) : c
  const call: TeamCall = {
    id: b.signals.length,
    kind,
    task,
    from: u.s.id,
    sent: b.time,
    origin: fix(b, u),
    point: fix(b, told),
    track: c.number,
    recipients: [],
    until:
      b.time +
      (kind === 'Request'
        ? task === 'Rescue'
          ? rescueReplyTime
          : 2.65
        : kind === 'Cover'
          ? (task === 'Rescue' ? 8 : task === 'Aid' ? 5.8 : task === 'Reload' ? 3.5 : 3.6) +
            experience(u) * 0.65 +
            (u.trait === 'Protective' ? 0.4 : 0)
          : 0),
  }
  if (kind === 'Cover' && squadPlay(b, u)) {
    if (task === 'Move') call.until += 1.2
    call.fire = {
      rounds: 0,
      area: 0,
      last: -1,
      focus: c.number,
      budget: weaponFamily(u.s.gun) === 3 ? 12 : u.trait === 'Cautious' ? 5 : 8,
    }
  }
  b.signals.push(call)
  record(b, u, call)
  for (const v of listeners) {
    const normal = delay(u, v)
    const lag = callDelay(v, u.s.id, normal)
    const expected = b.time + lag + (kind === 'Cover' ? reaction(v) * 0.55 : 0)
    call.recipients.push({
      to: v.s.id,
      expected,
      ...(lag !== normal ? { adjustment: lag - normal } : {}),
    })
    enqueue(v, { at: expected, seen: b.time, sender: last(u.s), point: fix(b, told), call: call.id })
  }
  return call
}
function enqueue(v: Unit, msg: Message) {
  if (!v.message || v.message.at > msg.at) {
    if (v.message) v.mind.messages.unshift(v.message)
    v.message = msg
  } else {
    v.mind.messages.push(msg)
    v.mind.messages.sort((a, b) => a.at - b.at)
  }
}
const delay = (from: Unit, to: Unit) =>
  (0.25 + distance(from, to) * 0.018 + from.stress * 0.008) * (1 - edge(from.s, 'Teamwork') * 0.02)
export function radioMode(b: Battle, u: Unit) {
  return u.s.equipment?.radio === false ? 'Silent' : (b.plan.radio?.[u.side] ?? 'Full')
}
// The first man to see something shouts and points. Others who heard it do
// not repeat it. A shout also tells the enemy, so it is used sparingly.
function shoutContact(b: Battle, u: Unit, c: Contact) {
  const near = (p: Point, reach: number) => distance(p, u) < reach
  if (
    !c.visible ||
    b.time - u.mind.calledContact < 12 ||
    !b.units.some((v) => v !== u && v.side === u.side && !v.down && !v.reserve && near(v, 20))
  )
    return
  for (let i = b.voices.length - 1; i >= 0 && b.time - b.voices[i].time < 6; i--) {
    const cue = b.voices[i]
    if (cue.side === u.side && cue.line === 'contact' && near(cue, 36)) return
  }
  u.mind.calledContact = b.time
  const step = Math.PI / 8
  const angle = Math.round(Math.atan2(c.y - u.y, c.x - u.x) / step) * step
  speak(b, u, 'contact', { x: u.x + Math.cos(angle) * 30, y: u.y + Math.sin(angle) * 30 })
}
export function contactCall(b: Battle, u: Unit, c: Contact) {
  if (u.nextCall > b.time) return
  if (radioMode(b, u) === 'Silent') {
    // Without a working radio the voice is all he has, and one shout is enough.
    if (lifelike(b)) {
      shoutContact(b, u, c)
      u.nextCall = b.time + 3.6
    } else if (b.revision >= 63) speak(b, u, 'contact')
    return
  }
  // Avoid repeating a recent report in the same area. A new burst of fire
  // warrants an update. This uses only reports sent or received locally.
  const t = u.mind.team
  const firing = c.cue.startsWith('Firing')
  const previous = t.lastReport
  if (
    previous &&
    b.time - previous.time < 6.2 &&
    distance(c, previous) < 3 &&
    sameLevel(c, previous) &&
    (!firing || previous.firing)
  ) {
    u.nextCall = b.time + 0.65
    t.withheld++
    return
  }
  u.nextCall = b.time + 3.6
  const leader = b.commander(u.side)
  const reach = 14 + (leader && inCommand(b, leader) ? leader.s.stats.Leadership : 6) * 1.8
  const listeners = b.units.filter(
    (v) =>
      v !== u &&
      v.s.equipment?.radio !== false &&
      v.side === u.side &&
      !v.down &&
      !v.reserve &&
      distance(u, v) <= reach,
  )
  if (lifelike(b)) shoutContact(b, u, c)
  if (transmit(b, u, c, 'Contact', listeners)) t.lastReport = { ...fix(b, c), time: b.time, firing }
}

function setAtEdge(u: Unit) {
  const peek = u.mind.firingPeek
  return peek?.edge && peek.back == null && peek.home === u.cover && distance(u, peek.edge) < 0.2
}

export function holdingCover(b: Battle, u: Unit) {
  const t = u.mind.team
  return t.covering != null || (b.revision >= 63 && t.voiceUntil > b.time)
}

// Without a working radio a man can still shout Covering and hold the lane.
// The shout stays local. It does not create a radio signal.
function offerVoiceCover(b: Battle, u: Unit) {
  const t = u.mind.team,
    now = b.time
  if (
    b.revision < 63 ||
    takingRefuge(u) ||
    u.moving ||
    u.pinned ||
    u.mag < 2 ||
    u.aid ||
    u.stress > 43 ||
    u.reload ||
    u.jam ||
    now < t.nextOffer ||
    t.duty != null ||
    holdingCover(b, u) ||
    t.support != null ||
    !u.target ||
    now !== u.lastShot
  )
    return
  if (
    squadPlay(b, u) &&
    (leaving(b, u) ||
      b.mode(u) === 'Hold' ||
      u.mag < 4 ||
      u.drag ||
      (u.cover && distance(u, u.cover) > 0.2 && !setAtEdge(u)))
  )
    return
  const c = u.mind.contacts.find((c) => c.visible && c.id === u.target!.s.id)
  if (!c || distance(u, c) < 11) return
  const pick = participant(b, u, c, false)
  const mate = pick?.mate
  if (!mate || distance(u, mate) > 22) return
  t.voiceUntil = now + 3.4 + experience(u) * 0.5
  t.voiceMate = mate.s.id
  t.voicePoint = fix(b, c)
  t.nextOffer = now + (u.s.role === 'Guard' ? 4.7 : u.s.role === 'Mover' ? 8.4 : 6.8) - experience(u)
  u.advancing = false
  speak(b, u, 'covering')
  note(
    b,
    u,
    'Sound',
    'Covering ' + last(mate.s),
    'Shouted Covering and held this angle. No radio call went out.',
  )
}

// A stationary shooter can promise a short period of support to one nearby
// teammate. Pick from observable positions and activity, never their thoughts.
export function offerCover(b: Battle, u: Unit) {
  const t = u.mind.team,
    now = b.time
  if (radioMode(b, u) !== 'Full') {
    offerVoiceCover(b, u)
    return
  }
  if (
    takingRefuge(u) ||
    u.moving ||
    u.pinned ||
    u.mag < 2 ||
    u.aid ||
    u.stress > 43 ||
    u.reload ||
    u.jam ||
    (now < t.nextOffer && !t.returnTo) ||
    (t.requesting != null && (!squadPlay(b, u) || b.signals[t.requesting].task !== 'Move')) ||
    t.duty != null ||
    holdingCover(b, u) ||
    t.support != null ||
    !u.target ||
    now !== u.lastShot
  )
    return
  if (
    squadPlay(b, u) &&
    (leaving(b, u) ||
      b.mode(u) === 'Hold' ||
      u.mag < 4 ||
      u.drag ||
      (u.cover && distance(u, u.cover) > 0.2 && !setAtEdge(u)))
  )
    return
  const c = u.mind.contacts.find((c) => c.visible && c.id === u.target!.s.id)
  if (!c || distance(u, c) < 11) return
  // A guard can finish aiming between scans. Honour a waiting request on
  // this lane before offering the same burst to someone else.
  if (
    b.revision >= 52 &&
    t.requests.some((id) => {
      const q = b.signals[id]
      return q.task === 'Move' && sameLevel(c, q.point) && distance(c, q.point) <= 6.5
    })
  ) {
    answerRequests(b, u, c)
    if (t.covering != null) return
  }
  const relief = t.returnTo
  const recipient =
    relief && relief.until > now
      ? b.units.find(
          (v) =>
            v.side === u.side &&
            v.s.equipment?.radio !== false &&
            v.s.id === relief.mate &&
            !knownDown(u, v.s.id) &&
            !v.reserve &&
            distance(u, v) < 17,
        )
      : undefined
  const pick = recipient ? undefined : participant(b, u, c, false)
  const mate = recipient ?? pick?.mate
  if (!mate) return
  const call = transmit(b, u, c, 'Cover', [mate], 'Move')!
  call.candidates = pick?.ranking
  returnFavour(b, u, mate)
  if (recipient && relief) {
    call.returnedFor = relief.call
    t.lastReturn = now
  }
  const initiative = u.squad.status === 'Initiative'
  call.reason = recipient
    ? 'Returning cover after a move'
    : initiative
      ? 'Taking initiative'
      : 'Steady firing position'
  t.returnTo = undefined
  t.covering = call.id
  if (b.revision >= 63) speak(b, u, 'covering')
  if (call.fire) u.advancing = false
  t.nextOffer =
    now -
    (initiative ? 2 : 0) +
    (u.s.role === 'Guard' ? 4.7 : u.s.role === 'Mover' ? 8.4 : 6.8) -
    ((u.social?.values.Cooperation ?? 50) - 50) * 0.035 -
    experience(u)
  note(
    b,
    u,
    'Radio',
    'Covering ' + last(mate.s),
    'Offered to hold this angle briefly while a teammate moves.',
  )
}

export function receive(
  b: Battle,
  u: Unit,
  msg: Message,
  read: () => { result: ReportResult; track?: number },
) {
  const call = msg.call == null ? undefined : b.signals[msg.call]
  if (!call) {
    read()
    return
  }
  const t = u.mind.team
  if (msg.notice === 'Maneuver') {
    const r = call.recipients[0]
    if (b.time >= call.until || !r.destination || !squadPlay(b, u)) return
    // Only the agreed position and fire lane are sent. A later interruption
    // can't retroactively change what another listener heard.
    t.routes.push({
      from: r.to,
      stop: xy(msg.point),
      origin: fix(b, call.origin),
      sector: fix(b, call.point),
      until: call.until,
      flank: r.destination.flank,
    })
    note(
      b,
      u,
      'Radio',
      'Squad maneuver',
      msg.sender + ' · ' + r.destination.reason + '. Keep the lane clear.',
    )
    return
  }
  if (msg.notice) {
    t.lastRadio = b.time
    if (msg.notice === 'Ready') {
      if (t.covering === call.id) {
        call.recipients[0].readyAt = b.time
        note(
          b,
          u,
          'Radio',
          msg.sender + ' ready to move',
          'Waiting behind cover for another burst on this lane.',
        )
      }
      return
    }
    if (msg.notice === 'Done') {
      const r = call.recipients[0]
      r.closeHeard = b.time
      const good = r.completedAt != null
      if (!u.social || good) learn(u, r.to, b.time, good)
      if (good) supportResult(b, u, r.to, true)
      note(b, u, 'Radio', msg.sender + (good ? ' ready' : ' stopped'), r.stopReason ?? 'Task ended.')
      if (t.covering === call.id) release(b, u, good ? 'Teammate ready' : 'Move stopped', false)
      return
    }
    if (msg.notice === 'Decline') {
      const r = call.recipients[0]
      r.replyAt = b.time
      if (t.requesting === call.id) {
        t.requesting = undefined
        // An explicit refusal is information, not a broken promise.
        if (u.social) recall(u, r.to).busyUntil = b.time + 2
        else learn(u, r.to, b.time, false)
      }
      note(
        b,
        u,
        'Radio',
        msg.sender + ' unavailable',
        (r.reason ?? 'Cover declined') + '. Reassess independently.',
      )
      return
    }
    if (msg.notice === 'Recall') {
      call.recalled = b.time
      if (t.duty === call.id) endDuty(b, u, 'Support withdrawn')
      if (t.support === call.id) stopMoving(b, u, 'Support withdrawn')
      if (t.pending.includes(call.id)) {
        t.pending = t.pending.filter((id) => id !== call.id)
        call.recipients[0].result = 'Interrupted'
        call.recipients[0].reason = 'Withdrawn before response'
      }
      note(b, u, 'Radio', 'Cover withdrawn', msg.sender + ' can no longer cover this sector.')
    } else {
      const r = call.recipients[0]
      r.replyAt = b.time
      const moving = r.result === 'Moving' || r.result === 'Assisted'
      if (!moving && !u.social) learn(u, r.to, b.time, false)
      note(
        b,
        u,
        'Radio',
        msg.sender + (r.result === 'Assisted' ? ' confirmed support' : moving ? ' moving' : ' staying'),
        moving ? taskName(call.task) + ' acknowledged.' : 'The offer was declined.',
      )
      if (moving && r.destination?.flank && t.covering === call.id)
        note(
          b,
          u,
          'Radio',
          'Flank confirmed',
          msg.sender + ' going ' + r.destination.flank.toLowerCase() + '. Hold the firing lane.',
        )
      if (!moving && t.covering === call.id) {
        release(b, u, 'Offer declined', false)
        if (b.revision >= 52 && call.fire && call.task === 'Move') {
          // The radio reply frees the lane. Let a different teammate use
          // the next burst without repeatedly asking someone who declined.
          const partner = recall(u, r.to)
          partner.busyUntil = Math.max(partner.busyUntil, b.time + 3)
          t.nextOffer = Math.min(t.nextOffer, b.time + 0.5)
        }
      }
    }
    return
  }
  const r = call.recipients.find((r) => r.to === u.s.id)!
  r.arrived = b.time
  if (r.adjustment) heardCall(b, u, call.from, msg.sender, r.adjustment)
  r.position = fix(b, u)
  record(b, u, call)
  if (call.kind === 'Request') {
    t.requests.push(call.id)
    return
  }
  if (call.request != null) {
    const q = b.signals[call.request]
    q.recipients[0].replyAt = b.time
    if (t.requesting === q.id) t.requesting = undefined
  }
  if (call.kind === 'Contact') {
    Object.assign(r, read())
    if (r.track != null && (r.result === 'New estimate' || r.result === 'Updated estimate'))
      weighReport(b, u, call.from, r.track, msg.seen)
    if (r.result === 'Already visible' || r.result === 'Updated estimate' || r.result === 'New estimate')
      recall(u, call.from).last = { ...fix(b, msg.point), time: msg.seen }
    if (
      (r.result === 'New estimate' ||
        r.result === 'Updated estimate' ||
        r.result === 'Already visible') &&
      (!t.lastReport || call.sent > t.lastReport.time)
    ) {
      t.lastReport = { ...fix(b, msg.point), time: msg.seen, firing: false }
    }
  } else if (call.recalled != null) {
    r.result = 'Interrupted'
    r.reason = 'Withdrawn before response'
  } else {
    // The offer itself reports a sector. It cannot identify or target anyone.
    if (call.fire && call.task === 'Move') read()
    t.pending.push(call.id)
  }
}

function sendNotice(
  b: Battle,
  u: Unit,
  call: TeamCall,
  notice: 'Ready' | 'Reply' | 'Recall' | 'Done' | 'Decline',
) {
  const id = notice === 'Recall' ? call.recipients[0].to : call.from
  const v = b.units.find((v) => v.s.id === id && v.side === u.side)
  if (!v || v.down || v.reserve) return
  const due = Math.max(u.stunnedUntil, b.time) + delay(u, v)
  const at = notice === 'Recall' ? Math.max(call.recipients[0].expected, due) : due
  enqueue(v, { point: fix(b, call.point), sender: last(u.s), at, seen: b.time, call: call.id, notice })
}
function reasonToStay(b: Battle, u: Unit, call: TeamCall, contact?: Contact) {
  const now = b.time
  if (takingRefuge(u) || u.mind.refuge || u.mind.team.crossing?.kind === 'Cover lost')
    return 'Seeking shelter'
  if (b.revision >= 54 && call.fire && (u.human.rally || u.convoyIndex != null || u.stunnedUntil > now))
    return 'Unavailable'
  if (call.fire && leaving(b, u)) return 'Withdrawing'
  if (u.drag?.rescue || (call.fire && (u.post || u.drag || u.stair || u.lift || u.breach)))
    return 'Assigned elsewhere'
  if (now >= call.until) return 'Time elapsed'
  if (now >= call.until - 0.25 && u.mind.team.support == null) return 'Offer expired'
  if (u.mind.team.duty != null) return 'Already being covered'
  if (u.mind.team.covering != null) return 'Already covering someone'
  if (b.mode(u) === 'Hold') return 'Hold orders'
  if (knownDown(u, call.from)) return 'Covering teammate down'
  if (u.aid) return 'Giving first aid'
  if (u.pinned || u.panickedUntil > now || u.stress > 40) return 'Under pressure'
  if (u.reload || u.jam || !u.mag) return 'Weapon unavailable'
  if (now - u.woundTime < 4.8 || u.bleeding > 0.28) return 'Wounded'
  if (now - u.lastThreat < 0.85) return 'Incoming fire'
  if (call.fire) {
    if (u.fatigue > tiredAt(b, u, 70, 58)) return 'Exhausted'
    if (distance(u, call.point) < 11 || (contact && distance(u, contact) < 11)) return 'Threat too close'
    if (contact?.cue === 'Firing this way' && distance(contact, call.point) > 6.5)
      return 'Exposed to another shooter'
    if (
      call.recipients[0].result !== 'Moving' &&
      call.recipients[0].waited == null &&
      !matching(u, call.point, now)
    )
      return 'No matching threat'
    return
  }
  if (
    !contact ||
    !matching(u, call.point, now) ||
    (distance(call.point, contact) > 6.5 && (call.request == null || contact.cue === 'Firing this way'))
  )
    return 'No matching threat'
  if (distance(u, contact) < 11) return 'Threat too close'
  if (u.fatigue > tiredAt(b, u, 70, 58)) return 'Exhausted'
}
function reply(b: Battle, u: Unit, call: TeamCall, reason: string, move = false) {
  const r = call.recipients[0]
  r.reason = reason
  r.result = move ? 'Moving' : 'Staying'
  if (move) {
    if (lifelike(b)) speak(b, u, 'moving')
    if (b.revision >= 54 && call.fire) {
      r.departed = b.time
      r.departure = xy(u)
      r.heardAtDeparture = r.heard
    }
    r.trail = [xy(u)]
    r.activeDistance = 0
    r.supportedTime = 0
    r.startTravel = u.travel
    r.progress = 0
    u.mind.team.lastMove = b.time
    if (call.fire && r.destination) {
      call.notified = []
      for (const mate of b.units) {
        if (
          mate === u ||
          mate.side !== u.side ||
          mate.s.id === call.from ||
          mate.reserve ||
          mate.down ||
          !squadPlay(b, mate) ||
          distance(u, mate) > 26
        )
          continue
        const at = b.time + delay(u, mate)
        if (at >= call.until) continue
        call.notified.push(mate.s.id)
        enqueue(mate, {
          at,
          seen: b.time,
          sender: last(u.s),
          call: call.id,
          notice: 'Maneuver',
          point: xy(r.destination.point),
        })
      }
    }
  }
  note(b, u, 'Radio', move ? 'Moving under cover' : 'Declined cover', reason + '.')
  sendNotice(b, u, call, 'Reply')
}

// The receiver only has the transmitted point, the agreed time and local
// evidence. A partner going down does not instantly update that knowledge.
export function considerSupport(b: Battle, u: Unit, contact?: Contact) {
  const t = u.mind.team
  answerRequests(b, u, contact)
  const offered = t.pending.splice(0).map((id) => b.signals[id])
  // Use time left and relevant ground to break ties rather than arrival order.
  offered.sort((a, d) => Number(d.request != null) - Number(a.request != null) || d.until - a.until)
  for (const call of offered) {
    if (call.task === 'Aid' || call.task === 'Reload' || call.task === 'Rescue') {
      const needed =
        call.task === 'Rescue'
          ? call.request != null && call.request === u.drag?.rescue?.request
          : call.task === 'Aid'
            ? !!u.aid
            : !!u.reload
      if (
        !needed ||
        t.covering != null ||
        t.support != null ||
        t.duty != null ||
        b.time >= call.until ||
        knownDown(u, call.from)
      ) {
        reply(b, u, call, 'Task changed')
      } else {
        t.duty = call.id
        t.lastGuard = b.time
        const r = call.recipients[0]
        r.result = 'Assisted'
        r.reason = taskName(call.task) + ' covered'
        r.supportedTime = 0
        sendNotice(b, u, call, 'Reply')
        note(b, u, 'Radio', r.reason, 'A teammate is watching the reported direction.')
      }
      continue
    }
    // If our two offers crossed, give way to the better guard. Each radio
    // has the same dispatch times, so ties cannot send both soldiers out.
    if (call.fire && t.covering != null) {
      const mine = b.signals[t.covering]
      if (mine.task === 'Move' && mine.recipients[0].to === call.from) {
        const mate = b.units.find((v) => v.side === u.side && v.s.id === call.from)!
        const fit = roleFit(u, combatRole(b, u)) - roleFit(mate, combatRole(b, mate))
        if (
          fit > 0 ||
          (fit === 0 && (call.sent < mine.sent || (call.sent === mine.sent && mate.slot < u.slot)))
        )
          release(b, u, 'Taking the moving role')
      }
    }
    const reason = t.support != null ? 'Another offer took priority' : reasonToStay(b, u, call, contact)
    if (reason) reply(b, u, call, reason)
    else {
      t.support = call.id
      call.recipients[0].track = matching(u, call.point, b.time)!.number
      t.leg = call.fire ? planManeuver(b, u, call) : planLeg(b, u, call)
      if (call.fire && !t.leg) stopMoving(b, u, 'No safe crossing')
    }
  }
  if (t.support == null) return
  const call = b.signals[t.support]
  const reason = reasonToStay(b, u, call, contact)
  if (reason) {
    stopMoving(b, u, reason)
    return
  }
  const r = call.recipients[0]
  if (b.revision >= 54 && call.fire && !r.result) {
    const waiting = t.crossing?.call === call.id
    if (t.crossing && waiting && b.time >= t.crossing.until) {
      stopMoving(b, u, 'No covering fire')
      return
    }
    if (waitForFire(b, u, call)) {
      if (!waiting) sendNotice(b, u, call, 'Ready')
    } else if (t.crossing?.kind === 'Wait for fire') {
      t.crossing = undefined
      if (waiting) {
        // Time, occupancy and destructible cover may have changed while waiting.
        t.leg = planManeuver(b, u, call)
        if (!t.leg) {
          stopMoving(b, u, 'No safe crossing')
          return
        }
      }
    }
  }
  return call
}
export function commitSupport(b: Battle, u: Unit, choice: string, stop?: Point) {
  const t = u.mind.team
  if (t.support == null) return
  const call = b.signals[t.support]
  if (call.fire && choice !== 'Advance') return stopMoving(b, u, 'Chose ' + choice.toLowerCase())
  if (choice === 'Advance' && !t.leg) return stopMoving(b, u, 'No short route')
  if (choice !== 'Advance' && choice !== 'Seek cover') {
    stopMoving(b, u, 'Chose ' + choice.toLowerCase())
  } else if (!call.recipients[0].result) {
    if (choice === 'Seek cover' && stop)
      t.leg = {
        point: xy(stop),
        length: distance(u, stop),
        risk: 0,
        reason: 'Selected shelter',
        exposure: 0,
        crossing: false,
      }
    if (t.leg) call.recipients[0].destination = structuredClone(t.leg)
    reply(
      b,
      u,
      call,
      call.fire && t.leg ? t.leg.reason : choice === 'Advance' ? 'Moving forward' : 'Moving to shelter',
      true,
    )
  } else if ((choice === 'Seek cover') !== (call.recipients[0].reason === 'Moving to shelter')) {
    stopMoving(b, u, 'Changed destination')
  }
}
function stopMoving(b: Battle, u: Unit, reason: string) {
  const t = u.mind.team
  if (t.support == null) return
  const call = b.signals[t.support],
    r = call.recipients[0]
  t.support = undefined
  if (t.crossing?.call === call.id) t.crossing = undefined
  if (call.fire && r.result === 'Moving') {
    u.advancing = false
    u.path = []
    u.nextCover = 0
  }
  if (r.result && (reason === 'Incoming fire' || reason === 'Hit' || reason === 'Pinned'))
    rememberRisk(b, u, t.leg?.point ?? u.goal)
  t.leg = undefined
  if (!r.result) {
    if (r.waited != null) r.decided = b.time
    reply(b, u, call, reason)
  } else {
    if (r.trail) r.trail.push(xy(u))
    r.stopped = b.time
    r.stopReason = reason
    if (!u.down) {
      const success = reason === 'Arrived'
      if (success) {
        r.completedAt = b.time
        t.lastSet = b.time
        t.returnTo = { mate: call.from, call: call.id, until: b.time + 4.5 }
        t.settleUntil = b.time + 0.9 + experience(u) * 0.3
        // Test the actual arrival point again. A burst may have destroyed
        // the promised shelter while the mover was crossing.
        if (b.revision >= 52 && call.fire && r.destination?.sheltered) {
          const box = coverAt(b, u, call.point)
          if (box) {
            u.cover = xy(u)
            u.mind.shelter = box
            u.mind.coverKind = coverNames[box.kind]
            u.mind.coverGoal = u.goal
            u.mind.settledAt = b.time
            u.leaveAt = b.time + 4.5
            u.path = []
          }
        }
        u.advancing = false
        learn(u, call.from, b.time, true)
        supportResult(b, u, call.from, true)
      } else if (
        b.revision >= 54 &&
        call.fire &&
        [
          'Support withdrawn',
          'Covering teammate down',
          'Covering fire stopped',
          'Time elapsed',
        ].includes(reason)
      ) {
        breakCrossing(b, u, call, reason)
      }
      if (reason === 'Support withdrawn') {
        learn(u, call.from, b.time, false)
        supportResult(b, u, call.from, false)
      }
      if (reason !== 'Support withdrawn') sendNotice(b, u, call, 'Done')
      note(b, u, 'Action', 'End covered move', reason + '.')
    }
    u.nextThink = Math.min(u.nextThink, b.time + 0.1)
  }
}
function release(b: Battle, u: Unit, reason: string, notify = true) {
  const t = u.mind.team
  if (t.covering == null) return
  const call = b.signals[t.covering]
  t.covering = undefined
  t.bracedUntil = 0
  call.ended = b.time
  call.endReason = reason
  if (!u.down) {
    if (notify && call.until - b.time > 0.35) sendNotice(b, u, call, 'Recall')
    note(b, u, 'Action', 'End covering fire', reason + '.')
    u.nextThink = Math.min(u.nextThink, b.time + 0.1)
  }
}
export function interruptSupport(b: Battle, u: Unit, reason: string) {
  if (u.mind.team.covering != null) release(b, u, reason)
  if (u.mind.team.support != null) stopMoving(b, u, reason)
  if (u.mind.team.duty != null) endDuty(b, u, reason)
}
function currentlyOpen(b: Battle, u: Unit, call: TeamCall) {
  return sight(b.boxes, b.terrain, u, call.point, 1.43, 1.45)
}
export function updateTeam(b: Battle, u: Unit) {
  const t = u.mind.team,
    now = b.time
  const unable = u.down
    ? 'Down'
    : u.aid || u.drag
      ? 'Giving first aid'
      : u.stunnedUntil > now
        ? 'Hit'
        : u.pinned
          ? 'Pinned'
          : u.jam
            ? 'Weapon jam'
            : u.reload || !u.mag
              ? 'Reloading'
              : undefined
  if (t.routes.length) t.routes = t.routes.filter((r) => r.until > now)
  if (t.returnTo && t.returnTo.until <= now) t.returnTo = undefined
  if (t.voiceUntil && (now >= t.voiceUntil || unable || !u.target || u.reload || u.jam)) {
    t.voiceUntil = 0
    t.voiceMate = undefined
    t.voicePoint = undefined
    if (!u.down) note(b, u, 'Action', 'End covering shout', 'The shouted cover window closed.')
  }
  if (t.requesting != null && now >= b.signals[t.requesting].until) {
    const req = b.signals[t.requesting]
    req.recipients[0].timedOut = now
    if (!u.down) learn(u, req.recipients[0].to, now, false)
    t.requesting = undefined
    if (!u.down) note(b, u, 'Action', 'No reply', 'Support request timed out.')
  }
  if (t.duty != null) {
    const call = b.signals[t.duty]
    recordOverlap(b, call)
    const reason = u.down
      ? 'Down'
      : knownDown(u, call.from)
        ? 'Covering teammate down'
        : call.task === 'Rescue' && !u.drag?.rescue
          ? 'Rescue interrupted'
          : call.task === 'Aid' && !u.aid
            ? !u.kit || u.lastTreatment === now
              ? 'Treatment finished'
              : 'Treatment interrupted'
            : call.task === 'Reload' && !u.reload
              ? 'Reload finished'
              : now >= call.until
                ? 'Time elapsed'
                : undefined
    if (reason) endDuty(b, u, reason)
  }
  if (t.covering != null) {
    const call = b.signals[t.covering]
    // A second visible opponent can take over the same lane. Keep the
    // original transmitted point and track unchanged for the other radios.
    const focus = u.mind.contacts.find((c) => c.number === u.mind.primary)
    if (
      call.fire &&
      focus?.visible &&
      sameLevel(focus, call.point) &&
      distance(focus, call.point) <= 6.5
    )
      call.fire.focus = focus.number
    const track = call.fire?.focus ?? call.track
    const current = u.mind.contacts.find((c) => c.number === track)
    // He guards a man with his hands full for as long as they are full.
    const service = guarding(b, call)
    if (service && now > call.until - 0.5 && now - call.sent < 10 && stillBusy(b, call))
      call.until = now + 1
    // Watching an empty lane is still covering it. That is the job.
    const holding =
      lifelike(b) &&
      (service || (!!call.fire && (call.task === 'Move' || call.task === 'Rescue'))) &&
      !u.target &&
      currentlyOpen(b, u, call)
    // Keep the enemy's head down until the mate is across.
    if (
      holding &&
      !u.suppression &&
      call.task === 'Move' &&
      !call.recipients[0].stopped &&
      (call.recipients[0].result === 'Moving' || call.recipients[0].readyAt != null) &&
      t.laneBursts < 5 &&
      u.cool <= 0 &&
      u.mag >= 6 &&
      !u.moving &&
      !u.reload &&
      now < call.until - 0.3 &&
      areaLane(b, u, { ...call.point, height: 1.15 })
    )
      fireDownLane(b, u, call.point)
    const watch =
      call.fire &&
      call.task === 'Move' &&
      !u.target &&
      ((current?.lastLost != null && current.lastLost >= call.sent && currentlyOpen(b, u, call)) ||
        u.mind.archive.some((a) => a.number === track && a.reason !== 'Expired' && a.at >= call.sent))
    const last = call.tracking?.at(-1)
    if (
      !u.target &&
      current?.lastLost != null &&
      current.lastLost >= call.sent &&
      (!last || last.regained != null)
    ) {
      ;(call.tracking ??= []).push({ lost: now })
    } else if (u.target && last && last.regained == null && u.mind.primary === track) last.regained = now
    const brief =
      current?.lastLost != null &&
      current.lastLost >= call.sent &&
      now - current.lastLost <
        (call.fire ? 1.35 : 0.65) + experience(u) * 0.4 + (u.trait === 'Watchful' ? 0.3 : 0)

    const why =
      unable ??
      (call.fire && leaving(b, u) ? 'Withdrawing' : undefined) ??
      (call.fire && call.task === 'Move' && b.mode(u) === 'Hold' ? 'Hold orders' : undefined) ??
      (call.fire && knownDown(u, call.recipients[0].to) ? 'Teammate down' : undefined) ??
      (now >= call.until
        ? 'Time elapsed'
        : !u.target &&
            !brief &&
            !watch &&
            !holding &&
            !(current?.source === 'Sight' && now < t.bracedUntil)
          ? 'Lost sight'
          : u.moving && !(service && now - call.sent < 0.8)
            ? 'Changed position'
            : service
              ? undefined
              : u.target && u.mind.primary !== track
                ? 'Changed focus'
                : u.state === 'Checking fire'
                  ? 'Lane blocked'
                  : u.state === 'Raising weapon'
                    ? 'Obstructed'
                    : undefined)
    if (why) release(b, u, why)
  }
  if (t.support != null) {
    const call = b.signals[t.support],
      r = call.recipients[0]
    if (b.revision >= 54 && call.fire && !r.result) {
      const wait = t.crossing
      const why =
        unable ??
        reasonToStay(b, u, call) ??
        (wait && now >= wait.until ? 'No covering fire' : undefined)
      if (why) stopMoving(b, u, why)
      return
    }
    if (r.trail && distance(r.trail.at(-1)!, u) > 0.16) r.trail.push(xy(u))
    const progress = u.travel - (r.startTravel ?? u.travel)
    if (recordOverlap(b, call))
      r.activeDistance = (r.activeDistance ?? 0) + Math.max(0, progress - (r.progress ?? 0))
    r.progress = progress
    const why =
      unable ??
      (call.fire && leaving(b, u) ? 'Withdrawing' : undefined) ??
      (now >= call.until
        ? 'Time elapsed'
        : call.fire && b.mode(u) === 'Hold'
          ? 'Hold orders'
          : now - u.lastThreat < 0.4
            ? 'Incoming fire'
            : distance(u, u.cover ?? t.leg?.point ?? u.goal) < 0.2
              ? 'Arrived'
              : undefined)
    const lost = b.revision >= 54 && call.fire && !why ? lostSupport(b, u, call) : undefined
    const interruption = why ?? lost
    if (interruption) stopMoving(b, u, interruption)
  }
}

// A request describes a task and an estimate. It contains no opponent ID.
// The recipient can only agree after checking their own sector and readiness.
export function requestCover(
  b: Battle,
  u: Unit,
  contact?: Contact,
  rescue?: 'Rescue',
  departing = false,
) {
  const t = u.mind.team,
    now = b.time
  if (
    radioMode(b, u) !== 'Full' ||
    !contact ||
    u.down ||
    u.reserve ||
    u.stunnedUntil > now ||
    u.pinned ||
    u.jam ||
    t.requesting != null ||
    t.support != null ||
    t.covering != null ||
    t.duty != null ||
    t.settleUntil > now
  )
    return
  if (squadPlay(b, u) && (leaving(b, u) || u.drag || u.stair)) return
  const task: Task = rescue ?? (u.aid ? 'Aid' : u.reload > 1.25 ? 'Reload' : 'Move')
  if (task === 'Move') {
    if (
      squadPlay(b, u) &&
      (u.post ||
        u.lift ||
        (!departing && u.s.role !== 'Mover' && contact.visible && now - u.mind.chosenAt < 1.55))
    )
      return
    if (
      now < t.nextRequest ||
      b.mode(u) === 'Hold' ||
      u.reload ||
      u.mag < 2 ||
      u.stress > 35 ||
      u.bleeding > 0.18 ||
      distance(u, u.goal) < 3 ||
      u.moving ||
      now - contact.at > (lifelike(b) && u.mind.lanes.some((l) => now - l.at < 10) ? 7 : 1.5) ||
      now - u.lastThreat < 1.2 ||
      (!departing && now - u.mind.chosenAt < (u.s.role === 'Mover' ? 0.4 : 0.75)) ||
      (weaponFamily(u.s.gun) === 3 && u.s.role !== 'Mover') ||
      distance(u, contact) < 13
    )
      return
    if (!departing && !u.mind.options[0]?.title.match(/^(Engage|Check contact|Use cover)/)) return
  } else if (now < t.nextService || now - contact.at > 5) return
  const pick = participant(b, u, contact, true)
  if (!pick) return
  const partner = pick.mate
  // Know where to go before asking somebody to cover the way.
  if (
    task === 'Move' &&
    lifelike(b) &&
    squadPlay(b, u) &&
    !planManeuver(b, u, { origin: xy(partner), point: contact, until: now + 4.2 })
  ) {
    t.nextRequest = now + 1.6
    return
  }
  const q = transmit(b, u, contact, 'Request', [partner], task)!
  q.candidates = pick.ranking
  t.requesting = q.id
  t.nextRequest =
    now +
    (u.s.role === 'Guard' ? 10 : u.s.role === 'Mover' ? 4.8 : 6.2) +
    (u.trait === 'Cautious' ? -0.7 : 0) -
    ((u.social?.values.Cooperation ?? 50) - 50) * 0.04
  if (task !== 'Move') t.nextService = now + (task === 'Reload' ? 3.6 : 5)
  q.reason =
    task === 'Move'
      ? 'Looking for a safer way forward'
      : task === 'Rescue'
        ? 'Pulling a casualty to cover'
        : task === 'Aid'
          ? 'Hands occupied by treatment'
          : 'Changing magazine'
  note(b, u, 'Radio', 'Asked ' + last(partner.s) + ' for cover', q.reason + '.')
  return q.id
}
// Two people can call each other before hearing either request. Resolve
// crossed calls using shared roles, then the order of the two transmissions.
// Neither soldier needs access to the other one's current intention.
function waitingForSupport(b: Battle, u: Unit, mate: Unit, q: TeamCall) {
  const pending = u.mind.team.requesting
  if (pending == null || q.task !== 'Move') return false
  const mine = b.signals[pending]
  if (mine.task !== 'Move') return true
  if (mine.recipients[0].to !== q.from) return u.s.role !== 'Guard'
  const priority = (v: Unit) => (v.s.role === 'Mover' ? 2 : v.s.role === 'Guard' ? 0 : 1)
  if (priority(u) !== priority(mate)) return priority(u) > priority(mate)
  return mine.sent !== q.sent ? mine.sent < q.sent : u.slot < mate.slot
}

function refusal(
  b: Battle,
  u: Unit,
  mate: Unit,
  q: TeamCall,
  local?: Contact,
  focus?: Contact,
  open = false,
) {
  const t = u.mind.team
  if (q.task === 'Move' && u.squad.refusal?.from === mate.s.id && u.squad.refusal.until == null)
    return 'Rejecting his command'
  if (squadPlay(b, u) && (leaving(b, u) || (q.task === 'Move' && (u.moving || u.mag < 4))))
    return 'Cannot hold lane'
  if (q.task === 'Rescue' && (u.moving || u.mag < 4)) return 'Cannot hold lane'
  if (takingRefuge(u) || u.mind.refuge) return 'Seeking shelter'
  if (b.time >= q.until - 0.4) return 'Too late'
  if (knownDown(u, q.from)) return 'Teammate down'
  if (t.covering != null || t.support != null || t.duty != null || u.aid || u.drag)
    return 'Already committed'
  if (u.reload || u.jam || u.mag < 2) return 'Weapon unavailable'
  const base = u.trait === 'Protective' && (q.task === 'Aid' || q.task === 'Rescue') ? 49 : 37
  const limit = base + supportBias(u, mate.s.id)
  if (
    u.stress > limit ||
    u.pinned ||
    u.panickedUntil > b.time ||
    b.time - u.woundTime < 2 ||
    u.bleeding > 0.25
  )
    return 'Under pressure'
  if (t.requests.length) return 'Checking an earlier request'
  if (!open && !local?.visible) return 'No visual confirmation'
  // An empty lane can be held unless somebody is showing himself elsewhere.
  if (local ? focus?.number !== local.number && (!open || !!focus?.visible) : focus?.visible)
    return 'Watching another threat'
  if (distance(u, local ?? q.point) < 10) return 'Threat too close'
  if (!guarding(b, q) && (u.state === 'Checking fire' || u.state === 'Raising weapon'))
    return 'Firing lane obstructed'
  if (u.cover && distance(u, u.cover) > 0.3 && !setAtEdge(u)) return 'Still moving to safety'
  if (waitingForSupport(b, u, mate, q)) return 'Waiting for my own support'
}

// Rounds down an agreed lane while a teammate crosses behind them.
function fireDownLane(b: Battle, u: Unit, at: Point) {
  u.mind.team.laneBursts++
  u.suppression = {
    ...fix(b, at),
    height: 1.15,
    until: b.time + 2.5,
    remaining: weaponFamily(u.s.gun) === 3 ? 5 : 3,
    agreed: true,
  }
}

// Watching over a man who is dressing a wound or changing a magazine takes a
// view of the ground in front of him, not an enemy in the sights.
const guarding = (b: Battle, c: TeamCall) => seasoned(b) && (c.task === 'Aid' || c.task === 'Reload')
function stillBusy(b: Battle, call: TeamCall) {
  const mate = b.units.find((v) => v.s.id === call.recipients[0]?.to)
  return !!mate && !mate.down && (call.task === 'Aid' ? !!mate.aid?.started : mate.reload > 0)
}
function approachTo(q: TeamCall) {
  const d = distance(q.origin, q.point),
    t = Math.min(14, d * 0.6) / Math.max(0.1, d)
  return {
    ...q.point,
    x: q.origin.x + (q.point.x - q.origin.x) * t,
    y: q.origin.y + (q.point.y - q.origin.y) * t,
  }
}
function answerRequests(b: Battle, u: Unit, focus?: Contact) {
  const t = u.mind.team,
    now = b.time
  const priority = { Rescue: 4, Aid: 3, Reload: 2, Move: 1 }
  const queue = t.requests
    .splice(0)
    .map((id) => b.signals[id])
    .sort((a, b) => priority[b.task!] - priority[a.task!])
  for (const q of queue) {
    const r = q.recipients[0]
    const mate = b.units.find((v) => v.s.id === q.from && v.side === u.side)!
    const local =
      focus?.visible && sameLevel(focus, q.point) && distance(focus, q.point) <= 6.5
        ? focus
        : matching(u, q.point, now)
    // He can hold a lane he can see down, whether or not the enemy happens to
    // be showing himself in it at this moment. A rescuer needs more: a man
    // the guard has just seen there himself.
    let open =
      lifelike(b) &&
      (q.task === 'Move' ||
        (q.task === 'Rescue' && local?.source === 'Sight' && !local.visible && now - local.at < 4)) &&
      !u.mind.firingPeek &&
      distance(u, q.point) > 10 &&
      sight(b.boxes, b.terrain, u, q.point, 1.43, local ? 1.45 : 1.2) &&
      !blockedPoint(b, u, q.point, 1.2)
    const service = guarding(b, q)
    const guardPoint = service ? approachTo(q) : undefined
    if (guardPoint && !local?.visible)
      open =
        distance(u, mate) < 18 &&
        distance(u, q.point) > 10 &&
        sight(b.boxes, b.terrain, u, guardPoint, 1.43, 1.2)
    // Low behind something, he first has to bring the rifle over it. Nobody
    // hears that he is covering before he is.
    if (open && !service && !areaLane(b, u, { ...q.point, height: 1.15 })) {
      const asked = r.checking ?? now
      if (now - asked < 1.8 && now < q.until - 0.6 && !u.pinned && !underFire(b, u) && !u.moving) {
        r.checking = asked
        u.mind.raisedUntil = Math.max(u.mind.raisedUntil, now + 0.8)
        t.requests.push(q.id)
        continue
      }
      open = false
    }
    const why = refusal(b, u, mate, q, local, focus, open)
    const peek = u.mind.firingPeek
    if (
      q.task === 'Move' &&
      peek?.edge &&
      peek.back == null &&
      now < q.until - 0.4 &&
      why === 'Cannot hold lane' &&
      u.moving &&
      !u.pinned &&
      u.mag >= 4 &&
      focus?.number === peek.focus &&
      distance(q.point, focus) <= 6.5 &&
      !t.requests.length
    ) {
      // Check again once planted at the corner. No promise while moving.
      r.checking ??= now
      t.requests.push(q.id)
      continue
    }
    const base = u.trait === 'Protective' && (q.task === 'Aid' || q.task === 'Rescue') ? 49 : 37
    const bias = supportBias(u, mate.s.id)
    if (
      u.social &&
      ((!why && u.stress > base) ||
        (why === 'Under pressure' &&
          u.stress <= base &&
          u.stress > base + bias &&
          !u.pinned &&
          u.panickedUntil <= now &&
          now - u.woundTime >= 2 &&
          u.bleeding <= 0.25))
    ) {
      exchange(
        b,
        u,
        mate.s.id,
        'Discretion',
        (why ? 'Declined' : 'Accepted') +
          ' cover for ' +
          last(mate.s) +
          '. Trust and cooperation changed stress tolerance by ' +
          signed(bias) +
          '.',
      )
    }
    // Asked while walking in the open: stop and take up the lane.
    if (
      lifelike(b) &&
      q.task === 'Move' &&
      why === 'Cannot hold lane' &&
      u.moving &&
      u.advancing &&
      !u.cover &&
      !underFire(b, u) &&
      t.support == null &&
      u.mag >= 4 &&
      now - r.arrived! < 1.6
    ) {
      u.advancing = false
      u.path = []
      t.settleUntil = now + 2.5
      r.checking ??= now
      t.requests.push(q.id)
      continue
    }
    // With a free moment, turn and check the sector before answering. A
    // single search at a time prevents bouncing between competing callers.
    if (
      why === 'No visual confirmation' &&
      !u.target &&
      now - u.lastThreat > 1 &&
      !u.moving &&
      t.requests.length === 0 &&
      now - r.arrived! < 0.8 + reaction(u) * 0.45
    ) {
      if (r.checking == null) {
        r.checking = now
        note(
          b,
          u,
          'Radio',
          'Checking request',
          last(mate.s) + ' needs cover. Look toward the reported position.',
        )
      }
      t.requests.push(q.id)
      continue
    }
    // Hold a movement or rescue reply until the guard has fired down the lane.
    // A rescue needs a shot since the request, even for a radio pair.
    if (
      !why &&
      !open &&
      ((q.task === 'Move' && squadPlay(b, u)) || q.task === 'Rescue') &&
      ((q.task === 'Rescue' && u.lastShot < q.sent) ||
        now - u.lastShot > 0.9 ||
        !u.shotLog.length ||
        distance(u.shotLog.at(-1)!.aim, q.point) > 6.5)
    ) {
      r.checking ??= now
      t.requests.push(q.id)
      continue
    }
    r.decided = now
    if (why) {
      r.result = 'Declined'
      r.reason = why
      sendNotice(b, u, q, 'Decline')
      note(b, u, 'Radio', 'Cannot cover ' + last(mate.s), why + '.')
      continue
    }
    stoodBy(b, u, mate.s.id, 'Agreed to cover him. Stress tolerance +5 for this request.')
    r.result = 'Agreed'
    r.reason = taskName(q.task) + ' support'
    // With no sighting of his own he works from the reported place alone.
    const lane =
      guardPoint && !local?.visible
        ? { ...guardPoint, number: -1 }
        : (local ?? { ...q.point, number: -1 })
    r.track = lane.number
    const call = transmit(b, u, lane, 'Cover', [mate], q.task)!
    q.response = call.id
    call.request = q.id
    call.reason = 'Requested by ' + last(mate.s)
    t.covering = call.id
    t.laneBursts = 0
    if (open && call.fire && !u.target) fireDownLane(b, u, q.point)
    if (b.revision >= 63) speak(b, u, 'covering')
    if (call.fire || service) u.advancing = false
    if (service && !u.cover) u.path = []
    t.nextOffer = now + 5.4 - experience(u)
    note(b, u, 'Radio', 'Covering ' + last(mate.s), taskName(q.task) + ' request. Hold this sector.')
  }
}
export function endDuty(b: Battle, u: Unit, reason: string) {
  const t = u.mind.team,
    call = b.signals[t.duty!],
    r = call.recipients[0]
  t.duty = undefined
  r.stopped = b.time
  r.stopReason = reason
  if (!u.down) {
    if (reason.endsWith('finished')) {
      r.completedAt = b.time
      learn(u, call.from, b.time, true)
      supportResult(b, u, call.from, true)
    }
    if (reason === 'Support withdrawn') {
      learn(u, call.from, b.time, false)
      supportResult(b, u, call.from, false)
    } else sendNotice(b, u, call, 'Done')
    note(b, u, 'Action', 'End support', reason + '.')
  }
}
// Observer metrics stay separate from the two soldiers' delayed knowledge.
function recordOverlap(b: Battle, call: TeamCall) {
  const r = call.recipients[0]
  const guard = b.units.find((v) => v.s.id === call.from)!
  if (
    call.ended != null ||
    guard.down ||
    guard.moving ||
    guard.pinned ||
    !guard.target ||
    guard.mind.primary !== (call.fire?.focus ?? call.track) ||
    !guard.mag ||
    guard.jam ||
    guard.reload ||
    guard.aid ||
    guard.drag ||
    guard.stunnedUntil > b.time ||
    guard.state === 'Checking fire' ||
    guard.state === 'Raising weapon'
  )
    return false
  r.supportedTime = (r.supportedTime ?? 0) + 1 / hz
  return true
}
