import type { SunMap } from './daylight'
import { orbitRange } from './fieldLight'
import { clamp } from './model'
import type { OrbitView } from './orbit'

export type FieldLens = { view: OrbitView; sun: SunMap; strength: number }
export const taps = [
  [1, 0],
  [0, 1],
  [2, 2],
  [-2, 2],
] as const
export const shaftSteps = 6
export const shaftStride = 0.24
export const sunlight = [0.415, 0.308, 0.15]
export const shadow = [0.25, 0.2, 0.105]
export const haze = [14, 11, 6]

// Keep the weapon, face and hands inside one focus band. A tight lens
// shortens the transition but never changes the size of that band.
export function focusFalloff(width: number) {
  return clamp(2.8 / width, 0.18, 0.85)
}

function horizon(d: number, scale: number) {
  return clamp(d * scale, -1, 1) * clamp(1.4 - Math.abs(d) * 3, 0, 1)
}

// The depth buffer stores camera-space z, negative in front of the lens.
// Work on the tiny field recording, before the tape overlay and HUD. See
// LensPass for the same gather on devices with a WebGL 2 context.
export function develop(
  image: ImageData,
  source: Uint8ClampedArray,
  depth: Float32Array,
  widthM: number,
  heightM: number,
  { view, sun, strength }: FieldLens,
) {
  const { width: w, height: h, data } = image
  const { sx, sy, rise, run } = view
  const dx = sx * run,
    dy = sy * run
  const falloff = focusFalloff(widthM)
  const distances = taps.map(([x, y]) => w * y + x)
  const scales = taps.map(([x, y]) => w / (2.4 * widthM * Math.hypot(x, y)))
  source.set(data)
  for (let j = 0; j < h; j++) {
    const t = ((j + 0.5) / h - 0.5) * heightM
    for (let i = 0; i < w; i++) {
      const k = j * w + i,
        p = k * 4
      if (!source[p + 3]) continue
      const z = depth[k]
      const range = orbitRange + z
      const blur = clamp((Math.abs(range) - 0.95) * falloff, 0, 1)
      let r = source[p],
        g = source[p + 1],
        b = source[p + 2],
        weight = 1
      let contact = 0
      if (i >= 2 && j >= 2 && i < w - 2 && j < h - 2)
        for (let n = 0; n < taps.length; n++) {
          const step = distances[n]
          const a = depth[k + step] - z,
            c = depth[k - step] - z
          // Opposed samples cancel on a slope. Only a crease or contact
          // darkens the image. Reject distant surfaces across an edge.
          contact += Math.max(0, horizon(a, scales[n]) + horizon(c, scales[n]) - 0.12)
          if (!blur) continue
          for (let side = -1; side <= 1; side += 2) {
            const q = k + side * step
            if (!source[4 * q + 3] || Math.abs(depth[q] + orbitRange) < 0.95) continue
            const mix = blur * (n < 2 ? 1 : blur * 0.64)
            r += source[4 * q] * mix
            g += source[4 * q + 1] * mix
            b += source[4 * q + 2] * mix
            weight += mix
          }
        }
      const shade = (1 - Math.min(0.33, contact * 0.09)) / weight
      r *= shade
      g *= shade
      b *= shade
      if (strength > 0) {
        const s = ((i + 0.5) / w - 0.5) * widthM
        const along = t * rise + range * run
        const x = view.x + sy * s + sx * along
        const y = view.y - sx * s + sy * along
        const height = view.z - t * run + range * rise
        const lit = sun.visibility(x, y, height)
        // Integrate only the last stretch of air in front of the nearest
        // fragment. A shaft behind a passing soldier stops at his outline.
        let air = 0
        for (let n = 1; n <= shaftSteps; n++) {
          const d = n * shaftStride
          air += sun.visibility(x + dx * d, y + dy * d, height + rise * d)
        }
        const scatter =
          Math.max(0, air / shaftSteps - 0.34) * strength * clamp(0.45 - range * 0.17, 0.35, 1)
        r += r * (lit * sunlight[0] - shadow[0]) * strength + scatter * haze[0]
        g += g * (lit * sunlight[1] - shadow[1]) * strength + scatter * haze[1]
        b += b * (lit * sunlight[2] - shadow[2]) * strength + scatter * haze[2]
      }
      data[p] = r
      data[p + 1] = g
      data[p + 2] = b
    }
  }
}
