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

// Irregular leaf masses with a dark underside and lighter sunlit edges.
// Vary the silhouette in object space so a camera turn won't move the leaves.
export function foliageCluster() {
  const geo = new THREE.SphereGeometry(0.5, 11, 8)
  const pos = geo.getAttribute('position')
  const shades = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const noise = Math.sin(49 * x + 55 * y + 39 * z) + Math.cos(25 * x - 52 * z)
    const scale = 1 + 0.17 * noise
    pos.setXYZ(i, x * scale, y * scale, z * scale)
    const v = (0.82 + y * 0.54) * (0.95 + 0.31 * noise)
    shades.push(v, v, v)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3))
  geo.computeVertexNormals()
  return geo
}
