import { animatedPose } from './animation'
import { altitude, elevation, foundation, inside, intersect, storey, type Point } from './arena'
import { mix, offset, type Limb, type Vec } from './body'
import type { Wound } from './care'
import { clamp, random } from './model'
import type { Battle, Unit } from './sim'
import { fieldKit } from './wardrobe'

// Cosmetic data is rebuilt from the impact tick on resume. It uses its
// own random stream and never holds a reference to a mutable casualty.
type Sample = { start: Vec; end: Vec }
export type Remnant = Sample & {
  kind: Limb | 'helmet'
  tint: number
  skin: number
  rolled: boolean
  lift: number
}
interface Release extends Remnant {
  time: number
  side: number
  frames: Sample[]
}
export interface Spray extends Point {
  z: number
  time: number
  side: number
  lift: number
  angle: number
  strength: number
  seed: number
  burn: number
  blood: boolean
}
export interface Pool extends Point {
  side: number
  time: number
  size: number
  until?: number
  id: number
}
export type Stain = [x: number, y: number, lift: number, size: number]
const scenes = new WeakMap<Battle, { pieces: Release[]; sprays: Spray[]; pools: Pool[] }>()
function scene(b: Battle) {
  let state = scenes.get(b)
  if (!state) scenes.set(b, (state = { pieces: [], sprays: [], pools: [] }))
  return state
}
export const releases = (b: Battle): readonly Release[] => scenes.get(b)?.pieces ?? []
export const sprays = (b: Battle): readonly Spray[] => scenes.get(b)?.sprays ?? []
export const pools = (b: Battle): readonly Pool[] => scenes.get(b)?.pools ?? []

export function graphicEffects() {
  try {
    return localStorage.getItem('blackridge.gore') !== 'off'
  } catch {
    return true
  }
}

export function injuryEffect(w: Wound) {
  if (w.severed) return 'Amputation'
  if (w.blunt) return w.burn ? 'Flash burn' : undefined
  if (
    w.part === 'head' &&
    w.region !== 'neck' &&
    (w.severity >= 1.05 || (w.severity >= 0.6 && w.organs?.includes('Brain')))
  )
    return 'Open skull'
  if (w.part === 'abdomen' && w.severity >= 0.6 && (w.organs?.length || w.severity >= 0.87))
    return 'Evisceration'
  if (w.part === 'torso' && w.severity >= 0.79 && w.organs?.length) return 'Open chest'
  return w.burn ? 'Flash burn' : undefined
}

export function traumaCues(b: Battle) {
  return b.units
    .flatMap((u) =>
      u.wounds.flatMap((w) => {
        const effect = injuryEffect(w)
        if (!effect) return []
        return [{ id: u.s.id, name: u.s.name, time: w.time, angle: w.angle, effect, limb: w.limb }]
      }),
    )
    .sort((a, b) => a.time - b.time)
}
export type TraumaCue = ReturnType<typeof traumaCues>[number]

const rate = 60
// A lower limb is a short rigid link with two contact points. Integrate
// once, while the walls and the release pose are still those of the hit.
function toss(b: Battle, limb: Remnant, angle: number, toss: number): Sample[] {
  const { start, end, lift } = limb
  const length = Math.hypot(...start.map((v, i) => v - end[i]))
  const points = [
    { p: start, v: [0, 0, 0] as Vec },
    { p: end, v: [0, 0, 0] as Vec },
  ]
  const radius = limb.kind === 'helmet' ? 0.097 : limb.kind.endsWith('leg') ? 0.084 : 0.058
  const nearby = b.boxes.filter(
    (o) => o.integrity !== 0 && intersect({ x: start[0], y: start[1] }, 0, 0, o, 6) === 0,
  )
  const walls = nearby.map((o) => ({ o, base: foundation(b.terrain, o) }))
  for (const [i, node] of points.entries()) {
    const spin = i === 0 ? 1 : -1
    node.v = [
      Math.cos(angle) * toss - Math.sin(angle) * spin,
      Math.sin(angle) * toss + Math.cos(angle) * spin,
      1.72 + spin * 0.83,
    ]
  }
  const frames: Sample[] = [{ start, end }]
  for (let step = 1; step <= rate * 2; step++) {
    const last = points.map((node) => node.p)
    for (const n of points) {
      n.v[2] -= 9.81 / rate
      n.p = offset(n.p, n.v[0] / rate, n.v[1] / rate, n.v[2] / rate)
    }
    for (let solve = 0; solve < 5; solve++) {
      const [a, c] = points
      const d = Math.hypot(...a.p.map((x, i) => x - c.p[i]))
      const correction = 0.5 * (1 - length / Math.max(d, 1e-6))
      const [p, q] = [a.p, c.p]
      a.p = mix(p, q, correction)
      c.p = mix(q, p, correction)
      for (const n of points) {
        let [x, y, z] = n.p
        x = clamp(x, 0.04, 99.96)
        y = clamp(y, 0.04, 69.96)
        const ground = elevation(b.terrain, x, y)
        const deck = lift >= storey / 2 && b.environment?.homes.some((h) => inside(h, { x, y }))
        let floor = ground + (deck ? storey : 0)
        for (const { o, base } of walls) {
          if (o.part === 'deck' || z + radius < base || z - radius >= base + o.h) continue
          const dx = x - o.x - o.w / 2,
            dy = y - o.y - o.d / 2
          const ex = o.w / 2 + radius - Math.abs(dx),
            ey = o.d / 2 + radius - Math.abs(dy)
          if (ex <= 0 || ey <= 0) continue
          if (z > base + o.h - 0.035) floor = Math.max(floor, base + o.h)
          else if (ex < ey) x += dx < 0 ? -ex : ex
          else y += dy < 0 ? -ey : ey
        }
        n.p = [x, y, Math.max(z, floor + radius)]
      }
    }
    for (const [i, n] of points.entries()) {
      const old = n.v
      n.v = n.p.map((p, k) => clamp((p - last[i][k]) * rate, -5, 5)) as Vec
      if (old[2] < 0 && n.v[2] > old[2] + 0.025) {
        n.v[0] *= 0.72
        n.v[1] *= 0.72
        n.v[2] = Math.max(n.v[2], -old[2] * 0.23)
      }
    }
    frames.push({ start: points[0].p, end: points[1].p })
    if (step > 24 && points.every((n) => Math.hypot(...n.v) < 0.07)) break
  }
  return frames
}

export function flightAt(p: Release, time: number): Sample {
  const tick = clamp((time - p.time) * rate, 0, p.frames.length - 1)
  const i = Math.floor(tick)
  const a = p.frames[i],
    c = p.frames[i + 1]
  return c ? { start: mix(a.start, c.start, tick - i), end: mix(a.end, c.end, tick - i) } : a
}

export function recordInjury(b: Battle, u: Unit, w: Wound, hit: Point & { z: number }) {
  const state = scene(b)
  const seed = Math.imul(b.tick + 1, 8191) ^ Math.imul(u.s.id + 1, 197) ^ u.wounds.length
  const lift = u.lift ?? 0
  const kind = w.severed ? w.limb : injuryEffect(w) === 'Open skull' ? 'helmet' : undefined
  if (!w.blunt || w.burn)
    state.sprays.push({
      x: hit.x,
      y: hit.y,
      z: hit.z,
      lift,
      time: w.time,
      angle: w.angle,
      side: u.side,
      seed,
      burn: w.burn ?? 0,
      blood: !w.blunt,
      strength: kind ? 1.34 : clamp(w.severity * 1.12, 0.12, 1.18),
    })
  if (!kind) return
  if (
    u.wounds.some(
      (v) =>
        v !== w && (kind === 'helmet' ? injuryEffect(v) === 'Open skull' : v.severed && v.limb === kind),
    )
  )
    return
  const p = animatedPose(b.terrain, u, b.time)
  const kit = fieldKit(u.s, u.side)
  const l = p.limbs[kind.startsWith('left') ? 0 : 1]
  const c = Math.cos(p.angle),
    s = Math.sin(p.angle)
  const world = ([x, y, z]: Vec): Vec => [
    u.x + c * x - s * y,
    u.y + s * x + c * y,
    altitude(b.terrain, u) + z,
  ]
  const leg = kind.endsWith('leg')
  const piece: Remnant = {
    kind,
    skin: u.s.face,
    rolled: kit.rolled,
    lift,
    tint: kind === 'helmet' ? kit.hat : leg ? kit.trousers : kit.shirt,
    start: world(kind === 'helmet' ? offset(p.head, 0, 0, 0.095) : leg ? l.knee : l.elbow),
    end: world(kind === 'helmet' ? offset(p.head, 0, 0, 0.18) : leg ? l.boot : l.hand),
  }
  const rng = random(seed)
  const frames = toss(b, piece, w.angle + 0.9 * (rng() - 0.5), 1.9 + 1.65 * rng())
  state.pieces.push({ ...piece, time: b.time, side: u.side, frames })
}

// Pools stop spreading at treatment and remain where they formed. A
// dragged casualty leaves a trail instead of taking a puddle along.
export function recordPool(b: Battle, u: Unit) {
  if (!u.down || !u.wounds.length) return
  const list = scene(b).pools
  const prev = list.findLast((p) => p.id === u.s.id)
  const moving = prev && Math.hypot(prev.x - u.x, prev.y - u.y) > 0.29
  const stop =
    u.evacuatedAt != null || u.bleeding <= 0.05 || (u.treatedAt != null && u.treatedAt >= u.woundTime)
  if (prev && (stop || moving)) prev.until ??= b.time
  if (stop || (prev && !moving) || !u.wounds.some((w) => !w.blunt)) return
  list.push({
    x: u.x,
    y: u.y,
    lift: u.lift,
    side: u.side,
    id: u.s.id,
    time: b.time,
    size: clamp(0.49 + 0.21 * u.bleeding, 0.48, 1.18),
  })
}
export function poolSize(p: Pool, time: number) {
  return p.size * (0.18 + 0.82 * Math.sqrt(clamp((Math.min(p.until ?? time, time) - p.time) / 7, 0, 1)))
}

export function remains(b: Battle) {
  const old = b.plan.sector
  const pieces: Remnant[] = [...(old?.remains ?? [])]
  const stains: Stain[] = [...(old?.blood ?? [])]
  const round = (n: number) => Math.round(n * 1000) / 1000
  for (const p of releases(b)) {
    const { kind, skin, tint, rolled } = p
    const { start, end } = p.frames.at(-1)!
    const lift = start[2] - elevation(b.terrain, start[0], start[1]) > storey / 2 ? storey : 0
    pieces.push({
      kind,
      skin,
      tint,
      rolled,
      lift,
      start: start.map(round) as Vec,
      end: end.map(round) as Vec,
    })
  }
  for (const p of pools(b))
    stains.push([round(p.x), round(p.y), p.lift ?? 0, round(poolSize(p, b.time))])
  return {
    ...(pieces.length ? { remains: pieces.slice(-32) } : {}),
    ...(stains.length ? { blood: stains.slice(-96) } : {}),
  }
}
