// Things the men make with their hands or put together in their heads. Every
// piece is about something that happened here, seen the way its maker felt
// about it, and it goes on having consequences after it is finished.
import { called, find, list, type Happening } from './annals'
import type { Company } from './campaign'
import { identityOf, type Taste } from './identity'
import { date, dealer, last, type Soldier } from './model'
import { mindOf, tone, type Emotion, type Feeling } from './feelings'

export const forms = {
  carving: {
    noun: 'A carving',
    of: ['in walnut', 'from a tent peg', 'from a piece of old mill beam', 'in ash'],
    shows: 'It shows',
    days: 4,
    wants: 'a piece of seasoned wood',
  },
  drawing: {
    noun: 'A drawing',
    of: [
      'in pencil on the back of a requisition form',
      'in ink and cold coffee',
      'in charcoal from the stove',
    ],
    shows: 'It shows',
    days: 2,
    wants: 'a clean sheet of paper',
  },
  song: {
    noun: 'A song',
    of: ['for harmonica and whoever turns up', 'to a tune everyone already knew', 'in four verses'],
    shows: 'It tells of',
    days: 3,
    wants: 'an hour without anybody shouting',
  },
  tin: {
    noun: 'An engraved mess tin',
    of: ['worked with a nail', 'worked with the point of a bayonet', 'polished with ash'],
    shows: 'It shows',
    days: 3,
    wants: 'a tin that has not been dented',
  },
  model: {
    noun: 'A model',
    of: ['in matchsticks and glue', 'from a cigar box', 'from driftwood and wire'],
    shows: 'On the base is a scene of',
    days: 5,
    wants: 'a pot of glue',
  },
  map: {
    noun: 'A map',
    of: ['in three colours of ink', 'on the lining of an old coat', 'drawn from memory'],
    shows: 'In the margin he has drawn',
    days: 3,
    wants: 'some red ink',
  },
  knife: {
    noun: 'A knife',
    of: ['with a bone handle', 'with a handle of olive wood', 'reground from a broken file'],
    shows: 'Cut into the handle is',
    days: 4,
    wants: 'a length of good steel',
  },
  dish: {
    noun: 'A stew',
    of: ['with juniper and too much pepper', 'from an army recipe, corrected', 'with real onions'],
    shows: 'He says it is about',
    days: 1,
    wants: 'an onion, a real one',
  },
  radio: {
    noun: 'A small receiver',
    of: ['built in an ammunition tin', 'built round one good valve', 'in a case of cherry wood'],
    shows: 'Scratched inside the lid is',
    days: 5,
    wants: 'a valve that works',
  },
  poem: {
    noun: 'A poem',
    of: ['of eleven lines', 'copied out twice', 'that does not rhyme, on purpose'],
    shows: 'It is about',
    days: 2,
    wants: 'a pencil that will hold a point',
  },
} as const
export type Form = keyof typeof forms
const from: Partial<Record<Taste, Form>> = {
  carving: 'carving',
  sketches: 'drawing',
  'old songs': 'song',
  harmonica: 'song',
  maps: 'map',
  'pocket knives': 'knife',
  cooking: 'dish',
  'radio repair': 'radio',
  'river swimming': 'model',
  fishing: 'model',
  'letters from home': 'poem',
  'quiet evenings': 'poem',
  chess: 'carving',
  woodsmoke: 'carving',
  'the workshop': 'model',
  birds: 'drawing',
}
export type Making = {
  form: Form
  since: number
  done: number
  need: number
  feeling: Emotion
  force: number
  subject?: number
  // He stops eating with the others until it is out of him.
  taken?: true
  wants?: string
  brought?: number
  idle?: number
}
export type Work = {
  id: number
  day: number
  by: number
  form: Form
  name: string
  text: string
  quality: number
  subject?: number
  people: number[]
  fate: { is: 'Mess' | 'Kept' | 'Given' | 'Sent home' | 'Buried' | 'Broken'; day: number; to?: number }
  event: number
}
export const qualities = [
  'Rough work, honestly meant.',
  'Sound work.',
  'Fine work. People pick it up twice.',
  'Remarkable work. The hut goes quiet around it.',
  'The best thing anyone here has made, and he knows it.',
]

export function formFor(c: Company, s: Soldier, salt: number): Form {
  const id = identityOf(s, c.seed)
  const d = dealer(c.seed, salt, s.id * 7 + 0x33)
  const open = [...id.likes, ...(id.habits ?? [])].flatMap((t) => from[t] ?? [])
  return open.length ? d.pick(open) : d.pick(['tin', 'drawing', 'poem'] as const)
}

// What a man would pick out of an event if he had one picture to do it in.
export function scene(c: Company, e: Happening | undefined): string {
  if (!e) return 'the yard at Orna before anyone else is awake'
  const a = called(c, e.by)
  const b = e.to == null ? '' : called(c, e.to)
  const at = e.place ? ' at ' + e.place : ''
  switch (e.tag) {
    case 'death':
      return a + ' as he was the morning of ' + (e.place ?? 'the operation') + ', doing up his collar'
    case 'rescue':
      return a + ' with his hand in ' + b + '’s collar, halfway across open ground' + at
    case 'shotOwn':
      return b + ' looking at his own sleeve, and ' + a + ' a long way behind him' + at
    case 'broke':
      return 'a man sitting against a wall with his hands over his ears. It is not said to be ' + a
    case 'won':
      return 'the company walking back from ' + (e.place ?? 'the line') + ', all out of step'
    case 'lost':
      return 'the road out of ' + (e.place ?? 'the district') + ', with nobody on it'
    case 'fight':
      return a + ' and ' + b + ' with their fists up, and a chair going over'
    case 'accuse':
      return a + ' pointing at ' + b + ' across a table of men looking at their plates'
    case 'theft':
      return 'an open tin with nothing in it'
    case 'exposed':
      return a + ' at the end of a long bench, with nobody near him'
    case 'confide':
      return 'two men on the back step, one of them talking'
    case 'comfort':
      return 'two mugs on a step, and it getting light'
    case 'peace':
    case 'apology':
      return a + ' and ' + b + ' shaking hands, each looking somewhere else'
    case 'cards':
    case 'cheat':
      return 'five hands of cards on a table, one of them with too many aces'
    case 'prank':
      return b + ' at the exact moment he found out'
    case 'rite':
      return 'the company standing in the yard with their hats off, and a dog wandering through'
    case 'home':
      return 'a lit window, seen from the road outside'
    case 'argue':
      return a + ' and ' + b + ' in the middle of a sentence, both of them'
    case 'founded':
      return 'two men with one suitcase looking at a hut'
    default:
      return b ? a + ' and ' + b + ' at the long table' : a + ' by the stove'
  }
}
const angles: Partial<Record<Emotion, string[]>> = {
  Grief: ['He has left a space where one more should be.', 'Everyone in it is looking away.'],
  Wistfulness: [
    'The light is kinder than it was on the day.',
    'It is a little better than it happened.',
  ],
  Bitterness: [
    'One of the faces has been gone over until it is nearly black.',
    'Nobody in it looks well.',
  ],
  Anger: ['It has been done hard enough to leave a mark on the other side.', 'There is no sky in it.'],
  Guilt: ['He has put himself in, very small, near the edge.', 'The hands were done over and over.'],
  Horror: [
    'Most of it is dark. What is not dark is worse.',
    'The faces have no eyes yet. He says they are finished.',
  ],
  Joy: ['Everyone is slightly too large for it.', 'He has put a sun in, twice.'],
  Pride: ['He has made himself taller.', 'It has been signed in two places.'],
  Triumph: ['Every man in it is taller than he was.', 'There is a flag that was not there.'],
  Gratitude: [
    'One figure has been done with far more care than the rest.',
    'There is a name on the back, not his.',
  ],
  Affection: [
    'They are both laughing, which is accurate.',
    'It is full of small jokes for one other person.',
  ],
  Comfort: ['It is mostly lamplight.', 'Somebody has been given a blanket.'],
  Wonder: ['There are more stars than there ought to be.', 'He got the hands right.'],
  Relief: ['There is a great deal of empty road, and it is all behind them.', 'All the boots are off.'],
  Hurt: ['One of them has turned his back.', 'The two halves do not quite meet.'],
  Humiliation: [
    'The rest are all laughing. You can count their teeth.',
    'He is the only one with a shadow.',
  ],
  Despair: ['It stops before the edge, as though he had been called away.', 'There is no door in it.'],
}
function title(c: Company, e: Happening | undefined, d: ReturnType<typeof dealer>) {
  if (!e) return d.pick(['First Light, Orna', 'The Yard', 'Nobody Up Yet'])
  const a = called(c, e.by)
  const b = e.to == null ? a : called(c, e.to)
  const p = e.place
  const by: Record<string, string[]> = {
    death: [a + ', That Morning', 'For ' + a, p ? 'What We Left at ' + p : a + '’s Chair'],
    rescue: ['The Hand in the Collar', a + ' Coming Back', p ? 'Open Ground, ' + p : 'Open Ground'],
    shotOwn: ['From Behind', 'Nobody’s Fault', b + '’s Sleeve'],
    broke: ['The Wall', 'Not ' + a, 'Quiet, Afterwards'],
    won: [p ? 'Home from ' + p : 'Home', 'Out of Step', 'All Present'],
    lost: [p ? 'The Road from ' + p : 'The Road', 'Empty Road', 'Second Prize'],
    fight: ['The Chair', a + ' and ' + b + ', Round One', 'Before Supper'],
    accuse: ['The Finger', 'Everyone Looked at Their Plates', b + ' Stands Up'],
    theft: ['The Tin', 'What Was in It', 'Somebody We Know'],
    exposed: ['The Long Bench', a + ', Sitting', 'Now They Know'],
    prank: [b + ' Finds Out', 'A Good Joke', 'The Joke'],
    rite: ['Hats Off', 'The Dog at the Funeral', 'A Few Words'],
    home: ['The Lit Window', 'Letter Day', 'From the Road'],
    cards: ['Five Aces', 'Pay Night', 'The Last Hand'],
    cheat: ['Five Aces', 'The Honest Dealer', 'The Last Hand'],
    comfort: ['Two Mugs', 'Getting Light', 'The Back Step'],
    peace: ['Shaking Hands', 'Looking Elsewhere', 'The Long Way Round to Sorry'],
    apology: ['Shaking Hands', 'Sorry', 'The Long Way Round to Sorry'],
  }
  const names = by[e.tag] ?? [
    b === a ? 'A Quiet Evening' : a + ' and ' + b,
    'The Long Table',
    'An Evening at Orna',
  ]
  const fresh = names.filter((n) => !c.yard?.works.some((w) => w.name === n))
  return fresh.length ? d.pick(fresh) : numbered(c, d.pick(names))
}
function numbered(c: Company, name: string) {
  let n = 2
  while (c.yard?.works.some((w) => w.name === name + ', No. ' + n)) n++
  return name + ', No. ' + n
}
export function compose(c: Company, s: Soldier, m: Making, day: number) {
  const d = dealer(c.seed, day, s.id * 191 + 0x4d5)
  const e = find(c, m.subject)
  const mind = mindOf(c, s)
  const craft =
    (mind.leans.Fancy - 50) / 28 +
    (mind.leans.Tidiness - 50) / 60 +
    Math.min(1.2, (mind.skill ?? 0) * 0.3)
  const reach = Math.max(
    0,
    Math.min(4, Math.floor(0.2 + craft + d.rng() * 1.7 + (m.taken ? 1.3 : 0) + m.force / 130)),
  )
  // There can be only one best thing.
  const best = c.yard?.works.some((w) => w.quality === 4 && day - w.day < 90)
  const quality = best ? Math.min(3, reach) : reach
  const f = forms[m.form]
  const people = e ? [...new Set([e.by, ...(e.to == null ? [] : [e.to]), ...(e.also ?? [])])] : []
  const angle = d.pick(
    angles[m.feeling] ??
      (tone(m.feeling) < 0
        ? [
            'There is more weather in it than there was on the day.',
            'It is not a happy piece.',
            'He has left out the part that everyone looks for.',
            'It is smaller than you expect, and heavier.',
          ]
        : [
            'He has been fair to everybody.',
            'It is quite like.',
            'The dog is in it, although the dog was not there.',
            'It looks better from the other end of the hut.',
          ]),
  )
  const text = [
    f.noun + ' ' + d.pick(f.of) + ', by ' + last(s) + ', ' + date(day) + '.',
    f.shows + ' ' + scene(c, e) + '.',
    angle,
    qualities[quality],
  ].join(' ')
  return { name: title(c, e, d), text, quality, people }
}
export const worthMaking = (f: Feeling) => f.force >= 40 && f.emotion !== 'Indifference'
export const fateText = (c: Company, w: Work) => {
  const f = w.fate
  const on = ' ' + date(f.day)
  return {
    Mess: 'In the mess, where everyone can see it',
    Kept: 'He keeps it in his locker',
    Given: 'Given to ' + (f.to == null ? 'a friend' : called(c, f.to)),
    'Sent home': 'Sent home' + on,
    Buried: 'Buried with ' + (f.to == null ? 'its maker' : called(c, f.to)) + on,
    Broken: 'Broken by ' + (f.to == null ? 'its maker' : called(c, f.to)) + on,
  }[f.is]
}
export const depicted = (c: Company, w: Work) => list(w.people.map((id) => called(c, id)))
