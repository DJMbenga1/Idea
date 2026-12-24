// Each soldier keeps a private identity: social facets, two held values and
// personal tastes. Generation is stable for a service number and company seed.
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
] as const
export type Taste = (typeof tastes)[number]
export type Identity = {
  facets: Facets
  values: [Value, Value]
  likes: [Taste, Taste]
  dislike: Taste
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
  'Shared taste' | 'Soured taste' | 'Shared value' | 'Crossed values' | 'Field act'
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
  const pool = tastes.slice()
  const pick = () => pool.splice(Math.floor(rand() * pool.length), 1)[0]
  const likes: [Taste, Taste] = [pick(), pick()]
  return { facets, values: held, likes, dislike: pick(), initial: { ...facets } }
}

export function identityOf(s: Soldier, seed = 0): Identity {
  return s.identity ?? makeIdentity(s, seed)
}

export function ensureIdentity(s: Soldier, seed = 0) {
  const id = (s.identity ??= makeIdentity(s, seed))
  id.initial ??= { ...id.facets }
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
  return lines
}

export function strongestFacet(id: Identity): Facet {
  return facets.reduce((best, k) => (id.facets[k] > id.facets[best] ? k : best), facets[0])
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
    '. Has little patience for ' +
    id.dislike +
    '.'
  )
}

export function sharedTaste(a: Identity, b: Identity) {
  return a.likes.find((taste) => b.likes.includes(taste))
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
    if (id.values.includes('Privacy')) n -= 1
    if (id.facets.Warmth <= 36) n -= 1
    return n
  }
  if (need === 'Quiet')
    return id.values.includes('Privacy') || id.likes.includes('quiet evenings') ? 1 : 0
  if (need === 'Mastery')
    return id.values.includes('Craft') ||
      id.likes.includes('the workshop') ||
      id.likes.includes('target practice') ||
      id.likes.includes('radio repair')
      ? 1
      : 0
  return id.values.includes('Loyalty') ||
    id.values.includes('Courage') ||
    id.values.includes('Fellowship')
    ? 1
    : 0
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
