// Most of what happens in the yard is none of the commander’s business. Now
// and then it lands on the desk anyway. Every ruling is itself an event, and
// the men judge it by what they believe about orders.
import { called, find, record, type Happening } from './annals'
import type { Company, Mail } from './campaign'
import { apply } from './companyLife'
import { feel, mind, mindOf, stir } from './feelings'
import { identityOf } from './identity'
import { makePeace, slight } from './loyalties'
import { dispatch, openCase, signArticles, type Option } from './management'
import { clamp, dealer, last, type Soldier } from './model'
import { wronged } from './mutiny'
import { relation, secrets } from './nature'
import { affinity } from './social'
import { caught } from './yard'

export type MatterKind = 'theft' | 'fight' | 'home' | 'secret' | 'cards'
export type Matter = { kind: MatterKind; event: number; other?: number }
const subjects: Record<MatterKind, (s: string, v: string) => string> = {
  theft: (s, v) => s + ' says ' + v + ' robbed him',
  fight: (s, v) => 'A fight between ' + s + ' and ' + v,
  home: (s) => s + ' asks for an advance',
  secret: (s) => 'What they are saying about ' + s,
  cards: (s) => s + ' and the card school',
}
export function raise(c: Company, kind: MatterKind, e: Happening, person: Soldier, other?: Soldier) {
  const y = c.yard!
  // One thing at a time. A commander who is asked about everything stops
  // reading. A family in need does not wait its turn, though.
  if (kind !== 'home' && y.asked != null && c.day - y.asked < 4) return
  if (c.inbox.some((m) => m.dispatch?.kind === 'yard' && !m.dispatch.answer)) return
  if (openCase(c, 'yard', person.id)) return
  y.asked = c.day
  const words = e.lines?.map((r) => called(c, r.id) + ' · “' + r.text + '”').join(' ')
  dispatch(
    c,
    'yard',
    subjects[kind](last(person), other ? last(other) : 'somebody'),
    e.text + (words ? ' ' + words : ''),
    'Personnel',
    2,
    person.id,
  )
  const d = c.inbox[0].dispatch!
  d.matter = { kind, event: e.id, ...(other ? { other: other.id } : {}) }
}
const theftOf = (c: Company, m: Matter) => c.yard?.thefts.find((t) => t.accused === m.event)
const needy = (c: Company, s: Soldier) =>
  mindOf(c, s).past.kin.find((k) => k.trouble && !k.trouble.helped)
const allDebts = (c: Company) => (c.yard?.debts ?? []).reduce((n, d) => n + d.amount, 0)

export function rulings(c: Company, m: Mail): Option[] {
  const d = m.dispatch
  const matter = d?.matter
  const s = c.team.find((v) => v.id === d?.person)
  if (!d || !matter || !s) return []
  const other = c.team.find((v) => v.id === matter.other)
  const list: Option[] = []
  const add = (key: string, label: string, effect: string, cost = 0, block?: string) =>
    list.push({ key, label, effect, cost, block })
  const leave = (effect: string) => add('leave', 'Leave it to them', effect)
  switch (matter.kind) {
    case 'theft': {
      const t = theftOf(c, matter)
      if (!t || !other) break
      add(
        'search',
        'Search every locker',
        'May turn up the money. Men who value their privacy will resent it.',
      )
      add(
        'stand',
        'Stand by ' + last(other),
        'Say that you believe him. ' + last(s) + ' will feel that you do not believe him.',
      )
      add(
        'dock',
        'Make ' + last(other) + ' pay',
        'He repays $' + t.amount + '. If it was not him, somebody in the hut knows it.',
      )
      add(
        'cover',
        'Replace the money',
        'The company makes it good. Nobody is cleared and nobody is blamed.',
        t.amount,
      )
      break
    }
    case 'fight':
      if (!other) break
      add(
        'shake',
        'Make them shake hands',
        'Works if they are half ready to. If not, it makes a show of both of them.',
      )
      add(
        'stop',
        'Stand them both down',
        'Neither can deploy today. A day apart takes the heat out of it.',
        0,
        s.days || other.days ? 'One of them is on sick leave' : undefined,
      )
      add('fine', 'Fine them both $25', 'Pleases men who want order kept, and nobody else.')
      leave('They will settle it, one way or another.')
      break
    case 'home': {
      const kin = needy(c, s)
      if (!kin) {
        leave('The need for it has passed.')
        break
      }
      add(
        'advance',
        'Send the money',
        'Pay for ' + relation(kin) + '. He will not forget it.',
        kin.trouble!.need,
      )
      add(
        'rest',
        'Give him the day',
        'Time to telephone and write. It does not pay the bill.',
        0,
        s.days ? 'Already on sick leave' : undefined,
      )
      add('refuse', 'Say no', 'He will look for it somewhere else.')
      break
    }
    case 'secret':
      add(
        'stand',
        'Close the subject',
        'Tell them he stays, and that is the end of it. Some will think you are wrong.',
      )
      add('answer', 'Let him answer them', 'He speaks for himself at supper. It can go either way.')
      leave('They will make up their own minds.')
      break
    case 'cards': {
      const debts = allDebts(c)
      add('ban', 'Ban cards for a fortnight', 'No new debts. Men who live for the game will miss it.')
      if (debts)
        add(
          'clear',
          'Pay off the debts',
          'Clear all $' + debts + ' owed between the men and start again.',
          debts,
        )
      leave('It is their own money, more or less.')
    }
  }
  return list
}
const loyal = (c: Company, s: Soldier, n: number) => {
  const t = signArticles(c, s)
  t.loyalty = clamp(t.loyalty + n)
}
// Firmness suits a man who believes in rank and grates on one who does not.
function opinionOnOrders(c: Company, except: Soldier[]) {
  for (const s of c.team) {
    if (except.includes(s)) continue
    const n = mindOf(c, s).holds.Rank
    if (Math.abs(n) >= 20) s.morale = clamp(s.morale + Math.sign(n) * 2)
  }
}

export function ruleOn(c: Company, m: Mail, key: string): string {
  const matter = m.dispatch!.matter!
  const s = c.team.find((v) => v.id === m.dispatch!.person)!
  const other = c.team.find((v) => v.id === matter.other)
  const day = c.day
  const d = dealer(c.seed ^ 0xde5c, day, m.dispatch!.serial * 7 + key.length)
  const y = c.yard!
  const enter = (tag: string, title: string, text: string, to = other) => {
    const e = record(c, {
      day,
      kind: 'Command',
      tag,
      by: s.id,
      ...(to ? { to: to.id } : {}),
      title,
      text,
      because: find(c, matter.event)?.id,
      weight: 2,
    })
    return e
  }
  const sway = (a: Soldier, b: Soldier, change: Parameters<typeof apply>[3]) => apply(c, a, b, change)
  if (key === 'leave') return 'You let it lie. The men will settle it among themselves.'
  switch (matter.kind + ' ' + key) {
    case 'theft search': {
      const t = theftOf(c, matter)!
      const thief = c.team.find((v) => v.id === t.thief)
      for (const v of c.team) {
        const id = identityOf(v, c.seed)
        if (id.values.includes('Privacy') || mindOf(c, v).leans.Suspicion >= 65)
          v.morale = clamp(v.morale - 5)
        else v.morale = clamp(v.morale - 1)
      }
      const found = !!thief && !t.solved && mindOf(c, thief).purse >= t.amount * 0.5 && d.rng() < 0.7
      if (found) {
        const text =
          'It was in ' +
          last(thief) +
          '’s locker, inside a sock, still folded the way ' +
          last(s) +
          ' folds it.'
        const e = enter('found', 'The money turns up', text, thief)
        caught(c, t, e, day)
        return text + (other && other !== thief ? ' ' + last(other) + ' had nothing to do with it.' : '')
      }
      const text =
        'Every locker was turned out. You found two bottles, a tame mouse and somebody’s poems, and no money.'
      enter('searched', 'You search the lockers', text)
      return text
    }
    case 'theft stand': {
      const text = 'You said in front of everyone that you believed ' + last(other!) + '.'
      const e = enter('stood', 'You stand by ' + last(other!), text)
      loyal(c, other!, 10)
      loyal(c, s, -6)
      feel(c, other!, day, 'Gratitude', 62, 'that he was believed', { event: e.id })
      stir(c, s, day, 'refused', 'that nobody took his side', { event: e.id })
      const t = theftOf(c, matter)!
      if (t.thief === other!.id)
        stir(c, other!, day, 'sawBlame', 'to be believed', { event: e.id, hush: true })
      return text + ' ' + last(other!) + ' loyalty +10. ' + last(s) + ' loyalty −6.'
    }
    case 'theft dock': {
      const t = theftOf(c, matter)!
      const v = other!
      const purse = mind(c, v)
      purse.purse = Math.max(0, purse.purse - t.amount)
      mind(c, s).purse += t.amount
      const text = '$' + t.amount + ' was taken from ' + last(v) + ' and given to ' + last(s) + '.'
      const e = enter('docked', 'You make ' + last(v) + ' pay', text)
      makePeace(c, s, v.id, day, 20, 'He got his money back')
      if (t.thief === v.id) {
        t.solved = day
        stir(c, v, day, 'exposed', 'to be made to pay it back', { event: e.id })
        return text + ' He did not argue.'
      }
      wronged(
        c,
        v,
        'Pay dispute',
        40,
        '“You took it out of my hand for something I never did. I’d like you to remember that you did that.”',
      )
      loyal(c, v, -16)
      stir(c, v, day, 'accused', 'to be made to pay for what he did not do', { event: e.id, peer: s.id })
      const thief = c.team.find((p) => p.id === t.thief)
      if (thief)
        stir(c, thief, day, 'sawBlame', 'to see ' + last(v) + ' pay for it', {
          event: e.id,
          peer: v.id,
          hush: true,
        })
      return text + ' He paid it without a word. ' + last(v) + ' loyalty −16.'
    }
    case 'theft cover': {
      const t = theftOf(c, matter)!
      mind(c, s).purse += t.amount
      const text =
        'The company gave ' + last(s) + ' $' + t.amount + '. Nobody asked where the first lot went.'
      enter('covered', 'You make good the money', text)
      if (other) {
        makePeace(c, s, other.id, day, 24, 'He got his money back')
        makePeace(c, other, s.id, day, 10, 'It was dropped')
      }
      loyal(c, s, 4)
      return text + ' ' + last(s) + ' loyalty +4.'
    }
    case 'fight shake': {
      const v = other!
      const ready = (a: Soldier, b: Soldier) =>
        affinity(a, b.id) * 0.4 +
        mindOf(c, a).holds.Rank * 0.5 -
        mindOf(c, a).leans.Spite * 0.35 +
        d.rng() * 45
      const works = Math.min(ready(s, v), ready(v, s)) > 2
      const text = works
        ? 'They shook hands because they were told to, and then, a little later, because they wanted to.'
        : 'They shook hands. It looked like two men testing a rope.'
      const e = enter('shook', 'You make them shake hands', text)
      for (const [a, b] of [
        [s, v],
        [v, s],
      ])
        if (works) {
          makePeace(c, a, b.id, day, 34, 'Shook hands on it')
          sway(a, b, { tension: -14, trust: 2 })
        } else
          stir(c, a, day, 'insulted', 'to be made to shake hands with ' + last(b), {
            peer: b.id,
            event: e.id,
          })
      return text
    }
    case 'fight stop': {
      const v = other!
      const text =
        last(s) + ' and ' + last(v) + ' were given the day to think, at opposite ends of the yard.'
      enter('stopped', 'You stand them both down', text)
      for (const [a, b] of [
        [s, v],
        [v, s],
      ]) {
        a.restDay = true
        makePeace(c, a, b.id, day, 16, 'A day apart')
        sway(a, b, { tension: -8 })
      }
      return text
    }
    case 'fight fine': {
      const v = other!
      const text = 'Twenty-five dollars each. The money went into the coffee fund.'
      enter('fined', 'You fine them both', text)
      for (const p of [s, v]) {
        mind(c, p).purse = Math.max(0, mind(c, p).purse - 25)
        p.morale = clamp(p.morale - 4)
        loyal(c, p, mindOf(c, p).holds.Rank >= 20 ? 0 : -4)
      }
      opinionOnOrders(c, [s, v])
      makePeace(c, s, v.id, day, 8, 'They paid for it')
      makePeace(c, v, s.id, day, 8, 'They paid for it')
      return text
    }
    case 'home advance': {
      const kin = needy(c, s)
      if (kin) kin.trouble!.helped = true
      const text = 'The money went by wire that afternoon' + (kin ? ', to ' + relation(kin) + '.' : '.')
      const e = enter('advanced', 'You send the money', text)
      loyal(c, s, 14)
      stir(c, s, day, 'helped', 'to have the company’s help for his family', { event: e.id })
      return text + ' ' + last(s) + ' loyalty +14.'
    }
    case 'home rest': {
      s.restDay = true
      const text = last(s) + ' spent the day at the exchange, waiting for a line.'
      const e = enter('rested', 'You give ' + last(s) + ' the day', text)
      loyal(c, s, 5)
      stir(c, s, day, 'comforted', 'to have heard a voice from home', { event: e.id })
      return text + ' ' + last(s) + ' loyalty +5.'
    }
    case 'home refuse': {
      const text = 'You told him that the company could not do it.'
      const e = enter('denied', 'You turn ' + last(s) + ' down', text)
      loyal(c, s, -10)
      stir(c, s, day, 'refused', 'to be turned down by the company', { event: e.id })
      return text + ' ' + last(s) + ' loyalty −10.'
    }
    case 'secret stand': {
      const text =
        'You told them that ' + last(s) + ' stays, and that you would not hear any more about it.'
      const e = enter('kept', 'You stand by ' + last(s), text)
      loyal(c, s, 14)
      if (other) {
        loyal(c, other, -5)
        slight(c, other, s.id, day, 'Friction', 10, 'Orna')
      }
      for (const v of c.team)
        if (v !== s && v !== other)
          sway(v, s, { trust: mindOf(c, v).holds.Rank >= 0 ? 4 : 1, tension: -4 })
      opinionOnOrders(c, [s])
      feel(c, s, day, 'Gratitude', 66, 'that the company stood by him', { event: e.id })
      return text + ' ' + last(s) + ' loyalty +14.'
    }
    case 'secret answer': {
      const id = identityOf(s, c.seed)
      const good = id.facets.Candor * 0.5 + s.stats.Composure * 1.5 + d.rng() * 40 > 58
      const kind = mindOf(c, s).past.secret
      const text = good
        ? 'He did not make excuses. By the end somebody had passed him the bread.'
        : 'He started well. Then somebody laughed, and he could not find his way back into it.'
      const e = enter('answered', last(s) + ' answers them', text)
      if (kind) e.lines = [{ id: s.id, text: secrets[kind].confession }]
      for (const v of c.team) if (v !== s) sway(v, s, good ? { trust: 7, tension: -6 } : { trust: -3 })
      stir(c, s, day, good ? 'forgiven' : 'exposed', 'after he had spoken to them', { event: e.id })
      return text
    }
    case 'cards ban': {
      y.banned = day + 14
      const text =
        'The cards are in your desk drawer. All four packs, and the one from ' + last(s) + '’s sleeve.'
      enter('banned', 'You ban cards', text)
      for (const v of c.team)
        if (identityOf(v, c.seed).likes.includes('cards') || mindOf(c, v).leans.Daring >= 65)
          v.morale = clamp(v.morale - 4)
      opinionOnOrders(c, [])
      return text
    }
    case 'cards clear': {
      for (const debt of y.debts) {
        const to = c.team.find((v) => v.id === debt.to),
          from = c.team.find((v) => v.id === debt.from)
        if (to) mind(c, to).purse += debt.amount
        if (from) {
          loyal(c, from, 4)
          if (to) makePeace(c, to, from.id, day, 40, 'The money was paid')
        }
      }
      y.debts = []
      const text = 'You paid what everybody owed and burned the piece of paper in front of them.'
      enter('cleared', 'You pay off the debts', text)
      return text
    }
  }
  return ''
}
