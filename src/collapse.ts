import { detachedLengths } from './rupture'
import { footprintLocal, orient, rotate, solid, stopTurning } from './tumble'
import { reach, sweepPrism, corners, thickness } from './prism'
import { advanceDebris } from './debris'
import {
  fileBoxes,
  altitude,
  inside,
  elevation,
  foundation,
  intersect,
  storey,
  type Box,
  type CoverState,
  type Point,
} from './arena'
import { loadSnapshot, type LoadSnapshot } from './structure'
import { bodyHit } from './body'
import { cancelAid } from './care'
import { includesSection, sectionAt, splitSection } from './destruction'
import { clamp, random } from './model'
import { hz, type Battle, type Unit } from './sim'

type Source = { tick: number; shooter: number; shot: number; contact: number }
export type Pending = { due: number; section: number; source: Source } & (
  | { roof: Box; span: NonNullable<Box['roof']>; frame?: Box['frame'] }
  | { wall: CoverState; load: number }
)
export type Fragment = Point & {
  z: number
  vx: number
  vy: number
  vz: number
  angle: number
  generation?: number
  sectionShape?: import('./sectionCut').Section
  split?: import('./fragmentation').Split
  spin: number
  rotation?: [number, number, number, number]
  rollRate?: number
  pitchRate?: number
  width: number
  depth: number
  mass: number
  resting: boolean
  bounced: boolean
}
export type Collapse = {
  tick: number
  source: Source
  area: Box
  section: number
  cause: 'Impact' | 'Support' | 'Roof' | 'Header'
  support?: { before: number; load: number; wall: Point; marks: number }
  loads?: LoadSnapshot
  splits?: number
  shotHits?: number
  contacts: number
  fragments: Fragment[]
  strikes: { tick: number; unit: number; region: string; speed: number }[]
  settled?: number
}

export function removeSection(b: Battle, box: Box, survivors: Box[]) {
  b.boxes.splice(b.boxes.indexOf(box), 1, ...survivors)
  fileBoxes(b.boxes)
  b.dirty = true
  for (const unit of b.units) {
    if (unit.mind.shelter !== box) continue
    // Anchor a shelter to its section, even when the gap is narrower than
    // two soldiers' stand-off distances from the new ends.
    const section = unit.cover && sectionAt(box, unit.cover)
    const survivor = survivors.find((o) => unit.cover && sectionAt(o, unit.cover) === section)
    unit.mind.shelter = survivor
    if (!survivor) {
      unit.cover = undefined
      unit.mind.coverKind = ''
      unit.path = []
      unit.nextCover = 0
    }
    unit.nextThink = 0
  }
}

// Loose material has an independent random stream. Its motion must never
// advance the RNG used for decisions, ammunition failures or aim.
function release(
  b: Battle,
  area: Box,
  section: number,
  source: Source,
  cause: Collapse['cause'],
  support?: Collapse['support'],
) {
  const rand = random(b.plan.mission.seed ^ (b.tick * 37813) ^ (b.collapses.length * 19793))
  const fragments: Fragment[] = []
  const roof = cause === 'Roof',
    vertical = area.d > area.w
  const brick = area.kind === 'masonry'
  const cols = roof ? 3 : 4,
    rows = roof ? Math.ceil(area.d / 0.74) : 4
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = (i + 0.5) / cols,
        v = (j + 0.5) / rows
      const x = area.x + area.w * (roof || !vertical ? a : 0.5)
      const y = area.y + area.d * (roof ? v : vertical ? a : 0.5)
      const z = area.base! + area.h * (roof ? 1 : v) + (roof ? 0.85 * (1 - Math.abs(2 * v - 1)) : 0)
      const normal = (rand() - 0.5) * (roof ? 1.1 : 4.8)
      const along = (rand() - 0.5) * 1.3
      const width = ((roof ? area.w : Math.max(area.w, area.d)) / cols) * (0.68 + rand() * 0.3)
      const depth = roof ? (area.d / rows) * 0.75 : 0.2 + rand() * 0.18
      fragments.push({
        x,
        y,
        z,
        vx: vertical ? normal : along,
        vy: vertical ? along : normal,
        vz: -rand() * 0.65,
        angle: roof ? 0 : vertical ? Math.PI / 2 : 0,
        spin: (rand() - 0.5) * 11,
        width,
        depth,
        mass: width * depth * (brick ? 31 : roof ? 9 : 17),
        bounced: false,
        resting: false,
      })
    }
  if (b.revision >= 9) for (const p of fragments) orient(p, (rand() - 0.5) * 8, (rand() - 0.5) * 8)
  b.environment?.emit(
    { x: area.x + area.w / 2, y: area.y + area.d / 2, lift: area.upper ? storey : 0 },
    12,
  )
  b.collapses.push({
    area,
    source,
    tick: b.tick,
    section,
    cause,
    fragments,
    support,
    strikes: [],
    contacts: 0,
  })
}

// A gap transfers load to surviving sections. Capacity is the material
// integrity left in each section.
// Only an eave bears roof strips. Either end can release a strip, once.
export function checkSupport(
  b: Battle,
  box: Box,
  section: number,
  source: Source,
  fallen?: Box,
  support?: Collapse['support'],
) {
  const wall = box.structure!
  if (fallen) {
    release(b, fallen, section, source, support ? 'Support' : 'Impact', support)
    const roof = box.roof
    if (roof && !roof.released.has(section)) {
      roof.released.add(section)
      b.unstable.push({
        source,
        section,
        due: b.tick + Math.round(0.375 * hz),
        roof: { ...fallen, y: roof.y, d: roof.d },
        span: roof,
        frame: box.frame,
      })
    }
  }
  if (b.revision >= 7) {
    const fall = fallen && b.collapses.at(-1)
    const loads = redistribute(b, box, source)
    if (fall) fall.loads = loads
    return
  }
  // v0.6.6 replays retain their original neighboring-section rule.
  for (const i of fallen ? [section - 1, section + 1] : [section]) {
    const capacity = wall.health[i]
    if (!capacity) continue
    const missing = Number(wall.health[i - 1] === 0) + Number(wall.health[i + 1] === 0)
    const load = missing * (box.kind === 'house' ? 0.5 : 0.42)
    if (capacity >= load) continue
    const due = b.tick + Math.ceil(hz * (0.14 + (0.32 * capacity) / load))
    const queued = b.unstable.find((job) => 'wall' in job && job.wall === wall && job.section === i)
    if (queued && 'wall' in queued) {
      queued.due = Math.min(queued.due, due)
      queued.load = load
    } else b.unstable.push({ due, wall, section: i, source, load })
  }
}

// Recompute every connected support after a loss of capacity
// or weight. A scheduled failure can be relieved before it takes effect.
function redistribute(b: Battle, box: Box, source: Source) {
  const snapshot = loadSnapshot(
    box,
    b.revision >= 9,
    b.revision >= 10,
    b.physicsRevision >= 12 ? 'localized' : b.revision >= 11,
  )
  if (box.frame && snapshot.faces && b.revision >= 9) {
    for (const { face, beam } of snapshot.faces)
      if (face === 'North' || face === 'South') box.frame.roof[face] = beam?.sag
  }
  if (snapshot.faces)
    for (const row of snapshot.faces) schedule(b, box.frame!.walls[row.face], source, row)
  else schedule(b, box.structure!, source, snapshot)
  if (b.physicsRevision >= 12) {
    if (snapshot.faces)
      for (const row of snapshot.faces)
        releaseHeader(b, box.frame!.walls[row.face], box.frame!.height, source, row, row.face)
    else releaseHeader(b, box.structure!, box.h, source, snapshot)
  }
  return snapshot
}

function releaseHeader(
  b: Battle,
  wall: CoverState,
  h: number,
  source: Source,
  loads: LoadSnapshot,
  face?: Box['face'],
) {
  if (!loads.beam) return
  const vertical = wall.d > wall.w
  for (const { first, last, start, end } of detachedLengths(loads.beam)) {
    if (wall.shed?.has(first)) continue
    wall.shed ??= new Set()
    for (let i = first; i <= last; i++) wall.shed.add(i)
    const length = end - start,
      depth = Math.min(wall.w, wall.d) * 0.62
    const area: Box = {
      kind: face ? 'house' : 'masonry',
      face,
      base: wall.base,
      h,
      x: wall.x + (vertical ? 0 : start),
      y: wall.y + (vertical ? start : 0),
      w: vertical ? wall.w : length,
      d: vertical ? length : wall.d,
    }
    const p: Fragment = {
      x: area.x + area.w / 2,
      y: area.y + area.d / 2,
      z: wall.base + h - 0.2,
      width: length,
      sectionShape: {
        height: 0.2,
        vertices: [
          [-length / 2, -depth / 2],
          [length / 2, -depth / 2],
          [length / 2, depth / 2],
          [-length / 2, depth / 2],
        ],
      },
      depth,
      angle: vertical ? Math.PI / 2 : 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      mass: length * depth * (face ? 17 : 31),
      resting: false,
      bounced: false,
    }
    orient(p, 0, 0)
    b.environment?.emit(
      { x: area.x + area.w / 2, y: area.y + area.d / 2, lift: area.upper ? storey : 0 },
      12,
    )
    b.collapses.push({
      tick: b.tick,
      source,
      area,
      section: first,
      cause: 'Header',
      loads,
      fragments: [p],
      strikes: [],
      contacts: 0,
    })
  }
}
function schedule(b: Battle, wall: CoverState, source: Source, snapshot: LoadSnapshot) {
  for (const [section, load] of snapshot.load.entries()) {
    const capacity = wall.health[section]
    const previous = b.unstable.findIndex((j) => 'wall' in j && j.wall === wall && j.section === section)
    if (!capacity || capacity >= load) {
      if (previous >= 0) b.unstable.splice(previous, 1)
      continue
    }
    const due = b.tick + Math.ceil(hz * (0.14 + (0.32 * capacity) / load))
    const job = b.unstable[previous]
    if (job && 'wall' in job) {
      job.due = Math.min(job.due, due)
      job.load = load
    } else b.unstable.push({ due, wall, load, source, section })
  }
}

function stagger(b: Battle, u: Unit, event: Collapse, p: Fragment, region: string) {
  const speed = Math.hypot(p.vx, p.vy, p.vz)
  const impulse = clamp((speed * p.mass) / 40, 0, 1)
  if (impulse < 0.08 || event.strikes.some((s) => s.unit === u.s.id)) return
  event.strikes.push({ tick: b.tick, unit: u.s.id, region, speed })
  u.balance = Math.max(0, u.balance - impulse)
  u.aimed = u.mind.carryAim = 0
  u.burst = 0
  u.stunnedUntil = Math.max(u.stunnedUntil, b.time + 0.12 + impulse * 0.78)
  u.pain = clamp(u.pain + impulse * 24)
  u.stress = clamp(u.stress + impulse * 30)
  u.state = 'Struck by debris'
  cancelAid(b, u)
  b.log(b.name(u) + ' · Falling debris struck ' + region, 'neutral', u)
}

// Long headers can hit a body between their ends. Sweep the same local
// samples before and after rotation, including across the underside.
function headerPoints(p: Fragment) {
  const { points, center } = solid(p)
  const samples = points.slice()
  const vertices = footprintLocal(p)
  const half = vertices.length
  const normal = points[half].clone().sub(points[0])
  for (const base of [0, half]) {
    const cap = center.clone().addScaledVector(normal, base === 0 ? -0.5 : 0.5)
    samples.push(cap)
    for (const [i, [x, y]] of vertices.entries()) {
      const next = (i + 1) % half
      const [u, v] = vertices[next]
      const count = Math.ceil(Math.hypot(u - x, v - y) / 0.12)
      for (let j = 0; j < count; j++) {
        const edge = points[base + i].clone().lerp(points[base + next], j / count)
        if (j) samples.push(edge)
        samples.push(edge.clone().lerp(cap, 0.5))
      }
    }
  }
  return samples
}
function move(b: Battle, event: Collapse, p: Fragment, dt: number) {
  const dx = p.vx * dt,
    dy = p.vy * dt,
    dz = (p.vz - 4.905 * dt) * dt
  const precise = b.revision >= 8
  let t = 1
  let floor = elevation(b.terrain, p.x + dx, p.y + dy)
  // A fragment that encounters a wall falls down its face. Pieces landing
  // on the top of low cover come to rest there instead of tunnelling through.
  for (const o of b.boxes) {
    if (o.part && p.z < foundation(b.map, o)) continue
    const at = precise ? sweepPrism(p, dx, dy, o) : intersect(p, dx, dy, o)
    if (at > t) continue
    const top = foundation(b.map, o) + o.h
    if (p.z + dz * at < top) {
      t = Math.max(0, at - 1e-5)
      p.vx = p.vy = 0
    } else if (
      (precise
        ? sweepPrism({ ...p, x: p.x + dx, y: p.y + dy }, 0, 0, o)
        : intersect({ x: p.x + dx, y: p.y + dy }, 0, 0, o)) === 0
    )
      floor = Math.max(floor, top)
  }
  const x = p.x + t * dx,
    y = p.y + t * dy
  if (t < 1) floor = elevation(b.terrain, x, y)
  const next = { ...p, x, y }
  if (p.rotation) {
    rotate(next, dt)
    if (
      b.boxes.some(
        (o) =>
          (!o.part || foundation(b.map, o) <= p.z) &&
          foundation(b.map, o) + o.h > p.z &&
          sweepPrism(next, 0, 0, o) === 0,
      )
    ) {
      next.rotation = p.rotation
      stopTurning(p)
    }
  }
  // Keep the mass center on its ballistic path as the lowest vertex changes.
  const shift = p.rotation ? solid(p).center.z - solid(next).center.z : 0
  const z = Math.max(floor, p.z + dz + shift)
  next.z = z
  p.vz -= 9.81 * dt
  const long = event.cause === 'Header' && p.rotation
  const range = long ? reach(p) + 1.6 : 1.6
  const from = long ? headerPoints(p) : undefined
  const to = long ? headerPoints(next) : undefined
  if (!p.bounced)
    for (const u of b.units) {
      if (u.down || u.reserve || Math.hypot(p.x - u.x, p.y - u.y) > range) continue
      const c = Math.cos(u.face),
        s = Math.sin(u.face)
      const probes = p.rotation ? (from ?? solid(p).points) : precise ? [p, ...corners(p)] : [p]
      let hit: ReturnType<typeof bodyHit>
      let contact = p as Point,
        height = p.z
      for (const [index, start] of probes.entries())
        for (const offset of precise && !p.rotation ? [0, thickness(p)] : [0]) {
          const vertex = p.rotation ? (to ?? solid(next).points)[index] : undefined
          const sx = vertex ? vertex.x - start.x : t * dx,
            sy = vertex ? vertex.y - start.y : t * dy
          const sz = p.rotation ? (from ?? solid(p).points)[index].z : p.z + offset
          const rise = vertex ? vertex.z - sz : z - p.z
          const a = start.x - u.x,
            d = start.y - u.y
          const strike = bodyHit(
            u,
            b.time,
            [a * c + d * s, d * c - a * s, sz - altitude(b.terrain, u)],
            [sx * c + sy * s, sy * c - sx * s, rise],
            hit?.t ?? 1,
            precise,
          )
          if (strike) {
            hit = strike
            contact = { x: start.x + sx * hit.t, y: start.y + sy * hit.t }
            height = sz + rise * hit.t
          }
        }
      if (!hit) continue
      // An extended arm can protrude through thin cover at close range.
      // Reject contact if the wall separates it from its owner at that height.
      if (
        b.boxes.some(
          (o) =>
            (!o.part || foundation(b.map, o) <= height) &&
            foundation(b.map, o) + o.h > height &&
            intersect(contact, u.x - contact.x, u.y - contact.y, o) <= 1,
        )
      )
        continue
      stagger(b, u, event, p, hit.region ?? hit.part)
      p.vx *= 0.2
      p.vy *= 0.2
      p.vz *= 0.3
      p.bounced = true
      break
    }
  p.x = x
  p.y = y
  p.z = z
  const previous = p.angle
  if (p.rotation) p.rotation = next.rotation
  else p.angle += p.spin * dt
  if (
    precise &&
    !p.rotation &&
    b.boxes.some(
      (o) =>
        (!o.part || foundation(b.map, o) <= z) &&
        foundation(b.map, o) + o.h > z &&
        sweepPrism(p, 0, 0, o) === 0,
    )
  ) {
    p.angle = previous
    p.spin = 0
  }
  if (z > floor) return
  if (!p.bounced && p.vz < -2) {
    p.vz *= -0.18
    p.vx *= 0.38
    p.vy *= 0.38
    if (p.rotation) {
      const g = solid(p),
        foot = g.points.find((v) => v.z <= p.z + 1e-7)!
      p.rollRate = 0.4 * p.rollRate! + (foot.y - p.y) * p.vz * 6
      p.pitchRate = 0.4 * p.pitchRate! - (foot.x - p.x) * p.vz * 6
    }
    p.spin *= 0.4
    p.bounced = true
  } else {
    p.vx = p.vy = p.vz = 0
    stopTurning(p)
    p.resting = true
  }
}

export function settleStructures(b: Battle, dt: number) {
  // Fixed-step boundary, after projectile resolution. If a shot got there
  // first, the queued section no longer exists and cannot fall twice.
  const due = b.unstable.filter((j) => j.due <= b.tick)
  if (due.length) b.unstable = b.unstable.filter((j) => j.due > b.tick)
  for (const job of due) {
    const { section, source } = job
    if ('roof' in job) {
      release(b, job.roof, section, source, 'Roof')
      const roofFall = b.collapses.at(-1)!
      if (b.revision >= 7) {
        job.span.dropped.add(section)
        b.environment?.changed()
        if (job.frame) {
          roofFall.loads = redistribute(b, { ...job.roof, frame: job.frame }, source)
        } else {
          const seen = new Set<CoverState>()
          for (const o of b.boxes) {
            if (o.roof !== job.span || !o.structure || seen.has(o.structure)) continue
            seen.add(o.structure)
            const loads = redistribute(b, o, source)
            if (o.face === job.roof.face) roofFall.loads = loads
          }
        }
      }
      b.log('Roof strip fell · ' + job.roof.face + ' support lost')
      continue
    }
    const { wall } = job
    const box = b.boxes.find((o) => o.structure === wall && includesSection(o, section))
    if (!box) continue
    const loads = b.revision >= 7 ? loadSnapshot(box, b.revision >= 9) : undefined
    const load = loads?.load[section] ?? job.load
    const before = wall.health[section]
    if (!before || before >= load) continue
    const { fallen, survivors } = splitSection(box, section)
    removeSection(b, box, survivors)
    const fallIndex = b.collapses.length
    checkSupport(b, box, section, source, fallen, {
      before,
      load,
      wall: { x: wall.x, y: wall.y },
      marks: wall.marks.length,
    })
    if (loads) b.collapses[fallIndex].loads = loads
    b.log((box.face ?? 'Mill') + ' wall collapsed · lost support')
  }
  if (b.revision >= 7) return advanceDebris(b, dt, move)
  for (const event of b.collapses) {
    if (b.dirty)
      for (const p of event.fragments) {
        if (!p.resting || p.z <= elevation(b.terrain, p.x, p.y)) continue
        if (b.boxes.some((o) => intersect(p, 0, 0, o) === 0 && foundation(b.map, o) + o.h >= p.z))
          continue
        p.resting = p.bounced = false
        event.settled = undefined
      }
    if (event.settled != null || event.tick === b.tick) continue
    for (const p of event.fragments) if (!p.resting) move(b, event, p, dt)
    if (event.fragments.every((p) => p.resting)) event.settled = b.tick
  }
}

// Finish loose fragments off the battle clock. Work on private copies so
// neither the saved replay nor the final inspector frame advances.
export function settledPiles(b: Battle) {
  const debris = b.debris
  if (debris.every((e) => e.settled != null)) return debris
  const field = Object.create(b) as Battle
  field.units = []
  field.piles = []
  field.collapses = debris.map((e) => ({ ...e, fragments: structuredClone(e.fragments) }))
  for (let i = 0; i < 3 * hz && field.collapses.some((e) => e.settled == null); i++) {
    field.tick++
    advanceDebris(field, 1 / hz, move)
    field.dirty = false
  }
  return field.collapses
}

export function onRubble(b: Battle, p: Point) {
  if (
    b.environment &&
    (b.environment.ruins.some((o) => !!o.upper === !!p.lift && inside(o, p, -0.3)) ||
      b.rubble.some((o) => (o.kind === 'wood' || o.kind === 'stone') && !p.lift && inside(o, p, -0.3)))
  )
    return true
  return b.debris.some((e) =>
    e.fragments.some(
      (f) =>
        f.resting &&
        (e.cause === 'Header'
          ? sweepPrism(f, 0, 0, {
              x: p.x - 0.18,
              y: p.y - 0.18,
              w: 0.36,
              d: 0.36,
              h: 0,
              kind: e.area.kind,
            }) === 0
          : Math.abs(f.x - p.x) < 0.42 && Math.abs(f.y - p.y) < 0.42) &&
        f.z <= elevation(b.terrain, f.x, f.y) + (p.lift ?? 0) + 0.01 &&
        (!p.lift || f.z >= p.lift - 0.01),
    ),
  )
}
