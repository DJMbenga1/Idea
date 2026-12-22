import { doorLeaves } from './doorMotion'
import { foundation, storey, type Box, type Terrain } from './arena'
import { boughs } from './canopy'
import type { Environment } from './environment'
import { clamp, random } from './model'
import type { OrbitView } from './orbit'
import { intensity } from './weather'

// The same sun as the boot and canopy shadows. Horizontal offsets for one
// metre of rise. A point and its shadow share the coordinates (x-az, y-bz).
export const sunX = 0.75,
  sunY = 0.36
export const span = 384,
  density = 24
const empty = -1000

export function directSun(env: Environment | undefined, view: OrbitView, time: number) {
  if (!env) return 1
  const daylight = clamp(1 - (1 - env.ambient(time)) / 0.68, 0, 1)
  if (!daylight) return 0
  const rain = intensity(env.conditions, env.wind, view, time, 'Rain', env.bounds)
  const fog = intensity(env.conditions, env.wind, view, time, 'Fog', env.bounds)
  return daylight * (1 - 0.84 * rain - 0.67 * fog)
}

// A local light-space height buffer, shared by the two renderers. Build it
// from physical cover, never the shortened walls visible to the camera.
// Units are deliberately absent. An observer cannot learn of an unseen
// soldier by spotting a moving shadow in an otherwise empty doorway.
export class SunMap {
  readonly heights = new Float32Array(span * span)
  left = 0
  top = 0
  update(view: OrbitView, terrain: Environment | number, boxes: Box[], time: number) {
    // Lock texels to the landscape even when the camera moves sub-pixel.
    this.left = Math.floor((view.x - sunX * view.z) * density) - span / 2
    this.top = Math.floor((view.y - sunY * view.z) * density) - span / 2
    this.heights.fill(empty)
    for (const o of boxes) {
      if (o.integrity === 0) continue
      if (o.shell) {
        for (const wall of o.shell) this.solid(wall, terrain)
      } else this.solid(o, terrain)
      if (o.kind === 'tree') this.crown(o, terrain, time)
    }
    if (typeof terrain !== 'number') {
      for (const door of terrain.open) {
        const z = foundation(terrain, door)
        for (const leaf of doorLeaves(door, true, time)) {
          // Axis-aligned at rest. During the swing use short sections so
          // sunlight can pass through the opening between the two leaves.
          const { x, y, w, d } = leaf.bounds
          if (Math.min(w, d) < 0.1) this.box(x, y, w, d, z, z + door.h)
          else
            for (let i = 0; i < 16; i++) {
              const t = ((i + 0.5) / 16 - 0.5) * leaf.length
              this.box(
                leaf.cx + t * leaf.ux - 0.05,
                leaf.cy + t * leaf.uy - 0.05,
                0.1,
                0.1,
                z,
                z + door.h,
              )
            }
        }
      }
      for (const home of terrain.homes) {
        const roof = home.shell![0].roof!
        const n = Math.max(1, Math.round(home.w / 2))
        const w = home.w / n
        // Seal the ceiling at the eaves, leaving collapsed strips open.
        // On the lower floor, the remaining deck still blocks the light.
        const z = home.base! + (home.d >= 8 ? 2 : 1) * storey
        for (let i = 0; i < n; i++)
          if (!roof.dropped.has(i)) this.box(home.x + i * w, home.y, w, home.d, z, z + 0.1)
      }
    }
  }

  private solid(o: Box, terrain: Terrain) {
    if (o.integrity === 0) return
    const z = foundation(terrain, o)
    this.box(o.x, o.y, o.w, o.d, z, z + o.h)
  }

  // Intersect an upward ray with each slab of the box. Keeping the
  // highest exit, rather than a binary footprint, lets the same light
  // fall across the floor, a moving sleeve and the wall behind it.
  private box(x: number, y: number, w: number, d: number, lo: number, hi: number) {
    const i0 = Math.max(0, Math.ceil((x - sunX * hi) * density - this.left))
    const i1 = Math.min(span - 1, Math.floor((x + w - sunX * lo) * density - this.left))
    if (i0 > i1) return
    const j0 = Math.max(0, Math.ceil((y - sunY * hi) * density - this.top))
    const j1 = Math.min(span - 1, Math.floor((y + d - sunY * lo) * density - this.top))
    for (let j = j0; j <= j1; j++) {
      const side = (y - (j + this.top) / density) / sunY
      const low = Math.max(lo, side),
        high = Math.min(hi, side + d / sunY)
      for (let i = i0; i <= i1; i++) {
        const start = (x - (i + this.left) / density) / sunX
        const end = Math.min(high, start + w / sunX)
        const k = i + span * j
        if (end >= Math.max(low, start) && end > this.heights[k]) this.heights[k] = end
      }
    }
  }

  private crown(o: Box, terrain: Environment | number, time: number) {
    const z = foundation(terrain, o) + o.h
    const cx = (o.x - sunX * z) * density - this.left
    const cy = (o.y - sunY * z) * density - this.top
    const pad = 4 * density
    if (cx < -pad || cy < -pad || cx > span + pad || cy > span + pad) return
    const rng = random(Math.floor(o.x * 1747 + o.y * 971))
    for (const p of boughs(o, terrain, time)) {
      // Separate clusters leave pinholes of sun between moving boughs.
      for (let j = 0; j < 17; j++) {
        const a = j * 2.4
        const r = Math.sqrt(rng()) * p.size * 0.52
        const x = (p.x + r * Math.cos(a) - sunX * p.z) * density - this.left
        const y = (p.y + r * Math.sin(a) - sunY * p.z) * density - this.top
        const size = (0.052 + rng() * 0.108) * density
        for (let v = Math.max(0, Math.ceil(y - size)); v <= Math.min(span - 1, y + size); v++) {
          const half = 1.45 * Math.sqrt(Math.max(0, size * size - (v - y) ** 2))
          for (let u = Math.max(0, Math.ceil(x - half)); u <= Math.min(span - 1, x + half); u++) {
            const k = v * span + u
            if (this.heights[k] < p.z) this.heights[k] = p.z
          }
        }
      }
    }
  }

  // Filter visibility after the depth test to avoid interpolating across
  // discontinuities (e.g. between a windowsill and open sky).
  visibility(x: number, y: number, z: number) {
    const u = (x - z * sunX) * density - this.left
    const v = (y - z * sunY) * density - this.top
    const i = Math.floor(u),
      j = Math.floor(v)
    if (i < 0 || j < 0 || i >= span - 1 || j >= span - 1) return 1
    const edge = Math.min(1, Math.min(u, v, span - 1 - u, span - 1 - v) / 20)
    const k = i + span * j
    const a = u - i,
      b = v - j
    const h = this.heights,
      limit = z + 0.095
    const upper = (h[k] > limit ? 1 - a : 0) + (h[k + 1] > limit ? a : 0)
    const lower = (h[k + span] > limit ? 1 - a : 0) + (h[k + span + 1] > limit ? a : 0)
    return 1 - edge * (upper + b * (lower - upper))
  }
}
