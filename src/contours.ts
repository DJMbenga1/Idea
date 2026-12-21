import type { Vec } from './body'

// Rings are expressed in local half-extents, along the anatomical axis.
// [height, radius, forward offset, lateral offset]. A linear change of
// center and a concave radius curve keep the envelope convex.
type Ring = [number, number, number, number]
function profile(rows: [number, number][], lean = 0, side = 0): Ring[] {
  return rows.map(([z, r]) => [z, r, z * lean, z * side])
}
const shapes = {
  chest: profile(
    [
      [-1, 0.24],
      [-0.76, 0.68],
      [-0.38, 0.93],
      [0.15, 1],
      [0.55, 0.93],
      [0.82, 0.74],
      [1, 0.37],
    ],
    -0.06,
  ),
  abdomen: profile(
    [
      [-1, 0.32],
      [-0.63, 0.86],
      [-0.15, 0.99],
      [0.45, 0.97],
      [0.87, 0.72],
      [1, 0.36],
    ],
    0.07,
  ),
  pelvis: profile(
    [
      [-1, 0.35],
      [-0.6, 0.89],
      [0.03, 1],
      [0.68, 0.93],
      [1, 0.43],
    ],
    -0.08,
  ),
  skull: profile(
    [
      [-1, 0.24],
      [-0.67, 0.8],
      [-0.2, 0.98],
      [0.2, 1],
      [0.6, 0.86],
      [0.9, 0.5],
      [1, 0.14],
    ],
    -0.1,
  ),
  jaw: profile(
    [
      [-1, 0.37],
      [-0.48, 0.84],
      [0.18, 1],
      [0.69, 0.9],
      [1, 0.46],
    ],
    -0.19,
  ),
  lung: profile(
    [
      [-1, 0.57],
      [-0.82, 0.91],
      [-0.35, 1],
      [0.25, 0.92],
      [0.72, 0.65],
      [1, 0.25],
    ],
    -0.12,
  ),
  liver: profile(
    [
      [-1, 0.22],
      [-0.48, 0.83],
      [0.22, 1],
      [0.75, 0.82],
      [1, 0.31],
    ],
    0.05,
    0.24,
  ),
  kidney: profile(
    [
      [-1, 0.15],
      [-0.52, 0.87],
      [0, 1],
      [0.65, 0.83],
      [1, 0.22],
    ],
    -0.12,
  ),
}
export type Contour = keyof typeof shapes
const sides = 16
const edge = Math.cos(Math.PI / sides)
const around = Array.from({ length: sides }, (_, i) => [
  Math.cos((2 * Math.PI * i) / sides),
  Math.sin((2 * Math.PI * i) / sides),
])
// Intersect the side planes of the joined rings, including both end caps.
// Cache the normalized planes so animation only changes the local frame.
function mesh(rows: Ring[]) {
  const planes: [number, number, number, number][] = [
    [0, 0, 1, 1],
    [0, 0, -1, 1],
  ]
  const vertices: Vec[] = []
  for (const [i, [z, r, f, l]] of rows.entries()) {
    for (const [x, y] of around) vertices.push([f + x * r, l + y * r, z])
    if (!i) continue
    const [z0, r0, f0, l0] = rows[i - 1]
    for (let j = 0; j < sides; j++) {
      const a = (2 * Math.PI * (j + 0.5)) / sides,
        x = Math.cos(a),
        y = Math.sin(a)
      const k = ((r0 - r) * edge + x * (f0 - f) + y * (l0 - l)) / (z - z0)
      planes.push([x, y, k, edge * r + x * f + y * l + k * z])
    }
  }
  return { planes, vertices }
}
const meshes = new Map(Object.entries(shapes).map(([key, rings]) => [key, mesh(rings)]))
export const vertices = (shape: Contour) => meshes.get(shape)!.vertices
export function contourEntry(shape: Contour, a: Vec, v: Vec) {
  let near = 0,
    far = Infinity
  for (const [x, y, z, d] of meshes.get(shape)!.planes) {
    const left = d - x * a[0] - y * a[1] - z * a[2]
    const rate = x * v[0] + y * v[1] + z * v[2]
    if (Math.abs(rate) < 1e-12) {
      if (left < -1e-10) return Infinity
    } else if (rate < 0) near = Math.max(near, left / rate)
    else far = Math.min(far, left / rate)
    if (far + 1e-10 < near) return Infinity
  }
  return near
}
export function contourFor(region: string): Contour | undefined {
  switch (region) {
    case 'chest':
    case 'abdomen':
    case 'pelvis':
    case 'skull':
    case 'jaw':
      return region
  }
}
