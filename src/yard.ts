// An evening at Orna. Nobody here follows a script. Each man looks at the
// others, weighs what he feels, owes, knows and believes, and does the thing
// he most wants to do. What he does becomes a reason for somebody else.
//
// Everything runs once, when the day turns, from its own seeded rolls. A battle
// only ever sees the result through trust, bonds, grudges, strain and morale.
import type { Company } from './campaign'
import { apply, type Change } from './companyLife'
import { facetLabels, identityOf, type Taste } from './identity'
import { keep } from './lives'
import { evidence, grudge, makePeace, slight, tie } from './loyalties'
import { clamp, dealer, last, type Soldier } from './model'
import { affinity, reputation, type Dimension } from './social'
import { rating } from './attributes'
import {
  called,
  find,
  lately,
  list,
  openYard,
  pair,
  record,
  type Happening,
  type Theft,
  type Yard,
} from './annals'
import { dwell, foremost, mind, mindOf, says, stir, tone, troubled, type Feeling } from './feelings'
import {
  beliefNames,
  beliefs,
  convictionsOf,
  firm,
  her,
  persuade,
  quirks,
  relation,
  secrets,
  she,
  turnings,
  type Belief,
  type Leaning,
  type Mind,
} from './nature'
import { compose, formFor, forms, worthMaking, type Making, type Work } from './works'
import { newsFromHome } from './homefront'
import { raise } from './matters'
import type { Unit } from './sim'
import { reckonField } from './fieldYard'

export type Moment = {
  c: Company
  y: Yard
  day: number
  s: Soldier
  m: Mind
  // Men he could speak to this evening.
  near: Soldier[]
}
type Rule = {
  tag: string
  // What he wants to do and how badly, or nothing if it makes no sense today.
  want: (x: Moment, v: Soldier) => number
  act: (x: Moment, v: Soldier) => void
  alone?: true
}
const l = (x: Moment, k: Leaning) => x.m.leans[k]
const trait = (s: Soldier, k: Dimension) => s.character![k]
const heat = (c: Company, s: Soldier, v: Soldier) =>
  Math.max(grudge(c, s, v.id)?.heat ?? 0, s.history?.resentment[v.id] ?? 0)
const roll = (x: Moment, v: Soldier | undefined, salt: number) =>
  dealer(x.c.seed ^ salt, x.day, x.s.id * 331 + (v?.id ?? 77) * 17)
const sway = (c: Company, s: Soldier, v: Soldier, change: Change) => apply(c, s, v, change)
// An evening well spent counts towards a friendship, and towards a table of
// three, exactly as a meal together does.
const closer = (c: Company, a: Soldier, b: Soldier, day: number, weight = 1) => {
  evidence(c, a, b.id, day, weight)
  evidence(c, b, a.id, day, weight)
}
const by = (c: Company, id: number) => c.team.find((s) => s.id === id)
const quiet = (x: Moment, v: Soldier, tag: string, days: number) =>
  !lately(x.c, x.day, days, (e) => e.tag === tag && pair(e, x.s.id, v.id))
const since = (x: Moment, tag: string, days: number) => lately(x.c, x.day, days, (e) => e.tag === tag)
const owed = (y: Yard, from: number, to?: number) =>
  y.debts.filter((d) => d.from === from && (to == null || d.to === to))
const dollars = (n: number) => '$' + n

// ——— Trouble between two men ———

// Nobody here says the same clever thing twice in a month if he can help it.
function fresh<T>(c: Company, d: ReturnType<typeof dealer>, pool: readonly T[]): T {
  const heard = c
    .yard!.events.slice(-90)
    .map((e) => e.text + (e.lines ?? []).map((r) => r.text).join(' '))
    .join(' ')
  const unused = pool.filter((p) => typeof p !== 'string' || !heard.includes(p.trim()))
  return d.pick(unused.length ? unused : pool)
}
const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)

function strike(x: Moment, v: Soldier, because: number | undefined) {
  const { c, s, day } = x
  const d = roll(x, v, 0x91f)
  const might = (p: Soldier) =>
    rating(p, 'Stamina') * 1.1 + trait(p, 'Initiative') * 0.12 + p.fitness * 0.08 + d.rng() * 14
  const mine = might(s) + mindOf(c, s).leans.Temper * 0.06,
    his = might(v) + mindOf(c, v).leans.Temper * 0.06
  const [winner, loser] = mine >= his ? [s, v] : [v, s]
  const reason = grudge(c, s, v.id)
  const ground = fresh(c, d, ['behind the stores', 'in the washroom', 'in the mess', 'in the yard'])
  // Somebody close by may step in, on one side or between them.
  const others = x.near.filter((p) => p !== v)
  const friend = others.find(
    (p) =>
      affinity(p, loser.id) >= 50 &&
      affinity(p, winner.id) < 40 &&
      mindOf(c, p).leans.Temper + trait(p, 'Initiative') >= 105,
  )
  const broker =
    !friend &&
    others
      .filter((p) => mindOf(c, p).leans.Duty + trait(p, 'Cooperation') >= 105)
      .sort((a, b) => rating(b, 'Leadership') - rating(a, 'Leadership'))[0]
  const opening = reason
    ? ({
        Theft: 'It was about the money.',
        'False accusation': 'It was about what had been said at supper.',
        'Unpaid debt': 'It was about what was owed.',
        'Gave him away': 'It was about who had talked.',
        'Friendly fire': 'It was about ' + reason.place + '. It was always going to be.',
        'Took sides': 'It was about somebody who was not even there.',
        'Left out': 'It was about a chair.',
        'Broke his work': 'It was about what had been found in the stove.',
      }[reason.cause as string] ?? 'It had been coming for days.')
    : fresh(c, d, [
        'It began over nothing, a boot in the wrong place.',
        'Neither of them can say who started it.',
      ])
  const middle = friend
    ? ' ' + last(friend) + ' came in on ' + last(loser) + '’s side and got an elbow for it.'
    : broker
      ? ' ' + last(broker) + ' got between them and was sworn at by both.'
      : ' Nobody stopped it.'
  const end =
    ' ' +
    last(winner) +
    fresh(c, d, [
      ' was left standing, which is as much as can be said for him.',
      ' won, and had to sit down afterwards.',
      ' had the better of it. ' + last(loser) + ' went to look for his tooth.',
    ])
  const e = record(c, {
    day,
    kind: 'Fight',
    tag: 'fight',
    by: s.id,
    to: v.id,
    also: friend ? [friend.id] : broker ? [broker.id] : undefined,
    title: last(s) + ' and ' + last(v) + ' come to blows',
    text: 'They fought ' + ground + '. ' + opening + middle + end,
    lines: [
      {
        id: s.id,
        text: fresh(c, d, [
          'Say it again. Go on. Say it with your hands up.',
          'I’ve been polite about this for as long as I’m going to be.',
          'I don’t care who hears. I hope they all hear.',
        ]),
      },
      {
        id: v.id,
        text: fresh(c, d, [
          'You’ve been wanting to do that since the day I got here.',
          'Is that it? My sister hits harder.',
          'Fine. Take your watch off first. I’m not paying for it.',
        ]),
      },
    ],
    because,
    weight: 3,
  })
  winner.fitness = clamp(winner.fitness - 7)
  loser.fitness = clamp(loser.fitness - 15)
  stir(c, winner, day, 'wonFight', 'after the fight with ' + last(loser), {
    peer: loser.id,
    event: e.id,
  })
  stir(c, loser, day, 'lostFight', 'after the beating he took from ' + last(winner), {
    peer: winner.id,
    event: e.id,
  })
  for (const p of others)
    stir(c, p, day, 'sawFight', 'watching ' + last(s) + ' and ' + last(v) + ' fight', { event: e.id })
  // A fair fight sometimes ends the matter. It depends on who lost.
  const settles =
    d.rng() * 60 + affinity(loser, winner.id) * 0.4 > mindOf(c, loser).leans.Spite * 0.75 + 12
  if (settles) {
    makePeace(c, loser, winner.id, day, 32, 'Fought it out')
    makePeace(c, winner, loser.id, day, 32, 'Fought it out')
    sway(c, loser, winner, { tension: -14, bond: 2 })
    sway(c, winner, loser, { tension: -14, trust: 2 })
    e.text += ' Later they were seen sharing a wet towel and the same bench.'
  } else {
    slight(c, loser, winner.id, day, 'Fist fight', 22, 'Orna', undefined)
    sway(c, loser, winner, { tension: 10, trust: -4 })
    sway(c, winner, loser, { tension: 5 })
  }
  if (friend) {
    slight(c, winner, friend.id, day, 'Took sides', 16, 'Orna')
    sway(c, loser, friend, { bond: 7, trust: 3 })
  }
  if (broker) {
    sway(c, loser, broker, { trust: 3 })
    sway(c, winner, broker, { trust: 2 })
  }
  if (!settles) raise(c, 'fight', e, winner, loser)
  return e
}

function accuse(x: Moment, v: Soldier, t: Theft) {
  const { c, s, day } = x
  const d = roll(x, v, 0x2b9)
  const m = mindOf(c, v)
  const guilty = t.thief === v.id
  const record0 = {
    day,
    kind: 'Trouble' as const,
    tag: 'accuse',
    by: s.id,
    to: v.id,
    because: t.event,
    weight: 3 as const,
  }
  const charge = t.sure
    ? 'You were seen. Don’t make me say who by.'
    : fresh(c, d, [
        'I’m not saying it was you. I’m asking where you were.',
        'There’s a dozen of us. I’ve been through the other names.',
        'Turn your bag out. If I’m wrong I’ll say so.',
      ])
  t.suspect = v.id
  if (guilty) {
    const nerve = m.leans.Guile * 0.8 + 18 + (t.sure ? -34 : 0)
    if (d.rng() * 55 + m.leans.Duty * 0.4 + m.holds.Truth * 0.5 > nerve) {
      const e = record(c, {
        ...record0,
        title: last(v) + ' admits he took the money',
        text:
          last(s) +
          ' asked him in front of everyone, and ' +
          last(v) +
          ' did not even try. He put what was left of it on the table and stood there.',
        lines: [
          { id: s.id, text: charge },
          {
            id: v.id,
            text: fresh(c, d, [
              'I was going to put it back. I know how that sounds.',
              'It was me. I’ve been sick about it since. That’s no good to you, I know.',
              'I needed it. I should have asked. You’d have said no.',
            ]),
          },
        ],
      })
      t.accused = e.id
      caught(c, t, e, day)
      return e
    }
  }
  const e = record(c, {
    ...record0,
    title: last(s) + ' accuses ' + last(v),
    text:
      last(s) +
      ' said it at supper, loudly enough for the cook to stop. ' +
      last(v) +
      fresh(c, d, [
        ' put down his fork very carefully.',
        ' laughed, then saw that nobody else had.',
        ' turned out his own pockets on to the table, one by one.',
      ]),
    lines: [
      { id: s.id, text: charge },
      {
        id: v.id,
        text: fresh(c, d, [
          'Go through my things. All of it. Then I’ll go through yours.',
          'I’ve carried you up a hill. That’s what you think of me?',
          'Say my name again in that voice and see what happens.',
        ]),
      },
    ],
  })
  t.accused = e.id
  stir(c, v, day, 'accused', 'when ' + last(s) + ' called him a thief', { peer: s.id, event: e.id })
  slight(c, s, v.id, day, 'Theft', 26, 'Orna')
  slight(c, v, s.id, day, 'False accusation', guilty ? 12 : 34, 'Mess hall')
  sway(c, s, v, { trust: -12, tension: 14 })
  sway(c, v, s, { trust: -8, tension: guilty ? 6 : 16 })
  for (const p of x.near) {
    if (p === v) continue
    const loyal = affinity(p, v.id) - affinity(p, s.id)
    if (loyal >= 25) {
      sway(c, p, s, { tension: 8, trust: -3 })
      sway(c, v, p, { bond: 5 })
      ;(e.also ??= []).push(p.id)
    } else sway(c, p, v, { trust: -4 })
  }
  if (e.also?.length) e.text += ' ' + list(e.also.map((id) => called(c, id))) + ' stood up for him.'
  const thief = by(c, t.thief)
  if (thief && !guilty)
    stir(c, thief, day, 'sawBlame', 'watching ' + last(v) + ' take the blame for him', {
      peer: v.id,
      event: e.id,
      hush: true,
    })
  raise(c, 'theft', e, s, v)
  return e
}
// The truth about a theft is out. Whoever was blamed for it is owed an apology.
export function caught(c: Company, t: Theft, e: Happening, day: number) {
  const thief = by(c, t.thief),
    victim = by(c, t.victim)
  t.solved = day
  const source = find(c, t.event)
  if (thief) {
    const m = mind(c, thief)
    const back = Math.min(m.purse, t.amount)
    m.purse -= back
    if (victim) mind(c, victim).purse += back
    if (victim && back < t.amount)
      c.yard!.debts.push({ from: thief.id, to: victim.id, amount: t.amount - back, day, event: e.id })
    stir(c, thief, day, 'exposed', 'when it came out that he had taken the money', { event: e.id })
  }
  if (source && thief) source.text += ' It was ' + last(thief) + '.'
  for (const p of c.team) {
    if (!thief || p === thief) continue
    if (p === victim) {
      slight(c, p, thief.id, day, 'Theft', 34, 'Orna')
      sway(c, p, thief, { trust: -16, tension: 12 })
    } else sway(c, p, thief, { trust: affinity(p, thief.id) >= 55 ? -3 : -9 })
  }
  const blamed = t.suspect != null && t.suspect !== t.thief ? by(c, t.suspect) : undefined
  if (!blamed || t.accused == null) return
  stir(c, blamed, day, 'cleared', 'when his name was cleared', { event: e.id, peer: t.victim })
  if (victim) {
    makePeace(c, victim, blamed.id, day, 60, 'Learned the truth')
    sway(c, victim, blamed, { trust: 12, tension: -14 })
    stir(c, victim, day, 'shotOwn', 'over what he had called ' + last(blamed), {
      peer: blamed.id,
      event: e.id,
    })
  }
}

function telling(c: Company, owner: Soldier, listener: Soldier) {
  const kind = mindOf(c, owner).past.secret!
  const secret = secrets[kind]
  const [belief, side] = secret.offends
  const offence =
    mindOf(c, listener).holds[belief] * side * 0.7 +
    secret.gravity * 10 -
    affinity(listener, owner.id) * 0.45 -
    mindOf(c, listener).leans.Tenderness * 0.12
  return { kind, secret, offence }
}
function learn(c: Company, owner: Soldier, listener: Soldier, via: Soldier) {
  const known = (c.yard!.secrets[owner.id] ??= { knows: [] })
  if (!known.knows.includes(listener.id)) known.knows.push(listener.id)
  ;(known.via ??= {})[listener.id] = via.id
  return known
}
export const inOn = (c: Company, owner: number, id: number) =>
  !!c.yard?.secrets[owner]?.knows.includes(id)

// It is out. Everyone has to decide what he thinks of the man, and the man has
// to decide who told.
export function expose(
  c: Company,
  owner: Soldier,
  how: { by?: Soldier; because?: number; day: number; own?: true },
) {
  const known = (c.yard!.secrets[owner.id] ??= { knows: [] })
  if (known.open != null) return
  const { day } = how
  known.open = day
  const { secret } = telling(c, owner, owner)
  const d = dealer(c.seed ^ 0x5ec, day, owner.id)
  const stand: Soldier[] = [],
    shun: Soldier[] = []
  const e = record(c, {
    day,
    kind: 'Secret',
    tag: 'exposed',
    by: owner.id,
    ...(how.by ? { to: how.by.id } : {}),
    title: how.own ? last(owner) + ' tells them himself' : 'It comes out about ' + last(owner),
    text: '',
    because: how.because,
    weight: 3,
  })
  for (const p of c.team) {
    if (p === owner) continue
    const had = known.knows.includes(p.id)
    const { offence } = telling(c, owner, p)
    const verdict = offence - (how.own ? 14 : 0)
    if (!had) known.knows.push(p.id)
    if (verdict >= 14) {
      shun.push(p)
      sway(c, p, owner, { trust: -Math.min(14, Math.round(verdict * 0.4)), tension: 7 })
      stir(c, p, day, 'appalled', 'to hear that ' + last(owner) + ' ' + secret.open, {
        peer: owner.id,
        event: e.id,
      })
    } else if (verdict < -6 && affinity(p, owner.id) >= 25) {
      stand.push(p)
      sway(c, owner, p, { bond: 8, trust: 5 })
      sway(c, p, owner, { bond: 3 })
    }
  }
  e.also = [...stand, ...shun].map((p) => p.id)
  e.text =
    'Now they all know. ' +
    last(owner) +
    ' ' +
    secret.open +
    '. ' +
    (how.own
      ? 'He stood up at supper and said it to the whole table before anyone else could.'
      : how.by
        ? last(how.by) + ' said it across the table, and could not then unsay it.'
        : 'It went round the washroom before breakfast.') +
    (stand.length ? ' ' + list(stand.map(last)) + ' moved up to make room for him.' : '') +
    (shun.length ? ' ' + list(shun.map(last)) + ' found somewhere else to sit.' : '') +
    (!stand.length && !shun.length ? ' Nobody seemed to know what to do with it.' : '')
  e.lines = [
    {
      id: owner.id,
      text: how.own
        ? secret.confession
        : fresh(c, d, [
            'Yes. All right. It’s true. Pass the bread.',
            'I’d have told you. I’d have told you in my own time.',
            'Well. You can stop whispering now, at least.',
          ]),
    },
  ]
  stir(c, owner, day, how.own ? 'unburdened' : 'exposed', 'when the others found out', { event: e.id })
  if (!how.own) blameTeller(c, owner, how.by, e, day)
  const loudest = shun.sort((a, b) => affinity(a, owner.id) - affinity(b, owner.id) || a.id - b.id)[0]
  if (secret.gravity >= 2) raise(c, 'secret', e, owner, loudest)
  return e
}
// He told one man, or two. If it was one, there is no doubt. If it was more he
// goes for the one he trusts least, and he can be wrong.
function blameTeller(
  c: Company,
  owner: Soldier,
  speaker: Soldier | undefined,
  e: Happening,
  day: number,
) {
  const known = c.yard!.secrets[owner.id]
  const told = known.knows.filter((id) => known.via?.[id] === owner.id)
  const list = told.flatMap((id) => by(c, id) ?? [])
  const suspect = list.length
    ? list.sort((a, b) => reputation(owner, a.id) - reputation(owner, b.id) || a.id - b.id)[0]
    : speaker
  if (!suspect) return
  slight(c, owner, suspect.id, day, 'Gave him away', list.length > 1 ? 34 : 46, 'Orna')
  sway(c, owner, suspect, { trust: -18, tension: 16 })
  stir(c, owner, day, 'betrayed', 'to think that ' + last(suspect) + ' had talked', {
    peer: suspect.id,
    event: e.id,
  })
}
const cause = (c: Company, day: number, a: Soldier, b: Soldier, within = 21) =>
  lately(
    c,
    day,
    within,
    (e) =>
      pair(e, a.id, b.id) &&
      [
        'accuse',
        'insult',
        'fight',
        'cheat',
        'shotOwn',
        'cruel',
        'default',
        'exposed',
        'spoil',
        'refused',
      ].includes(e.tag),
  )?.id

const nameFrom: Record<string, [by: string[], to: string[]]> = {
  rescue: [
    ['Collar', 'The Postman', 'Taxi'],
    ['The Parcel', 'Luggage'],
  ],
  shotOwn: [
    ['Crossfire', 'Lefty'],
    ['Bullseye', 'The Target'],
  ],
  fight: [
    ['Round One', 'Bell'],
    ['Glass Jaw', 'Round Two'],
  ],
  cards: [
    ['Aces', 'The Bank'],
    ['Charity', 'The Bank'],
  ],
  cheat: [
    ['Five Aces', 'Sleeves'],
    ['Hawkeye', 'The Law'],
  ],
  theft: [
    ['Moneybags', 'The Vault'],
    ['Moneybags', 'The Vault'],
  ],
  prank: [
    ['Trouble', 'The Management'],
    ['Soggy', 'Feathers'],
  ],
  drunk: [
    ['Last Orders', 'The Choir'],
    ['Last Orders', 'The Choir'],
  ],
  born: [
    ['Papa', 'Uncle'],
    ['Papa', 'Uncle'],
  ],
  work: [
    ['Maestro', 'Rembrandt'],
    ['Maestro', 'Rembrandt'],
  ],
  argue: [
    ['The Professor', 'Hansard'],
    ['The Opposition', 'The Professor'],
  ],
}

const rules: Rule[] = [
  {
    tag: 'comfort',
    want(x, v) {
      const need = troubled(mindOf(x.c, v), x.day, 3)
      if (!need || need.peer === x.s.id) return 0
      if (lately(x.c, x.day, 3, (e) => e.tag === 'comfort' && e.to === v.id)) return 0
      if (!quiet(x, v, 'comfort', 6) || !quiet(x, v, 'rebuff', 5)) return 0
      const own = troubled(x.m, x.day, 2)
      if (own && own.force > need.force + 15) return 0
      return (
        need.force * 0.6 +
        l(x, 'Tenderness') * 0.32 +
        affinity(x.s, v.id) * 0.3 -
        heat(x.c, x.s, v) * 0.7 -
        34
      )
    },
    act(x, v) {
      const { c, s, day } = x
      const need = troubled(mindOf(c, v), day, 3)!
      const d = roll(x, v, 0x11)
      const host = mind(c, v)
      const open =
        affinity(v, s.id) * 0.5 +
        (reputation(v, s.id) - 40) * 0.5 +
        (50 - host.leans.Stubbornness) * 0.25 +
        d.rng() * 40
      const took = open > 24
      const e = record(c, {
        day,
        kind: 'Talk',
        tag: took ? 'comfort' : 'rebuff',
        by: s.id,
        to: v.id,
        title: took ? last(s) + ' sits up with ' + last(v) : last(v) + ' wants to be left alone',
        text: took
          ? fresh(c, d, [
              last(s) + ' made two mugs of tea without asking and sat down on the back step beside him.',
              last(s) + ' found him in the drying room and stayed until the pipes went cold.',
              'Neither said much. ' + last(s) + ' was still there when it got light.',
              last(s) +
                ' dealt out a game of patience on the end of his bunk and pretended to need help with it.',
              'They walked round the wire until the sentry stopped challenging them.',
              last(s) + ' gave him a boot to polish. They did the whole rack.',
              last(s) + ' talked for an hour about fishing. He has never been fishing.',
              'They sat in the lorry with the heater on. It is the only warm place that has a door.',
            ])
          : last(s) + ' tried to talk to him. ' + last(v) + ' got up and went to clean something.',
        lines: took
          ? [
              {
                id: v.id,
                text: need.hush
                  ? 'I can’t tell you what it is. Don’t go, though.'
                  : fresh(c, d, [
                      'I’m all right as long as I don’t stop moving. So I don’t stop.',
                      'It isn’t even the thing itself. It’s that everyone’s eating.',
                      'You don’t have to say anything clever.',
                      'I was fine till somebody asked if I was fine.',
                      'I keep thinking I’ve left something switched on. All day. Like that.',
                      'If I go to bed I’ll only have to do it again tomorrow.',
                      'Talk about something else. Anything. Talk about drains.',
                    ]),
              },
              {
                id: s.id,
                text: fresh(c, d, [
                  'I wasn’t going to. Drink that before it gets a skin on it.',
                  'I’m only here because the step’s warm.',
                  'You sat up with me once. You were useless at it. It helped.',
                  'We don’t have to fix it. It’s only got to be morning.',
                  'Eat half of that. I’ll eat the other half and we’ll say you ate it.',
                  'My uncle had a pump that did that. No, listen, it’s relevant.',
                  'My gran used to say sit by the fire till the worst of it’s gone past.',
                ]),
              },
            ]
          : [
              {
                id: v.id,
                text: fresh(c, d, [
                  'If I want a priest I’ll send for one.',
                  'Not tonight. Don’t take it to heart.',
                  'I know you mean well. That’s what’s so tiring about it.',
                  'I’m counting blankets. Do you want to count blankets? No.',
                  'You’ve got your kind face on. Take it somewhere else.',
                ]),
              },
            ],
        because: need.hush ? undefined : need.event,
        weight: took ? 2 : 1,
      })
      if (!took) {
        stir(c, s, day, 'rebuffed', 'when ' + last(v) + ' sent him away', { peer: v.id, event: e.id })
        return
      }
      need.force = Math.round(need.force * 0.6)
      sway(c, v, s, { bond: 6, trust: 4 })
      sway(c, s, v, { bond: 3 })
      closer(c, s, v, day, 2)
      stir(c, v, day, 'comforted', 'to have ' + last(s) + ' sit with him', { peer: s.id, event: e.id })
    },
  },
  {
    tag: 'argue',
    want(x, v) {
      const topic = dispute(x.c, x.s, v)
      if (!topic || !quiet(x, v, 'argue', 7) || !quiet(x, v, 'insult', 7)) return 0
      const { facets } = identityOf(x.s, x.c.seed)
      return (
        topic.gap * 0.55 +
        facets.Candor * 0.2 +
        l(x, 'Stubbornness') * 0.12 +
        heat(x.c, x.s, v) * 0.2 -
        24
      )
    },
    act(x, v) {
      const { c, s, day, m } = x
      const { belief } = dispute(c, s, v)!
      const d = roll(x, v, 0x22)
      const his = mind(c, v)
      const creed = beliefs[belief]
      const word = (p: Mind) => fresh(c, d, p.holds[belief] > 0 ? creed.pro : creed.con)
      const lines = [
        { id: s.id, text: word(m) },
        { id: v.id, text: word(his) },
      ]
      const holds = (p: Mind) => creed[p.holds[belief] > 0 ? 'towards' : 'against']
      const force = (p: Soldier, q: Soldier, r: Mind) =>
        (reputation(q, p.id) - 45) * 0.5 +
        affinity(q, p.id) * 0.15 +
        rating(p, 'Leadership') * 1.2 +
        d.rng() * 26 -
        r.leans.Stubbornness * 0.45
      const mine = force(s, v, his),
        back = force(v, s, m)
      const base = { day, by: s.id, to: v.id, lines }
      if (Math.max(mine, back) > 13) {
        const [p, q, r] = mine >= back ? [s, v, his] : [v, s, m]
        const before = r.holds[belief]
        const moved = persuade(r, belief, -Math.sign(before) * Math.round(8 + d.rng() * 9))
        const turned = Math.sign(before) !== Math.sign(r.holds[belief]) || Math.abs(before + moved) < 8
        const e = record(c, {
          ...base,
          kind: 'Talk',
          tag: 'argue',
          title: last(p) + ' makes ' + last(q) + ' think again',
          text:
            last(s) +
            ' holds that ' +
            holds(m) +
            '. They were at it until the lamp went out. ' +
            (turned
              ? last(q) + ' said he would have to think about that, and for once he did.'
              : last(q) + ' gave a little ground and would not say how much.'),
          weight: turned ? 2 : 1,
        })
        sway(c, q, p, { trust: 4, bond: 2 })
        sway(c, p, q, { bond: 2 })
        stir(c, q, day, 'convinced', 'after what ' + last(p) + ' said', { peer: p.id, event: e.id })
        return
      }
      const temper = l(x, 'Temper') * 0.5 + his.leans.Temper * 0.5 + d.rng() * 40
      const civil = affinity(s, v.id) * 0.35 + affinity(v, s.id) * 0.35
      if (temper - civil > 64) {
        const [rude, target] = m.leans.Temper >= his.leans.Temper ? [s, v] : [v, s]
        const e = record(c, {
          ...base,
          kind: 'Quarrel',
          tag: 'insult',
          title: last(s) + ' and ' + last(v) + ' fall out',
          text:
            last(s) +
            ' holds that ' +
            holds(m) +
            '. ' +
            last(v) +
            ' does not. ' +
            fresh(c, d, [
              'It stopped being about that quite early on, when ',
              'It might have ended there. Then ',
              'They had nearly finished when ',
            ]) +
            last(rude) +
            fresh(c, d, [
              ' brought the other man’s mother into it.',
              ' said something about men who talk a good fight.',
              ' asked him where he had been hiding on the last job.',
              ' did an impression of him. It was a good one, which made it worse.',
              ' told him he had a clerk’s hands.',
              ' called him the one thing you do not call a man from there.',
            ]),
          weight: 2,
        })
        stir(c, target, day, 'insulted', 'at what ' + last(rude) + ' said to him', {
          peer: rude.id,
          event: e.id,
        })
        slight(c, target, rude.id, day, 'Friction', 20, 'Mess hall')
        sway(c, target, rude, { tension: 9, trust: -3 })
        sway(c, rude, target, { tension: 5 })
        return
      }
      record(c, {
        ...base,
        kind: 'Talk',
        tag: 'argue',
        title: last(s) + ' and ' + last(v) + ' agree to differ',
        text:
          last(s) +
          ' holds that ' +
          holds(m) +
          '. ' +
          last(v) +
          ' holds that ' +
          holds(his) +
          '. ' +
          fresh(c, d, [
            'Each of them went to bed sure that he had won.',
            'Neither would let the other have the last word, so they are still at it.',
            'The cook settled it by turning the light off.',
            'They have agreed to have it out again on Thursday.',
          ]),
        weight: 1,
      })
      // Two men who can argue without a fight usually think better of it.
      sway(c, s, v, { trust: 1 })
      sway(c, v, s, { trust: 1 })
      closer(c, s, v, day)
    },
  },
  {
    tag: 'agree',
    want(x, v) {
      const belief = accord(x.c, x.s, v)
      if (!belief || !quiet(x, v, 'agree', 26) || since(x, 'agree', 2) || heat(x.c, x.s, v) >= 25)
        return 0
      return 18 + identityOf(x.s, x.c.seed).facets.Warmth * 0.22 + affinity(x.s, v.id) * 0.12
    },
    act(x, v) {
      const { c, s, day, m } = x
      const belief = accord(c, s, v)!
      const his = mind(c, v)
      const d = roll(x, v, 0x33)
      const side = Math.sign(m.holds[belief])
      const creed = beliefs[belief]
      // Talk between men who already agree makes both of them surer.
      persuade(m, belief, side * 3)
      persuade(his, belief, side * 3)
      const said = side > 0 ? creed.pro : creed.con
      const first = fresh(c, d, said)
      const second = fresh(
        c,
        d,
        said.filter((p) => p !== first),
      )
      const e = record(c, {
        day,
        kind: 'Talk',
        tag: 'agree',
        by: s.id,
        to: v.id,
        title: last(s) + ' and ' + last(v) + ' see eye to eye',
        text:
          'Both of them hold that ' +
          creed[side > 0 ? 'towards' : 'against'] +
          '. ' +
          fresh(c, d, [
            'They said so to each other at some length.',
            'It is a great comfort to find one other sensible person.',
            'They went on agreeing until somebody asked them to stop.',
            'By the end they had both gone further than they meant to.',
          ]),
        lines: [
          { id: s.id, text: first },
          { id: v.id, text: second },
        ],
        weight: 1,
      })
      sway(c, s, v, { bond: 4, trust: 1 })
      sway(c, v, s, { bond: 4, trust: 1 })
      closer(c, s, v, day, 2)
      stir(c, v, day, 'goodTalk', 'talking to ' + last(s), { peer: s.id, event: e.id })
    },
  },
  {
    tag: 'reminisce',
    want(x, v) {
      if (!story(x, v) || heat(x.c, x.s, v) >= 20) return 0
      return (
        10 +
        affinity(x.s, v.id) * 0.25 +
        identityOf(x.s, x.c.seed).facets.Warmth * 0.25 +
        l(x, 'Fancy') * 0.1 -
        l(x, 'Suspicion') * 0.15
      )
    },
    act(x, v) {
      const { c, s, day, m } = x
      const d = roll(x, v, 0x44)
      const topic = story(x, v)!
      ;(m.past.told[topic] ??= []).push(v.id)
      const t = turnings[m.past.turning]
      const kin = d.pick(m.past.kin)
      const e = record(c, {
        day,
        kind: 'Talk',
        tag: 'reminisce',
        by: s.id,
        to: v.id,
        title:
          topic === 'turning'
            ? last(s) + ' tells ' + last(v) + ' about ' + lower(t.title)
            : last(s) + ' shows ' + last(v) + ' a photograph',
        text:
          topic === 'turning'
            ? t.text
            : 'It was of ' +
              relation(kin) +
              '. ' +
              last(v) +
              ' asked ' +
              fresh(c, d, [
                'whether ' + she(kin) + ' knew where he was.',
                'when he had last written.',
                'who was holding the camera.',
                'what had become of the dog.',
                'if he could borrow it, and then thought better of it.',
              ]),
        lines:
          topic === 'turning'
            ? [{ id: s.id, text: t.tale }]
            : [
                {
                  id: s.id,
                  text: fresh(c, d, [
                    kin.gone
                      ? 'That was the last summer. I didn’t know it was the last summer.'
                      : 'I’ve told ' + (she(kin) === 'she' ? 'her' : 'him') + ' I drive a lorry.',
                    'It’s a terrible likeness. I wouldn’t swap it for a car.',
                    'You’d like each other. That’s what worries me.',
                    'That’s my thumb. I’m told it’s my best side.',
                    'We’d been arguing for an hour. You’d never know, would you?',
                    'I look at the wallpaper mostly. I know every bird on it.',
                    'There’s one of me as well, on the wall at home. I’m much taller in it.',
                  ]),
                },
              ],
        weight: 1,
      })
      sway(c, v, s, { bond: 5, trust: 2 })
      sway(c, s, v, { bond: 4 })
      closer(c, s, v, day, 2)
      stir(c, v, day, 'goodTalk', 'to be told about it by ' + last(s), { peer: s.id, event: e.id })
    },
  },
  {
    tag: 'confide',
    want(x, v) {
      const { c, s, m, y } = x
      const kind = m.past.secret
      if (!kind || y.secrets[s.id]?.open != null || inOn(c, s.id, v.id)) return 0
      if (affinity(s, v.id) < 40 || reputation(s, v.id) < 55) return 0
      if (since(x, 'confide', 5)) return 0
      const weightOnHim = Math.max(
        0,
        ...[...m.recent, ...m.lasting].filter((f) => tone(f.emotion) < -0.5).map((f) => f.force),
      )
      return (
        affinity(s, v.id) * 0.4 +
        (reputation(s, v.id) - 50) * 0.4 +
        weightOnHim * 0.25 -
        l(x, 'Suspicion') * 0.25 -
        l(x, 'Guile') * 0.1 -
        secrets[kind].gravity * 5
      )
    },
    act: (x, v) => confide(x, v, false),
  },
  {
    tag: 'blab',
    want(x, v) {
      const owner = loose(x, v)
      if (!owner) return 0
      return (
        l(x, 'Nosiness') * 0.3 +
        l(x, 'Guile') * 0.2 +
        l(x, 'Thirst') * 0.1 +
        heat(x.c, x.s, owner) * 0.7 +
        affinity(x.s, v.id) * 0.15 -
        affinity(x.s, owner.id) * 0.35 -
        l(x, 'Duty') * 0.3
      )
    },
    act(x, v) {
      const { c, s, day, y } = x
      const owner = loose(x, v)!
      const known = learn(c, owner, v, s)
      const e = record(c, {
        day,
        kind: 'Secret',
        tag: 'blab',
        by: s.id,
        to: v.id,
        also: [owner.id],
        title: last(s) + ' talks about ' + last(owner),
        text: last(s) + ' told ' + last(v) + ' something he had promised to keep to himself.',
        weight: 2,
        hidden: true,
        because: lately(c, day, 60, (q) => q.tag === 'confide' && q.by === owner.id)?.id,
      })
      const { offence } = telling(c, owner, v)
      const frank = identityOf(v, c.seed).facets.Candor
      if (offence >= 12)
        stir(c, v, day, 'appalled', 'over something he heard about ' + last(owner), {
          peer: owner.id,
          event: e.id,
          hush: true,
        })
      // Three in the know is as many as a hut will hold.
      if (offence + frank * 0.3 >= 42) expose(c, owner, { by: v, because: e.id, day })
      else if (known.knows.length >= Math.max(2, Math.ceil((c.team.length - 1) * 0.6)))
        expose(c, owner, { because: e.id, day })
      if (y.secrets[owner.id].open != null) delete e.hidden
    },
  },
  {
    tag: 'snoop',
    want(x, v) {
      if (
        lately(x.c, x.day, 16, (e) => e.tag === 'snoop' && e.by === x.s.id) ||
        since(x, 'snoop', 4) ||
        l(x, 'Nosiness') < 60
      )
        return 0
      const secret = mindOf(x.c, v).past.secret && !inOn(x.c, v.id, x.s.id)
      const taker = x.y.thefts.some((t) => !t.solved && t.thief === v.id && x.day - t.day <= 10)
      if (!secret && !taker) return 0
      return (
        l(x, 'Nosiness') * 0.7 +
        l(x, 'Suspicion') * 0.15 -
        l(x, 'Duty') * 0.25 -
        affinity(x.s, v.id) * 0.1 -
        8
      )
    },
    act(x, v) {
      const { c, s, day, y } = x
      const d = roll(x, v, 0x55)
      const his = mindOf(c, v)
      const noticed = d.rng() * 100 < his.leans.Tidiness * 0.55 + his.leans.Suspicion * 0.2
      const t = y.thefts.find((t) => !t.solved && t.thief === v.id && day - t.day <= 10)
      const found = d.rng() < 0.55
      const e = record(c, {
        day,
        kind: 'Secret',
        tag: 'snoop',
        by: s.id,
        to: v.id,
        title: noticed ? last(v) + ' finds his things moved' : last(s) + ' goes through a locker',
        text: noticed
          ? fresh(c, d, [
              'The letters were back in the wrong order. ' +
                last(v) +
                ' knew who by the smell of the tobacco.',
              last(v) + ' keeps a hair across the lid. He learnt that somewhere. It was on the floor.',
              last(v) +
                ' came back for his gloves. ' +
                last(s) +
                ' said he had been looking for matches. He does not smoke.',
            ])
          : 'Nobody saw him.',
        weight: noticed ? 2 : 1,
        ...(noticed ? {} : { hidden: true as const }),
      })
      if (noticed) {
        slight(c, v, s.id, day, 'Friction', 18, 'Orna')
        sway(c, v, s, { trust: -9, tension: 8 })
        stir(c, v, day, 'insulted', 'to find ' + last(s) + ' had been through his things', {
          peer: s.id,
          event: e.id,
        })
      }
      if (!found) return
      if (t && s.id !== t.victim) witness(x, t, s, d)
      else if (t) {
        t.suspect = v.id
        t.sure = true
      } else if (his.past.secret) learn(c, v, s, s)
    },
  },
  {
    tag: 'accuse',
    want(x, v) {
      const t = x.y.thefts.find((t) => t.victim === x.s.id && !t.solved && t.accused == null)
      if (!t || x.day <= t.day || x.day - t.day > 8) return 0
      const mark = suspect(x, t)
      return mark === v ? 42 + l(x, 'Temper') * 0.25 + (t.sure ? 25 : 0) : 0
    },
    act(x, v) {
      accuse(
        x,
        v,
        x.y.thefts.find((t) => t.victim === x.s.id && !t.solved && t.accused == null)!,
      )
    },
  },
  {
    tag: 'fight',
    want(x, v) {
      const h = heat(x.c, x.s, v)
      if (h < 34 || x.s.days || v.days || x.s.fitness < 35 || v.fitness < 25) return 0
      if (since(x, 'fight', 4) || !quiet(x, v, 'fight', 10)) return 0
      return (
        h * 0.55 +
        l(x, 'Temper') * 0.42 +
        l(x, 'Thirst') * 0.1 -
        l(x, 'Duty') * 0.26 -
        (rating(v, 'Stamina') - rating(x.s, 'Stamina')) * 1.2 -
        10
      )
    },
    act: (x, v) => void strike(x, v, cause(x.c, x.day, x.s, v)),
  },
  {
    tag: 'spoil',
    want(x, v) {
      if (heat(x.c, x.s, v) < 45 || l(x, 'Spite') < 60) return 0
      const w = displayed(x.y, v)
      return w ? heat(x.c, x.s, v) * 0.45 + l(x, 'Spite') * 0.35 - l(x, 'Tenderness') * 0.3 - 6 : 0
    },
    act(x, v) {
      const { c, s, day, y } = x
      const w = displayed(y, v)!
      w.fate = { is: 'Broken', day, to: s.id }
      const e = record(c, {
        day,
        kind: 'Trouble',
        tag: 'spoil',
        by: s.id,
        to: v.id,
        title: last(s) + ' destroys “' + w.name + '”',
        text:
          'It had taken ' +
          last(v) +
          ' days to make. ' +
          last(s) +
          ' put it in the stove and then stood with his back to the stove, waiting for somebody to say something.',
        lines: [{ id: v.id, text: 'You could have just hit me.' }],
        because: cause(c, day, s, v, 40),
        weight: 3,
        work: w.id,
      })
      stir(c, v, day, 'ruined', 'when ' + last(s) + ' burned his work', { peer: s.id, event: e.id })
      slight(c, v, s.id, day, 'Broke his work', 48, 'Orna')
      sway(c, v, s, { trust: -20, tension: 22 })
      for (const p of x.near)
        if (p !== v) sway(c, p, s, { trust: -6, tension: w.people.includes(p.id) ? 10 : 3 })
    },
  },
  {
    tag: 'prank',
    want(x, v) {
      if (v.days || since(x, 'prank', 3) || since(x, 'cruel', 3)) return 0
      const last = provocation(x, v)
      if (!last && l(x, 'Mischief') < 58) return 0
      return (
        l(x, 'Mischief') * 0.5 +
        l(x, 'Daring') * 0.1 +
        (last ? 26 : 0) +
        heat(x.c, x.s, v) * 0.15 -
        l(x, 'Duty') * 0.18 -
        12
      )
    },
    act(x, v) {
      const { c, s, day, m } = x
      const d = roll(x, v, 0x66)
      const his = mind(c, v)
      const earlier = provocation(x, v)
      let round = 1
      for (let e = earlier; e && round < 5; e = find(c, e.because)) if (e.tag === 'prank') round++
      const cruel = heat(c, s, v) >= 18 && m.leans.Tenderness < 55 && d.rng() * 100 < m.leans.Spite
      const fear = his.past.fear
      const jokes = [
        'filled ' + last(v) + '’s boots with porridge',
        'put ' + last(v) + ' down for a haircut every morning that week',
        'cut an inch a day off ' + last(v) + '’s bootlaces',
        'sold ' + last(v) + '’s bed to the postman',
        'posted ' + last(v) + ' a parcel with his own hat in it',
        'answered every question ' + last(v) + ' asked that day with another question',
        'sewed up the sleeves of ' + last(v) + '’s good shirt',
        'told the cook that it was ' + last(v) + '’s birthday, twice in one week',
        'turned ' + last(v) + '’s bunk to face the wall while he was in it',
        'swapped ' + last(v) + '’s salt for sugar and then recommended the eggs',
        'wrote ' + last(v) + ' a love letter from the quartermaster',
        'balanced a bucket over the washroom door',
        'taught the camp dog to answer to ' + last(v),
      ]
      const e = record(c, {
        day,
        kind: 'Prank',
        tag: cruel ? 'cruel' : 'prank',
        by: s.id,
        to: v.id,
        title: cruel ? last(s) + ' goes too far' : last(s) + ' gets ' + last(v),
        text: cruel
          ? 'He knows that ' +
            last(v) +
            ' cannot bear ' +
            fear +
            '. He arranged some. It was meant to be a joke, he said, when nobody laughed.'
          : last(s) +
            ' ' +
            fresh(c, d, jokes) +
            '.' +
            (earlier ? ' It was only fair, after the last time.' : ''),
        because: earlier?.id ?? (cruel ? cause(c, day, s, v) : undefined),
        weight: cruel ? 2 : round >= 3 ? 2 : 1,
      })
      stir(c, s, day, 'pranking', 'about what he did to ' + last(v), { peer: v.id, event: e.id })
      const f = stir(
        c,
        v,
        day,
        cruel ? 'cruelly' : 'pranked',
        cruel ? 'at what ' + last(s) + ' did to him in the dark' : 'when ' + last(s) + ' caught him out',
        { peer: s.id, event: e.id },
      )
      if (tone(f.emotion) > 0) {
        closer(c, s, v, day)
        sway(c, v, s, { bond: 4 })
        sway(c, s, v, { bond: 4 })
        if (round >= 3) {
          e.text += ' That makes ' + round + ' in a row. They have started to look forward to it.'
          sway(c, v, s, { bond: 5, trust: 3 })
          sway(c, s, v, { bond: 5, trust: 3 })
        } else
          e.text +=
            ' ' +
            last(v) +
            fresh(c, d, [
              ' laughed until he had to hold on to the door.',
              ' said it was very good, and is plainly planning something.',
              ' has been telling the story himself.',
            ])
      } else {
        slight(c, v, s.id, day, 'Made a fool of him', cruel ? 34 : 14, 'Orna')
        sway(c, v, s, { tension: cruel ? 14 : 6, trust: cruel ? -8 : -1 })
        if (!cruel)
          e.text +=
            ' ' +
            last(v) +
            fresh(c, d, [
              ' did not see the funny side.',
              ' said nothing at all, all through supper.',
              ' asked whether he was finished.',
            ])
      }
    },
  },
  {
    tag: 'name',
    want(x, v) {
      if (mindOf(x.c, v).nickname || since(x, 'name', 6)) return 0
      const joined = x.c.files[v.id].joined ?? 1
      if (x.day - joined < 4) return 0
      const story = notable(x, v)
      return (
        l(x, 'Mischief') * 0.35 +
        l(x, 'Fancy') * 0.12 +
        affinity(x.s, v.id) * 0.15 +
        (story ? 14 : 0) -
        12
      )
    },
    act(x, v) {
      const { c, s, day } = x
      const d = roll(x, v, 0x77)
      const his = mind(c, v)
      const used = new Set(c.team.map((p) => mindOf(c, p).nickname?.name))
      const e = notable(x, v)
      const source = e && nameFrom[e.work != null ? 'work' : e.tag]?.[e.by === v.id ? 0 : 1]
      const [habit, plain] = quirks[his.past.quirk]
      const name = source?.find((n) => !used.has(n)) ?? plain
      if (used.has(name)) return
      const earned = name !== plain
      const why = earned ? e!.title : habit
      const row = record(c, {
        day,
        kind: 'Name',
        tag: 'name',
        by: s.id,
        to: v.id,
        title: last(v) + ' becomes “' + name + '”',
        text:
          last(s) +
          ' said it once at supper and by breakfast it had stuck. ' +
          (earned
            ? 'Everybody knew what it was about.'
            : 'It is because of something he does. ' + habit),
        because: earned ? e!.id : undefined,
        weight: 2,
      })
      his.nickname = { name, by: s.id, day, why, ...(earned ? { from: e!.id } : {}) }
      const f = stir(c, v, day, 'named', 'to be called “' + name + '”', { peer: s.id, event: row.id })
      row.text +=
        tone(f.emotion) > 0
          ? fresh(c, d, [' He pretended not to like it.', ' He has started answering to it.'])
          : ' He has asked them to stop, which settles it.'
      sway(c, v, s, tone(f.emotion) > 0 ? { bond: 3 } : { tension: 4 })
    },
  },
  {
    tag: 'apology',
    want(x, v) {
      const wrong = wronged(x, v)
      if (!wrong) return 0
      const guilt = x.m.recent.find((f) => f.peer === v.id && f.emotion === 'Guilt')?.force ?? 0
      return (
        10 +
        guilt * 0.5 +
        l(x, 'Duty') * 0.22 +
        l(x, 'Tenderness') * 0.25 +
        affinity(x.s, v.id) * 0.25 -
        l(x, 'Stubbornness') * 0.35
      )
    },
    act(x, v) {
      const { c, s, day } = x
      const wrong = wronged(x, v)!
      const d = roll(x, v, 0x88)
      const his = mindOf(c, v)
      const yes =
        d.rng() * 45 + affinity(v, s.id) * 0.35 + his.leans.Tenderness * 0.25 >
        his.leans.Spite * 0.55 + 12
      const e = record(c, {
        day,
        kind: 'Peace',
        tag: 'apology',
        by: s.id,
        to: v.id,
        title: yes ? last(s) + ' makes it up with ' + last(v) : last(v) + ' will not hear it',
        text: yes
          ? fresh(c, d, [
              last(s) + ' had practised it. He forgot most of it and said the rest twice.',
              last(s) + ' came to find him, which was the hard part.',
            ])
          : last(s) +
            ' said he was sorry. ' +
            last(v) +
            ' let him finish and then went on lacing his boots.',
        lines: yes
          ? [
              {
                id: s.id,
                text: fresh(c, d, [
                  'I was wrong. I wanted to say it before I thought of a reason not to.',
                  'I’ve been a fool about this. You can say so if you like.',
                ]),
              },
              {
                id: v.id,
                text: fresh(c, d, [
                  'All right. Sit down, you’re making the place look untidy.',
                  'I’d been working up to forgiving you anyway. You’ve spoiled it.',
                ]),
              },
            ]
          : [
              {
                id: v.id,
                text: fresh(c, d, [
                  'You feel better now? Good. One of us should.',
                  'I heard you. Ask me again when I’ve stopped counting.',
                ]),
              },
            ],
        because: wrong.id,
        weight: 2,
      })
      if (yes) {
        makePeace(c, v, s.id, day, 40, 'He said he was sorry')
        makePeace(c, s, v.id, day, 26, 'Got it off his chest')
        sway(c, v, s, { tension: -18, trust: 4, bond: 3 })
        sway(c, s, v, { tension: -12, bond: 3 })
        stir(c, s, day, 'forgiven', 'when ' + last(v) + ' forgave him', { peer: v.id, event: e.id })
        stir(c, v, day, 'forgave', 'to have it over with', { peer: s.id, event: e.id })
      } else stir(c, s, day, 'rebuffed', 'when his apology was turned down', { peer: v.id, event: e.id })
    },
  },
  {
    tag: 'peace',
    want(x, v) {
      const other = parted(x, v)
      if (!other || since(x, 'peace', 4)) return 0
      return (
        l(x, 'Duty') * 0.2 +
        trait(x.s, 'Cooperation') * 0.25 +
        l(x, 'Tenderness') * 0.2 +
        rating(x.s, 'Leadership') * 0.8 +
        affinity(x.s, v.id) * 0.12 -
        18
      )
    },
    act(x, v) {
      const { c, s, day } = x
      const w = parted(x, v)!
      const d = roll(x, v, 0x99)
      const reach = (p: Soldier) =>
        (reputation(p, s.id) - 45) * 0.5 +
        affinity(p, s.id) * 0.3 +
        rating(s, 'Leadership') +
        d.rng() * 25 -
        mindOf(c, p).leans.Spite * 0.3
      const works = Math.min(reach(v), reach(w)) > 12
      const e = record(c, {
        day,
        kind: 'Peace',
        tag: works ? 'peace' : 'nopeace',
        by: s.id,
        to: v.id,
        also: [w.id],
        title: works
          ? last(s) + ' settles it between ' + last(v) + ' and ' + last(w)
          : last(s) + ' cannot settle it',
        text: works
          ? fresh(c, d, [
              'He told each of them the other had asked after him. It was not true. It worked.',
              'He put them both on washing up and took away the only towel.',
              'He locked the stores with the two of them inside and went for a walk.',
            ])
          : last(v) + ' and ' + last(w) + ' were each very reasonable about it, separately.',
        because: cause(c, day, v, w, 40),
        weight: 2,
      })
      sway(c, v, s, { trust: works ? 4 : 1 })
      sway(c, w, s, { trust: works ? 4 : 1 })
      if (!works) return
      for (const [p, q] of [
        [v, w],
        [w, v],
      ]) {
        makePeace(c, p, q.id, day, 36, 'Talked round by ' + last(s))
        sway(c, p, q, { tension: -16 })
        stir(c, p, day, 'forgave', 'to be on speaking terms with ' + last(q), {
          peer: q.id,
          event: e.id,
        })
      }
    },
  },
  {
    tag: 'repay',
    want(x, v) {
      const [debt] = owed(x.y, x.s.id, v.id)
      if (!debt || x.m.purse < debt.amount) return 0
      return 16 + l(x, 'Duty') * 0.5 + (x.day - debt.day) * 1.5 - l(x, 'Greed') * 0.25
    },
    act(x, v) {
      const [debt] = owed(x.y, x.s.id, v.id)
      settleDebt(x, v, debt.amount, debt.event)
      x.y.debts.splice(x.y.debts.indexOf(debt), 1)
    },
  },
  {
    tag: 'dun',
    want(x, v) {
      const [debt] = owed(x.y, v.id, x.s.id)
      if (!debt || x.day - debt.day < 5 || (debt.asked != null && x.day - debt.asked < 4)) return 0
      return (
        8 +
        l(x, 'Greed') * 0.4 +
        (x.day - debt.day) * 1.6 -
        l(x, 'Generosity') * 0.3 -
        affinity(x.s, v.id) * 0.1
      )
    },
    act(x, v) {
      const { c, s, day, y } = x
      const [debt] = owed(y, v.id, s.id)
      const his = mind(c, v)
      const d = roll(x, v, 0xaa)
      if (his.purse >= debt.amount && his.leans.Duty + 20 > his.leans.Greed) {
        settleDebt({ ...x, s: v, m: his }, s, debt.amount, debt.event)
        y.debts.splice(y.debts.indexOf(debt), 1)
        return
      }
      const again = debt.asked != null
      debt.asked = day
      const e = record(c, {
        day,
        kind: 'Trouble',
        tag: 'default',
        by: v.id,
        to: s.id,
        title: again ? last(v) + ' still has not paid' : last(s) + ' asks for his money',
        text:
          dollars(debt.amount) +
          '. ' +
          (again
            ? last(v) + ' has begun taking his meals late.'
            : last(v) +
              fresh(c, d, [
                ' said Friday.',
                ' patted his pockets as if it might be in there.',
                ' said he had been meaning to bring it up.',
              ])),
        lines: [
          {
            id: v.id,
            text: fresh(c, d, [
              'You’ll have it. When have I ever not?',
              'It’s not that I haven’t got it. It’s that I haven’t got it here.',
            ]),
          },
        ],
        because: debt.event,
        weight: again ? 2 : 1,
        amount: debt.amount,
      })
      slight(c, s, v.id, day, 'Unpaid debt', again ? 26 : 12, 'Orna')
      sway(c, s, v, { trust: again ? -8 : -3, tension: again ? 9 : 3 })
      stir(c, v, day, 'badNews', 'about the ' + dollars(debt.amount) + ' he owes ' + last(s), {
        peer: s.id,
        event: e.id,
      })
    },
  },
  {
    tag: 'bail',
    want(x, v) {
      const debt = owed(x.y, v.id).find((d) => d.to !== x.s.id && by(x.c, d.to))
      if (!debt || x.m.purse < debt.amount + 10 || affinity(x.s, v.id) < 40) return 0
      return l(x, 'Generosity') * 0.55 + affinity(x.s, v.id) * 0.3 - l(x, 'Greed') * 0.3 - 14
    },
    act(x, v) {
      const { c, s, day, y, m } = x
      const debt = owed(y, v.id).find((d) => d.to !== s.id && by(c, d.to))!
      m.purse -= debt.amount
      const creditor = by(c, debt.to)!
      mind(c, creditor).purse += debt.amount
      y.debts.splice(y.debts.indexOf(debt), 1)
      const e = record(c, {
        day,
        kind: 'Trouble',
        tag: 'bail',
        by: s.id,
        to: v.id,
        also: [creditor.id],
        title: last(s) + ' pays what ' + last(v) + ' owes',
        text:
          dollars(debt.amount) +
          ' to ' +
          last(creditor) +
          ', with no conditions. He only asked that ' +
          last(v) +
          ' should not find out, and of course he did.',
        because: debt.event,
        weight: 2,
        amount: debt.amount,
      })
      makePeace(c, creditor, v.id, day, 40, 'The money was paid')
      sway(c, v, s, { bond: 10, trust: 6 })
      stir(c, v, day, 'helped', 'that ' + last(s) + ' had paid for him', { peer: s.id, event: e.id })
    },
  },
  {
    tag: 'borrow',
    want(x, v) {
      const need = want(x)
      if (!need || need.trouble!.asked) return 0
      const best = x.near.reduce((a, b) => (lender(x, b) > lender(x, a) ? b : a))
      if (best !== v) return 0
      return 52 - l(x, 'Stubbornness') * 0.2 + need.trouble!.need * 0.08
    },
    act(x, v) {
      const { c, s, day, y, m } = x
      const kin = want(x)!
      const t = kin.trouble!
      const his = mind(c, v)
      const d = roll(x, v, 0xbb)
      const amount = Math.ceil((t.need - m.purse) / 5) * 5
      const willing =
        his.leans.Generosity * 0.5 + affinity(v, s.id) * 0.5 - his.leans.Greed * 0.35 + d.rng() * 20 > 26
      const lend = willing && his.purse >= amount
      t.asked = true
      const source = lately(c, day, 20, (e) => e.tag === 'home' && e.by === s.id)?.id
      const e = record(c, {
        day,
        kind: 'Trouble',
        tag: lend ? 'lend' : 'refused',
        by: lend ? s.id : v.id,
        to: lend ? v.id : s.id,
        title: lend ? last(v) + ' lends ' + last(s) + ' ' + dollars(amount) : last(v) + ' will not lend',
        text:
          last(s) +
          ' needed it for ' +
          relation(kin) +
          '. ' +
          (lend
            ? last(v) + ' went and got the tin and turned it over on the blanket.'
            : willing
              ? last(v) + ' would have, and showed him the empty tin.'
              : last(v) +
                ' said he had a rule about lending, and seemed to have thought of it just then.'),
        lines: [
          {
            id: s.id,
            text: fresh(c, d, [
              'I wouldn’t ask. You know I wouldn’t ask.',
              'It’s ' + dollars(amount) + '. I’ll sign anything you like.',
            ]),
          },
          {
            id: v.id,
            text: lend
              ? fresh(c, d, [
                  'Put your pen away. Just write and tell me how ' + she(kin) + ' is.',
                  'Take it before I start doing sums.',
                ])
              : fresh(c, d, [
                  'If I do it for you I’ll have a queue.',
                  'I’m sorry. I am. It’s all gone home already.',
                ]),
          },
        ],
        because: source,
        weight: 2,
        amount,
      })
      if (lend) {
        his.purse -= amount
        m.purse += amount
        y.debts.push({ from: s.id, to: v.id, amount, day, event: e.id })
        sway(c, s, v, { bond: 9, trust: 5 })
        closer(c, s, v, day, 2)
        stir(c, s, day, 'helped', 'to be lent the money by ' + last(v), { peer: v.id, event: e.id })
      } else {
        if (!willing) {
          sway(c, s, v, { trust: -4, tension: 5 })
          slight(c, s, v.id, day, 'Friction', 13, 'Orna')
        }
        stir(c, s, day, 'refused', 'to be turned down by ' + last(v), { peer: v.id, event: e.id })
        raise(c, 'home', e, s)
      }
    },
  },
  {
    tag: 'cards',
    alone: true,
    want(x) {
      if (x.y.banned != null && x.y.banned > x.day) return 0
      if (since(x, 'cards', 7) || since(x, 'cheat', 6) || x.near.length < 2) return 0
      const likes = identityOf(x.s, x.c.seed).likes.includes('cards')
      return l(x, 'Thirst') * 0.2 + l(x, 'Daring') * 0.25 + l(x, 'Greed') * 0.18 + (likes ? 24 : 0) - 10
    },
    act: cardSchool,
  },
  {
    tag: 'theft',
    alone: true,
    want(x) {
      if (x.c.team.length < 4 || since(x, 'theft', 16)) return 0
      const mark = prey(x)
      if (!mark) return 0
      const debts = owed(x.y, x.s.id).reduce((n, d) => n + d.amount, 0)
      const kin = want(x)
      const need = Math.max(0, debts + (kin?.trouble?.asked ? kin.trouble.need : 0) - x.m.purse)
      const conscience =
        l(x, 'Duty') * 0.45 +
        l(x, 'Tenderness') * 0.15 +
        Math.max(0, x.m.holds.God) * 0.4 +
        Math.max(0, x.m.holds.Comrades) * 0.4
      return (
        l(x, 'Greed') * 0.45 +
        l(x, 'Guile') * 0.28 +
        l(x, 'Envy') * 0.12 +
        Math.min(42, need * 0.45) +
        heat(x.c, x.s, mark) * 0.2 -
        conscience
      )
    },
    act: steal,
  },
  {
    tag: 'own',
    alone: true,
    want(x) {
      const t = x.y.thefts.find((t) => t.thief === x.s.id && !t.solved && x.day - t.day >= 2)
      if (!t) return 0
      const guilt = Math.max(
        0,
        ...[...x.m.recent, ...x.m.lasting]
          .filter((f) => f.hush && f.emotion === 'Guilt')
          .map((f) => f.force),
      )
      const blamed = t.suspect != null && t.suspect !== x.s.id ? by(x.c, t.suspect) : undefined
      return (
        guilt * 0.55 +
        l(x, 'Duty') * 0.25 +
        Math.max(0, x.m.holds.God) * 0.4 +
        (blamed && t.accused != null ? 10 + affinity(x.s, blamed.id) * 0.3 : 0) -
        l(x, 'Guile') * 0.35 -
        8
      )
    },
    act: ownUp,
  },
  {
    tag: 'drunk',
    alone: true,
    want(x) {
      if (x.s.days || lately(x.c, x.day, 11, (e) => e.tag === 'drunk' && e.by === x.s.id)) return 0
      const low = troubled(x.m, x.day, 4)
      return l(x, 'Thirst') * 0.55 + (low?.force ?? 0) * 0.3 - l(x, 'Duty') * 0.18 - 14
    },
    act: drink,
  },
  {
    tag: 'begin',
    alone: true,
    want(x) {
      if (x.m.making || x.s.days || !spark(x)) return 0
      if (x.y.works.some((w) => w.by === x.s.id && x.day - w.day < 30) || since(x, 'work', 3)) return 0
      return l(x, 'Fancy') * 0.5 + spark(x)!.force * 0.35 + rating(x.s, 'Coordination') * 0.4 - 18
    },
    act: begin,
  },
]

// ——— What the rules above need to know ———

function dispute(c: Company, s: Soldier, v: Soldier) {
  const a = mindOf(c, s).holds,
    b = mindOf(c, v).holds
  return beliefNames
    .filter((k) => a[k] * b[k] < 0 && Math.min(Math.abs(a[k]), Math.abs(b[k])) >= 12)
    .map((belief) => ({ belief, gap: Math.abs(a[belief] - b[belief]) }))
    .sort((p, q) => q.gap - p.gap)[0]
}
function accord(c: Company, s: Soldier, v: Soldier): Belief | undefined {
  const a = mindOf(c, s).holds,
    b = mindOf(c, v).holds
  return beliefNames
    .filter((k) => a[k] * b[k] > 0 && Math.min(Math.abs(a[k]), Math.abs(b[k])) >= firm - 4)
    .sort(
      (p, q) => Math.min(Math.abs(a[q]), Math.abs(b[q])) - Math.min(Math.abs(a[p]), Math.abs(b[p])),
    )[0]
}
function story(x: Moment, v: Soldier) {
  const { told } = x.m.past
  if (!told.home?.includes(v.id) && x.m.past.kin.length) return 'home' as const
  if (!told.turning?.includes(v.id) && affinity(x.s, v.id) >= 20) return 'turning' as const
}
// Somebody else’s secret that he knows and this man does not.
function loose(x: Moment, v: Soldier) {
  return x.c.team.find(
    (o) =>
      o !== x.s &&
      o !== v &&
      x.y.secrets[o.id]?.open == null &&
      inOn(x.c, o.id, x.s.id) &&
      !inOn(x.c, o.id, v.id),
  )
}
const displayed = (y: Yard, v: Soldier): Work | undefined =>
  y.works.findLast((w) => w.by === v.id && (w.fate.is === 'Mess' || w.fate.is === 'Kept'))
const provocation = (x: Moment, v: Soldier) =>
  lately(
    x.c,
    x.day,
    9,
    (e) => (e.tag === 'prank' || e.tag === 'cruel') && e.by === v.id && e.to === x.s.id,
  )
const notable = (x: Moment, v: Soldier) =>
  lately(
    x.c,
    x.day,
    14,
    (e) => !e.hidden && (e.by === v.id || e.to === v.id) && (e.work != null || e.tag in nameFrom),
  )
// Something he did to this man and has not yet answered for.
function wronged(x: Moment, v: Soldier) {
  const wrong = lately(
    x.c,
    x.day,
    16,
    (e) =>
      !e.hidden &&
      ((e.by === x.s.id && e.to === v.id && ['fight', 'cruel', 'shotOwn', 'spoil'].includes(e.tag)) ||
        (pair(e, x.s.id, v.id) && e.tag === 'insult') ||
        (e.tag === 'accuse' &&
          e.by === x.s.id &&
          e.to === v.id &&
          x.y.thefts.some((t) => t.accused === e.id && t.solved && t.thief !== v.id))),
  )
  if (!wrong || wrong.day === x.day) return
  if (
    lately(
      x.c,
      x.day,
      16,
      (e) => e.tag === 'apology' && e.by === x.s.id && e.to === v.id && e.day >= wrong.day,
    )
  )
    return
  return wrong
}
function parted(x: Moment, v: Soldier) {
  if (affinity(x.s, v.id) < 25 || heat(x.c, x.s, v) >= 20) return
  return x.near.find(
    (w) =>
      w !== v &&
      affinity(x.s, w.id) >= 25 &&
      heat(x.c, x.s, w) < 20 &&
      Math.max(heat(x.c, v, w), heat(x.c, w, v)) >= 28,
  )
}
const want = (x: Moment) =>
  x.m.past.kin.find((k) => k.trouble && k.trouble.need > x.m.purse && !k.trouble.helped)
const lender = (x: Moment, v: Soldier) =>
  affinity(x.s, v.id) + mindOf(x.c, v).leans.Generosity * 0.3 - heat(x.c, x.s, v)
const prey = (x: Moment) =>
  x.near
    .filter((v) => mindOf(x.c, v).purse >= 30 && affinity(x.s, v.id) < 55)
    .map((v) => ({
      v,
      n: mindOf(x.c, v).purse * 0.2 + heat(x.c, x.s, v) * 0.5 - affinity(x.s, v.id) * 0.6,
    }))
    .sort((a, b) => b.n - a.n || a.v.id - b.v.id)[0]?.v
function spark(x: Moment): Feeling | undefined {
  return [...x.m.recent, ...x.m.lasting]
    .filter(
      (f) =>
        worthMaking(f) &&
        x.day - f.day >= 1 &&
        (f.event == null || x.y.works.filter((w) => w.subject === f.event).length < 2) &&
        !x.y.works.some((w) => w.by === x.s.id && w.subject === f.event),
    )
    .sort((a, b) => b.force - a.force)[0]
}

// He has no proof, only a face he keeps coming back to: the man he likes
// least, the newest, the one who owes money, the one with a record.
function suspect(x: Moment, t: Theft) {
  if (t.sure && t.suspect != null) return x.near.find((v) => v.id === t.suspect)
  const { c, s, y } = x
  const d = dealer(c.seed ^ 0x7e, t.day, t.event)
  const list = c.team
    .filter((v) => v !== s)
    .map((v) => {
      const record =
        mindOf(c, v).past.secret === 'Prison' && (y.secrets[v.id]?.open != null || inOn(c, v.id, s.id))
      const n =
        heat(c, s, v) * 0.7 +
        (record ? 38 : 0) +
        (owed(y, v.id).length ? 14 : 0) +
        (t.day - (c.files[v.id].joined ?? 1) < 14 ? 12 : 0) +
        (50 - reputation(s, v.id)) * 0.5 -
        affinity(s, v.id) * 0.5 +
        (v.id === t.thief ? 9 : 0) +
        d.rng() * 22
      return { v, n }
    })
    .sort((a, b) => b.n - a.n || a.v.id - b.v.id)
  if (!list.length || list[0].n < 34 - l(x, 'Suspicion') * 0.3) return
  return x.near.find((v) => v === list[0].v)
}
function witness(x: Moment, t: Theft, who: Soldier, d: ReturnType<typeof dealer>) {
  const { c, day } = x
  const thief = by(c, t.thief),
    victim = by(c, t.victim)
  if (!thief || !victim || who === victim) return
  const m = mindOf(c, who)
  const speaks =
    m.leans.Duty * 0.4 +
      m.holds.Truth * 0.5 +
      affinity(who, victim.id) * 0.4 -
      affinity(who, thief.id) * 0.6 +
      heat(c, who, thief) * 0.4 +
      d.rng() * 16 >
    24
  if (speaks) {
    t.suspect = thief.id
    t.sure = true
  }
  record(c, {
    day,
    kind: 'Trouble',
    tag: speaks ? 'witness' : 'silence',
    by: who.id,
    to: speaks ? victim.id : thief.id,
    title: speaks ? last(who) + ' has a word with ' + last(victim) : 'Somebody saw',
    text: speaks
      ? 'He had seen who was at the locker. He thought about it for a while before he said so.'
      : last(who) + ' knows who took the money and has decided it is none of his business.',
    because: t.event,
    weight: 2,
    ...(speaks ? {} : { hidden: true as const }),
  })
}
function steal(x: Moment) {
  const { c, s, day, y, m } = x
  const v = prey(x)!
  const his = mind(c, v)
  const d = roll(x, v, 0xcc)
  const amount = Math.max(10, Math.round((his.purse * (0.4 + d.rng() * 0.5)) / 5) * 5)
  his.purse -= amount
  m.purse += amount
  const e = record(c, {
    day,
    kind: 'Trouble',
    tag: 'theft',
    by: v.id,
    title: last(v) + '’s money is gone',
    text:
      dollars(amount) +
      ' from ' +
      fresh(c, d, [
        'the tin under his bunk',
        'the lining of his good coat',
        'an envelope addressed to his family',
      ]) +
      '. The lock had not been forced. Everyone was very sorry to hear it, and everyone looked at everyone else.',
    lines: [
      {
        id: v.id,
        text: fresh(c, d, [
          'I’m not going to shout. I’m going to sit here and wait for somebody to go red.',
          'It isn’t a lot. I just didn’t think it was that sort of hut.',
        ]),
      },
    ],
    weight: 3,
    amount,
  })
  const t: Theft = { event: e.id, victim: v.id, thief: s.id, amount, day }
  y.thefts.push(t)
  if (y.thefts.length > 12) y.thefts.shift()
  stir(c, v, day, 'robbed', 'about the money taken from him', { event: e.id })
  stir(c, s, day, 'stole', 'about what he took', { event: e.id, hush: true })
  const eyes = x.near.find(
    (p) => p !== v && d.rng() * 100 < mindOf(c, p).leans.Nosiness * 0.28 - m.leans.Guile * 0.08,
  )
  if (eyes) witness(x, t, eyes, d)
}
function ownUp(x: Moment) {
  const { c, s, day, y, m } = x
  const t = y.thefts.find((t) => t.thief === s.id && !t.solved && day - t.day >= 2)!
  const victim = by(c, t.victim)
  const d = roll(x, victim, 0xdd)
  // Nobody has been blamed yet, and he has it. It can simply be there again.
  if (t.accused == null && m.purse >= t.amount && m.leans.Guile + d.rng() * 40 > 60) {
    m.purse -= t.amount
    if (victim) mind(c, victim).purse += t.amount
    t.solved = day
    const e = record(c, {
      day,
      kind: 'Trouble',
      tag: 'returned',
      by: t.victim,
      title: 'The money comes back',
      text:
        dollars(t.amount) +
        ', to the dollar, in the same tin. Nobody said a word about it, and three men went out of their way not to look surprised.',
      because: t.event,
      weight: 2,
    })
    if (victim) stir(c, victim, day, 'cleared', 'to find his money put back', { event: e.id })
    stir(c, s, day, 'forgiven', 'to have put something right', { event: e.id, hush: true })
    return
  }
  const blamed = t.suspect != null && t.suspect !== s.id ? by(c, t.suspect) : undefined
  const e = record(c, {
    day,
    kind: 'Trouble',
    tag: 'confess',
    by: s.id,
    ...(victim ? { to: victim.id } : {}),
    ...(blamed ? { also: [blamed.id] } : {}),
    title: last(s) + ' owns up',
    text:
      'He waited until everyone was sitting down. It was he who took ' +
      (victim ? last(victim) + '’s' : 'the') +
      ' money.' +
      (blamed && t.accused != null
        ? ' ' +
          last(blamed) +
          ' had been carrying it for him all this time, and got up, and went outside.'
        : ''),
    lines: [
      {
        id: s.id,
        text: fresh(c, d, [
          'I kept waiting for it to get easier to say. It doesn’t. It was me.',
          'You can stop looking at him. Look at me instead.',
        ]),
      },
    ],
    because: t.accused ?? t.event,
    weight: 3,
  })
  caught(c, t, e, day)
  if (blamed && t.accused != null) slight(c, blamed, s.id, day, 'False accusation', 30, 'Orna')
  // Coming forward counts for something, with most of them.
  for (const p of c.team) if (p !== s) sway(c, p, s, { trust: 4 })
}

function confide(x: Moment, v: Soldier, drunk: boolean) {
  const { c, s, day, m } = x
  const { secret, offence } = telling(c, s, v)
  const d = roll(x, v, 0xee)
  learn(c, s, v, s)
  const kindly = offence < 12
  const e = record(c, {
    day,
    kind: 'Secret',
    tag: 'confide',
    by: s.id,
    to: v.id,
    title: last(s) + ' tells ' + last(v) + ' something',
    text:
      (drunk ? 'He had had a good deal to drink. ' : '') +
      'It was about himself, and from before. ' +
      (kindly
        ? last(v) +
          fresh(c, d, [
            ' did not say anything for a while and then put more wood on.',
            ' said that he would have done the same, and may even have meant it.',
          ])
        : last(v) +
          ' said the right things. He has been sitting a little farther down the bench since.'),
    lines: [
      {
        id: v.id,
        text: kindly
          ? fresh(c, d, [
              'It stops here. I’ve a bad memory for that kind of thing.',
              'You’ve carried that a long way. Put it down a minute.',
            ])
          : fresh(c, d, [
              'Right. No. I’m glad you told me.',
              'I don’t know what you want me to say to that.',
            ]),
      },
    ],
    because: foremost(m, day, 4)?.hush ? undefined : foremost(m, day, 4)?.event,
    weight: 2,
  })
  stir(c, s, day, 'unburdened', 'to have told somebody at last', { peer: v.id, event: e.id })
  if (kindly) {
    sway(c, s, v, { bond: 10, trust: 7 })
    sway(c, v, s, { bond: 7, trust: 3 })
    closer(c, s, v, day, 3)
    stir(c, v, day, 'trusted', 'to have been told', { peer: s.id, event: e.id })
    if (m.past.secret && secret.gravity > 1)
      tie(c, s, v.id).strength = Math.min(14, tie(c, s, v.id).strength + 2)
  } else {
    sway(c, v, s, { trust: -9, tension: 4 })
    sway(c, s, v, { bond: 2 })
    stir(c, v, day, 'appalled', 'by what ' + last(s) + ' told him', { peer: s.id, event: e.id })
  }
}
function drink(x: Moment) {
  const { c, s, day, m } = x
  const d = roll(x, undefined, 0xff)
  s.fitness = clamp(s.fitness - 9)
  const low = troubled(m, day, 4)
  const enemy = x.near.find((v) => heat(c, s, v) >= 25)
  const ear = x.near
    .filter((v) => !inOn(c, s.id, v.id))
    .sort((a, b) => affinity(s, b.id) - affinity(s, a.id))[0]
  const loose = d.rng() * 100
  const e = record(c, {
    day,
    kind: 'Talk',
    tag: 'drunk',
    by: s.id,
    title: last(s) + ' gets drunk',
    text: fresh(c, d, [
      'He got hold of a bottle of the local plum brandy and would not say how much it cost.',
      'He said he was only going to have the one. It was a large one, and there were six of it.',
      'By ten o’clock he was explaining himself to the coat rack.',
      'He proposed a toast to each man there, and then to each man who was not.',
      'He was found asleep in the lorry with the wipers going.',
      'He tried to telephone his old school.',
    ]),
    because: low?.hush ? undefined : low?.event,
    weight: 1,
  })
  stir(c, s, day, 'drunk', 'the morning after the plum brandy', { event: e.id })
  if (m.past.secret && ear && c.yard!.secrets[s.id]?.open == null && loose < 26) confide(x, ear, true)
  else if (enemy && loose < 62 && !since(x, 'fight', 4) && !enemy.days) {
    e.text += ' Then he went looking for ' + last(enemy) + '.'
    e.weight = 2
    strike(x, enemy, e.id)
  } else if (loose > 70) {
    e.text += ' He sang. It was better than anyone had expected.'
    for (const v of x.near) sway(c, v, s, { bond: 1, morale: 1 })
  }
}

function cardSchool(x: Moment) {
  const { c, s, day, y } = x
  const d = roll(x, undefined, 0x1a)
  const keen = (v: Soldier) => {
    const m = mindOf(c, v)
    return (
      m.leans.Daring * 0.3 +
      m.leans.Greed * 0.25 +
      m.leans.Thirst * 0.2 +
      (identityOf(v, c.seed).likes.includes('cards') ? 25 : 0) +
      (identityOf(v, c.seed).dislike === 'cards' ? -60 : 0) -
      heat(c, v, s) * 0.5 +
      d.rng() * 14
    )
  }
  const table = [
    s,
    ...x.near
      .filter((v) => !v.days && keen(v) > 26)
      .sort((a, b) => keen(b) - keen(a))
      .slice(0, 3),
  ]
  if (table.length < 2) table.push(x.near[0])
  const skill = (v: Soldier) => mindOf(c, v).leans.Guile * 0.18 + rating(v, 'Awareness') + d.rng() * 40
  const sharp = table.find((v) => {
    const m = mindOf(c, v)
    return m.leans.Guile >= 62 && m.leans.Greed + d.rng() * 40 >= 78
  })
  const ranked = table
    .map((v) => ({ v, n: skill(v) + (v === sharp ? 28 : 0) }))
    .sort((a, b) => b.n - a.n)
    .map((r) => r.v)
  const winner = ranked[0]
  const losers = ranked.slice(1)
  const stake = 5 * (1 + Math.floor(d.rng() * 4))
  const watcher =
    sharp === winner &&
    losers.find((v) => {
      const m = mindOf(c, v)
      return d.rng() * 100 < m.leans.Suspicion * 0.4 + rating(v, 'Awareness') * 1.5
    })
  const base = { day, by: winner.id, also: losers.map((v) => v.id) }
  if (watcher) {
    const e = record(c, {
      ...base,
      to: watcher.id,
      also: losers.filter((v) => v !== watcher).map((v) => v.id),
      kind: 'Cards',
      tag: 'cheat',
      title: last(winner) + ' is caught cheating',
      text:
        last(watcher) +
        ' reached across and turned over ' +
        last(winner) +
        '’s sleeve. There was a queen in it. The game was declared never to have happened, and the money went back round the table.',
      lines: [
        { id: watcher.id, text: 'Hello, darling. What are you doing in there?' },
        {
          id: winner.id,
          text: fresh(c, d, [
            'I was going to give it all back at the end.',
            'You’re only cross because you looked last.',
          ]),
        },
      ],
      weight: 3,
    })
    for (const v of losers) {
      stir(c, v, day, 'cheated', 'to find ' + last(winner) + ' had been cheating', {
        peer: winner.id,
        event: e.id,
      })
      sway(c, v, winner, { trust: -9, tension: 8 })
      if (v === watcher) slight(c, v, winner.id, day, 'Friction', 24, 'Card table')
    }
    stir(c, winner, day, 'exposed', 'to be caught with a queen up his sleeve', { event: e.id })
    raise(c, 'cards', e, winner, watcher)
    return
  }
  let pot = 0,
    credit = 0
  const e = record(c, {
    ...base,
    ...(losers[0] ? { to: losers.at(-1)!.id } : {}),
    also: losers.slice(0, -1).map((v) => v.id),
    kind: 'Cards',
    tag: 'cards',
    title: last(winner) + ' cleans out the card school',
    text: '',
    weight: 1,
  })
  for (const [i, v] of losers.entries()) {
    const m = mind(c, v)
    const loss = stake * (1 + i) + (m.leans.Daring >= 68 ? stake * 2 : 0)
    const paid = Math.min(m.purse, loss)
    m.purse -= paid
    pot += loss
    mind(c, winner).purse += paid
    // Loose change is not worth anybody’s memory.
    if (loss - paid >= 5) {
      credit++
      y.debts.push({ from: v.id, to: winner.id, amount: loss - paid, day, event: e.id })
    }
    stir(c, v, day, 'lostCards', 'about the ' + dollars(loss) + ' he lost at cards', {
      peer: winner.id,
      event: e.id,
    })
    sway(c, v, winner, { bond: 1 })
    sway(c, winner, v, { bond: 1 })
    closer(c, winner, v, day)
  }
  e.amount = pot
  if (credit) e.weight = 2
  e.text =
    list(losers.map(last)) +
    ' lost ' +
    dollars(pot) +
    ' between them.' +
    (credit
      ? ' Not all of it was on the table. ' + last(winner) + ' has a piece of paper with names on it.'
      : fresh(c, d, [
          ' It was all paid by midnight.',
          ' He bought the coffee afterwards, which made it worse.',
          ' They are playing again on Friday to win it back.',
          ' The last hand was played by torchlight and is still being discussed.',
          ' It was only ever going to be one more hand.',
        ])) +
    (sharp === winner && d.rng() < 0.4 ? ' He was very lucky with his queens.' : '')
  stir(c, winner, day, 'wonCards', 'about the ' + dollars(pot) + ' he won', { event: e.id })
  const deep = y.debts.reduce((n, v) => n + v.amount, 0)
  if (deep >= 90) raise(c, 'cards', e, winner)
}
function settleDebt(x: Moment, v: Soldier, amount: number, because: number) {
  const { c, s, day, m } = x
  m.purse -= amount
  mind(c, v).purse += amount
  record(c, {
    day,
    kind: 'Trouble',
    tag: 'repay',
    by: s.id,
    to: v.id,
    title: last(s) + ' pays ' + last(v) + ' back',
    text:
      dollars(amount) +
      ', in small notes. ' +
      last(v) +
      ' did not count it, and made sure that ' +
      last(s) +
      ' saw him not counting it.',
    because,
    weight: 1,
    amount,
  })
  if (grudge(c, v, s.id)?.cause === 'Unpaid debt') makePeace(c, v, s.id, day, 60, 'The money was paid')
  sway(c, v, s, { trust: 6, tension: -4 })
}

// ——— Making things ———

function begin(x: Moment) {
  const { c, s, day, m } = x
  const f = spark(x)!
  const d = roll(x, undefined, 0x2a)
  const form = formFor(c, s, day)
  const taken = m.leans.Fancy >= 64 && f.force >= 54 && d.rng() < 0.5
  const making: Making = {
    form,
    since: day,
    done: 0,
    need: forms[form].days + (taken ? 1 : 0),
    feeling: f.emotion,
    force: f.force,
    ...(f.event == null ? {} : { subject: f.event }),
    ...(taken ? { taken: true, wants: forms[form].wants } : {}),
  }
  m.making = making
  if (!taken) return
  record(c, {
    day,
    kind: 'Work',
    tag: 'taken',
    by: s.id,
    title: 'Something has got into ' + last(s),
    text:
      'He has taken over the end of the bench and hung a blanket across it. He does not come to supper. Asked what he needs, he says ' +
      forms[form].wants +
      '.',
    because: f.hush ? undefined : f.event,
    weight: 2,
  })
}
function work(c: Company, s: Soldier, day: number, away: boolean) {
  const m = mind(c, s)
  const k = m.making
  if (!k) return
  const spoiled = away || s.days > 0
  if (spoiled) k.idle = (k.idle ?? 0) + 1
  if (k.taken && k.wants && k.brought == null && !spoiled) {
    const giver = c.team
      .filter((v) => v !== s && !v.days && heat(c, v, s) < 25)
      .map((v) => ({
        v,
        n:
          mindOf(c, v).leans.Generosity * 0.6 +
          affinity(v, s.id) * 0.4 +
          identityOf(v, c.seed).facets.Curiosity * 0.2 +
          dealer(c.seed, day, v.id * 9 + s.id).rng() * 26,
      }))
      .sort((a, b) => b.n - a.n)[0]
    if (giver && giver.n > 58) {
      k.brought = giver.v.id
      record(c, {
        day,
        kind: 'Work',
        tag: 'brought',
        by: giver.v.id,
        to: s.id,
        title: last(giver.v) + ' finds ' + k.wants,
        text: 'He left it outside the blanket, knocked, and went away. A hand came out for it.',
        because: lately(c, day, 12, (e) => e.tag === 'taken' && e.by === s.id)?.id,
        weight: 1,
      })
      sway(c, s, giver.v, { bond: 8, trust: 3 })
      sway(c, giver.v, s, { bond: 3 })
    }
  }
  const stuck = k.taken && k.wants && k.brought == null && k.done >= 1
  if (!spoiled && !stuck) k.done++
  // An idea of that sort does not wait. If he cannot get what he needs, or the
  // war takes him away from it for long, it goes bad.
  if (k.taken && day - k.since >= 7 && k.done < k.need) {
    delete m.making
    const e = record(c, {
      day,
      kind: 'Work',
      tag: 'failed',
      by: s.id,
      title: last(s) + ' puts his foot through it',
      text:
        'It was nearly something. ' +
        (stuck
          ? 'Nobody ever found him ' + k.wants + '.'
          : 'He was away from it too long and it had gone dead on him.') +
        ' He swept up after himself, very thoroughly.',
      because: lately(c, day, 12, (e) => e.tag === 'taken' && e.by === s.id)?.id,
      weight: 2,
    })
    stir(c, s, day, 'ruined', 'about the thing he could not finish', { event: e.id })
    return
  }
  if (!k.taken && day - k.since > 24) delete m.making
  if (k.done >= k.need) finishWork(c, s, k, day)
}
function finishWork(c: Company, s: Soldier, k: Making, day: number) {
  const y = c.yard!
  const m = mind(c, s)
  delete m.making
  m.skill = (m.skill ?? 0) + (k.taken ? 1 : 0.5)
  const made = compose(c, s, k, day)
  const subject = find(c, k.subject)
  const id = (y.works.at(-1)?.id ?? 0) + 1
  const alive = made.people.filter((p) => p !== s.id).flatMap((p) => by(c, p) ?? [])
  const friend = alive
    .filter((p) => affinity(s, p.id) >= 45 && heat(c, s, p) < 20)
    .sort((a, b) => affinity(s, b.id) - affinity(s, a.id))[0]
  const dish = k.form === 'dish'
  const fate: Work['fate'] = dish
    ? { is: 'Mess', day }
    : subject?.tag === 'home' && m.past.kin.some((q) => !q.gone)
      ? { is: 'Sent home', day }
      : friend && tone(k.feeling) >= 0
        ? { is: 'Given', day, to: friend.id }
        : made.quality >= 2 || identityOf(s, c.seed).facets.Pride >= 58
          ? { is: 'Mess', day }
          : { is: 'Kept', day }
  const e = record(c, {
    day,
    kind: 'Work',
    tag: 'work',
    by: s.id,
    ...(fate.to != null ? { to: fate.to } : {}),
    title: last(s) + ' finishes “' + made.name + '”',
    text:
      made.text +
      {
        Mess: dish ? ' There were no leftovers.' : ' It hangs in the mess, over the good chair.',
        Kept: ' He has not shown it to many people.',
        Given: ' He gave it to ' + (friend ? last(friend) : 'a friend') + ' and left the room.',
        'Sent home': ' He wrapped it in a shirt and posted it home.',
        Buried: '',
        Broken: '',
      }[fate.is],
    because: subject?.hidden ? undefined : subject?.id,
    weight: made.quality >= 3 || k.taken ? 3 : 2,
    work: id,
  })
  y.works.push({
    id,
    day,
    by: s.id,
    form: k.form,
    ...made,
    ...(k.subject == null ? {} : { subject: k.subject }),
    fate,
    event: e.id,
  })
  stir(c, s, day, 'finished', 'to have finished “' + made.name + '”', { event: e.id })
  if (friend && fate.is === 'Given') {
    sway(c, friend, s, { bond: 9, trust: 2 })
    stir(c, friend, day, 'helped', 'to be given “' + made.name + '”', { peer: s.id, event: e.id })
  }
  if (fate.is !== 'Mess') return
  const unkind =
    subject && ['fight', 'broke', 'shotOwn', 'exposed', 'accuse', 'cheat'].includes(subject.tag)
  const dead = made.people.filter((p) => c.fallen.some((f) => f.id === p))
  for (const v of c.team) {
    if (v === s) continue
    const shown = made.people.includes(v.id)
    if (shown && unkind && mindOf(c, v).leans.Mischief < 60) {
      stir(c, v, day, 'insulted', 'to find himself in “' + made.name + '”', { peer: s.id, event: e.id })
      slight(c, v, s.id, day, 'Made a fool of him', 18, 'Mess hall')
      continue
    }
    const mourns = dead.find((p) => (v.bonds?.[p] ?? 0) >= 30)
    if (mourns != null || shown || made.quality >= 2)
      stir(c, v, day, mourns != null ? 'portrayedDead' : 'admired', 'looking at “' + made.name + '”', {
        peer: s.id,
        event: e.id,
      })
    if (made.quality >= 2) sway(c, v, s, { bond: 2, trust: 1 })
  }
}

// ——— The dead ———

// What each man says over the grave comes out of what there was between them.
function wake(c: Company, day: number) {
  const y = c.yard!
  for (const dead of c.fallen) {
    if ((y.rites ??= []).includes(dead.id)) continue
    y.rites.push(dead.id)
    const death = y.events.findLast((e) => e.tag === 'death' && e.by === dead.id)
    const d = dealer(c.seed ^ 0xdead, day, dead.id)
    const gone = mindOf(c, dead)
    const lines: { id: number; text: string }[] = []
    const absent: Soldier[] = []
    for (const s of c.team
      .slice()
      .sort((a, b) => affinity(b, dead.id) - affinity(a, dead.id) || a.id - b.id)) {
      const owes = y.debts.find((x) => x.from === s.id && x.to === dead.id)
      const isOwed = y.debts.find((x) => x.from === dead.id && x.to === s.id)
      const sore = heat(c, s, dead)
      if (sore >= 45 && mindOf(c, s).leans.Spite >= 55) {
        absent.push(s)
        continue
      }
      const shared = y.events.findLast(
        (e) =>
          !e.hidden &&
          pair(e, s.id, dead.id) &&
          ['prank', 'cards', 'argue', 'rescue', 'fight', 'comfort', 'confide', 'name'].includes(e.tag),
      )
      const said = isOwed
        ? 'He owed me ' + dollars(isOwed.amount) + '. I’d pay double that to be able to nag him for it.'
        : owes
          ? 'I owe him ' +
            dollars(owes.amount) +
            '. It’s going to his people. He’d have wanted it in small notes.'
          : sore >= 25
            ? fresh(c, d, [
                'We weren’t speaking. I had a whole speech ready. I was going to make him laugh with it.',
                'I didn’t like him. I’d got used to not liking him. I don’t know what to do now.',
              ])
            : shared
              ? {
                  prank: 'He still owes me for the boots. I had something really good planned, too.',
                  cards:
                    'He never could keep his face straight with a good hand. You all knew it. Nobody ever told him.',
                  argue: 'We never did settle that argument. I’m going to let him have it.',
                  rescue:
                    'There’s one of us standing here because of the other one. That’s all. That’s the whole speech.',
                  fight: 'He hit me once. I’d deserved it. I never told him that.',
                  comfort:
                    'He sat up with me a whole night once, and in the morning he said he’d only been keeping warm.',
                  confide: 'He told me something, once. I’ll be looking after it for him.',
                  name: 'I gave him that daft name. He acted as if he hated it.',
                }[shared.tag]!
              : affinity(s, dead.id) >= 45
                ? fresh(c, d, [
                    'I keep listening for him on the stairs.',
                    'I don’t want to say anything. I just want to have stood here.',
                  ])
                : ''
      if (said && lines.length < 4) lines.push({ id: s.id, text: said })
      if (owes) y.debts.splice(y.debts.indexOf(owes), 1)
      if (isOwed) y.debts.splice(y.debts.indexOf(isOwed), 1)
    }
    const name = gone.nickname
      ? ' Someone had painted “' + gone.nickname.name + '” on the marker, under the proper name.'
      : ''
    const kin = gone.past.kin.find((k) => !k.gone)
    const letter =
      kin && c.team.length
        ? c.team.reduce((a, b) => (mindOf(c, b).leans.Duty > mindOf(c, a).leans.Duty ? b : a))
        : undefined
    const e = record(c, {
      day,
      kind: 'Death',
      tag: 'rite',
      by: dead.id,
      also: lines.map((r) => r.id),
      title: 'The company buries ' + last(dead),
      text:
        fresh(c, d, [
          'It rained, and then it stopped, as if somebody had asked it to.',
          'They stood about in their clean shirts. The dog came too.',
          'Nobody had thought to bring anything to read, so they talked.',
        ]) +
        name +
        (letter ? ' ' + last(letter) + ' is writing to ' + relation(kin!) + '.' : '') +
        (absent.length ? ' ' + list(absent.map(last)) + ' did not come.' : ''),
      lines,
      because: death?.id,
      weight: 3,
    })
    const kept = y.works.filter((w) => w.by === dead.id && w.fate.is === 'Kept')
    for (const w of kept) w.fate = { is: 'Buried', day, to: dead.id }
    if (kept.length) e.text += ' “' + kept[0].name + '” went with him.'
    for (const s of c.team) {
      if (absent.includes(s)) continue
      stir(c, s, day, 'mourned', 'at the burial of ' + last(dead), { peer: dead.id, event: e.id })
      for (const a of absent)
        if (affinity(s, dead.id) >= 45) slight(c, s, a.id, day, 'Walked away', 18, 'The burial')
    }
  }
}

// ——— The evening itself ———

// What the men get up to. Returns what happened, for tests and the wire.
export function yardDay(c: Company, deployed: number[], day = c.day - 1) {
  const y = openYard(c)
  if (y.still || y.last === day || !c.team.length) return []
  const from = y.next
  y.last = day
  const ids = new Set(c.team.map((s) => s.id))
  const captive = new Set(c.captives?.map((p) => p.soldier.id))
  y.debts = y.debts.filter((d) =>
    [d.from, d.to].every((id) => ids.has(id) || captive.has(id) || c.fallen.some((s) => s.id === id)),
  )
  for (const s of c.team) {
    const m = mind(c, s)
    s.character && identityOf(s, c.seed)
    m.purse = Math.min(400, m.purse + Math.round(s.pay * 0.05 * (1.4 - m.leans.Thirst / 100)))
  }
  wake(c, day)
  // Debts to or from the dead have been spoken for.
  y.debts = y.debts.filter((d) => ids.has(d.from) && ids.has(d.to))
  for (const s of c.team) newsFromHome(c, s, day)
  for (const s of c.team) work(c, s, day, deployed.includes(s.id))

  const order = dealer(c.seed ^ 0x0a, day, 0x31).shuffle(c.team)
  const asleep = (s: Soldier) => !!mindOf(c, s).making?.taken || s.strike != null
  const plans = order.flatMap((s) => {
    if (asleep(s)) return []
    const x: Moment = { c, y, day, s, m: mind(c, s), near: c.team.filter((v) => v !== s && !asleep(v)) }
    const best = choose(x)
    return best ? [{ x, ...best }] : []
  })
  plans.sort((a, b) => b.n - a.n || a.x.s.id - b.x.s.id)
  // A hut has room for only so much in one evening.
  const room = Math.min(5, 1 + Math.ceil(c.team.length / 3))
  const busy = new Map<number, number>()
  const met = new Map<number, Set<number>>()
  let told = 0
  for (const plan of plans) {
    if (told >= room) break
    const { x, rule, v } = plan
    if ((busy.get(x.s.id) ?? 0) >= 2 || (v && (busy.get(v.id) ?? 0) >= 2)) continue
    // Somebody got there first, or it no longer needs doing.
    if (rule.want(x, v ?? x.s) < threshold * 0.6) continue
    rule.act(x, v ?? x.s)
    told++
    for (const id of [x.s.id, v?.id]) if (id != null) busy.set(id, (busy.get(id) ?? 0) + 1)
    if (v)
      for (const [a, b] of [
        [x.s.id, v.id],
        [v.id, x.s.id],
      ]) {
        if (!met.has(a)) met.set(a, new Set())
        met.get(a)!.add(b)
      }
  }
  for (const s of c.team) {
    const change = dwell(c, s, day, met.get(s.id) ?? new Set())
    if (!change) continue
    const { core } = change
    const source = core.hush ? undefined : find(c, core.event)
    record(c, {
      day,
      kind: 'Change',
      tag: 'change',
      by: s.id,
      ...(core.peer != null && by(c, core.peer) && !core.hush ? { to: core.peer } : {}),
      title: last(s) + ' has changed',
      text: (core.hush ? 'Something has been eating at him.' : says(core)) + ' ' + core.change,
      because: source?.hidden ? undefined : source?.id,
      weight: 3,
    })
  }
  return y.events.filter((e) => e.id >= from)
}
const threshold = 30
function choose(x: Moment) {
  let best: { rule: Rule; v?: Soldier; n: number } | undefined
  for (const [i, rule] of rules.entries()) {
    for (const v of rule.alone ? [undefined] : x.near) {
      const raw = rule.want(x, v ?? x.s)
      if (raw < threshold * 0.6) continue
      const n = raw * (0.65 + roll(x, v, 0x5000 + i * 101).rng() * 0.7)
      if (n >= threshold && (!best || n > best.n)) best = { rule, v, n }
    }
  }
  return best
}

export function fieldDay(c: Company, field: Unit[]) {
  const lost = field.filter((u) => u.dead).map((u) => u.s.id)
  if (openYard(c, lost).still) return
  reckonField(c, field)
}

// ——— Reading it back ———

export type Reason = { text: string; weight: number; event?: number }
// Why he feels the way he does about the other man, in his own order of
// importance. Assembled from the record, never stored.
export function reasons(c: Company, s: Soldier, v: Soldier): Reason[] {
  const list: Reason[] = []
  const add = (text: string, weight: number, event?: number) =>
    list.push({ text, weight, ...(event == null ? {} : { event }) })
  const verbs: Record<
    string,
    [mine: string | undefined, theirs: string | undefined, n: number, m: number]
  > = {
    rescue: ['Went out for him', 'Came out for him', 12, 26],
    shotOwn: ['Shot him by mistake', 'Was hit by one of his rounds', -6, -26],
    fight: ['Fought him', 'Fought him', -12, -12],
    accuse: ['Called him a thief', 'Was called a thief by him', -14, -22],
    comfort: ['Sat up with him', 'Was not left alone by him', 6, 14],
    confide: ['Told him something in confidence', 'Was trusted with something by him', 12, 9],
    lend: ['Was lent money by him', 'Lent him money', 12, 2],
    refused: ['Turned him down for a loan', 'Was refused a loan by him', 0, -9],
    bail: ['Paid what he owed', 'Had his debt paid by him', 6, 18],
    cheat: ['Was caught cheating by him', 'Caught him cheating', -5, -16],
    spoil: ['Burned his work', 'Had his work burned by him', -12, -34],
    cruel: ['Played a cruel trick on him', 'Was made a fool of by him', -2, -18],
    prank: ['Got him with a joke', 'Was caught out by him', 4, 4],
    insult: ['Fell out with him', 'Fell out with him', -9, -9],
    apology: ['Said he was sorry', 'Had an apology from him', 5, 8],
    default: ['Has not paid him back', 'Is still waiting for his money', -3, -12],
    repay: ['Paid him back', 'Was paid back', 1, 7],
    name: ['Gave him his nickname', 'Got his nickname from him', 3, 3],
    work: [undefined, 'Was given something he made', 0, 14],
    brought: ['Found him what he needed', 'Was brought what he needed', 3, 12],
    confess: ['Stole from him, and said so', 'Was robbed by him', -8, -24],
    reminisce: ['Told him about home', 'Knows about his people', 4, 4],
  }
  const met = new Set<string>()
  for (const e of [...(c.yard?.events ?? [])].reverse()) {
    if (e.hidden || !pair(e, s.id, v.id)) continue
    const row = verbs[e.tag]
    if (!row) continue
    const mine = e.by === s.id
    const text = row[mine ? 0 : 1]
    if (!text || met.has(text)) continue
    met.add(text)
    const fade = Math.max(0.35, 1 - (c.day - e.day) / 90)
    add(text, Math.round(row[mine ? 2 : 3] * fade), e.id)
  }
  const a = convictionsOf(mindOf(c, s)),
    b = mindOf(c, v).holds
  // He only knows what the other man thinks once they have talked about it.
  const talked = (c.yard?.events ?? []).some(
    (e) => pair(e, s.id, v.id) && ['argue', 'agree', 'insult'].includes(e.tag),
  )
  if (talked)
    for (const { key, n } of a.slice(0, 4)) {
      if (Math.abs(b[key]) < firm) continue
      add(
        (n * b[key] > 0 ? 'Agrees' : 'Disagrees') + ' with him about ' + topicName[key],
        n * b[key] > 0 ? 7 : -7,
      )
    }
  const known = c.yard?.secrets[v.id]
  const kind = mindOf(c, v).past.secret
  if (kind && known?.open != null) {
    const { offence, secret } = telling(c, v, s)
    if (offence >= 10) add('Knows that he ' + secret.open, -Math.round(offence * 0.6))
  }
  const taste = identityOf(s, c.seed).likes.find((t: Taste) => identityOf(v, c.seed).likes.includes(t))
  if (taste && keep(c, s).keepsakes?.some((k) => k.peer === v.id))
    add('Shares his liking for ' + taste, 5)
  return list
    .filter((r) => r.weight)
    .sort((p, q) => Math.abs(q.weight) - Math.abs(p.weight))
    .slice(0, 7)
}
export const topicName: Record<Belief, string> = {
  Rank: 'orders',
  God: 'God',
  Money: 'money',
  Mercy: 'mercy',
  Truth: 'telling the truth',
  Home: 'home',
  Luck: 'luck',
  War: 'the war',
  Comrades: 'who comes first',
  Side: 'who ought to win',
}
void facetLabels
void her
