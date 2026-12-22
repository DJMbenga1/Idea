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

export function paintFace(g: CanvasRenderingContext2D, o: Box, w: number, h: number, alongX = true) {
  const sheet = coverSheet()
  const tile = materialTile(o)
  const side = sheet.width / 2
  const x = (tile % 2) * side
  const y = Math.floor(tile / 2) * side
  const length = alongX ? o.w : o.d
  facePanels(o, o.h, alongX, false, (start, end, u, v, du, dv) => {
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
  const offset = alongX ? o.x - original.x : o.y - original.y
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

// A single changing mesh for all visible vertical faces. The regular boxes
// behind it still supply the top, shadow caster and newly exposed ends.
export class CoverFaces {
  private geometry = new THREE.BufferGeometry()
  private texture = new THREE.Texture(coverSheet())
  private material = new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.92 })
  readonly mesh = new THREE.InstancedMesh(this.geometry, this.material, 1)
  private vertices = 0
  private position = new THREE.BufferAttribute(new Float32Array(3 * 1024), 3)
  private normal = new THREE.BufferAttribute(new Float32Array(3 * 1024), 3)
  private uv = new THREE.BufferAttribute(new Float32Array(2 * 1024), 2)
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
