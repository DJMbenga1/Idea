import { useRef, useEffect } from 'react'
import { arena, objective, radius, type Box, type Point } from './arena'
import { last, random, type Plan } from './model'
import { type Battle, type Unit } from './sim'
import { clamp } from './model'

type Ctx = CanvasRenderingContext2D
const scaleY = 5 / 7
const earth = new Image()
earth.src = '/art/terrain.webp'
const scenery = new Image()
scenery.src = '/art/scenery.webp'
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
    y = b.y * scaleY,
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
  if (b.kind === 'house') {
    const shed = map === 1 || b.w < 9
    g.fillStyle = '#211b113b'
    g.fillRect(-0.25, d - 0.47, w + 0.52, 0.7)
    if (scenery.naturalWidth)
      g.drawImage(scenery, shed ? 623 : 2, 40, 620, 563, -0.48, -h - 0.55, w + 0.96, d + h + 0.78)
    g.restore()
    return
  }
  const wood = b.kind === 'wood'
  poly(g, wood ? '#674322' : '#6d6654', 0, 0, -k, -h, -k, d - h, 0, d)
  poly(g, wood ? '#805b35' : '#86806d', 0, d, w, d, w - k, d - h, -k, d - h)
  g.translate(-k, -h)
  g.fillStyle = wood ? '#a67a43' : '#aaa691'
  g.fillRect(0, 0, w, d)
  const step = wood ? 0.38 : 0.53
  for (let i = 0; i < w; i += step)
    for (let j = 0; j < d; j += step) {
      g.fillStyle = rand() > 0.5 ? '#241c1255' : '#f7e4bc40'
      g.fillRect(i, j, Math.min(step, w - i), Math.min(step, d - j))
    }
  for (let i = 0; i < w; i += wood ? 0.4 : 1) line(g, '#160f0a77', 0.045, i, 0, i, d)
  for (let j = 0; j < d; j += 1) line(g, '#160f0a77', 0.045, 0, j, w, j)
  if (wood) {
    line(g, '#5a442a', 0.19, 0, 0, w, d)
    line(g, '#d1a76b', 0.13, 0, 0, w, d)
    g.strokeStyle = '#5e452c'
    g.lineWidth = 0.15
    g.strokeRect(0.06, 0.06, w - 0.12, d - 0.12)
  }
  g.restore()
}
let cache: { map: number; canvas: HTMLCanvasElement } | undefined
function landscape(map: number) {
  if (cache?.map === map) return cache.canvas
  const canvas = document.createElement('canvas')
  canvas.width = 2400
  canvas.height = 1200
  const g = canvas.getContext('2d')!
  const rand = random(913 + map),
    boxes = arena(map)
  g.scale(24, 24)
  g.filter = [
    'saturate(73%) brightness(88%)',
    'saturate(52%) brightness(82%)',
    'saturate(45%) brightness(93%)',
  ][map]
  if (earth.naturalWidth) g.drawImage(earth, 0, 0, 100, 50)
  g.filter = 'none'
  for (let i = 0; i < 800; i++) {
    const x = rand() * 100,
      y = rand() * 50
    if (Math.abs(y - 25) < 3 || Math.abs(x - 50) < 2) continue
    const w = rand() * 0.24
    oval(g, '#20171042', x - 0.16, y - 0.05, w * 1.5, w * 0.75)
    oval(g, '#ac9e7a', x, y, w, w * 0.76)
  }
  for (let i = 0; i < 340; i++) {
    const x = rand() * 100,
      y = rand() * 50
    if (x > 4 && x < 96 && y > 5 && y < 47) continue
    tree(g, x, y, 1 + rand() * 2, rand)
  }
  for (const b of boxes) {
    const { x, w } = b,
      y = b.y * scaleY,
      d = b.d * scaleY,
      h = b.h
    const shadow = '#211b0e77'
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
        0.06 + rand() * 0.24,
        0.05 + rand() * 0.15,
      )
    }
  }
  for (const b of boxes.sort((a, b) => a.y + a.d - b.y - b.d)) structure(g, b, rand, map)
  for (let i = 0; i < 44000; i++)
    oval(g, i % 2 ? '#3e291123' : '#ffd79320', rand() * 100, rand() * 50, 0.04 + rand() * 0.095, 0.031)
  const vignette = g.createRadialGradient(50, 25, 18, 50, 25, 56)
  vignette.addColorStop(0, '#110d0b00')
  vignette.addColorStop(1, '#0d1213aa')
  g.fillStyle = vignette
  g.fillRect(0, 0, 100, 50)
  if (earth.naturalWidth && scenery.naturalWidth) cache = { map, canvas }
  return canvas
}
function ground(g: Ctx, map: number, progress: number[], center: Point) {
  g.drawImage(landscape(map), 0, 0, 100, 50)
  g.save()
  g.translate(center.x, center.y * scaleY)
  g.scale(1, scaleY)
  g.strokeStyle = '#fff5c8dd'
  g.lineWidth = 0.16
  g.setLineDash([0.75, 0.54])
  oval(g, '#f1d38a1f', 0, 0, radius, radius)
  g.stroke()
  g.setLineDash([])
  for (let i = 0; i < 2; i++) {
    g.strokeStyle = colors[i]
    g.lineWidth = 0.42
    g.beginPath()
    g.arc(0, 0, radius, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * progress[i]) / 12)
    g.stroke()
  }
  g.restore()
  g.save()
  g.translate(center.x, 25)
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
  g.fillText('A', 0, 0.5)
  g.restore()
}
export function Preview({ plan }: { plan: Plan }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const g = ref.current!.getContext('2d')!
    function paint() {
      g.setTransform(10, 0, 0, 10, 0, 0)
      ground(g, plan.mission.map, [0, 0], objective(plan.mission.defend))
      const y = 25 + (plan.route === 'North' ? -8 : plan.route === 'South' ? 8 : 0)
      g.setLineDash([1, 1])
      line(g, colors[0], 0.42, 7, y, objective(plan.mission.defend).x - 2, 25)
      g.setLineDash([])
      for (let i = 0; i < 2; i++) {
        const x = i ? 93 : 7,
          cy = i ? 25 : y
        oval(g, '#14191c', x, cy, 3.6, 3.6)
        g.strokeStyle = colors[i]
        g.lineWidth = 0.45
        g.stroke()
        g.fillStyle = colors[i]
        g.textAlign = 'center'
        g.font = 'bold 3.4px Inter'
        g.fillText(String(i ? plan.mission.count : plan.team.length - plan.reserve), x, cy + 1.2)
      }
    }
    let mounted = true
    Promise.allSettled([earth.decode(), scenery.decode()]).then(() => {
      if (mounted) paint()
    })
    return () => {
      mounted = false
    }
  }, [plan])
  return (
    <canvas
      style={{ width: '100%', height: '100%' }}
      width={1000}
      height={500}
      ref={ref}
      aria-label="Approach to junction A"
    />
  )
}
function miniature(g: Ctx, u: Unit, time: number) {
  const stride = u.moving ? Math.sin(u.movingTime * 13) * 0.34 : 0
  const cos = Math.cos(u.face),
    sin = Math.sin(u.face)
  const c = u.side ? '#69513f' : '#4d5437',
    light = u.side ? '#a07e65' : '#969861'
  g.save()
  g.translate(u.x, u.y * scaleY)
  g.scale(1.58, 1.58)
  oval(g, '#20190988', -0.47, -0.23, 0.99, 0.31)
  if (u.down) {
    g.rotate(u.face)
    line(g, '#27251b', 0.44, -0.84, 0, 0.69, 0)
    line(g, c, 0.49, -0.4, 0, 0.53, 0)
    oval(g, c, 0.78, 0, 0.26, 0.22)
    line(g, '#181810', 0.1, -0.4, 0.46, 0.85, 0.29)
    g.restore()
    return
  }
  const h = u.crouch ? 0.72 : 1.21
  // Orthographic limbs in forward, sideways and up coordinates.
  function pos(f: number, s: number, z: number) {
    return { x: cos * f - sin * s - z * 0.08, y: (sin * f + cos * s - z) * scaleY }
  }
  function limb(a: Point, b: Point, w: number, col: string) {
    line(g, '#1d211b', w + 0.067, a.x, a.y, b.x, b.y)
    line(g, col, w, a.x, a.y, b.x, b.y)
  }
  const hip = pos(0, 0, h * 0.51),
    head = pos(0.16, 0, h + 0.33)
  for (const j of [-1, 1]) {
    const foot = pos(j * stride - 0.09, j * 0.22, 0),
      knee = pos(0.1 + j * stride * 0.5 + (u.crouch ? 0.21 : 0), j * 0.19, 0.37)
    limb(foot, knee, 0.18, '#363528')
    limb(knee, hip, 0.21, c)
  }
  limb(hip, pos(0.06, 0, h), 0.52, c)
  limb(pos(-0.28, 0, h * 0.77), pos(-0.24, 0, h * 1.11), 0.39, '#393b2c')
  for (const j of [-1, 1]) {
    const shoulder = pos(0.05, j * 0.32, h),
      elbow = pos(0.17, j * 0.4, h * 0.74)
    limb(shoulder, elbow, 0.22, light)
    limb(elbow, pos(j === 1 ? 0.37 : 0.72, 0.08, h), 0.15, c)
  }
  const tip = pos(1.27, 0.12, h + 0.07)
  limb(pos(0.08, 0.12, h), tip, 0.058, '#1c1c15')
  limb(pos(0.17, 0.12, h), pos(0.8, 0.12, h + 0.04), 0.115, '#2e2c28')
  oval(g, '#29291d', head.x, head.y, 0.32, 0.296)
  oval(g, c, head.x + 0.02, head.y - 0.05, 0.285, 0.246)
  oval(g, light, head.x + 0.082, head.y - 0.12, 0.15, 0.092)
  if (time - u.lastShot < 0.095) {
    oval(g, '#ffc054aa', tip.x, tip.y, 0.51, 0.42)
    oval(g, '#fffde2', tip.x, tip.y, 0.2, 0.2)
  }
  g.restore()
}
export type Camera = { x: number; y: number; zoom: number }
export function draw(canvas: HTMLCanvasElement, b: Battle, cam: Camera, focus?: Unit) {
  const g = canvas.getContext('2d')!
  const width = canvas.clientWidth,
    height = canvas.clientHeight,
    dpr = Math.min(window.devicePixelRatio, 2)
  if (!width || !height) return
  if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
    canvas.width = Math.floor(width * dpr)
    canvas.height = Math.floor(height * dpr)
  }
  const scale = Math.min(width / 100, height / 50) * cam.zoom
  if (focus) {
    cam.x = focus.x
    cam.y = focus.y * scaleY
  }
  cam.x = width > scale * 100 ? 50 : clamp(cam.x, width / scale / 2, 100 - width / scale / 2)
  cam.y = height > scale * 50 ? 25 : clamp(cam.y, height / scale / 2, 50 - height / scale / 2)
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, width, height)
  g.translate(width / 2, height / 2)
  g.scale(scale, scale)
  g.translate(-cam.x, -cam.y)
  if (!scenery.complete || !earth.complete) return
  g.lineCap = 'round'
  ground(g, b.plan.mission.map, b.progress, b.center)
  const shown = b.units.filter((u) => !u.reserve).sort((a, c) => a.y - c.y)
  for (const u of shown) {
    const { x } = u,
      y = u.y * scaleY
    if (!u.down) {
      const c = colors[u.side]
      oval(g, c + '2a', x, y, 1.54, 1.01)
      g.strokeStyle = c
      g.lineWidth = 0.13
      g.stroke()
    }
    miniature(g, u, b.time)
  }
  for (const t of b.traces) {
    const age = b.time - t.when
    if (age < 0.14) {
      g.globalAlpha = (1 - age / 0.14) * 0.92
      line(
        g,
        t.side ? '#ff8751' : '#fff49b',
        0.085,
        t.a.x,
        (t.a.y - t.z) * scaleY,
        t.b.x,
        (t.b.y - t.end) * scaleY,
      )
      g.globalAlpha = 1
    }
    if (t.impact) {
      g.globalAlpha = Math.max(0, 0.76 - age * 1.6)
      oval(g, '#ebd2a3', t.b.x, (t.b.y - t.end) * scaleY - age * 1.9, 0.14 + age * 1.48, 0.12 + age)
      g.globalAlpha = 1
    }
  }
  for (const u of shown) {
    g.save()
    g.translate(u.x, u.y * scaleY)
    g.scale(1 / scale, 1 / scale)
    if (u.down) {
      g.fillStyle = '#18181ecc'
      g.fillRect(-6, -6, 12, 12)
      line(g, colors[u.side], 1.7, -3, 0, 3, 0)
      line(g, colors[u.side], 1.7, 0, -3, 0, 3)
    } else {
      g.translate(0, -2.5 * scale)
      poly(g, '#211f18', -7, -8, 7, -8, 0, 2)
      poly(g, colors[u.side], -5, -7, 5, -7, 0, 0)
      const overlap = shown.some(
        (v) =>
          v !== u &&
          !v.down &&
          !v.side &&
          Math.abs(v.x - u.x) * scale < 62 &&
          Math.abs(v.y - u.y) * scaleY * scale < 24,
      )
      const pair = overlap && b.plan.team.length === 2
      if (pair) {
        const offset = u === b.units[0] ? -30 : 30
        line(g, '#ffcb5abb', 1, 0, -9, offset, -17)
        g.translate(offset, 0)
      }
      if (
        (!u.side && (!overlap || pair) && scale > 6 && (b.plan.team.length < 5 || cam.zoom >= 1.7)) ||
        focus === u
      ) {
        const name = last(u.s)
        g.textAlign = 'center'
        g.font = '600 11px Inter'
        const w = g.measureText(name).width
        g.fillStyle = '#11161bec'
        g.fillRect(-w / 2 - 6, -26, w + 12, 18)
        g.fillStyle = colors[u.side]
        g.fillText(name, 0, -13)
      }
    }
    g.restore()
  }
}
