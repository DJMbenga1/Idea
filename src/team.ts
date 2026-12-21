import { clear, distance, type Point } from './arena'
import { last } from './model'
import { experience, note, reaction } from './psychology'
import type { Contact, Message } from './perception'
import type { Battle, Unit } from './sim'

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
  arrived?: number
  position?: Point
  result?: ReportResult | 'Moving' | 'Staying' | 'Interrupted'
  reason?: string
  track?: number
  replyAt?: number
  stopped?: number
  stopReason?: string
  trail?: Point[]
  progress?: number
  startTravel?: number
}
export type TeamCall = {
  id: number
  kind: 'Contact' | 'Cover'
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
    covering: undefined as number | undefined,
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
const xy = (p: Point) => ({ x: p.x, y: p.y })
function record(b: Battle, u: Unit, call: TeamCall) {
  const t = u.mind.team
  t.lastRadio = b.time
  if (call.kind === 'Cover') t.lastOffer = b.time
  t.log.unshift(call.id)
  if (t.log.length > 80) t.log.pop()
}
export function transmit(b: Battle, u: Unit, c: Contact, kind: TeamCall['kind'], listeners: Unit[]) {
  if (!listeners.length) return
  const call: TeamCall = {
    id: b.signals.length,
    kind,
    from: u.s.id,
    sent: b.time,
    origin: xy(u),
    point: xy(c),
    track: c.number,
    recipients: [],
    until:
      b.time +
      (kind === 'Cover' ? 2.9 + experience(u) * 0.65 + (u.trait === 'Protective' ? 0.4 : 0) : 0),
  }
  b.signals.push(call)
  record(b, u, call)
  for (const v of listeners) {
    const expected = b.time + delay(u, v) + (kind === 'Cover' ? reaction(v) * 0.55 : 0)
    call.recipients.push({ to: v.s.id, expected })
    enqueue(v, { at: expected, seen: b.time, sender: last(u.s), point: xy(c), call: call.id })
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
const delay = (from: Unit, to: Unit) => 0.25 + distance(from, to) * 0.018 + from.stress * 0.008
export function radioMode(b: Battle, u: Unit) {
  return b.plan.radio?.[u.side] ?? 'Full'
}
export function contactCall(b: Battle, u: Unit, c: Contact) {
  if (u.nextCall > b.time || radioMode(b, u) === 'Silent') return
  // Avoid repeating a recent report in the same area. A new burst of fire
  // warrants an update. This uses only reports sent or received locally.
  const t = u.mind.team
  const firing = c.cue.startsWith('Firing')
  const previous = t.lastReport
  if (
    previous &&
    b.time - previous.time < 6.2 &&
    distance(c, previous) < 3 &&
    (!firing || previous.firing)
  ) {
    u.nextCall = b.time + 0.65
    t.withheld++
    return
  }
  u.nextCall = b.time + 3.6
  const reach = 14 + (b.commander(u.side)?.s.stats.Leadership ?? 6) * 1.8
  const listeners = b.units.filter(
    (v) => v !== u && v.side === u.side && !v.down && !v.reserve && distance(u, v) <= reach,
  )
  if (transmit(b, u, c, 'Contact', listeners)) t.lastReport = { ...xy(c), time: b.time, firing }
}

// A stationary shooter can promise a short period of support to one nearby
// teammate. Pick from observable positions and activity, never their thoughts.
export function offerCover(b: Battle, u: Unit) {
  const t = u.mind.team,
    now = b.time
  if (
    radioMode(b, u) !== 'Full' ||
    u.moving ||
    u.pinned ||
    u.mag < 2 ||
    u.aid ||
    u.stress > 43 ||
    u.reload ||
    u.jam ||
    now < t.nextOffer ||
    t.covering != null ||
    t.support != null ||
    !u.target ||
    now !== u.lastShot
  )
    return
  const c = u.mind.contacts.find((c) => c.visible && c.id === u.target!.s.id)
  if (!c || distance(u, c) < 11) return
  let mate: Unit | undefined,
    best = -Infinity
  for (const v of b.units) {
    if (v === u || v.side !== u.side || v.reserve || v.down || v.aid?.started || v.reload || v.pinned)
      continue
    const d = distance(u, v)
    if (d > 12 + u.s.stats.Leadership * 0.48 || !clear(b.boxes, u, v, 1.55)) continue
    const score =
      (v.moving ? 5 : 0) + (v.s.gun === 3 ? -3 : 0) - d * 0.32 - (now - v.lastShot < 1 ? 3 : 0)
    if (score > best) {
      best = score
      mate = v
    }
  }
  if (!mate) return
  const call = transmit(b, u, c, 'Cover', [mate])!
  t.covering = call.id
  t.nextOffer = now + 6.8 - experience(u)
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
  if (msg.notice) {
    t.lastRadio = b.time
    if (msg.notice === 'Recall') {
      call.recalled = b.time
      if (t.support === call.id) stopMoving(b, u, 'Support withdrawn')
      if (t.pending.includes(call.id)) {
        t.pending = t.pending.filter((id) => id !== call.id)
        call.recipients[0].result = 'Interrupted'
        call.recipients[0].reason = 'Withdrawn before response'
      }
      note(b, u, 'Radio', 'Cover withdrawn', msg.sender + ' can no longer cover this move.')
    } else {
      const r = call.recipients[0]
      r.replyAt = b.time
      const moving = r.result === 'Moving'
      note(
        b,
        u,
        'Radio',
        msg.sender + (moving ? ' moving' : ' staying'),
        moving ? 'Movement acknowledged.' : 'The offer was declined.',
      )
      if (!moving && t.covering === call.id) release(b, u, 'Offer declined', false)
    }
    return
  }
  const r = call.recipients.find((r) => r.to === u.s.id)!
  r.arrived = b.time
  r.position = xy(u)
  record(b, u, call)
  if (call.kind === 'Contact') {
    Object.assign(r, read())
    if (
      (r.result === 'New estimate' ||
        r.result === 'Updated estimate' ||
        r.result === 'Already visible') &&
      (!t.lastReport || call.sent > t.lastReport.time)
    ) {
      t.lastReport = { ...xy(msg.point), time: msg.seen, firing: false }
    }
  } else if (call.recalled != null) {
    r.result = 'Interrupted'
    r.reason = 'Withdrawn before response'
  } else t.pending.push(call.id)
}

function sendNotice(b: Battle, u: Unit, call: TeamCall, notice: 'Reply' | 'Recall') {
  const id = notice === 'Reply' ? call.from : call.recipients[0].to
  const v = b.units.find((v) => v.s.id === id && v.side === u.side)
  if (!v || v.down || v.reserve) return
  const due = Math.max(u.stunnedUntil, b.time) + delay(u, v)
  const at = notice === 'Recall' ? Math.max(call.recipients[0].expected, due) : due
  enqueue(v, { point: xy(call.point), sender: last(u.s), at, seen: b.time, call: call.id, notice })
}
function reasonToStay(b: Battle, u: Unit, call: TeamCall, contact?: Contact) {
  const now = b.time
  if (now >= call.until) return 'Time elapsed'
  if (now >= call.until - 0.25 && u.mind.team.support == null) return 'Offer expired'
  if (u.mind.team.covering != null) return 'Already covering someone'
  if (b.mode(u) === 'Hold') return 'Hold orders'
  if (u.mind.witnessed.has(call.from)) return 'Covering teammate down'
  if (u.aid) return 'Giving first aid'
  if (u.pinned || u.panickedUntil > now || u.stress > 40) return 'Under pressure'
  if (u.reload || u.jam || !u.mag) return 'Weapon unavailable'
  if (now - u.woundTime < 4.8 || u.bleeding > 0.28) return 'Wounded'
  if (now - u.lastThreat < 0.85) return 'Incoming fire'
  if (!contact || now - contact.at > 2.6 || distance(call.point, contact) > 6.5)
    return 'No matching threat'
  if (distance(u, contact) < 11) return 'Threat too close'
  if (u.fatigue > 70) return 'Exhausted'
}
function reply(b: Battle, u: Unit, call: TeamCall, reason: string, move = false) {
  const r = call.recipients[0]
  r.reason = reason
  r.result = move ? 'Moving' : 'Staying'
  if (move) {
    r.trail = [xy(u)]
    r.startTravel = u.travel
    r.progress = 0
    u.mind.team.lastMove = b.time
  }
  note(b, u, 'Radio', move ? 'Moving under cover' : 'Declined cover', reason + '.')
  sendNotice(b, u, call, 'Reply')
}

// The receiver only has the transmitted point, the agreed time and local
// evidence. A partner going down does not instantly update that knowledge.
export function considerSupport(b: Battle, u: Unit, contact?: Contact) {
  const t = u.mind.team
  for (const id of t.pending.splice(0)) {
    const call = b.signals[id]
    const reason = t.support != null ? 'Another offer took priority' : reasonToStay(b, u, call, contact)
    if (reason) reply(b, u, call, reason)
    else {
      t.support = id
      call.recipients[0].track = contact!.number
    }
  }
  if (t.support == null) return
  const call = b.signals[t.support]
  const reason = reasonToStay(b, u, call, contact)
  if (reason) {
    stopMoving(b, u, reason)
    return
  }
  return call
}
export function commitSupport(b: Battle, u: Unit, choice: string) {
  const t = u.mind.team
  if (t.support == null) return
  const call = b.signals[t.support]
  if (choice !== 'Advance' && choice !== 'Seek cover') {
    stopMoving(b, u, 'Chose ' + choice.toLowerCase())
  } else if (!call.recipients[0].result)
    reply(b, u, call, choice === 'Advance' ? 'Moving forward' : 'Moving to shelter', true)
}
function stopMoving(b: Battle, u: Unit, reason: string) {
  const t = u.mind.team
  if (t.support == null) return
  const call = b.signals[t.support],
    r = call.recipients[0]
  t.support = undefined
  if (!r.result) reply(b, u, call, reason)
  else {
    if (r.trail) r.trail.push(xy(u))
    r.stopped = b.time
    r.stopReason = reason
    if (!u.down) note(b, u, 'Action', 'End covered move', reason + '.')
    u.nextThink = Math.min(u.nextThink, b.time + 0.1)
  }
}
function release(b: Battle, u: Unit, reason: string, notify = true) {
  const t = u.mind.team
  if (t.covering == null) return
  const call = b.signals[t.covering]
  t.covering = undefined
  call.ended = b.time
  call.endReason = reason
  if (!u.down) {
    if (notify && call.until - b.time > 0.35) sendNotice(b, u, call, 'Recall')
    note(b, u, 'Action', 'End covering fire', reason + '.')
    u.nextThink = Math.min(u.nextThink, b.time + 0.1)
  }
}
export function updateTeam(b: Battle, u: Unit) {
  const t = u.mind.team,
    now = b.time
  const unable = u.down
    ? 'Down'
    : u.aid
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
  if (t.covering != null) {
    const call = b.signals[t.covering]
    const why =
      unable ??
      (now >= call.until
        ? 'Time elapsed'
        : !u.target
          ? 'Lost sight'
          : u.moving
            ? 'Changed position'
            : u.mind.primary !== call.track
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
    if (r.trail && distance(r.trail.at(-1)!, u) > 0.16) r.trail.push(xy(u))
    r.progress = u.travel - (r.startTravel ?? u.travel)
    const why =
      unable ??
      (now >= call.until
        ? 'Time elapsed'
        : now - u.lastThreat < 0.4
          ? 'Incoming fire'
          : distance(u, u.cover ?? u.goal) < 0.2
            ? 'Arrived'
            : undefined)
    if (why) stopMoving(b, u, why)
  }
}
