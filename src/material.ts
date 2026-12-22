import { durability, type Box, type Point } from './arena'
import { sectionAt, integrityAt } from './destruction'
import { clamp } from './model'
import type { Vec } from './body'

interface Profile {
  skin: string
  resistance: number
  core?: { name: string; inset: number; resistance: number }
  wear: number
  glance: number
  retention: number
}

// Relative game units. Skins enclose the core on all sides. A corner
// clip may cross only the facing, while a square hit usually crosses both.
const materials: Record<Box['kind'], Profile> = {
  wood: {
    skin: 'Planks',
    resistance: 2.8,
    core: { name: 'Packing', inset: 0.055, resistance: 0.08 },
    wear: 0.42,
    glance: 0,
    retention: 0,
  },
  tree: {
    skin: 'Bark',
    resistance: 0.7,
    core: { name: 'Trunk', inset: 0.04, resistance: 1.6 },
    wear: 0,
    glance: 0,
    retention: 0,
  },
  stone: { skin: 'Stone', resistance: 1.48, wear: 0.54, glance: 0.32, retention: 0.32 },
  masonry: {
    skin: 'Brick',
    resistance: 2.85,
    core: { name: 'Infill', inset: 0.105, resistance: 1.86 },
    wear: 0.58,
    glance: 0.26,
    retention: 0.24,
  },
  house: {
    skin: 'Plaster',
    resistance: 2.1,
    core: { name: 'Timber', inset: 0.065, resistance: 1.28 },
    wear: 0.52,
    glance: 0,
    retention: 0,
  },
}

// Loose pieces retain the material of the panel or wall they came from.
export const tile = { name: 'Tile', resistance: 3.2, glance: 0.16, retention: 0.28 }
export const timber = { name: 'Timber', resistance: 1.28, glance: 0, retention: 0 }
export const brick = {
  name: materials.masonry.skin,
  resistance: materials.masonry.resistance,
  glance: materials.masonry.glance,
  retention: materials.masonry.retention,
}

export type Layer = { name: string; length: number; cost: number; absorbed: number; traveled: number }
export type MaterialTrace = { strength: number; layers: Layer[]; chipping: number }

// Intersect the inset box with the complete line through the outer slab.
// Bounds are relative to entry. Distances can extend beyond the current tick.
export function materialPath(kind: Box['kind'], min: Vec, max: Vec, dir: Vec, length: number) {
  const { skin, resistance, core } = materials[kind]
  const path: { name: string; length: number; resistance: number }[] = []
  function add(name: string, length: number, resistance: number) {
    if (length > 0) path.push({ name, length, resistance })
  }
  let lo = 0,
    hi = length
  if (core) {
    for (let i = 0; i < 3; i++) {
      const a = min[i] + core.inset,
        b = max[i] - core.inset
      if (a >= b || (dir[i] === 0 && (a > 0 || b < 0))) {
        hi = 0
        break
      }
      if (dir[i] === 0) continue
      lo = Math.max(lo, (dir[i] > 0 ? a : b) / dir[i])
      hi = Math.min(hi, (dir[i] > 0 ? b : a) / dir[i])
    }
  }
  if (core && hi > lo) {
    add(skin, lo, resistance)
    add(core.name, hi - lo, core.resistance)
    add(skin, length - hi, resistance)
  } else add(skin, length, resistance)
  return path
}

export function resist(
  box: Box,
  point: Point & { z: number },
  energy: number,
  penetration: number,
  incidence: number,
  path: ReturnType<typeof materialPath>,
  scars = true,
) {
  const m = materials[box.kind]
  const full = durability(box.kind)
  const health = full == null ? 1 : clamp((integrityAt(box, point) ?? full) / full, 0, 1)
  const strength = 1 - m.wear * (1 - health)
  // A chip weakens only the entry facing. Marks on the reverse face, at
  // another height or across a section boundary cannot reduce this cost.
  let chipping = 0
  const s = box.structure
  if (scars && s) {
    const section = sectionAt(box, point)
    for (const mark of s.marks) {
      if (mark.section !== section) continue
      const gap = Math.hypot(mark.x - point.x, mark.y - point.y, s.base + mark.height - point.z)
      chipping = Math.max(chipping, 0.22 * (1 - gap / 0.16))
    }
  }
  return resolveLayers(energy, penetration, incidence, path, m, strength, chipping)
}

export function resolveLayers(
  energy: number,
  penetration: number,
  incidence: number,
  path: ReturnType<typeof materialPath>,
  m: Pick<Profile, 'glance' | 'retention'>,
  strength = 1,
  chipping = 0,
) {
  const threshold = m.glance * strength * (1 - chipping)
  const bounce = incidence < threshold && energy > 0.56
  let after = energy
  const layers = path.map(({ name, length, resistance }, i) => {
    const cost = ((length * resistance * strength) / penetration) * (i === 0 ? 1 - chipping : 1)
    const incoming = after
    if (bounce) {
      if (i === 0) after = energy * m.retention * strength * (1.2 - (0.4 * incidence) / threshold)
    } else {
      after = Math.max(0, incoming - cost)
    }
    // Residual energy below the flight cutoff is spent at the contact.
    if (after < 0.1) after = 0
    const traveled = bounce ? 0 : length * Math.min(1, incoming / cost)
    return { name, length, cost, traveled, absorbed: incoming - after }
  })
  const result = !after ? 'Stopped' : bounce ? 'Deflected' : 'Penetrated'
  return { after, result, material: { strength, layers, chipping } } as const
}
