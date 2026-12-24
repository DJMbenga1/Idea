// Each soldier keeps a private identity: social facets, two held values,
// personal tastes and quieter habits. Generation is stable for a service
// number and company seed.
// Battle code reads only the copy frozen at briefing.
import { clamp, last, random, temperaments, type Soldier } from './model'

export const facets = ['Warmth', 'Candor', 'Pride', 'Steadfastness', 'Curiosity'] as const
export type Facet = (typeof facets)[number]
export type Facets = Record<Facet, number>
export const facetLabels: Record<Facet, [string, string, string]> = {
  Warmth: ['Reserved', 'Open', 'Seeks company and notices a newcomer eating alone.'],
  Candor: ['Tactful', 'Blunt', 'Says the awkward thing. Soft words take longer to trust.'],
  Pride: ['Humble', 'Proud', 'Keeps score of credit, slights and who was asked first.'],
  Steadfastness: ['Forgiving', 'Unyielding', 'Holds a grudge longer and keeps a promise in view.'],
  Curiosity: ['Private', 'Inquisitive', 'Asks after other people’s work, homes and stories.'],
}
export const values = ['Loyalty', 'Craft', 'Fairness', 'Courage', 'Privacy', 'Fellowship'] as const
export type Value = (typeof values)[number]
export const valueText: Record<Value, string> = {
  Loyalty: 'Stands by the people who stood by him.',
  Craft: 'Respects careful work more than a loud claim.',
  Fairness: 'Keeps a private tally of who was treated squarely.',
  Courage: 'Judges a man by whether he went forward.',
  Privacy: 'Keeps his own counsel and dislikes being pressed.',
  Fellowship: 'Believes a company holds together at the table.',
}
export const tastes = [
  'black coffee',
  'cards',
  'maps',
  'radio repair',
  'quiet evenings',
  'rain',
  'cooking',
  'chess',
  'old songs',
  'night watches',
  'carving',
  'letters from home',
  'target practice',
  'the workshop',
  'fishing',
  'birds',
  'sketches',
  'harmonica',
  'football',
  'pipe smoke',
  'river swimming',
  'puzzles',
  'boot care',
  'woodsmoke',
  'old newspapers',
  'pocket knives',
] as const
export type Taste = (typeof tastes)[number]
export type Identity = {
  facets: Facets
  values: [Value, Value]
  likes: [Taste, Taste]
  dislike: Taste
  habits?: [Taste, Taste]
  initial?: Facets
}
export type Impression = {
  peer: number
  facet: Facet
  high: boolean
  day: number
  via: number[]
}
export type MemoryKind =
  'Shared taste' | 'Soured taste' | 'Shared value' | 'Crossed values' | 'Field act' | 'Shared habit'
export const quietHabits = [
  'fishing',
  'birds',
  'sketches',
  'pipe smoke',
  'river swimming',
  'woodsmoke',
] as const
export const craftHabits = ['puzzles', 'boot care', 'pocket knives'] as const
export const companyHabits = ['harmonica', 'football', 'old newspapers'] as const
export type Keepsake = {
  peer: number
  kind: MemoryKind
  detail: string
  day: number
  weight: number
}

const clashes: [Value, Value][] = [
  ['Privacy', 'Fellowship'],
  ['Courage', 'Fairness'],
  ['Craft', 'Courage'],
  ['Loyalty', 'Privacy'],
]

export function makeIdentity(s: Soldier, seed = 0): Identity {
  const rand = random(Math.imul(s.id + 17, 91711) ^ seed ^ 0x51f0a)
  const trait = s.temperament ?? temperaments[s.face % temperaments.length]
  const score = (shift: number) => clamp(Math.round(28 + rand() * 44 + shift), 8, 92)
  const facets: Facets = {
    Warmth: score(
      trait === 'Protective' ? 18 : trait === 'Watchful' ? -6 : trait === 'Cautious' ? -4 : 0,
    ),
    Candor: score(
      trait === 'Assertive' ? 16 : trait === 'Cautious' ? -12 : trait === 'Methodical' ? 6 : 0,
    ),
    Pride: score(trait === 'Assertive' ? 14 : trait === 'Protective' ? -8 : 0),
    Steadfastness: score(
      trait === 'Methodical' ? 14 : trait === 'Protective' ? 8 : trait === 'Assertive' ? -6 : 0,
    ),
    Curiosity: score(
      trait === 'Watchful' ? 16 : trait === 'Methodical' ? 8 : trait === 'Cautious' ? -4 : 0,
    ),
  }
  const ranked = values
    .map((value) => {
      const bias =
        value === 'Fellowship'
          ? facets.Warmth
          : value === 'Loyalty'
            ? facets.Steadfastness
            : value === 'Craft'
              ? facets.Curiosity * 0.6 + (trait === 'Methodical' ? 18 : 0)
              : value === 'Fairness'
                ? facets.Candor
                : value === 'Courage'
                  ? facets.Pride * 0.5 + (trait === 'Assertive' ? 16 : 0)
                  : 100 - facets.Warmth * 0.4 + (trait === 'Cautious' ? 12 : 0)
      return { value, score: bias + rand() * 18 }
    })
    .sort((a, b) => b.score - a.score || a.value.localeCompare(b.value))
  const held: [Value, Value] = [ranked[0].value, ranked[1].value]
  // The first fourteen tastes keep the same likes a company already generated.
  // Later tastes are private habits, drawn after those picks.
  const pool = tastes.slice(0, 14)
  const pick = () => pool.splice(Math.floor(rand() * pool.length), 1)[0]
  const likes: [Taste, Taste] = [pick(), pick()]
  const dislike = pick()
  const habitsPool = tastes.slice(14)
  const habit = () => habitsPool.splice(Math.floor(rand() * habitsPool.length), 1)[0]
  const habits: [Taste, Taste] = [habit(), habit()]
  return { facets, values: held, likes, dislike, habits, initial: { ...facets } }
}

export function identityOf(s: Soldier, seed = 0): Identity {
  return s.identity ?? makeIdentity(s, seed)
}

function spareHabits(s: Soldier, seed: number): [Taste, Taste] {
  const rand = random(Math.imul(s.id + 41, 51719) ^ seed ^ 0x9e17)
  const pool = tastes.slice(14)
  const pick = () => pool.splice(Math.floor(rand() * pool.length), 1)[0]
  return [pick(), pick()]
}

export function ensureIdentity(s: Soldier, seed = 0) {
  const id = (s.identity ??= makeIdentity(s, seed))
  id.initial ??= { ...id.facets }
  id.habits ??= spareHabits(s, seed)
  return id
}

export function shiftFacet(s: Soldier, seed: number, k: Facet, amount: number) {
  const id = ensureIdentity(s, seed)
  const from = id.facets[k]
  const origin = id.initial![k]
  const to = clamp(from + amount, Math.max(8, origin - 12), Math.min(92, origin + 12))
  id.facets[k] = to
  return to - from
}

export function supperTalk(s: Soldier, v: Soldier, seed = 0) {
  const a = identityOf(s, seed),
    b = identityOf(v, seed)
  const lines: string[] = []
  const taste = sharedTaste(a, b)
  if (taste) lines.push('We got onto ' + taste + '. The mess felt smaller for a while.')
  if (a.likes.includes(b.dislike))
    lines.push('I mentioned ' + b.dislike + '. He let me finish, then changed the subject.')
  if (b.likes.includes(a.dislike))
    lines.push('He started on ' + a.dislike + '. I stayed for the rest of the plate.')
  const value = sharedValue(a, b)
  if (value)
    lines.push('We agreed, without saying it, that ' + value.toLowerCase() + ' still counts here.')
  const clash = valueClash(a, b)
  if (clash)
    lines.push(
      'He holds ' +
        clash[a.values.includes(clash[0]) ? 1 : 0].toLowerCase() +
        '. I hold ' +
        clash[a.values.includes(clash[0]) ? 0 : 1].toLowerCase() +
        '. We left it there.',
    )
  if (b.facets.Candor >= 66) lines.push('He said the thing the rest of the table was thinking.')
  if (a.facets.Warmth <= 36) lines.push('I stayed for the food. The talk was extra.')
  if (a.facets.Curiosity >= 64)
    lines.push('I asked where he learned his trade. He told me more than I expected.')
  if (a.facets.Pride >= 66) lines.push('I waited to see whether he would ask after my work first.')
  if (a.facets.Steadfastness >= 66)
    lines.push('I kept my word about sitting with him, even when the talk ran thin.')
  if (b.facets.Warmth >= 66) lines.push('He made room on the bench before I had to ask.')
  if (b.facets.Warmth <= 34) lines.push('He ate quickly and left the rest of the table to itself.')
  for (const taste of a.likes) lines.push(tasteLine(taste))
  for (const taste of a.habits ?? []) lines.push(tasteLine(taste))
  if (a.habits && b.habits?.some((taste) => a.habits!.includes(taste)))
    lines.push('We both keep the same small habit. Neither of us had to explain it.')
  if (a.facets.Pride <= 36) lines.push('I let him finish the story even when I knew the ending.')
  if (a.facets.Candor <= 36)
    lines.push('I left the hard part unsaid and asked after his people instead.')
  if (b.facets.Curiosity >= 64) lines.push('He asked one more question after I thought we were done.')
  if (b.facets.Steadfastness >= 66) lines.push('He remembered a promise I had already put out of mind.')
  return lines
}

const tasteLines: Record<Taste, string> = {
  'black coffee': 'I nursed the coffee and let the talk go round me.',
  cards: 'We played a hand with the bent deck. I remembered who cheated last time.',
  maps: 'I traced a road with a thumbnail and he named the villages I had missed.',
  'radio repair': 'We argued about a loose aerial until the set finally answered.',
  'quiet evenings': 'We let the mess empty before either of us said much.',
  rain: 'We listened to the rain on the tin and called it a conversation.',
  cooking: 'I asked how the cook had ruined the onions. He had a theory.',
  chess: 'We set the pieces up and then talked over the board instead.',
  'old songs': 'He hummed something from home. I knew the second verse.',
  'night watches': 'We compared the hours we hate most. Mine is just before dawn.',
  carving: 'I showed him the half-finished bird in my pocket.',
  'letters from home': 'I read him one line from a letter and kept the rest.',
  'target practice': 'We talked about groups on paper as if paper could shoot back.',
  'the workshop': 'He asked what I would mend first if the bench were free.',
  fishing: 'We talked about still water as if the war were on the far bank.',
  birds: 'He named a bird I had only heard. I kept the name.',
  sketches: 'I showed him a sketch of the yard. He said the chimney was wrong.',
  harmonica: 'Somebody down the hut started a tune. We both stopped to hear the end.',
  football: 'We argued about a match neither of us had seen.',
  'pipe smoke': 'He offered the tin. I took a fill and we watched the smoke.',
  'river swimming': 'We talked about cold water and the summer before this one.',
  puzzles: 'He had a folded puzzle from a paper. We finished it between us.',
  'boot care': 'I worked dubbin into a seam while he told me about his old pair.',
  woodsmoke: 'The stove caught properly. For a minute the room smelled like a kitchen.',
  'old newspapers': 'He passed me a paper three weeks late. We read the scores anyway.',
  'pocket knives': 'We compared blades. His was older. Mine held a better edge.',
}

export function strongestFacet(id: Identity): Facet {
  return facets.reduce((best, k) => (id.facets[k] > id.facets[best] ? k : best), facets[0])
}

// Notice the manner furthest from the middle, so a reserved or humble man is
// as visible as a warm or proud one.
export function notableFacet(id: Identity): Facet {
  return facets.reduce(
    (best, k) => (Math.abs(id.facets[k] - 50) > Math.abs(id.facets[best] - 50) ? k : best),
    facets[0],
  )
}

export function identityText(id: Identity) {
  const line = (k: Facet) => {
    const n = id.facets[k]
    const [low, high] = facetLabels[k]
    return n >= 62 ? high.toLowerCase() : n <= 38 ? low.toLowerCase() : ''
  }
  const manner = facets.map(line).filter(Boolean)
  return (
    (manner.length ? 'Comes across as ' + manner.join(', ') + '. ' : 'Keeps an even manner. ') +
    'Holds ' +
    id.values[0].toLowerCase() +
    ' and ' +
    id.values[1].toLowerCase() +
    '. Likes ' +
    id.likes[0] +
    ' and ' +
    id.likes[1] +
    (id.habits ? '. Keeps ' + id.habits[0] + ' and ' + id.habits[1] : '') +
    '. Has little patience for ' +
    id.dislike +
    '.'
  )
}

export function sharedTaste(a: Identity, b: Identity) {
  return a.likes.find((taste) => b.likes.includes(taste))
}

export function sharedHabit(a: Identity, b: Identity) {
  return a.habits?.find((habit) => b.habits?.includes(habit))
}

export function distressLean(s: Soldier, seed = 0) {
  const id = identityOf(s, seed)
  const quietHabit = id.habits?.some((habit) => (quietHabits as readonly string[]).includes(habit))
  const craftHabit = id.habits?.some((habit) => (craftHabits as readonly string[]).includes(habit))
  return {
    company:
      id.values.includes('Fellowship') || id.facets.Warmth >= 64
        ? 1
        : id.values.includes('Privacy') || id.facets.Warmth <= 36
          ? -1
          : 0,
    quiet: id.values.includes('Privacy') || id.likes.includes('quiet evenings') || quietHabit ? 1 : 0,
    mastery:
      id.values.includes('Craft') ||
      id.likes.includes('the workshop') ||
      id.likes.includes('target practice') ||
      craftHabit
        ? 1
        : 0,
    purpose:
      id.values.includes('Courage') || id.values.includes('Loyalty') || id.values.includes('Fairness')
        ? 1
        : 0,
  }
}

export function tasteFriction(a: Identity, b: Identity) {
  return a.likes.includes(b.dislike) || b.likes.includes(a.dislike)
}

export function sharedValue(a: Identity, b: Identity) {
  return a.values.find((value) => b.values.includes(value))
}

export function valueClash(a: Identity, b: Identity) {
  return clashes.find(
    ([x, y]) =>
      (a.values.includes(x) && b.values.includes(y)) || (a.values.includes(y) && b.values.includes(x)),
  )
}

// Directional. A curious man notices shared tastes; a proud man notices a rival.
export function compatibility(s: Soldier, v: Soldier, seed = 0) {
  const a = identityOf(s, seed),
    b = identityOf(v, seed)
  let n = 0
  if (sharedValue(a, b)) n += 7
  if (sharedTaste(a, b)) n += 5 + Math.round((a.facets.Curiosity - 50) * 0.06)
  if (sharedHabit(a, b)) n += 3
  if (tasteFriction(a, b)) n -= 6
  if (valueClash(a, b)) n -= 5
  const warmth = (a.facets.Warmth + b.facets.Warmth) / 2
  if (warmth >= 62) n += 4
  if (Math.abs(a.facets.Warmth - b.facets.Warmth) >= 32) n -= 4
  if (a.facets.Pride >= 64 && b.facets.Pride >= 64) n -= 5 + Math.round((a.facets.Pride - 64) * 0.08)
  if (a.facets.Candor >= 66 && b.facets.Candor <= 36) n -= 3
  if (a.facets.Curiosity >= 62 && b.facets.Curiosity >= 62) n += 3
  if (a.facets.Steadfastness >= 64 && b.values.includes('Loyalty')) n += 2
  return clamp(n, -22, 22)
}

export function hearsayPull(impressions: Impression[] | undefined, peer: number, self: Identity) {
  const heard = impressions?.filter((row) => row.peer === peer) ?? []
  let n = 0
  for (const row of heard) {
    if (row.facet === 'Warmth') n += row.high ? 3 : -2
    if (row.facet === 'Pride' && row.high && self.facets.Pride >= 60) n -= 4
    if (row.facet === 'Candor' && row.high && self.facets.Candor <= 40) n -= 3
    if (row.facet === 'Curiosity' && row.high && self.values.includes('Privacy')) n -= 3
  }
  return n
}

export function describeImpression(cWho: (id: number) => string, row: Impression) {
  const manner = row.high ? facetLabels[row.facet][1] : facetLabels[row.facet][0]
  return cWho(row.peer) + ' is ' + manner.toLowerCase()
}

export function facetLine(s: Soldier, k: Facet, seed = 0) {
  const n = identityOf(s, seed).facets[k]
  const [low, high, explanation] = facetLabels[k]
  return { n, low, high, explanation, name: last(s) }
}

export function keepsakePull(rows: Keepsake[] | undefined, peer: number) {
  return (rows ?? []).filter((row) => row.peer === peer).reduce((n, row) => n + row.weight, 0)
}

export function needBias(s: Soldier, need: 'Company' | 'Quiet' | 'Mastery' | 'Purpose', seed = 0) {
  const id = identityOf(s, seed)
  if (need === 'Company') {
    let n = 0
    if (id.values.includes('Fellowship')) n += 1
    if (id.facets.Warmth >= 64) n += 1
    if (id.habits?.some((habit) => (companyHabits as readonly string[]).includes(habit))) n += 1
    if (id.values.includes('Privacy')) n -= 1
    if (id.facets.Warmth <= 36) n -= 1
    return n
  }
  if (need === 'Quiet')
    return id.values.includes('Privacy') ||
      id.likes.includes('quiet evenings') ||
      id.habits?.some((habit) => (quietHabits as readonly string[]).includes(habit))
      ? 1
      : 0
  if (need === 'Mastery')
    return id.values.includes('Craft') ||
      id.likes.includes('the workshop') ||
      id.likes.includes('target practice') ||
      id.likes.includes('radio repair') ||
      id.habits?.some((habit) => (craftHabits as readonly string[]).includes(habit))
      ? 1
      : 0
  return id.values.includes('Loyalty') ||
    id.values.includes('Courage') ||
    id.values.includes('Fellowship')
    ? 1
    : 0
}

export function tasteLine(taste: Taste) {
  return tasteLines[taste]
}

export function innerLife(s: Soldier, seed = 0) {
  const id = identityOf(s, seed)
  const notes: string[] = []
  if (id.facets.Warmth >= 62) notes.push('He notices who is eating alone and will cross a room for it.')
  else if (id.facets.Warmth <= 38) notes.push('He keeps a little distance, even from men he trusts.')
  if (id.facets.Candor >= 62) notes.push('He says the awkward thing and then waits to see who flinches.')
  else if (id.facets.Candor <= 38) notes.push('He softens bad news until it is almost a kindness.')
  if (id.facets.Pride >= 62)
    notes.push('He keeps a private score of credit, slights and who was asked first.')
  else if (id.facets.Pride <= 38) notes.push('He lets another man take the credit if the work got done.')
  if (id.facets.Steadfastness >= 62)
    notes.push('A promise stays in view long after the others have moved on.')
  else if (id.facets.Steadfastness <= 38)
    notes.push('He can put a slight down if the next day asks something useful of him.')
  if (id.facets.Curiosity >= 62)
    notes.push('He asks after other people’s work, homes and unfinished stories.')
  else if (id.facets.Curiosity <= 38) notes.push('He does not press a man for more than he offers.')
  notes.push('When the day is hard, he reaches first for ' + id.likes[0] + '.')
  if (id.habits)
    notes.push('In quieter hours he keeps to ' + id.habits[0] + ' and ' + id.habits[1] + '.')
  if (id.facets.Warmth >= 50 && id.facets.Warmth < 62)
    notes.push('He will sit with a man he knows, and wait to be asked by a stranger.')
  if (id.facets.Pride >= 50 && id.facets.Pride < 62)
    notes.push('He notices credit, then usually lets the matter drop.')
  return notes.join(' ')
}

export function distressManner(s: Soldier, seed = 0) {
  const id = identityOf(s, seed)
  const held =
    id.values.includes('Privacy') || id.facets.Warmth <= 36
      ? 'He keeps the worst of a hard day to himself until someone he trusts asks twice.'
      : id.values.includes('Fellowship') || id.facets.Warmth >= 64
        ? 'A hard day sits worse when he has to carry it alone. Company steadies him.'
        : id.values.includes('Courage')
          ? 'He judges himself by whether he went forward, and a hesitation stays with him.'
          : id.values.includes('Fairness')
            ? 'He turns a hard day over until he knows who was treated squarely.'
            : id.values.includes('Craft')
              ? 'He goes back to the kit and the checks when the day will not leave him alone.'
              : id.values.includes('Loyalty')
                ? 'He measures a hard day by who stood with him and who was left behind.'
                : id.facets.Candor >= 64
                  ? 'He will say the day went badly, then go quiet until someone answers him straight.'
                  : id.facets.Steadfastness >= 64
                    ? 'A hard day stays with him. He does not put it down just because the others have.'
                    : 'He carries a hard day quietly and looks for ordinary work to put his hands to.'
  const habit = id.habits?.[0]
  if (habit === 'pipe smoke' || habit === 'woodsmoke')
    return held + ' Afterwards he takes it outside, where the smoke gives him something to watch.'
  if (habit === 'fishing' || habit === 'birds' || habit === 'river swimming')
    return held + ' He looks for still water or a birdcall before he will talk about it.'
  if (habit === 'harmonica' || habit === 'old newspapers' || habit === 'sketches')
    return held + ' He puts his hands to ' + habit + ' until the day loosens.'
  if (habit === 'puzzles' || habit === 'boot care' || habit === 'pocket knives')
    return held + ' He goes back to ' + habit + ' when talk will not help.'
  if (habit === 'football') return held + ' He would rather kick a ball about than sit with the day.'
  if (id.values.includes('Fairness') && !held.includes('squarely'))
    return held + ' He still wants to know who was treated squarely.'
  if (id.values.includes('Loyalty') && !held.includes('stood with him'))
    return held + ' He keeps count of who stood with him.'
  return held
}

// Field manner only reads a stored identity, and only under the revision that
// introduced these weights. A generated identity must not rewrite an old tape.
export function fieldWeights(
  revision: number,
  s: Soldier,
  title: string,
  factors: Record<string, number>,
  peer?: Soldier,
  bond = 0,
) {
  const id = revision >= 61 ? s.identity : undefined
  if (!id) return
  const strain = s.outlook?.strain ?? 0
  const add = (name: string, n: number) => {
    if (n) factors[name] = (factors[name] ?? 0) + n
  }
  if (title === 'Advance') {
    if (id.values.includes('Courage')) add('Holds courage', 3)
    if (id.facets.Pride >= 64) add('Proud', 2)
    if (strain >= 35) add('Carried strain', -3)
  }
  if (title === 'Seek cover' || title === 'Use cover' || title === 'Get low') {
    if (strain >= 35) add('Carried strain', 3)
    if (id.values.includes('Courage')) add('Holds courage', -2)
  }
  if (title === 'Watch teammate' || title === 'Cover advance' || title === 'Regroup') {
    if (id.facets.Warmth >= 62) add('Warm manner', 3)
    if (id.facets.Warmth <= 36) add('Reserved manner', -2)
    if (id.values.includes('Fellowship')) add('Holds fellowship', 2)
    if (id.values.includes('Loyalty') && bond >= 50) add('Holds loyalty', 2)
    if (id.values.includes('Privacy') && title !== 'Cover advance') add('Holds privacy', -2)
    if (strain >= 40 && (id.values.includes('Privacy') || id.facets.Warmth <= 36))
      add('Worn and private', -2)
    if (strain >= 35 && (id.values.includes('Fellowship') || id.facets.Warmth >= 64))
      add('Worn and wants company', 2)
    if (peer?.identity && sharedHabit(id, peer.identity)) add('Shared habit', 2)
  }
  if (title === 'Check contact' || title === 'Recheck sector') {
    if (id.facets.Curiosity >= 64) add('Curious', 2)
    if (id.values.includes('Craft')) add('Holds craft', 2)
    if (id.facets.Candor >= 64) add('Plain speaking', 1)
  }
  if (title === 'Hold position' && id.facets.Steadfastness >= 64) add('Steady', 2)
  if (title === 'Catch breath' && (id.values.includes('Privacy') || id.likes.includes('quiet evenings')))
    add('Wants quiet', 2)
}

export function fieldAid(revision: number, s: Soldier, mate: Soldier, bond: number) {
  const id = revision >= 61 ? s.identity : undefined
  if (!id) return 0
  let n = 0
  if (id.facets.Warmth >= 64) n += 0.8
  if (id.facets.Warmth <= 36 && bond < 55) n -= 0.5
  if (
    id.values.includes('Loyalty') ||
    id.values.includes('Fellowship') ||
    id.values.includes('Fairness')
  )
    n += 0.5
  if (mate.identity && sharedHabit(id, mate.identity)) n += 0.6
  if ((s.outlook?.strain ?? 0) >= 45 && id.values.includes('Privacy')) n -= 0.4
  return n
}

export function fieldNerve(s: Soldier, revision: number) {
  const id = revision >= 61 ? s.identity : undefined
  if (!id) return 0
  let n = 0
  if (id.facets.Steadfastness >= 64) n += 3
  if (id.values.includes('Courage')) n += 2
  if (id.facets.Pride >= 70) n += 1
  if ((s.outlook?.strain ?? 0) >= 40) n -= 2
  if (id.values.includes('Privacy') && (s.outlook?.strain ?? 0) >= 35) n -= 1
  return n
}

export function fieldWatch(revision: number, s: Soldier) {
  const id = revision >= 61 ? s.identity : undefined
  if (!id) return 0
  const strain = s.outlook?.strain ?? 0
  let n = 0
  if (id.values.includes('Fellowship')) n += 4
  if (id.values.includes('Loyalty')) n += 3
  if (strain >= 40 && (id.values.includes('Privacy') || id.facets.Warmth <= 36)) n -= 6
  return n
}

export function fieldRally(revision: number, s: Soldier, bond: number) {
  const id = revision >= 61 ? s.identity : undefined
  if (!id) return 0
  if (id.facets.Warmth >= 64 || id.values.includes('Fellowship')) return 4
  if (id.facets.Warmth <= 36 && bond < 60) return -3
  return 0
}

export function fieldRoom(revision: number, s: Soldier) {
  const id = revision >= 61 ? s.identity : undefined
  if (!id) return 0
  return id.facets.Warmth <= 36 || id.values.includes('Privacy') ? 0.14 : 0
}

export function needNote(s: Soldier, seed = 0) {
  const bits = (['Company', 'Quiet', 'Mastery', 'Purpose'] as const)
    .map((need) => {
      const n = needBias(s, need, seed)
      return n > 0
        ? need.toLowerCase() + ' pulls harder'
        : n < 0
          ? need.toLowerCase() + ' pulls less'
          : ''
    })
    .filter(Boolean)
  if (!bits.length) return ''
  const text = bits[0][0].toUpperCase() + bits[0].slice(1)
  return text + (bits.length > 1 ? '; ' + bits.slice(1).join('; ') : '') + '.'
}
