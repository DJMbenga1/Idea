import { inWater } from './battlefield'
import { fixtures, verge, scars } from './wallDetail'
import type { FieldLens } from './fieldLens'
import { doorLeaves } from './doorMotion'
import { CoverFaces, spallGeometry } from './coverFaces'
import { lampHeight } from './fieldLight'
import { impactFragments } from './impactArt'
import { boughs } from './canopy'
import { paved } from './millYard'
import { rainField, cellSeed } from './precipitation'
import { kickup, leafLift, strikes, trample } from './groundMotion'
import { droplets, surfaceMark } from './spatter'
import { sprays, pools, poolSize, seepage, releases } from './trauma'
import * as THREE from 'three'
import { bracken, grassClump, foliageCluster, trunkGeometry } from './foliage'
import { risers } from './animation'
import { altitude, elevation, foundation, inside, storey, type Box } from './arena'
import type { FloorView } from './floors'
import { clamp, random } from './model'
import { cutHeight, type OrbitView } from './orbit'
import type { Battle, Unit } from './sim'
import { flight, items } from './spent'
import { thickness } from './tumble'
import { winds } from './weather'

// The original map is painted in east, (south − elevation) × 5/7.
// Sample that exact raster on a height grid, including the fresh shadows,
// tracks and damage. Both renderers use the same triangles and depth test.
const steps = 36
const raster = 512
const scaleY = 5 / 7
function tile(x: number, y: number) {
  const geometry = new THREE.BoxGeometry(1, 1, 1)
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, x * 0.5 + 0.009 + uv.getX(i) * 0.482, y * 0.5 + 0.009 + uv.getY(i) * 0.482)
  return geometry
}
// A flat, dark centre and a lighter, broken rim for pools on a deck.
// Reuse the same indexed mesh with a different orientation at each site.
function stainGeometry() {
  const geo = new THREE.BufferGeometry()
  const vertices = [0, 0, 0],
    colors = [0.16, 0.16, 0.16],
    indices: number[] = []
  const count = 44,
    rand = random(686)
  for (let i = 0; i < count; i++) {
    const a = (2 * Math.PI * i) / count
    const d = 0.89 + 0.09 * Math.sin(3 * a) + 0.095 * Math.cos(5 * a) + 0.16 * (rand() - 0.5)
    vertices.push(Math.cos(a) * d, 0, Math.sin(a) * d)
    const light = 0.57 + rand() * 0.43
    colors.push(light, light, light)
    indices.push(0, ((i + 1) % count) + 1, i + 1)
  }
  const uv: number[] = []
  for (let i = 0; i < vertices.length; i += 3)
    uv.push(vertices[i] * 0.45 + 0.5, vertices[i + 2] * 0.45 + 0.5)
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

export class OrbitScene {
  private canvas = document.createElement('canvas')
  private surface = new THREE.CanvasTexture(this.canvas)
  private base = new THREE.MeshBasicMaterial({ map: this.surface })
  private ground = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1, steps, steps), this.base, 1)
  private atlas: THREE.Texture
  private texture = new THREE.MeshStandardMaterial({ roughness: 0.92 })
  private matte = new THREE.MeshStandardMaterial({ roughness: 0.82 })
  private wood = new THREE.InstancedMesh(tile(0, 0), this.texture, 512)
  private rock = new THREE.InstancedMesh(tile(1, 1), this.texture, 512)
  private plank = new THREE.InstancedMesh(tile(0, 1), this.texture, 512)
  private block = new THREE.InstancedMesh(new THREE.BoxGeometry(), this.matte, 4096)
  private round = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 7, 5), this.matte, 2048)
  private chips = new THREE.InstancedMesh(new THREE.BoxGeometry(), this.matte, 1024)
  private roots = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.52, 0.045, 1, 6), this.matte, 512)
  private shingle = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 5, 3), this.matte, 1024)
  private spray = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 4, 3), this.matte, 1024)
  private drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 6, 4), this.matte, 2304)
  private tinted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
  private holes = new THREE.InstancedMesh(spallGeometry(), this.tinted, 256)
  private stains = new THREE.InstancedMesh(stainGeometry(), this.tinted, 384)
  private ferns = new THREE.InstancedMesh(bracken(), this.tinted, 180)
  private grass = new THREE.InstancedMesh(grassClump(), this.tinted, 6144)
  private leaves = new THREE.InstancedMesh(foliageCluster(), this.tinted, 1024)
  private trunk = new THREE.InstancedMesh(trunkGeometry(), this.tinted, 64)
  private bark = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.36, 0.5, 1, 9), this.matte, 1024)
  private faces = new CoverFaces()
  readonly meshes = [
    this.faces.mesh,
    this.ground,
    this.wood,
    this.rock,
    this.plank,
    this.block,
    this.round,
    this.drops,
    this.spray,
    this.chips,
    this.roots,
    this.shingle,
    this.holes,
    this.stains,
    this.grass,
    this.ferns,
    this.leaves,
    this.trunk,
    this.bark,
  ]
  private object = new THREE.Object3D()
  private color = new THREE.Color()
  private brightness = 1
  constructor(scene: THREE.Scene, images: THREE.LoadingManager) {
    this.atlas = new THREE.TextureLoader(images).load('/art/materials.webp')
    this.texture.map = this.atlas
    this.canvas.width = this.canvas.height = raster
    this.surface.colorSpace = this.atlas.colorSpace = THREE.SRGBColorSpace
    this.surface.minFilter = THREE.LinearFilter
    this.surface.generateMipmaps = false
    this.atlas.anisotropy = 4
    for (const mesh of this.meshes) {
      mesh.count = 0
      mesh.frustumCulled = false
      mesh.castShadow = mesh.receiveShadow =
        mesh !== this.ground && mesh !== this.drops && mesh !== this.spray && mesh !== this.stains
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      scene.add(mesh)
    }
    this.faces.mesh.castShadow = false
    this.ground.setMatrixAt(0, new THREE.Matrix4())
    this.ground.setColorAt(0, this.color.setHex(0xffffff))
  }
  dispose() {
    this.faces.dispose()
    for (const m of [this.texture, this.matte, this.tinted, this.atlas, this.base, this.surface])
      m.dispose()
  }
  paint(b: Battle, view: OrbitView, width: number, height: number) {
    const z0 = elevation(b.terrain, view.x, view.y)
    const ahead = ((view.z - z0) * view.run) / view.rise
    const cx = view.x - view.sx * ahead,
      cy = view.y - view.sy * ahead
    const radius = Math.max(Math.abs(ahead) + 1, Math.hypot(width, height / view.rise) * 0.62 + 0.55)
    const span = radius * 2
    const g = this.canvas.getContext('2d', { willReadFrequently: true })!
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.fillStyle = '#413e2d'
    g.fillRect(0, 0, raster, raster)
    const sy = span * 1.36
    g.setTransform(raster / span, 0, 0, raster / (sy * scaleY), raster / 2, raster / 2)
    g.translate(-cx, -(cy - z0) * scaleY)
    g.lineCap = 'round'
    const geometry = this.ground.geometry
    const pos = geometry.getAttribute('position'),
      uv = geometry.getAttribute('uv')
    for (let j = 0, k = 0; j <= steps; j++)
      for (let i = 0; i <= steps; i++, k++) {
        const x = cx + (i / steps - 0.5) * span,
          y = cy + (j / steps - 0.5) * span
        const z = elevation(b.terrain, x, y)
        pos.setXYZ(k, x, z, y)
        uv.setXY(k, i / steps, clamp(0.5 - (y - z - cy + z0) / sy, 0, 1))
      }
    pos.needsUpdate = uv.needsUpdate = this.surface.needsUpdate = true
    this.ground.count = 1
    return g
  }

  private part(
    mesh: THREE.InstancedMesh,
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    tint: number,
    yaw = 0,
    tilt = 0,
    roll = 0,
  ) {
    if (mesh.count === mesh.instanceMatrix.count) return
    const o = this.object
    o.position.set(x, z, y)
    o.rotation.set(roll, -yaw, tilt, 'YXZ')
    o.scale.set(w, h, d)
    o.updateMatrix()
    mesh.setMatrixAt(mesh.count, o.matrix)
    mesh.setColorAt(mesh.count++, this.color.setHex(tint).multiplyScalar(this.brightness))
  }

  private doors(b: Battle, view: OrbitView, door: Box, open: boolean, time: number) {
    const base = foundation(b.terrain, door)
    for (const leaf of doorLeaves(door, open, time)) {
      const h = cutHeight(leaf.bounds, b.terrain, view)
      if (h < 0.02) continue
      const { cx, cy, ux, uy, length, angle } = leaf
      // Every fitting rides on the leaf. Clip vertical trim to the same
      // cutaway as the panel so the latch never floats above a low wall.
      const fitting = (
        along: number,
        out: number,
        low: number,
        high: number,
        w: number,
        d: number,
        tint: number,
        wood = false,
      ) => {
        const top = Math.min(h, high)
        if (top <= low) return
        this.part(
          wood ? this.plank : this.block,
          cx + along * ux - out * uy,
          cy + along * uy + out * ux,
          base + (low + top) / 2,
          w,
          d,
          top - low,
          tint,
          angle,
        )
      }
      fitting(0, 0, 0, h, length - 0.012, 0.082, 0x825134, true)
      for (const j of [-1, 1]) {
        const edge = j * (length * 0.5 - 0.058)
        fitting(edge, 0, 0, h, 0.105, 0.118, 0xae7c4c, true)
        for (const rail of [0.105, 0.93, 2.25])
          fitting(0, j * 0.049, rail - 0.07, rail + 0.07, length - 0.18, 0.025, 0xa16e42, true)
        for (const [bottom, top] of [
          [0.23, 0.79],
          [1.07, 2.11],
        ]) {
          fitting(0, j * 0.045, bottom, top, length - 0.32, 0.014, 0xb58956, true)
          fitting(0, j * 0.054, bottom, bottom + 0.027, length - 0.29, 0.02, 0xcca26b)
        }
        fitting(length / 2 - 0.105, j * 0.062, 0.91, 1.12, 0.061, 0.02, 0x372922)
        fitting(length / 2 - 0.114, j * 0.092, 1.03, 1.072, 0.041, 0.073, 0x977047)
        fitting(length / 2 - 0.161, j * 0.132, 1.04, 1.07, 0.144, 0.027, 0xe0bd70)
        for (const at of [0.3, 1.97]) {
          fitting(-length / 2 + 0.041, j * 0.065, at, at + 0.128, 0.103, 0.019, 0x45372b)
          fitting(-length / 2, j * 0.07, at - 0.01, at + 0.137, 0.028, 0.035, 0x896647)
        }
      }
    }
  }

  private hardware(o: Box, base: number, h: number) {
    for (const sign of [-1, 1])
      fixtures(o, sign, (kind, axis, at, digits) => {
        const edge = axis ? o.y + (sign > 0 ? o.d : 0) : o.x + (sign > 0 ? o.w : 0)
        const fit = (
          offset: number,
          low: number,
          high: number,
          width: number,
          depth: number,
          out: number,
          tint: number,
          round = false,
        ) => {
          const top = Math.min(high, h)
          if (top <= low) return
          const cross = edge + sign * out
          this.part(
            round ? this.bark : this.block,
            axis ? at + offset : cross,
            axis ? cross : at + offset,
            base + (low + top) / 2,
            axis ? width : depth,
            axis ? depth : width,
            top - low,
            tint,
          )
        }
        if (kind === 'post') {
          fit(0, 0, 1.31, 0.138, 0.046, 0.018, 0x392f26)
          fit(0, 0.03, 1.29, 0.105, 0.02, 0.043, 0x864a2d)
          for (let i = 0; i < 4; i++)
            fit(0, 0.1 + 0.34 * i, 0.143 + 0.34 * i, 0.045, 0.025, 0.064, 0xb29969)
        } else if (kind === 'pipe') {
          fit(0, 0, o.h, 0.107, 0.107, 0.076, 0x704733, true)
          for (let i = 0.14; i < o.h; i += 0.93) {
            fit(0, i, i + 0.11, 0.138, 0.138, 0.076, 0x403c31, true)
            fit(0, i + 0.09, i + 0.115, 0.146, 0.146, 0.076, 0x95846a, true)
          }
        } else if (kind === 'fuse') {
          // Raised steel cabinet with a folded rain hood, vents and paired
          // conduit. Hardware is cut at the same plane as its supporting wall.
          for (const j of [-1, 1]) {
            fit(j * 0.118, 0.035, 0.99, 0.04, 0.04, 0.052, 0x564b3a, true)
            for (const z of [0.22, 0.7, 0.88])
              fit(j * 0.118, z, z + 0.048, 0.065, 0.065, 0.055, 0x9d8f71, true)
          }
          fit(0, 0.91, 1.59, 0.51, 0.14, 0.069, 0x292e29)
          fit(0, 0.94, 1.58, 0.477, 0.024, 0.149, 0x556b60)
          fit(0, 1.59, 1.624, 0.57, 0.2, 0.092, 0x7d5937)
          for (let j = 0; j < 3; j++)
            fit(0, 1 + j * 0.042, 1.021 + j * 0.042, 0.28, 0.025, 0.168, 0x28352f)
          fit(0.2, 1.18, 1.29, 0.047, 0.035, 0.17, 0xc2b389)
          if (h >= 1.48) this.faces.plate(axis, sign, at, edge + sign * 0.166, base + 1.34, 0.265, 0.265)
        } else if (kind === 'address') {
          fit(0, 1.51, 1.86, 0.43, 0.048, 0.032, 0x362b21)
          if (h >= 1.86)
            this.faces.plate(axis, sign, at, edge + sign * 0.06, base + 1.686, 0.405, 0.34, digits)
        } else {
          // A folded-back louvred shutter, kept clear of the actual window.
          fit(0, 0.94, 2.31, 0.508, 0.067, 0.044, 0x203934)
          for (const j of [-1, 1]) fit(0.219 * j, 0.94, 2.31, 0.052, 0.046, 0.081, 0x648374)
          for (let n = 0; n < 12; n++)
            fit(
              0,
              0.99 + n * 0.108,
              1.065 + n * 0.108,
              0.38,
              0.038,
              0.076,
              n % 3 === 0 ? 0x517365 : 0x466b5d,
            )
          for (const z of [1.11, 2.11]) fit(0.076, z, z + 0.052, 0.34, 0.042, 0.113, 0x48382a)
        }
      })
  }

  private cover(b: Battle, view: OrbitView, o: Box, time: number) {
    if (o.part === 'door') return this.doors(b, view, o, false, time)
    const h = cutHeight(o, b.terrain, view)
    if (h < 0.02) return
    const { w, d } = o,
      x = o.x + w / 2,
      y = o.y + d / 2
    const base = foundation(b.terrain, o),
      top = base + h,
      z = base + h / 2
    const wood = o.kind === 'wood',
      deck = o.part === 'deck'
    if (o.kind === 'tree') {
      this.part(this.trunk, x, y, z, w * 0.87, d * 0.87, h, 0x7b6048, x + y)
      const randomTree = random(Math.floor(x * 143 + y * 569))
      for (let i = 0; i < 8; i++) {
        const a = i * 2.4 + randomTree() * 0.4
        const len = 0.32 + 0.51 * randomTree()
        const dx = len * Math.cos(a),
          dy = len * Math.sin(a)
        const end = elevation(b.terrain, x + dx, y + dy)
        const dz = Math.min(h, 0.24 + randomTree() * 0.22) + base - end
        this.part(
          this.roots,
          x + dx / 2,
          y + dy / 2,
          end + dz / 2,
          0.13,
          0.16,
          Math.hypot(len, dz),
          i % 2 ? 0x574a31 : 0x604930,
          a,
          Math.atan2(len, dz),
        )
      }
      if (h === o.h)
        for (const q of boughs(o, b.terrain, time)) {
          const p = view.project(q.x, q.y, q.z)
          if (p.depth > 0 && Math.abs(p.x) < 1.18 && Math.abs(p.y) < 1.39) continue
          this.part(
            this.bark,
            (x + q.x) / 2,
            (y + q.y) / 2,
            q.z - 0.59,
            0.13,
            0.13,
            Math.hypot(q.length, 1.18),
            0x57432d,
            q.angle,
            -Math.atan2(q.length, 1.18),
          )
          this.part(
            this.leaves,
            q.x,
            q.y,
            q.z,
            q.size,
            q.size * 1.05,
            q.size * 0.92,
            [0x5b6b3c, 0x4c5a32, 0x707d49][q.i % 3],
            q.angle,
          )
        }
      return
    }
    const mesh = deck ? this.plank : wood ? this.wood : this.rock
    const tint = deck
      ? 0xa78b71
      : o.kind === 'masonry'
        ? 0xba7656
        : o.kind === 'house'
          ? 0xffedd0
          : 0xffffff
    // Subdivide long faces to keep the texel scale of mortar and grain.
    const nx = Math.ceil(w / 3),
      ny = Math.ceil(d / 3)
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++)
        this.part(
          mesh,
          o.x + ((i + 0.5) * w) / nx,
          o.y + ((j + 0.5) * d) / ny,
          z,
          w / nx,
          d / ny,
          h,
          tint,
        )
    if (!deck) this.faces.add(o, view, base, h)
    if (o.kind === 'masonry' || o.part === 'wall') this.hardware(o, base, h)
    verge(o, (x, y, size, yaw, grass) => {
      const z = elevation(b.terrain, x, y)
      if (grass) this.part(this.grass, x, y, z, size * 2.9, size * 2, size * 1.45, 0x73753e, yaw)
      else
        this.part(
          this.shingle,
          x,
          y,
          z + size * 0.12,
          size,
          size * 0.78,
          size * 0.57,
          o.kind === 'masonry' && yaw < 1.4 ? 0x984b32 : yaw < 2 ? 0x61503a : 0xbba786,
          yaw,
        )
    })
    if (wood) {
      for (const t of [-1, 1]) {
        // Raised metal straps, nail heads and recessed lifting handles.
        const bx = x + t * (w / 2 - 0.12)
        if (h > 0.36) {
          const fx = x + t * (w / 2 + 0.009)
          this.part(this.block, fx, y, top - 0.23, 0.027, 0.46, 0.14, 0x453427)
          this.part(this.block, fx + t * 0.024, y, top - 0.25, 0.046, 0.32, 0.036, 0x94866a)
          for (const j of [-1, 1]) {
            const fy = y + j * (d / 2 + 0.022)
            for (const nz of [base + 0.082, top - 0.082])
              this.part(this.round, bx, fy, nz, 0.042, 0.028, 0.042, 0xb4aa91)
            this.part(
              this.block,
              fx + t * 0.017,
              y + j * 0.166,
              top - 0.238,
              0.054,
              0.037,
              0.093,
              0x685b48,
            )
          }
          // Faded orientation arrows on opposite faces.
          if (h > 0.98)
            for (const offset of [-0.065, 0.065]) {
              const px = x - t * (w / 2 - 0.39) + offset,
                py = y + t * (d / 2 + 0.005)
              this.part(this.block, px, py, top - 0.31, 0.032, 0.012, 0.19, 0xc6b07f)
              for (const j of [-1, 1])
                this.part(
                  this.block,
                  px + j * 0.023,
                  py,
                  top - 0.237,
                  0.027,
                  0.012,
                  0.088,
                  0xc6b07f,
                  0,
                  j * 0.74,
                )
            }
        }
        this.part(this.block, bx, y, z, 0.057, d + 0.022, h + 0.024, 0x454332)
        this.part(this.block, x, y + t * (d / 2 - 0.055), top, w, 0.084, 0.025, 0x937250)
      }
    } else if (!deck) {
      // A separate lip catches the sun. The weathered top is cropped
      // against the original joints even when only one section survives.
      const thickness = Math.min(0.056, h)
      this.part(
        this.block,
        x,
        y,
        top - thickness / 2 + 0.008,
        w + 0.028,
        d + 0.028,
        thickness,
        o.part === 'sill' ? 0xc1b599 : 0x736751,
      )
      this.faces.cap(o, top + 0.012)
      if (o.part === 'sill' && h === o.h) {
        // A painted reveal, drip lip and bare timber on the worn edges.
        this.part(this.plank, x, y, top + 0.04, w + 0.17, d + 0.025, 0.068, 0xb3a589)
        for (const j of [-1, 1]) {
          this.part(this.block, x + j * (w / 2 + 0.071), y, top + 0.035, 0.027, d, 0.059, 0x876040)
          this.part(this.block, x + j * (w / 2 + 0.064), y, top + 0.073, 0.036, d, 0.009, 0xe0cfab)
          const edge = y + j * (d / 2 - 0.033)
          const post: Box = { ...o, y: edge - 0.033, d: 0.066, base: top, h: 1.49, structure: undefined }
          const rise = cutHeight(post, b.terrain, view)
          if (rise > 0.01) {
            this.part(this.plank, x, edge, top + rise / 2, w + 0.051, 0.074, rise, 0xa9865b)
            this.part(this.block, x, edge - j * 0.04, top + rise / 2, 0.113, 0.049, rise, 0x426758)
            if (rise > 0.29)
              this.part(this.block, x, edge - j * 0.067, top + 0.205, 0.072, 0.023, 0.129, 0x604531)
          }
        }
      }
      if (o.part === 'wall' && h > 0.45)
        this.part(this.plank, x, y, base + 0.072, w + 0.027, d + 0.027, 0.145, 0x89725d)
    }
    scars(o, h, (axis, sign, at, level, radius, spin) => {
      const dx = axis === 'x' ? x + sign * (w / 2 + 0.006) : o.x + at
      const dy = axis === 'top' ? o.y + level : axis === 'y' ? y + sign * (d / 2 + 0.006) : o.y + at
      const yaw = axis === 'x' ? (-sign * Math.PI) / 2 : sign < 0 ? Math.PI : 0
      const tint = wood ? 0xe2ae6e : o.kind === 'masonry' ? 0xd49c77 : 0xecd4ad
      this.part(
        this.holes,
        dx,
        dy,
        axis === 'top' ? top + 0.016 : base + level,
        radius,
        0.014,
        radius,
        tint,
        axis === 'top' ? spin : yaw,
        axis === 'top' ? 0 : spin,
        axis === 'top' ? -Math.PI / 2 : 0,
      )
    })
  }
  build(
    b: Battle,
    lens: FieldLens,
    floors: FloorView,
    time: number,
    width: number,
    height: number,
    observer?: Unit,
    gore = false,
  ) {
    const env = b.environment
    const { view, sun, strength } = lens
    const near = (x: number, y: number, z: number, pad: number) => {
      const p = view.project(x, y, z)
      return Math.abs(p.x) < width / 2 + pad && Math.abs(p.y) < height / 2 + pad
    }
    const light =
      env?.illumination(
        { ...view, lift: view.z - elevation(b.terrain, view.x, view.y) - 0.82 },
        time,
        floors.shown,
      ) ?? 1
    this.brightness = 0.25 + 0.71 * light
    // The yard lights hang above the path. No post in the walking lane.
    if (env)
      for (const lamp of env.yard) {
        const { x, y } = lamp
        const z = altitude(env, lamp) + lampHeight
        if (!near(x, y, z, 3.5)) continue
        this.part(this.block, x, y, z + 1.98, 0.017, 0.017, 3.5, 0x211f1a)
        this.part(this.bark, x, y, z + 0.22, 0.15, 0.15, 0.21, 0x373b36)
        this.part(this.bark, x, y, z + 0.115, 0.44, 0.44, 0.124, 0x47514c)
        this.part(this.bark, x, y, z + 0.05, 0.48, 0.48, 0.033, 0x30352d)
        const level = this.brightness
        const on = env.lights.includes(lamp)
        if (on) this.brightness += (1 - env.ambient(time)) * 12
        this.part(this.round, x, y, z, 0.186, 0.186, 0.24, on ? 0xffeab2 : 0x393c3b)
        this.brightness = level
        this.part(this.bark, x, y, z - 0.128, 0.12, 0.12, 0.03, 0x292922)
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3
          this.part(
            this.block,
            x + 0.094 * Math.cos(a),
            y + 0.094 * Math.sin(a),
            z - 0.04,
            0.009,
            0.009,
            0.18,
            0x262720,
          )
        }
      }
    for (const box of b.boxes) {
      if (box.integrity === 0) continue
      if (box.part === 'deck') {
        if (!floors.onFloor(box, true)) continue
      } else if (box.upper && !floors.onFloor(box, true)) continue
      const base = foundation(b.terrain, box)
      if (
        near(
          box.x + box.w / 2,
          box.y + box.d / 2,
          base + box.h / 2,
          Math.hypot(box.w, box.d, box.h) / 2 + (box.kind === 'tree' ? 2.4 : 0.2),
        )
      )
        this.cover(b, view, box, time)
    }
    for (const door of env?.open ?? []) {
      if (!floors.onFloor(door, !!door.upper)) continue
      if (near(door.x + door.w / 2, door.y + door.d / 2, foundation(b.terrain, door) + door.h / 2, 2.6))
        this.doors(b, view, door, true, time)
    }
    this.faces.flush(this.brightness)
    // A few specks of dust catch the light at a threshold. Use real
    // depth-tested particles, so a passing hand can hide one from view.
    if (env && strength > 0.3) {
      const level = this.brightness
      for (const room of env.homes) {
        const z0 = room.base! + (floors.above.has(room) ? storey : 0)
        if (
          !near(room.x + room.w / 2, room.y + room.d / 2, z0 + 1.5, Math.hypot(room.w, room.d, 3) * 0.5)
        )
          continue
        const rng = random(cellSeed(Math.floor(room.x), Math.floor(room.y)))
        for (let i = 0; i < room.w * room.d * 4; i++) {
          const x = room.x + 0.55 + rng() * (room.w - 1.1) + 0.13 * Math.sin(time * 0.9 + i * 2.4)
          const y = room.y + 0.55 + rng() * (room.d - 1.1) + 0.12 * Math.cos(time * 1.2 + i * 1.6)
          const z = z0 + 0.4 + 2.14 * rng() + 0.29 * Math.cos(time * 0.52 + i)
          if (!near(x, y, z, 0.02)) continue
          const intensity = strength * sun.visibility(x, y, z)
          if (intensity < 0.25) continue
          const r = (0.017 + 0.005 * Math.sin(i)) * intensity
          this.brightness = 0.92 + intensity * (1 + 0.4 * Math.sin(1.7 * time + i))
          this.part(this.spray, x, y, z, r, r, r, 0xffe7ad)
        }
      }
      this.brightness = level
    }
    // Do not reveal off-camera engagements in the personal feed.
    if (!observer)
      impactFragments(b, time, floors, near, (p) => {
        const spark = p.kind === 'spark'
        const light = this.brightness
        if (spark) this.brightness = 2.55
        this.part(
          p.kind === 'water' ? this.spray : this.chips,
          p.x,
          p.y,
          p.z,
          p.length,
          p.width,
          p.width * 0.68,
          p.tint,
          p.yaw,
          p.tilt,
        )
        this.brightness = light
      })
    if (gore && floors.above.size) {
      // The floor texture follows the soil. Upstairs stains instead
      // sit on the deck so they disappear in the downstairs cutaway.
      const stain = (x: number, y: number, lift: number, r: number, dry: boolean) => {
        if (lift < storey / 2 || !floors.onFloor({ x, y, lift })) return
        const z = altitude(b.terrain, { x, y, lift }) + 0.009
        if (!near(x, y, z, r * 1.5)) return
        const seed = random(Math.floor(x * 2427 + y * 8191))
        const tint = dry ? 0x582418 : 0x79090c
        this.part(this.stains, x, y, z, r * 1.15, r, 1, tint, seed() * Math.PI)
        for (let i = 0; i < 13; i++) {
          const a = seed() * 2 * Math.PI,
            d = r * (0.78 + 0.48 * seed())
          const size = r * (0.014 + 0.076 * seed() ** 2)
          this.part(
            this.drops,
            x + d * Math.cos(a),
            y + d * Math.sin(a),
            z,
            2 * size,
            1.4 * size,
            0.004,
            tint,
            a,
          )
        }
      }
      for (const [x, y, lift, size] of b.plan.sector?.blood ?? []) stain(x, y, lift, size, true)
      for (const p of pools(b))
        if (p.time <= time && (!observer || p.side === observer.side))
          stain(p.x, p.y, p.lift ?? 0, poolSize(p, time), time - (p.until ?? p.time) > 48)
      for (const p of releases(b)) {
        if (observer && p.side !== observer.side) continue
        const s = seepage(b, p, time)
        if (s) stain(s.x, s.y, s.lift, s.radius, time - p.time > 48)
      }
    }
    // Use depth-tested geometry for the orbit lens. A red trace behind
    // a sleeve or a wall should disappear as the viewer moves around it.
    if (gore)
      for (const e of sprays(b)) {
        if (!e.blood || time < e.time || (observer && e.side !== observer.side)) continue
        for (const d of droplets(b, e)) {
          const age = time - e.time - d.delay
          if (age < 0) continue
          if (age >= d.duration) {
            if (
              !d.surface &&
              (d.lift ?? 0) >= storey / 2 &&
              near(d.x, d.y, d.z, 0.3) &&
              floors.onFloor(d)
            )
              this.part(
                this.drops,
                d.x,
                d.y,
                d.z + 0.01,
                4.2 * d.r,
                2.3 * d.r,
                0.01,
                0x700806,
                Math.atan2(d.dy, d.dx),
              )
            if (!d.surface || !near(d.x, d.y, d.z, 0.48) || !floors.onFloor(d)) continue
            const m = surfaceMark(d, age - d.duration)
            if (
              !m ||
              !b.boxes.includes(m.box) ||
              m.z > m.base + cutHeight(m.box, b.terrain, view) + 0.009
            )
              continue
            this.part(
              this.drops,
              m.x,
              m.y,
              m.z,
              m.rx * 2,
              m.ry * 2,
              m.rz * 2,
              age < 6 ? 0x991412 : 0x610c0b,
            )
            continue
          }
          if (!floors.onFloor(e)) continue
          const blur = Math.min(0.018, age)
          const t = age - blur / 2
          const x = e.x + d.dx * t,
            y = e.y + d.dy * t,
            z = e.z + t * (d.dz - 4.905 * t)
          if (!near(x, y, z, 0.2)) continue
          const vz = d.dz - 9.81 * t,
            run = Math.hypot(d.dx, d.dy)
          const width = d.r * 1.85
          this.part(
            this.drops,
            x,
            y,
            z,
            width + blur * Math.hypot(vz, run),
            width,
            width,
            Number.parseInt(d.color.slice(1), 16),
            Math.atan2(d.dy, d.dx),
            Math.atan2(vz, run),
          )
        }
      }
    for (const { lower, home } of env?.stairs ?? []) {
      const run = 2.5 / risers,
        rise = storey / risers
      if (!near(lower.x + 1.25, lower.y, home.base! + storey / 2, 2.7)) continue
      for (const side of [-1, 1]) {
        this.part(
          this.plank,
          lower.x + 1.25,
          lower.y + side * 0.68,
          home.base! + storey * 0.5 - 0.21,
          Math.hypot(2.5, storey),
          0.09,
          0.19,
          0xa77958,
          0,
          Math.atan2(storey, 2.5),
        )
      }
      for (let i = 0; i < risers; i++) {
        const x = lower.x + (i + 0.5) * run,
          z = home.base! + (i + 0.5) * rise
        this.part(this.plank, x, lower.y, z - rise / 2, run, 1.5, rise, 0xb49369)
        this.part(this.block, x - run / 2, lower.y, z - 0.019, 0.04, 1.5, 0.038, 0xc5a577)
      }
    }
    // Sway is keyed to the plant's position, independent of frame count.
    const wind = winds[env?.wind ?? 'Calm']
    const steps = strikes(b, time, observer).filter((p) =>
      near(p.x, p.y, elevation(b.terrain, p.x, p.y), 1),
    )
    for (const p of steps) {
      if (b.map === 2)
        for (let i = 0; i < 3; i++) {
          const leaf = leafLift(p, time, wind, i)
          if (!leaf) continue
          const { x, y, z, angle, tilt, length } = leaf
          this.part(
            this.shingle,
            x,
            y,
            elevation(b.terrain, x, y) + 0.018 + z,
            length,
            length * 0.49,
            0.012,
            [0x96743d, 0xc09450, 0x9b562f][i],
            angle,
            tilt,
          )
        }
      kickup(b, p, time, (x, y, z, r, wet) =>
        this.part(
          this.spray,
          x,
          y,
          z,
          r,
          r,
          wet ? r * 1.68 : r * 0.72,
          wet ? 0xd6e3e4 : 0x89725c,
          p.angle,
        ),
      )
    }
    if (env) {
      // Cover the visible ground and the displaced tops of the rain streaks.
      const radius = Math.min(16, 3 + Math.hypot(width, height / view.rise) * 0.6 + 2 / view.rise)
      const yaw = Math.atan2(wind.y, wind.x)
      const tilt = Math.atan(0.23 * Math.hypot(wind.x, wind.y))
      rainField(
        env,
        time,
        {
          left: view.x - radius,
          right: view.x + radius,
          top: view.y - radius,
          bottom: view.y + radius,
        },
        ({ x, y, z, age, length }) => {
          if (!near(x, y, z, 0.32)) return
          if (age > 0) {
            if (age < 0.12)
              this.part(this.spray, x, y, z + age * (0.65 - age * 4.905), 0.024, 0.024, 0.04, 0xbbcfd1)
            return
          }
          const r = 0.011 + length * 0.026
          this.part(
            this.spray,
            x - wind.x * 0.115 * length,
            y - wind.y * 0.115 * length,
            z + length / 2,
            r,
            r,
            length / Math.cos(tilt),
            length > 0.18 ? 0xafd0e5 : 0x899d9d,
            yaw,
            tilt,
          )
        },
      )
    }
    if (env) {
      // Clusters of loose stone and short verge grass give the foreground
      // depth between the taller brush clumps. Leave the paths indoors clear.
      const radius = Math.min(14, Math.hypot(width, height / view.rise) * 0.56 + view.z / view.rise + 1)
      for (let i = Math.floor(view.x - radius); i < view.x + radius; i++)
        for (let j = Math.floor(view.y - radius); j < view.y + radius; j++) {
          const rng = random(cellSeed(i, j) ^ 0x1ca54)
          const x = i + rng(),
            y = j + rng()
          if (
            !near(x, y, elevation(env, x, y), 0.66) ||
            env.homes.some((h) => inside(h, { x, y }, -0.4)) ||
            inWater(env.land, { x, y }, 0.5)
          )
            continue
          if (b.map === 2) {
            const f = random(cellSeed(i, j) ^ 0x75ac29)
            if (f() < 0.48) {
              const press = trample(steps, x, y, time)
              const size = 0.38 + 0.29 * f()
              const gust = 0.09 * Math.sin(time * 2.6 + x * 1.7 + y * 1.1)
              this.part(
                this.ferns,
                x,
                y,
                elevation(env, x, y),
                size,
                size,
                size * (1 - 0.82 * press),
                f() < 0.6 ? 0x7e893c : 0x556a37,
                0.41 * f(),
                gust * wind.x,
                -gust * wind.y,
              )
            }
          }
          const concrete = b.map === 3 && !env.site && paved(x, y)
          const seam =
            concrete &&
            Math.min(Math.abs(x - 5 * Math.round(x / 5)), Math.abs(y - 5 * Math.round(y / 5))) < 0.085
          if (concrete && !seam && rng() < 0.67) continue
          if (seam || (!concrete && rng() < 0.48)) {
            const h = (0.06 + 0.11 * rng()) * (1 - 0.82 * trample(steps, x, y, time))
            this.part(
              this.grass,
              x,
              y,
              elevation(env, x, y),
              0.28,
              0.24,
              h,
              rng() < 0.55 ? 0x939653 : 0x75743a,
              rng() * 6,
            )
          }
          const tint = [0x978569, 0x615342, 0x766953, 0xb3a183, 0x524b41]
          for (let k = 0; k < 6; k++) {
            const a = rng() * 6.28,
              d = 0.45 * rng()
            const px = x + d * Math.cos(a),
              py = y + d * Math.sin(a)
            const r = (0.04 + rng() ** 2 * 0.115) * (concrete ? 0.66 : 1)
            this.part(
              this.shingle,
              px,
              py,
              elevation(env, px, py) + r * 0.08,
              r,
              r * 0.7,
              r * 0.43,
              tint[Math.floor(rng() * tint.length)],
              a,
              0.23 * (rng() - 0.5),
            )
          }
        }
    }
    for (const p of env?.brush ?? []) {
      if (!near(p.x, p.y, altitude(b.terrain, p), p.radius + 0.5)) continue
      const rng = random(Math.round(p.x * 4123 + p.y * 173))
      for (let k = 0; k < 48; k++) {
        const a = k * 2.4,
          r = Math.sqrt(rng()) * p.radius,
          x = p.x + Math.cos(a) * r,
          y = p.y + Math.sin(a) * r
        const h = (0.17 + 0.44 * rng()) * (1 - (0.55 * r) / p.radius)
        const z = elevation(b.terrain, x, y)
        if (!near(x, y, z, 0.75) || env!.homes.some((h) => inside(h, { x, y }))) continue
        const sway = 0.058 * Math.sin(time * 3 + 2 * x + y) * h
        // Bend about the roots in the local wind direction.
        const pressure = trample(steps, x, y, time)
        const tilt = 0.09 * Math.sin(a) + 0.93 * pressure
        this.part(
          this.grass,
          x,
          y,
          z,
          0.46,
          0.41,
          h * (1 - 0.66 * pressure),
          [0x77803d, 0x999456, 0x617442][k % 3],
          a,
          tilt - sway * (wind.x * Math.cos(a) + wind.y * Math.sin(a)),
          sway * (wind.y * Math.cos(a) - wind.x * Math.sin(a)),
        )
      }
    }
    for (const e of b.debris) {
      for (const p of e.fragments) {
        if (
          !near(p.x, p.y, p.z, Math.max(p.width, p.depth)) ||
          !floors.onFloor(p, p.z - elevation(b.terrain, p.x, p.y) >= storey - 0.01)
        )
          continue
        const h = thickness(p)
        const q = p.rotation
        // Convert the fragment's east/south/up quaternion to Three's east/up/south axes.
        const rot = q
          ? new THREE.Euler().setFromQuaternion(new THREE.Quaternion(-q[0], -q[2], -q[1], q[3]), 'YXZ')
          : undefined
        this.part(
          this.block,
          p.x,
          p.y,
          p.z + h / 2,
          p.width,
          p.depth,
          h,
          e.cause === 'Roof' ? 0xb26442 : e.area.kind === 'masonry' ? 0xa06c53 : 0xc1ac8c,
          rot ? -rot.y : p.angle,
          rot?.z,
          rot?.x,
        )
      }
    }
    const piece = (x: number, y: number, lift: number, angle: number, mag: boolean, z?: number) => {
      if (!floors.onFloor({ x, y, lift })) return
      const floor = altitude(b.terrain, { x, y, lift })
      if (!near(x, y, z ?? floor, 0.3)) return
      const tilt = Math.min(1, ((z ?? floor) - floor) * 12) * Math.sin(angle * 0.7)
      this.part(
        mag ? this.block : this.round,
        x,
        y,
        (z ?? floor) + (mag ? 0.023 : 0.011),
        mag ? 0.188 : 0.07,
        mag ? 0.073 : 0.026,
        mag ? 0.046 : 0.024,
        mag ? 0x454640 : 0xe6b455,
        angle,
        tilt,
      )
    }
    for (const p of b.plan.sector?.spent ?? []) piece(...p)
    for (const e of items(b)) {
      if (e.time > time || (observer && observer.side !== e.side)) continue
      const p = flight(b.terrain, e, time)
      piece(p.x, p.y, e.lift ?? 0, p.angle, e.magazine, p.z)
    }
  }
}
