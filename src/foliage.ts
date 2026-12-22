import * as THREE from 'three'
import { random } from './model'

// One clump of bent blades, rooted at the origin. Both sides need
// normals because the small software renderer culls back faces too.
export function grassClump() {
  const rng = random(257)
  const geo = new THREE.BufferGeometry()
  const positions: number[] = [],
    indices: number[] = [],
    shades: number[] = []
  for (let j = 0; j < 15; j++) {
    const a = j * 2.4,
      c = Math.cos(a),
      s = Math.sin(a)
    const r = 0.12 + 0.25 * rng()
    const top = 0.55 + 0.47 * rng()
    const tone = 0.67 + 0.62 * rng()
    for (const side of [-1, 1]) {
      const first = positions.length / 3
      const point = (distance: number, h: number, w: number) => {
        positions.push(c * distance - s * w * side, h, s * distance + c * w * side)
        const value = (0.26 + Math.max(0, h) * 0.83) * tone
        shades.push(value, value, value)
      }
      point(r * 0.4, -0.11, -0.045)
      point(r * 0.4, -0.11, 0.045)
      point(r * 0.77, top * 0.62, -0.047)
      point(r * 0.77, top * 0.62, 0.047)
      point(r * 1.67, top, 0)
      for (const n of [0, 1, 2, 2, 1, 3, 2, 3, 4]) indices.push(first + n)
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Layer folded leaf sprays around a dark core. Each leaflet has separate
// front and back vertices so the software depth test sees both surfaces.
export function foliageCluster() {
  const rng = random(34681)
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  for (let i = 0; i < 104; i++) {
    const angle = i * 2.4
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const rise = 2 * rng() - 1,
      reach = Math.sqrt(1 - rise * rise)
    const r = 0.24 + 0.22 * rng()
    const length = 0.09 + 0.18 * rng(),
      width = 0.035 + 0.083 * rng()
    const slope = rise * 0.5 + rng() * 0.83 - 0.43
    const light = (0.72 + 0.31 * rise) * (0.61 + 0.93 * rng())
    const side = rng() - 0.5
    for (const sign of [-1, 1]) {
      const base = points.length / 3
      const vertex = (along: number, across: number, height: number, tone: number) => {
        const d = r * reach + length * along,
          w = across * width
        points.push(
          c * d - s * w,
          r * rise * 0.85 + length * (slope * along + height) + w * side,
          s * d + c * w,
        )
        const v = light * tone * (sign === 1 ? 1 : 0.64)
        colors.push(v, v, v * 0.9)
      }
      vertex(-0.95, 0, 0, 0.41)
      vertex(-0.16, -1, 0, 0.78)
      vertex(0, 0, 0.2, 1.2)
      vertex(-0.12, 1, 0, 0.97)
      vertex(0.63, 0, 0, 1.23)
      const order = [0, 2, 1, 1, 2, 4, 4, 2, 3, 3, 2, 0]
      for (const k of sign === 1 ? order : order.reverse()) indices.push(base + k)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((points.length / 3) * 2), 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Longitudinal bark ridges, flared roots, moss and a light broken top.
export function trunkGeometry() {
  const rng = random(975311)
  const sides = 40,
    rings = 14
  const geo = new THREE.CylinderGeometry(0.33, 0.5, 1, sides, rings)
  const p = geo.attributes.position
  const colors = []
  const ribs = Array.from({ length: sides }, () => rng())
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      t = p.getY(i) + 0.5
    const a = Math.atan2(z, x)
    const rib = ribs[(i % (sides + 1)) % sides]
    const cap = i >= (sides + 1) * (rings + 1)
    const scale = 0.91 + rib * 0.15 + 0.066 * Math.sin(a * 5 + t * 4) + 0.19 * (1 - t) ** 10
    p.setXYZ(i, x * scale, t - 0.5, z * scale)
    const shade = cap ? 1.54 : (0.51 + rib * 0.78 + rng() * 0.32) * (0.59 + Math.min(0.5, t * 3))
    colors.push(shade, shade * (t < 0.2 ? 1.24 : 1), shade * 0.92)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

// Five arching fronds. Build both sides of each leaflet so a gust can
// roll the plant over without the undersides disappearing in software.
export function bracken() {
  const rng = random(632)
  const geo = new THREE.BufferGeometry()
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  for (let j = 0; j < 5; j++) {
    const a = j * 2.4
    const c = Math.cos(a),
      s = Math.sin(a)
    const rise = 0.4 + 0.5 * rng()
    const reach = 0.35 + 0.38 * rng()
    const height = (t: number) => rise * t * (2.65 - 1.86 * t)
    const blade = (t: number, end: number, w: number, spread: number, bend: number) => {
      for (const side of [1, -1]) {
        const base = points.length / 3
        const vertex = (d: number, k: number, h: number, shade: number) => {
          points.push(c * d * reach - s * k, h, s * d * reach + c * k)
          const l = shade * (side === 1 ? 1 : 0.58) * (0.61 + 0.65 * t)
          colors.push(l, l, l * 0.82)
        }
        vertex(t, -w * side, height(t), 0.64)
        vertex(t, w * side, height(t), 0.76)
        vertex(end, spread + w * side, height(end) + bend, 1.31)
        vertex(end, spread - w * side, height(end) + bend, 1.09)
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
      }
    }
    for (let k = 0; k < 8; k++) {
      const t = k / 8
      blade(t, t + 1 / 8, 0.013 - t * 0.008, 0, 0)
      if (!k) continue
      for (const sign of [-1, 1]) {
        const width = 0.14 * (1 - t) ** 0.6
        blade(t, t + 0.123, 0.029 - t * 0.013, width * sign, 0.05 - rng() * 0.115)
      }
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((points.length / 3) * 2), 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
