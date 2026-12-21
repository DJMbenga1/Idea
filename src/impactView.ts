import { castBody, type Vec } from './body'
import type { ImpactReview } from './ballistics'

// Orthographic views of the same volumes and plate boundaries used by the
// collision solver. Incoming looks down the flight path. In profile the
// round always travels from left to right.
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const normalized = (v: Vec): Vec => {
  const d = Math.hypot(...v)
  return [v[0] / d, v[1] / d, v[2] / d]
}

export function impactFrame({ strike }: ImpactReview, profile: boolean, size: number) {
  const { direction, body, point } = strike
  const horizon = normalized(cross(Math.abs(direction[2]) < 0.999 ? [0, 0, 1] : [1, 0, 0], direction))
  const vertical = cross(direction, horizon)
  const right = profile ? direction : horizon
  const ray: Vec = profile ? [-horizon[0], -horizon[1], -horizon[2]] : direction
  let left = Infinity,
    top = Infinity,
    bottom = -Infinity,
    end = -Infinity
  const bounds = body.volumes.map(({ center, shape }) => {
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity
    const radius = 'radii' in shape ? Math.max(...shape.radii) : Math.max(shape.radius, shape.tip)
    for (const p of 'end' in shape ? [center, shape.end] : [center]) {
      const x = dot(p, right),
        y = -dot(p, vertical)
      x0 = Math.min(x0, x - radius)
      x1 = Math.max(x1, x + radius)
      y0 = Math.min(y0, y - radius)
      y1 = Math.max(y1, y + radius)
    }
    left = Math.min(left, x0)
    top = Math.min(top, y0)
    end = Math.max(end, x1)
    bottom = Math.max(bottom, y1)
    return { x0, x1, y0, y1 }
  })
  const scale = (size * 0.86) / Math.max(end - left, bottom - top)
  const cx = size / 2 - ((left + end) * scale) / 2
  const cy = size / 2 - ((top + bottom) * scale) / 2
  // Cull whole 8 x 8 tiles before tracing pixels. Preserve the original
  // volume order where projected bounds overlap.
  const tiles = Math.ceil(size / 8)
  const cells = Array.from({ length: tiles * tiles }, () => [] as number[])
  bounds.forEach(({ x0, x1, y0, y1 }, n) => {
    for (let j = (cy + y0 * scale) >> 3; j <= (cy + y1 * scale) >> 3; j++)
      for (let i = (cx + x0 * scale) >> 3; i <= (cx + x1 * scale) >> 3; i++) cells[i + j * tiles].push(n)
  })
  const candidates = (x: number, y: number) => cells[(x >> 3) + (y >> 3) * tiles]
  const origin = (x: number, y: number): Vec => {
    const a = (x - cx) / scale,
      b = (cy - y) / scale
    return [
      a * right[0] + b * vertical[0] - ray[0] * 3,
      a * right[1] + b * vertical[1] - ray[1] * 3,
      a * right[2] + b * vertical[2] - ray[2] * 3,
    ]
  }
  return {
    ray,
    origin,
    candidates,
    x: cx + dot(point, right) * scale,
    y: cy - dot(point, vertical) * scale,
    scale,
    x0: Math.floor(cx + left * scale),
    x1: Math.ceil(cx + end * scale),
    y0: Math.floor(cy + top * scale),
    y1: Math.ceil(cy + bottom * scale),
  }
}

export function drawImpact(canvas: HTMLCanvasElement, hit: ImpactReview, profile: boolean) {
  const g = canvas.getContext('2d')
  if (!g) return
  const size = canvas.width
  const { x, y, x0, x1, y0, y1, scale, ray, origin, candidates } = impactFrame(hit, profile, size)
  const img = g.createImageData(size, size)
  const depth = new Float32Array(size * size)
  const part = new Uint8Array(size * size)
  const plate = new Uint8Array(size * size)
  for (let j = y0; j < y1; j++)
    for (let i = x0; i < x1; i++) {
      const visible = candidates(i, j)
      if (!visible.length) continue
      const sample = castBody(hit.strike.body, origin(i + 0.5, j + 0.5), ray, 6, visible)
      if (!sample) continue
      const k = i + j * size
      depth[k] = sample.t
      part[k] = sample.index + 1
      if (sample.contact && hit.armor) plate[k] = 1 + sample.contact.zone
    }
  // Derive lighting from the depth gradient. Hard depth changes outline
  // overlapping limbs even when both have the same material.
  for (let j = y0; j < y1; j++)
    for (let i = x0; i < x1; i++) {
      const k = i + j * size
      if (!part[k]) continue
      const edge =
        part[k - 1] !== part[k] ||
        part[k - size] !== part[k] ||
        plate[k - 1] !== plate[k] ||
        plate[k - size] !== plate[k]
      const dx = (depth[k + 1] - depth[k - 1]) * scale * 0.5,
        dy = (depth[k + size] - depth[k - size]) * scale * 0.5
      const light = edge
        ? 0.41
        : 0.56 + 0.47 * Math.max(0, (0.8 - dx * 0.32 - dy * 0.55) / Math.hypot(dx, dy, 1))
      const rgb = plate[k]
        ? [92, 219, 198]
        : part[k] === hit.strike.index + 1
          ? [255, 192, 89]
          : [160, 182, 189]
      for (let c = 0; c < 3; c++) img.data[4 * k + c] = rgb[c] * light
      img.data[4 * k + 3] = 255
    }
  g.putImageData(img, 0, 0)
  // The side view projects the actual shot direction onto the horizontal.
  // This bracket measures the connected region, not an exit wound.
  if (profile && hit.strike.tissue) {
    const edge = x + hit.strike.tissue.depth * scale
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(edge, y)
    g.moveTo(edge, y - 5)
    g.lineTo(edge, y + 5)
    g.strokeStyle = '#141a1e'
    g.lineWidth = 5
    g.stroke()
    g.strokeStyle = '#ffcf7a'
    g.lineWidth = 2.5
    g.stroke()
  }
  g.beginPath()
  if (profile) {
    g.moveTo(6, y)
    g.lineTo(x - 10, y)
    g.moveTo(x - 21, y - 6)
    g.lineTo(x - 10, y)
    g.lineTo(x - 21, y + 6)
  } else
    for (const sign of [-1, 1]) {
      g.moveTo(x + sign * 11, y)
      g.lineTo(x + sign * 20, y)
      g.moveTo(x, y + sign * 11)
      g.lineTo(x, y + sign * 20)
    }
  g.moveTo(x + 9, y)
  g.arc(x, y, 9, 0, Math.PI * 2)
  g.lineWidth = 5
  g.strokeStyle = '#10171c'
  g.stroke()
  g.lineWidth = 2.5
  g.strokeStyle = '#fff1c9'
  g.stroke()
  g.beginPath()
  g.arc(x, y, 4.5, 0, Math.PI * 2)
  g.fillStyle = '#ffb132'
  g.fill()
}
