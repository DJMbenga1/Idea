import { durability, foundation, type Box, type CoverState, type Point } from './arena'
import { clamp } from './model'

// A wall stays one solid collision volume until a section fails. Section
// boundaries aren't extra faces for penetration, ricochet or pathfinding.
export interface CoverDamage extends CoverState {
  face?: Box['face']
  section: number
  before: number
  height: number
}
export const sectionWidth = (s: CoverState) => Math.max(s.w, s.d) / s.health.length

function sectionRange(box: Box, s: CoverState) {
  const vertical = s.d > s.w
  const step = sectionWidth(s)
  const first = Math.round((vertical ? box.y - s.y : box.x - s.x) / step)
  return { first, last: first + Math.round((vertical ? box.d : box.w) / step) - 1 }
}

export function includesSection(box: Box, index: number) {
  const { first, last } = sectionRange(box, box.structure!)
  return index >= first && index <= last
}

export function sectionAt(box: Box, p: Point) {
  const s = box.structure!
  const { first, last } = sectionRange(box, s)
  return clamp(Math.floor((s.d > s.w ? p.y - s.y : p.x - s.x) / sectionWidth(s)), first, last)
}

export function integrityAt(box: Box, p: Point) {
  const s = box.structure
  return s ? s.health[sectionAt(box, p)] * durability(box.kind)! : box.integrity
}

export function damageCover(map: number, box: Box, p: Point & { z: number }, deposited: number) {
  const full = durability(box.kind)
  if (box.integrity == null || full == null) return
  const { x, y, w, d, h, kind } = box
  const count = kind === 'wood' ? 1 : Math.max(1, Math.round(Math.max(w, d) / 2))
  const s: CoverState = (box.structure ??= {
    x,
    y,
    w,
    d,
    base: foundation(map, box),
    health: Array(count).fill(Math.min(1, box.integrity / full)),
    marks: [],
  })
  const section = sectionAt(box, p)
  const before = s.health[section]
  const remaining = before - (deposited * (kind === 'wood' ? 2 : 1)) / full
  // Three exact thirds can otherwise leave a sliver of floating-point residue.
  s.health[section] = remaining < 1e-12 ? 0 : remaining
  s.marks.push({ x: p.x, y: p.y, height: p.z - s.base, section })
  const damage: CoverDamage = {
    ...s,
    health: s.health.slice(),
    marks: s.marks.slice(),
    section,
    before,
    height: h,
    face: box.face,
  }
  const { first, last } = sectionRange(box, s)
  if (s.health[section] > 0) {
    box.integrity = Math.min(...s.health.slice(first, last + 1)) * full
    return { damage, fallen: undefined, survivors: undefined }
  }
  return { damage, ...splitSection(box, section) }
}

// Support failures open the same physical gap without fabricating another
// bullet, impact mark or loss of projectile energy.
export function splitSection(box: Box, section: number) {
  const { kind, h, structure: s } = box
  if (!s || !includesSection(box, section)) throw new Error('Section no longer standing')
  const full = durability(kind)!
  const { first, last } = sectionRange(box, s)
  s.health[section] = 0
  box.integrity = 0
  const step = sectionWidth(s)
  const span = (start: number, end: number): Box => {
    const length = (end - start + 1) * step
    const bounds =
      s.d > s.w
        ? { x: s.x, y: s.y + step * start, w: s.w, d: length }
        : { x: s.x + step * start, y: s.y, w: length, d: s.d }
    return {
      ...bounds,
      part: box.part,
      upper: box.upper,
      h,
      kind,
      structure: s,
      frame: box.frame,
      face: box.face,
      roof: box.roof,
      integrity: Math.min(...s.health.slice(start, end + 1)) * full,
    }
  }
  const survivors: Box[] = []
  if (section > first) survivors.push(span(first, section - 1))
  if (section < last) survivors.push(span(section + 1, last))
  return {
    survivors,
    fallen: {
      ...span(section, section),
      base: s.base,
      structure: undefined,
      frame: undefined,
      roof: undefined,
    },
  }
}
