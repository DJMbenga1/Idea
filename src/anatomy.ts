import { previousTracks } from './deformation'
import {
  castVolume,
  regionChord,
  type BodyStrike,
  type CollisionBody,
  type Volume,
  type Vec,
  type Part,
  type Limb,
} from './body'

// All distances are in the animated skeleton's local frame. This is the
// same geometry used by the impact inspector, frozen at the strike.
type Kind = 'Bone' | 'Organ' | 'Tissue' | 'Channel'
type Internal = Volume & { kind: 'Bone' | 'Organ' }
type Layer = { name: string; kind: Kind; start: number; end: number; absorbed: number }
export type Track = {
  layers: Layer[]
  traveled: number
  remainder: number
  trauma: number
  bleeding: number
}
const shift = (p: Vec, d: Vec, n: number): Vec => [p[0] + n * d[0], p[1] + n * d[1], p[2] + n * d[2]]
function perpendicular(a: Vec, b: Vec): Vec {
  const v = b.map((x, i) => x - a[i]) as Vec
  const n = Math.hypot(...v) || 1
  const axis = v.map((x) => x / n) as Vec
  const ref: Vec = Math.abs(axis[1]) > 0.91 ? [1, 0, 0] : [0, 1, 0]
  const dot = axis[0] * ref[0] + axis[1] * ref[1]
  const side = shift(ref, axis, -dot)
  return side.map((x) => x / Math.hypot(...side)) as Vec
}

export function anatomy(body: CollisionBody) {
  const parts: Internal[] = []
  const at = (forward: number, right: number, up: number) =>
    shift(shift(shift(body.hip, body.up, up * body.length), body.front, forward), body.right, right)
  function bone(part: Part, region: string, center: Vec, end: Vec, radius: number, limb?: Limb) {
    parts.push({ part, limb, region, kind: 'Bone', center, shape: { end, radius, tip: radius } })
  }
  function organ(part: Part, region: string, center: Vec, radii: Vec) {
    const contour = region.endsWith('lung')
      ? 'lung'
      : region.endsWith('kidney')
        ? 'kidney'
        : region === 'Liver'
          ? 'liver'
          : undefined
    parts.push({
      part,
      region,
      kind: 'Organ',
      center,
      shape: { radii, contour: body.detailed ? contour : undefined },
    })
  }
  // Each pair of ribs follows a curved arch. The spaces between them
  // are real gaps, and individual arches can be intersected from either side.
  for (let i = 0; i < 10; i++) {
    const t = i / 9,
      level = 0.98 - t * 0.46
    const scale = 0.66 + 0.32 * Math.sin(0.35 + 2.5 * t)
    for (const sign of [-1, 1]) {
      let last = at(-0.087, 0, level)
      for (let k = 1; k <= 6; k++) {
        const angle = (k * Math.PI) / 6
        const next = at(
          -0.115 * scale * Math.cos(angle),
          sign * 0.163 * scale * Math.sin(angle),
          level - (0.063 * k) / 6,
        )
        bone('torso', (sign < 0 ? 'Left' : 'Right') + ' rib ' + (i + 1), last, next, 0.0068)
        last = next
      }
    }
  }
  bone('torso', 'Sternum', at(0.112, 0, 0.63), at(0.103, 0, 0.936), 0.014)
  for (let i = 0; i < 17; i++) {
    const z = 0.035 + i * 0.057
    const p = (t: number) => at(-0.072 + 0.012 * Math.sin(6 * t), 0, t)
    bone(
      z < 0.46 ? 'abdomen' : 'torso',
      z < 0.46 ? 'Lumbar spine' : 'Thoracic spine',
      p(z),
      p(z + 0.037),
      0.018,
    )
  }
  for (const sign of [-1, 1]) {
    const left = sign < 0
    const side = left ? 'Left' : 'Right'
    // The two short floating ribs end in the upper abdominal wall.
    for (const i of [0, 1]) {
      const level = 0.465 - 0.05 * i
      let last = at(-0.079, 0, level)
      for (let k = 1; k <= 3 - i; k++) {
        const angle = (k * Math.PI) / 6
        const next = at(-0.09 * Math.cos(angle), sign * 0.129 * Math.sin(angle), level - 0.013 * k)
        bone('abdomen', side + ' rib ' + (11 + i), last, next, 0.006)
        last = next
      }
    }
    bone('torso', side + ' clavicle', at(0.09, sign * 0.016, 0.94), at(0.02, sign * 0.166, 0.99), 0.011)
    bone(
      'torso',
      side + ' scapula',
      at(-0.075, sign * 0.122, 0.89),
      at(-0.083, sign * 0.082, 0.69),
      0.025,
    )
    bone('abdomen', side + ' pelvis', at(-0.063, 0, 0.12), at(-0.018, sign * 0.122, 0.06), 0.043)
    bone('abdomen', side + ' pelvis', at(-0.018, sign * 0.122, 0.06), at(0.063, 0, -0.06), 0.028)
    organ('torso', side + ' lung', at(-0.013, sign * 0.086, 0.743), [0.086, 0.061, 0.125])
    organ('abdomen', side + ' kidney', at(-0.072, sign * 0.064, 0.31), [0.029, 0.035, 0.055])
  }
  organ('torso', 'Heart', at(0.056, -0.014, 0.677), [0.048, 0.053, 0.064])
  organ('abdomen', 'Liver', at(0.028, 0.053, 0.377), [0.081, 0.088, 0.062])
  organ('abdomen', 'Stomach', at(0.033, -0.061, 0.32), [0.063, 0.056, 0.062])
  organ('abdomen', 'Spleen', at(-0.006, -0.125, 0.39), [0.034, 0.021, 0.047])
  if (body.detailed) {
    organ('abdomen', 'Pancreas', at(-0.022, -0.015, 0.366), [0.023, 0.073, 0.023])
    organ('abdomen', 'Bowel', at(0.018, 0, 0.18), [0.085, 0.108, 0.068])
    organ('abdomen', 'Bladder', at(0.04, 0, -0.045), [0.047, 0.048, 0.052])
    organ('torso', 'Trachea', at(0.003, 0, 0.94), [0.013, 0.014, 0.069])
  }
  for (const v of body.volumes) {
    const { part, region, center, shape, limb } = v
    if ('end' in shape) {
      const { end } = shape
      if (region === 'neck') bone(part, 'Cervical spine', center, end, 0.015)
      if (region === 'upper arm' || region === 'thigh')
        bone(
          part,
          part === 'arm' ? 'Humerus' : 'Femur',
          center,
          end,
          part === 'arm' ? 0.015 : 0.021,
          limb,
        )
      if (region === 'forearm' || region === 'shin') {
        const side = perpendicular(center, end)
        const arm = part === 'arm'
        const sign = limb!.startsWith('left') ? -1 : 1
        for (const s of [-1, 1]) {
          const name = arm ? (s > 0 ? 'Radius' : 'Ulna') : s > 0 ? 'Fibula' : 'Tibia'
          bone(
            part,
            name,
            shift(center, side, sign * s * 0.012),
            shift(end, side, sign * s * 0.02),
            arm ? 0.009 : s > 0 ? 0.008 : 0.015,
            limb,
          )
        }
      }
    } else if (part === 'head' || limb) {
      const scaled = (scale: number) => ({ ...shape, radii: shape.radii.map((x) => x * scale) as Vec })
      if (region === 'skull') {
        parts.push({ ...v, strains: undefined, region: 'Skull', kind: 'Bone', shape: scaled(0.9) })
        parts.push({ ...v, strains: undefined, region: 'Brain', kind: 'Organ', shape: scaled(0.8) })
      } else if (body.detailed && (region === 'foot' || region === 'hand')) {
        const foot = region === 'foot'
        const origin = (x: number, y: number): Vec => [
          center[0] + shape.radii[0] * x,
          center[1] + shape.radii[1] * y,
          center[2],
        ]
        const sign = limb!.startsWith('left') ? -1 : 1
        bone(
          part,
          foot ? 'Heel' : 'Wrist',
          origin(-0.62, 0),
          origin(-0.32, 0),
          foot ? 0.032 : 0.019,
          limb,
        )
        for (let i = 0; i < 5; i++) {
          const y = sign * (i - 2) * 0.29
          const joint = origin(0.32, y)
          bone(
            part,
            (foot ? 'Metatarsal ' : 'Metacarpal ') + (i + 1),
            origin(-0.31, y * 0.6),
            joint,
            foot ? 0.008 : 0.006,
            limb,
          )
          bone(
            part,
            (foot ? 'Toe ' : 'Finger ') + (i + 1),
            joint,
            origin(0.8 - 0.065 * Math.abs(i - 2), y),
            0.005,
            limb,
          )
        }
      } else {
        const names: Record<string, string> = {
          jaw: 'Mandible',
          shoulder: 'Shoulder joint',
          elbow: 'Elbow',
          knee: 'Patella',
          hand: 'Hand bones',
          foot: 'Foot bones',
        }
        parts.push({
          ...v,
          strains: undefined,
          region: names[region],
          kind: 'Bone',
          shape: scaled(region === 'jaw' ? 0.64 : 0.51),
        })
      }
    }
  }
  return parts
}

export function traceAnatomy(hit: BodyStrike, energy: number) {
  const { body, point, direction, part, limb } = hit
  const { depth } = regionChord(hit)
  const reverse = direction.map((n) => -n) as Vec
  const far = shift(point, direction, 2)
  const spans = anatomy(body).flatMap((v) => {
    if (v.part !== part || v.limb !== limb) return []
    const start = castVolume(body, v, point, direction)
    if (start >= depth) return []
    const end = Math.min(depth, 2 - castVolume(body, v, far, reverse))
    return end > start ? [{ start, end, name: v.region, kind: v.kind }] : []
  })
  const holes = previousTracks(hit, depth)
  const cuts = [
    ...new Set([
      0,
      depth,
      ...holes.flatMap((h) => [h.start, h.end]),
      ...spans.flatMap((s) => [s.start, s.end]),
    ]),
  ].sort((a, b) => a - b)
  const layers: Layer[] = []
  let left = energy,
    trauma = 0,
    bleeding = 0
  for (let i = 1; i < cuts.length && left > 0; i++) {
    const start = cuts[i - 1],
      limit = cuts[i]
    if (holes.some((h) => h.start <= start + 1e-10 && h.end >= limit - 1e-10)) {
      const last = layers.at(-1)
      if (last?.kind === 'Channel') last.end = limit
      else layers.push({ name: 'Prior channel', kind: 'Channel', start, end: limit, absorbed: 0 })
      continue
    }
    const active = spans.filter((s) => s.start <= start && s.end >= limit)
    // The brain occupies the hollow interior of the skull. At overlapping
    // joints only the densest layer pays resistance for a given interval.
    const layer =
      active.find((s) => s.name === 'Brain') ?? active.find((s) => s.kind === 'Bone') ?? active[0]
    const kind = layer?.kind ?? 'Tissue',
      name = layer?.name ?? 'Soft tissue'
    const resistance = kind === 'Bone' ? 8.4 : kind === 'Organ' ? 2.85 : 2.55
    const absorbed = Math.min(left, resistance * (limit - start))
    const end = Math.min(limit, start + absorbed / resistance)
    left -= absorbed
    const last = layers.at(-1)
    if (last?.name === name) {
      last.end = end
      last.absorbed += absorbed
    } else layers.push({ name, kind, start, end, absorbed })
    // Game modifiers are based on energy spent inside each contacted
    // structure. Nothing behind the stopping depth contributes.
    if (kind === 'Bone') trauma += absorbed * 0.17
    if (kind === 'Organ') {
      trauma += absorbed * (name === 'Brain' || name === 'Heart' ? 0.62 : 0.25)
      bleeding += absorbed * (name === 'Liver' || name === 'Spleen' || name === 'Heart' ? 0.72 : 0.36)
    }
  }
  const bone = layers.find((l) => l.kind === 'Bone')?.name
  const track: Track = { layers, traveled: layers.at(-1)?.end ?? 0, remainder: left, trauma, bleeding }
  return { depth, bone, graze: depth < 0.045 && !bone && !layers.some((l) => l.kind === 'Organ'), track }
}
