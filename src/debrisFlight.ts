import { planSplit } from './fragmentation'
import { Vector3 } from 'three'
import type { Battle, Round } from './sim'
import type { Fragment, Collapse } from './collapse'
import { angular, solid } from './tumble'
import { reach } from './prism'
import type { Vec } from './body'
import { resolveLayers, brick, timber, tile } from './material'

type Piece = {
  p: Fragment
  event: Collapse
  fall: number
  piece: number
  velocity: Vector3
  radius: number
}
type Strike = Piece & { t: number; normal: Vector3; incidence: number; thickness: number; arm: Vector3 }

// Predict translation using the opening velocity for this flight step.
// Rotation and contact impulses are integrated in the debris substeps.
export function flightPieces(b: Battle) {
  return b.debris.flatMap((event, fall) =>
    event.fragments.map((p, piece) => ({
      event,
      fall: fall < b.collapses.length ? fall : -1,
      piece,
      p,
      radius: reach(p),
      velocity: new Vector3(p.vx, p.vy, p.vz),
    })),
  )
}

// Clip a relative ray against both caps and the edge planes. A hit
// on a clipped corner therefore pays only for the actual chord.
export function fragmentContact(
  pieces: Piece[],
  r: Round,
  delta: Vec,
  dt: number,
  elapsed: number,
  end: number,
) {
  let best: Strike | undefined
  const ray = new Vector3(...delta),
    start = new Vector3(r.x, r.y, r.z)
  for (const item of pieces) {
    const { p, radius, velocity } = item
    const o = start.clone().addScaledVector(velocity, -elapsed)
    const d = ray.clone().addScaledVector(velocity, -dt)
    if (
      Math.abs(o.x - p.x) > radius + Math.abs(d.x) * end ||
      Math.abs(o.y - p.y) > radius + Math.abs(d.y) * end ||
      Math.max(o.z, o.z + d.z * end) < p.z ||
      Math.min(o.z, o.z + d.z * end) > p.z + 2 * radius
    )
      continue
    const { points, normals, center } = solid(p)
    const speed = d.length()
    if (speed < 1e-12) continue
    let lo = -Infinity,
      hi = Infinity
    let normal = normals[0]
    for (let i = -1; i < normals.length; i++) {
      const n = i < 0 ? normals[0].clone().negate() : normals[i]
      const plane = i < 0 ? points[0] : i === 0 ? points[points.length / 2] : points[i - 1]
      const gap = n.dot(plane) - n.dot(o)
      const rate = n.dot(d)
      if (Math.abs(rate) < 1e-12) {
        if (gap < 0) {
          hi = -Infinity
          break
        }
      } else if (rate < 0) {
        if (gap / rate > lo) {
          lo = gap / rate
          normal = n
        }
      } else hi = Math.min(hi, gap / rate)
    }
    const t = Math.max(0, lo)
    if (t > end || hi - t < 1e-9 || !Number.isFinite(hi) || (t < 1e-7 && r.fragmentPass?.has(p)))
      continue
    const arm = o.addScaledVector(d, t).sub(center)
    best = {
      ...item,
      t,
      arm,
      normal,
      thickness: (hi - t) * speed,
      incidence: Math.min(1, Math.abs(normal.dot(d)) / speed),
    }
    end = t
  }
  return best
}

export function strikeFragment(
  r: Round,
  hit: Strike,
  penetration: number,
  fracture: boolean | 'geometry' = false,
) {
  const { event, p, normal, incidence, thickness, arm } = hit
  const profile = event.cause === 'Roof' ? tile : event.area.kind === 'masonry' ? brick : timber
  const { name, resistance } = profile
  const result = resolveLayers(
    r.energy,
    penetration,
    incidence,
    [{ name, resistance, length: thickness }],
    profile,
  )
  const incoming = new Vector3(r.vx, r.vy, r.vz)
  const outgoing = incoming.clone().multiplyScalar(Math.sqrt(result.after / r.energy))
  if (result.result === 'Deflected') outgoing.reflect(normal)
  // A common projectile mass keeps momentum transfer in the game's
  // load scale. The contact arm turns an off-center impulse into spin.
  const impulse = incoming.sub(outgoing).multiplyScalar(0.004)
  const split =
    fracture && result.result !== 'Deflected'
      ? planSplit(event, p, arm, r.energy - result.after, fracture === 'geometry')
      : undefined
  const resting = p.resting
  p.vx += impulse.x / p.mass
  p.vy += impulse.y / p.mass
  p.vz += impulse.z / p.mass
  angular(p, arm.clone().cross(impulse)).apply(1)
  p.resting = p.bounced = false
  event.settled = undefined
  event.shotHits = (event.shotHits ?? 0) + 1
  if (result.after) {
    r.energy = result.after
    r.vx = outgoing.x
    r.vy = outgoing.y
    r.vz = outgoing.z
    if (result.result === 'Deflected') r.passages?.clear()
    ;(r.fragmentPass ??= new Set()).add(p)
  }
  return {
    name,
    ...result,
    fragment: {
      ...(split ? { split } : {}),
      fall: hit.fall,
      piece: hit.piece,
      resting,
      impulse: impulse.length(),
    },
  }
}
