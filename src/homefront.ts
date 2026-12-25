// The post. What happens to a man’s family happens whether or not he is there,
// and some of it costs money. Letters come a week or two apart.
import { lately, record } from './annals'
import type { Company } from './campaign'
import { mind, stir, type Cause } from './feelings'
import { dealer, last, type Soldier } from './model'
import { female, her, parent, relation, she, type Kin, type Trouble } from './nature'

type News = {
  key: string
  tag: 'home' | 'born'
  who: (k: Kin) => boolean
  title: (s: string, k: Kin) => string
  text: readonly ((k: Kin) => string)[]
  feels: Cause
  over: (k: Kin) => string
  weight: 1 | 2 | 3
  trouble?: [Trouble['kind'], least: number, most: number]
  then?: (kin: Kin[], k: Kin, name: string) => void
}
const settled = (k: Kin) => !k.gone && !k.trouble
const him = (k: Kin) => (female(k) ? 'her' : 'him')
const up = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const he = (k: Kin) => up(she(k))
const who = (k: Kin) => up(relation(k))
const news: News[] = [
  {
    key: 'ill',
    tag: 'home',
    who: (k) => settled(k) && (parent(k) || ['wife', 'uncle', 'sister', 'grandmother'].includes(k.as)),
    title: (s, k) => s + '’s ' + k.as + ' is ill',
    text: [
      (k) =>
        who(k) + ' has been taken into hospital. The doctor wants paying before he will say what it is.',
      (k) =>
        who(k) +
        ' fell on the stairs, and it turned out that ' +
        she(k) +
        ' had been ill for months and told nobody.',
      (k) => who(k) + ' needs an operation. The letter spends a page on the weather before it says so.',
    ],
    feels: 'badNews',
    over: (k) => 'about ' + relation(k) + ' in hospital',
    weight: 2,
    trouble: ['Illness', 90, 180],
  },
  {
    key: 'roof',
    tag: 'home',
    who: (k) => settled(k) && !['son', 'daughter', 'sweetheart'].includes(k.as),
    title: (s, k) => 'The roof comes in on ' + s + '’s ' + k.as,
    text: [
      (k) =>
        'A storm took half the roof. ' +
        who(k) +
        ' is living in the other half and says that it is quite airy.',
      (k) =>
        'The river came up through the kitchen. ' + who(k) + ' saved the clock, the cat and one shoe.',
    ],
    feels: 'badNews',
    over: (k) => 'about ' + relation(k) + ' and the house',
    weight: 2,
    trouble: ['Roof', 70, 140],
  },
  {
    key: 'law',
    tag: 'home',
    who: (k) => settled(k) && !female(k) && ['brother', 'cousin', 'old friend', 'son'].includes(k.as),
    title: (s, k) => s + '’s ' + k.as + ' is in trouble',
    text: [
      (k) => who(k) + ' has been arrested over a lorry. A lawyer can make it a misunderstanding.',
      (k) =>
        who(k) +
        ' said something in a café and somebody wrote it down. There is an official who can lose the paper.',
    ],
    feels: 'badNews',
    over: (k) => 'about ' + relation(k) + ' in a cell',
    weight: 2,
    trouble: ['Law', 80, 160],
  },
  {
    key: 'debt',
    tag: 'home',
    who: (k) => settled(k) && !['son', 'daughter', 'grandmother'].includes(k.as),
    title: (s, k) => s + '’s ' + k.as + ' owes money',
    text: [
      (k) =>
        who(k) +
        ' put the shop up against a loan, and has now been introduced to the men who own the loan.',
      (k) =>
        who(k) +
        ' has bought eleven sewing machines from a man on a train. None of them is a sewing machine.',
    ],
    feels: 'badNews',
    over: (k) => 'about what ' + relation(k) + ' owes',
    weight: 2,
    trouble: ['Debt', 60, 150],
  },
  {
    key: 'uncle',
    tag: 'born',
    who: (k) => settled(k) && ['sister', 'brother', 'cousin'].includes(k.as),
    title: (s, k) => s + '’s ' + k.as + ' has a baby',
    text: [
      () => 'It is said to look like him, and nobody has decided whether that is a joke.',
      () =>
        'Four kilos, and furious. They have asked him to be godfather, by post, with a form to sign.',
    ],
    feels: 'goodNews',
    over: (k) => 'about ' + relation(k) + '’s baby',
    weight: 1,
  },
  {
    key: 'child',
    tag: 'born',
    who: (k) => settled(k) && k.as === 'wife',
    title: (s) => s + ' has a child',
    text: [
      (k) =>
        'It took nine days for the telegram to find him. ' +
        who(k) +
        ' is well. He read it standing up, then sitting down.',
    ],
    feels: 'goodNews',
    over: () => 'about the telegram',
    weight: 3,
    then: (kin, _, name) =>
      kin.push({ as: name.endsWith('*') ? 'son' : 'daughter', name: name.replace('*', '') }),
  },
  {
    key: 'over',
    tag: 'home',
    who: (k) => settled(k) && k.as === 'sweetheart',
    title: (s, k) => k.name + ' writes to ' + s + ' for the last time',
    text: [
      (k) =>
        'Two pages, very fair, very kind. ' +
        k.name +
        ' hopes that he will understand. He does, which is no help.',
      (k) =>
        k.name +
        ' has met somebody. He has a car and a job with a pension, and ' +
        k.name +
        ' is sorry about that part.',
    ],
    feels: 'jilted',
    over: (k) => 'over ' + k.name + '’s letter',
    weight: 2,
    then: (kin, k) => kin.splice(kin.indexOf(k), 1),
  },
  {
    key: 'yes',
    tag: 'home',
    who: (k) => settled(k) && k.as === 'sweetheart',
    title: (s, k) => k.name + ' says yes to ' + s,
    text: [
      (k) =>
        'He had asked ' +
        him(k) +
        ' in a postscript, so that he could pretend he had not. The answer was the whole letter.',
    ],
    feels: 'goodNews',
    over: (k) => 'that ' + k.name + ' said yes',
    weight: 3,
    then: (_, k) => {
      k.as = 'wife'
    },
  },
  {
    key: 'prize',
    tag: 'home',
    who: (k) => settled(k) && ['son', 'daughter', 'brother', 'sister', 'cousin'].includes(k.as),
    title: (s, k) => 'Good news of ' + s + '’s ' + k.as,
    text: [
      (k) =>
        who(k) +
        ' has won a prize, a proper one, with ' +
        her(k) +
        ' name in the paper. He has shown it to everyone, including the cook’s cat.',
      (k) =>
        who(k) +
        ' has got into the college. The first of them ever to do it. He has read out the whole list of subjects.',
      (k) => who(k) + ' swam the reservoir for a bet and has been asked to teach.',
    ],
    feels: 'goodNews',
    over: (k) => 'about ' + relation(k) + '’s good news',
    weight: 1,
  },
  {
    key: 'parcel',
    tag: 'home',
    who: (k) => settled(k) && ['mother', 'father', 'grandmother', 'wife', 'uncle'].includes(k.as),
    title: (s) => 'A parcel for ' + s,
    text: [
      (k) =>
        who(k) +
        ' has sent socks, a cake that did not survive the post, and four pages about the neighbours.',
      (k) =>
        who(k) +
        ' has sent a jar of plums and strict instructions. The jar has been round the whole hut.',
      (k) =>
        who(k) + ' has sent his good shoes. He cannot think what ' + she(k) + ' imagines he does here.',
    ],
    feels: 'goodNews',
    over: (k) => 'to have a parcel from ' + relation(k),
    weight: 1,
  },
  {
    key: 'photograph',
    tag: 'home',
    who: (k) => settled(k),
    title: (s, k) => s + '’s ' + k.as + ' sends a picture',
    text: [
      (k) =>
        who(k) +
        ' is standing in front of a car that does not belong to anybody in the family. ' +
        he(k) +
        ' looks well.',
      (k) =>
        who(k) + ' has had ' + her(k) + ' hair cut. It took him a moment, and the moment bothered him.',
    ],
    feels: 'goodNews',
    over: (k) => 'over the photograph of ' + relation(k),
    weight: 1,
  },
  {
    key: 'silence',
    tag: 'home',
    who: (k) => settled(k),
    title: (s, k) => 'Nothing from ' + s + '’s ' + k.as,
    text: [
      (k) => who(k) + ' usually writes on Sundays. That is three Sundays now.',
      (k) =>
        'His last letter to ' + relation(k) + ' has come back with a stamp on it that nobody can read.',
    ],
    feels: 'badNews',
    over: (k) => 'that ' + relation(k) + ' has not written',
    weight: 1,
  },
  {
    key: 'asks',
    tag: 'home',
    who: (k) => settled(k) && (parent(k) || k.as === 'wife'),
    title: (s, k) => s + '’s ' + k.as + ' wants him home',
    text: [
      (k) => who(k) + ' does not say so. ' + he(k) + ' says that his room has been painted.',
      (k) =>
        who(k) +
        ' has found him a job at the bus depot, and has told them that he will start in the summer.',
    ],
    feels: 'badNews',
    over: (k) => 'about what ' + relation(k) + ' wants of him',
    weight: 1,
  },
]
// How each kind of trouble ends, with his money and without it.
const ends: Record<
  Trouble['kind'],
  [well: (k: Kin) => string, badly: (k: Kin) => string, about: string]
> = {
  Illness: [
    (k) => who(k) + ' is over the worst of it and complaining again, which is how he can tell.',
    (k) => who(k) + ' is home, but will not get much better than this.',
    ' being ill',
  ],
  Roof: [
    (k) =>
      who(k) + ' has four walls and a lid again. The new kitchen is said to be too far from the door.',
    (k) => who(k) + ' has given the house up, and has written to say not to worry.',
    ' losing the house',
  ],
  Law: [
    (k) => who(k) + ' was let out on a Thursday with an apology and somebody else’s belt.',
    (k) =>
      who(k) +
      ' got eighteen months. He may have visitors, on alternate Sundays, eight hundred miles from here.',
    ' going to prison',
  ],
  Debt: [
    (k) =>
      who(k) +
      ' is square with everybody and promises never again. He has kept the other letters that say that.',
    (k) => who(k) + ' had to sell the shop. ' + he(k) + ' works in it now, for the man who bought it.',
    ' selling up',
  ],
}
const babies = ['Katya', 'Rosa', 'Lucie', 'Anna', 'Tom*', 'Jan*', 'Michel*', 'Petr*']

export function newsFromHome(c: Company, s: Soldier, day: number) {
  const m = mind(c, s)
  const { past } = m
  const d = dealer(c.seed, day, s.id * 401 + 0x19)
  if (past.news == null) {
    past.news = day + 4 + Math.floor(d.rng() * 14)
    return
  }
  // An illness or a debt runs its course, with his money or without it.
  for (const k of past.kin) {
    const t = k.trouble
    if (!t) continue
    const source = lately(c, day, 40, (e) => e.tag === 'home' && e.by === s.id && e.day === t.since)
    if (!t.helped && m.purse >= t.need) {
      m.purse -= t.need
      t.helped = true
      record(c, {
        day,
        kind: 'Home',
        tag: 'sent',
        by: s.id,
        title: last(s) + ' sends the money home',
        text:
          '$' +
          t.need +
          ' for ' +
          relation(k) +
          '. He walked to the post office with it inside his shirt.',
        because: source?.id,
        weight: 1,
        amount: t.need,
      })
    }
    if (day - t.since < 9) continue
    delete k.trouble
    const illness = t.kind === 'Illness'
    const well = t.helped ? d.rng() < 0.88 : d.rng() < (illness ? 0.45 : 0.6)
    const dies = illness && !well && (parent(k) || k.as === 'uncle' || k.as === 'grandmother')
    if (dies) k.gone = day
    const e = record(c, {
      day,
      kind: 'Home',
      tag: 'home',
      by: s.id,
      title: dies
        ? last(s) + ' loses ' + relation(k)
        : well
          ? 'Better news for ' + last(s)
          : 'Worse news for ' + last(s),
      text: dies
        ? (t.helped
            ? 'The money arrived in time. It made no difference in the end.'
            : 'The money never came, and neither did he. ' + up(she(k)) + ' had asked where he was.') +
          ' The funeral was on Tuesday.'
        : ends[t.kind][well ? 0 : 1](k),
      because: source?.id,
      weight: dies ? 3 : 2,
    })
    if (dies) stir(c, s, day, 'bereaved', 'over the death of ' + relation(k), { event: e.id })
    else if (well)
      stir(c, s, day, 'goodNews', 'that ' + relation(k) + ' is out of trouble', { event: e.id })
    else stir(c, s, day, 'badNews', 'about ' + relation(k) + ends[t.kind][2], { event: e.id })
  }
  if (day < past.news) return
  past.news = day + 13 + Math.floor(d.rng() * 20)
  const had = (past.had ??= [])
  const choices = news.flatMap((n) =>
    had.includes(n.key) || (n.key === 'child' && past.kin.length >= 6)
      ? []
      : past.kin.filter(n.who).map((k) => ({ n, k })),
  )
  if (!choices.length) return
  const { n, k } = d.pick(choices)
  had.push(n.key)
  if (had.length > 7) had.shift()
  const name = d.pick(babies.filter((b) => !past.kin.some((k) => k.name === b.replace('*', ''))))
  const used = c
    .yard!.events.slice(-120)
    .map((e) => e.text)
    .join(' ')
  const texts = n.text.map((f) => f(k))
  const e = record(c, {
    day,
    kind: 'Home',
    tag: n.tag,
    by: s.id,
    title: n.title(last(s), k),
    text: d.pick(
      texts.filter((t) => !used.includes(t)).length ? texts.filter((t) => !used.includes(t)) : texts,
    ),
    weight: n.weight,
  })
  if (n.trouble) {
    const [kind, least, most] = n.trouble
    const need = Math.round((least + d.rng() * (most - least)) / 5) * 5
    k.trouble = { kind, since: day, need }
    e.text += ' It will take $' + need + '.'
  }
  stir(c, s, day, n.feels, n.over(k), { event: e.id })
  n.then?.(past.kin, k, name)
}
