// What a man makes of what happened to him. The same event passes through a
// different character each time, so one mourns, one rages and one shrugs. Most
// feelings fade in a week. The strong ones settle, come back uninvited, and a
// few of those change him for good.
import type { Company } from './campaign'
import { makeMind, bend, persuade, type Belief, type Leaning, type Mind } from './nature'
import { clamp, dealer, type Soldier } from './model'
import { affinity, disposition, type Dimension } from './social'

// Pull on the spirits, from −1 to 1, and how the word is used in a sentence.
export const emotions = {
  Joy: [1, 'was overjoyed'],
  Contentment: [0.45, 'was content'],
  Pride: [0.7, 'was proud'],
  Gratitude: [0.6, 'was grateful'],
  Affection: [0.6, 'was touched'],
  Amusement: [0.5, 'was amused'],
  Relief: [0.6, 'was relieved'],
  Hope: [0.55, 'was hopeful'],
  Comfort: [0.65, 'took comfort'],
  Triumph: [0.8, 'was triumphant'],
  Wonder: [0.65, 'was moved'],
  Thrill: [0.55, 'was thrilled'],
  Wistfulness: [0.15, 'was wistful'],
  Indifference: [0, 'felt nothing much'],
  Unease: [-0.35, 'was uneasy'],
  Embarrassment: [-0.4, 'was embarrassed'],
  Irritation: [-0.35, 'was irritated'],
  Envy: [-0.4, 'was envious'],
  Contempt: [-0.3, 'was contemptuous'],
  Worry: [-0.55, 'was worried sick'],
  Loneliness: [-0.5, 'was lonely'],
  Anger: [-0.65, 'was furious'],
  Bitterness: [-0.6, 'was bitter'],
  Humiliation: [-0.75, 'was humiliated'],
  Hurt: [-0.6, 'was hurt'],
  Guilt: [-0.75, 'was ashamed of himself'],
  Fear: [-0.7, 'was afraid'],
  Dread: [-0.75, 'was full of dread'],
  Horror: [-0.9, 'was horrified'],
  Grief: [-1, 'grieved'],
  Despair: [-1, 'despaired'],
} as const satisfies Record<string, readonly [number, string]>
export type Emotion = keyof typeof emotions
export const tone = (e: Emotion) => emotions[e][0]

export type Feeling = {
  day: number
  emotion: Emotion
  force: number
  // Completes “he was bitter …”. Always starts with a lower-case word.
  over: string
  peer?: number
  event?: number
  back?: { times: number; day: number }
  first?: Emotion
  // He is not going to explain this one, and his file does not pretend to know.
  hush?: true
}
export type Core = Feeling & { change: string; since: number }

export function mindOf(c: Company, s: Soldier): Mind {
  const f = c.files[s.id]
  return f?.mind ?? makeMind(s, f?.traits, c.seed)
}
export function mind(c: Company, s: Soldier): Mind {
  const f = c.files[s.id]
  return (f.mind ??= makeMind(s, f.traits, c.seed))
}

type Sense = {
  l: (k: Leaning) => number
  b: (k: Belief) => number
  v: (k: Dimension) => number
  like: number
  days: number
}
type Reading = [Emotion, number]
// Every line is a possible answer. The strongest wins, with a little noise.
const answers = {
  death: (x: Sense): Reading[] => [
    ['Grief', 22 + x.like * 0.75 + x.l('Tenderness') * 0.2],
    ['Anger', 12 + x.like * 0.45 + x.l('Temper') * 0.45],
    ['Horror', 26 + x.v('Sensitivity') * 0.4],
    ['Despair', x.l('Gloom') * 0.55 + x.like * 0.35],
    ['Indifference', 62 - x.l('Tenderness') * 0.4 - x.like * 0.8],
  ],
  killing: (x: Sense): Reading[] => [
    ['Horror', 14 + x.l('Tenderness') * 0.35 + x.b('Mercy') * 0.5],
    ['Guilt', 8 + x.b('Mercy') * 0.5 + x.b('God') * 0.35 + x.l('Tenderness') * 0.2],
    ['Thrill', x.l('Daring') * 0.55 - x.b('Mercy') * 0.4],
    ['Indifference', 52 - x.l('Tenderness') * 0.35 - x.b('Mercy') * 0.3],
    ['Relief', 34],
  ],
  rescued: (x: Sense): Reading[] => [
    ['Gratitude', 38 + x.l('Gratitude') * 0.5],
    ['Affection', 25 + x.like * 0.5],
    ['Embarrassment', 60 - x.l('Gratitude') * 0.6],
    ['Relief', 52],
  ],
  rescuing: (x: Sense): Reading[] => [
    ['Pride', 44 + x.l('Daring') * 0.15],
    ['Relief', 34 + x.like * 0.4],
    ['Joy', 18 + x.b('Comrades') * 0.7 + x.like * 0.3],
  ],
  ownShot: (x: Sense): Reading[] => [
    ['Anger', 38 + x.l('Temper') * 0.4],
    ['Hurt', 28 + x.like * 0.5],
    ['Fear', 24 + x.v('Sensitivity') * 0.35],
  ],
  shotOwn: (x: Sense): Reading[] => [
    ['Guilt', 48 + x.l('Duty') * 0.25 + x.like * 0.2],
    ['Horror', 34 + x.v('Sensitivity') * 0.35],
    ['Indifference', 46 - x.l('Tenderness') * 0.4 - x.like * 0.3],
  ],
  broke: (x: Sense): Reading[] => [
    ['Guilt', 26 + x.l('Duty') * 0.4],
    ['Fear', 36 + x.v('Sensitivity') * 0.3],
    ['Humiliation', 24 + x.v('Initiative') * 0.35],
  ],
  won: (x: Sense): Reading[] => [
    ['Relief', 30 + x.l('Gloom') * 0.1],
    ['Triumph', 12 + x.l('Daring') * 0.35],
    ['Pride', 16 + x.b('War') * 0.6 + x.l('Duty') * 0.15],
    ['Contentment', 28],
  ],
  lost: (x: Sense): Reading[] => [
    ['Bitterness', 14 + x.l('Spite') * 0.3],
    ['Despair', x.l('Gloom') * 0.55],
    ['Relief', 28 - x.l('Duty') * 0.2 - x.b('War') * 0.4],
    ['Irritation', 32],
  ],
  comforted: (x: Sense): Reading[] => [
    ['Comfort', 34 + x.like * 0.35],
    ['Gratitude', 16 + x.l('Gratitude') * 0.45],
    ['Irritation', 42 - x.like * 0.5 - x.l('Gratitude') * 0.15],
  ],
  rebuffed: (x: Sense): Reading[] => [
    ['Hurt', 22 + x.like * 0.35],
    ['Irritation', 18 + x.l('Temper') * 0.3],
    ['Indifference', 40 - x.l('Tenderness') * 0.3],
  ],
  insulted: (x: Sense): Reading[] => [
    ['Anger', 24 + x.l('Temper') * 0.45],
    ['Hurt', 16 + x.like * 0.45],
    ['Contempt', 18 + x.l('Suspicion') * 0.2],
    ['Amusement', x.l('Mischief') * 0.42 - x.l('Temper') * 0.2],
  ],
  convinced: (x: Sense): Reading[] => [
    ['Unease', 26 + x.l('Stubbornness') * 0.2],
    ['Hope', 28 + x.l('Fancy') * 0.12],
  ],
  goodTalk: (x: Sense): Reading[] => [
    ['Contentment', 22 + x.like * 0.2],
    ['Affection', 8 + x.like * 0.42],
    ['Amusement', x.l('Mischief') * 0.4],
  ],
  trusted: (x: Sense): Reading[] => [
    ['Affection', 20 + x.like * 0.45],
    ['Pride', 28],
    ['Unease', 16 + x.l('Suspicion') * 0.25],
  ],
  unburdened: (x: Sense): Reading[] => [
    ['Relief', 44 + x.l('Gloom') * 0.1],
    ['Dread', x.l('Suspicion') * 0.5],
    ['Comfort', 22 + x.like * 0.35],
  ],
  appalled: (x: Sense): Reading[] => [
    ['Horror', 26 + x.v('Sensitivity') * 0.2],
    ['Contempt', 26 + x.l('Stubbornness') * 0.2],
    ['Hurt', 10 + x.like * 0.5],
    ['Anger', 14 + x.l('Temper') * 0.35],
  ],
  exposed: (x: Sense): Reading[] => [
    ['Humiliation', 48 + x.v('Sensitivity') * 0.2],
    ['Anger', 28 + x.l('Temper') * 0.4],
    ['Relief', 48 - x.l('Guile') * 0.4],
    ['Despair', 14 + x.l('Gloom') * 0.5],
  ],
  betrayed: (x: Sense): Reading[] => [
    ['Hurt', 30 + x.like * 0.45],
    ['Anger', 32 + x.l('Temper') * 0.35 + x.l('Spite') * 0.1],
    ['Bitterness', 24 + x.l('Spite') * 0.45],
  ],
  wonCards: (x: Sense): Reading[] => [
    ['Triumph', 18 + x.l('Greed') * 0.3 + x.l('Daring') * 0.15],
    ['Amusement', 24 + x.l('Mischief') * 0.2],
    ['Guilt', x.l('Tenderness') * 0.42 - x.l('Greed') * 0.2],
  ],
  lostCards: (x: Sense): Reading[] => [
    ['Irritation', 22 + x.l('Greed') * 0.25],
    ['Amusement', 40 - x.l('Greed') * 0.45],
    ['Bitterness', x.l('Envy') * 0.32 + x.l('Spite') * 0.15],
    ['Worry', 10 + x.l('Greed') * 0.2],
  ],
  cheated: (x: Sense): Reading[] => [
    ['Anger', 34 + x.l('Temper') * 0.35],
    ['Contempt', 36 + x.l('Suspicion') * 0.1],
  ],
  robbed: (x: Sense): Reading[] => [
    ['Anger', 32 + x.l('Temper') * 0.35],
    ['Hurt', 34],
    ['Bitterness', 20 + x.l('Suspicion') * 0.35],
    ['Indifference', 40 - x.l('Greed') * 0.5],
  ],
  stole: (x: Sense): Reading[] => [
    ['Guilt', 22 + x.l('Duty') * 0.3 + x.l('Tenderness') * 0.2 + x.b('God') * 0.3],
    ['Dread', 26 + x.v('Sensitivity') * 0.25],
    ['Thrill', x.l('Daring') * 0.45 - x.l('Duty') * 0.1],
    ['Relief', 30],
  ],
  accused: (x: Sense): Reading[] => [
    ['Anger', 36 + x.l('Temper') * 0.35],
    ['Hurt', 36 + x.like * 0.35],
    ['Humiliation', 34 + x.v('Sensitivity') * 0.3],
  ],
  sawBlame: (x: Sense): Reading[] => [
    ['Guilt', 44 + x.like * 0.35 + x.l('Tenderness') * 0.2],
    ['Relief', 44 - x.l('Tenderness') * 0.4],
    ['Dread', 32],
  ],
  cleared: (x: Sense): Reading[] => [
    ['Relief', 42],
    ['Bitterness', 14 + x.l('Spite') * 0.45],
    ['Triumph', 20 + x.l('Stubbornness') * 0.25],
  ],
  forgiven: (x: Sense): Reading[] => [
    ['Relief', 38],
    ['Gratitude', 18 + x.l('Gratitude') * 0.4],
    ['Affection', 14 + x.like * 0.4],
  ],
  forgave: (x: Sense): Reading[] => [
    ['Relief', 26],
    ['Contentment', 28 + x.l('Tenderness') * 0.1],
    ['Unease', x.l('Suspicion') * 0.42],
  ],
  wonFight: (x: Sense): Reading[] => [
    ['Triumph', 16 + x.l('Spite') * 0.35 + x.l('Daring') * 0.1],
    ['Guilt', 12 + x.l('Tenderness') * 0.45],
    ['Embarrassment', 22 + x.l('Duty') * 0.22],
  ],
  lostFight: (x: Sense): Reading[] => [
    ['Humiliation', 42 + x.v('Sensitivity') * 0.15],
    ['Bitterness', 22 + x.l('Spite') * 0.4],
    ['Amusement', x.l('Mischief') * 0.42 - x.l('Spite') * 0.2],
  ],
  sawFight: (x: Sense): Reading[] => [
    ['Unease', 24 + x.v('Sensitivity') * 0.2],
    ['Thrill', x.l('Daring') * 0.36],
    ['Contempt', 14 + x.l('Duty') * 0.22],
    ['Amusement', x.l('Mischief') * 0.36],
  ],
  pranked: (x: Sense): Reading[] => [
    ['Amusement', 22 + x.l('Mischief') * 0.4 + x.like * 0.15],
    ['Irritation', 20 + x.l('Temper') * 0.35],
    ['Humiliation', 6 + x.v('Sensitivity') * 0.45],
  ],
  cruelly: (x: Sense): Reading[] => [
    ['Fear', 42 + x.v('Sensitivity') * 0.2],
    ['Humiliation', 44],
    ['Anger', 28 + x.l('Temper') * 0.35],
  ],
  pranking: (x: Sense): Reading[] => [
    ['Amusement', 26 + x.l('Mischief') * 0.25],
    ['Guilt', x.l('Tenderness') * 0.35],
  ],
  named: (x: Sense): Reading[] => [
    ['Amusement', 24 + x.l('Mischief') * 0.2],
    ['Affection', 16 + x.like * 0.35],
    ['Irritation', 12 + x.l('Stubbornness') * 0.3],
    ['Pride', 26],
  ],
  goodNews: (x: Sense): Reading[] => [
    ['Joy', 46 + x.l('Tenderness') * 0.2],
    ['Relief', 34],
    ['Loneliness', 12 + x.l('Gloom') * 0.45],
  ],
  badNews: (x: Sense): Reading[] => [
    ['Worry', 48 + x.l('Tenderness') * 0.2],
    ['Dread', 28 + x.l('Gloom') * 0.35],
    ['Guilt', 24 + x.l('Duty') * 0.3],
  ],
  bereaved: (x: Sense): Reading[] => [
    ['Grief', 66 + x.l('Tenderness') * 0.2],
    ['Despair', 36 + x.l('Gloom') * 0.45],
    ['Guilt', 34 + x.l('Duty') * 0.3],
  ],
  jilted: (x: Sense): Reading[] => [
    ['Hurt', 54],
    ['Despair', 26 + x.l('Gloom') * 0.45],
    ['Bitterness', 28 + x.l('Spite') * 0.4],
    ['Relief', 26 + x.l('Daring') * 0.15 - x.l('Tenderness') * 0.2],
  ],
  helped: (x: Sense): Reading[] => [
    ['Gratitude', 40 + x.l('Gratitude') * 0.4],
    ['Relief', 48],
    ['Embarrassment', 46 - x.l('Gratitude') * 0.4],
  ],
  refused: (x: Sense): Reading[] => [
    ['Hurt', 30 + x.like * 0.3],
    ['Bitterness', 24 + x.l('Spite') * 0.35],
    ['Embarrassment', 34],
  ],
  finished: (x: Sense): Reading[] => [
    ['Pride', 44 + x.l('Fancy') * 0.2],
    ['Contentment', 38],
    ['Joy', 30 + x.l('Fancy') * 0.3],
  ],
  ruined: (x: Sense): Reading[] => [
    ['Anger', 36 + x.l('Temper') * 0.3],
    ['Despair', 34 + x.l('Gloom') * 0.35],
    ['Hurt', 42],
  ],
  admired: (x: Sense): Reading[] => [
    ['Wonder', 18 + x.l('Fancy') * 0.35 + x.like * 0.15],
    ['Contentment', 22],
    ['Envy', x.l('Envy') * 0.45],
  ],
  portrayedDead: (x: Sense): Reading[] => [
    ['Wistfulness', 34 + x.l('Tenderness') * 0.2],
    ['Comfort', 28 + x.like * 0.25],
    ['Grief', 22 + x.l('Gloom') * 0.35],
  ],
  mourned: (x: Sense): Reading[] => [
    ['Comfort', 34 + x.b('God') * 0.4 + x.b('Comrades') * 0.2],
    ['Grief', 24 + x.like * 0.4],
    ['Wistfulness', 32],
  ],
  drunk: (x: Sense): Reading[] => [
    ['Embarrassment', 24 + x.l('Duty') * 0.2],
    ['Contentment', 10 + x.l('Thirst') * 0.35],
    ['Loneliness', 8 + x.l('Gloom') * 0.4],
  ],
  passedOver: (x: Sense): Reading[] => [
    ['Envy', x.l('Envy') * 0.6],
    ['Contentment', 26 + x.like * 0.2],
  ],
} satisfies Record<string, (x: Sense) => Reading[]>
export type Cause = keyof typeof answers

type About = Pick<Feeling, 'peer' | 'event' | 'hush'>
export function appraise(c: Company, s: Soldier, cause: Cause, peer?: number, salt = 0): Reading {
  const m = mindOf(c, s)
  const v = s.character ?? disposition(s, c.seed)
  const x: Sense = {
    l: (k) => m.leans[k],
    b: (k) => m.holds[k],
    v: (k) => v[k],
    like: peer == null ? 0 : affinity(s, peer),
    days: c.day,
  }
  const { rng } = dealer(c.seed, c.day * 31 + salt, s.id * 977 + cause.length * 131)
  const best = answers[cause](x)
    .filter(([e]) => e in emotions)
    .map(([e, n]): Reading => [e, n + rng() * 9])
    .sort((a, b) => b[1] - a[1])[0]
  const depth = 0.8 + v.Sensitivity / 250
  return [best[0], Math.round(clamp(best[1] * depth, 4, 100))]
}

export function feel(
  c: Company,
  s: Soldier,
  day: number,
  emotion: Emotion,
  force: number,
  over: string,
  about: About = {},
) {
  const m = mind(c, s)
  const row: Feeling = { day, emotion, force: Math.round(force), over, ...about }
  if (!row.hush) delete row.hush
  m.recent = [row, ...m.recent].slice(0, 12)
  lift(s, m, day, tone(emotion) * force)
  return row
}
export function stir(
  c: Company,
  s: Soldier,
  day: number,
  cause: Cause,
  over: string,
  about: About = {},
) {
  const [emotion, force] = appraise(c, s, cause, about.peer, about.event ?? 0)
  return feel(c, s, day, emotion, force, over, about)
}

// One bad evening cannot undo a man. Morale and strain together move only so
// far in a day, however many things have happened to him.
function lift(s: Soldier, m: Mind, day: number, charge: number) {
  if (m.swing?.day !== day) m.swing = { day, morale: 0, strain: 0 }
  const spent = m.swing
  const mood = Math.round(charge / 18)
  const morale = clamp(spent.morale + mood, -7, 6) - spent.morale
  s.morale = clamp(s.morale + morale)
  spent.morale += morale
  const load = charge <= -40 ? Math.round(-charge / 26) : charge >= 28 ? -Math.round(charge / 30) : 0
  const strain = clamp(spent.strain + load, -4, 5) - spent.strain
  if (!strain) return
  if (strain > 0) s.outlook ??= { strain: 0, traces: [] }
  if (s.outlook) s.outlook.strain = clamp(s.outlook.strain + strain)
  spent.strain += strain
}

// What time does to it. The kind of man decides which way it turns.
function later(m: Mind, f: Feeling, day: number): Emotion {
  const age = day - f.day
  if (f.emotion === 'Grief' && age >= 18)
    return m.leans.Gloom >= 62 ? 'Grief' : m.leans.Spite >= 66 ? 'Bitterness' : 'Wistfulness'
  if (f.emotion === 'Anger' || f.emotion === 'Hurt')
    return m.leans.Spite >= 55 ? 'Bitterness' : age >= 12 ? 'Indifference' : f.emotion
  if (f.emotion === 'Horror' && age >= 10) return m.leans.Gloom >= 45 ? 'Dread' : 'Unease'
  if (f.emotion === 'Humiliation' && age >= 14)
    return m.leans.Mischief >= 60 ? 'Amusement' : m.leans.Spite >= 55 ? 'Bitterness' : 'Embarrassment'
  if (f.emotion === 'Joy' && age >= 20) return m.leans.Gloom >= 60 ? 'Wistfulness' : 'Contentment'
  if (f.emotion === 'Despair' && age >= 14) return m.leans.Gloom >= 55 ? 'Despair' : 'Wistfulness'
  return f.emotion
}
const marksLeft: Partial<Record<Emotion, [Leaning, number, string][]>> = {
  Grief: [
    ['Gloom', 9, 'He is a sadder man than the one who signed.'],
    ['Tenderness', 10, 'He is gentler with the others than he used to be.'],
  ],
  Wistfulness: [['Tenderness', 8, 'It made him gentler.']],
  Bitterness: [
    ['Spite', 10, 'He forgives less than he did.'],
    ['Suspicion', 9, 'He no longer takes anyone at their word.'],
  ],
  Guilt: [
    ['Duty', 10, 'He has been careful to keep his word since.'],
    ['Gloom', 8, 'He does not think much of himself any more.'],
  ],
  Horror: [['Gloom', 8, 'Something went out of him.']],
  Dread: [['Daring', -11, 'He does not take risks he used to enjoy.']],
  Fear: [['Daring', -10, 'He looks twice at everything now.']],
  Hurt: [['Suspicion', 10, 'He waits longer before he likes anyone.']],
  Anger: [['Temper', 9, 'It takes less to set him off.']],
  Humiliation: [['Temper', 8, 'He watches for slights now.']],
  Despair: [['Gloom', 11, 'He expects very little.']],
  Joy: [['Gloom', -10, 'He is easier company for it.']],
  Pride: [['Daring', 8, 'He is surer of himself.']],
  Triumph: [['Daring', 9, 'He has got a taste for it.']],
  Gratitude: [['Generosity', 10, 'He gives things away more easily.']],
  Affection: [['Suspicion', -10, 'He trusts people sooner than he did.']],
  Comfort: [['Tenderness', 8, 'He sits up with others now, the way somebody sat up with him.']],
  Relief: [['Gloom', -7, 'He sleeps better than he used to.']],
  Wonder: [['Fancy', 9, 'He looks at things for longer.']],
}
const lessons: Partial<Record<Emotion, [Belief, number, string]>> = {
  Gratitude: ['Comrades', 9, 'He now holds that nobody gets left.'],
  Guilt: ['Mercy', 8, 'He has come to believe a beaten man should be let go.'],
  Bitterness: ['Comrades', -9, 'He has come round to thinking every man looks after himself.'],
  Horror: ['War', -9, 'He has stopped believing in the war.'],
  Grief: ['War', -7, 'He has less use for the war than he had.'],
  Comfort: ['God', 8, 'He has started saying his prayers.'],
}

export type Change = { s: Soldier; core: Core }
// Runs once a day for each man. Returns anything that altered him for good, so
// the caller can put it in the annals.
export function dwell(c: Company, s: Soldier, day: number, met: Set<number>): Change | undefined {
  const m = mind(c, s)
  const { rng } = dealer(c.seed, day, s.id * 53 + 0x71d)
  for (const f of m.recent.filter(
    (f) => day - f.day >= 4 && f.force >= 44 && f.emotion !== 'Indifference',
  )) {
    if (m.lasting.some((g) => g.event != null && g.event === f.event)) continue
    if (m.lasting.length >= 8) {
      const weakest = m.lasting.reduce((a, b) => (b.force < a.force ? b : a))
      if (weakest.force >= f.force) continue
      m.lasting.splice(m.lasting.indexOf(weakest), 1)
    }
    m.lasting.push({ ...f })
  }
  m.recent = m.recent.filter((f) => day - f.day < (f.force >= 44 ? 9 : 6))
  for (const f of m.lasting) if (rng() < 0.12) f.force = Math.max(0, f.force - 1)
  m.lasting = m.lasting.filter((f) => f.force >= 28)
  const anniversary = (f: Feeling) => [7, 30, 100, 365].includes(day - f.day)
  const cued = m.lasting
    .filter((f) => day - (f.back?.day ?? f.day) >= 3)
    .map((f) => ({
      f,
      pull:
        f.force * 0.0032 +
        (f.peer != null && met.has(f.peer) ? 0.14 : 0) +
        (anniversary(f) ? 0.6 : 0) +
        (m.leans.Gloom - 50) * 0.0014 +
        (m.leans.Fancy - 50) * 0.0014,
    }))
    .sort((a, b) => b.pull - a.pull)[0]
  if (!cued || rng() > cued.pull) return
  const f = cued.f
  const emotion = later(m, f, day)
  if (emotion !== f.emotion) {
    f.first ??= f.emotion
    f.emotion = emotion
  }
  f.back = { times: (f.back?.times ?? 0) + 1, day }
  lift(s, m, day, tone(emotion) * f.force * 0.35)
  if (f.back.times < 4 || f.force < 56 || m.core.length >= 5) return
  if (m.core.some((k) => day - k.since < 30)) return
  const options = marksLeft[f.emotion] ?? marksLeft[f.first ?? f.emotion] ?? []
  const pick = options[Math.floor(rng() * options.length)]
  let change = ''
  if (pick) {
    const moved = bend(m, pick[0], pick[1])
    if (moved) change = pick[2]
  }
  const lesson = lessons[f.emotion]
  if (lesson && rng() < 0.6) {
    // Say he has come round to something only once he is on that side of it.
    persuade(m, lesson[0], lesson[1])
    if (Math.sign(m.holds[lesson[0]]) === Math.sign(lesson[1]))
      change = [change, lesson[2]].filter(Boolean).join(' ')
  }
  if (!change) return
  m.lasting.splice(m.lasting.indexOf(f), 1)
  const core: Core = { ...f, change, since: day }
  m.core.push(core)
  return { s, core }
}
export const foremost = (m: Mind, day: number, within = 3) =>
  m.recent
    .filter((f) => day - f.day <= within)
    .reduce<Feeling | undefined>((a, f) => (!a || f.force > a.force ? f : a), undefined)
export const troubled = (m: Mind, day: number, within = 3) =>
  m.recent
    .filter((f) => day - f.day <= within && tone(f.emotion) <= -0.5 && f.force >= 38)
    .reduce<Feeling | undefined>((a, f) => (!a || f.force > a.force ? f : a), undefined)
export const says = (f: Feeling) =>
  f.hush
    ? 'He ' + emotions[f.emotion][1] + ' about something, and changes the subject.'
    : 'He ' + emotions[f.emotion][1] + ' ' + f.over + '.'
