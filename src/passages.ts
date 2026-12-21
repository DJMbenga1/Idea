import { castBody, castVolume, type BodyStrike, type Vec } from './body'
import { plateAt, type PlateContact } from './armor'

export type Passage = { at: number; strike: BodyStrike; exit?: PlateContact }
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// Freeze this person's pose on entry. Schedule distances only, so the
// flight queue can still resolve a wall, another round or a plate first.
export function passages(first: BodyStrike, meters: number, plates: boolean) {
  const { point, body, direction } = first
  const at = (t: number) => point.map((x, i) => x + t * direction[i]) as Vec
  const far = at(3),
    back = direction.map((x) => -x) as Vec
  const spans = body.volumes
    .flatMap((v, index) => {
      const start = index === first.index ? 0 : castVolume(body, v, point, direction)
      if (start >= 3) return []
      const end = 3 - castVolume(body, v, far, back)
      return end > start + 1e-8 ? [{ start, end, index, part: v.part, limb: v.limb }] : []
    })
    .sort((a, b) => a.start - b.start || a.index - b.index)
  // Union overlapping joints within a region. Intersections of two regions
  // belong to whichever one the round entered first, never to both.
  const regions: typeof spans = []
  for (const span of spans) {
    const previous = regions.findLast((s) => s.part === span.part && s.limb === span.limb)
    if (previous && previous.end + 1e-6 >= span.start) previous.end = Math.max(previous.end, span.end)
    else regions.push({ ...span })
  }
  const result: Passage[] = []
  let cursor = 0
  for (const region of regions) {
    const { end, part, limb } = region
    const start = Math.max(region.start, cursor)
    if (end <= start + 1e-8) continue
    // A joint can have its first element hidden entirely inside an earlier
    // region. Label the part that still contains the clipped entry.
    const index =
      spans.find((s) => s.part === part && s.limb === limb && s.start <= start + 1e-8 && s.end > start)
        ?.index ?? region.index
    const contact = castBody(body, point, direction, 3, [index])?.contact
    const strike: BodyStrike =
      result.length === 0
        ? first
        : {
            body,
            direction,
            index,
            part,
            limb,
            region: body.volumes[index].region,
            t: 0,
            point: at(start),
            contact,
            plate: contact?.face,
          }
    result.push({ strike, at: meters + start })
    if (plates && part === 'torso') {
      const p = at(end).map((x, i) => x - body.hip[i]) as Vec
      const exit = plateAt(
        dot(p, body.right),
        dot(p, body.up) / body.length,
        dot(p, body.front),
        -dot(direction, body.front),
      )
      if (exit && exit.face !== strike.plate) result.push({ strike, at: meters + end, exit })
    }
    cursor = end
  }
  return result.slice(1)
}
