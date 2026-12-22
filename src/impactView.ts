import { deform } from './deformation'
import { vertices } from './contours'
import { anatomy } from './anatomy'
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

export function impactFrame({ strike }: ImpactReview, profile: boolean, size: number, detail = false) {
  const { direction, body, point } = strike
  const horizon = normalized(cross(Math.abs(direction[2]) < 0.999 ? [0, 0, 1] : [1, 0, 0], direction))
  const vertical = cross(direction, horizon)
  const right = profile ? direction : horizon
  const ray: Vec = profile ? [-horizon[0], -horizon[1], -horizon[2]] : direction
  let left = Infinity,
    top = Infinity,
    bottom = -Infinity,
    end = -Infinity
  const bounds = body.volumes.map(({ center, shape, strains }) => {
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity
    let radius =
      'radii' in shape
        ? Math.max(...shape.radii) * (shape.contour ? 1.25 : 1)
        : Math.max(shape.radius, shape.tip)
    for (const strain of strains ?? []) radius /= Math.sqrt(strain.ratio)
    for (const rest of 'end' in shape ? [center, shape.end] : [center]) {
      const p = strains?.reduce((v, s) => deform(v, s), rest) ?? rest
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
  if (detail && profile && strike.tissue) {
    const width = Math.max(0.49, strike.tissue.depth * 1.6)
    const center = dot(point, right) + strike.tissue.depth * 0.5
    left = center - width * 0.5
    end = center + width * 0.5
    top = -dot(point, vertical) - width * 0.5
    bottom = top + width
  }
  const scale = (size * 0.86) / Math.max(end - left, bottom - top)
  const cx = size / 2 - ((left + end) * scale) / 2
  const cy = size / 2 - ((top + bottom) * scale) / 2
  // Cull whole 8 x 8 tiles before tracing pixels. Preserve the original
  // volume order where projected bounds overlap.
  const tiles = Math.ceil(size / 8)
  const cells = Array.from({ length: tiles * tiles }, () => [] as number[])
  bounds.forEach(({ x0, x1, y0, y1 }, n) => {
    for (
      let j = Math.max(0, (cy + y0 * scale) >> 3);
      j <= Math.min(tiles - 1, (cy + y1 * scale) >> 3);
      j++
    )
      for (
        let i = Math.max(0, (cx + x0 * scale) >> 3);
        i <= Math.min(tiles - 1, (cx + x1 * scale) >> 3);
        i++
      )
        cells[i + j * tiles].push(n)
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
    project: (p: Vec) => ({ x: cx + dot(p, right) * scale, y: cy - dot(p, vertical) * scale }),
    origin,
    candidates,
    x: cx + dot(point, right) * scale,
    y: cy - dot(point, vertical) * scale,
    scale,
    x0: detail ? 1 : Math.floor(cx + left * scale),
    x1: detail ? size - 1 : Math.ceil(cx + end * scale),
    y0: detail ? 1 : Math.floor(cy + top * scale),
    y1: detail ? size - 1 : Math.ceil(cy + bottom * scale),
  }
}

// The projected silhouette of a convex mesh is the convex hull of its
// projected vertices. Traverse the lower and upper chains in order.
function silhouette(points: { x: number; y: number }[]) {
  points.sort((a, b) => a.x - b.x || a.y - b.y)
  const chain = (points: { x: number; y: number }[]) => {
    const line: typeof points = []
    for (const p of points) {
      while (line.length > 1) {
        const a = line.at(-2)!,
          b = line.at(-1)!
        if ((b.x - a.x) * (p.y - a.y) > (b.y - a.y) * (p.x - a.x)) break
        line.pop()
      }
      line.push(p)
    }
    return line.slice(0, -1)
  }
  return chain(points).concat(chain(points.reverse()))
}

// Project the same articulated bones and organs used for interval tests.
// For a rotated ellipsoid the two eigenvalues of its projected covariance
// give the squared radii of its silhouette.
function drawAnatomy(
  g: CanvasRenderingContext2D,
  { strike }: ImpactReview,
  { project, scale }: ReturnType<typeof impactFrame>,
) {
  const contacts = new Set(strike.tissue?.track?.layers.map((l) => l.name))
  const parts = anatomy(strike.body).map((v) => ({
    v,
    hit: v.part === strike.part && v.limb === strike.limb && contacts.has(v.region),
  }))
  g.save()
  g.lineCap = 'round'
  for (const { v, hit } of parts.sort((a, b) => Number(a.hit) - Number(b.hit))) {
    const { center, shape, kind } = v
    const { x, y } = project(center)
    g.strokeStyle = g.fillStyle = hit
      ? kind === 'Bone'
        ? '#ffda79'
        : '#fd997a'
      : kind === 'Bone'
        ? '#d7edef'
        : '#69cabc'
    g.globalAlpha = hit ? 0.96 : kind === 'Bone' ? 0.55 : 0.52
    g.beginPath()
    if ('end' in shape) {
      const end = project(shape.end)
      g.lineWidth = Math.max(1, shape.radius * scale * 2)
      g.moveTo(x, y)
      g.lineTo(end.x, end.y)
      g.stroke()
    } else {
      const { front, right, up } = shape.axes ?? strike.body
      if (shape.contour) {
        const rim = vertices(shape.contour).map(([a, b, c]) =>
          project(
            center.map(
              (v, j) =>
                v +
                a * front[j] * shape.radii[0] +
                b * right[j] * shape.radii[1] +
                c * up[j] * shape.radii[2],
            ) as Vec,
          ),
        )
        for (const p of silhouette(rim)) g.lineTo(p.x, p.y)
        g.closePath()
        g.fill()
        continue
      }
      let xx = 0,
        xy = 0,
        yy = 0
      for (const [i, axis] of [front, right, up].entries()) {
        const p = project(center.map((v, j) => v + axis[j] * shape.radii[i]) as Vec)
        xx += (p.x - x) ** 2
        xy += (p.x - x) * (p.y - y)
        yy += (p.y - y) ** 2
      }
      const d = Math.hypot(xx - yy, 2 * xy)
      g.ellipse(
        x,
        y,
        Math.sqrt((xx + yy + d) / 2),
        Math.sqrt(Math.max(0, (xx + yy - d) / 2)),
        Math.atan2(2 * xy, xx - yy) / 2,
        0,
        Math.PI * 2,
      )
      g.fill()
    }
  }
  g.restore()
}

export function drawImpact(
  canvas: HTMLCanvasElement,
  hit: ImpactReview,
  profile: boolean,
  internal = false,
) {
  const g = canvas.getContext('2d')
  if (!g) return
  const size = canvas.width
  const frame = impactFrame(hit, profile, size, internal && profile)
  const { x, y, x0, x1, y0, y1, scale, ray, origin, candidates } = frame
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
      img.data[4 * k + 3] = internal ? 75 : 255
    }
  g.putImageData(img, 0, 0)
  if (internal) drawAnatomy(g, hit, frame)
  // The side view projects the actual shot direction onto the horizontal.
  // The bracket ends where energy runs out or the modeled region ends.
  if (profile && hit.strike.tissue) {
    const edge = x + (hit.strike.tissue.track?.traveled ?? hit.strike.tissue.depth) * scale
    const channel = hit.strike.response?.channel
    if (channel) {
      const radius = channel.radius * scale
      g.fillStyle = '#0b171de0'
      const radii = channel.profile?.radii ?? [radius / scale, radius / scale]
      g.beginPath()
      for (const side of [-1, 1])
        for (let i = 0; i < radii.length; i++) {
          const j = side === 1 ? radii.length - 1 - i : i
          g.lineTo(x + ((edge - x) * j) / (radii.length - 1), y + side * scale * radii[j])
        }
      g.closePath()
      g.fill()
      g.strokeStyle = '#71d7c2'
      g.lineWidth = 1
      g.stroke()
    }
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
