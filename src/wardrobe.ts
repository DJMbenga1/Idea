import { random, type Soldier, type Appearance, type Force } from './model'

// Cosmetic randomness has its own stream. Never draw from Battle.rng or change
// Soldier.face, which also determines temperament and the collision rig.
function mixSeed(seed: number, id: number) {
  let n = seed ^ Math.imul(id + 1, 0x9e3779b9)
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return (n ^ (n >>> 16)) >>> 0
}
const salt = { PMC: 1871, USA: 2917, USSR: 3541 }
export type Identity = Pick<Soldier, 'id' | 'face' | 'appearance'>
export type Portrait = Pick<Identity, 'face' | 'appearance'> & { id?: number }
// Convoy crew in older rescue reports were stored without a service number.
function portraitIndex(s: Portrait) {
  return s.appearance?.portrait ?? (s.id == null || s.id < 16 ? s.face : s.id % 32)
}
export function portraitPosition(s: Portrait) {
  const face = portraitIndex(s)
  return ((face % 4) * 100) / 3 + '% ' + (Math.floor(face / 4) * 100) / 7 + '%'
}
export function identity(s: Identity): Appearance {
  return (
    s.appearance ?? {
      force: 'PMC',
      seed: mixSeed(salt.PMC, s.id),
      portrait: portraitIndex(s),
    }
  )
}

// Named applicants keep their ID photograph, with a new issue of gear for each campaign.
export function dressApplicants(pool: Soldier[], team: Soldier[], seed: number) {
  const named = pool.filter((s) => s.id < 16)
  for (const s of named) s.appearance = { force: 'PMC', portrait: s.face, seed: mixSeed(seed, s.id) }
  generateLooks(
    pool.filter((s) => s.id >= 16),
    'PMC',
    seed,
    [...team, ...named],
  )
}

// Deal faces without replacement, including across opposing forces. Regulars
// draw from younger, regulation cuts first. Leave full beards to the contractors.
export function generateLooks(team: Soldier[], force: Force, seed: number, others: Identity[] = []) {
  if (!team.length) return
  const used = new Set(others.map((s) => identity(s).portrait))
  const stream = random(mixSeed(seed, salt[force]))
  const candidates = Array.from({ length: 32 }, (_, portrait) => ({
    portrait,
    weight: stream() + (force !== 'PMC' && portrait >= 16 ? 0.52 : 0),
  })).filter(({ portrait }) => force === 'PMC' || ![5, 9, 11, 14].includes(portrait))
  candidates.sort((a, b) => b.weight - a.weight)
  const available = candidates.filter((c) => !used.has(c.portrait))
  // Select by permanent identity, not formation order or leadership.
  for (const [i, s] of [...team].sort((a, b) => a.id - b.id).entries()) {
    const portrait = available[i].portrait
    s.appearance = { force, portrait, seed: mixSeed(seed ^ salt[force], s.id) }
  }
}

// Base colors match the hair and exposed skin in the two 4×4 contact sheets.
const skinColors = [
  0xa9785d, 0xc48e70, 0x714736, 0xab7257, 0xa9785e, 0xb5866a, 0xac7959, 0xb78363, 0xa67253, 0x684333,
  0xb98567, 0x9a694c, 0xb67f62, 0x67432e, 0xbf8563, 0xa8755b, 0xc58d71, 0x684130, 0x9d6b4d, 0xb88266,
  0xc18b68, 0x8a5b42, 0xbf8665, 0xad7958, 0x996346, 0xb37b60, 0xb58060, 0xb77855, 0xab7355, 0x734733,
  0xbc8569, 0x9f694b,
]
const hairColors = [
  0x402a1a, 0x886743, 0x211915, 0x281c17, 0x231a17, 0x524536, 0x201b19, 0x98724c, 0x211918, 0x211b19,
  0x70533a, 0x251b15, 0x786b5c, 0x241916, 0x794427, 0x322119, 0x7e542f, 0x201614, 0x251815, 0x5c3c29,
  0x957047, 0x231b17, 0x8d4c2a, 0x211918, 0x241a14, 0x453121, 0x69432c, 0x775236, 0x36271e, 0x211b1b,
  0x986a43, 0x281c17,
]
function tone(base: number, factor: number) {
  const channel = (shift: number) => Math.min(255, Math.round(((base >> shift) & 255) * factor)) << shift
  return channel(16) | channel(8) | channel(0)
}
const sand = 0xe6c58d,
  khaki = 0xffe5ad,
  sage = 0xc7c99c,
  olive = 0x969863,
  fatigue = 0x797c57,
  slate = 0x647487,
  wool = 0x4c504b,
  woodland = 0xffffff
export const printed = (cloth: number) => cloth === woodland
type Cover = 'patrol' | 'knit' | 'bush' | 'steel' | 'covered'
export function fieldKit(s: Identity & { origin?: string }, side: 0 | 1 = 0) {
  const { portrait, seed } = identity(s)
  const force =
    s.appearance?.force ?? (side === 0 ? 'PMC' : s.origin === 'United States' ? 'USA' : 'USSR')
  const rng = random(mixSeed(seed, salt[force] + portrait))
  const range = (lo: number, hi: number) => lo + (hi - lo) * rng()
  const pick = <T>(items: readonly T[]) => items[Math.floor(rng() * items.length)]
  const pmc = force === 'PMC',
    us = force === 'USA'
  const founder = pmc && !s.appearance && s.id < 2
  let cover: Cover, hat: number, shirt: number, trousers: number
  if (us) {
    cover = 'covered'
    hat = shirt = trousers = woodland
  } else if (!pmc) {
    cover = 'steel'
    hat = pick([0x55593c, 0x666944, 0x676b53, 0x42492d])
    shirt = trousers = pick([sand, 0xe4c992, 0xcbb487, 0xd0bb7b])
  } else if (founder) {
    cover = s.id === 0 ? 'patrol' : 'bush'
    hat = s.id === 0 ? olive : sage
    shirt = s.id === 0 ? khaki : olive
    trousers = s.id === 0 ? olive : woodland
  } else {
    cover = pick(['patrol', 'bush', 'knit'] as const)
    hat = cover === 'knit' ? pick([wool, 0x67674a, 0x66645a]) : pick([sand, sage, olive, fatigue, slate])
    shirt = pick([sand, khaki, sage, fatigue, slate, woodland, olive])
    trousers = pick([olive, slate, fatigue, sand, woodland].filter((c) => c !== shirt))
  }
  const rolled = founder || rng() < (pmc ? 0.64 : us ? 0.32 : 0.18)
  const wear = range(0.8, 1.16)
  const dye = (color: number) => (printed(color) ? color : tone(color, wear))
  const harness = pick(
    us
      ? [0x484831, 0x4a533c, 0x414130]
      : pmc
        ? [0x665535, 0x414531, 0x453720]
        : [0x593926, 0x61442b, 0x42352a],
  )
  const canvas = pick(
    us
      ? [0xa2a574, 0x89936d, 0x9e9460]
      : pmc
        ? [0xe2c695, 0x989866, 0xc3b480]
        : [0xb2a174, 0xc3a374, 0xa59c6f],
  )
  const sun = range(0.9, 1.065)
  const frame = range(0.89, 1.11)
  const width = range(0.936, 1.066),
    height = range(0.959, 1.045)
  const beard = [9, 11, 14].includes(portrait)
  const helmetTrim = pmc
    ? 'plain'
    : us
      ? pick(['band', 'scrim', 'band', 'goggles', 'tape'] as const)
      : pick(['plain', 'net', 'plain', 'band', 'plain'] as const)
  return {
    force,
    portrait,
    seed,
    cover,
    rolled,
    harness,
    canvas: dye(canvas),
    hat: dye(hat),
    shirt: dye(shirt),
    trousers: dye(trousers),
    skin: tone(skinColors[portrait], sun),
    complexion: tone(0xfff7eb, sun),
    hair: tone(hairColors[portrait], range(0.83, 1.14)),
    frame,
    width,
    height,
    beard,
    helmetTrim,
    jaw: range(0.88, 1.12),
    nose: range(0.76, 1.25),
    brow: range(0.75, 1.3),
    cheeks: range(0.94, 1.05),
    sideburn: range(0.017, pmc ? 0.055 : 0.034),
    brim: range(0.9, 1.08),
    tint: tone(0xfffcf3, wear),
    pack: pick(['roll', 'side', 'light', 'roll', 'light'] as const),
    scarf: rng() < (pmc ? 0.38 : 0.23),
    scarfColor: pick([0x524c37, 0x92805d, 0x55594a, 0x403c32]),
    eyewear: !beard && rng() < (pmc ? 0.17 : 0.08),
    watch: pmc || rng() < 0.44,
    vest: tone(us ? 0x81885c : pmc ? 0x80805a : 0xa49d76, wear),
    pattern: Math.floor(rng() * 4),
  }
}
export type Kit = ReturnType<typeof fieldKit>

export function wornKit(s: Soldier, side: 0 | 1): Kit {
  const kit = fieldKit(s, side)
  const variants = s.equipment?.variants
  if (variants?.Vest) kit.vest = variants.Vest === 1 ? 0x876743 : 0x3e5949
  if (variants?.Pack) {
    kit.canvas = 0x899452
    kit.pack = 'side'
  }
  if (!s.equipment?.helmet) return kit
  return variants?.Helmet
    ? { ...kit, cover: 'covered', hat: woodland, helmetTrim: 'scrim' }
    : { ...kit, cover: 'steel', hat: 0x80805a, helmetTrim: 'plain' }
}

// Older sector records only stored the portrait index.
export const oldSkin = (index: number) => skinColors[index] ?? skinColors[0]
