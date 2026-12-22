import type { Kit } from './wardrobe'
import * as THREE from 'three'

// Each row describes a cross section running from the bottom to the top.
// Axes are forward, up and right. The seam always closes down the back.
type Ring = [number, number, number, number?, number?]
function form(rows: Ring[], detail: number, folds = 0, square = 1, face?: Kit) {
  const geometry = new THREE.BufferGeometry()
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    color: number[] = []
  for (const [row, [y, x, z, offset = 0, shade = 1]] of rows.entries()) {
    for (let k = 0; k <= detail; k++) {
      const angle = (k / detail - 0.5) * 2 * Math.PI
      const power = (v: number) => Math.sign(v) * Math.abs(v) ** square
      const crinkle =
        Math.sin(3 * angle + row * 0.59) * Math.cos(row * 0.22) + 0.6 * Math.cos(angle * 7 - row)
      const wrinkle = folds * crinkle
      let forward = power(Math.cos(angle)) * x * (1 + wrinkle) + offset
      let lateral = power(Math.sin(angle)) * z * (1 + wrinkle)
      let s = k / detail,
        t = y + 0.5
      if (face) {
        // Shape the bridge, eye sockets and cheekbones before projecting the facial albedo.
        const gaussian = (a: number, b: number, w: number, h: number) =>
          Math.exp(-(((Math.abs(lateral) - a) / w) ** 2 + ((y - b) / h) ** 2))
        if (Math.cos(angle) > 0) {
          forward +=
            face.nose * 0.145 * gaussian(0, -0.065, 0.185, 0.123) +
            0.055 * gaussian(0, 0.028, 0.135, 0.18)
          forward += (face.brow - 1) * 0.14 * gaussian(0.37, 0.116, 0.39, 0.054)
          forward -= 0.049 * gaussian(0.38, 0.068, 0.21, 0.065)
          forward += 0.031 * gaussian(0.48, -0.043, 0.33, 0.085)
        }
        // Project before widening the jaw so the skin follows the mesh.
        // Keep the ear and the background of the photograph off the temples.
        const side = Math.abs(lateral)
        const wrap = 0.33 * lateral * (1 - 0.196 * THREE.MathUtils.smoothstep(side, 0.5, 1))
        s =
          ((face.portrait % 4) + 0.5 + wrap * (1 - 0.24 * THREE.MathUtils.smoothstep(-y, 0.17, 0.45))) /
          4
        t =
          (7 - Math.floor(face.portrait / 4) + THREE.MathUtils.clamp(0.47 + y * 0.955, 0.015, 0.985)) / 8
        lateral *=
          1 +
          (face.jaw - 1) * THREE.MathUtils.smoothstep(-y, 0.1, 0.4) +
          (face.cheeks - 1) * gaussian(0.76, -0.04, 0.5, 0.12)
      }
      vertices.push(forward, y + wrinkle * 0.28, lateral)
      const value = shade * (1 + wrinkle * 1.45)
      color.push(value, value, value)
      uv.push(s, t)
      if (k === detail || row === rows.length - 1) continue
      const p = row * (detail + 1) + k,
        q = p + detail + 1
      indices.push(p, q, p + 1, p + 1, q, q + 1)
    }
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  geometry.computeVertexNormals()
  return geometry
}
export function fabric(
  shape:
    | 'joint'
    | 'cap'
    | 'peak'
    | 'bush'
    | 'knit'
    | 'forearm'
    | 'sleeve'
    | 'trousers'
    | 'shell'
    | 'coveredShell'
    | 'band'
    | 'goggles'
    | 'vest'
    | 'pack'
    | 'boot',
): THREE.BufferGeometry {
  switch (shape) {
    case 'joint':
      return form(
        Array.from({ length: 11 }, (_, k): Ring => {
          const a = (k / 10 - 0.5) * Math.PI
          return [Math.sin(a) * 0.5, Math.cos(a), Math.cos(a)]
        }),
        14,
        0.01,
      )
    case 'sleeve':
      return form(
        [
          [-0.54, 0.1, 0.1],
          [-0.5, 0.86, 0.88, 0, 0.65],
          [-0.465, 0.91, 0.93],
          [-0.44, 0.93, 0.92],
          [-0.41, 0.87, 0.86, 0, 0.67],
          [-0.36, 1, 0.94],
          [-0.29, 0.92, 0.92],
          [-0.15, 1.03, 1],
          [-0.08, 0.94, 0.9, 0, 0.8],
          [0.04, 1.055, 1],
          [0.17, 1, 0.98],
          [0.26, 1.08, 1.08],
          [0.39, 1, 0.95],
          [0.49, 0.86, 0.82],
          [0.54, 0.52, 0.51],
          [0.56, 0.1, 0.1],
        ],
        14,
        0.039,
      )
    case 'trousers':
      return form(
        [
          [-0.54, 0.3, 0.3],
          [-0.5, 0.88, 0.86],
          [-0.45, 0.86, 0.85, 0, 0.7],
          [-0.4, 1, 1],
          [-0.36, 1, 1],
          [-0.31, 0.95, 0.95, 0, 0.84],
          [-0.24, 1.04, 1],
          [-0.16, 0.968, 0.96, 0, 0.73],
          [-0.1, 1.04, 1, 0, 1.08],
          [-0.05, 1, 1, 0, 0.82],
          [0.01, 1.03, 1.01, 0, 1.16],
          [0.06, 1.04, 0.99, 0, 0.88],
          [0.125, 1.05, 1.03],
          [0.21, 1.01, 1],
          [0.29, 1.04, 1.06],
          [0.44, 1.06, 1],
          [0.54, 0.83, 0.81],
        ],
        16,
        0.035,
      )
    case 'cap':
      return form(
        [
          [-0.5, 0.18, 0.25],
          [-0.48, 1, 1, 0, 0.68],
          [-0.41, 1.015, 1.01],
          [-0.35, 1, 1],
          [-0.21, 1.03, 1.04],
          [0.1, 0.99, 0.96, 0.025],
          [0.34, 0.89, 0.81, 0.064],
          [0.423, 0.785, 0.72, 0.08, 0.87],
          [0.48, 0.52, 0.5, 0.08],
          [0.5, 0.01, 0.01],
        ],
        26,
        0.014,
        0.84,
      )
    case 'peak': {
      // A creased bill with a curved front edge and dipped corners.
      const bill = form(
        [
          [-0.49, 0.1, 0.1],
          [-0.46, 0.99, 0.99, 0, 0.52],
          [-0.26, 1, 1, 0, 0.62],
          [0.32, 1, 1],
          [0.45, 0.92, 0.94, 0, 0.73],
          [0.47, 0.88, 0.89],
          [0.5, 0, 0],
        ],
        26,
        0,
        0.75,
      )
      const p = bill.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        p.setY(i, p.getY(i) - 1.8 * p.getZ(i) ** 2 - 0.8 * p.getX(i))
      }
      bill.computeVertexNormals()
      return bill
    }
    case 'bush': {
      // A floppy, double-sided canvas brim and soft, low crown.
      const hat = form(
        [
          [-0.38, 0.04, 0.04],
          [-0.4, 0.62, 0.62, 0, 0.45],
          [-0.47, 0.8, 0.83, 0, 0.53],
          [-0.61, 1, 1, 0, 0.6],
          [-0.55, 1, 1],
          [-0.53, 0.97, 0.972, 0, 0.72],
          [-0.39, 0.77, 0.8],
          [-0.32, 0.64, 0.64, 0, 0.74],
          [-0.03, 0.635, 0.624],
          [0.24, 0.61, 0.6],
          [0.435, 0.57, 0.55, 0, 0.85],
          [0.5, 0.51, 0.48],
          [0.45, 0.31, 0.29],
          [0.43, 0.01, 0.01],
        ],
        32,
        0.014,
      )
      const p = hat.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i)
        const brim = Math.max(0, Math.hypot(x, z) - 0.64)
        p.setY(i, p.getY(i) + brim * (0.33 * z + 0.27 * Math.sin(5 * x + z) + 0.64 * x))
      }
      hat.computeVertexNormals()
      return hat
    }
    case 'knit':
      return form(
        [
          [-0.5, 0.1, 0.1],
          [-0.49, 1, 1],
          [-0.44, 1.05, 1.045],
          [-0.16, 1.04, 1.02],
          [-0.12, 1, 1],
          [-0.11, 0.968, 0.97, 0, 0.44],
          [0.03, 0.96, 0.956],
          [0.23, 0.85, 0.82, -0.046],
          [0.39, 0.67, 0.66, -0.09],
          [0.475, 0.37, 0.4, -0.16],
          [0.5, 0.01, 0.01, -0.2],
        ],
        26,
        0.012,
      )
    case 'forearm':
      return form(
        [
          [-0.51, 0.54, 0.59],
          [-0.39, 0.65, 0.71],
          [-0.24, 0.71, 0.73],
          [-0.04, 0.82, 0.87],
          [0.19, 1, 1],
          [0.33, 1.02, 0.96],
          [0.45, 0.86, 0.87],
          [0.52, 0.74, 0.8],
        ],
        16,
      )
    case 'band':
      return form(
        [
          [-0.5, 1, 1, 0, 0.6],
          [-0.43, 1.01, 1.01],
          [0.43, 0.99, 0.99],
          [0.5, 0.98, 0.98, 0, 0.65],
        ],
        32,
        0,
        0.94,
      )
    case 'goggles': {
      // One curved lens with a notch around the nose.
      const lens = form(
        [
          [-0.5, 0.65, 0.87],
          [-0.37, 1, 0.96],
          [0.24, 1, 1],
          [0.46, 0.89, 0.94],
          [0.5, 0.51, 0.89],
        ],
        32,
        0,
        0.38,
      )
      const p = lens.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i),
          y = p.getY(i)
        p.setX(i, p.getX(i) - z * z * 2.15)
        p.setY(i, y + Math.max(0, -y) * 0.61 * Math.exp(-z * z * 18))
      }
      lens.computeVertexNormals()
      return lens
    }
    case 'coveredShell': {
      // The fabric-covered U.S. helmet extends over the ears and nape.
      const shell = fabric('shell')
      const p = shell.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i)
        const lower = THREE.MathUtils.smoothstep(-y, 0.025, 0.48)
        p.setY(i, y - 0.37 * lower * (1 - THREE.MathUtils.smoothstep(x, 0.25, 0.67)))
        p.setX(i, x + 0.065 * lower * Math.max(0, x))
      }
      shell.computeVertexNormals()
      return shell
    }
    case 'shell':
      return form(
        [
          [-0.5, 0.25, 0.32],
          [-0.48, 0.99, 1.04, 0, 0.48],
          [-0.435, 1.01, 1.04],
          [-0.38, 0.99, 1, 0, 0.84],
          [-0.34, 1, 0.98],
          [-0.09, 0.96, 0.96, -0.016],
          [0.11, 0.86, 0.898, -0.054],
          [0.28, 0.726, 0.74, -0.065],
          [0.404, 0.514, 0.52, -0.086],
          [0.473, 0.295, 0.288, -0.071],
          [0.5, 0, 0],
        ],
        26,
        0.005,
        0.94,
      )
    case 'vest':
      return form(
        [
          [-0.5, 0.93, 0.91, 0, 0.67],
          [-0.457, 0.98, 0.97],
          [-0.226, 1, 0.98],
          [0.04, 1, 1],
          [0.258, 0.98, 1],
          [0.357, 0.969, 0.96],
          [0.45, 0.924, 0.86],
          [0.49, 0.88, 0.786],
          [0.5, 0, 0],
        ],
        20,
        0.006,
        0.72,
      )
    case 'pack':
      return form(
        [
          [-0.5, 0, 0],
          [-0.47, 0.83, 0.84, 0, 0.62],
          [-0.39, 0.97, 1],
          [-0.27, 1, 1],
          [0.05, 1, 1, 0, 0.89],
          [0.17, 0.99, 1, 0, 0.6],
          [0.2, 1.075, 1.04, 0, 1.22],
          [0.28, 1.05, 1.03],
          [0.415, 0.97, 0.95],
          [0.49, 0.8, 0.87],
          [0.5, 0.12, 0.15],
        ],
        16,
        0.017,
        0.49,
      )
    case 'boot':
      return form(
        [
          [-0.5, 0.02, 0.1],
          [-0.498, 0.99, 1, 0, 0.5],
          [-0.32, 1, 1, 0, 0.6],
          [-0.3, 0.98, 0.974, 0, 0.75],
          [-0.27, 0.97, 0.962],
          [-0.07, 0.95, 0.96],
          [0.05, 0.881, 0.94, -0.04],
          [0.17, 0.69, 0.925, -0.19],
          [0.37, 0.59, 0.9, -0.274],
          [0.5, 0.54, 0.84, -0.3],
        ],
        18,
        0.009,
        0.73,
      )
  }
}
export function sculptFace(face: Kit) {
  return form(
    [
      [-0.5, 0.15, 0.29, 0.34],
      [-0.455, 0.564, 0.563, 0.289],
      [-0.386, 0.82, 0.706, 0.083],
      [-0.291, 0.962, 0.83],
      [-0.21, 1, 0.88],
      [-0.13, 1, 0.918],
      [-0.08, 0.994, 0.963],
      [-0.052, 0.99, 0.973],
      [-0.025, 0.963, 1],
      [0.016, 0.981, 0.993],
      [0.063, 0.942, 0.968],
      [0.118, 0.978, 0.943],
      [0.173, 1, 0.94],
      [0.24, 0.997, 0.927],
      [0.37, 0.78, 0.8],
      [0.48, 0.41, 0.45],
      [0.5, 0.05, 0.05],
    ],
    36,
    0,
    0.87,
    face,
  )
}
export function panel(geo: THREE.BufferGeometry, index: number, pattern = 0) {
  const coords = geo.getAttribute('uv')
  for (let i = 0; i < coords.count; i++) {
    const x = coords.getX(i),
      y = coords.getY(i)
    const s = THREE.MathUtils.clamp(pattern & 1 ? 1 - x : x, 0.014, 0.986)
    const t = THREE.MathUtils.clamp(pattern & 2 ? 1 - y : y, 0.02, 0.98)
    coords.setXY(i, ((index % 2) + s) * 0.5, ((index < 2 ? 1 : 0) + t) * 0.5)
  }
  return geo
}
