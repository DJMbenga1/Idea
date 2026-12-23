import { materialPath, resist, type MaterialTrace } from './material'
import type { LaunchFeed } from './feed'
import type { CoverDamage } from './destruction'
import { foundation, type Box, type Point } from './arena'
import type { BodyStrike, Stance, Vec } from './body'
import type { Armor } from './armor'
import { weapons } from './model'
import type { Battle, Round } from './sim'

export type Position = Point & { z: number }
export interface Contact extends Position {
  seconds: number
  speed: number
  outcome?: string
  tick: number
  meters: number
  before: number
  after: number
  surface: string
  result: 'Penetrated' | 'Deflected' | 'Stopped' | 'Through' | 'Hit' | 'Left map' | 'Battle ended'
  thickness?: number
  incidence?: number
  remaining?: number
  roof?: {
    face: 'North' | 'South'
    section: number
    hole?: ReturnType<typeof import('./roof').puncture>
  }
  fragment?: {
    split?: import('./fragmentation').Split
    fall: number
    piece: number
    resting: boolean
    impulse: number
  }
  damage?: CoverDamage
  material?: MaterialTrace
}
export interface ImpactReview {
  contactIndex: number
  victim: number
  name: string
  stance: Stance
  strike: BodyStrike
  armor?: Armor
  before?: number
  incident: number
  residual: number
}

export interface Shot {
  deliberate?: number
  coverCall?: number
  feed: LaunchFeed
  impact?: ImpactReview
  impacts?: ImpactReview[]
  tick: number
  target: string
  stance: Stance
  moving: boolean
  balance: number
  fatigue: number
  range: number
  aim: Position
  muzzle: Position
  path: (Position & { meters: number; seconds: number; energy: number })[]
  rise: number
  drift: number
  lateral: number
  vertical: number
  meters: number
  seconds: number
  contacts: Contact[]
  endTick?: number
  pass?: Position & { gap: number; height: number; movement: number; meters: number; side: number }
  closePasses: { name: string; gap: number; seconds: number; tick: number }[]
}

export function record(
  b: Battle,
  r: Round,
  surface: string,
  result: Contact['result'],
  after = 0,
  detail: Partial<
    Pick<Contact, 'incidence' | 'remaining' | 'thickness' | 'damage' | 'material' | 'roof' | 'fragment'>
  > = {},
) {
  const { x, y, z, energy, shot } = r
  shot.contacts.push({
    x,
    y,
    z,
    tick: b.tick,
    meters: shot.meters,
    seconds: shot.seconds,
    speed: Math.hypot(r.vx, r.vy, r.vz),
    before: energy,
    after,
    surface,
    result,
    ...detail,
  })
  if (result !== 'Through' && result !== 'Deflected' && result !== 'Penetrated') shot.endTick = b.tick
}

// Intersect all three slabs. Leave the far side unbounded by this tick so
// the same material costs the same energy even across a tick boundary.
function slab(map: number, r: Round, delta: Vec, box: Box, maxT: number) {
  const top = box.h + foundation(map, box)
  const min = [box.x - r.x, box.y - r.y, (box.part ? foundation(map, box) : 0) - r.z]
  const max = [min[0] + box.w, min[1] + box.d, top - r.z]
  let enter = -Infinity,
    exit = Infinity,
    normal = 0
  for (let i = 0; i < 3; i++) {
    if (delta[i] === 0) {
      if (min[i] > 0 || max[i] < 0) return
      continue
    }
    const lo = min[i] / delta[i],
      hi = max[i] / delta[i]
    const start = Math.min(lo, hi)
    if (start > enter) {
      enter = start
      normal = i
    }
    exit = Math.min(exit, Math.max(lo, hi))
    if (exit <= 0 || enter >= exit || enter > maxT) return
  }
  // A breach may split a wall while this round is inside a surviving end.
  if (enter <= 1e-8) {
    if (r.pierced.has(box)) return
    if (box.structure) for (const old of r.pierced) if (old.structure === box.structure) return
  }
  const t = Math.max(0, enter)
  const length = Math.hypot(...delta)
  if (!length) return
  const thickness = (exit - t) * length
  const relative = (p: number[]) => p.map((n, i) => n - t * delta[i]) as Vec
  const direction = delta.map((n) => n / length) as Vec
  return {
    box,
    t,
    normal,
    thickness,
    incidence: Math.min(1, Math.abs(direction[normal])),
    path: materialPath(box.kind, relative(min), relative(max), direction, thickness),
  }
}

export type Surface = NonNullable<ReturnType<typeof slab>>
export function surface(map: number, r: Round, delta: Vec, box: Box, maxT: number) {
  if (!box.shell) return slab(map, r, delta, box, maxT)
  let first: Surface | undefined
  for (const wall of box.shell) {
    const hit = slab(map, r, delta, wall, first?.t ?? maxT)
    if (hit && (!first || hit.t < first.t)) first = hit
  }
  return first
}

export function response(r: Round, hit: Surface, scars = true) {
  // Read damage now, after all earlier strikes in this step have landed.
  return resist(hit.box, r, r.energy, weapons[r.from.s.gun].penetration, hit.incidence, hit.path, scars)
}

// Replay interpolates only the already integrated path. Energy changes at the
// instant of impact, including a plate and wound at the same point in time.
// Selecting a particular layer shows the energy immediately after that
// contact. The time slider always includes all layers at the selected time.
export function sampleFlight(shot: Shot, seconds: number, layer?: number) {
  const c = layer != null ? shot.contacts[layer] : undefined
  if (c && c.seconds === seconds)
    return { seconds, meters: c.meters, x: c.x, y: c.y, z: c.z, energy: c.after }
  const t = Math.max(0, Math.min(seconds, shot.seconds))
  const next = shot.path.findIndex((p) => p.seconds > t)
  const a = shot.path[next < 0 ? shot.path.length - 1 : next - 1]
  const b = shot.path[next] ?? a
  const f = b === a ? 0 : (t - a.seconds) / (b.seconds - a.seconds)
  const impact = shot.contacts.findLast((c) => c.seconds === a.seconds)
  const energy = impact?.after ?? a.energy
  const mix = (x: number, y: number) => x + (y - x) * f
  return {
    seconds: t,
    meters: mix(a.meters, b.meters),
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    z: mix(a.z, b.z),
    energy: mix(energy, b.energy),
  }
}

export type FlightReview = { shot: Shot; seconds: number; layer?: number; closeUp?: boolean }
export type MapShot = (index?: number, seconds?: number, layer?: number) => void
