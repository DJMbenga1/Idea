import { remains, type Remnant, type Stain } from './trauma'
import { settled, type Spent } from './spent'
import type { Box, CoverState } from './arena'
import type { Channel } from './channels'
import { settledPiles, type Collapse, type Fragment } from './collapse'
import type { Environment } from './environment'
import type { Plan } from './model'
import type { Battle } from './sim'

// Keep a single state per original wall even when several remaining spans
// share it. Roof panel maps and plastic hinges must survive JSON round trips.
type Wall = Omit<CoverState, 'shed'> & { shed?: number[] }
type Scar = { wall: number; integrity: number }
type Panel = [number, Channel[]]
type Roof = { index: number; holes?: Panel[]; cracks?: Panel[]; dropped: number[] }
type Stone = [
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  mass: number,
  angle: number,
  rotation: Fragment['rotation'] | null,
  shape: Fragment['sectionShape'] | null,
  generation: number,
]
type Pile = Pick<Collapse, 'cause' | 'area' | 'source' | 'section'> & { pieces: Stone[] }
export type Divot = [x: number, y: number, angle: number]
export interface Sector {
  // The survey this damage belongs to. Absent on fields drawn before 0.40.0.
  survey?: number
  inherited?: boolean
  flank?: { x: number; y: number }
  divots?: Divot[]
  spent?: Spent[]
  remains?: Remnant[]
  blood?: Stain[]
  doors: string[]
  walls: Wall[]
  scars: Record<string, Scar>
  roofs: Roof[]
  piles: Pile[]
}

const key = (o: Box) => [o.kind, o.part, Number(!!o.upper), o.x, o.y, o.w, o.d].join('/')
export function saveSector(b: Battle): Sector {
  const env = b.environment!
  const walls: Wall[] = []
  const scars: Sector['scars'] = {}
  const ids = new Map<CoverState, number>()
  for (const o of b.boxes) {
    const wall = o.structure
    if (!wall) continue
    let id = ids.get(wall)
    if (id == null) {
      id = walls.length
      ids.set(wall, id)
      walls.push({ ...wall, shed: wall.shed && [...wall.shed] })
    }
    scars[key(o)] = { wall: id, integrity: o.integrity! }
  }
  const roofs: Roof[] = []
  env.homes.forEach((home, index) => {
    const roof = home.shell![0].roof!
    if (roof.holes || roof.cracks || roof.released.size)
      roofs.push({
        index,
        holes: roof.holes && [...roof.holes],
        cracks: roof.cracks && [...roof.cracks],
        dropped: [...roof.released],
      })
  })
  const piles: Pile[] = settledPiles(b).map(({ area, cause, source, section, fragments }) => ({
    cause,
    source,
    section,
    area: {
      x: area.x,
      y: area.y,
      w: area.w,
      d: area.d,
      h: area.h,
      kind: area.kind,
      base: area.base,
      upper: area.upper,
    },
    pieces: fragments.map((p) => [
      p.x,
      p.y,
      p.z,
      p.width,
      p.depth,
      p.mass,
      p.angle,
      p.rotation ?? null,
      p.sectionShape ?? null,
      p.generation ?? 0,
    ]),
  }))
  // Bound the cosmetic history copied into future campaign reports.
  const divots = [...(b.plan.sector?.divots ?? [])]
  for (const e of b.effects) if (e.ground) divots.push([e.x, e.y, e.angle])
  const { field } = b.plan
  return structuredClone({
    ...(field?.ground ? { survey: field.seed } : {}),
    inherited: b.plan.field?.inherited ?? true,
    flank:
      b.war &&
      !b.plan.operation &&
      (!b.plan.mission.task || b.plan.mission.task === 'Reconnaissance') &&
      !b.plan.mission.defend
        ? b.war.current.zone === 'B'
          ? b.center
          : undefined
        : b.plan.sector?.flank,
    doors: env.open.map(key),
    walls,
    scars,
    roofs,
    piles,
    divots: divots.slice(-160),
    spent: settled(b),
    ...remains(b),
  })
}

// Walls and roofs are matched by position and by number. Damage from a different
// survey would open doors and drop roofs that were never touched.
export const sameSurvey = (sector: Sector, field?: Plan['field']) =>
  sector.survey === (field?.ground ? field.seed : undefined)

export function restoreSector(env: Environment, sector: Sector) {
  if (!sameSurvey(sector, env.field)) return
  const { walls, scars, doors, roofs } = structuredClone(sector)
  const states = walls.map((w) => ({ ...w, shed: w.shed && new Set(w.shed) }))
  for (const o of env.boxes) {
    const scar = scars[key(o)]
    if (scar) {
      o.structure = states[scar.wall]
      o.integrity = scar.integrity
    }
    if (o.part === 'door' && doors.includes(key(o))) env.open.push(o)
  }
  env.boxes = env.boxes.filter((o) => !env.open.includes(o))
  for (const { index, holes, cracks, dropped } of roofs) {
    const roof = env.homes[index]?.shell?.[0].roof
    if (!roof) continue
    if (holes) roof.holes = new Map(holes)
    if (cracks) roof.cracks = new Map(cracks)
    for (const id of dropped) {
      roof.released.add(id)
      roof.dropped.add(id)
    }
  }
}

// Old piles participate in the same collision solver but never create a
// spurious new "Next collapse" event or reference a shot in today's report.
export function restorePiles(sector: Sector): Collapse[] {
  return structuredClone(sector.piles).map(({ pieces, ...pile }) => ({
    ...pile,
    tick: -1,
    settled: 0,
    strikes: [],
    contacts: 0,
    fragments: pieces.map(([x, y, z, width, depth, mass, angle, rotation, shape, generation]) => ({
      x,
      y,
      z,
      width,
      depth,
      mass,
      angle,
      rotation: rotation ?? undefined,
      sectionShape: shape ?? undefined,
      generation,
      resting: true,
      bounced: true,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      rollRate: 0,
      pitchRate: 0,
    })),
  }))
}
