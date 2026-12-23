// This account stays on the service file when the short-lived cover memory
// expires. One engagement counts once, even if a round caused several wounds.
import type { Company, Result } from './campaign'
import { memberById } from './career'
import { unpair } from './growth'
import { service } from './history'
import { who, write } from './lives'
import { grudge, makePeace, slight, tie } from './loyalties'
import { mail } from './management'
import { clamp, last, type Soldier } from './model'
import type { Unit } from './sim'
import { reputation } from './social'

export type FireHistory = {
  first: number
  origin: string
  day: number
  place: string
  accidents: number
  attacks: number
  last: 'Accidental hit' | 'Deliberate hit' | 'Deliberate shot missed'
  reviewed: number
  amends?: number
  forgiven?: number
  brooded?: number
}

// Older combat versions allowed accidents only. Carry forward a dated,
// unresolved hit without applying its consequences a second time.
export function recoverFire(c: Company, s: Soldier) {
  for (const [id, t] of Object.entries(c.files[s.id].loyalties?.ties ?? {})) {
    const g = t.grudge
    if (t.fire || g?.cause !== 'Friendly fire') continue
    const source = s.recollections?.find(
      (r) => r.peer === Number(id) && r.kind === 'Friendly fire' && r.day === g.day,
    )
    t.fire = {
      first: g.day,
      origin: g.place,
      day: g.day,
      place: g.place,
      accidents: 1,
      attacks: 0,
      last: 'Accidental hit',
      reviewed: c.day - 1,
      ...(source?.discussed && { amends: c.day }),
    }
  }
}

// Being rivals or simply disliking someone is not enough. Require two
// independent, serious grievances and corroborating distrust or resentment.
export function dangerous(c: Company, a: Soldier, b: Soldier) {
  const bitter = (s: Soldier, v: Soldier) => {
    const g = grudge(c, s, v.id)
    return (
      g &&
      g.heat >= 55 &&
      g.cause !== 'Took sides' &&
      ((s.history?.resentment[v.id] ?? 0) >= 30 || reputation(s, v.id) <= 30)
    )
  }
  return !!(
    bitter(a, b) &&
    bitter(b, a) &&
    Math.max(grudge(c, a, b.id)!.heat, grudge(c, b, a.id)!.heat) >= 75
  )
}

function dislike(s: Soldier, id: number, amount: number, trust: number) {
  const h = service(s)
  const value = clamp((h.resentment[id] ?? 0) + amount)
  if (value) h.resentment[id] = value
  else delete h.resentment[id]
  ;(s.trust ??= {})[id] = clamp(reputation(s, id) - trust, 5, 95)
}

export function forgive(c: Company, s: Soldier, id: number, m: FireHistory, day: number, how: string) {
  m.forgiven = day
  dislike(s, id, -40, -10)
  // Forgiveness ends the cover penalty, not every unrelated memory or
  // the permanent record. Some caution around that voice may remain.
  if (s.recollections)
    s.recollections = s.recollections.filter((x) => x.peer !== id || x.kind !== 'Friendly fire')
  const doubt = s.outlook?.traces.find((t) => t.peer === id && t.kind === 'Doubt')
  if (doubt) doubt.strength = Math.ceil(doubt.strength * 0.35)
  const link = s.links?.[id]
  if (link?.plan?.kind === 'Friction' && (s.history?.resentment[id] ?? 0) < 25) delete link.plan
  const line =
    m.last !== 'Accidental hit'
      ? 'I won’t excuse what he did. I’m finished letting it decide what I do.'
      : day === m.day
        ? 'I’d still put my name next to his on the sheet. It could have been my finger on the trigger.'
        : how === 'Time apart'
          ? 'I looked at the patch on my sleeve today and thought about the fellow who sewed it on. First time I haven’t thought of the shot.'
          : 'He asked if I’d trust him behind me again. I said yes before I thought about it.'
  write(
    c,
    s,
    day,
    'Let it go · ' + who(c, id),
    'Forgiven · ' + m.place + ' · ' + how + '. “' + line + '”',
    id,
    true,
  )
}

export function reconsider(c: Company, s: Soldier, id: number, m: FireHistory, day: number) {
  if (m.forgiven || day - m.reviewed < 3) return
  const g = grudge(c, s, id)
  if (!g) return
  m.reviewed = day
  const v = s.character!
  const warmth = v.Empathy * 0.25 + v.Cooperation * 0.18 + c.files[s.id].traits.coping * 1.1
  const hurt =
    v.Sensitivity * 0.22 +
    (s.outlook?.strain ?? 0) * 0.22 +
    (s.days ? 9 : 0) +
    (50 - reputation(s, id)) * 0.32 +
    g.heat * 0.22 +
    (m.accidents + m.attacks > 1 ? 9 : 0)
  // The first days after the injury can be the worst. Resentment does
  // not compound forever in the absence of another incident.
  if (!m.amends && day - m.day <= 6 && hurt > warmth && g.heat >= 30) {
    g.heat = clamp(g.heat + 13)
    dislike(s, id, 9, 4)
    const other = c.team.find((x) => x.id === id)!
    const line =
      m.last !== 'Accidental hit'
        ? m.brooded
          ? 'He changed tables when I came in. Good. I’d like him to change companies.'
          : 'I can’t stop thinking about how long he had to change his mind.'
        : m.brooded
          ? 'He asked how long I meant to keep this up. I asked him when he last had to check who was standing behind him.'
          : 'I wrote home that it was enemy fire. Now every letter back asks if we got the fellow.'
    write(
      c,
      s,
      day,
      'Still blaming ' + last(other),
      m.place + ' · “' + line + '” Grudge ' + g.heat + '/100.',
      id,
      true,
    )
    // An unresolved accusation can make an already defensive shooter
    // resent the injured man. A remorseful one takes the blame instead.
    if (
      !m.brooded &&
      m.last === 'Accidental hit' &&
      other.character!.Empathy + other.character!.Cooperation < 85
    ) {
      const repeat = m.accidents > 1
      const life = c.files[id].life
      if (life?.vow?.kind === 'Make amends' && life.vow.peer === s.id) {
        delete life.vow
        write(
          c,
          other,
          day,
          'Gave up on making amends',
          '“I tried to put it right. I’m done asking him to let me.”',
          s.id,
          true,
        )
      }
      slight(c, other, s.id, day, 'Recriminations', repeat ? 55 : 29, 'Barracks')
      dislike(other, s.id, repeat ? 32 : 15, repeat ? 16 : 9)
    }
    m.brooded = day
    return
  }
  const relief = Math.round(clamp(10 + (warmth - hurt) * 0.36 + (m.amends ? 6 : 0), 5, 26))
  const resentment = s.history?.resentment[id] ?? 0
  if (resentment) dislike(s, id, -Math.min(resentment, Math.ceil(relief / 2)), 0)
  makePeace(c, s, id, day, relief, 'Time apart')
}

function remember(
  c: Company,
  s: Soldier,
  shooter: Unit,
  victim: Unit,
  deliberate: boolean,
  place: string,
) {
  const id = shooter.s.id
  const t = tie(c, s, id),
    prior = t.fire
  const m: FireHistory = (t.fire = {
    first: prior?.first ?? c.day,
    origin: prior?.origin ?? place,
    day: c.day,
    place,
    accidents: (prior?.accidents ?? 0) + Number(!deliberate),
    attacks: (prior?.attacks ?? 0) + Number(deliberate),
    last: !deliberate
      ? 'Accidental hit'
      : shooter.feud?.hit
        ? 'Deliberate hit'
        : 'Deliberate shot missed',
    reviewed: c.day,
  })
  if (victim.dead) return
  if (deliberate) {
    slight(c, s, id, c.day, 'Deliberate fire', 100, place)
    dislike(s, id, 60, 42)
    s.morale = clamp(s.morale - 16)
    return
  }
  const v = victim.social!.values
  const help =
    victim.treatedBy === id ||
    victim.evacuatedBy === id ||
    victim.shelteredBy === id ||
    victim.social!.events.some((e) => e.peer === id && e.kind === 'Received aid')
  const faith = reputation(victim.s, id)
  const repeat = !!prior
  const mayForgive =
    !t.grudge &&
    !prior &&
    !victim.down &&
    (help || (faith >= 60 && v.Empathy + v.Cooperation >= 135 && v.Sensitivity < 60))
  if (mayForgive) {
    forgive(c, s, id, m, c.day, help ? 'He came to my aid' : 'I know him well enough')
    return
  }
  const amount = Math.round(
    clamp(
      48 +
        v.Sensitivity * 0.24 +
        (victim.down ? 12 : 0) +
        (repeat ? 18 : 0) +
        (50 - faith) * 0.32 +
        (victim.s.outlook?.strain ?? 0) * 0.12,
      28,
      95,
    ),
  )
  slight(c, s, id, c.day, 'Friendly fire', amount, place)
  if (repeat) {
    dislike(s, id, 12, 8)
    write(
      c,
      s,
      c.day,
      'Again · ' + last(shooter.s),
      m.origin + ' · “I let him call it bad luck the first time. How often am I meant to be unlucky?”',
      id,
      true,
    )
  }
  if (help) makePeace(c, s, id, c.day, 26, 'He came to my aid')
}

export function settleFire(c: Company, field: Unit[], results: Result[], revision: number) {
  const place = c.reports[0].record.plan.mission.name
  function record(s: Soldier, title: string, detail: string, peer: number) {
    const row = results.find((r) => r.id === s.id)!
    ;(row.notes ??= []).push(title + ' · ' + detail)
    c.files[s.id].tours.at(-1)?.notes.push(title + ' · ' + detail)
    write(c, s, c.day, title, detail, peer, true)
  }
  for (const shooter of field) {
    if (shooter.reserve) continue
    const action = shooter.feud
    const s = memberById(c, shooter.s.id)!
    if (action?.intervention) {
      const { by, accepted, reason } = action.intervention
      const w = memberById(c, by)!
      const v = memberById(c, action.peer)!
      const detail =
        place + ' · ' + last(w) + ' called to ' + last(s) + ' as he aimed at ' + last(v) + '. '
      if (accepted) {
        record(w, 'Talked down ' + last(s), detail + 'He lowered the rifle. ' + reason, s.id)
        record(
          s,
          'Heard ' + last(w),
          detail + '“He kept talking till I took my finger off the trigger.”',
          by,
        )
        record(v, 'Spoke up for me · ' + last(w), detail + 'The rifle came down.', by)
        if (c.team.includes(v)) {
          dislike(v, by, -12, -16)
          makePeace(c, v, by, c.day, 18, 'Spoke up for me')
        }
        if (c.team.includes(s)) {
          dislike(s, by, -6, -8)
          makePeace(c, s, v.id, c.day, 12, 'Lowered my weapon')
        }
      } else {
        record(
          w,
          'Couldn’t reach ' + last(s),
          detail + '“I used the voice I use when I need him to come running. He never even looked up.”',
          s.id,
        )
        if (c.team.includes(w)) dislike(w, s.id, 8, 10)
      }
    }
    for (const victim of field) {
      if (victim === shooter || victim.reserve) continue
      const deliberate = action?.outcome === 'Fired' && action.peer === victim.s.id
      if (!deliberate && !victim.friendlyHits.includes(s.id)) continue
      const v = memberById(c, victim.s.id)!
      remember(c, v, shooter, victim, deliberate, place)
      if (!deliberate) {
        const m = tie(c, v, s.id).fire!
        const detail = place + ' · ' + last(s) + ' hit ' + last(v) + ' by accident.'
        record(
          s,
          'Accidental fire · ' + last(v),
          detail +
            (victim.dead
              ? ' “I’ve written his name at the top of the page three times. How do I start this letter?”'
              : m.accidents > 1
                ? ' “I was halfway through saying sorry when I realised I was using the same words.”'
                : s.character!.Empathy >= 55
                  ? ' “All the way back I was thinking of his people getting a letter signed by me.”'
                  : ' “I knew whose voice it was before I turned round.”'),
          v.id,
        )
        if (!victim.dead)
          record(
            v,
            'Accidental hit · ' + last(s),
            detail +
              ' ' +
              (m.forgiven
                ? 'Forgiven.'
                : 'Still unresolved. Grudge ' + grudge(c, v, s.id)!.heat + '/100.'),
            s.id,
          )
        continue
      }
      if (s.partner === v.id) unpair(c, s, 'Deliberate fire on a partner.')
      for (const [a, b] of [
        [v, s],
        [s, v],
      ]) {
        const life = c.files[a.id].life
        if (life?.vow?.peer === b.id) {
          delete life.vow
          write(
            c,
            a,
            c.day,
            'A promise broken · ' + last(b),
            place + ' · “It was different when we gave our word.”',
            b.id,
            true,
          )
        }
      }
      const fatal = victim.dead && victim.attacker === shooter && victim.deliberateWound
      const outcome = fatal ? 'Killed him.' : action.hit ? 'Hit him.' : 'The shot missed him.'
      const seen = action.witnesses ?? []
      const detail =
        place +
        ' · ' +
        last(s) +
        ' fired deliberately at ' +
        last(v) +
        '. ' +
        outcome +
        (seen.length
          ? ' Seen by ' + seen.map((id) => who(c, id)).join(', ') + '.'
          : ' No other eyewitness.')
      record(s, 'Turned on ' + last(v), detail, v.id)
      record(v, 'Targeted by ' + last(s), detail, s.id)
      if (c.team.includes(s)) {
        s.morale = clamp(s.morale - 18)
        const h = service(s)
        h.guilt = clamp(h.guilt + (fatal ? 35 : 14))
        // Settlement advances the calendar once before returning control.
        s.stoodDown = Math.max(s.stoodDown ?? 0, 5)
      }
      for (const id of seen) {
        const w = memberById(c, id)!
        if (!c.team.includes(w)) continue
        dislike(w, s.id, 32, 32)
        w.morale = clamp(w.morale - 10)
        slight(c, w, s.id, c.day, 'Witnessed attack', fatal ? 58 : 36, place, v.id)
        record(
          w,
          'Witnessed attack',
          detail +
            (action.intervention?.by === id
              ? ' “I was still shouting when the rifle went off.”'
              : ' “I saw him turn. I thought he was going to shout a warning.”'),
          s.id,
        )
      }
      if (revision >= 55 && c.team.includes(s)) {
        mail(
          c,
          'Deliberate fire · ' + last(s),
          detail +
            ' Four days off duty pending inquiry. Without a ruling he returns quietly. Those affected may refuse to serve with him.',
          'Personnel',
          {
            serial: c.management.nextSerial++,
            kind: 'inquiry',
            person: s.id,
            due: c.day + 5,
            inquiry: { target: v.id, witnesses: seen.slice(), fatal: !!fatal },
          },
        )
        continue
      }
      mail(
        c,
        'Deliberate fire · ' + last(s),
        detail +
          (c.team.includes(s) ? ' Four days off duty pending inquiry.' : '') +
          ' Check Loyalties before deploying this group again.',
        'Personnel',
      )
    }
  }
}
