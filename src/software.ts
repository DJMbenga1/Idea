import { develop, type FieldLens } from './fieldLens'
import {
  CanvasTexture,
  Color,
  Fog,
  HemisphereLight,
  Matrix3,
  Matrix4,
  PointLight,
  Vector3,
  type BufferGeometry,
  type InstancedMesh,
  type MeshStandardMaterial,
  type OrthographicCamera,
  type Scene,
} from 'three'

// A small orthographic renderer for browsers that cannot create a WebGL 2 context.
// It reads the same instances, animated transforms, normals, UVs and textures as the GPU.
type Batch = InstancedMesh<BufferGeometry, MeshStandardMaterial>
// Screen position, camera depth, diffuse intensity, UV and three light channels.
const stride = 9
const decoded = new WeakMap<HTMLImageElement | HTMLCanvasElement, ImageData[]>()
function imageData(material: MeshStandardMaterial) {
  const source = material.map?.image
  if (material.map instanceof CanvasTexture)
    return [source.getContext('2d')!.getImageData(0, 0, source.width, source.height)]
  // Immutable painted sheets are ordinary textures. Only the live ground
  // CanvasTexture needs to be read back without caching each frame.
  const image = source as HTMLImageElement | HTMLCanvasElement | undefined
  if (!image || !image.width || ('naturalWidth' in image && !image.naturalWidth)) return
  const saved = decoded.get(image)
  if (saved) return saved
  const canvas = document.createElement('canvas')
  canvas.width = 'naturalWidth' in image ? image.naturalWidth : image.width
  canvas.height = 'naturalHeight' in image ? image.naturalHeight : image.height
  const ctx = canvas.getContext('2d')!
  const pixels: ImageData[] = []
  // Downsample each swatch once. A single nearest texel from the original
  // atlas would make woven cloth sparkle as a soldier moves.
  for (let level = 0; level < 5; level++) {
    const w = Math.max(1, canvas.width >> level),
      h = Math.max(1, canvas.height >> level)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, w, h)
    pixels.push(ctx.getImageData(0, 0, w, h))
    if (w <= 32 || h <= 32) break
  }
  decoded.set(image, pixels)
  return pixels
}

export class SoftwareRenderer {
  private ctx: CanvasRenderingContext2D
  private image?: ImageData
  private source?: Uint8ClampedArray
  private depth = new Float32Array()
  private transform = new Matrix4()
  private normals = new Matrix3()
  private model = new Matrix4()
  private modelPosition = new Vector3()
  private color = new Color()
  private tint = new Color()
  private nearby: PointLight[] = []
  private vertices = new Float32Array(0)
  constructor(public domElement: HTMLCanvasElement) {
    this.ctx = domElement.getContext('2d')!
  }
  setSize(w: number, h: number, _style: boolean) {
    this.domElement.width = Math.floor(w)
    this.domElement.height = Math.floor(h)
    this.image = undefined
  }
  dispose() {
    this.image = undefined
    this.source = undefined
    this.depth = new Float32Array()
  }
  render(scene: Scene, camera: OrthographicCamera, lens?: FieldLens) {
    const { width, height } = this.domElement
    if (!width || !height) return
    if (!this.image) {
      this.image = this.ctx.createImageData(width, height)
      this.depth = new Float32Array(width * height)
    }
    this.image.data.fill(0)
    this.depth.fill(-Infinity)
    camera.updateMatrixWorld()
    const sky = scene.children.find(
      (light): light is HemisphereLight => light instanceof HemisphereLight,
    )
    this.tint.setHex(0xffffff)
    if (sky) this.tint.copy(sky.color).convertLinearToSRGB()
    const lights = scene.children.filter(
      (light): light is PointLight => light instanceof PointLight && light.intensity > 0,
    )
    for (const object of scene.children) {
      const mesh = object as Batch
      if (!mesh.isInstancedMesh || mesh.count === 0) continue
      this.batch(mesh, camera, this.image, lights)
    }
    if (scene.fog instanceof Fog) this.haze(this.image, scene.fog)
    if (lens) {
      if (this.source?.length !== this.image.data.length)
        this.source = new Uint8ClampedArray(this.image.data.length)
      develop(
        this.image,
        this.source,
        this.depth,
        camera.right - camera.left,
        camera.top - camera.bottom,
        lens,
      )
    }
    this.ctx.putImageData(this.image, 0, 0)
  }
  // Match Three's smoothstep fog in camera space. Only the nearest
  // fragment needs blending, even where leaves overlap the terrain.
  private haze({ data }: ImageData, fog: Fog) {
    const tint = this.color.copy(fog.color).convertLinearToSRGB()
    const inv = 1 / (fog.far - fog.near)
    for (let i = 0; i < this.depth.length; i++) {
      const z = -this.depth[i]
      if (z <= fog.near || z === Infinity) continue
      const k = Math.min(1, (z - fog.near) * inv)
      const amount = k * k * (3 - 2 * k)
      const p = i * 4
      data[p] += (255 * tint.r - data[p]) * amount
      data[p + 1] += (255 * tint.g - data[p + 1]) * amount
      data[p + 2] += (255 * tint.b - data[p + 2]) * amount
    }
  }
  private batch(mesh: Batch, camera: OrthographicCamera, image: ImageData, lights: PointLight[]) {
    const { width, height, data } = image
    const sx = width / (camera.right - camera.left),
      sy = height / (camera.top - camera.bottom)
    const geo = mesh.geometry
    const { position, normal, uv, color } = geo.attributes
    const indices = geo.index!.array,
      points = position.array,
      normals = normal.array,
      texture = uv.array
    const { start, count } = geo.drawRange
    const end = Math.min(indices.length, start + count)
    // A moving cutaway rewrites just the front of the wall buffer.
    // Avoid lighting the unused part of the allocation on every frame.
    let vertexCount = position.count
    if (end < indices.length) {
      vertexCount = 0
      for (let j = start; j < end; j++) vertexCount = Math.max(vertexCount, indices[j] + 1)
    }
    const shade = color?.array
    const map = imageData(mesh.material)
    const prelit = mesh.material.map instanceof CanvasTexture
    const lit = this.nearby
    const skyR = prelit ? 1 : this.tint.r
    const skyG = prelit ? 1 : this.tint.g
    const skyB = prelit ? 1 : this.tint.b + 0.65 * (1 - this.tint.r)
    if (this.vertices.length < position.count * stride)
      this.vertices = new Float32Array(position.count * stride)
    const out = this.vertices
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, this.model)
      mesh.getColorAt(i, this.color)
      const transform = this.transform.multiplyMatrices(camera.matrixWorldInverse, this.model).elements
      const n = this.normals.getNormalMatrix(this.model).elements
      const model = this.model.elements
      lit.length = 0
      this.modelPosition.setFromMatrixPosition(this.model)
      if (!prelit)
        for (const light of lights) {
          // Merged cover geometry spans the view, unlike a local prop.
          if (
            Number.isFinite(count) ||
            light.position.distanceToSquared(this.modelPosition) < (light.distance + 1) ** 2
          )
            lit.push(light)
        }
      const red = Math.sqrt(this.color.r),
        green = Math.sqrt(this.color.g),
        blue = Math.sqrt(this.color.b)
      for (let k = 0, q = 0, p = 0; k < vertexCount; k++, q += stride, p += 3) {
        const x = points[p],
          y = points[p + 1],
          z = points[p + 2]
        out[q] =
          (transform[0] * x + transform[4] * y + transform[8] * z + transform[12] - camera.left) * sx
        out[q + 1] =
          (camera.top - transform[1] * x - transform[5] * y - transform[9] * z - transform[13]) * sy
        out[q + 2] = transform[2] * x + transform[6] * y + transform[10] * z + transform[14]
        const a = normals[p],
          b = normals[p + 1],
          c = normals[p + 2]
        const nx = n[0] * a + n[3] * b + n[6] * c,
          ny = n[1] * a + n[4] * b + n[7] * c,
          nz = n[2] * a + n[5] * b + n[8] * c
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + 1e-15)
        const sun = Math.max(0, (nx * 0.512 + ny * 0.768 + nz * 0.384) * inv)
        const rim = Math.max(0, (-nx * 0.39 + ny * 0.42 - nz * 0.82) * inv)
        out[q + 3] = prelit
          ? 1
          : Math.sqrt((0.305 + ny * inv * 0.165 + 0.92 * sun + 0.32 * rim) * (shade ? shade[p] : 1))
        // Accumulate coloured light before interpolating across a triangle.
        out[q + 6] = out[q + 7] = out[q + 8] = 0
        for (let j = 0; j < lit.length; j++) {
          const source = lit[j]
          const dx = source.position.x - (model[0] * x + model[4] * y + model[8] * z + model[12])
          const dy = source.position.y - (model[1] * x + model[5] * y + model[9] * z + model[13])
          const dz = source.position.z - (model[2] * x + model[6] * y + model[10] * z + model[14])
          const d2 = dx * dx + dy * dy + dz * dz
          const normal = Math.max(0, ((dx * nx + dy * ny + dz * nz) * inv) / Math.sqrt(d2 + 1e-8))
          const fade = Math.max(0, 1 - d2 / source.distance ** 2)
          const gain = Math.min(2.5, (normal * fade * fade * source.intensity * 0.34) / (d2 + 0.12))
          out[q + 6] += gain * source.color.r
          out[q + 7] += gain * source.color.g
          out[q + 8] += gain * source.color.b
        }
        if (map) {
          out[q + 4] = texture[2 * k]
          out[q + 5] = 1 - texture[2 * k + 1]
        }
      }
      // The projected triangles are affine. Test pixel centers against their three edges
      // and keep the nearest surface, including when two moving soldiers overlap.
      for (let j = start; j < end; j += 3) {
        const a = stride * indices[j],
          b = stride * indices[j + 1],
          c = stride * indices[j + 2]
        const x = out[a],
          y = out[a + 1],
          bx = out[b] - x,
          by = out[b + 1] - y,
          cx = out[c] - x,
          cy = out[c + 1] - y
        const area = bx * cy - by * cx
        if (area >= -1e-5) continue
        const left = Math.max(0, Math.ceil(x + Math.min(0, bx, cx) - 0.5))
        const right = Math.min(width - 1, Math.floor(x + Math.max(0, bx, cx) - 0.5))
        if (left > right) continue
        const top = Math.max(0, Math.ceil(y + Math.min(0, by, cy) - 0.5))
        const bottom = Math.min(height - 1, Math.floor(y + Math.max(0, by, cy) - 0.5))
        if (top > bottom) continue
        const inv = 1 / area
        let mip = map?.[0]
        if (map && mip) {
          const texels = Math.abs(
            ((out[b + 4] - out[a + 4]) * (out[c + 5] - out[a + 5]) -
              (out[c + 4] - out[a + 4]) * (out[b + 5] - out[a + 5])) *
              mip.width *
              mip.height *
              inv,
          )
          const level = Math.floor(Math.log2(Math.max(1, texels)) * 0.5)
          mip = map[Math.min(level, map.length - 1)]
        }
        for (let py = top; py <= bottom; py++) {
          const dy = py + 0.5 - y
          for (let px = left; px <= right; px++) {
            const dx = px + 0.5 - x
            const w1 = (cy * dx - cx * dy) * inv,
              w2 = (bx * dy - by * dx) * inv,
              w0 = 1 - w1 - w2
            if (w0 < 0 || w1 < 0 || w2 < 0) continue
            const offset = width * py + px
            const z = w0 * out[a + 2] + w1 * out[b + 2] + w2 * out[c + 2]
            if (z <= this.depth[offset]) continue
            this.depth[offset] = z
            const intensity = w0 * out[a + 3] + w1 * out[b + 3] + w2 * out[c + 3]
            const r = skyR * intensity + w0 * out[a + 6] + w1 * out[b + 6] + w2 * out[c + 6]
            const g = skyG * intensity + w0 * out[a + 7] + w1 * out[b + 7] + w2 * out[c + 7]
            const bLight = skyB * intensity + w0 * out[a + 8] + w1 * out[b + 8] + w2 * out[c + 8]
            const p = offset * 4
            if (mip) {
              const pixels = mip.data
              const u = Math.round(
                (w0 * out[a + 4] + w1 * out[b + 4] + w2 * out[c + 4]) * (mip.width - 1),
              )
              const v = Math.round(
                (w0 * out[a + 5] + w1 * out[b + 5] + w2 * out[c + 5]) * (mip.height - 1),
              )
              const ix = (u + v * mip.width) * 4
              data[p] = pixels[ix] * red * r
              data[p + 1] = pixels[ix + 1] * green * g
              data[p + 2] = pixels[ix + 2] * blue * bLight
            } else {
              data[p] = 255 * red * r
              data[p + 1] = 255 * green * g
              data[p + 2] = 255 * blue * bLight
            }
            data[p + 3] = 255
          }
        }
      }
    }
  }
}
