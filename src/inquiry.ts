// The names in the report are fixed. Who is still here to hear the ruling,
// and whose side they take, can change while command considers its answer.
import type { Company } from './campaign'
import { who, write } from './lives'
import { grudge, ties, together } from './loyalties'
import { signArticles } from './management'
import { clamp, date, last, type Soldier } from './model'
import { wronged } from './mutiny'
import { affinity, reputation } from './social'

export type Inquiry = {
  target: number
  witnesses: number[]
  fatal: boolean
  otherSuspensionUntil?: number
}

function attachment(c: Company, s: Soldier, id: number) {
  if (grudge(c, s, id) || reputation(s, id) < 45) return 0
  const debt = ties(c, s)?.ties[id]?.rescued
  return (
    (debt ? 65 : 0) +
    (s.partner === id ? 55 : 0) +
    (together(c, s, id) ? 45 : 0) +
    affinity(s, id) +
    (reputation(s, id) - 50) * 0.3
  )
}

function sides(c: Company, shooter: Soldier, incident: Inquiry) {
  const affected: Soldier[] = [],
    loyal: Soldier[] = []
  for (const s of c.team) {
    if (s === shooter) continue
    if (incident.target === s.id || incident.witnesses.includes(s.id)) {
      affected.push(s)
      continue
    }
    const a = attachment(c, s, shooter.id)
    const b = attachment(c, s, incident.target)
    if (a >= 45 && a > b + 12) loyal.push(s)
    if (b >= 45 && b > a + 12) affected.push(s)
  }
  return { affected, loyal }
}

export function rulings(c: Company, shooter: Soldier, incident: Inquiry, due: number) {
  const { affected, loyal } = sides(c, shooter, incident)
  const response = affected.length
    ? ' ' + affected.map(last).join(', ') + ' may refuse to serve with him.'
    : ''
  const protest = loyal.length ? ' ' + loyal.map(last).join(', ') + ' may protest the extra days.' : ''
  return [
    {
      key: 'censure',
      label: 'Publish the finding',
      cost: 0,
      effect:
        'Keep the suspension through the original term. Eligible from ' +
        date(due) +
        '. Those affected regain confidence in command. The shooter loses morale.',
    },
    {
      key: 'extend',
      label: 'Add six days off duty',
      cost: 0,
      effect:
        'Keep him off the roster until ' +
        date(due + 6) +
        '. Stronger reassurance for those affected. The shooter loses loyalty.' +
        protest,
    },
    {
      key: 'reinstate',
      label: 'Lift the suspension now',
      cost: 0,
      effect:
        'Close the inquiry quietly. Other restrictions still apply. Those affected lose confidence in command.' +
        response,
    },
  ]
}

export function ruleOnFire(c: Company, shooter: Soldier, incident: Inquiry, due: number, key: string) {
  const { affected, loyal } = sides(c, shooter, incident)
  const extended = key === 'extend'
  const quiet = key === 'reinstate'
  const expired = c.day >= due
  const finding = expired
    ? 'No ruling before the deadline'
    : quiet
      ? 'Suspension lifted early'
      : extended
        ? 'Suspension extended by six days'
        : 'Finding read at roll call'
  const summary = last(shooter) + ' fired at ' + who(c, incident.target) + '. ' + finding + '. '
  const terms = signArticles(c, shooter)
  if (quiet) {
    const left = (incident.otherSuspensionUntil ?? 0) - c.day
    if (left > 0) shooter.stoodDown = left
    else delete shooter.stoodDown
  } else {
    shooter.morale = clamp(shooter.morale - (extended ? 12 : 6))
    if (extended) {
      shooter.stoodDown = Math.max(shooter.stoodDown ?? 0, due + 6 - c.day)
      terms.loyalty = clamp(terms.loyalty - 12)
    }
  }
  const title = 'Inquiry · ' + last(shooter)
  write(
    c,
    shooter,
    c.day,
    title,
    summary +
      (quiet
        ? '“I waited for somebody to say what I’d done. They went straight on to the duty list.”'
        : extended
          ? '“I counted six more mornings on the board. Somebody else gets my seat in the truck.”'
          : '“He read my name out twice. Once for what I did and once to ask if I understood.”'),
    incident.target,
    true,
  )
  for (const s of affected) {
    const target = s.id === incident.target
    const witness = incident.witnesses.includes(s.id)
    const t = signArticles(c, s)
    t.confidence = clamp(t.confidence + (quiet ? -22 : extended ? 16 : 9))
    s.morale = clamp(s.morale + (quiet ? -10 : extended ? 8 : 4))
    if (quiet) {
      const line = target
        ? '“Before you put us in the same truck again, tell me which seat I get. I want the one behind him.”'
        : witness
          ? '“I told them exactly what I saw. What was the point of giving my name?”'
          : incident.fatal
            ? '“We’re sending one man’s things home and issuing the other one ammunition.”'
            : '“He asked if it was safe to come back. What am I supposed to tell him now?”'
      wronged(
        c,
        s,
        'Attacker reinstated',
        (target ? 65 : witness ? 54 : 40) + (incident.fatal ? 12 : 0) - (expired ? 8 : 0),
        summary + line,
        shooter.id,
      )
    } else {
      write(
        c,
        s,
        c.day,
        title,
        summary +
          (target
            ? '“For once I didn’t have to explain why I keep checking who’s behind me.”'
            : witness
              ? '“They read back my statement. Every word. I’d thought it was going in a drawer.”'
              : '“I asked them to leave the notice up till the night detail came in.”'),
        shooter.id,
        true,
      )
    }
  }
  if (extended)
    for (const s of loyal) {
      const t = signArticles(c, s)
      t.confidence = clamp(t.confidence - 10)
      s.morale = clamp(s.morale - 6)
      wronged(
        c,
        s,
        'Punished a friend',
        32 + (s.partner === shooter.id ? 14 : 0),
        summary +
          '“I know what he did. I also know what I owe him. That didn’t make it into the report.”',
      )
    }
  return (
    summary +
    (shooter.stoodDown ? 'Off duty until ' + date(c.day + shooter.stoodDown) + '. ' : '') +
    (affected.length
      ? (quiet ? 'Lost confidence' : 'Reassured') + ' · ' + affected.map(last).join(', ') + '. '
      : '') +
    (extended && loyal.length ? 'Objected · ' + loyal.map(last).join(', ') + '.' : '')
  )
}
