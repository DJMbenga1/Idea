// Campaign relationships are directional. A believes he owes B, or resents
// him. B can have a very different account. Only the briefing copies below
// are available to a soldier in combat.
import { dangerous, forgive, reconsider, type FireHistory } from './friendlyFire'
import type { Company, Result } from './campaign'
import type { Unit } from './sim'
import { clamp, last, type Soldier } from './model'
import { affinity, reputation } from './social'
import { service } from './history'
import { keep, write, who } from './lives'
import { compatibility, identityOf } from './identity'
import type { FieldTie } from './resolve'

type Cause =
  | 'Witnessed attack'
  | 'Deliberate fire'
  | 'Recriminations'
  | 'Friendly fire'
  | 'Broken cover'
  | 'Left out'
  | 'Walked away'
  | 'Took sides'
  | 'Friction'
  | 'Upstaged'
  | 'Theft'
  | 'False accusation'
  | 'Fist fight'
  | 'Unpaid debt'
  | 'Gave him away'
  | 'Made a fool of him'
  | 'Broke his work'
export type Grudge = {
  cause: Cause
  day: number
  place: string
  heat: number
  friend?: number
  cooled?: number
}
type Tie = {
  days: number
  strength: number
  recent?: number
  rescued?: { day: number; place: string }
  grudge?: Grudge
  fire?: FireHistory
  sided?: number
  rebuffed?: number
}
export type Contest = {
  peer: number
  since: number
  won: number
  lost: number
  tied: number
  streak: number
  last: number
}
export type Loyalties = { ties: Record<number, Tie>; groups: number[][]; contest?: Contest }
export function ties(c: Company, s: Soldier) {
  return c.files[s.id]?.loyalties
}
function relations(c: Company, s: Soldier): Loyalties {
  return (c.files[s.id].loyalties ??= { ties: {}, groups: [] })
}
export function tie(c: Company, s: Soldier, id: number): Tie {
  return (relations(c, s).ties[id] ??= { days: 0, strength: 0 })
}
export function grudge(c: Company, s: Soldier, id: number) {
  return ties(c, s)?.ties[id]?.grudge
}
export function circles(c: Company, s: Soldier) {
  const active = new Set(c.team.map((v) => v.id))
  return (ties(c, s)?.groups ?? []).filter((g) => g.every((id) => active.has(id)))
}
export function together(c: Company, s: Soldier, id: number) {
  return circles(c, s).some((group) => group.includes(id))
}

const hurts: Record<Cause, [string, string]> = {
  'Witnessed attack': [
    'I could see both men. Nobody needs to tell me what I saw.',
    'Every time I close my eyes I’m back there, just as he starts to turn.',
  ],
  'Deliberate fire': [
    'There was time for him to recognise me. He took that time and fired.',
    'I keep coming back to how still he was when he turned toward me.',
  ],
  Recriminations: [
    'He told the whole room I meant to do it. I’ve said sorry till I’m sick of the sound of it.',
    'Every time I sit down someone gets up. I know who’s been talking.',
  ],
  'Friendly fire': [
    'They asked me which way I’d been facing. Nobody asked him which way he’d been pointing.',
    'I get to hear him call it an accident every time I change the dressing.',
  ],
  'Broken cover': [
    'He said he had the crossing. I believed him. That’s the part I keep going over.',
    'I got to the middle and his gun went quiet. We can talk about why when he’s stood where I stood.',
  ],
  'Left out': [
    'I’ll save him the trouble of finding an excuse tomorrow.',
    'Spent half the evening pretending I’d only come in for the salt.',
  ],
  'Walked away': [
    'I counted him in when I gave the order. That left a hole the width of a man.',
    'The others had to go on without him. One of them kept looking back.',
  ],
  'Took sides': [
    'You learn quite a bit about a man by the way he treats your friends.',
    'I wasn’t there. I do know who came looking for me afterwards.',
  ],
  Friction: [
    'We finished the argument in the yard. I’m still having it in my head.',
    'He calls it a difference of opinion. Funny how I’m always the one paying for it.',
  ],
  Upstaged: [
    'I know the number they gave him. I’d like to know who was watching my end of the road.',
    'He can have the praise. I’d like my name left on the work.',
  ],
  Theft: [
    'It’s not the money. I left that locker open because I thought I could.',
    'I count everything twice now. He did that. That’s what he took.',
  ],
  'False accusation': [
    'He said it in front of everyone. He’ll have to take it back in front of everyone.',
    'They all looked at their plates. Not one of them looked at me.',
  ],
  'Fist fight': [
    'My jaw still clicks when I eat. I think of him three times a day.',
    'I’ve been hit before. It’s the look on his face I can’t shift.',
  ],
  'Unpaid debt': [
    'I don’t need it back. I need him to stop walking the long way round the yard.',
    'He bought a round on Friday. With whose money, I’d like to know.',
  ],
  'Gave him away': [
    'I told one man. One. And I could hear it in the washroom by morning.',
    'I’d kept that shut for years. He had it for a week.',
  ],
  'Made a fool of him': [
    'I laughed along with it. I’d like to know what else I was supposed to do.',
    'They’ll have forgotten by Sunday. I won’t have.',
  ],
  'Broke his work': [
    'I found the pieces in the stove. He hadn’t even let it burn properly.',
    'You can’t be angry at a thing like that. You just stand there holding the bits.',
  ],
}
export function slight(
  c: Company,
  s: Soldier,
  id: number,
  day: number,
  cause: Cause,
  amount: number,
  place: string,
  friend?: number,
) {
  const t = tie(c, s, id)
  const old = t.grudge
  const heat = clamp((old?.heat ?? 0) + amount)
  const first = !old || (old.heat < 45 && heat >= 45)
  // A minor slight can reopen an old wound without replacing its origin.
  if (!old || amount >= old.heat)
    t.grudge = { day, cause, place, heat, ...(friend != null ? { friend } : {}) }
  else {
    old.heat = heat
    old.cooled = day
  }
  if (!first && old?.cause === cause && heat === 100) return
  const quote = hurts[cause][Number(s.character!.Sensitivity >= 55)]
  write(
    c,
    s,
    day,
    (first ? 'Grudge · ' : 'Still raw · ') + who(c, id),
    cause +
      ' · ' +
      place +
      (friend != null ? ' · For ' + who(c, friend) : '') +
      '. “' +
      quote +
      '” Grudge ' +
      heat +
      '/100.',
    id,
    first,
  )
}
export function makePeace(c: Company, s: Soldier, id: number, day: number, amount: number, how: string) {
  const t = ties(c, s)?.ties[id]
  const g = t?.grudge
  if (!t || !g) return
  const before = g.heat
  g.heat = Math.max(0, before - amount)
  g.cooled = day
  const over = g.heat < 12
  if (over) delete t.grudge
  if (t.fire && !t.fire.forgiven) {
    if (over) {
      forgive(c, s, id, t.fire, day, how)
      return
    }
    if (how !== 'Time apart') t.fire.amends = day
  }
  const line = over
    ? how === 'Time apart'
      ? 'I had to think to remember what we fell out over.'
      : 'It happened. So did what he did for me after. I can work with him.'
    : how === 'Talked it out'
      ? 'I believe he’s sorry. Give me a little while yet.'
      : 'I’ll give him that one. I was watching.'
  if (how !== 'Time apart' || over)
    write(
      c,
      s,
      day,
      (over ? 'Let it go · ' : 'Thaw · ') + who(c, id),
      how + '. “' + line + '” Grudge ' + before + ' → ' + (over ? 0 : g.heat) + '.',
      id,
      over,
    )
}
export function exclusion(c: Company, s: Soldier, peer: number, day: number, missed: number) {
  if (missed >= 2) slight(c, s, peer, day, 'Left out', 19, 'Mess hall')
}

// A trusted listener can take a side in one direct dispute. No retelling
// of a retelling, no treating gossip as a field observation.
function takeSide(c: Company, source: Soldier, listener: Soldier, day: number) {
  const l = keep(c, listener)
  const close =
    together(c, listener, source.id) ||
    l.regular?.peer === source.id ||
    affinity(listener, source.id) >= 50
  if (!close || reputation(listener, source.id) < 50) return
  const candidate = Object.entries(ties(c, source)?.ties ?? {})
    .filter(
      ([, t]) =>
        t.grudge && t.grudge.heat >= 35 && t.grudge.cause !== 'Took sides' && day - t.grudge.day <= 8,
    )
    .sort((a, b) => b[1].grudge!.heat - a[1].grudge!.heat)[0]
  if (!candidate) return
  const id = Number(candidate[0]),
    g = candidate[1].grudge!
  if (
    id === listener.id ||
    !c.team.some((v) => v.id === id) ||
    ties(c, listener)?.ties[id]?.sided === g.day
  )
    return
  const t = tie(c, listener, id)
  t.sided = g.day
  if (
    together(c, listener, id) ||
    affinity(listener, id) >= 42 ||
    t.rescued ||
    reputation(listener, id) >= 65
  ) {
    write(
      c,
      listener,
      day,
      'Caught between friends',
      last(source) +
        ' spoke about ' +
        who(c, id) +
        ' · ' +
        g.cause +
        '. “I know the two of you. I won’t pass that on.”',
      source.id,
    )
    if (listener.character!.Cooperation >= 55)
      makePeace(c, source, id, day, 8, 'A friend spoke up for him')
    return
  }
  const force = Math.round(10 + g.heat * 0.19 + listener.character!.Empathy * 0.09)
  slight(c, listener, id, day, 'Took sides', force, 'Over supper', source.id)
  write(
    c,
    source,
    day,
    'Someone listened',
    '“I told ' +
      last(listener) +
      ' about ' +
      who(c, id) +
      '. I thought he’d tell me to get over it. He didn’t.”',
    listener.id,
  )
}
export function evidence(c: Company, s: Soldier, id: number, day: number, weight: number) {
  const t = tie(c, s, id)
  if (t.recent !== day) t.days++
  t.strength = Math.min(14, t.strength + weight)
  t.recent = day
}
export function atTable(c: Company, a: Soldier, b: Soldier, day: number) {
  takeSide(c, a, b, day)
  takeSide(c, b, a, day)
  for (const [s, v] of [
    [a, b],
    [b, a],
  ]) {
    evidence(c, s, v.id, day, 2)
    if (grudge(c, s, v.id)?.cause === 'Left out') makePeace(c, s, v.id, day, 10, 'A place at the table')
  }
}
export function socialPull(c: Company, a: Soldier, b: Soldier) {
  if (together(c, a, b.id)) return 12
  const mutual = Object.keys(ties(c, a)?.ties ?? {}).some((id) => {
    const x = Number(id)
    return (
      x !== b.id &&
      c.team.some((s) => s.id === x) &&
      (ties(c, a)?.ties[x]?.strength ?? 0) >= 4 &&
      (ties(c, b)?.ties[x]?.strength ?? 0) >= 4
    )
  })
  return (
    (mutual ? 10 : 0) +
    Math.round(compatibility(a, b, c.seed) * 0.15) -
    Math.round((grudge(c, a, b.id)?.heat ?? 0) * 0.35)
  )
}
// Leave private meetings and ward visits alone. Once two friends have
// chosen one another, a familiar face can still pull up a third chair.
export function thirdChair(c: Company, a: Soldier, b: Soldier, free: Soldier[], day: number) {
  const interest = (s: Soldier, v: Soldier) => {
    if (reputation(s, v.id) < 43 || grudge(c, s, v.id) || (s.history?.resentment[v.id] ?? 0) >= 20)
      return -100
    return (
      Math.min(10, ties(c, s)?.ties[v.id]?.strength ?? 0) +
      affinity(s, v.id) * 0.09 +
      compatibility(s, v, c.seed) * 0.08 +
      (together(c, s, v.id) ? 6 : 0)
    )
  }
  const guests = free
    .flatMap((v) => {
      const l = keep(c, v)
      if (l.wants.Company < 19 || l.wants.Quiet > l.wants.Company + 18 || l.regular?.missed) return []
      const x = Math.min(interest(a, v), interest(v, a)),
        y = Math.min(interest(b, v), interest(v, b))
      if (Math.min(x, y) < 1 || Math.max(x, y) < 2) return []
      return [{ v, score: (x + y) * 3 + l.wants.Company + v.character!.Cooperation * 0.1 }]
    })
    .sort((a, b) => b.score - a.score || a.v.id - b.v.id)
  const closed = together(c, a, b.id) && a.character!.Cooperation + b.character!.Cooperation < 110
  const guest = guests.find(
    ({ v }) =>
      !closed ||
      together(c, a, v.id) ||
      together(c, b, v.id) ||
      affinity(a, v.id) >= 40 ||
      affinity(b, v.id) >= 40,
  )?.v
  for (const { v } of guests) {
    if (v === guest || v.character!.Sensitivity < 45 || keep(c, v).wants.Company < 26) continue
    const host = interest(v, a) > interest(v, b) ? a : b
    const t = tie(c, v, host.id)
    if (t.strength < 2 || t.rebuffed === day) continue
    if (t.rebuffed != null && day - t.rebuffed <= 12)
      slight(c, v, host.id, day, 'Left out', 24, 'Mess hall')
    else
      write(
        c,
        v,
        day,
        'No room at the table',
        guest
          ? '“' +
              last(host) +
              ' shifted his things for ' +
              last(guest) +
              '. I stood there holding my tray.”'
          : '“' + last(host) + ' said the chair was taken. Nobody sat in it.”',
        host.id,
      )
    t.rebuffed = day
  }
  if (!guest) return
  for (const host of [a, b]) {
    evidence(c, host, guest.id, day, 2)
    evidence(c, guest, host.id, day, 2)
    ;(host.bonds ??= {})[guest.id] = clamp((host.bonds[guest.id] ?? 0) + 1)
    ;(guest.bonds ??= {})[host.id] = clamp((guest.bonds[host.id] ?? 0) + 1)
  }
  const repeat = together(c, guest, a.id) && together(c, guest, b.id)
  const line = repeat
    ? 'The cook asked which of us was paying. All three hands went in the air.'
    : guest.character!.Cooperation >= 55
      ? 'They gave me the chair that rocks. By the time I noticed, I’d told them half my life.'
      : 'I went over to borrow the pepper. I got it back to my table an hour later.'
  write(c, guest, day, 'A third chair · ' + last(a) + ' and ' + last(b), '“' + line + '”', a.id)
  return guest
}
function accepts(c: Company, s: Soldier, id: number) {
  const t = ties(c, s)?.ties[id]
  return (
    !!t &&
    t.days >= 2 &&
    t.strength >= 4 &&
    (t.grudge?.heat ?? 0) < 25 &&
    reputation(s, id) >= 45 &&
    (s.history?.resentment[id] ?? 0) < 25
  )
}

// Build from a single snapshot, in permanent service-number order. Every
// edge must be mutual. A shared friend alone cannot merge two cliques.
export function regroup(c: Company, day: number) {
  const roster = c.team.slice().sort((a, b) => a.id - b.id)
  const edges = new Map<number, Set<number>>()
  for (const s of roster) {
    edges.set(
      s.id,
      new Set(
        roster.filter((v) => s !== v && accepts(c, s, v.id) && accepts(c, v, s.id)).map((v) => v.id),
      ),
    )
  }
  const groups: number[][] = []
  for (const [a, friends] of edges)
    for (const b of friends)
      if (b > a)
        for (const d of friends)
          if (d > b && edges.get(b)!.has(d)) {
            if (groups.some((g) => g.includes(a) && g.includes(b) && g.includes(d))) continue
            const group = [a, b, d]
            for (const x of friends)
              if (!group.includes(x) && group.every((id) => edges.get(x)!.has(id))) group.push(x)
            groups.push(group.sort((i, j) => i - j))
          }
  for (const s of roster) {
    const before = ties(c, s)?.groups ?? []
    const after = groups.filter((g) => g.includes(s.id))
    if (!before.length && !after.length) continue
    const others = (all: number[][]) => [...new Set(all.flat())].filter((id) => id !== s.id)
    const old = others(before),
      now = others(after)
    const left = old.filter((id) => !now.includes(id)),
      joined = now.filter((id) => !old.includes(id))
    relations(c, s).groups = after
    if (joined.length) {
      const line =
        s.character!.Cooperation >= 55
          ? 'They’ve started asking where I am if I’m late. I’ve been making a point of being late.'
          : 'I told them I had other things to do. They kept the seat anyway.'
      write(
        c,
        s,
        day,
        old.length ? 'A wider circle' : 'A clique forms',
        now.map((id) => who(c, id)).join(', ') + '. “' + line + '”',
        joined[0],
        true,
      )
    }
    if (left.length) {
      const lost = left.find((id) => c.fallen.some((v) => v.id === id))
      const line =
        lost != null
          ? 'Nobody wanted to sit at that table tonight. We took our plates outside.'
          : now.length
            ? 'It’s easier to talk when there are fewer of us. I feel rotten for saying it.'
            : 'Funny how slowly a table empties. And then one day it’s just a table.'
      write(
        c,
        s,
        day,
        now.length ? 'A smaller circle' : 'The clique breaks up',
        left.map((id) => who(c, id)).join(', ') + '. “' + line + '”',
        lost ?? left[0],
        true,
      )
      const life = keep(c, s)
      life.wants.Company = clamp(life.wants.Company + (lost != null ? 14 : 7))
    }
  }
}
export function nightfall(c: Company, day: number) {
  const meeting = c.encounters?.findLast((e) => !e.arranged && e.day === day + 1)
  for (const s of c.team) {
    if (meeting && (meeting.a === s.id || meeting.b === s.id)) {
      const id = meeting.a === s.id ? meeting.b : meeting.a
      if (meeting.routine === 'Friction') slight(c, s, id, day, 'Friction', 15, meeting.title)
      else if (meeting.title === 'Clearing the air' || meeting.title === 'A difficult truce')
        makePeace(c, s, id, day, 18, 'Talked it out')
      else evidence(c, s, id, day, meeting.title === 'At the mess table' ? 2 : 1)
    }
    for (const [id, t] of Object.entries(ties(c, s)?.ties ?? {})) {
      if (t.recent != null && day - t.recent >= 14) t.strength = Math.max(0, t.strength - 1)
      if (t.fire && !t.fire.forgiven && c.team.some((v) => v.id === Number(id))) {
        reconsider(c, s, Number(id), t.fire, day)
        continue
      }
      const g = t.grudge
      const hold = 4 + Math.round(identityOf(s, c.seed).facets.Steadfastness / 28)
      if (g && day - (g.cooled ?? g.day) >= hold) makePeace(c, s, Number(id), day, 6, 'Time apart')
    }
    const contest = ties(c, s)?.contest
    if (
      contest &&
      (day - contest.last >= 12 ||
        (!c.team.some((v) => v.id === contest.peer) &&
          !c.captives?.some((v) => v.soldier.id === contest.peer)))
    ) {
      const gone = c.fallen.some((v) => v.id === contest.peer)
      write(
        c,
        s,
        day,
        'No more keeping score',
        gone
          ? '“I looked for his name on the sheet. Wanted him to beat me just this once.”'
          : '“I’m getting out of the habit of checking his marks first.”',
        contest.peer,
        true,
      )
      if (gone) service(s).guilt = clamp(service(s).guilt + 6)
      delete relations(c, s).contest
    }
  }
  regroup(c, day)
}

// A private comparison, not an assigned pair. Both can pick the same rival.
// Ratings are recorded before any consequences, and a rescue can end a contest.
function compare(c: Company, s: Soldier, roster: Soldier[], rescues: Set<number>) {
  const f = c.files[s.id],
    own = f.tours.at(-1)
  if (!own || own.day !== c.day || !own.grade || roster.length < 2) return
  const r = relations(c, s)
  let match = r.contest
  const drive = f.traits.ambition * 3 + s.character!.Initiative
  if (!match) {
    if (drive < 82) return
    const rivals = roster.flatMap((v) => {
      if (v === s || rescues.has(v.id) || Math.abs(f.grade - c.files[v.id].grade) > 1) return []
      const latest = c.files[v.id].tours.at(-1)
      if (!latest || !latest.grade || latest.day !== c.day) return []
      const shared = f.tours.slice(-6).filter((t) => t.peers.includes(v.id))
      const gap = Math.abs(own.grade - latest.grade)
      if (shared.length < 2 || gap > 1.6 || grudge(c, s, v.id)) return []
      return [{ v, score: shared.length * 2 - gap * 4 + (f.track === c.files[v.id].track ? 3 : 0) }]
    })
    const choice = rivals.sort((a, b) => b.score - a.score || a.v.id - b.v.id)[0]
    if (!choice) return
    const peer = choice.v.id
    r.contest = match = { peer, since: c.day, won: 0, lost: 0, tied: 0, streak: 0, last: c.day }
    const line =
      f.track === c.files[peer].track
        ? 'We do the same job. I can tell you exactly how good he is.'
        : 'I found my name on the sheet, then went straight to his. That’s new.'
    write(
      c,
      s,
      c.day,
      'A rival · ' + last(choice.v),
      '“' + line + '” ' + own.name + ' · comparing field ratings.',
      peer,
      true,
    )
  }
  const v = roster.find((v) => v.id === match.peer)
  if (!v) return
  const other = c.files[v.id].tours.at(-1)
  if (!other?.grade || other.day !== c.day) return
  const id = v.id
  if (rescues.has(id)) {
    write(
      c,
      s,
      c.day,
      'Called it even · ' + last(v),
      '“We didn’t ask who was ahead when one of us was bleeding. I think I’m done keeping score.”',
      id,
      true,
    )
    delete r.contest
    return
  }
  match.last = c.day
  const diff = own.grade - other.grade
  if (diff > 0) match.won++
  else if (diff < 0) match.lost++
  else match.tied++
  match.streak = diff < 0 ? match.streak + 1 : 0
  const respect = reputation(s, id) >= 60 || affinity(s, id) >= 40
  const bitter = match.streak === 2 && !respect
  const line =
    diff > 0
      ? respect
        ? 'I think he was more pleased than I was. I wish I could do that.'
        : 'I’ll leave the sheet where he can see it.'
      : !diff
        ? 'Dead level. I’m keeping this one.'
        : respect
          ? 'I asked him to show me how he did it. I nearly didn’t.'
          : bitter
            ? 'Twice now. I know whose name they’ll read out first.'
            : 'I’ll get there before him next time.'
  write(
    c,
    s,
    c.day,
    'Keeping score · ' + last(v),
    own.name + ' · ' + own.grade.toFixed(1) + ' to ' + other.grade.toFixed(1) + '. “' + line + '”',
    id,
  )
  if (bitter) slight(c, s, id, c.day, 'Upstaged', 23, own.name)
  else if (respect && diff < 0) {
    evidence(c, s, id, c.day, 1)
    const life = keep(c, s)
    life.wants.Mastery = clamp(life.wants.Mastery + 10)
  }
}

export function reckon(c: Company, field: Unit[], rows: Result[], personalFire = false) {
  const survivors = c.team
    .filter((s) => field.some((u) => u.s.id === s.id && !u.reserve))
    .sort((a, b) => a.id - b.id)
  for (const s of survivors) {
    const u = field.find((v) => v.s.id === s.id)!
    const place = c.reports[0].record.plan.mission.name
    const events = u.reflection?.events ?? []
    const rescues = new Set<number>()
    const life = keep(c, s),
      prior = new Set(life.log)
    for (const mate of field) {
      const id = mate.s.id
      if (mate === u || mate.reserve) continue
      const encounters = u.social?.events.filter((e) => e.peer === id) ?? []
      const saves =
        mate.evacuatedBy === s.id ||
        mate.treatedBy === s.id ||
        mate.shelteredBy === s.id ||
        encounters.some((e) => e.kind === 'Gave aid')
      const saved =
        u.evacuatedBy === id ||
        u.treatedBy === id ||
        u.shelteredBy === id ||
        encounters.some((e) => e.kind === 'Received aid')
      const risk = events.some((e) => e.kind === 'Risked rescue' && e.peer === id)
      const cameForMe = mate.reflection?.events.some(
        (e) => e.kind === 'Risked rescue' && e.peer === s.id,
      )
      if (risk) {
        const line = saves
          ? 'I had his collar in my hand before I realised how far I’d come.'
          : mate.dead
            ? 'I could see the soles of his boots. That was as close as I got.'
            : 'I thought I could reach him. I had to turn back.'
        write(c, s, c.day, 'Went out for ' + last(mate.s), place + ' · “' + line + '”', id, true)
        if (!saves && mate.dead) service(s).guilt = clamp(service(s).guilt + 12)
      }
      if (cameForMe && mate.dead) {
        write(
          c,
          s,
          c.day,
          'He came for me · ' + last(mate.s),
          place + ' · “They told me why he was out there. I’ve run out of things to say to his family.”',
          id,
          true,
        )
        service(s).guilt = clamp(service(s).guilt + 18)
        life.wants.Purpose = clamp(life.wants.Purpose + 25)
      }
      if (!survivors.some((v) => v.id === id)) continue
      const held = encounters.some((e) => e.kind === 'Cover held')
      const lost = encounters.some((e) => e.kind === 'Cover lost')
      const calm = encounters.some((e) => e.kind === 'Reassured' || e.kind === 'Steadied teammate')
      const hit = u.friendlyHits.includes(id)
      const attack = mate.feud?.outcome === 'Fired' && mate.feud.peer === s.id
      const hurt =
        hit || attack || lost || events.some((e) => e.kind === 'Refusal heard' && e.peer === id)
      if (personalFire && (hit || attack)) continue
      if (hit)
        slight(
          c,
          s,
          id,
          c.day,
          'Friendly fire',
          Math.round(48 + u.social!.values.Sensitivity * 0.24),
          place,
        )
      else if (lost)
        slight(
          c,
          s,
          id,
          c.day,
          'Broken cover',
          Math.round(24 + u.social!.values.Sensitivity * 0.17),
          place,
        )
      else if (hurt) slight(c, s, id, c.day, 'Walked away', 30, place)
      if (!hurt && encounters.some((e) => e.kind === 'Report confirmed')) evidence(c, s, id, c.day, 1)
      if (saved || saves) rescues.add(id)
      if (!hurt && (held || saved || saves || calm)) {
        evidence(c, s, id, c.day, saved || saves ? 4 : 2)
        makePeace(
          c,
          s,
          id,
          c.day,
          saved ? 80 : saves ? 24 : held ? 22 : 12,
          saved
            ? 'Came to his rescue'
            : saves
              ? 'Went back for him'
              : held
                ? 'Kept cover'
                : 'Stayed with him',
        )
        if (saved) {
          tie(c, s, id).rescued = { day: c.day, place }
          if (cameForMe)
            write(
              c,
              s,
              c.day,
              'Across open ground · ' + last(mate.s),
              place + ' · “He could have stayed where he was. Nobody would have blamed him.”',
              id,
              true,
            )
        }
      }
      if (events.some((e) => e.kind === 'Refused order' && e.peer === id)) {
        write(
          c,
          s,
          c.day,
          'Broke ranks · ' + last(mate.s),
          place + ' · “I heard every word. I made my choice.”',
          id,
          true,
        )
        s.morale = clamp(s.morale - 3)
      }
    }
    compare(c, s, survivors, rescues)
    const row = rows.find((v) => v.id === s.id)
    if (row)
      for (const e of life.log) if (!prior.has(e)) (row.notes ??= []).push(e.title + ' · ' + e.detail)
  }
}

// Names, motives and score are frozen at deployment. Include only people on
// the roster. Knowing a friend deployed never tells you where he is.
export function loyalties(c: Company, s: Soldier, team: Soldier[]) {
  const r = ties(c, s),
    l = c.files[s.id]?.life
  const out: Record<number, FieldTie> = {}
  const refusal = c.files[s.id]?.dissent?.refused
  for (const v of team) {
    const id = v.id
    if (s.id === id) continue
    const t = r?.ties[id]
    const g = t?.grudge
    const circle = together(c, s, id)
    const rival = r?.contest?.peer === id ? r.contest : undefined
    const rescue = t?.rescued ?? s.recollections?.find((m) => m.kind === 'Lifesaver' && m.peer === id)
    const oath = l?.vow?.peer === id
    const seat = l?.regular?.peer === id
    const bond = affinity(s, id)
    const past = rescue && ('place' in rescue ? rescue.place : rescue.operation)
    const reason = rescue
      ? 'He saved me at ' + past
      : oath
        ? 'I gave him my word'
        : seat
          ? 'We always eat together'
          : circle
            ? 'He’s one of our lot'
            : bond >= 70 && reputation(s, id) >= 60
              ? 'We’ve been through too much together'
              : undefined
    const loyalty = reason
      ? clamp(
          (rescue ? 7 : oath ? 5 : seat ? 4 : circle ? 3 : 4) +
            (circle ? 2 : 0) +
            (bond >= 55 ? 2 : 0) -
            Math.floor((g?.heat ?? 0) / 12),
          0,
          10,
        )
      : 0
    if (!loyalty && !g && !rival && !circle) continue
    out[id] = {
      name: last(v),
      day: g?.day ?? rescue?.day ?? rival?.since ?? l?.regular?.since ?? l?.vow?.day ?? t?.recent ?? 0,
      ...(loyalty ? { loyalty, reason } : {}),
      ...(g && dangerous(c, s, v) ? { feud: true } : {}),
      ...(circle ? { circle: true } : {}),
      ...(g && refusal?.against === id && c.day - refusal.day <= 12 ? { previous: true } : {}),
      ...(g ? { heat: g.heat, incident: g.cause, cause: g.cause + ' · ' + g.place } : {}),
      ...(rival ? { chasing: rival.lost >= rival.won ? 13 : 7 } : {}),
    }
  }
  if (!Object.keys(out).length) return
  return { peers: out, discipline: c.files[s.id].traits.professionalism }
}

// Seed older companies only from specific colleagues and dated records.
// A bond score alone says nothing about who caused a wound. Never replay
// morale, trust, dialogue or the results of an earlier contract here.
export function recoverTies(c: Company, s: Soldier) {
  if (ties(c, s)) return
  for (const memory of s.recollections ?? []) {
    const id = memory.peer
    const tension = s.history?.resentment[id] ?? 0
    if (!memory.day || !memory.left || !c.team.some((v) => v.id === id) || id === s.id) continue
    if (memory.kind === 'Lifesaver') tie(c, s, id).rescued = { day: memory.day, place: memory.operation }
    if (
      tension >= 25 &&
      (memory.kind === 'Friendly fire' || memory.kind === 'Lost cover') &&
      !grudge(c, s, id)
    ) {
      tie(c, s, id).grudge = {
        cause: memory.kind === 'Friendly fire' ? 'Friendly fire' : 'Broken cover',
        day: memory.day,
        place: memory.operation,
        heat: clamp(tension + (memory.discussed ? 0 : 12)),
      }
    }
  }
  for (const entry of c.files[s.id].life?.log ?? []) {
    if (entry.peer == null || entry.day < c.day - 12 || !entry.title.startsWith('After supper · '))
      continue
    if (!c.team.some((v) => v.id === entry.peer)) continue
    evidence(c, s, entry.peer, entry.day, 2)
  }
}
