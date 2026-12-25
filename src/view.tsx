import type { Bounds } from './bounds'
import { siteGround } from './siteGround'
import { original } from './bounds'
import { verge } from './wallDetail'
import { openingZone } from './warfare'
import { loadingBays } from './millYard'
import { paintFace, paintCoping } from './coverFaces'
import { conditionalStop, letters, type Operation } from './missionRoute'
import { missionWindow, shortcutAvailable } from './routeBattle'
import { objectiveLabel } from './operations'
import { wetness } from './precipitation'
import { treeShadows } from './canopy'
import { bloodGround, bloodAir } from './blood'
import { orbitWeather, gunSmoke } from './orbitEffects'
import type { OrbitView } from './orbit'
import { printLayer } from './footfalls'
import { water } from './water'
import { surfaceDetail, groundDamage } from './surface'
import { winds } from './weather'
import { flareAt, flareLight } from './flare'
import { flareMarker } from './flareView'
import { projectedRow } from './groundProjection'
import { Environment } from './environment'
import { floorView, type Floor, type FloorView } from './floors'
import { lampHeight } from './fieldLight'
import { cutaway, undergrowth, lighting, weather, yard, frontLine } from './atmosphere'
import { pickupPoint, convoy, beacon } from './lifeline'
import { needsAid, urgency, untreatedSeconds } from './triage'
import { solid } from './tumble'
import { outline } from './prism'
import type { Collapse } from './collapse'
import { sectionWidth, type CoverDamage } from './destruction'
import { sampleFlight, type FlightReview, type Position, type Shot } from './ballistics'
import { radioMap, annotate, field, hearingField, routeMap, evidenceMap } from './field'
import { useRef, useEffect } from 'react'
import {
  altitude,
  sight,
  storey,
  arena,
  inside,
  elevation,
  foundation,
  objective,
  radius,
  type Box,
  type Point,
} from './arena'
import { drawOrdnance, drawOrdnanceGround } from './blastView'
import { last, random, type Plan } from './model'
import type { Battle, Unit } from './sim'
import { items, flight as debrisFlight } from './spent'
import { clamp, weapons } from './model'
import { cameraScale, figureScale, type Figures } from './figures'
import { missing, limb, offset, mix } from './body'
import { displayPose } from './playbackPose'
import { gait } from './animation'
import { framing, type Camera } from './camera'
export type { Camera } from './camera'

type Ctx = CanvasRenderingContext2D
export const scaleY = 5 / 7
const earth = new Image()
earth.src = '/art/terrain.webp'
const scenery = new Image()
scenery.src = '/art/scenery.webp'
const material = new Image()
material.src = '/art/materials.webp'
const colors = ['#ffca54', '#ff6960']
function poly(g: Ctx, c: string, ...a: number[]) {
  g.fillStyle = c
  g.beginPath()
  g.moveTo(a[0], a[1])
  for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1])
  g.closePath()
  g.fill()
}
function oval(g: Ctx, c: string, x: number, y: number, w: number, h: number) {
  g.beginPath()
  g.fillStyle = c
  g.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
  g.fill()
}
function line(g: Ctx, c: string, width: number, x: number, y: number, xx: number, yy: number) {
  g.beginPath()
  g.strokeStyle = c
  g.lineWidth = width
  g.moveTo(x, y)
  g.lineTo(xx, yy)
  g.stroke()
}
function tree(g: Ctx, x: number, y: number, r: number, rand: () => number) {
  const oak = rand() > 0.66
  const w = r * (oak ? 2.55 : 2.1),
    h = w * (oak ? 0.93 : 1.22)
  oval(g, '#20190765', x - r * 0.5, y - r * 0.35, r * 1.25, r * 0.62)
  if (!scenery.naturalWidth) return
  g.drawImage(scenery, oak ? 605 : 31, 618, oak ? 649 : 552, 631, x - w / 2, y - h + 0.65, w, h)
}
function structure(g: Ctx, b: Box, rand: () => number, map: number) {
  const x = b.x,
    y = (b.y - foundation(map, b)) * scaleY,
    w = b.w,
    d = b.d * scaleY,
    h = b.h * 0.71,
    k = h * 0.24
  g.save()
  g.translate(x, y)
  if (b.kind === 'tree') {
    tree(g, w * 0.5, d * 0.5, 2.25 + rand(), rand)
    g.restore()
    return
  }
  if (b.shell) {
    const shed = map === 1 || b.w < 9
    g.fillStyle = '#211b113b'
    g.fillRect(-0.25, d - 0.47, w + 0.52, 0.7)
    if (scenery.naturalWidth)
      g.drawImage(scenery, shed ? 623 : 2, 40, 620, 563, -0.48, -h - 0.55, w + 0.96, d + h + 0.78)
    g.restore()
    return
  }
  const wood = b.kind === 'wood'
  const drawFace = (width: number, height: number, shade: number) => {
    if (material.naturalWidth) {
      const nx = wood ? 1 : Math.ceil(width / 4),
        ny = wood ? 1 : Math.ceil(height / 3)
      for (let iy = 0; iy < ny; iy++)
        for (let ix = 0; ix < nx; ix++) {
          const w = width / nx,
            d = height / ny
          g.drawImage(
            material,
            wood ? 1 : 630,
            wood ? 630 : 1,
            wood ? 622 : Math.min(620, w * 185),
            wood ? 622 : Math.min(620, d * 240),
            ix * w,
            iy * d,
            w + 0.012,
            d + 0.012,
          )
        }
    } else {
      g.fillStyle = wood ? '#896545' : '#77756b'
      g.fillRect(0, 0, width, height)
    }
    if (b.kind === 'house' || b.kind === 'masonry') {
      g.fillStyle = b.kind === 'house' ? '#d5bd96ad' : '#a5573c6e'
      g.fillRect(0, 0, width, height)
    }
    g.fillStyle = 'rgba(24,19,10,' + shade + ')'
    g.fillRect(0, 0, width, height)
  }
  g.save()
  g.transform(1, 0, k / h, 1, -k, d - h)
  paintFace(g, b, w, h)
  g.fillStyle = '#18130a42'
  g.fillRect(0, 0, w, h)
  g.restore()
  g.save()
  if (wood) {
    g.transform(k / h, 1, 0, 1, -k, -h)
    drawFace(h, d, 0.5)
  } else {
    g.transform(0, 1, k / h, 1, -k, -h)
    paintFace(g, b, d, h, false)
    g.fillStyle = '#18130a80'
    g.fillRect(0, 0, d, h)
  }
  g.restore()
  g.translate(-k, -h)
  if (wood) drawFace(w, d, 0.02)
  else paintCoping(g, b, w, d)
  line(g, '#ffe7c374', 0.043, 0, d, w, d)
  line(g, '#ffe7c347', 0.03, w, 0, w, d)
  // The top projection keeps each chip anchored to its actual impact.
  // Adjacent cover and old scars stay put when another section collapses.
  if (b.structure) {
    for (const mark of b.structure.marks) {
      if (!b.structure.health[mark.section]) continue
      if (mark.x < x || mark.x > x + w || mark.y < b.y || mark.y > b.y + b.d) continue
      const px = clamp(mark.x - x, 0.065, w - 0.065),
        py = clamp((mark.y - b.y) * scaleY, 0.055, d - 0.055)
      const sx = px > w / 2 ? -1 : 1,
        sy = py > d / 2 ? -1 : 1
      line(g, '#251e1abe', 0.036, px, py, px + 0.26 * sx, py + 0.1 * sy)
      line(g, '#342a20ba', 0.023, px + 0.26 * sx, py + 0.1 * sy, px + 0.34 * sx, py + 0.06 * sy)
      oval(g, '#e2c5929e', px, py, 0.111, 0.067)
      oval(g, '#231b16', px, py, 0.086, 0.049)
    }
  }
  g.restore()
}
function structureShadow(g: Ctx, b: Box, map: Battle['terrain']) {
  const x = b.x,
    w = b.w,
    d = b.d * scaleY,
    h = b.h,
    y = (b.y - foundation(map, b)) * scaleY
  if (b.kind === 'tree') {
    line(
      g,
      '#100e0c61',
      w * 0.63,
      x + w / 2,
      y + d / 2,
      x + w / 2 - 0.75 * h,
      y + d / 2 - 0.36 * h * scaleY,
    )
    return
  }
  // Soft contact around the footing, separate from the directional
  // shadow. This stays in place when cloud or a blackout removes the sun.
  const m = g.getTransform()
  if (
    !b.upper &&
    !b.shell &&
    m.a * (x + w + 1) + m.e >= 0 &&
    m.a * (x - 1) + m.e < g.canvas.width &&
    m.d * (y + d + 1) + m.f >= 0 &&
    m.d * (y - 1) + m.f < g.canvas.height
  ) {
    g.save()
    g.lineJoin = 'round'
    g.strokeStyle = '#1a160f2a'
    for (const width of [0.64, 0.34, 0.15, 0.075]) {
      g.lineWidth = width
      g.strokeRect(x, y, w, d)
    }
    if (m.a > 20)
      verge(b, (x, y, size, yaw, grass) => {
        const py = (y - elevation(map, x, y)) * scaleY
        oval(g, '#160e0894', x - size * 0.18, py, size * 0.74, size * 0.38)
        oval(
          g,
          grass
            ? '#706d39'
            : b.kind === 'masonry' && yaw < 1.4
              ? '#985641'
              : yaw < 2
                ? '#7e6d55'
                : '#ae9975',
          x,
          py - size * 0.14,
          size * 0.46,
          size * 0.29,
        )
      })
    g.restore()
  }
  const shadow = b.integrity ? '#211b0e29' : '#211b0e77'
  poly(
    g,
    shadow,
    x,
    y + d,
    x - h * 1.18,
    y + d - h * 0.68,
    x - h * 1.18,
    y - h * 0.68,
    x + w - h * 1.18,
    y - h * 0.68,
    x + w,
    y,
    x + w,
    y + d,
  )
}

let cache: { signature: string; canvas: HTMLCanvasElement } | undefined
// Shading reads the ground several million times. Measure it once every half
// metre and blend between the samples.
function heights(env: Environment) {
  const { left, top, width, height } = env.bounds
  const columns = Math.ceil(width * 2) + 6,
    rows = Math.ceil(height * 2) + 6
  const samples = new Float32Array(columns * rows)
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < columns; c++)
      samples[r * columns + c] = elevation(env, left + c / 2, top + r / 2)
  return (x: number, y: number) => {
    const u = clamp((x - left) * 2, 0, columns - 2),
      v = clamp((y - top) * 2, 0, rows - 2)
    const c = Math.floor(u),
      r = Math.floor(v)
    const s = u - c,
      t = v - r
    const i = r * columns + c
    return (
      (samples[i] * (1 - s) + samples[i + 1] * s) * (1 - t) +
      (samples[i + columns] * (1 - s) + samples[i + columns + 1] * s) * t
    )
  }
}

// Names of the landmarks on a surveyed field.
function placeNames(
  g: Ctx,
  places: { name: string; x: number; y: number }[],
  size: number,
  project: (p: Point) => number,
  avoid: Point[] = [],
  edges?: Bounds,
) {
  // Move a name off a marker or another name. Leave it out if there is no room.
  const taken = avoid.map((p) => {
    const y = project(p)
    return [p.x - size * 1.7, y - size * 1.7, p.x + size * 1.7, y + size * 1.7]
  })
  g.save()
  g.setLineDash([])
  g.font = '600 ' + size + 'px Terminal, monospace'
  g.textAlign = 'center'
  g.lineJoin = 'round'
  g.lineWidth = size * 0.28
  g.strokeStyle = '#0a1712c9'
  g.fillStyle = '#e6e2c6d9'
  for (const p of places) {
    const half = g.measureText(p.name).width / 2 + size * 0.3
    // Keep the whole name on the map.
    const x = edges ? clamp(p.x, edges.left + half, edges.right - half) : p.x
    if (edges && !edges.contains(p, size)) continue
    const row = [0, -1.3, 1.3, -2.7, 2.7]
      .map((n) => project(p) + n * size)
      .find((y) =>
        taken.every(
          ([l, t, r, b]) => x + half < l || x - half > r || y + size * 0.25 < t || y - size * 0.85 > b,
        ),
      )
    if (row == null) continue
    const y = row
    taken.push([x - half, y - size * 0.85, x + half, y + size * 0.25])
    g.strokeText(p.name, x, y)
    g.fillText(p.name, x, y)
  }
  g.restore()
}

function landscape(map: number, env?: Environment) {
  const grid = env?.bounds ?? original
  const signature = [
    map,
    !!env,
    env?.site,
    env?.field?.seed,
    env?.field?.tier,
    env?.field?.ground,
    env?.field?.expanded,
    env?.field?.inherited,
  ].join('/')
  if (cache?.signature === signature) return cache.canvas
  const { left, width } = grid
  const top = grid.top * scaleY,
    height = grid.height * scaleY
  const canvas = document.createElement('canvas')
  // Keep about fourteen pixels to the metre on the wide surveyed fields.
  const surveyed = !!env?.field?.ground
  const across = surveyed ? Math.min(3600, Math.round(width * 14)) : 2400
  const down = surveyed ? Math.round((across * height) / width) : 1200
  canvas.width = across
  canvas.height = down
  const g = canvas.getContext('2d')!
  const rand = random(913 + map),
    boxes = env ? env.landmarks.slice() : arena(map)
  g.scale(across / width, down / height)
  g.translate(-left, -top)
  g.filter = [
    'saturate(73%) brightness(88%)',
    'saturate(52%) brightness(82%)',
    'saturate(64%) brightness(82%)',
    'saturate(42%) brightness(74%)',
  ][map]
  if (env?.land) siteGround(g, env, earth)
  else if (earth.naturalWidth) g.drawImage(earth, left, top, width, height)
  g.filter = 'none'
  if (map === 2 || env) {
    const shade = g.getImageData(0, 0, across, down)
    const rise = surveyed ? heights(env!) : (x: number, y: number) => elevation(env ?? map, x, y)
    const src = shade.data.slice()
    // Fill the span between projected samples. Fixed-height strips left rows
    // of unshaded terrain showing through the front faces of steep ridges.
    const rowsPerMetre = canvas.height / grid.height
    for (let x = 0; x < canvas.width; x++) {
      const east = left + (x * width) / canvas.width
      let h = rise(east, grid.top)
      let start = -Math.round(h * rowsPerMetre)
      for (let y = 0; y < canvas.height; y += 3) {
        const south = grid.top + y / rowsPerMetre
        const slope = rise(east + 1, south + 1) - h
        const light = clamp(1 - slope * 0.92, 0.35, 1.65)
        h = rise(east, grid.top + (y + 3) / rowsPerMetre)
        const end = y + 3 - Math.round(h * rowsPerMetre)
        for (let row = Math.max(0, start); row < end; row++) {
          const sample = y + Math.floor(((row - start) * 3) / (end - start))
          const index = (row * canvas.width + x) * 4
          const source = (sample * canvas.width + x) * 4
          for (let k = 0; k < 3; k++) shade.data[index + k] = src[source + k] * light
        }
        start = end
      }
    }
    g.putImageData(shade, 0, 0)
  }
  if (env && (map === 1 || map === 3)) yard(g, map, grid, env.site ? env.land?.rails : undefined)
  if (map === 3 && !env?.site) {
    g.save()
    g.translate(40, 26.5 * scaleY)
    g.scale(1, scaleY)
    g.fillStyle = '#716f62'
    g.fillRect(0, 0, 20, 17)
    if (material.naturalWidth) g.drawImage(material, 2, 2, 622, 622, 0, 0, 20, 17)
    g.restore()
  }
  if (map === 3 && env && !env.site) loadingBays(g)
  for (let i = 0; i < 800; i++) {
    const x = left + rand() * width,
      y = top + rand() * height
    if (Math.abs(y - 25) < 3 || Math.abs(x - 50) < 2) continue
    const w = rand() * 0.105
    oval(g, '#20171042', x - 0.16, y - 0.05, w * 1.5, w * 0.75)
    oval(g, '#ac9e7a', x, y, w, w * 0.76)
  }
  for (let i = 0; i < 340; i++) {
    const x = left + rand() * width,
      y = top + rand() * height
    if (x > left + 4 && x < grid.right - 4 && y > top + 5 && y < top + height - 3) continue
    tree(g, x, y, 1 + rand() * 2, rand)
  }
  if (env) undergrowth(g, env)
  for (const b of boxes) {
    const { x, w } = b,
      y = (b.y - foundation(map, b)) * scaleY,
      d = b.d * scaleY
    if (b.shell) {
      // The floor stays on the map when the roof is lifted for the cutaway.
      g.fillStyle = '#59432e'
      g.fillRect(x, y, w, d)
      const grain = random(Math.floor(x * 415 + y * 832))
      const rows = Math.ceil(d / 0.19)
      const board = d / rows
      for (let row = 0; row < rows; row++) {
        const top = y + row * board
        for (let dx = 0; dx < w - 0.001;) {
          const length = Math.min(w - dx, dx ? 2.91 : 0.6 + grain() * 2.5)
          g.fillStyle = 'hsl(31 28% ' + (31 + grain() * 13) + '%)'
          g.fillRect(x + dx, top, length - 0.02, board - 0.019)
          g.fillStyle = '#ffe1ad55'
          g.fillRect(x + dx, top, length - 0.02, 0.021)
          for (let k = 0; k < 10; k++) {
            g.fillStyle = k % 3 ? '#2c190e43' : '#ffdfaf28'
            const t = grain() * 0.8
            g.fillRect(x + dx + t * length, top + board * grain(), length * grain() * (1 - t), 0.019)
          }
          dx += length
        }
      }
    } else if (!b.integrity) structureShadow(g, b, map)
    if (b.kind === 'masonry' || b.kind === 'wood') continue
    const spots = b.kind === 'tree' ? 160 : 85
    for (let i = 0; i < spots; i++) {
      const a = rand() * Math.PI * 2,
        r = rand() * 1.6
      const xx = x + rand() * w + Math.cos(a) * r,
        yy = y + rand() * d + Math.sin(a) * r
      oval(
        g,
        rand() > 0.5 ? '#51492aa0' : '#b6ae6b99',
        xx,
        yy,
        0.027 + rand() * 0.094,
        0.022 + rand() * 0.057,
      )
    }
  }
  for (const b of boxes.sort((a, b) => a.y + a.d - b.y - b.d))
    if (!b.integrity && !b.shell) structure(g, b, rand, map)
  for (let i = 0; i < 44000; i++)
    oval(
      g,
      i % 2 ? '#3e291123' : '#ffd79320',
      left + rand() * width,
      top + rand() * height,
      0.04 + rand() * 0.095,
      0.031,
    )
  const vignette = g.createRadialGradient(50, 25, width * 0.18, 50, 25, width * 0.56)
  vignette.addColorStop(0, '#110d0b00')
  vignette.addColorStop(1, '#0d1213aa')
  g.fillStyle = vignette
  g.fillRect(left, top, width, height)
  if (earth.naturalWidth && scenery.naturalWidth && material.naturalWidth) cache = { signature, canvas }
  return canvas
}
let dirt: HTMLCanvasElement | undefined
function paintLandscape(g: Ctx, map: number, env?: Environment) {
  const grid = env?.bounds ?? original
  g.drawImage(landscape(map, env), grid.left, grid.top * scaleY, grid.width, grid.height * scaleY)
}
function grit(g: Ctx, grid = original) {
  if (!material.naturalWidth) return
  if (!dirt) {
    dirt = document.createElement('canvas')
    dirt.width = 512
    dirt.height = 512
    const c = dirt.getContext('2d')!
    for (const x of [1, -1])
      for (const y of [1, -1]) {
        c.setTransform(x, 0, 0, y, x > 0 ? 0 : 512, y > 0 ? 0 : 512)
        c.drawImage(material, 630, 630, 620, 620, 0, 0, 256, 256)
      }
  }
  const pattern = g.createPattern(dirt, 'repeat')!
  pattern.setTransform(new DOMMatrix().scale(0.015, 0.011))
  g.save()
  g.fillStyle = pattern
  g.globalCompositeOperation = 'soft-light'
  g.globalAlpha = 0.49
  g.fillRect(grid.left, grid.top * scaleY, grid.width, grid.height * scaleY)
  g.restore()
}
function ground(
  g: Ctx,
  map: number,
  progress: number[],
  center: Point,
  boxes = arena(map),
  noZone = false,
  env?: Environment,
  floors?: FloorView,
  time = 0,
  wetSurface?: () => void,
  zone = 'A',
) {
  paintLandscape(g, map, env)
  if (g.getTransform().a > 24) {
    grit(g, env?.bounds)
    surfaceDetail(g, map, env)
  }
  wetSurface?.()
  if (env) treeShadows(g, env, time)
  const rng = random(map + 314)
  for (const o of boxes) if (!o.part && (o.integrity || o.shell)) structureShadow(g, o, map)
  for (const o of boxes) if (!o.part && (o.integrity || o.shell)) structure(g, o, rng, map)
  if (env) {
    const shown = floors?.shown ?? []
    cutaway(g, env, floors, time)
    // Lift the roof for visible occupants and nearby soldiers. Hidden enemies
    // must never change the observer's cutaway.
    for (const home of env.homes) {
      if (
        (floors && floors.mode !== 'Auto') ||
        inside(home, center, -12) ||
        env.ruins.some((o) => inside(home, o, -0.01)) ||
        env.open.some((o) => inside(home, o)) ||
        shown.some((u) => inside(home, u, -5)) ||
        home.shell?.[0].roof?.dropped.size ||
        env.boxes.some((o) => o.part && o.structure && inside(home, o, -0.01))
      )
        continue
      structureShadow(g, home, map)
      structure(g, home, rng, map)
    }
    lighting(g, env, time, shown, floors)
  }
  if (!noZone)
    zoneMarker(
      g,
      center.x,
      (center.y - elevation(env ?? map, center.x, center.y)) * scaleY,
      progress,
      zone,
    )
}

// The camera feed can be only 352 pixels wide. Live routes use the annotation
// canvas so dashes, progress and the letter stay readable at full-map zoom.
function zoneMarker(g: Ctx, x: number, y: number, progress: number[], zone: string, scale?: number) {
  g.save()
  g.translate(x, y)
  g.save()
  g.scale(1, scaleY)
  g.setLineDash(scale ? [6 / scale, 4 / scale] : [0.75, 0.54])
  oval(g, '#f1d38a1f', 0, 0, radius, radius)
  if (scale) {
    g.strokeStyle = '#102016c9'
    g.lineWidth = 3 / scale
    g.stroke()
  }
  g.strokeStyle = '#fff5c8dd'
  g.lineWidth = scale ? 1.5 / scale : Math.min(0.16, 2 / g.getTransform().a)
  g.stroke()
  g.setLineDash([])
  for (let i = 0; i < 2; i++) {
    g.strokeStyle = colors[i]
    g.lineWidth = scale ? 4 / scale : Math.min(0.42, 5 / g.getTransform().a)
    g.beginPath()
    g.arc(0, 0, radius, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * progress[i]) / 12)
    g.stroke()
  }
  g.restore()
  if (scale) g.scale(9 / scale, 9 / scale)
  g.rotate(Math.PI / 4)
  g.fillStyle = '#1e221ec9'
  g.fillRect(-1, -1, 2, 2)
  g.lineWidth = 0.13
  g.strokeStyle = '#fff6d6'
  g.strokeRect(-1, -1, 2, 2)
  g.rotate(-Math.PI / 4)
  g.fillStyle = '#fff'
  g.font = 'bold 1.45px Arial'
  g.textAlign = 'center'
  g.fillText(zone, 0, 0.5)
  g.restore()
}
// Dashed lines show the order of work, independent of a squad's chosen path.
function routeOverlay(
  g: Ctx,
  op: Operation,
  center: Point,
  next: number,
  project: (p: Point) => number,
  size: number,
  markers: boolean,
  shortcut: boolean,
) {
  g.save()
  const segment = (p: Point, q: Point, color: string) => {
    g.setLineDash([size * 0.48, size * 0.4])
    line(g, '#08180ad9', size * 0.29, p.x, project(p), q.x, project(q))
    line(g, color, size * 0.14, p.x, project(p), q.x, project(q))
  }
  if (shortcut) segment(center, op.stops[2], '#ffda83')
  let from = center
  for (let i = next; i < op.stops.length; i++) {
    const p = op.stops[i]
    segment(from, p, '#b3eed4bf')
    from = p
  }
  g.setLineDash([])
  if (markers)
    for (let i = next; i < op.stops.length; i++) {
      const p = op.stops[i],
        y = project(p)
      const color = conditionalStop(op, i) && (shortcut || i === 2) ? '#ffda83' : '#b3eed4'
      g.fillStyle = '#0b2019f0'
      g.strokeStyle = color
      g.lineWidth = size * 0.1
      g.fillRect(p.x - size, y - size, 2 * size, 2 * size)
      g.strokeRect(p.x - size, y - size, 2 * size, 2 * size)
      g.fillStyle = color
      g.font = 'bold ' + size * 1.45 + 'px monospace'
      g.textAlign = 'center'
      g.fillText(letters[i], p.x, y + size * 0.5)
    }
  g.restore()
}

export function Preview({
  plan,
  time = 0,
  identified = false,
  survey = false,
}: {
  plan: Plan
  time?: number
  identified?: boolean
  survey?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const g = ref.current!.getContext('2d')!
    function paint() {
      const env =
        plan.conditions &&
        new Environment(plan, survey ? { light: 'Day', weather: 'Clear' } : plan.conditions)
      const grid = env?.bounds ?? original
      g.setTransform(g.canvas.width / grid.width, 0, 0, g.canvas.height / (grid.height * scaleY), 0, 0)
      g.translate(-grid.left, -grid.top * scaleY)
      const flank = openingZone(plan)
      const center = plan.operation?.stops[0] ?? flank ?? objective(plan.mission.defend)
      ground(
        g,
        plan.mission.map,
        [0, 0],
        center,
        env?.boxes ?? arena(plan.mission.map, plan.placements),
        plan.elimination || plan.mission.rescue,
        env,
        undefined,
        time,
        undefined,
        flank ? 'B' : 'A',
      )
      if (env) {
        weather(g, env, time)
        frontLine(g, env, time, 9)
      }
      const project = (p: Point) => projectedRow(env ?? plan.mission.map, p) * scaleY
      const offset = plan.field ? grid.height * 0.2 * scaleY : 8
      const west = grid.left + 7,
        east = grid.right - 7
      const y = 25 + (plan.route === 'North' ? -offset : plan.route === 'South' ? offset : 0)
      if (env?.land?.places)
        placeNames(g, env.land.places, grid.width * 0.0145, project, plan.operation?.stops, grid)
      const unknown = !!plan.mission.patrol && !identified && !plan.adversary
      const other = plan.adversary?.route ?? (identified ? plan.mission.patrol : undefined)
      const enemyY = 25 + (other === 'North' ? -offset : other === 'South' ? offset : 0)
      g.setLineDash([1, 1])
      if (plan.mission.rescue) {
        const q = pickupPoint(plan.route)
        const pickupY = project(q)
        for (const i of convoy.keys()) {
          const p = plan.recovery?.beacons[i] ?? beacon(plan.mission, i)
          line(g, '#ffc966', 0.35, p.x, project(p), q.x, pickupY)
          oval(g, '#ffc966', p.x, project(p), 1.4, 1.4)
        }
        oval(g, '#142627', q.x, pickupY, 2.7, 2.7)
        g.fillStyle = '#77efc2'
        g.fillRect(q.x - 1.65, pickupY - 0.48, 3.3, 0.96)
        g.fillRect(q.x - 0.48, pickupY - 1.65, 0.96, 3.3)
      } else {
        if (plan.operation) {
          routeOverlay(
            g,
            plan.operation,
            center,
            1,
            project,
            survey ? 1.35 : 2.45,
            !survey,
            !!plan.operation.bypassBy,
          )
        } else if (plan.mission.task === 'Convoy escort' || plan.mission.task === 'Recovery') {
          const second = objective(!plan.mission.defend)
          line(g, '#88efbf', 0.35, 27, 25, 50, 25)
          oval(g, '#0b2b1c', second.x, 25, 1.9, 1.9)
          g.fillStyle = '#88efbf'
          g.font = 'bold 2.5px monospace'
          g.textAlign = 'center'
          g.fillText('2', second.x, 25.8)
        }
        if (survey) {
          g.setLineDash([])
          return
        }
        if (other) line(g, colors[1], 0.42, east, enemyY, center.x + 2, project(center))
        line(g, colors[0], 0.42, west, y, center.x - 2, project(center))
        if (plan.operation) {
          g.setLineDash([])
          oval(g, '#29210f', center.x, project(center), 2.8, 2.8)
          g.strokeStyle = '#ffda83'
          g.lineWidth = 0.28
          g.stroke()
          g.fillStyle = '#ffda83'
          g.font = 'bold 3.6px monospace'
          g.textAlign = 'center'
          g.fillText('A', center.x, project(center) + 1.15)
        }
      }
      g.setLineDash([])
      if (survey) return
      if (unknown) {
        g.setLineDash([1, 1])
        line(g, colors[1], 0.38, east, 14, east, 36)
        g.setLineDash([])
      }
      for (let i = 0; i < 2; i++) {
        const x = i ? east : west,
          cy = i ? enemyY : y
        oval(g, '#14191c', x, cy, 3.6, 3.6)
        g.strokeStyle = colors[i]
        g.lineWidth = 0.45
        g.stroke()
        g.fillStyle = colors[i]
        g.textAlign = 'center'
        g.font = 'bold 3.4px monospace'
        g.fillText(
          String(i ? (unknown ? '?' : plan.mission.count) : plan.team.length - plan.reserve),
          x,
          cy + 1.2,
        )
      }
    }
    let mounted = true
    Promise.allSettled([earth.decode(), scenery.decode(), material.decode()]).then(() => {
      if (mounted) paint()
    })
    return () => {
      mounted = false
    }
  }, [plan, time, identified, survey])
  return (
    <canvas
      style={{ width: '100%', height: '100%' }}
      width={survey ? 2000 : 900}
      height={survey ? 1000 : 450}
      ref={ref}
      aria-label={
        plan.mission.rescue
          ? (plan.mission.task ? 'Aircrew positions and ' : 'Convoy positions and ') +
            plan.route +
            ' pickup'
          : plan.elimination
            ? 'Deployment preview'
            : 'Approach to junction A' +
              (plan.mission.patrol
                ? identified
                  ? ' · Patrol from ' + plan.mission.patrol
                  : ' · Patrol approach unknown'
                : '')
      }
    />
  )
}

export const screenY = (b: Battle, p: Point, z = 0) => (p.y - altitude(b.terrain, p) - z) * scaleY

export function pick(
  b: Battle,
  cam: Camera,
  el: HTMLCanvasElement,
  x: number,
  y: number,
  observer?: Unit,
  floor: Floor = 'Auto',
  priority?: Unit,
  squadView = false,
) {
  const rect = el.getBoundingClientRect()
  const scale = Math.min(rect.width / 100, rect.height / 50) * cam.zoom
  const size = figureScale(cam.zoom)
  let closest: Unit | undefined,
    distance = Infinity
  for (const u of floorView(b, floor, observer, priority, squadView).shown) {
    const height =
      u.down && !u.human.surrendered
        ? 0.16
        : u.stance === 'Prone'
          ? 0.32
          : u.stance === 'Crouching'
            ? 0.68
            : 0.93
    const p = cam.orbit?.project(u.x, u.y, altitude(b.terrain, u) + height)
    const dx = x - rect.left - rect.width / 2 - (p?.x ?? u.x - cam.x) * scale
    const dy = y - rect.top - rect.height / 2 - (p?.y ?? screenY(b, u, height * size) - cam.y) * scale
    const d = Math.hypot(dx, dy * 0.8)
    if (d < Math.max(14, size * scale * 0.8) && d < distance) {
      distance = d
      closest = u
    }
  }
  return closest
}

// Project the same rig onto the earth to anchor feet and follow the fall.
function shadow(g: Ctx, u: Unit, b: Battle, size: number, time: number, gore: boolean, mirror?: Point) {
  const p = displayPose(b.terrain, u, time),
    c = Math.cos(p.angle),
    s = Math.sin(p.angle)
  const env = b.environment
  const daylight = env?.ambient(time) ?? 1
  let sx = 0.75,
    sy = 0.36,
    sourceHeight = Infinity,
    light = daylight
  if (mirror) {
    sx = -mirror.x
    sy = -mirror.y
  } else if (env && daylight < 0.85) {
    for (const lamp of env.lights) {
      const dx = lamp.x - u.x,
        dy = lamp.y - u.y
      const d = Math.hypot(dx, dy, altitude(env, lamp) - altitude(env, u))
      const brightness = lamp.strength * (1 - d / lamp.radius)
      if (brightness <= light || !sight(env.boxes, env, lamp, u, 1.5, 1.25)) continue
      light = brightness
      sourceHeight = Math.max(1, lampHeight + altitude(env, lamp) - altitude(env, u))
      sx = dx / sourceHeight
      sy = dy / sourceHeight
    }
  }
  const flare = env?.flare && flareAt(env.flare, env.wind, time)
  if (!mirror && env && flare) {
    const strength = flareLight(env, u, flare)
    if (strength > light) {
      const height = Math.max(1, flare.altitude - altitude(env, u))
      sourceHeight = height
      sx = (flare.x - u.x) / height
      sy = (flare.y - u.y) / height
      light = strength
    }
  }
  const project = ([x, y, z]: number[]) => {
    // The helmet lies farther from the boots' contact patch as the
    // soldier leaves a pool of light. Limit grazing rays at stair edges.
    const spread = 1 / Math.max(0.48, 1 - z / sourceHeight)
    return [(x * c - y * s - z * sx) * size * spread, (x * s + y * c - z * sy) * size * scaleY * spread]
  }
  g.save()
  g.translate(u.x, screenY(b, u))
  g.beginPath()
  const stroke = (a: number[], q: number[], r: number) => {
    const [x, y] = project(a),
      [xx, yy] = project(q)
    const angle = Math.atan2(yy - y, xx - x)
    const w = r * size
    g.moveTo(x + w * Math.sin(angle), y - w * Math.cos(angle))
    g.arc(xx, yy, w, angle - Math.PI / 2, angle + Math.PI / 2)
    g.arc(x, y, w, angle + Math.PI / 2, angle + Math.PI * 1.5)
    g.closePath()
  }
  stroke(p.hip, mix(p.hip, p.shoulders, 0.75), 0.179)
  stroke(p.limbs[0].shoulder, p.limbs[1].shoulder, 0.104)
  stroke(p.shoulders, p.head, 0.079)
  stroke(p.head, offset(p.head, 0, 0, 0.09), 0.119)
  stroke(offset(p.head, 0, 0, 0.09), offset(p.head, 0.13, 0, 0.08), 0.084)
  stroke(p.barrel(0.025), p.barrel(0.67), 0.042)
  stroke(p.barrel(0.4), p.barrel(0.43, -0.17), 0.032)
  stroke(
    p.barrel(0.65),
    p.barrel(u.drawn === 'sidearm' && u.sidearm ? 0.22 : weapons[u.s.gun].length),
    0.018,
  )
  if (!u.down && (u.s.equipment?.radio ?? b.commander(u.side) === u))
    stroke(offset(p.shoulders, -0.19, 0.14, -0.17), offset(p.shoulders, -0.25, 0.14, 0.34), 0.008)
  for (const l of p.limbs) {
    stroke(l.thigh, l.knee, 0.119)
    if (!gore || !missing(u, limb(l.j, 'leg'))) {
      stroke(l.knee, l.boot, 0.082)
      stroke(l.boot, offset(l.boot, 0.13, 0, -0.032), 0.068)
    }
    stroke(l.shoulder, l.elbow, 0.102)
    if (!gore || !missing(u, limb(l.j, 'arm'))) stroke(l.elbow, l.hand, 0.076)
  }
  if (mirror) {
    g.fillStyle = '#0f1c21ae'
    g.fill()
    g.restore()
    return
  }
  if (Number.isFinite(sourceHeight)) {
    const shade = g.createRadialGradient(0, 0, 0.15, 0, 0, 4.2 * size)
    shade.addColorStop(0, '#0c121ede')
    shade.addColorStop(0.43, '#10172391')
    shade.addColorStop(1, '#181d2b00')
    g.fillStyle = shade
    g.globalAlpha = 0.34 + 0.48 * light
  } else g.fillStyle = 'rgba(23,15,9,' + (0.14 + light * 0.31) + ')'
  if (g.getTransform().a > 45) {
    g.shadowColor = '#140e09a0'
    g.shadowBlur = Math.min(14, g.getTransform().a * 0.04)
  }
  g.fill()
  g.shadowBlur = 0
  const dust =
    env &&
    !u.down &&
    u.moving &&
    !u.lift &&
    !u.stair &&
    u.stance !== 'Prone' &&
    env.rain(u) < 0.3 &&
    g.getTransform().a > 20 &&
    !env.homes.some((room) => inside(room, u))
  for (const l of p.limbs) {
    if (gore && missing(u, limb(l.j, 'leg'))) continue
    g.globalAlpha = 1
    const [x, y] = project([l.boot[0], l.boot[1], 0])
    if (dust) {
      const step = (gait(u).phase + (l.j < 0 ? 0.5 : 0)) % 1
      if (step < 0.38) {
        const speed = Math.hypot(u.velocity.x, u.velocity.y)
        g.globalAlpha = (1 - step / 0.38) * Math.min(1, speed / 3)
        puff(g, x, y - step * 0.25, 0.11 + step * 0.56, env.wind, step)
        g.globalAlpha = 1
      }
    }
    g.globalAlpha = clamp(1 - (l.boot[2] - 0.09) * 4, 0, 1)
    const contact = g.createRadialGradient(x, y, 0, x, y, size * 0.22)
    contact.addColorStop(0, '#17120b89')
    contact.addColorStop(1, '#17120b00')
    g.fillStyle = contact
    g.fillRect(x - size * 0.22, y - size * 0.22, size * 0.44, size * 0.44)
  }
  g.restore()
}
// Debris uses simulated world positions. Ground shadows separate flying
// pieces from settled rubble even when the camera is almost overhead.
function debris(g: Ctx, b: Battle, floors: FloorView) {
  for (const event of b.debris) {
    const roof = event.cause === 'Roof',
      brick = event.area.kind === 'masonry'
    for (const p of event.fragments) {
      const base = elevation(b.terrain, p.x, p.y)
      if (!floors.onFloor(p, p.z - base >= storey - 0.01)) continue
      const air = Math.max(0, p.z - base)
      oval(
        g,
        p.resting ? '#190f0999' : '#1e160c50',
        p.x - air * 0.31,
        (p.y - base - air * 0.14) * scaleY,
        p.width * 0.63,
        p.depth * 0.48,
      )
    }
    for (const [i, p] of event.fragments.entries()) {
      if (!floors.onFloor(p, p.z - elevation(b.terrain, p.x, p.y) >= storey - 0.01)) continue
      const w = p.width,
        h = b.revision >= 8 ? p.depth : p.depth * (p.resting ? 0.71 : 0.8 + 0.27 * Math.sin(p.angle * 2))
      const tint = roof
        ? ['#ae5734', '#c3734c', '#87452e']
        : brick
          ? ['#ab7359', '#9c6247', '#b98970']
          : ['#cac0a0', '#ad9173', '#c7ab8a']
      if (p.rotation) {
        const { points, normals } = solid(p)
        const face = (indices: number[], color: string) => {
          const xy = indices.flatMap((j) => [points[j].x, (points[j].y - points[j].z) * scaleY])
          poly(g, color, ...xy)
          for (let k = 0; k < xy.length; k += 2)
            line(
              g,
              '#35211988',
              0.016,
              xy[k],
              xy[k + 1],
              xy[(k + 2) % xy.length],
              xy[(k + 3) % xy.length],
            )
        }
        const n = points.length / 2
        for (let j = 0; j < n; j++) {
          const normal = normals[j + 1],
            k = (j + 1) % n
          if (normal.y + normal.z > 0) face([j, k, k + n, j + n], normal.z > 0 ? tint[2] : '#563e30')
        }
        const front = normals[0].y + normals[0].z > 0
        face(
          Array.from({ length: n }, (_, j) => (front ? j + n : j)),
          tint[i % 3],
        )
        continue
      }
      g.save()
      g.translate(p.x, (p.y - p.z) * scaleY)
      g.rotate(p.angle)
      g.translate(-w * 0.5, -h * 0.5)
      poly(
        g,
        '#49352a',
        0,
        h * 0.9,
        w * 0.82,
        h * 0.8,
        w,
        h * 0.68,
        w,
        h * 1.04,
        w * 0.85,
        h * 1.23,
        0,
        h * 1.18,
      )
      if (b.revision >= 8) poly(g, tint[i % 3], ...outline.flatMap(([x, y]) => [x * w, y * h]))
      else poly(g, tint[i % 3], 0, 0.035, w * 0.92, 0, w, h * 0.68, w * 0.83, h, 0, h * 0.9)
      line(g, '#ffe6bb99', 0.018, 0, 0.035, w * 0.92, 0)
      line(g, '#35211988', 0.019, 0, h * 0.89, w * 0.8, h * 0.97)
      if (roof)
        for (const t of [0.23, 0.49, 0.75]) line(g, '#4d281b9e', 0.026, w * t, 0.03, w * t, h * 0.86)
      else line(g, '#613b275a', 0.02, 0.09, h * 0.31, w * 0.54, h * 0.39)
      g.restore()
    }
  }
}

export function collapseCamera(e: Collapse): Camera {
  const { x, y, w, d, base = 0, h } = e.area
  return {
    x: x + w / 2,
    y: (y + d / 2 - base - h * 0.43) * scaleY,
    zoom: Math.min(12, 77 / (w + 5), 42 / ((d + h + 1.4) * scaleY)),
  }
}

function stains(g: Ctx, b: Battle, floors: FloorView, orbit = false) {
  for (const box of b.rubble) {
    if (!floors.onFloor(box, !!box.upper)) continue
    if (b.rules !== '0.6.5' && (box.kind === 'house' || box.kind === 'masonry')) continue
    if (box.charge && b.tick - box.tick < 10) {
      const center = { x: box.x + box.w / 2, y: box.y + box.d / 2 }
      flash(g, center.x, screenY(b, center), 3.4 - (b.tick - box.tick) * 0.32)
    }
    const rand = random(105 + box.x)
    for (let j = 0; j < 47; j++) {
      const x = box.x + rand() * (box.w + 1) - 0.5,
        y = screenY(b, { x, y: box.y + rand() * (box.d + 1) - 0.5, lift: box.upper ? storey : 0 })
      line(g, '#281f17aa', 0.126, x - 0.15, y + 0.07, x + 0.17, y)
      line(
        g,
        box.kind === 'wood' ? '#95653e' : '#93907b',
        0.106,
        x - 0.14,
        y,
        x + rand() * 0.27,
        y + rand() * 0.19,
      )
    }
  }
  if (!orbit) debris(g, b, floors)
}
function flash(g: Ctx, x: number, y: number, r: number) {
  const glow = g.createRadialGradient(x, y, 0, x, y, r)
  glow.addColorStop(0, '#fffbd5')
  glow.addColorStop(0.21, '#ffb937cf')
  glow.addColorStop(1, '#ea601000')
  g.fillStyle = glow
  g.fillRect(x - r, y - r, r * 2, r * 2)
}
// A feathered, wind-advected puff in projected world space.
function puff(g: Ctx, x: number, y: number, r: number, wind: Environment['wind'], age: number) {
  x += winds[wind].x * age * 0.42
  y += winds[wind].y * age * 0.42 * scaleY
  const grad = g.createRadialGradient(x, y, 0, x, y, r)
  grad.addColorStop(0, '#f5e8cd56')
  grad.addColorStop(0.52, '#dccbb431')
  grad.addColorStop(1, '#cbbda400')
  g.fillStyle = grad
  g.fillRect(x - r, y - r, r * 2, r * 2)
}
// Settled pieces are drawn below the figures. Only the airborne part of
// each trajectory uses the particle layer. Hidden shooters leave no trail.
function spentAmmo(g: Ctx, fx: Ctx, b: Battle, time: number, floors: FloorView, observer?: Unit) {
  const draw = (x: number, y: number, lift: number, angle: number, magazine: boolean, z?: number) => {
    if (!floors.onFloor({ x, y, lift })) return
    const ground = altitude(b.terrain, { x, y, lift })
    const py = (y - (z ?? ground)) * scaleY
    const dx = (magazine ? 0.179 : 0.068) * Math.cos(angle),
      dy = (magazine ? 0.179 : 0.068) * Math.sin(angle) * scaleY
    const layer = z != null && z - ground > 0.001 ? fx : g
    const base = (y - ground) * scaleY
    line(g, '#100e0c80', magazine ? 0.09 : 0.038, x, base, x + dx, base + dy)
    line(layer, magazine ? '#1e211b' : '#794514', magazine ? 0.075 : 0.026, x, py, x + dx, py + dy)
    line(
      layer,
      magazine ? '#59594d' : '#ffe496',
      magazine ? 0.027 : 0.016,
      x,
      py - 0.01,
      x + dx,
      py + dy - 0.01,
    )
  }
  for (const piece of b.plan.sector?.spent ?? []) draw(...piece)
  for (const e of items(b)) {
    if (time < e.time || (observer && observer.side !== e.side)) continue
    const p = debrisFlight(b.terrain, e, time)
    draw(p.x, p.y, e.lift ?? 0, p.angle, e.magazine, p.z)
  }
}

function effects(g: Ctx, b: Battle, time: number, floors: FloorView, view?: OrbitView) {
  const project = view?.project ?? ((x: number, y: number, z: number) => ({ x, y: (y - z) * scaleY }))
  // Keep tracers visible on the field monitor even at map scale.
  const tracerWidth = Math.max(0.017, 0.85 / g.getTransform().a)
  for (const t of b.traces) {
    const age = time - t.when
    if (age > 0.105 || !floors.onFloor(t.a, t.z - elevation(b.terrain, t.a.x, t.a.y) >= storey)) continue
    g.globalAlpha = (1 - age / 0.105) * 0.83
    const a = project(t.a.x, t.a.y, t.z),
      end = project(t.b.x, t.b.y, t.end)
    line(g, t.side ? '#ffa561' : '#ffe08d', tracerWidth, a.x, a.y, end.x, end.y)
  }
  g.globalAlpha = 1
  for (let i = b.effects.length - 1; i >= 0; i--) {
    const e = b.effects[i],
      age = time - e.time
    if (age > 1.35) break
    if (e.type === 'blood' || age < 0) continue
    if (!floors.onFloor(e, e.z - elevation(b.terrain, e.x, e.y) >= storey)) continue
    const rand = random(i + 470)
    const source = project(e.x, e.y, e.z)
    const spark = e.type === 'spark' || e.type === 'armor'
    if (spark && age < 0.11) flash(g, source.x, source.y, 0.75)
    if (view && (spark || e.type === 'splinter')) continue
    const wet = e.ground && b.environment ? wetness(b.environment, e, e.time) : 0
    g.globalAlpha = clamp(1 - age / (spark ? 0.32 : 1.34), 0, 1) * (1 - wet * 0.89)
    for (let j = 0; j < 10; j++) {
      const angle = e.angle + (rand() - 0.5) * 5
      const s = age * (1 + rand() * 4)
      const dx = Math.cos(angle),
        dy = Math.sin(angle)
      if (spark || e.type === 'splinter') {
        const vz = 1 + rand() * 3.7
        const z = e.z + age * (vz - 4.905 * age)
        const x = e.x + dx * s,
          y = e.y + dy * s
        if (z < elevation(b.terrain, x, y)) continue
        const a = project(x, y, z),
          end = project(x - 0.14 * dx, y - 0.14 * dy, z - 0.034 * (vz - 9.81 * age))
        line(g, spark ? '#ffdc87' : '#664025', 0.035, a.x, a.y, end.x, end.y)
      } else {
        const wind = winds[b.environment?.wind ?? 'Calm']
        const p = project(
          e.x + dx * s * 0.28 + wind.x * age * 0.42,
          e.y + dy * s * 0.16 + wind.y * age * 0.42,
          e.z + age * 1.078,
        )
        puff(g, p.x, p.y, 0.14 + age * 0.58, 'Calm', age)
      }
    }
  }
  g.globalAlpha = 1
  if (b.revision >= 56) drawOrdnance(g, b, time, project)
}
// Share the same raster between terrain, figures and effects. Keep the separate
// annotation layer at screen resolution so names and orders remain legible.
function prepare(canvas: HTMLCanvasElement, cam: Camera, scale: number, feed = false) {
  const g = canvas.getContext('2d')!
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = feed ? cameraScale(w, h) : Math.min(devicePixelRatio, 2)
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr)
    canvas.height = Math.floor(h * dpr)
  }
  g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
  g.clearRect(0, 0, w, h)
  g.translate(w / 2, h / 2)
  g.scale(scale, scale)
  g.translate(-cam.x, -cam.y)
  g.lineCap = 'round'
  return g
}
export async function fieldArtReady() {
  await Promise.allSettled([earth.decode(), scenery.decode(), material.decode()])
}

export function draw(
  canvas: HTMLCanvasElement,
  particles: HTMLCanvasElement,
  hud: HTMLCanvasElement,
  figures: Figures | undefined,
  b: Battle,
  cam: Camera,
  gore: boolean,
  focus?: Unit,
  poseTime = b.time,
  selected?: Unit,
  observer?: Unit,
  routeIndex?: number,
  plot?: number,
  signal?: number,
  flight?: FlightReview,
  collapse?: Collapse,
  triageSide?: number,
  cinema = false,
  floor: Floor = 'Auto',
  hearing = false,
  showFront = false,
  squadView = false,
) {
  const time = Math.max(b.time, poseTime)
  const width = canvas.clientWidth,
    height = canvas.clientHeight
  if (!width || !height || !scenery.complete || !earth.complete || !material.complete) return
  const scale = Math.min(width / 100, height / 50) * cam.zoom
  const size = figureScale(cam.zoom)
  const markerRise = (u: Unit) => size * scale * (u.stance === 'Prone' ? 0.96 : 1.52) + 5
  const floors = floorView(b, floor, observer, focus ?? selected, squadView)
  const { shown } = floors
  const wetSurface = (g: Ctx, scale: number) => {
    if (b.environment)
      water(
        g,
        b.environment,
        time,
        floors,
        (u, slope) =>
          shadow(
            g,
            u,
            b,
            u.drag?.linked || u.draggedBy?.drag?.linked ? 1 : scale,
            poseTime,
            gore,
            slope,
          ),
        cam.orbit,
      )
  }
  if (cam.orbit && cinema && focus) {
    const view = cam.orbit
    const center = { x: 0, y: 0, zoom: cam.zoom }
    prepare(canvas, center, scale, true)
    const fx = prepare(particles, center, scale, true)
    prepare(hud, center, scale)
    figures?.render(b, cam, width, height, scale, gore, poseTime, shown, {
      floors,
      focus,
      observer,
      paint: (g) => {
        paintLandscape(g, b.map, b.environment)
        if (g.getTransform().a > 24) {
          grit(g, b.bounds)
          surfaceDetail(g, b.map, b.environment)
        }
        if (b.environment) treeShadows(g, b.environment, time)
        for (const o of b.boxes)
          if (o.kind !== 'tree' && (!o.part || o.part === 'wall')) structureShadow(g, o, b.terrain)
        if (b.environment) lighting(g, b.environment, time, shown, floors)
        // Reflected sky and lamp light sit on top of the shaded pavement.
        wetSurface(g, 1)
        groundDamage(g, b, !observer, floors)
        printLayer(g, b, time, observer, gore, true)
        if (!observer || b.environment) stains(g, b, floors, true)
        if (gore) bloodGround(g, b, time, floors, observer, true)
        if (b.revision >= 56) drawOrdnanceGround(g, b, time, (x, y, z) => ({ x, y: (y - z) * scaleY }))
        for (const u of shown) if (!u.lift) shadow(g, u, b, 1, poseTime, gore)
      },
    })
    if (!observer) effects(fx, b, time, floors, view)
    if (gore) bloodAir(fx, b, time, floors, observer, view)
    gunSmoke(fx, b, shown, time, view)
    orbitWeather(fx, b, view, focus, floors, time, width / scale, height / scale)
    return
  }
  if (focus && !floors.onFloor(focus)) {
    // Keep the same spot in frame when looking one floor above or below.
    cam.x = focus.x
    cam.y = screenY(b, { x: focus.x, y: focus.y, lift: floor === '2F' ? storey : 0 })
  } else if (focus && !cinema) {
    const frame = framing(b, focus, time, size, false)
    cam.x = frame.x
    cam.y = frame.y
  }
  cam.x =
    width >= scale * b.bounds.width
      ? 50
      : clamp(cam.x, b.bounds.left + width / scale / 2, b.bounds.right - width / scale / 2)
  cam.y =
    height >= scale * b.bounds.height * scaleY
      ? 25
      : clamp(
          cam.y,
          b.bounds.top * scaleY + height / scale / 2,
          b.bounds.bottom * scaleY - height / scale / 2,
        )
  const g = prepare(canvas, cam, scale, true),
    fx = prepare(particles, cam, scale, true),
    overlay = prepare(hud, cam, scale)
  const routeOnHud = !!b.plan.operation && !observer && !flight
  ground(
    g,
    b.map,
    // The zone marker uses the same twelve-unit scale as route objectives.
    b.captureSeconds === 12 ? b.progress : b.progress.map((n) => (n * 12) / b.captureSeconds),
    b.center,
    b.boxes,
    cinema || routeOnHud || b.plan.elimination || !!b.crew.length,
    b.environment,
    floors,
    time,
    () => wetSurface(g, size),
    b.war?.current.zone,
  )
  if (observer && shown.includes(observer) && !hearing && signal == null)
    field(g, b, observer, scale, (p) => screenY(b, p))
  groundDamage(g, b, !observer, floors)
  if (g.getTransform().a > 20) printLayer(g, b, time, observer, gore)
  if (scale > 42) spentAmmo(g, fx, b, time, floors, observer)
  if (!observer || b.environment) stains(g, b, floors)
  if (gore) bloodGround(g, b, time, floors, observer)
  if (b.revision >= 56) drawOrdnanceGround(g, b, time, (x, y, z) => ({ x, y: (y - z) * scaleY }))
  if (b.environment) {
    weather(
      fx,
      b.environment,
      time,
      floors,
      cinema && focus && cam.zoom > 7 ? { back: g, subject: focus } : undefined,
    )
    if (showFront) frontLine(overlay, b.environment, b.time, scale)
    if (!cinema && b.environment.flare && !flight && !collapse)
      flareMarker(overlay, b.environment, scale)
  }
  if (!cinema && observer && shown.includes(observer) && hearing)
    hearingField(overlay, b, observer, scale, (p) => screenY(b, p))
  for (const u of shown) {
    const x = u.x,
      y = screenY(b, u),
      c = colors[u.side]
    if (Math.abs(x - cam.x) > width / (2 * scale) + 4 || Math.abs(y - cam.y) > height / (2 * scale) + 4)
      continue
    if (!cinema && !u.down) {
      oval(g, c + '18', x, y, size * 0.78, size * 0.55)
      g.lineWidth = 1.25 / scale
      g.strokeStyle = c + 'cc'
      g.stroke()
    }
    shadow(g, u, b, u.drag?.linked || u.draggedBy?.drag?.linked ? 1 : size, poseTime, gore)
  }
  figures?.render(b, cam, width, height, scale, gore, poseTime, shown, { floors, observer })
  if (flight) {
    flightMap(overlay, flight, scale, cam, width, height)
    return
  }
  if (collapse) {
    const { x, y, base = 0, w, d } = collapse.area
    overlay.save()
    overlay.strokeStyle = '#ffce75'
    overlay.lineWidth = 1.6 / scale
    overlay.setLineDash([6 / scale, 5 / scale])
    overlay.strokeRect(x, (y - base) * scaleY, w, d * scaleY)
    overlay.restore()
  }
  if (!observer) effects(fx, b, time, floors)
  if (gore) bloodAir(fx, b, time, floors, observer)
  const detailedSmoke = cinema && cam.zoom >= 10
  if (detailedSmoke) gunSmoke(fx, b, shown, time)
  if (!cinema)
    for (const [home, count] of floors.hidden) {
      const upper = floors.above.has(home)
      // Keep the count inside the visible room when the eaves leave the frame.
      const top = (home.y - home.base! - (upper ? storey : 0)) * scaleY
      const left = cam.x - width / (2 * scale)
      const right = cam.x + width / (2 * scale)
      const firstRow = cam.y - height / (2 * scale)
      if (top + home.d * scaleY < firstRow || home.x + home.w < left || home.x > right) continue
      const x = clamp(home.x + home.w / 2, left + 42 / scale, right - 42 / scale)
      const y = Math.max(top, firstRow + 83 / scale)
      overlay.save()
      overlay.translate(x, y)
      overlay.scale(1 / scale, 1 / scale)
      overlay.fillStyle = '#0a1619ea'
      overlay.fillRect(-29, -22, 58, 17)
      overlay.fillStyle = '#a7ece5'
      overlay.font = '600 11px Terminal, monospace'
      overlay.textAlign = 'center'
      overlay.fillText((upper ? '↓ G' : '↑ 2F') + ' · ' + count, 0, -10)
      overlay.restore()
    }
  if (!cinema && !observer && b.plan.mission.task && !b.crew.length) {
    const task = b.plan.mission.task
    overlay.save()
    if (b.plan.operation) {
      routeOverlay(
        overlay,
        b.plan.operation,
        b.center,
        b.droppedFilm ? b.leg : b.leg + 1,
        (p) => screenY(b, p),
        10 / scale,
        true,
        shortcutAvailable(b),
      )
      zoneMarker(
        overlay,
        b.center.x,
        screenY(b, b.center),
        b.progress,
        b.war?.current.zone ?? 'A',
        scale,
      )
      if (b.droppedFilm) {
        overlay.strokeStyle = '#ffda83'
        overlay.lineWidth = 1.5 / scale
        oval(overlay, '#ffcf522e', b.center.x, screenY(b, b.center), 3, 3 * scaleY)
        overlay.stroke()
      }
    } else if (task === 'Convoy escort' || task === 'Recovery') {
      const other = objective(b.center.x === 50)
      overlay.setLineDash([5 / scale, 5 / scale])
      line(overlay, '#91f5d2', 1.5 / scale, other.x, screenY(b, other), b.center.x, screenY(b, b.center))
      overlay.setLineDash([])
      oval(overlay, '#91f5d2', other.x, screenY(b, other), 4 / scale, 4 / scale)
    }
    const places = b.environment?.land?.places
    // Names help from above. Up close they would only cover the fight.
    if (places && !cinema && cam.zoom < 1.6)
      placeNames(
        overlay,
        places,
        11 / scale,
        (p) => screenY(b, p),
        b.plan.operation?.stops ?? [b.center],
      )
    const window = b.plan.operation && !b.outcome ? missionWindow(b) : undefined
    const centerY = screenY(b, b.center)
    const edge = radius * scaleY
    overlay.translate(b.center.x, centerY)
    overlay.scale(1 / scale, 1 / scale)
    // The counter in the rail runs over both legs, so a time here would contradict it.
    const label = objectiveLabel(b)
    const caption = (b.plan.operation ? label : label.replace(/ · \d+s$/, '')).toUpperCase()
    overlay.font = '600 12px Terminal, monospace'
    overlay.textAlign = 'center'
    const clock = window?.label.toUpperCase() ?? ''
    const w = Math.max(overlay.measureText(caption).width, overlay.measureText(clock).width) + 16
    // Keep the whole caption clear of visible soldiers, their nameplates and
    // the controls at the foot of the camera. Off-screen units reveal nothing.
    const x = width / 2 + (b.center.x - cam.x) * scale
    const y = height / 2 + (centerY - cam.y) * scale
    const dx = x < 0 || x > width ? 0 : clamp(x, w / 2 + 4, width - w / 2 - 4) - x
    const above = -edge * scale - (window ? 56 : 4)
    const below = edge * scale + 24
    const choices = window ? [below, above] : [above, below, above - 42]
    const visible = choices.filter((dy) => y + dy >= 23 && y + dy + (window ? 18 : 1) <= height - 56)
    const free = visible.find(
      (dy) =>
        !shown.some((u) => {
          if (u.down || Math.abs((u.x - b.center.x) * scale - dx) > w / 2 + 40) return false
          const feet = (screenY(b, u) - centerY) * scale
          return feet >= dy - 23 && feet - markerRise(u) - 29 <= dy + (window ? 18 : 1)
        }),
    )
    overlay.translate(dx, free ?? visible[0] ?? choices[0])
    overlay.fillStyle = '#0b1d17ee'
    overlay.fillRect(-w / 2, -19, w, 20)
    overlay.fillStyle = '#ffe29b'
    overlay.fillText(caption, 0, -5)
    if (window) {
      const urgent = window.kind === 'car' && window.left <= 5
      overlay.fillStyle = urgent ? '#ffb18c' : window.kind === 'live' ? '#9bf5c8' : '#c6dfd6'
      overlay.fillRect(-w / 2, 1, w, 17)
      overlay.fillStyle = '#0b1d17'
      overlay.fillText(clock, 0, 14)
    }
    overlay.restore()
  }
  if (!cinema && b.crew.length && !observer) {
    for (const route of ['North', 'Center', 'South'] as const) {
      const point = pickupPoint(route)
      const active = route === b.pickup
      const color = active ? '#8bf7cb' : '#a4b5b6'
      overlay.save()
      overlay.translate(point.x, screenY(b, point))
      overlay.strokeStyle = color
      overlay.lineWidth = 1.5 / scale
      if (!active) overlay.setLineDash([3 / scale, 4 / scale])
      oval(overlay, active ? '#71ecc526' : '#0509114d', 0, 0, 1.55, 1.55 * scaleY)
      overlay.stroke()
      overlay.scale(1 / scale, 1 / scale)
      overlay.fillStyle = color
      overlay.fillRect(-6, -1.75, 12, 3.5)
      overlay.fillRect(-1.75, -6, 3.5, 12)
      if (scale > 15 || active) {
        const caption = route.toUpperCase() + (active ? ' • PICKUP' : '')
        overlay.font = '600 11px Terminal, monospace'
        overlay.textAlign = 'center'
        const w = overlay.measureText(caption).width + 12
        const bottom = Math.min(78, 1.1 * scale + 5)
        overlay.fillStyle = active ? '#103027' : '#111917cc'
        overlay.fillRect(-w / 2, bottom, w, 18)
        overlay.fillStyle = color
        overlay.fillText(caption, 0, bottom + 13)
      }
      overlay.restore()
    }
  }
  for (const u of shown) {
    if (cinema || !u.drag || (observer && observer.side !== u.side)) continue
    const q = u.drag.exit
    overlay.save()
    overlay.strokeStyle = '#91f5d2'
    overlay.lineWidth = 1.5 / scale
    overlay.beginPath()
    overlay.moveTo(u.x, screenY(b, u))
    for (const p of u.path) overlay.lineTo(p.x, screenY(b, p))
    overlay.setLineDash([4 / scale, 4 / scale])
    overlay.stroke()
    if (u.drag.patient.convoyIndex != null) {
      overlay.restore()
      continue
    }
    overlay.translate(q.x, screenY(b, q))
    overlay.scale(1 / scale, 1 / scale)
    overlay.fillStyle = '#102721'
    overlay.fillRect(-28, -10, 56, 20)
    overlay.fillStyle = '#91f5d2'
    overlay.font = 'bold 11px monospace'
    overlay.textAlign = 'center'
    overlay.fillText(u.drag.rescue ? '+ COVER' : '+ EVAC', 0, 4)
    overlay.restore()
  }
  if (!cinema && signal == null && plot == null && selected && shown.includes(selected) && cam.zoom < 6)
    annotate(overlay, b, selected, scale, (p) => screenY(b, p), !!observer)
  if (observer && shown.includes(observer) && routeIndex != null)
    routeMap(overlay, observer, scale, (p) => screenY(b, p), routeIndex)
  // The reticle marks the last contact this soldier knows about, even after it moves away.
  if (
    !cinema &&
    !observer &&
    focus &&
    shown.includes(focus) &&
    !focus.down &&
    focus.memory &&
    focus.source &&
    floors.onFloor(focus.memory)
  ) {
    const memory = focus.memory
    overlay.save()
    overlay.translate(memory.x, screenY(b, memory, 0.6))
    overlay.scale(1 / scale, 1 / scale)
    overlay.globalAlpha = clamp(1 - (b.time - focus.memoryTime) * 0.11, 0.35, 0.9)
    overlay.strokeStyle = colors[1 - focus.side]
    overlay.lineWidth = 1.5
    overlay.setLineDash(focus.source === 'Sight' ? [11, 8] : [3, 4])
    overlay.beginPath()
    overlay.arc(0, 0, focus.source === 'Sight' ? 12 : 19, 0, 2 * Math.PI)
    overlay.stroke()
    overlay.restore()
  }
  for (const u of shown) {
    const x = u.x,
      y = screenY(b, u)
    const age = time - u.lastShot
    if (!detailedSmoke && age < 1.13 && !u.down) {
      const p = displayPose(b.terrain, u, poseTime).barrel(weapons[u.s.gun].length)
      const mx = x + size * (Math.cos(u.face) * p[0] - Math.sin(u.face) * p[1])
      const my = y + size * scaleY * (Math.sin(u.face) * p[0] + Math.cos(u.face) * p[1] - p[2])
      if (age < 0.1) flash(fx, mx, my, size * 0.61)
      fx.globalAlpha = (1 - age / 1.13) * 0.85
      for (let j = 0; j < 6; j++) {
        const drift = age * (0.21 + j * 0.095)
        puff(
          fx,
          mx + Math.cos(u.face) * drift,
          my + Math.sin(u.face) * drift * scaleY - age * (0.59 + j * 0.17),
          age * 0.38 + 0.09,
          b.environment?.wind ?? 'Calm',
          age,
        )
      }
      fx.globalAlpha = 1
    }
    if (cinema || signal != null || u.down || (observer && u.side !== observer.side && cam.zoom < 6))
      continue
    overlay.save()
    overlay.translate(x, y)
    overlay.scale(1 / scale, 1 / scale)
    overlay.translate(0, -markerRise(u))
    poly(overlay, '#141719', -7, -8, 7, -8, 0, 2)
    poly(overlay, colors[u.side], -5, -7, 5, -7, 0, 0)
    // Narrow displays already show the selected name in the floating card.
    if (u === focus && width <= 610) {
      overlay.restore()
      continue
    }
    const crowded = shown.some(
      (v) =>
        v !== u &&
        !v.down &&
        Math.abs(v.x - u.x) * scale < 73 &&
        Math.abs(screenY(b, v) - y) * scale < 26,
    )
    if (u.lift || u === focus || (!crowded && (scale > 23 || (shown.length <= 5 && width > 610)))) {
      const name = last(u.s).toUpperCase() + (u.lift ? (u.stair ? ' · STAIRS' : ' · 2F') : '')
      overlay.textAlign = 'center'
      overlay.font = '600 12px Terminal, monospace'
      const w = overlay.measureText(name).width
      overlay.fillStyle = '#11161bea'
      overlay.fillRect(-w / 2 - 6, -26, w + 12, 18)
      overlay.fillStyle = colors[u.side]
      overlay.fillText(name, 0, -13)
    }
    overlay.restore()
  }
  if (!cinema && (triageSide != null || b.crew.length) && !observer && !flight && !collapse) {
    for (const p of shown) {
      if (
        (p.side !== triageSide && p.convoyIndex == null) ||
        !p.down ||
        p.dead ||
        p.human.surrendered ||
        p.draggedBy?.drag?.linked
      )
        continue
      const bleeding = needsAid(p)
      const color = bleeding ? (urgency(p) === 'Immediate' ? '#ff8b7a' : '#ffcd69') : '#94e9d1'
      const title =
        (!p.side && b.priority === p.s.id ? '★ ' : '') +
        last(p.s).toUpperCase() +
        ' · ' +
        (bleeding ? '~' + Math.ceil(untreatedSeconds(p)) + 's' : 'STABLE')
      overlay.save()
      overlay.translate(p.x, screenY(b, p))
      overlay.scale(1 / scale, 1 / scale)
      overlay.font = '600 12px Terminal, monospace'
      const w = overlay.measureText(title).width + 16
      const y = Math.min(78, 18 + scale * 0.6)
      overlay.fillStyle = color
      overlay.fillRect(-0.7, 5, 1.4, y - 5)
      overlay.fillStyle = '#0b1414ed'
      overlay.fillRect(-w / 2, y, w, 22)
      overlay.fillStyle = color
      overlay.fillRect(-w / 2, y, w, 1.5)
      overlay.textAlign = 'center'
      overlay.fillText(title, 0, y + 15)
      overlay.restore()
    }
  }
  if (observer && signal != null)
    radioMap(overlay, b, scale, (p) => screenY(b, p), signal, cam, width, height)
  if (observer && plot != null)
    evidenceMap(overlay, observer, scale, (p) => screenY(b, p), plot, cam, width, height)
}

const flightY = (p: Position) => (p.y - p.z) * scaleY

export function coverCamera(d: CoverDamage): Camera {
  return {
    x: d.x + d.w / 2,
    y: (d.y + d.d / 2 - d.base - d.height / 2) * scaleY,
    zoom: Math.min(15, 66 / (d.w + 2), 32 / ((d.d + d.height) * scaleY + 1)),
  }
}

export function flightCamera(shot: Shot): Camera {
  const points = [...shot.path, shot.aim]
  const xs = points.map((p) => p.x),
    ys = points.map(flightY)
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys)
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    zoom: Math.max(1, Math.min(7, 80 / (right - left + 3), 30 / (bottom - top + 3))),
  }
}

// The map uses absolute elevation, just like the ordinary tracer layer.
// Keep the labels and reticle the same size at every camera zoom.
function flightMap(
  g: Ctx,
  { shot, seconds, layer, closeUp }: FlightReview,
  scale: number,
  cam: Camera,
  width: number,
  height: number,
) {
  const cursor = sampleFlight(shot, seconds, layer)
  const x = (p: Position) => (p.x - cam.x) * scale + width / 2
  const y = (p: Position) => (flightY(p) - cam.y) * scale + height / 2
  g.save()
  g.translate(cam.x, cam.y)
  g.scale(1 / scale, 1 / scale)
  g.translate(-width / 2, -height / 2)
  g.fillStyle = '#07101762'
  g.fillRect(0, 0, width, height)
  const damage = layer != null ? shot.contacts[layer].damage : undefined
  if (closeUp && damage) {
    const vertical = damage.d > damage.w
    const step = sectionWidth(damage)
    for (const [i, hp] of damage.health.entries()) {
      const pos = {
        x: damage.x + (vertical ? 0 : i * step),
        y: damage.y + (vertical ? i * step : 0),
        z: damage.base + (hp ? damage.height : 0),
      }
      const w = (vertical ? damage.w : step) * scale,
        d = (vertical ? step : damage.d) * scaleY * scale
      const px = x(pos) - (hp ? damage.height * 0.17 * scale : 0),
        py = y(pos)
      g.strokeStyle = hp ? '#94e0d4' : '#ffcf7a'
      g.lineWidth = i === damage.section ? 2 : 1
      if (!hp) {
        g.fillStyle = '#ffcd702b'
        g.fillRect(px, py, w, d)
        g.setLineDash([5, 4])
      }
      g.strokeRect(px, py, w, d)
      g.setLineDash([])
    }
    // Tie the elevated contact to its footprint even after the cover falls.
    const base = y({ ...cursor, z: damage.base })
    const px = x(cursor)
    g.setLineDash([3, 3])
    line(g, '#ffcf7a', 1.5, px, y(cursor), px, base)
    g.setLineDash([])
    oval(g, '#ffcf7a', px, base, 3.5, 2)
  }
  const start = shot.muzzle,
    aim = shot.aim
  g.setLineDash([5, 5])
  line(g, '#fbf8edcc', 1.5, x(start), y(start), x(aim), y(aim))
  g.setLineDash([])
  for (const [i, p] of shot.path.entries()) {
    if (!i) continue
    const a = shot.path[i - 1]
    line(g, '#14191cbf', 4.5, x(a), y(a), x(p), y(p))
    line(g, '#ffce7599', 2.5, x(a), y(a), x(p), y(p))
    if (a.seconds < seconds) {
      const end = p.seconds <= seconds ? p : cursor
      line(g, '#ffce75', 2.5, x(a), y(a), x(end), y(end))
    }
  }
  const ink = '#10191e',
    teal = '#82f2e2'
  function marker(p: Position, color: string, rad: number) {
    oval(g, ink, x(p), y(p), rad + 1.5, rad + 1.5)
    oval(g, color, x(p), y(p), rad, rad)
  }
  marker(start, '#ffce75', 4)
  g.strokeStyle = '#ffffff'
  g.lineWidth = 1.75
  g.beginPath()
  g.arc(x(aim), y(aim), 10, 0, Math.PI * 2)
  g.stroke()
  for (const sign of [-1, 1]) {
    line(g, '#ffffff', 1.6, x(aim) + 6 * sign, y(aim), x(aim) + 15 * sign, y(aim))
    line(g, '#ffffff', 1.6, x(aim), y(aim) + 6 * sign, x(aim), y(aim) + 15 * sign)
  }
  g.font = '600 11px Inter'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const labels: { x: number; y: number }[] = []
  for (const [i, c] of shot.contacts.entries()) {
    if (x(c) < 0 || x(c) > width || y(c) < 0 || y(c) > height) continue
    const selected = closeUp && i === layer
    const color = selected
      ? '#ffcf7a'
      : c.seconds <= seconds && (layer == null || i <= layer)
        ? teal
        : '#bfcbcb'
    const px = clamp(x(c), 14, width - 14)
    const sign = y(c) < (selected ? 45 : height / 2) ? 1 : -1
    let py = y(c) + 32 * sign
    while (labels.some((q) => Math.abs(q.x - px) < 24 && Math.abs(q.y - py) < 24)) py += 25 * sign
    labels.push({ x: px, y: py })
    line(g, color, 1.3, x(c), y(c), px, py)
    marker(c, color, 3.6)
    oval(g, color, px, py, 10.5, 10.5)
    oval(g, ink, px, py, 9.25, 9.25)
    g.fillStyle = color
    g.fillText(String(i + 1), px, py)
  }
  marker(cursor, '#fff9c6', 4.5)
  g.restore()
}
