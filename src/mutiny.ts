// A challenge belongs to a particular group of soldiers. Service numbers
// survive renames, changes of command and the loss of a signatory.
import type { Company, Result } from './campaign'
import type { Unit } from './sim'
import { clamp, date, last, type Soldier } from './model'
import { asking, entry } from './career'
import { unpair } from './growth'
import { finish, mail, openCase, signArticles } from './management'
import { keep, who, write } from './lives'
import { grudge, makePeace, regroup, ties, together } from './loyalties'
import { affinity, reputation } from './social'
import { endMentorships } from './school'

type Complaint =
  | 'Attacker reinstated'
  | 'Punished a friend'
  | 'Hearing denied'
  | 'Pay dispute'
  | 'Broken promise'
  | 'Left behind'
export type Dissent = {
  hurt?: {
    awaitingReturn?: boolean
    against?: number
    kind: Complaint
    day: number
    weight: number
    reason: string
  }
  refused?: { against: number; day: number; count: number }
  cooled?: number
  departure?: { day: number; reason: string; with: number[] }
}
type Signature = { id: number; via?: number; day: number; reason: string; field?: boolean }
export type Challenge = {
  origin: number
  since: number
  due: number
  against?: number
  raise?: number
  reason: string
  members: Signature[]
  mediated?: number
}
export const strikeOf = (c: Company, s: Soldier) => c.challenges?.find((p) => p.origin === s.strike)
const member = (c: Company, id: number) => c.team.find((s) => s.id === id)
const record = (c: Company, s: Soldier) => (c.files[s.id].dissent ??= {})
const order = (a: Soldier, b: Soldier) => a.id - b.id
const names = (c: Company, ids: number[]) => ids.map((id) => who(c, id)).join(', ')
const notice = (c: Company, s: Soldier, title: string, detail: string, peer?: number) =>
  write(c, s, c.day, title, detail, peer, true)

export function wronged(
  c: Company,
  s: Soldier,
  kind: Complaint,
  weight: number,
  reason: string,
  against?: number,
) {
  const r = record(c, s)
  const old = r.hurt
  const carried = old && c.day - old.day <= 10 ? Math.round(old.weight * 0.55) : 0
  r.hurt = {
    day: c.day,
    kind,
    weight: clamp(weight + carried),
    reason,
    ...(against != null && { against, ...(s.days && { awaitingReturn: true }) }),
  }
  notice(c, s, kind, reason, against)
}

// Morale alone cannot start a strike. Unresolved actions give it a cause.
// The same action can be the last straw for one soldier and pass for another.
function grievanceLoad(c: Company, s: Soldier) {
  const t = c.management.terms[s.id]
  const f = c.files[s.id]
  const v = f.dissent?.hurt
  const raw = v ? Math.max(0, v.weight - 6 * Math.max(0, c.day - v.day - 1)) : 0
  const fatigue = (s.outlook?.strain ?? 0) * 0.12 + Math.max(0, 55 - s.fitness) * 0.18
  return Math.round(
    raw +
      fatigue +
      (100 - s.morale) * 0.32 +
      (65 - (t?.loyalty ?? 65)) * 0.34 +
      (70 - (t?.confidence ?? 70)) * 0.23 -
      f.traits.professionalism * 0.38 -
      f.traits.loyalty * 0.24,
  )
}
function strength(c: Company, s: Soldier, friend: number) {
  const t = ties(c, s)?.ties[friend]
  if (grudge(c, s, friend) || reputation(s, friend) < 45) return 0
  return (
    (together(c, s, friend) ? 21 : 0) +
    (t?.rescued ? 21 : 0) +
    (s.partner === friend ? 12 : 0) +
    (c.files[s.id].life?.regular?.peer === friend ? 12 : 0) +
    Math.min(12, t?.strength ?? 0) +
    affinity(s, friend) * 0.26 +
    (reputation(s, friend) - 50) * 0.32
  )
}
function close(c: Company, s: Soldier, id: number) {
  return (
    together(c, s, id) ||
    ties(c, s)?.ties[id]?.rescued ||
    c.files[s.id].life?.regular?.peer === id ||
    s.partner === id ||
    affinity(s, id) >= 60
  )
}
export function demands(c: Company, p: Challenge) {
  if (p.against != null) return 'Stand ' + who(c, p.against) + ' down for four days'
  if (p.raise) return 'Raise ' + who(c, p.origin) + '’s daily pay by $' + p.raise
  return 'Give every signer two days off the deployment roster'
}
function join(c: Company, p: Challenge, s: Soldier, reason: string, via?: number, field = false) {
  if (s.strike != null || s.id === p.against) return
  s.strike = p.origin
  p.members.push({ id: s.id, ...(via != null && { via }), day: c.day, reason, ...(field && { field }) })
  notice(
    c,
    s,
    via == null ? 'Refusing duty' : 'Joined the mutiny · ' + who(c, via),
    reason,
    via ?? p.against,
  )
  if (via != null) {
    const v = member(c, via)
    if (v)
      notice(
        c,
        v,
        'Signed beside me · ' + last(s),
        '“I thought I’d be standing at that gate on my own.”',
        s.id,
      )
  }
}
function open(c: Company, s: Soldier, reason: string, against?: number, pay = false) {
  const p: Challenge = {
    origin: s.id,
    since: c.day,
    due: c.day + 2,
    reason,
    ...(against != null && { against }),
    members: [],
  }
  if (pay) p.raise = Math.max(10, asking(s, c.files[s.id], false) - s.pay)
  ;(c.challenges ??= []).push(p)
  join(c, p, s, reason)
  return p
}
function announce(c: Company, p: Challenge) {
  const roster = names(
    c,
    p.members.map((m) => m.id),
  )
  mail(
    c,
    (p.members.length > 1 ? 'Mutiny' : 'Refusing duty') + ' · ' + who(c, p.origin),
    roster +
      ' will not deploy. ' +
      p.reason +
      ' ' +
      demands(c, p) +
      '. Respond in Personnel before ' +
      date(p.due) +
      '. Those who walk will leave the company permanently.',
    'Personnel',
  )
}

// Record actual decisions before the morning meeting. An ally who merely
// overheard a call, a casualty and an uncalled reserve do not sign.
function fieldBreak(c: Company, field: Unit[], results: Result[]) {
  const incidents = field
    .flatMap((u) => {
      const s = member(c, u.s.id)
      const events = u.reflection?.events
      const e = events?.find((v) => v.kind === 'Refused order')
      if (!s || u.reserve || e?.peer == null) return []
      const follower = events?.find((v) => v.kind === 'Mutiny')?.peer
      const full = follower != null || events?.some((v) => v.kind === 'Insubordination')
      const r = record(c, s)
      const prior = r.refused
      const count = prior?.against === e.peer && c.day - prior.day <= 12 ? prior.count + 1 : 1
      r.refused = { against: e.peer, day: c.day, count }
      if (!full && count < 2) return []
      return [{ s, against: e.peer, follower, reason: e.detail }]
    })
    .sort((a, b) => Number(a.follower != null) - Number(b.follower != null) || order(a.s, b.s))
  for (const { s, against, follower, reason } of incidents) {
    const row = results.find((v) => v.id === s.id)
    const leader = member(c, against)
    const title = follower != null ? 'Mutiny' : 'Insubordination'
    if (row) (row.notes ??= []).push(title + ' · ' + reason)
    if (!leader) {
      notice(
        c,
        s,
        'Command ended',
        '“I wanted someone else in charge. I never wanted it to happen like this.”',
        against,
      )
      continue
    }
    if (s.strike != null) continue
    const current = c.challenges?.find((p) => p.against === against)
    const incident = grudge(c, s, against)
    const source = incident ? incident.cause + ' · ' + incident.place + '. ' : ''
    const words =
      source +
      'At ' +
      c.reports[0].record.plan.mission.name +
      ', ' +
      last(s) +
      ' rejected ' +
      last(leader) +
      '’s command. ' +
      (follower != null
        ? '“We stay together. Put us on the same charge.”'
        : '“I’ll turn in my kit before I take another order from him.”')
    if (current) join(c, current, s, words, follower ?? current.origin, true)
    else open(c, s, words, against)
    const terms = signArticles(c, s)
    terms.confidence = clamp(terms.confidence - 9)
  }
}

// Read yesterday's signatories as a snapshot. A recruit can be drawn in by
// either of two overlapping circles, but cannot recruit further until tomorrow.
function canvass(c: Company, strikes: Challenge[], roster: Soldier[]) {
  const choices = roster.flatMap((s) => {
    if (s.days || s.stoodDown || s.strike != null || (c.files[s.id].dissent?.cooled ?? 0) > c.day)
      return []
    const list = strikes.flatMap((p) => {
      if (p.against === s.id || p.due <= c.day || p.mediated === s.id) return []
      const friends = p.members
        .filter((m) => close(c, s, m.id) && strength(c, s, m.id) > 0)
        .sort((a, b) => strength(c, s, b.id) - strength(c, s, a.id) || a.id - b.id)
      if (!friends.length) return []
      const via = friends[0].id
      const other = p.against
      const backing = strength(c, s, via)
      const conflict = other == null ? 0 : strength(c, s, other)
      const heat = other == null ? 0 : (grudge(c, s, other)?.heat ?? 0)
      const score =
        backing -
        conflict * 0.85 +
        heat * 0.55 +
        (friends.length - 1) * 8 +
        (s.character!.Cooperation - 50) * 0.14 +
        grievanceLoad(c, s) * 0.46 -
        c.files[s.id].traits.professionalism * 0.4
      return [{ s, p, via, score, conflict, backing }]
    })
    const choice = list.sort((a, b) => b.score - a.score || a.p.origin - b.p.origin)[0]
    return choice ? [choice] : []
  })
  for (const { s, p, via, score, conflict, backing } of choices) {
    if (score >= 25) {
      const why = ties(c, s)?.ties[via]?.rescued
        ? '“He went back out for me. Don’t ask me to go in without him.”'
        : p.against != null && grudge(c, s, p.against)
          ? '“I can give you another date and another place. He did it to me too.”'
          : together(c, s, via)
            ? '“We’ve passed the bread down that table every night. I’m not stepping over him to get to the truck.”'
            : '“Give me the pencil. Don’t bother finding a clean sheet.”'
      join(c, p, s, why, via)
    } else if (p.against != null && conflict > backing && p.since === c.day) {
      const accused = who(c, p.against)
      notice(
        c,
        s,
        'Would not sign · ' + who(c, via),
        '“I know what I owe ' + accused + '. I’ll stand up for him too.”',
        via,
      )
      const peer = member(c, via)!
      ;(peer.trust ??= {})[s.id] = clamp(reputation(peer, s.id) - 9)
      notice(
        c,
        peer,
        'On the other side · ' + last(s),
        '“I left a space beside my name. He walked straight past me to ' + accused + '.”',
        s.id,
      )
    }
  }
}
function release(c: Company, s: Soldier) {
  delete s.strike
  record(c, s).cooled = c.day + 5
}
function remove(c: Company, p: Challenge) {
  c.challenges = c.challenges?.filter((q) => q !== p)
  if (!c.challenges?.length) delete c.challenges
}
function concede(c: Company, p: Challenge, reason: string) {
  for (const m of p.members) {
    const s = member(c, m.id)!
    release(c, s)
    const r = record(c, s)
    if (m.id === p.origin && p.against == null) delete r.hurt
    if (p.against != null) {
      if (r.hurt?.against === p.against) delete r.hurt
      delete r.refused
      makePeace(c, s, p.against, c.day, 18, 'Command heard the complaint')
    }
    s.morale = clamp(s.morale + 5)
    notice(
      c,
      s,
      'Back on the roster',
      reason + ' “I’ll get my bag. It’s been packed since yesterday.”',
      p.against,
    )
  }
  remove(c, p)
  mail(
    c,
    'Returned to duty · ' + who(c, p.origin),
    reason +
      ' The protest ended. ' +
      names(
        c,
        p.members.map((m) => m.id),
      ) +
      ' remain with the company.',
    'Personnel',
  )
}

export function walkers(c: Company, p: Challenge) {
  return p.members
    .filter((m) => {
      if (m.id === p.origin || m.field) return true
      const s = member(c, m.id)!
      const loyalty = Math.max(m.via == null ? 0 : strength(c, s, m.via), strength(c, s, p.origin))
      const peerPressure = p.members.filter((v) => v.id !== s.id && close(c, s, v.id)).length
      return (
        loyalty +
          peerPressure * 5 +
          grievanceLoad(c, s) * 0.7 +
          (p.against != null ? (grudge(c, s, p.against)?.heat ?? 0) * 0.35 : 0) >=
        27 + c.files[s.id].traits.loyalty * 0.75
      )
    })
    .map((m) => m.id)
}

// A mediator needs independent standing with the group. A witness who
// backed the refusal in combat will not abandon the others at a hearing.
export function mediators(c: Company, p: Challenge) {
  if (p.mediated != null) return []
  return c.team
    .flatMap((s) => {
      if (
        s.id === p.against ||
        s.strike != null ||
        s.stoodDown ||
        s.days ||
        s.restDay ||
        s.training ||
        s.course
      )
        return []
      const returns = p.members
        .filter((m) => {
          if (m.field) return false
          const v = member(c, m.id)!
          const respect = strength(c, v, s.id)
          if (respect < 12 || reputation(v, s.id) < 50) return false
          if (m.id === p.origin) {
            if (p.against == null || p.members.length > 1) return false
            return respect >= (grudge(c, v, p.against)?.heat ?? 0) + 5
          }
          return (
            respect + s.character!.Empathy * 0.26 >=
            (m.via == null ? (grudge(c, v, p.against!)?.heat ?? 0) * 0.5 : strength(c, v, m.via)) +
              grievanceLoad(c, v) * 0.5
          )
        })
        .map((m) => m.id)
      return returns.length ? [{ s, returns }] : []
    })
    .sort((a, b) => b.returns.length - a.returns.length || order(a.s, b.s))
}
// Settling a second complaint cannot shorten a suspension. Remember the
// independent term if an inquiry could still be closed early.
function suspend(c: Company, s: Soldier, days: number) {
  const pending = openCase(c, 'inquiry', s.id)?.dispatch?.inquiry
  if (pending) pending.otherSuspensionUntil = Math.max(pending.otherSuspensionUntil ?? 0, c.day + days)
  s.stoodDown = Math.max(s.stoodDown ?? 0, days)
}
export function resolveChallenge(c: Company, origin: number, choice: 'Accept' | 'Mediate', id?: number) {
  const p = c.challenges?.find((a) => a.origin === origin)
  if (!p || c.battle || c.funds < 0 || c.day >= p.due) return false
  if (choice === 'Mediate') {
    const option = mediators(c, p).find((v) => v.s.id === id)
    if (!option) return false
    const { s, returns } = option
    p.mediated = s.id
    s.restDay = true
    notice(
      c,
      s,
      'Between two sides',
      '“I spoke to each of them on his own. Nobody was going to back down with the whole room watching.”',
      origin,
    )
    if (returns.includes(origin)) concede(c, p, last(s) + ' brokered a truce.')
    else {
      for (const who of returns) {
        const v = member(c, who)!
        release(c, v)
        v.morale = clamp(v.morale - 4)
        notice(
          c,
          v,
          'Withdrew my name · ' + last(s),
          '“He asked who would look after the ones still here. I couldn’t give him an answer.”',
          s.id,
        )
      }
      p.members = p.members.filter((m) => !returns.includes(m.id))
      mail(
        c,
        'Hearing · ' + last(s),
        names(c, returns) +
          ' returned to duty. ' +
          who(c, origin) +
          ' is still refusing. The deadline stands.',
        'Personnel',
      )
    }
    return true
  }
  const leader = p.against != null ? member(c, p.against) : undefined
  const s = member(c, origin)!
  if (leader) {
    suspend(c, leader, 4)
    leader.morale = clamp(leader.morale - 12)
    const terms = signArticles(c, leader)
    terms.confidence = clamp(terms.confidence - 12)
    const inCommand = c.leader === leader.id || p.members.some((m) => m.field)
    if (c.leader === leader.id)
      c.leader =
        c.team.find((v) => v !== leader && !v.stoodDown && (v.strike == null || v.strike === origin))
          ?.id ?? origin
    notice(
      c,
      leader,
      inCommand ? 'Relieved of command' : 'Stood down by petition',
      '“They took my name off the board in front of everybody. Four days. They could have told me first.”',
      origin,
    )
    ;(leader.trust ??= {})[origin] = clamp(reputation(leader, origin) - 14)
  } else if (p.raise) {
    s.pay += p.raise
    const terms = c.files[s.id].contract
    terms.due = s.ops + 5
    terms.until = 0
    delete terms.suspended
    delete terms.counter
    terms.message = 'Settlement · $' + s.pay + ' daily'
    entry(c.files[s.id], c.day, 'Contract', 'Pay settlement', terms.message)
    const articles = signArticles(c, s)
    articles.loyalty = clamp(articles.loyalty + 12)
  } else for (const m of p.members) suspend(c, member(c, m.id)!, 2)
  concede(c, p, demands(c, p) + '.')
  return true
}

// Departures are simultaneous. Decide who goes before erasing any edges,
// then let each remaining witness respond to the loss of specific friends.
function desert(c: Company, due: Challenge[]) {
  const gone = new Set(due.flatMap((p) => walkers(c, p)))
  const roster = c.team.slice().sort(order)
  const deserters = roster.filter((s) => gone.has(s.id))
  if (!deserters.length) return
  for (const p of due) {
    const ids = p.members.map((m) => m.id).filter((id) => gone.has(id))
    for (const m of p.members) {
      const s = member(c, m.id)!
      release(c, s)
      if (!gone.has(s.id)) {
        notice(
          c,
          s,
          'Stayed at the gate',
          '“I said I’d sign. I didn’t say I’d get on that bus. He wouldn’t look at me.”',
          p.origin,
        )
        s.morale = clamp(s.morale - 7)
        continue
      }
      const kin = ids.filter((id) => id !== s.id)
      record(c, s).departure = { day: c.day, reason: p.reason, with: kin }
      const line =
        s.id === p.origin
          ? '“I gave them until this morning. I’ve left the key inside the door.”'
          : '“One fare as far as the bridge. Same as the man in front of me.”'
      notice(
        c,
        s,
        'Deserted',
        line + (kin.length ? ' Left with ' + names(c, kin) + '.' : ' Left alone.'),
        m.via ?? p.against,
      )
    }
    mail(
      c,
      (ids.length > 1 ? 'Company split' : 'Desertion') + ' · ' + names(c, ids),
      p.reason +
        ' ' +
        names(c, ids) +
        ' left before roll call. Their issued kit is in the armory and their files are in Personnel. They are gone for good.',
      'Personnel',
    )
    remove(c, p)
  }
  for (const s of roster) {
    if (gone.has(s.id)) continue
    const friends = deserters.filter((v) => close(c, s, v.id) && strength(c, s, v.id) >= 16)
    if (!friends.length) continue
    const friend = friends.sort((a, b) => strength(c, s, b.id) - strength(c, s, a.id) || order(a, b))[0]
    const loyal = signArticles(c, s)
    s.morale = clamp(s.morale - 9 * friends.length)
    loyal.loyalty = clamp(loyal.loyalty - 8 * friends.length)
    keep(c, s).wants.Company = clamp(keep(c, s).wants.Company + 18 * friends.length)
    const grief = ties(c, s)?.ties[friend.id]?.rescued
      ? '“He carried me through the wire. This morning I watched him go through it alone.”'
      : '“There’s a clean patch on the wall where he pinned that photograph. I keep looking up.”'
    wronged(
      c,
      s,
      'Left behind',
      Math.min(66, 18 * friends.length + strength(c, s, friend.id) * 0.44),
      last(friend) + ' deserted. ' + grief,
    )
  }
  for (const s of deserters) {
    unpair(c, s, 'Deserted.')
    s.training = false
    delete c.files[s.id].request
    delete c.management.terms[s.id]
    delete s.restDay
    delete s.stoodDown
  }
  for (const item of c.stores.items) if (item.holder != null && gone.has(item.holder)) delete item.holder
  for (const m of c.inbox) {
    const d = m.dispatch
    if (
      d &&
      !d.answer &&
      ((d.person != null && gone.has(d.person)) || (d.other != null && gone.has(d.other)))
    )
      finish(m, 'Closed after desertion.')
  }
  c.team = c.team.filter((s) => !gone.has(s.id))
  ;(c.deserted ??= []).unshift(...deserters)
  if (gone.has(c.leader)) c.leader = c.team[0]?.id ?? -1
  endMentorships(c)
  regroup(c, c.day)
}

export function rollCall(c: Company, action?: { field: Unit[]; results: Result[] }) {
  const before = new Map(c.challenges?.map((p) => [p.origin, p.members.length]))
  for (const p of [...(c.challenges ?? [])]) {
    if (p.against != null && !member(c, p.against))
      concede(c, p, who(c, p.against) + ' has left the detail.')
  }
  if (action) fieldBreak(c, action.field, action.results)
  const due = (c.challenges ?? []).filter((p) => c.day >= p.due)
  if (due.length) desert(c, due)
  const roster = c.team.slice().sort(order)
  for (const s of roster) {
    const r = c.files[s.id].dissent
    if (!r?.hurt) continue
    const accused = r.hurt.against
    if (accused != null && (!member(c, accused) || member(c, accused)?.stoodDown)) {
      delete r.hurt
      continue
    }
    if (s.strike != null || s.stoodDown || s.days || (r.cooled ?? 0) > c.day) continue
    // The first chance to object to serving with the shooter may come
    // weeks after the ruling. Leave the original date in the service file.
    if (r.hurt.awaitingReturn && accused != null) {
      r.hurt.day = c.day
      delete r.hurt.awaitingReturn
      notice(
        c,
        s,
        'Back on the roster · ' + who(c, accused),
        '“The doctor asked if I could carry a rifle again. I asked who else would be carrying one.”',
        accused,
      )
    }
    if (c.day - r.hurt.day > 8) {
      delete r.hurt
      continue
    }
    if (grievanceLoad(c, s) < 50) continue
    if (accused != null) {
      const protest = c.challenges?.find((p) => p.against === accused)
      if (protest) join(c, protest, s, r.hurt.reason)
      else open(c, s, r.hurt.reason, accused)
      continue
    }
    const pay = r.hurt.kind === 'Hearing denied' || r.hurt.kind === 'Pay dispute'
    open(c, s, r.hurt.reason, undefined, pay)
  }
  for (const p of [...(c.challenges ?? [])]) {
    if (p.against != null && (!member(c, p.against) || member(c, p.against)?.stoodDown))
      concede(c, p, who(c, p.against) + ' is no longer on the detail.')
  }
  const strikes = c.challenges ?? []
  canvass(c, strikes, roster)
  for (const p of strikes) if (before.get(p.origin) !== p.members.length) announce(c, p)
}
