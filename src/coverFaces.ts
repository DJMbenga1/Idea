import { random } from './model'
import { coping, scars } from './wallDetail'
import * as THREE from 'three'
import type { Box } from './arena'
import { coverSheet, finish } from './coverArt'
import type { OrbitView } from './orbit'

function materialTile(o: Box) {
  return o.kind === 'masonry'
    ? finish.brick
    : o.kind === 'house'
      ? finish.plaster
      : o.kind === 'wood'
        ? finish.case
        : finish.block
}

export function paintFace(
  g: CanvasRenderingContext2D,
  o: Box,
  w: number,
  h: number,
  alongX = true,
  height = o.h,
) {
  const sheet = coverSheet()
  const tile = materialTile(o)
  const side = sheet.width / 2
  const x = (tile % 2) * side
  const y = Math.floor(tile / 2) * side
  const length = alongX ? o.w : o.d
  facePanels(o, height, alongX, false, (start, end, u, v, du, dv) => {
    g.drawImage(
      sheet,
      x + u * side,
      y + (1 - v - dv) * side,
      du * side,
      dv * side,
      (start * w) / length,
      0,
      ((end - start) * w) / length,
      h,
    )
  })
  if (!o.structure?.marks.length) return
  g.save()
  g.scale(w / length, h / height)
  scars(o, height, (axis, sign, at, z, radius, spin) => {
    if (axis !== (alongX ? 'y' : 'x') || sign !== (alongX ? 1 : -1)) return
    g.save()
    g.translate(at, height - z)
    g.rotate(spin)
    g.fillStyle = o.kind === 'wood' ? '#c99456' : '#c3b097'
    g.beginPath()
    for (let n = 0; n < 15; n++) {
      const a = (n * 2 * Math.PI) / 15,
        r = n % 2 ? radius : radius * 0.58
      g.lineTo(r * Math.cos(a), r * Math.sin(a))
    }
    g.fill()
    g.beginPath()
    g.ellipse(0, 0, radius * 0.37, radius * 0.29, 0, 0, 2 * Math.PI)
    g.fillStyle = '#211a14'
    g.fill()
    g.restore()
  })
  g.restore()
}

// The top and sides are sampled in metres. Avoid stretching a single strip
// of the scenery atlas across the full length of an isometric wall.
export function paintCoping(g: CanvasRenderingContext2D, o: Box, w: number, d: number) {
  const sheet = coverSheet()
  coping(o, (alongX, start, end, u, width, flip) => {
    g.save()
    g.scale(w / o.w, d / o.d)
    if (!alongX) {
      g.translate(o.w, 0)
      g.rotate(Math.PI / 2)
    }
    const depth = alongX ? o.d : o.w
    if (flip) {
      g.translate(0, depth)
      g.scale(1, -1)
    }
    g.drawImage(sheet, 130 + 252 * u, 514, width * 252, 252, start, 0, end - start, depth)
    g.restore()
  })
}

// Map the surviving piece back onto the original face. The crop from a
// cutaway or a lost section must not shrink the bricks or move the paint.
export function facePanels(
  o: Box,
  height: number,
  alongX: boolean,
  reverse: boolean,
  emit: (start: number, end: number, u: number, v: number, du: number, dv: number) => void,
) {
  const original = o.structure ?? o
  const wood = o.kind === 'wood'
  const span = wood ? (alongX ? original.w : original.d) : 3.2
  const repeat = wood ? o.h : 3.2
  const length = alongX ? o.w : o.d
  // Continue plaster across the door jambs, window sill and lintel.
  const offset =
    o.kind === 'house' && o.face ? (alongX ? o.x : o.y) : alongX ? o.x - original.x : o.y - original.y
  const rise = o.part === 'lintel' ? 2.35 : 0
  let x = 0
  while (x < length - 1e-6) {
    const u = (offset + x) / span
    const tile = Math.floor(u + 1e-6)
    const end = Math.min(length, (tile + 1) * span - offset)
    const left = Math.max(0, u - tile)
    const width = (end - x) / span
    emit(x, end, reverse ? 1 - left : left, rise / repeat, reverse ? -width : width, height / repeat)
    x = end
  }
}

// One jagged ring of spalled material round a dark recessed core. Individual
// impacts rotate and scale this mesh, preserving a single instanced draw.
export function spallGeometry() {
  const geo = new THREE.BufferGeometry()
  const positions = [0, 0, 0],
    indices: number[] = [],
    colors = [0.009, 0.007, 0.005]
  const count = 15
  const rng = random(276)
  for (let j = 0; j < count; j++) {
    const a = (2 * Math.PI * j) / count
    const c = Math.cos(a),
      s = Math.sin(a)
    const core = 0.24 + 0.15 * rng()
    const edge = 0.59 + 0.4 * rng()
    const light = 0.42 + 0.55 * rng()
    positions.push(
      c * core,
      s * core,
      0.17,
      c * (core + 0.13),
      s * (core + 0.13),
      1,
      c * edge,
      s * edge,
      0.18,
    )
    colors.push(0.045, 0.035, 0.027, light, light, light, light * 0.46, light * 0.41, light * 0.33)
    const l = 1 + 3 * j,
      r = 1 + 3 * ((j + 1) % count)
    indices.push(0, l, r, l, l + 1, r, r, l + 1, r + 1, l + 1, l + 2, r + 1, r + 1, l + 2, r + 2)
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// A single changing mesh for all visible vertical faces. The regular boxes
// behind it still supply the top, shadow caster and newly exposed ends.
export class CoverFaces {
  private geometry = new THREE.BufferGeometry()
  private texture = new THREE.Texture(coverSheet())
  private material = new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.92 })
  readonly mesh = new THREE.InstancedMesh(this.geometry, this.material, 1)
  private vertices = 0
  private position = new THREE.BufferAttribute(new Float32Array(3 * 4096), 3)
  private normal = new THREE.BufferAttribute(new Float32Array(3 * 4096), 3)
  private uv = new THREE.BufferAttribute(new Float32Array(2 * 4096), 2)
  constructor() {
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.texture.anisotropy = 4
    this.texture.needsUpdate = true
    this.geometry.setAttribute('position', this.position.setUsage(THREE.DynamicDrawUsage))
    this.geometry.setAttribute('normal', this.normal.setUsage(THREE.DynamicDrawUsage))
    this.geometry.setAttribute('uv', this.uv.setUsage(THREE.DynamicDrawUsage))
    const indices: number[] = []
    for (let j = 0; j < this.position.count; j += 4) indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
    this.geometry.setIndex(indices)
    this.mesh.setMatrixAt(0, new THREE.Matrix4())
  }
  dispose() {
    this.material.dispose()
    this.texture.dispose()
  }
  add(o: Box, view: OrbitView, base: number, height: number) {
    const tile = materialTile(o)
    const ox = (tile % 2) * 0.5
    const oy = tile < 2 ? 0.5 : 0
    for (const alongX of [true, false]) {
      // The narrow side of a crate keeps its original crossed brace.
      if (o.kind === 'wood' && !alongX) continue
      const sign = Math.sign(alongX ? view.sy : view.sx)
      if (!sign) continue
      const reverse = alongX ? sign < 0 : sign > 0
      const edge = (b: Pick<Box, 'x' | 'y' | 'w' | 'd'>) =>
        alongX ? b.y + (sign > 0 ? b.d : 0) : b.x + (sign > 0 ? b.w : 0)
      const fixed = edge(o) + sign * 0.003
      const original = o.structure ?? o
      const endFace = alongX ? original.d > original.w : original.w > original.d
      const jamb = o.kind === 'masonry' && endFace && Math.abs(edge(original) - edge(o)) < 0.001
      const steel = jamb ? Math.min(height, 1.28) : 0
      const panel = (
        start: number,
        end: number,
        u: number,
        v: number,
        du: number,
        dv: number,
        bottom: number,
        top: number,
      ) => {
        if (this.vertices + 4 > this.position.count) return
        for (let j = 0; j < 4; j++) {
          const right = !!(j % 2) !== reverse
          const s = (alongX ? o.x : o.y) + (right ? end : start)
          const z = base + (j >= 2 ? top : bottom)
          const i = this.vertices++
          this.position.setXYZ(i, alongX ? s : fixed, z, alongX ? fixed : s)
          this.normal.setXYZ(i, alongX ? 0 : sign, 0, alongX ? sign : 0)
          this.uv.setXY(i, u + (right ? du : 0), v + (j >= 2 ? dv : 0))
        }
      }
      if (steel)
        panel(
          0,
          alongX ? o.w : o.d,
          reverse ? 0.123 : 0.002,
          0.252,
          reverse ? -0.121 : 0.121,
          (0.246 * steel) / 1.28,
          0,
          steel,
        )
      if (steel < height)
        facePanels(o, height, alongX, reverse, (start, end, u, v, du, dv) => {
          const trim = (dv * steel) / height
          panel(
            start,
            end,
            ox + 0.003 + 0.494 * u,
            oy + 0.003 + 0.494 * (v + trim),
            du * 0.494,
            (dv - trim) * 0.494,
            steel,
            height,
          )
        })
    }
  }
  // Flush all caps and enamel plates in the same draw as the brickwork.
  cap(o: Box, z: number) {
    coping(o, (alongX, start, end, u, width, flip) => {
      if (this.vertices + 4 > this.position.count) return
      for (let j = 0; j < 4; j++) {
        const a = alongX ? j % 2 : 1 - (j >> 1)
        const b = alongX ? j >> 1 : j % 2
        const s = a ? end : start
        const i = this.vertices++
        this.position.setXYZ(i, o.x + (alongX ? s : b * o.w), z, o.y + (alongX ? (1 - b) * o.d : s))
        this.normal.setXYZ(i, 0, 1, 0)
        this.uv.setXY(i, (130 + 252 * (u + width * a)) / 1024, (258 + 252 * (flip ? 1 - b : b)) / 1024)
      }
    })
  }
  plate(
    alongX: boolean,
    sign: number,
    at: number,
    fixed: number,
    z: number,
    wide: number,
    tall: number,
    digits?: number,
  ) {
    if (this.vertices + 4 > this.position.count) return
    const reverse = alongX ? sign < 0 : sign > 0
    for (let j = 0; j < 4; j++) {
      const right = !!(j % 2)
      const s = at + (right !== reverse ? 0.5 : -0.5) * wide
      const i = this.vertices++
      this.position.setXYZ(i, alongX ? s : fixed, z + (j >= 2 ? 0.5 : -0.5) * tall, alongX ? fixed : s)
      this.normal.setXYZ(i, alongX ? 0 : sign, 0, alongX ? sign : 0)
      const x =
        digits === undefined ? 386 + Number(right) * 124 : 386 + (digits % 2) * 64 + Number(right) * 60
      const y = digits === undefined ? 258 + (j >> 1) * 124 : 450 - (digits >> 1) * 64 + (j >> 1) * 60
      this.uv.setXY(i, x / 1024, y / 1024)
    }
  }
  flush(level: number) {
    this.mesh.count = this.vertices ? 1 : 0
    if (this.vertices) {
      for (const attr of [this.position, this.normal, this.uv]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, this.vertices * attr.itemSize)
        attr.needsUpdate = true
      }
      this.geometry.setDrawRange(0, this.vertices * 1.5)
      this.mesh.setColorAt(0, new THREE.Color(level, level, level))
    }
    this.vertices = 0
  }
}
