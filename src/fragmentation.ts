import { cutSection, type Vertex } from './sectionCut'
import { Quaternion, Vector3 } from 'three'
import { solid } from './tumble'
import type { Fragment, Collapse } from './collapse'
import type { Round } from './sim'

export type Split = {
  fraction: number
  mass: number
  separation: number
  other?: number
  cut?: ReturnType<typeof cutSection>
  limit?: number
  work?: number
}
const orientation = (p: Fragment) =>
  p.rotation
    ? new Quaternion().fromArray(p.rotation)
    : new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), p.angle)

// A new cut costs work proportional to the cross-section. Tile breaks
// more readily than brick, and timber resists splitting across the grain.
export function planSplit(
  event: Collapse,
  p: Fragment,
  arm: Vector3,
  absorbed: number,
  detailed = false,
) {
  if (p.split) return
  const strength = event.cause === 'Roof' ? 0.14 : event.area.kind === 'masonry' ? 0.28 : 0.44
  const local = arm.clone().applyQuaternion(orientation(p).invert())
  if (detailed) {
    const cut = cutSection(p, local)
    if (!cut) return
    const limit = strength * (0.25 + 11 * cut.length * cut.height)
    if (absorbed <= limit) return
    const [a, b] = cut.pieces
    const fraction = a.area / (a.area + b.area)
    const separation = Math.min(2, Math.sqrt(((absorbed - limit) * 6) / p.mass))
    const plan: Split = { cut, limit, work: absorbed, fraction, mass: p.mass, separation }
    p.split = plan
    return plan
  }
  if (p.width < 0.22 || p.mass < 0.55 || (p.generation ?? 0) >= 2) return
  const limit = strength * (0.6 + p.depth * 1.5)
  if (absorbed <= limit) return
  const fraction = Math.max(0.35, Math.min(0.65, 0.5 + (local.x / p.width) * 0.55))
  const separation = Math.min(2, Math.sqrt(((absorbed - limit) * 6) / p.mass))
  return (p.split = { fraction, mass: p.mass, separation })
}

// Flight queries share a fixed set of pieces for a tick. Replace a parent
// only when all its impulses are known. The first child inherits its slot.
export function splitPieces(pieces: { p: Fragment; event: Collapse; piece: number }[], rounds: Round[]) {
  for (const { p, event, piece } of pieces) {
    const cut = p.split
    if (!cut) continue
    delete p.split
    const shape = cut.cut
    const axis = new Vector3(shape?.nx ?? 1, shape?.ny ?? 0, 0).applyQuaternion(orientation(p))
    const offset = shape
      ? new Vector3(
          shape.pieces[1].x - shape.pieces[0].x,
          shape.pieces[1].y - shape.pieces[0].y,
          0,
        ).applyQuaternion(orientation(p))
      : undefined
    const { center } = solid(p)
    const omega = new Vector3(p.rollRate, p.pitchRate, p.spin)
    function child(share: number, sign: number) {
      const part = shape?.pieces[sign === -1 ? 0 : 1]
      const shift = offset
        ? offset.clone().multiplyScalar(sign * (1 - share))
        : axis.clone().multiplyScalar((sign * (1 - share) * p.width) / 2)
      const displacement = part ? new Vector3(part.x, part.y, 0).applyQuaternion(orientation(p)) : shift
      const velocity = new Vector3(p.vx, p.vy, p.vz)
        .add(omega.clone().cross(shift))
        .addScaledVector(axis, sign * (1 - share) * cut!.separation)
      const fragment: Fragment = {
        ...p,
        generation: (p.generation ?? 0) + 1,
        width: part?.width ?? p.width * share,
        ...(part && shape
          ? {
              depth: part.depth,
              sectionShape: {
                height: shape.height,
                vertices: part.vertices.map(([x, y]): Vertex => [x - part.x, y - part.y]),
              },
            }
          : {}),
        mass: p.mass * share,
        x: p.x + displacement.x,
        y: p.y + displacement.y,
        vx: velocity.x,
        vy: velocity.y,
        vz: velocity.z,
      }
      fragment.z += center.z + displacement.z - solid(fragment).center.z
      // Avoid placing the trimmed corner of a replacement below the floor.
      fragment.z = Math.max(p.z, fragment.z)
      return fragment
    }
    const a = child(cut.fraction, -1),
      b = child(1 - cut.fraction, 1)
    event.fragments[piece] = a
    cut.other = event.fragments.push(b) - 1
    event.splits = (event.splits ?? 0) + 1
    for (const r of rounds)
      if (r.fragmentPass?.delete(p)) {
        r.fragmentPass.add(a)
        r.fragmentPass.add(b)
      }
  }
}
