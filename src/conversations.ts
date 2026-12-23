import { wronged } from './mutiny'
import { clamp, date, last, type Soldier } from './model'
import { entry, memberById, trainingLimit } from './career'
import { affinity, reputation, signed } from './social'
import { labelOf, rating, type Attribute } from './attributes'
import type { Company } from './campaign'

export type Request = {
  kind: 'Rest' | 'Partner' | 'Lead' | 'Study' | 'Space'
  peer?: number
  skill?: Attribute
  quote: string
  terms: string
  raised: number
  deadline: number
  promised?: boolean
}
function propose(c: Company, s: Soldier): Omit<Request, 'raised' | 'deadline'> | undefined {
  const f = c.files[s.id],
    v = s.character!,
    recent = f.tours.at(-1)
  if (!recent || recent.day !== c.day - 1) return
  const close = c.team.filter((p) => p !== s && recent.peers.includes(p.id))
  const lost = c.fallen.find((t) => recent.peers.includes(t.id) && affinity(s, t.id) >= 50)
  if (lost)
    return {
      kind: 'Rest',
      quote: 'I keep expecting to hear ' + last(lost) + ' on the radio. Could I sit out a day?',
      terms: 'Keep him at base for one day without paid training.',
    }
  const rival = close.find((p) => (s.history?.resentment[p.id] ?? 0) >= 25)
  if (rival)
    return {
      kind: 'Space',
      peer: rival.id,
      quote: 'Things are getting worse between ' + last(rival) + ' and me. Give us a little space.',
      terms: 'Deploy him once without ' + last(rival) + '.',
    }
  if (
    (s.history?.trauma ?? 0) > 38 ||
    recent.field?.breaks ||
    s.fitness < 32 ||
    recent.exchanges?.some((e) => e.kind === 'Caught panic')
  )
    return {
      kind: 'Rest',
      quote:
        v.Sensitivity > 55
          ? 'I’m still back there. Give me a day away from the line.'
          : 'I need a clear head for the next job. Can you spare me for a day?',
      terms: 'Keep him at base for one day without paid training.',
    }
  const helped = recent.exchanges?.find(
    (e) => e.kind === 'Reassured' || e.kind === 'Received aid' || e.kind === 'Cover held',
  )
  const friend =
    close.find((t) => t.id === helped?.peer) ??
    close
      .filter((t) => affinity(s, t.id) >= 50)
      .sort((a, b) => reputation(s, b.id) - reputation(s, a.id))[0]
  if (friend && (helped || v.Cooperation >= 55) && s.partner !== friend.id) {
    const quote =
      helped?.kind === 'Received aid'
        ? last(friend) + ' kept me alive. I want to return the favour.'
        : last(friend) + ' and I understand each other. Can we work as a pair?'
    return {
      kind: 'Partner',
      peer: friend.id,
      quote,
      terms: 'Assign ' + last(friend) + ' as partner and deploy both together.',
    }
  }
  if (!recent.led && s.ops >= 3 && (v.Initiative >= 63 || f.traits.ambition >= 15 || f.grade > 0))
    return {
      kind: 'Lead',
      quote: 'I’ve watched how we do it. Give me one job at the head of the detail.',
      terms: 'Deploy him as field leader once.',
    }
  if (rating(s, s.focus) < trainingLimit(f, s.focus))
    return {
      kind: 'Study',
      skill: s.focus,
      quote:
        v.Initiative > 55
          ? 'Let me sharpen my ' + labelOf(s.focus).toLowerCase() + '. I know where I can improve.'
          : 'I’d like a day to work on ' + labelOf(s.focus).toLowerCase() + ' before I go back out.',
      terms: 'Complete one healthy day of paid ' + labelOf(s.focus) + ' training at base.',
    }
}
// One open conversation per company. The player can hear someone out without
// making a commitment. A commitment is evaluated against actual duty records.
export function invite(c: Company) {
  if (c.funds < 0 || c.team.some((s) => c.files[s.id]?.request)) return
  const queue = c.team
    .filter((s) => s.character && s.ops >= 2 && c.day - (c.files[s.id].lastTalk ?? -90) >= 14)
    .sort(
      (a, b) =>
        (c.files[a.id].lastTalk ?? 0) - (c.files[b.id].lastTalk ?? 0) ||
        b.character!.Sensitivity - a.character!.Sensitivity,
    )
  for (const s of queue) {
    const f = c.files[s.id]
    const suggestion = propose(c, s)
    if (!suggestion) continue
    f.lastTalk = c.day
    f.request = { ...suggestion, raised: c.day, deadline: c.day + 3 }
    entry(f, c.day, 'Character', 'Asked for a meeting', '“' + suggestion.quote + '”')
    return s
  }
}
export function answer(c: Company, id: number, promise: boolean) {
  const s = c.team.find((v) => v.id === id),
    f = c.files[id],
    r = f?.request
  if (c.battle || !s || !r || r.promised || c.funds < 0) return
  if (promise) {
    r.promised = true
    r.deadline = c.day + 4
    entry(f, c.day, 'Character', 'Gave him my word', r.terms + ' Due by ' + date(r.deadline) + '.')
  } else {
    entry(
      f,
      c.day,
      'Character',
      'Heard without a promise',
      'Discussed the request and left his assignment open.',
    )
    delete f.request
  }
}
export function checkPromises(
  c: Company,
  deployed: number[],
  classroom = new Map<number, Attribute | undefined>(),
  scheduledTraining?: Set<number>,
) {
  const closed: string[] = []
  for (const s of [
    ...c.team,
    ...(c.captives ?? []).map((x) => x.soldier),
    ...(c.retired ?? []),
    ...(c.deserted ?? []),
    ...c.fallen,
  ]) {
    const f = c.files[s.id],
      r = f?.request
    if (!r) continue
    const peer = r.peer == null ? undefined : memberById(c, r.peer)
    const voided = !c.team.includes(s) || (!!peer && !c.team.includes(peer))
    const field = deployed.includes(s.id)
    const studying = scheduledTraining?.has(s.id) ?? s.training
    const met =
      r.promised &&
      !voided &&
      (r.kind === 'Rest'
        ? !field && (!studying || s.restDay) && !classroom.has(s.id)
        : r.kind === 'Study'
          ? !field &&
            !s.days &&
            ((studying &&
              !s.restDay &&
              s.focus === r.skill &&
              rating(s, s.focus) < trainingLimit(f, s.focus)) ||
              (r.skill != null && classroom.get(s.id) === r.skill))
          : r.kind === 'Lead'
            ? deployed[0] === s.id
            : r.kind === 'Partner'
              ? s.partner === r.peer && field && deployed.includes(r.peer!)
              : field && !deployed.includes(r.peer!))
    if (!voided && !met && c.day < r.deadline) continue
    delete f.request
    if (voided || !r.promised) {
      entry(f, c.day, 'Character', voided ? 'Request closed · unavailable' : 'Request lapsed', r.terms)
      continue
    }
    const delta = met ? 6 : -6 - Math.floor(f.traits.ambition / 5)
    const old = s.morale
    s.morale = clamp(old + delta)
    const title = met ? 'Promise kept' : 'Promise broken'
    // Keep this consequence tangible even at maximum morale. Count only
    // future field deployments, so staying in reserve never uses it up.
    const nerve = met ? 3 : -4
    if (!met)
      wronged(
        c,
        s,
        'Broken promise',
        32,
        r.terms + ' “I’d have taken a straight no. I made plans on the strength of a yes.”',
      )
    else if (f.dissent?.hurt?.kind === 'Broken promise') delete f.dissent.hurt
    s.promiseEffect = { nerve, deployments: 2 }
    const detail =
      r.terms +
      (old !== s.morale ? ' Morale ' + signed(s.morale - old) + '.' : '') +
      ' Breaking point ' +
      signed(nerve) +
      ' for the next two deployments.'
    entry(f, c.day, 'Character', title, detail)
    closed.push(last(s) + ' · ' + title.toLowerCase() + '. ' + detail)
  }
  return closed
}
