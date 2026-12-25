import {
  clear,
  building,
  distance,
  durability,
  elevation,
  intersect,
  separated,
  type Bank,
  type Box,
  type Point,
} from './arena'
import { fieldBounds, type Bounds } from './bounds'
import { random } from './model'
import { onRoute, type Footprint, type Landscape, type Place, type Road } from './siteTerrain'
import type { Site } from './sites'

// Every contract from 0.40.0 is fought on ground surveyed for it. A site says
// what kind of country it is. The seed decides where the river bends, which
// side the village is on, where the road runs and what stands beside it.
type River = 'across' | 'along'
type Kind = Place['kind']
type Theme = {
  river?: number // Chance of a river. One that separates the two teams is as common as a flank.
  rails?: number
  houses: number
  hills: number
  woods: number
  // The first entries are always built. The rest are drawn without repeats.
  always: Kind[]
  also: Kind[]
}

const themes: Record<number, Record<Exclude<Site, 0>, Theme>> = {
  0: {
    1: {
      river: 0.25,
      houses: 6,
      hills: 5,
      woods: 5,
      always: ['farm', 'farm', 'checkpoint'],
      also: ['orchard', 'chapel', 'gardens', 'ruin', 'wood', 'hill', 'hamlet'],
    },
    2: {
      river: 0.2,
      houses: 12,
      hills: 4,
      woods: 5,
      always: ['hamlet', 'chapel', 'hamlet'],
      also: ['farm', 'gardens', 'orchard', 'ruin', 'checkpoint', 'wood'],
    },
    3: {
      river: 0.3,
      houses: 5,
      hills: 6,
      woods: 6,
      always: ['orchard', 'orchard', 'farm'],
      also: ['chapel', 'orchard', 'hill', 'ruin', 'gardens', 'wood', 'farm'],
    },
    4: {
      river: 1,
      houses: 8,
      hills: 5,
      woods: 6,
      always: ['hamlet', 'sawmill', 'farm'],
      also: ['checkpoint', 'orchard', 'chapel', 'wood', 'gardens', 'ruin'],
    },
    5: {
      houses: 5,
      hills: 12,
      woods: 7,
      always: ['hill', 'chapel', 'hill'],
      also: ['farm', 'ruin', 'wood', 'orchard', 'checkpoint', 'hamlet'],
    },
  },
  1: {
    1: {
      rails: 2,
      houses: 5,
      hills: 4,
      woods: 3,
      always: ['freight', 'freight', 'compound'],
      also: ['checkpoint', 'freight', 'ruin', 'gardens', 'hamlet', 'wood'],
    },
    2: {
      rails: 1,
      houses: 11,
      hills: 3,
      woods: 3,
      always: ['hamlet', 'freight', 'hamlet'],
      also: ['gardens', 'compound', 'checkpoint', 'ruin', 'freight', 'chapel'],
    },
    3: {
      rails: 1,
      houses: 4,
      hills: 7,
      woods: 6,
      always: ['compound', 'freight', 'hill'],
      also: ['wood', 'ruin', 'checkpoint', 'compound', 'farm', 'quarry'],
    },
    4: {
      river: 1,
      rails: 1,
      houses: 6,
      hills: 3,
      woods: 3,
      always: ['freight', 'compound', 'hamlet'],
      also: ['checkpoint', 'freight', 'sawmill', 'ruin', 'gardens', 'wood'],
    },
    5: {
      river: 0.2,
      rails: 1,
      houses: 6,
      hills: 5,
      woods: 5,
      always: ['checkpoint', 'compound', 'checkpoint'],
      also: ['hamlet', 'freight', 'farm', 'ruin', 'wood', 'hill'],
    },
  },
  2: {
    1: {
      houses: 3,
      hills: 15,
      woods: 9,
      always: ['hill', 'hill', 'checkpoint'],
      also: ['boulders', 'wood', 'ruin', 'hill', 'farm', 'chapel'],
    },
    2: {
      river: 0.25,
      houses: 8,
      hills: 10,
      woods: 9,
      always: ['hamlet', 'quarry', 'boulders'],
      also: ['hill', 'wood', 'sawmill', 'chapel', 'checkpoint', 'ruin'],
    },
    3: {
      river: 0.3,
      houses: 3,
      hills: 12,
      woods: 17,
      always: ['wood', 'wood', 'boulders'],
      also: ['hill', 'sawmill', 'wood', 'ruin', 'farm', 'boulders'],
    },
    4: {
      river: 1,
      houses: 4,
      hills: 11,
      woods: 10,
      always: ['boulders', 'hill', 'sawmill'],
      also: ['wood', 'farm', 'checkpoint', 'ruin', 'boulders', 'chapel'],
    },
    5: {
      houses: 5,
      hills: 13,
      woods: 9,
      always: ['compound', 'hill', 'wood'],
      also: ['boulders', 'checkpoint', 'hill', 'quarry', 'ruin', 'farm'],
    },
  },
  3: {
    1: {
      houses: 5,
      hills: 5,
      woods: 6,
      always: ['sawmill', 'sawmill', 'freight'],
      also: ['compound', 'ruin', 'wood', 'checkpoint', 'hamlet', 'quarry'],
    },
    2: {
      houses: 12,
      hills: 3,
      woods: 3,
      always: ['hamlet', 'compound', 'hamlet'],
      also: ['ruin', 'gardens', 'freight', 'checkpoint', 'chapel', 'ruin'],
    },
    3: {
      river: 0.2,
      houses: 4,
      hills: 7,
      woods: 6,
      always: ['ruin', 'ruin', 'compound'],
      also: ['quarry', 'sawmill', 'ruin', 'wood', 'freight', 'hill'],
    },
    4: {
      river: 1,
      houses: 7,
      hills: 4,
      woods: 5,
      always: ['sawmill', 'ruin', 'hamlet'],
      also: ['compound', 'checkpoint', 'wood', 'gardens', 'freight', 'chapel'],
    },
    5: {
      houses: 4,
      hills: 9,
      woods: 6,
      always: ['quarry', 'compound', 'quarry'],
      also: ['ruin', 'boulders', 'sawmill', 'checkpoint', 'wood', 'hill'],
    },
  },
}

// Clear radius a feature needs, and how often its name can carry an owner.
const reach: Record<Kind, number> = {
  farm: 17,
  hamlet: 23,
  chapel: 16,
  compound: 21,
  checkpoint: 13,
  freight: 18,
  ruin: 14,
  quarry: 20,
  orchard: 16,
  wood: 14,
  hill: 18,
  sawmill: 17,
  gardens: 15,
  boulders: 13,
}
const surnames = ['Kral', 'Vuk', 'Petric', 'Bosic', 'Jelic', 'Kovac', 'Baric', 'Radan', 'Dovic', 'Lenz']
const quarters = ['Upper', 'Lower', 'Old', 'New', 'North', 'Far', 'Little', 'Stone']
const titles: Record<Kind, string[]> = {
  farm: ['farm', 'farmyard', 'dairy'],
  hamlet: ['village', 'houses', 'row'],
  chapel: ['chapel', 'cemetery'],
  compound: ['compound', 'depot', 'motor pool'],
  checkpoint: ['checkpoint', 'roadblock'],
  freight: ['freight yard', 'loading yard'],
  ruin: ['ruin', 'burnt works'],
  quarry: ['quarry', 'pit'],
  orchard: ['orchard'],
  wood: ['wood', 'copse'],
  hill: ['hill', 'rise', 'ridge'],
  sawmill: ['sawmill', 'timber yard'],
  gardens: ['gardens', 'allotments'],
  boulders: ['rocks', 'boulders'],
}

// The company generator is linear. Neighbouring seeds would draw nearly the
// same first number, so stir the seed before the first roll.
export function stirred(seed: number, salt: number) {
  let n = (seed ^ Math.imul(salt, 0x9e3779b1)) >>> 0
  n = Math.imul(n ^ (n >>> 15), 0x85ebca6b) >>> 0
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35) >>> 0
  return random((n ^ (n >>> 16)) >>> 0)
}

// Round the corners of a surveyed line. The painted road, the clear strip
// beside it and the roadblock survey all follow the same short segments.
export function curve(points: Point[], step = 7) {
  const path: Point[] = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const a = points[Math.max(0, i - 2)],
      b = points[i - 1],
      c = points[i],
      d = points[Math.min(points.length - 1, i + 1)]
    const n = Math.max(1, Math.round(distance(b, c) / step))
    for (let j = 1; j <= n; j++) {
      const t = j / n
      const at = (a: number, b: number, c: number, d: number) =>
        0.5 *
        (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
      path.push({ x: at(a.x, b.x, c.x, d.x), y: at(a.y, b.y, c.y, d.y) })
    }
  }
  return path
}

export function inWater(land: Landscape | undefined, p: Point, margin = 0) {
  return !!land?.water?.some(
    (o) =>
      p.x > o.x - margin && p.x < o.x + o.w + margin && p.y > o.y - margin && p.y < o.y + o.d + margin,
  )
}

// A rescue can send casualties and an ambulance to the western approach. The
// two reference crossings anchor routes for orders without a surveyed stop.
const reserved = [
  [22, 32],
  [23, 29],
  [21, 37],
  [20, 43],
  [24, 39],
  [12, 24],
  [12, 35],
  [12, 46],
  [27, 35],
  [50, 35],
]

export function generateBattlefield(map: number, site: Exclude<Site, 0>, seed: number, bounds: Bounds) {
  const theme = themes[map][site]
  const full = fieldBounds(map, 6, true, true)
  const rand = stirred(seed, 0x51)
  const between = (lo: number, hi: number) => lo + rand() * (hi - lo)
  const roll = (lo: number, hi: number) => Math.floor(between(lo, hi + 1))
  const sign = () => (rand() < 0.5 ? -1 : 1)
  const deal = <T>(list: readonly T[]) => {
    const cards = [...list]
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[cards[i], cards[j]] = [cards[j], cards[i]]
    }
    return cards
  }

  // --- Water. Lay the river first so that every road can find a bridge.
  const river: River | undefined =
    rand() < (theme.river ?? 0) ? (rand() < 0.6 ? 'across' : 'along') : undefined
  const water: Footprint[] = []
  const bridges: NonNullable<Landscape['bridges']> = []
  // The depot has a dug canal. Everywhere else the water finds its own way.
  const canal = map === 1
  const width = map === 2 ? roll(5, 7) : canal ? 8 : roll(6, 10)
  const drift = between(-0.3, 0.3),
    swing = canal ? 0 : between(2, 8),
    eddy = canal ? 0 : between(1, 4),
    phase = between(0, 6.28),
    wave = between(46, 95)
  const channel = river === 'across' ? between(56, 72) : 35 + sign() * between(21, 34)
  // Distance along the river in, position of its centre line out.
  function bed(t: number) {
    const from = river === 'across' ? 35 : 50
    return (
      channel +
      drift * (t - from) +
      swing * Math.sin(phase + (t * 6.28) / wave) +
      eddy * Math.sin(phase * 2 + (t * 6.28) / (wave * 0.41))
    )
  }
  // Keep a line on the bank where it starts. Only a crossing may cut the water.
  function ashore(path: Point[], half: number, side?: number) {
    if (!river) return path
    const across = river === 'across'
    const bank = side ?? Math.sign(across ? path[0].x - bed(path[0].y) : path[0].y - bed(path[0].x))
    return path.map((p) => {
      const t = across ? p.y : p.x
      // Ease away from a bend well before it, so that the line stays smooth.
      const edges = Array.from({ length: 21 }, (_, i) => i * 2 - 20).map(
        (d) => bank * bed(t + d) - Math.max(0, Math.abs(d) - 4) * 0.5,
      )
      const limit = bank * (Math.max(...edges) + width / 2 + half + 1.5)
      const at = across ? p.x : p.y
      const moved = bank > 0 ? Math.max(at, limit) : Math.min(at, limit)
      return across ? { x: moved, y: p.y } : { x: p.x, y: moved }
    })
  }
  const crossings: { t: number; half: number; kind: 'road' | 'rail' | 'foot' | 'ford' }[] = []

  // --- Roads. The through road wanders across the district. Its height at
  // each end and the bend in the middle come from the seed.
  const lane = 35 + sign() * between(2, 27)
  const bend = 35 + sign() * between(0, 19)
  const exit = 35 + sign() * between(3, 34)
  const roadWidth = map === 2 ? 3.4 : site === 1 || site === 5 ? 5 : 4
  const main: Point[] = [
    { x: full.left - 5, y: lane + sign() * between(3, 16) },
    { x: -14, y: lane },
    { x: between(16, 28), y: lane + (bend - lane) * 0.42 },
  ]
  if (river === 'across') {
    const t = Math.round(bend)
    const x = bed(t)
    main.push({ x: x - width / 2 - 7, y: t }, { x: x + width / 2 + 7, y: t })
    crossings.push({ t, half: roadWidth / 2 + 1.6, kind: 'road' })
  } else main.push({ x: between(46, 62), y: bend })
  main.push(
    { x: between(94, 106), y: bend + (exit - bend) * 0.7 },
    { x: full.right + 5, y: exit + sign() * between(2, 14) },
  )
  const through = curve(main)
  const roads: Road[] = [
    {
      width: roadWidth,
      path:
        river === 'along' ? ashore(curve(main, 3), roadWidth / 2, -Math.sign(channel - 35)) : through,
    },
  ]
  const roadAt = (x: number) => {
    const { path } = roads[0]
    let i = 1
    while (i < path.length - 1 && path[i].x < x) i++
    const a = path[i - 1],
      b = path[i]
    return a.y + ((x - a.x) / (b.x - a.x || 1)) * (b.y - a.y)
  }
  // Side roads leave at their own junctions: a crossroads, two staggered
  // turnings, a long fork, a single lane, or no turning at all.
  const span =
    river === 'across' ? [channel + sign() * between(17, 40)] : [between(2, 44), between(50, 98)]
  const arms = deal([-1, 1])
  const layout = rand()
  const junctions =
    layout < 0.26
      ? arms.map((side) => ({ side, x: span.at(-1)! })) // Crossroads
      : layout < 0.68
        ? arms.map((side, i) => ({ side, x: span[i % span.length] + between(-9, 9) })) // Staggered
        : [{ side: arms[0], x: span[Math.floor(rand() * span.length)] }] // Fork or T
  for (const { side, x } of junctions) {
    const y = roadAt(x)
    const end = side < 0 ? full.top - 5 : full.bottom + 5
    const lean = between(-62, 62)
    const path = [{ x, y }]
    let bridged = false
    if (river === 'along' && side === Math.sign(channel - 35)) {
      const t = Math.round(x + lean * 0.35)
      const at = bed(t)
      path.push(
        { x: t, y: at - side * (width / 2 + 6) },
        { x: t, y: at + side * (width / 2 + 6) },
        { x: t + lean * 0.6, y: end },
      )
      crossings.push({ t, half: 2.8, kind: 'road' })
      bridged = true
    } else
      path.push(
        { x: x + lean * between(0.1, 0.45), y: y + (end - y) * 0.32 },
        { x: x + lean * between(0.55, 0.9), y: y + (end - y) * 0.68 },
        { x: x + lean, y: end },
      )
    const line = curve(path, river && !bridged ? 3 : 7)
    roads.push({ width: map === 2 ? 2.2 : 3, path: bridged ? line : ashore(line, 1.5) })
  }
  // A back road sometimes shadows the main one on the far side of the fields.
  if (!river && rand() < 0.5) {
    const side = sign()
    const y = 35 + side * between(38, 52)
    roads.push({
      width: 2,
      path: curve([
        { x: full.left - 5, y: y + between(-9, 9) },
        { x: between(10, 30), y: y + between(-8, 8) },
        { x: between(60, 90), y: y + between(-8, 8) },
        { x: full.right + 5, y: y + between(-12, 12) },
      ]),
    })
  }

  // --- Rails run straight through the district on their own bridges.
  const rails: number[] = []
  if (theme.rails) {
    const turn = sign()
    let track = Math.round(35 + (river === 'along' ? -Math.sign(channel - 35) : turn) * between(15, 27))
    if (river === 'along') {
      const bank = Math.sign(track - channel)
      const edge = Math.max(bank * bed(full.left - 4), bank * bed(full.right + 4)) + width / 2 + 4
      track = Math.round(bank * Math.max(bank * track, edge))
    }
    for (let i = 0; i < theme.rails; i++) rails.push(track + 6 * i * Math.sign(track - 35))
    if (river === 'across') for (const t of rails) crossings.push({ t, half: 2.9, kind: 'rail' })
  }
  if (river) {
    const [lo, hi] =
      river === 'across' ? [full.top - 4, full.bottom + 4] : [full.left - 4, full.right + 4]
    // Never leave a stretch where the nearest dry crossing is a long detour.
    // A shallow ford or a footbridge breaks every gap over 32 metres.
    const middle = river === 'across' ? 35 : 50
    // A pickup or the default circle never lies under water.
    for (const [x, y] of reserved) {
      const [t, c] = river === 'across' ? [y, x] : [x, y]
      if (Math.abs(bed(t) - c) < width / 2 + 4 && !crossings.some((o) => Math.abs(o.t - t) < o.half - 1))
        crossings.push({ t, half: 4.2, kind: 'ford' })
    }
    let gap: number | undefined = 0
    while (gap != null) {
      const sorted = [lo, ...crossings.map((c) => c.t).sort((a, b) => a - b), hi]
      const i = sorted.findIndex((t, i) => i > 0 && t - sorted[i - 1] > 40)
      gap = i < 0 ? undefined : i
      if (gap != null) {
        const a = sorted[gap - 1],
          b = sorted[gap]
        // Work out from the middle so that the crossings used most are regular.
        const t = Math.round(b <= middle ? b - between(21, 30) : a + between(21, 30))
        crossings.push({
          t: Math.min(b - 8, Math.max(a + 8, t)),
          half: rand() < 0.5 ? 4.2 : 2.8,
          kind: 'foot',
        })
        if (crossings.at(-1)!.half > 4) crossings.at(-1)!.kind = 'ford'
      }
    }
    const strip = canal ? 5 : 2.5
    for (let t = lo; t < hi; t += strip) {
      // Remove the crossings from this stretch of the channel.
      let spans = [[t, Math.min(hi, t + strip)]]
      for (const c of crossings)
        spans = spans.flatMap(([a, b]) => {
          if (c.t + c.half <= a || c.t - c.half >= b) return [[a, b]]
          return [
            [a, c.t - c.half],
            [c.t + c.half, b],
          ].filter(([a, b]) => b - a > 0.05)
        })
      // The painted channel is as wide across its slope as on the level.
      const middle = bed(t + strip / 2)
      const slope = (bed(t + strip) - bed(t)) / strip
      const wide = width * Math.hypot(1, slope)
      for (const [a, b] of spans)
        water.push(
          river === 'across'
            ? { x: middle - wide / 2, y: a, w: wide, d: b - a }
            : { x: a, y: middle - wide / 2, w: b - a, d: wide },
        )
    }
    for (const { t, half, kind } of crossings) {
      // A deck reaches both banks along its whole width.
      const beds = [-half, -half / 2, 0, half / 2, half].map((d) => bed(t + d))
      const c = (Math.min(...beds) + Math.max(...beds)) / 2
      const slope = (bed(t + half) - bed(t - half)) / (half * 2)
      const span = width * Math.hypot(1, slope) + Math.max(...beds) - Math.min(...beds) + 5
      bridges.push({
        kind,
        along: river === 'across' ? 'x' : 'y',
        ...(river === 'across'
          ? { x: c - span / 2, y: t - half, w: span, d: half * 2 }
          : { x: t - half, y: c - span / 2, w: half * 2, d: span }),
      })
    }
  }
  const course: Point[] = []
  if (river)
    for (
      let t = river === 'across' ? full.top - 8 : full.left - 8;
      t <= (river === 'across' ? full.bottom : full.right) + 8;
      t += 4
    )
      course.push(river === 'across' ? { x: bed(t), y: t } : { x: t, y: bed(t) })
  const places: Place[] = []
  const thickets: NonNullable<Landscape['thickets']> = []
  const land: Landscape = {
    roads,
    rails,
    plots: [],
    places,
    thickets,
    ...(river ? { water, bridges, river: { width, path: course } } : {}),
  }
  const boxes: Box[] = []
  const banks: Bank[] = []
  const wet = (o: Footprint, margin: number) =>
    water.some(
      (r) =>
        o.x < r.x + r.w + margin &&
        o.x + o.w > r.x - margin &&
        o.y < r.y + r.d + margin &&
        o.y + o.d > r.y - margin,
    ) ||
    bridges.some(
      (r) => o.x < r.x + r.w + 1 && o.x + o.w > r.x - 1 && o.y < r.y + r.d + 1 && o.y + o.d > r.y - 1,
    )

  // --- Hills. Long ridges are chains of overlapping mounds. Buildings, roads
  // through a cutting and river banks all stay on level ground.
  const ridge = [2.1, 1.7, 4.3, 2.1][map]
  function bank(x: number, y: number, w: number, d: number, h: number) {
    // Keep every slope walkable and its projection unambiguous.
    const height = Math.min(h, Math.min(w, d) / 1.75)
    const o = { x: x - w, y: y - d, w: w * 2, d: d * 2 }
    if (water.some((r) => o.x < r.x + r.w && o.x + o.w > r.x && o.y < r.y + r.d && o.y + o.d > r.y))
      return false
    if (reserved.some(([a, b]) => ((a - x) / w) ** 2 + ((b - y) / d) ** 2 < 0.8)) return false
    if (
      boxes.some(
        (b) =>
          b.shell &&
          o.x < b.x + b.w + 1 &&
          o.x + o.w > b.x - 1 &&
          o.y < b.y + b.d + 1 &&
          o.y + o.d > b.y - 1,
      )
    )
      return false
    banks.push([x, y, w, d, height])
    return true
  }

  // Undergrowth costs the walking graph nothing, unlike a trunk. It slows a
  // runner and hides a crouching soldier, but never stops a bullet.
  function brush(x: number, y: number, radius: number) {
    if (inWater(land, { x, y }, radius) || onRoute(land, { x, y, w: 0, d: 0 }, radius * 0.7)) return
    thickets.push({ x, y, radius })
  }
  // Standing wheat in strips, with lanes where the tractor turns.
  function wheat(p: Footprint) {
    for (let i = 1.5; i < p.w - 1; i += 3) {
      if (Math.floor(i / 3) % 5 === 4) continue
      for (let j = 1.5; j < p.d - 1; j += 3)
        brush(p.x + i + between(-0.4, 0.4), p.y + j + between(-0.4, 0.4), 2.4)
    }
  }

  // --- Building tools shared by every feature.
  const homes = () => boxes.filter((o) => o.shell).length
  function add(o: Box, margin = 0.6) {
    if (
      o.x < full.left + 7 ||
      o.x + o.w > full.right - 7 ||
      o.y < full.top + 3 ||
      o.y + o.d > full.bottom - 3
    )
      return false
    if (reserved.some(([x, y]) => intersect({ x, y }, 0, 0, o, 2) !== Infinity)) return false
    // Every feature is a possible checkpoint. Keep its middle open.
    if (places.some((p) => intersect(p, 0, 0, o, 2.6) !== Infinity)) return false
    // The squad forms up behind this line. Keep walls and roofs off it.
    if (o.h > 2 && o.kind !== 'tree' && o.x < 15 && o.x + o.w > -3 && o.y < 50 && o.y + o.d > 20)
      return false
    if (wet(o, 1.4) || onRoute(land, o, margin) || !separated(boxes, o)) return false
    boxes.push(o)
    return true
  }
  function cover(kind: 'stone' | 'wood' | 'masonry', x: number, y: number, w: number, d: number) {
    return add({
      kind,
      x: x - w / 2,
      y: y - d / 2,
      w,
      d,
      h: kind === 'wood' ? 1.29 : kind === 'masonry' ? 2.45 : 1.04,
      integrity: durability(kind),
    })
  }
  function tree(x: number, y: number) {
    return add({ kind: 'tree', x, y, w: 0.75, d: 0.75, h: map === 2 ? 5 : 4.4 }, 0.4)
  }
  function home(x: number, y: number, w: number, d: number) {
    if (homes() >= theme.houses + 2) return false
    // Shift a house that would stand in the road or on a slope.
    for (let i = 0; i < 9; i++) {
      const r = i * 1.1,
        cx = Math.round(x + r * Math.cos(i * 2.4)),
        cy = Math.round(y + r * Math.sin(i * 2.4))
      const level = [cx - w / 2, cx, cx + w / 2].every((a) =>
        [cy - d / 2, cy, cy + d / 2].every((b) => elevation({ map, site, banks }, a, b) < 0.1),
      )
      if (level && add(building(0, cx, cy, w, d), 1)) return true
    }
    return false
  }
  // Sections of wall with a gap wide enough for two people between them.
  function wall(kind: 'stone' | 'masonry', a: Point, b: Point, skip = 0.2) {
    const across = Math.abs(b.x - a.x) > Math.abs(b.y - a.y)
    const length = across ? Math.abs(b.x - a.x) : Math.abs(b.y - a.y)
    const n = Math.max(1, Math.round(length / 9))
    const pitch = length / n
    const thick = kind === 'stone' ? 1 : 0.8
    for (let i = 0; i < n; i++) {
      if (rand() < skip) continue
      const at = (i + 0.5) * pitch
      const x = across ? Math.min(a.x, b.x) + at : a.x,
        y = across ? a.y : Math.min(a.y, b.y) + at
      cover(kind, x, y, across ? pitch - 2.6 : thick, across ? thick : pitch - 2.6)
    }
  }

  const features: Record<Kind, (x: number, y: number) => void> = {
    farm(x, y) {
      const flip = sign(),
        turn = sign()
      home(x - 7 * flip, y - 5 * turn, 10, 8)
      home(x + 8 * flip, y + 2 * turn, 8, roll(9, 12))
      wall('stone', { x: x - 15, y: y + 11 * turn }, { x: x + 15, y: y + 11 * turn })
      wall('stone', { x: x - 15 * flip, y: y - 9 }, { x: x - 15 * flip, y: y + 9 })
      cover('wood', x, y + 5 * turn, 2, 2)
      cover('wood', x - 4 * flip, y + 6 * turn, 2, 2)
      cover('wood', x + 1 * flip, y - 11 * turn, 5, 2)
      for (let i = 0; i < 3; i++) tree(x + between(-15, 15), y - 14 * turn + between(-2, 2))
    },
    hamlet(x, y) {
      const n = Math.min(5, theme.houses + 2 - homes())
      const start = rand() * 6.28
      for (let i = 0; i < n; i++) {
        const a = start + (i * 6.28) / n
        const x1 = x + 16 * Math.cos(a),
          y1 = y + 14 * Math.sin(a)
        home(x1, y1, roll(8, 12), roll(7, 9))
        if (i % 2) cover('stone', x + 7 * Math.cos(a + 0.6), y + 7 * Math.sin(a + 0.6), 5, 1)
        else cover('stone', x + 24 * Math.cos(a + 0.5), y + 20 * Math.sin(a + 0.5), 1, 6)
      }
      cover('stone', x - 1, y + 5, 2, 2)
      cover('wood', x + 5, y + 3, 2, 2)
      cover('wood', x - 5, y - 3, 2, 2)
      for (let i = 0; i < 4; i++) tree(x + between(-22, 22), y + between(-20, 20))
    },
    chapel(x, y) {
      const flip = sign()
      home(x - 7 * flip, y, 8, 12)
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++)
          if (rand() < 0.8) cover('stone', x + flip * (3 + 4 * i), y - 5 + 5 * j, 1.5, 0.7)
      wall('stone', { x: x - 14, y: y - 11 }, { x: x + 15, y: y - 11 }, 0.25)
      wall('stone', { x: x - 14, y: y + 11 }, { x: x + 15, y: y + 11 }, 0.25)
      for (const d of [-1, 1]) tree(x + 14 * flip, y + d * 7)
    },
    compound(x, y) {
      const w = roll(15, 18),
        d = roll(12, 15)
      const flip = sign()
      wall('masonry', { x: x - w, y: y - d }, { x: x + w, y: y - d }, 0.12)
      wall('masonry', { x: x - w, y: y + d }, { x: x + w, y: y + d }, 0.12)
      wall('masonry', { x: x - w, y: y - d }, { x: x - w, y: y + d }, 0.25)
      wall('masonry', { x: x + w, y: y - d }, { x: x + w, y: y + d }, 0.25)
      home(x + 6 * flip, y - 4, 12, 8)
      if (map === 1 || map === 3) home(x - 8 * flip, y + 5, 8, 7)
      for (let i = 0; i < 6; i++) cover('wood', x + roll(-w + 4, w - 4), y + roll(-d + 3, d - 3), 2, 2)
    },
    checkpoint(x, y) {
      const flip = sign()
      const road = roadAt(x)
      const level = Math.abs(road - y) < 9 ? road : y
      for (const i of [-1, 1]) {
        cover('stone', x + i * 5, level - roadWidth / 2 - 2.4, 5, 1)
        cover('stone', x + i * 5 + 3 * flip, level + roadWidth / 2 + 2.4, 5, 1)
        cover('stone', x + i * 9, level + i * 8, 1, 6)
      }
      home(x + 2, level + flip * 11, 7, 7)
      cover('wood', x - 7, level + flip * 10, 2, 2)
      cover('wood', x + 9, level - flip * 9, 2, 2)
    },
    freight(x, y) {
      for (let j = -1; j <= 1; j++) {
        const shift = between(-3, 3)
        for (let i = -2; i <= 2; i++) {
          if (rand() < 0.22) continue
          const long = rand() < 0.45
          cover('wood', x + i * 7 + shift, y + j * 8, long ? 5 : 2, 2)
        }
      }
      if (rand() < 0.7) home(x + sign() * 4, y + sign() * 16, 14, 8)
      else cover('masonry', x, y - 15, 9, 0.8)
    },
    ruin(x, y) {
      // A roofless hall with doorways on every side. Bullets need a gap.
      for (const [dx, dy, w, d] of [
        [-6, -6, 6, 0.7],
        [4.5, -6, 5, 0.7],
        [-4, 6, 5, 0.7],
        [6, 6, 6, 0.7],
        [-9, -1.5, 0.7, 6],
        [9, 1.5, 0.7, 6],
      ])
        if (rand() < 0.88) cover('masonry', x + dx, y + dy, w, d)
      cover('stone', x + 4.6 * sign(), y + between(-1.5, 1.5), 1.4, 2.4)
      cover('stone', x + 13, y - 5, 4, 1)
      cover('stone', x - 13, y + 5, 4, 1)
      cover('masonry', x + between(-3, 3), y + 11.5, 7, 0.8)
    },
    quarry(x, y) {
      // Spoil heaps leave four ways in. The floor has rocks and loaded skips.
      const start = rand() * 6.28
      for (let i = 0; i < 4; i++) {
        const a = start + i * 1.57
        bank(x + 17 * Math.cos(a), y + 15 * Math.sin(a), 9, 8, ridge + 0.6)
      }
      for (let i = 0; i < 7; i++) {
        const a = rand() * 6.28,
          r = between(3, 12)
        const wide = roll(2, 4)
        cover(i % 3 ? 'stone' : 'wood', x + r * Math.cos(a), y + r * Math.sin(a), wide, 2)
      }
    },
    orchard(x, y) {
      land.plots.push({ x: x - 15, y: y - 12, w: 30, d: 24, crop: 'orchard' })
      for (let i = -3; i <= 3; i++)
        for (let j = -2; j <= 2; j++) if (rand() < 0.86) tree(x + i * 4.4, y + j * 4.8)
      wall('stone', { x: x - 16, y: y - 13 }, { x: x + 16, y: y - 13 }, 0.35)
      wall('stone', { x: x - 17, y: y - 12 }, { x: x - 17, y: y + 12 }, 0.35)
      cover('wood', x + 17, y + between(-6, 6), 2, 2)
    },
    wood(x, y) {
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4,
          r = 3.4 * Math.sqrt(i + 1.4)
        tree(x + r * Math.cos(a) + between(-1, 1), y + r * Math.sin(a) + between(-1, 1))
      }
      for (let i = 0; i < 22; i++) brush(x + between(-14, 14), y + between(-13, 13), between(1.8, 3))
      cover('wood', x + between(-9, 9), y + between(-9, 9), 6, 1.2)
      cover('stone', x + 13 * sign(), y + between(-6, 6), 1, 5)
    },
    hill(x, y) {
      const lean = between(-0.7, 0.7)
      for (let i = -1; i <= 1; i++)
        bank(x + i * 11, y + i * 11 * lean, 15, between(11, 13), ridge * (i ? 0.85 : 1))
      // Old trenches face both approaches, so either side can use the crest.
      for (const side of [-1, 1]) {
        cover('stone', x + side * 7, y - 4 + side * 7 * lean, 1, 5)
        cover('stone', x + side * 6, y + 5 + side * 7 * lean, 5, 1)
      }
      for (let i = 0; i < 4; i++) tree(x + between(-16, 16), y + between(-11, 11))
    },
    sawmill(x, y) {
      const flip = sign()
      for (let i = -1; i <= 1; i++)
        cover('wood', x + 8 * flip + between(-1, 1), y + i * 5, roll(7, 10), 2)
      home(x - 7 * flip, y - 3, 11, 8)
      cover('wood', x - 6 * flip, y + 7, 6, 2)
      cover('wood', x - 15 * flip, y + 4, 2, 2)
      cover('wood', x + 2, y - 11, 7, 2)
      cover('wood', x + 3, y + 12, 7, 2)
    },
    gardens(x, y) {
      for (let i = -1; i <= 1; i++) {
        land.plots.push({ x: x + i * 11 - 4.5, y: y - 10, w: 9, d: 20 })
        for (const d of [-1, 1]) {
          cover('stone', x + i * 11, y + d * 11.5, 7, 1)
          if (i < 1) cover('stone', x + i * 11 + 5.5, y + d * 5.5, 1, 6)
        }
      }
      cover('wood', x + sign() * 6, y + 3, 2, 2)
      home(x + 11 * sign(), y, 8, 7)
    },
    boulders(x, y) {
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + rand(),
          r = 4.1 * Math.sqrt(i + 1.4)
        cover('stone', x + r * Math.cos(a), y + r * Math.sin(a), roll(2, 4), roll(1, 3))
      }
      for (let i = 0; i < 3; i++) tree(x + between(-12, 12), y + between(-12, 12))
    },
  }

  // --- Settle the district. Every feature gets its own ground, spread over
  // the area that both teams reach, and a lane to the nearest road.
  function register(kind: Kind, x: number, y: number) {
    const named = kind !== 'hill' && kind !== 'boulders' && kind !== 'wood' && rand() < 0.5
    let name = ''
    for (
      let i = 0;
      i < 24 && (!name || places.some((p) => p.name.split(' ')[0] === name.split(' ')[0]));
      i++
    ) {
      const what = titles[kind][Math.floor(rand() * titles[kind].length)]
      const list = named || i > 7 ? surnames : quarters
      name = list[Math.floor(rand() * list.length)] + ' ' + what
    }
    places.push({ kind, x: Math.round(x), y: Math.round(y), radius: reach[kind], name })
  }
  const required = theme.always.length
  const kinds = [...theme.always, ...deal(theme.also)]
  const core = { left: 24, right: 100, top: -8, bottom: 78 }
  for (const [i, kind] of kinds.entries()) {
    let best = -Infinity,
      spot: Point | undefined
    for (let j = 0; j < 46; j++) {
      const inner = i < 6
      const x = inner ? between(core.left, core.right) : between(full.left + 24, full.right - 24)
      let y = inner ? between(core.top, core.bottom) : between(full.top + 20, full.bottom - 20)
      const along = kind === 'checkpoint' && inner
      if (along) y = roadAt(x)
      const gap = Math.min(
        ...places.map((p) => distance(p, { x, y }) - p.radius - reach[kind]),
        x < 24 && Math.abs(y - 35) < 30 ? distance({ x: 6, y: 35 }, { x, y }) - reach[kind] - 16 : 99,
      )
      if (gap < -4) continue
      const r = reach[kind] * 0.55
      const probe = { x: x - r, y: y - r, w: r * 2, d: r * 2 }
      const off = along ? 0 : Number(onRoute(land, probe, 0)) * 7 + Number(wet(probe, 2)) * 26
      const score = between(0, 9) - off - Math.max(0, gap - 14) * 0.25
      if (score > best) {
        best = score
        spot = { x, y }
      }
    }
    if (!spot && i >= required) continue
    if (!spot) spot = { x: between(core.left + 10, core.right - 8), y: between(core.top, core.bottom) }
    register(kind, spot.x, spot.y)
  }
  // The lanes come before the buildings, which then leave them open.
  for (const p of places) {
    if (p.kind === 'checkpoint' || p.kind === 'wood' || p.kind === 'hill' || p.kind === 'boulders')
      continue
    let near: Point | undefined
    for (const { path } of roads.slice(0, 3))
      for (const q of path) if (!near || distance(p, q) < distance(p, near)) near = q
    if (!near || distance(p, near) < 13 || distance(p, near) > 58) continue
    const elbow = {
      x: p.x * 0.4 + near.x * 0.6 + between(-5, 5),
      y: p.y * 0.4 + near.y * 0.6 + between(-5, 5),
    }
    // Stop at the gate. The yard itself stays free for buildings.
    const t = 1 - (p.radius * 0.72) / distance(p, near)
    const gate = { x: near.x + (p.x - near.x) * t, y: near.y + (p.y - near.y) * t }
    const path = curve([near, elbow, gate], 6)
    if (path.some((q) => inWater(land, q, 3))) continue
    roads.push({ width: 1.8, path })
  }
  // Give the wooded and rocky heights their slopes before anything is built.
  for (const p of places) if (p.kind === 'hill' || p.kind === 'quarry') features[p.kind](p.x, p.y)
  for (const p of places) if (p.kind !== 'hill' && p.kind !== 'quarry') features[p.kind](p.x, p.y)

  // Parapets shelter the people who cross a road or railway bridge.
  for (const { x, y, w, d, along, kind } of bridges) {
    if (kind === 'ford') continue
    for (const side of [0, 1]) {
      const o: Box =
        along === 'x'
          ? { kind: 'stone', x: x + 1.5, y: side ? y + d : y - 0.5, w: w - 3, d: 0.5, h: 1.04 }
          : { kind: 'stone', x: side ? x + w : x - 0.5, y: y + 1.5, w: 0.5, d: w && d - 3, h: 1.04 }
      o.integrity = durability('stone')
      if (
        reserved.every(([a, b]) => intersect({ x: a, y: b }, 0, 0, o, 2) === Infinity) &&
        // Two bridges can meet. Neither blocks the deck of the other.
        !bridges.some(
          (r) =>
            (r.x !== x || r.y !== y) &&
            o.x < r.x + r.w &&
            o.x + o.w > r.x &&
            o.y < r.y + r.d &&
            o.y + o.d > r.y,
        ) &&
        separated(boxes, o)
      )
        boxes.push(o)
    }
  }

  // Wagons stand on the sidings. No two gaps line up across the tracks.
  for (const [i, y] of rails.entries())
    for (let x = full.left + 12 + i * 6 + between(0, 8); x < full.right - 14; x += between(13, 24)) {
      const flat = rand() < 0.45
      const o: Box = {
        kind: flat ? 'wood' : 'masonry',
        x,
        y: y - 1.2,
        w: 9,
        d: 2.4,
        h: flat ? 1.29 : 2.45,
        integrity: durability(flat ? 'wood' : 'masonry'),
      }
      const lane = { ...land, rails: [] }
      if (
        !wet(o, 2) &&
        !onRoute(lane, o, 2) &&
        separated(boxes, o) &&
        reserved.every(([x, y]) => intersect({ x, y }, 0, 0, o, 2.5) === Infinity) &&
        !(x < 15 && x > -12 && y > 20 && y < 50)
      )
        boxes.push(o)
    }
  // Break up the long view down the through road. Each barrier closes one
  // side of the carriageway and leaves the other open to people on foot.
  let side = sign()
  for (let x = full.left + 26 + between(0, 14); x < full.right - 14; x += between(26, 36)) {
    const y = roadAt(x) + side * roadWidth * 0.32
    side = -side
    const o: Box = {
      kind: map === 1 || map === 3 ? 'wood' : 'stone',
      x: x - 0.75,
      y: y - 1.3,
      w: 1.5,
      d: 2.6,
      h: map === 1 || map === 3 ? 1.29 : 1.04,
      integrity: durability(map === 1 || map === 3 ? 'wood' : 'stone'),
    }
    if (
      !wet(o, 2) &&
      separated(boxes, o) &&
      reserved.every(([x, y]) => intersect({ x, y }, 0, 0, o, 2.5) === Infinity)
    )
      boxes.push(o)
  }

  // --- Rolling ground between the features.
  for (let i = 0; i < theme.hills * 2.4; i++) {
    const x = between(full.left, full.right),
      y = between(full.top, full.bottom)
    if (places.some((p) => p.kind !== 'wood' && distance(p, { x, y }) < p.radius + 3)) continue
    const w = between(9, 17),
      d = between(8, 13),
      h = ridge * between(0.4, 1)
    if (!bank(x, y, w, d, h) || rand() < 0.45) continue
    const lean = between(-0.8, 0.8)
    bank(x + w * 0.9, y + w * 0.9 * lean, w * 0.9, d, h * 0.9)
  }
  let wheatfields = 0
  if (map === 0)
    for (let i = 0; i < 26; i++) {
      const w = roll(16, 28),
        d = roll(13, 24)
      const x = between(full.left, full.right - w),
        y = between(full.top, full.bottom - d)
      const plot = { x, y, w, d }
      if (
        land.plots.some(
          (p) => x < p.x + p.w + 2 && x + w > p.x - 2 && y < p.y + p.d + 2 && y + d > p.y - 2,
        )
      )
        continue
      if (onRoute(land, plot, 0.5) || wet(plot, 2)) continue
      const crop = wheatfields < 3 && w * d < 520
      land.plots.push(crop ? { ...plot, crop: 'wheat' } : plot)
      if (crop) {
        wheatfields++
        wheat(plot)
      }
      if (rand() < 0.6) wall('stone', { x, y: y - 1 }, { x: x + w, y: y - 1 }, 0.3)
      if (rand() < 0.4) wall('stone', { x: x - 1, y }, { x: x - 1, y: y + d }, 0.3)
    }
  // Shelter belts, copses and lone pines.
  for (let i = 0; i < theme.woods * 2.2; i++) {
    const x = between(full.left + 8, full.right - 8),
      y = between(full.top + 6, full.bottom - 6)
    const belt = map !== 2 && rand() < 0.5
    const lean = between(-0.5, 0.5)
    for (let j = 0; j < (map === 2 ? 5 : 4); j++)
      tree(belt ? x + j * 4 : x + between(-7, 7), belt ? y + j * 4 * lean : y + between(-6, 6))
  }
  // No approach should be a shooting gallery. Walk the whole district and put
  // something solid wherever the nearest cover is more than a short dash away.
  const cells: Point[] = []
  for (let x = full.left + 11; x < full.right - 9; x += 11)
    for (let y = full.top + 9; y < full.bottom - 6; y += 11)
      cells.push({ x: x + between(-5, 5), y: y + between(-5, 5) })
  const industrial = map === 1 || map === 3
  function shelter(x: number, y: number) {
    const draw = rand(),
      a = sign(),
      b = sign()
    if (industrial ? draw < 0.5 : draw < 0.18) {
      // Stacked goods, or a cart and its load.
      const long = rand() < 0.4
      if (!cover('wood', x, y, long ? 5 : 2, 2)) return false
      cover('wood', x + a * (long ? 6 : 4), y + b * between(0, 2), 2, 2)
      if (rand() < 0.4) cover('wood', x + a * 2, y + b * 5, 2, 2)
    } else if (map === 2 && draw < 0.75) {
      if (!cover('stone', x, y, roll(2, 4), roll(2, 3))) return false
      cover('stone', x + a * between(5, 7), y + b * between(2, 5), roll(2, 3), roll(1, 2))
    } else if (draw < 0.72) {
      // Two sides of an old enclosure.
      if (!cover('stone', x, y, 6, 1)) return false
      cover('stone', x + a * 5.2, y + b * 5, 1, 6)
    } else {
      // A broken field wall with room to pass between the sections.
      const upright = rand() < 0.5
      const at = (i: number) =>
        upright ? cover('stone', x, y + i * 8.5, 1, 5) : cover('stone', x + i * 8.5, y, 5, 1)
      if (!at(0)) return false
      at(1)
      if (rand() < 0.5) at(-1)
    }
    return true
  }
  for (const { x, y } of deal(cells)) {
    const inner = x > -6 && x < 112 && y > -18 && y < 88
    const start = x < 34 && x > 0 && y > 8 && y < 62
    const gap = start ? 5 : inner ? 8 : 14
    if (boxes.some((o) => o.kind !== 'tree' && intersect({ x, y }, 0, 0, o, gap) !== Infinity)) continue
    for (let i = 0; i < 3; i++) if (shelter(x + between(-3, 3), y + between(-3, 3))) break
  }

  // Orders send people to the middle of a landmark. Make sure that it is dry and
  // that a man can walk away from it, or move it to the nearest spot that is.
  function open(p: Point, radius: number) {
    if (inWater(land, p, 2.5) || !clear(boxes, p, p, 0, 1.2)) return false
    const near = boxes.filter((o) => intersect(p, 0, 0, o, radius + 20) !== Infinity)
    const seen = new Set(['0,0'])
    const steps = [[0, 0]]
    for (const [i, j] of steps) {
      if (Math.hypot(i, j) * 3 > radius + 10) return true
      const from = { x: p.x + i * 3, y: p.y + j * 3 }
      for (const [a, b] of [
        [i + 1, j],
        [i - 1, j],
        [i, j + 1],
        [i, j - 1],
      ]) {
        const key = a + ',' + b
        const to = { x: p.x + a * 3, y: p.y + b * 3 }
        if (seen.has(key) || inWater(land, to) || !clear(near, from, to, 0, 0.55)) continue
        seen.add(key)
        steps.push([a, b])
      }
    }
    return false
  }
  for (const p of places) {
    if (open(p, p.radius)) continue
    search: for (let far = 3; far < p.radius + 9; far += 3)
      for (let i = 0; i < 12; i++) {
        const q = {
          x: Math.round(p.x + Math.cos((i * Math.PI) / 6) * far),
          y: Math.round(p.y + Math.sin((i * Math.PI) / 6) * far),
        }
        if (!open(q, p.radius)) continue
        Object.assign(p, q)
        break search
      }
  }

  // Extending a contract reveals more ground without renumbering the houses
  // already on the survey: the smallest field comes first in the list.
  const visible = (o: Box, b: Bounds) =>
    o.x >= b.left + 5 && o.x + o.w <= b.right - 5 && o.y >= b.top + 2 && o.y + o.d <= b.bottom - 2
  const rings = [1, 2, 3, 4, 5, 6].map((tier) => fieldBounds(map, tier, true, true))
  const ring = (o: Box) => {
    const i = rings.findIndex((b) => visible(o, b))
    return i < 0 ? 6 : i
  }
  const sorted = boxes
    .map((o) => ({ o, i: ring(o) }))
    .sort((a, b) => a.i - b.i)
    .map(({ o }) => o)
  return { boxes: sorted.filter((o) => visible(o, bounds)), banks, land }
}
