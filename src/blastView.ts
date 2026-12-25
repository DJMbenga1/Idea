import { inside } from './arena'
import { clamp, random } from './model'
import { gasLife, gasRadius, smokeLife, type BlastMark, type GrenadeKind } from './ordnance'
import type { Battle } from './sim'
import { winds } from './weather'

type Ctx = CanvasRenderingContext2D
type Project = (x: number, y: number, z: number) => { x: number; y: number }

const scaleY = 5 / 7
const blastLife = 5.4
// Breach charges already flash and drop rubble. Only a grenade burst is drawn here.
const grenadeMark = 6
const burst = (blast: BlastMark) =>
  blast.kind === 'concussion' || (!blast.kind && blast.radius >= grenadeMark)

// The monitor buffer is about 352 pixels wide. A mark thinner than one
// of those pixels disappears when the camera pulls back to the map.
function pixel(g: Ctx, world: number) {
  return Math.max(world, 1 / Math.max(1, g.getTransform().a))
}

function line(g: Ctx, color: string, width: number, x: number, y: number, xx: number, yy: number) {
  g.beginPath()
  g.strokeStyle = color
  g.lineWidth = width
  g.moveTo(x, y)
  g.lineTo(xx, yy)
  g.stroke()
}

function seedOf(x: number, y: number, salt: number) {
  return Math.round(x * 40) * 17 + Math.round(y * 40) * 31 + Math.round(salt * 20)
}

function roll(seed: number, i: number) {
  return random(seed + i * 97)
}

let smoke: Ctx | undefined
function smokeLayer(g: Ctx) {
  smoke ??= document.createElement('canvas').getContext('2d')!
  const canvas = smoke.canvas
  if (canvas.width !== g.canvas.width || canvas.height !== g.canvas.height) {
    canvas.width = g.canvas.width
    canvas.height = g.canvas.height
  }
  smoke.resetTransform()
  smoke.clearRect(0, 0, canvas.width, canvas.height)
  smoke.setTransform(g.getTransform())
  smoke.globalAlpha = 1
  smoke.globalCompositeOperation = 'source-over'
  return smoke
}

function laySmoke(g: Ctx, layer: Ctx) {
  g.save()
  g.resetTransform()
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.drawImage(layer.canvas, 0, 0)
  g.restore()
}

function fireSeat(b: Battle, x: number, y: number) {
  let top = 0.04
  for (const box of b.boxes) {
    if (box.upper || (box.kind !== 'wood' && box.kind !== 'house')) continue
    if (!inside(box, { x, y }, -0.15)) continue
    top = Math.max(top, (box.base ?? 0) + box.h)
  }
  return top
}

// Same clustered divot a rifle strike leaves in the pavement.
function markDivot(g: Ctx, x: number, y: number, angle: number) {
  g.save()
  g.translate(x, y)
  g.scale(1, scaleY)
  g.rotate(angle)
  for (const [dx, dy, r, color] of [
    [0, 0, 0.099, '#2d1f146b'],
    [0.01, 0.012, 0.064, '#bc9869b8'],
    [0, 0, 0.053, '#211913'],
  ] as const) {
    g.fillStyle = color
    g.beginPath()
    g.ellipse(dx, dy, r * 1.2, r * 0.72, 0, 0, Math.PI * 2)
    g.fill()
  }
  for (let i = 0; i < 12; i++) {
    const rng = roll(seedOf(x, y, angle + i), i)
    const r = 0.004 + rng() * 0.017
    g.fillStyle = i % 2 ? '#28190ec0' : '#e2c28c8b'
    g.fillRect(rng() * 0.29 - 0.07, (rng() - 0.5) * 0.28, r * 1.5, r)
  }
  g.restore()
}

function chip(
  g: Ctx,
  x: number,
  y: number,
  yaw: number,
  length: number,
  width: number,
  color: string,
  shadow: boolean,
) {
  if (shadow) {
    g.fillStyle = '#1e160c50'
    g.beginPath()
    g.ellipse(x - 0.04, y + 0.05, length * 0.7, width * 0.45, 0, 0, Math.PI * 2)
    g.fill()
  }
  g.save()
  g.translate(x, y)
  g.rotate(yaw)
  g.fillStyle = color
  g.fillRect(-length * 0.5, -width * 0.5, length, width)
  g.restore()
}

export function drawOrdnanceGround(g: Ctx, b: Battle, time: number, project: Project) {
  if (b.revision < 56) return
  g.save()
  g.lineCap = 'butt'
  for (const blast of b.ordnance.blasts) {
    if (!burst(blast)) continue
    const age = time - blast.time
    if (age < 0 || age > blastLife) continue
    const fade = clamp(1 - age / blastLife, 0.88, 1)
    const born = clamp(age / 0.05, 0, 1)
    const previous = g.globalAlpha
    const seed = seedOf(blast.x, blast.y, 2)
    const stroke = pixel(g, 0.1)

    g.globalAlpha = previous * born * fade
    const ground = project(blast.x, blast.y, 0.02)

    // The seat is a knot of the same clustered divots a rifle strike leaves, packed tighter.
    markDivot(g, ground.x, ground.y, 0.4)
    const divot = roll(seed, 5)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + divot() * 0.4
      const d = 0.18 + divot() * 1.55
      const p = project(blast.x + Math.cos(a) * d, blast.y + Math.sin(a) * d, 0.03)
      markDivot(g, p.x, p.y, a)
    }

    // Broken pavement stays as separate chips. Dark pits and pale concrete
    // edges keep the scar readable on gray stone and on a bloodied seat.
    const scorch = roll(seed, 3)
    const chipSize = speck(g, 0.13)
    for (let i = 0; i < 46; i++) {
      const a = scorch() * Math.PI * 2
      const d = 0.22 + scorch() ** 0.7 * 1.85
      const p = project(blast.x + Math.cos(a) * d, blast.y + Math.sin(a) * d, 0.03)
      g.fillStyle =
        i % 5 === 0
          ? '#1a120c'
          : i % 4 === 0
            ? '#c4b496'
            : i % 3 === 0
              ? '#3a2618'
              : i % 2
                ? '#705339'
                : '#93907b'
      const s = chipSize * (0.85 + scorch() * 0.55)
      g.fillRect(p.x, p.y, s * (1.05 + scorch() * 0.4), s * (0.7 + scorch() * 0.35))
    }

    // Rubble strokes match a breached wall: dark cut, then a lit edge.
    const crack = roll(seed, 8)
    for (let i = 0; i < 16; i++) {
      const a = crack() * Math.PI * 2
      const d = crack() ** 0.62 * 1.85
      const p = project(blast.x + Math.cos(a) * d, blast.y + Math.sin(a) * d, 0.03)
      const reach = stroke * (2.6 + crack() * 2.8)
      line(g, '#281f17aa', stroke * 1.2, p.x - reach, p.y + stroke * 0.5, p.x + reach * 0.9, p.y)
      line(
        g,
        i % 2 ? '#95653e' : '#93907b',
        stroke,
        p.x - reach * 0.75,
        p.y,
        p.x + reach * (0.4 + crack() * 0.5),
        p.y + stroke * (crack() - 0.35),
      )
    }

    const grit = roll(seed, 4)
    for (let i = 0; i < 22; i++) {
      const a = grit() * Math.PI * 2
      const d = 0.4 + grit() ** 0.7 * 1.9
      const p = project(blast.x + Math.cos(a) * d, blast.y + Math.sin(a) * d, 0.03)
      const s = chipSize * (0.7 + grit() * 0.45)
      g.fillStyle = i % 3 === 0 ? '#b0a48a' : i % 2 ? '#493b2a' : '#c4b496'
      g.fillRect(p.x, p.y, s * 1.2, s)
    }
    g.globalAlpha = previous
  }
  for (const fire of b.ordnance.fires) {
    if (fire.until <= time) continue
    const heatLeft = clamp(fire.fuel / 3.2, 0.28, 1)
    const ground = project(fire.x, fire.y, 0.03)
    const rand = roll(seedOf(fire.x, fire.y, 6), 2)
    const ember = pixel(g, 0.09)
    g.globalAlpha = 0.7 * heatLeft
    for (let i = 0; i < 10; i++) {
      const a = rand() * Math.PI * 2
      const d = rand() * 0.42
      g.fillStyle = i % 2 ? '#1a100ccc' : '#3a2418b0'
      g.fillRect(ground.x + Math.cos(a) * d, ground.y + Math.sin(a) * d * scaleY, ember * 1.4, ember)
    }
    g.globalAlpha = 1
  }
  g.restore()
}

function paintSmokeScreen(
  layer: Ctx,
  b: Battle,
  time: number,
  project: Project,
  wind: keyof typeof winds,
) {
  for (const cloud of b.ordnance.smoke) {
    if (cloud.until <= time) continue
    const born = Math.max(0, smokeLife - (cloud.until - time))
    const fade = clamp((cloud.until - time) / 3.2, 0, 1) * clamp(born / 0.55, 0.25, 1)
    const spread = clamp(born / 1.6, 0.32, 1)
    const seed = seedOf(cloud.x, cloud.y, 4)
    // A screen is a bank of the same gray cells the field already uses for smoke.
    for (let i = 0; i < 22; i++) {
      const rand = roll(seed, i)
      const angle = rand() * Math.PI * 2
      const reach = cloud.radius * spread * (0.08 + rand() * 0.72)
      const rise = 0.7 + rand() * 1.3 + Math.min(born, 7) * 0.04
      const driftX = cloud.x + Math.cos(angle) * reach + winds[wind].x * Math.min(born, 9) * 0.34
      const driftY = cloud.y + Math.sin(angle) * reach * 0.9 + winds[wind].y * Math.min(born, 9) * 0.34
      const p = project(driftX, driftY, rise)
      const tone = i % 3 === 0 ? '#9c9e91' : i % 2 ? '#a7a99f' : '#c8c9bc'
      const edge = 1 - reach / Math.max(0.4, cloud.radius * spread)
      const cell = Math.max(0.16, 1.7 / Math.max(1, layer.getTransform().a))
      layer.globalAlpha = fade * (0.34 + 0.2 * clamp(edge, 0, 1))
      layer.fillStyle = tone
      layer.fillRect(p.x, p.y, cell * (1.1 + rand() * 0.6), cell * (0.8 + rand() * 0.4))
      layer.globalAlpha = 1
    }
  }
}

// Thinner than smoke, low to the ground, and a sick yellow. The ground inside
// stays visible, because so do the people in it.
function paintGas(g: Ctx, b: Battle, time: number, project: Project, wind: keyof typeof winds) {
  for (const cloud of b.ordnance.gas) {
    if (cloud.until <= time) continue
    const born = Math.max(0, gasLife - (cloud.until - time))
    const fade = clamp((cloud.until - time) / 4, 0, 1)
    const reach = gasRadius(cloud, time)
    const seed = seedOf(cloud.x, cloud.y, 11)
    const cell = Math.max(0.3, pixel(g, 0.36))
    const driftX = winds[wind].x * Math.min(born, 6) * 0.1
    const driftY = winds[wind].y * Math.min(born, 6) * 0.1
    // An even tint shows how far it reaches, whatever the zoom.
    g.beginPath()
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2
      const wide = reach * (0.94 + 0.06 * Math.sin(i * 2.4 + time * 0.5))
      const p = project(cloud.x + Math.cos(angle) * wide, cloud.y + Math.sin(angle) * wide, 0.1)
      if (i) g.lineTo(p.x, p.y)
      else g.moveTo(p.x, p.y)
    }
    g.globalAlpha = fade * 0.24
    g.fillStyle = '#cfc56f'
    g.fill()
    for (let i = 0; i < 150; i++) {
      const rand = roll(seed, i)
      const angle = rand() * Math.PI * 2 + Math.sin(time * 0.4 + i) * 0.12
      const d = reach * Math.sqrt(rand())
      const p = project(
        cloud.x + Math.cos(angle) * d + driftX,
        cloud.y + Math.sin(angle) * d + driftY,
        0.15 + rand() * 0.9 + 0.12 * Math.sin(time * 0.9 + i),
      )
      g.globalAlpha = fade * (0.34 + 0.2 * (1 - d / Math.max(0.5, reach)))
      g.fillStyle = i % 3 === 0 ? '#d8cf8a' : i % 2 ? '#b9b06a' : '#c9c49c'
      g.fillRect(p.x, p.y, cell * (1.4 + rand() * 1.2), cell * (0.8 + rand() * 0.6))
    }
    g.globalAlpha = 1
  }
}

// A white star for a few frames and a small puff. No crater.
function drawFlash(g: Ctx, b: Battle, time: number, project: Project) {
  for (const blast of b.ordnance.blasts) {
    const age = time - blast.time
    if (blast.kind !== 'stun' || age < 0 || age > 2.2) continue
    const seed = seedOf(blast.x, blast.y, 13)
    if (age < 0.28) {
      const heat = 1 - age / 0.28
      const seat = project(blast.x, blast.y, 0.4)
      g.globalAlpha = heat
      for (let i = 0; i < 18; i++) {
        const rand = roll(seed, i)
        const angle = (i / 18) * Math.PI * 2 + rand() * 0.2
        const length = (1.1 + rand() * 1.7) * (0.6 + age * 3)
        const tip = project(blast.x + Math.cos(angle) * length, blast.y + Math.sin(angle) * length, 0.5)
        line(g, i % 3 ? '#ffffff' : '#fff4c4', pixel(g, 0.12), seat.x, seat.y, tip.x, tip.y)
      }
      const w = pixel(g, 0.9) * (0.6 + heat * 0.6)
      g.fillStyle = '#ffffff'
      g.fillRect(seat.x - w / 2, seat.y - w / 2, w, w)
    }
    for (let i = 0; i < 16; i++) {
      const rand = roll(seed, 40 + i)
      const angle = rand() * Math.PI * 2
      const d = (0.2 + rand() * 0.9) * Math.min(1, 0.4 + age)
      const p = project(
        blast.x + Math.cos(angle) * d,
        blast.y + Math.sin(angle) * d,
        0.3 + age * 0.5 + rand() * 0.4,
      )
      const w = pixel(g, 0.17)
      g.globalAlpha = 0.6 * clamp(1 - age / 2.2, 0, 1)
      g.fillStyle = i % 2 ? '#d9dace' : '#b7b9ae'
      g.fillRect(p.x, p.y, w * 1.4, w)
    }
    g.globalAlpha = 1
  }
}

function paintFireSmoke(g: Ctx, b: Battle, time: number, project: Project, wind: keyof typeof winds) {
  for (const fire of b.ordnance.fires) {
    if (fire.until <= time) continue
    const heatLeft = clamp(fire.fuel / 3.2, 0.3, 1)
    const seat = fireSeat(b, fire.x, fire.y)
    for (let i = 0; i < 7; i++) {
      const climb = (time * 0.38 + i * 0.41) % 2.2
      const p = project(
        fire.x + 0.08 * Math.sin(time * 1.3 + i) + winds[wind].x * climb * 0.3,
        fire.y + 0.06 * Math.cos(time * 1.05 + i) + winds[wind].y * climb * 0.3,
        seat + 0.55 + climb * 0.8,
      )
      const tone = i % 2 ? '#6d6f66' : '#8a8c82'
      const w = pixel(g, 0.16 + climb * 0.05)
      g.globalAlpha = (0.55 - climb * 0.12) * heatLeft
      g.fillStyle = tone
      g.fillRect(p.x, p.y, w * 1.2, w)
      g.globalAlpha = 1
    }
  }
}

function drawFire(g: Ctx, b: Battle, time: number, project: Project, wind: keyof typeof winds) {
  for (const fire of b.ordnance.fires) {
    if (fire.until <= time) continue
    const heatLeft = clamp(fire.fuel / 3.2, 0.34, 1)
    const seat = fireSeat(b, fire.x, fire.y)
    const seed = seedOf(fire.x, fire.y, 8)
    const lid = project(fire.x, fire.y, seat + 0.02)
    const ember = pixel(g, 0.1)

    const charRand = roll(seed, 3)
    g.globalAlpha = 0.88 * heatLeft
    for (let i = 0; i < 12; i++) {
      const a = charRand() * Math.PI * 2
      const d = charRand() * 0.46
      g.fillStyle = i % 2 ? '#1a100ce0' : '#3a2418b0'
      g.fillRect(lid.x + Math.cos(a) * d, lid.y + Math.sin(a) * d * scaleY, ember * 1.6, ember)
    }

    // Flame is the same rectangular tongue the field already lights on a burning lid.
    for (let tongue = 0; tongue < 7; tongue++) {
      const rand = roll(seed, 12 + tongue)
      const sway = Math.sin(time * (8.4 + tongue * 0.5) + tongue)
      const lean = (rand() - 0.5) * 0.28
      const tall = (1.15 + rand() * 0.7) * heatLeft
      const baseX = fire.x + (rand() - 0.5) * 0.4
      const baseY = fire.y + (rand() - 0.5) * 0.24
      for (let step = 0; step < 6; step++) {
        const u = step / 5
        const flicker = 0.55 + 0.45 * Math.sin(time * 14 + tongue * 2.1 + step)
        const p = project(
          baseX + lean * u + sway * 0.05 * u + winds[wind].x * 0.05 * u,
          baseY + sway * 0.04 * u,
          seat + 0.05 + tall * u,
        )
        g.globalAlpha = heatLeft * flicker * (1 - u * 0.12)
        g.fillStyle = u < 0.3 ? '#ea6010' : u < 0.62 ? '#ffb937' : step % 2 ? '#ffdc87' : '#fff4c4'
        const w = pixel(g, (0.2 - u * 0.06) * heatLeft)
        g.fillRect(p.x - w * 0.5, p.y - w * 0.7, w, w * (1.7 - u * 0.35))
      }
    }
    g.globalAlpha = 1

    for (let i = 0; i < 7; i++) {
      const t = (time * 1.6 + i / 7) % 1
      const p = project(
        fire.x + 0.16 * Math.sin(37 * i + fire.y) + winds[wind].x * t * 0.28,
        fire.y + 0.1 * Math.cos(29 * i),
        seat + 0.2 + t * 0.9 * heatLeft,
      )
      g.globalAlpha = (1 - t) * heatLeft
      g.fillStyle = i % 2 ? '#fff4c4' : '#ffb056'
      g.fillRect(p.x, p.y, ember, ember * 1.4)
    }
    g.globalAlpha = 1
  }
}

function fleck(g: Ctx, x: number, y: number, w: number, h: number, color: string, alpha: number) {
  const previous = g.globalAlpha
  g.globalAlpha = previous * alpha
  g.fillStyle = color
  g.fillRect(x, y, w, h)
  g.globalAlpha = previous
}

// Keep a fleck at least two monitor pixels so the burst survives the field pull-back.
function speck(g: Ctx, world: number) {
  return Math.max(pixel(g, world), 2.05 / Math.max(1, g.getTransform().a))
}

function drawBlast(g: Ctx, b: Battle, time: number, project: Project, wind: keyof typeof winds) {
  for (const blast of b.ordnance.blasts) {
    if (!burst(blast)) continue
    const raw = time - blast.time
    // Playback can sit a fraction under the detonation tick. Still draw that frame.
    if (raw < -1 / 40 || raw > 3.5) continue
    const age = Math.max(0, raw)
    const seed = seedOf(blast.x, blast.y, blast.time)
    // A seek can land on the detonation tick. Give the first chips a little travel.
    const shot = Math.max(age, 0.045)
    const drift = winds[wind]
    const previous = g.globalAlpha
    const scale = Math.max(1, g.getTransform().a)
    // Tracers already keep a readable stroke on the field monitor. Fragments do the same.
    // Keep fragment strokes near a rifle spark. A long cream tail fills the seat into a plate.
    const sparkWidth = Math.max(0.028, 1.05 / scale)
    const shardWidth = Math.max(0.022, 0.9 / scale)
    const sparkTail = Math.max(0.34, 3.2 / scale)
    const shardTail = Math.max(0.22, 2.2 / scale)

    // Gray cells climb off the seat the same way a burning lid sheds smoke.
    // Keep them as separate chips so the column never fills into a disc.
    if (age > 0.08 && age < 3.6) {
      const climb = age - 0.08
      const fade = clamp(1 - climb / 3.4, 0.28, 1)
      const smokeRand = roll(seed, 26)
      const cell = speck(g, 0.16)
      for (let i = 0; i < 42; i++) {
        const a = smokeRand() * Math.PI * 2
        const lane = smokeRand()
        const spread = 0.08 + lane * (0.22 + climb * 0.28)
        const rise = 0.4 + (i % 11) * 0.32 + climb * (1.55 + smokeRand() * 0.7)
        const p = project(
          blast.x + Math.cos(a) * spread + drift.x * climb * 0.46,
          blast.y + Math.sin(a) * spread * 0.86 + drift.y * climb * 0.46,
          rise,
        )
        const tone = i % 5 === 0 ? '#f2f2e8' : i % 3 === 0 ? '#c5c6bb' : i % 2 ? '#5a5c55' : '#2c2e2a'
        fleck(
          g,
          p.x,
          p.y,
          cell * (0.9 + smokeRand() * 0.4),
          cell * (0.75 + smokeRand() * 0.3),
          tone,
          fade * (0.78 + lane * 0.18),
        )
      }
      g.globalAlpha = previous
    }

    // Kicked pavement is the same grit a ground strike throws, flung out and then dropped.
    if (age > 0.12 && age < 1.85) {
      const fade = clamp(1 - age / 1.85, 0.22, 1)
      const plume = roll(seed, 18)
      const grit = speck(g, 0.14)
      for (let i = 0; i < 96; i++) {
        const a = plume() * Math.PI * 2
        const speed = 6.2 + plume() * 9.4
        const flung = 0.28 + Math.min(shot, 0.95) * speed
        // Pavement leaves the seat as separate chips. A pale cluster on the first frames reads as a painted disc.
        if (flung < 1.35 || flung > blast.radius * 0.88) continue
        const climb = 0.1 + Math.min(shot, 0.62) * (0.7 + plume() * 1.35)
        const fall = Math.max(0, shot - 0.38) * (1.35 + plume() * 0.9)
        const rise = Math.max(0.03, climb - fall)
        const p = project(
          blast.x + Math.cos(a) * flung + drift.x * age * 0.28,
          blast.y + Math.sin(a) * flung * 0.92 + drift.y * age * 0.28,
          rise,
        )
        const s = grit * (0.75 + plume() * 0.5)
        const tone =
          i % 5 === 0
            ? '#c4b496'
            : i % 4 === 0
              ? '#8d7a60'
              : i % 3 === 0
                ? '#705339'
                : i % 2
                  ? '#3a2c20'
                  : '#1c1510'
        fleck(g, p.x, p.y, s * 1.25, s * 0.9, tone, fade * (0.88 + plume() * 0.12))
      }
      g.globalAlpha = previous
    }

    // Hot seat is the rectangular flame tongue a burning lid already uses, kicked outward.
    if (age < 0.36) {
      const heat = 1 - age / 0.36
      for (let tongue = 0; tongue < 14; tongue++) {
        const rand = roll(seed, 30 + tongue)
        const ang = (tongue / 14) * Math.PI * 2 + (rand() - 0.5) * 0.48
        const tall = (1.85 + rand() * 1.15) * (0.5 + heat * 0.7)
        const lean = 0.42 + rand() * 0.55
        for (let step = 0; step < 8; step++) {
          const u = step / 7
          const flicker = 0.64 + 0.36 * Math.sin(age * 30 + tongue * 1.7 + step)
          const p = project(
            blast.x + Math.cos(ang) * (0.28 + tall * u * lean),
            blast.y + Math.sin(ang) * (0.22 + tall * u * lean * 0.86),
            0.1 + tall * u,
          )
          const w = speck(g, (0.11 - u * 0.03) * (0.8 + heat * 0.18))
          fleck(
            g,
            p.x - w * 0.45,
            p.y - w * 0.7,
            w,
            w * (1.7 - u * 0.35),
            u < 0.22 ? '#ffb937' : u < 0.55 ? '#ea6010' : u < 0.82 ? '#b4330c' : '#fff4c4',
            heat * flicker * (0.96 - u * 0.1),
          )
        }
      }
      // Two short orange tongues at the seat. Cream stays on the tips, not a filled plate.
      const core = roll(seed, 7)
      for (let i = 0; i < 2; i++) {
        const ang = core() * Math.PI * 2
        for (let step = 0; step < 3; step++) {
          const u = step / 2
          const p = project(
            blast.x + Math.cos(ang) * (0.12 + u * 0.16),
            blast.y + Math.sin(ang) * (0.1 + u * 0.12),
            0.16 + u * 0.42,
          )
          const w = speck(g, 0.1)
          fleck(
            g,
            p.x - w * 0.4,
            p.y - w * 0.65,
            w,
            w * 1.35,
            step < 2 ? '#ea6010' : '#ffb937',
            heat * 0.88,
          )
        }
      }
      g.globalAlpha = previous
    }

    // Pavement chips tumble out with the fragments, then drop.
    if (age < 1.05) {
      const fade = Math.max(0.42, 1 - age / 1.05)
      g.globalAlpha = previous * fade
      for (let i = 0; i < 52; i++) {
        const rand = roll(seed, 150 + i)
        const angle = rand() * Math.PI * 2
        const speed = 4.4 + rand() * 8.4
        const vz = 2.6 + rand() * 4.2
        const reach = 0.14 + shot * speed
        const z = 0.16 + shot * (vz - 4.905 * shot)
        if (z < 0.03 || reach < 1.15 || reach > 5.6) continue
        const p = project(blast.x + Math.cos(angle) * reach, blast.y + Math.sin(angle) * reach, z)
        const length = speck(g, 0.2 + rand() * 0.12)
        const width = speck(g, 0.09 + rand() * 0.05)
        const color = i % 3 === 0 ? '#c4b496' : i % 2 ? '#705339' : '#493b2a'
        chip(g, p.x, p.y, angle + shot * 7, length, width, color, z > 0.16)
      }
      g.globalAlpha = previous
    }

    // Fragments use the same stroke as sparks off a rifle strike.
    if (age < 0.72) {
      g.lineCap = 'butt'
      for (let i = 0; i < 84; i++) {
        const rand = roll(seed, 40 + i)
        const delay = rand() * 0.03
        const local = age - delay
        if (local < 0 && age > 0.02) continue
        const fade = Math.max(0.4, 1 - Math.max(0, local) / 0.72)
        const travel = Math.max(local, 0.045)
        const angle = rand() * Math.PI * 2
        const spark = i % 3 !== 0
        const speed = (spark ? 18 : 11) + rand() * (spark ? 14 : 8)
        const vz = 1.6 + rand() * 5.4
        const reach = 0.14 + travel * speed
        const z = 0.22 + travel * (vz - 4.905 * travel)
        if (z < 0.03 || reach < 0.55 || reach > blast.radius * 1.28) continue
        const dx = Math.cos(angle)
        const dy = Math.sin(angle)
        const tailLen = Math.min(reach * 0.42, (spark ? sparkTail : shardTail) * (0.72 + rand() * 0.5))
        const head = project(blast.x + dx * reach, blast.y + dy * reach, Math.max(0.04, z))
        const tail = project(
          blast.x + dx * Math.max(0.02, reach - tailLen),
          blast.y + dy * Math.max(0.02, reach - tailLen),
          Math.max(0.03, z - 0.034 * (vz - 9.81 * travel)),
        )
        g.globalAlpha = previous * fade
        line(
          g,
          spark ? (i % 5 === 0 ? '#fffbd5' : '#ffdc87') : '#664025',
          spark ? sparkWidth : shardWidth,
          head.x,
          head.y,
          tail.x,
          tail.y,
        )
      }
      g.globalAlpha = previous
    }
  }
}

// Body and highlight, so each kind can be told apart in the air.
const shells: Record<GrenadeKind, [string, string]> = {
  frag: ['#3a4034', '#8d9478'],
  smoke: ['#c8c2b2', '#efe8d6'],
  concussion: ['#26282a', '#6f7476'],
  stun: ['#7d8386', '#dfe4e6'],
  incendiary: ['#8f3a22', '#e08a5a'],
  gas: ['#7f7a3c', '#d8cf8a'],
}
function drawFlying(g: Ctx, b: Battle, time: number, project: Project) {
  for (const shot of b.ordnance.flying) {
    const span = Math.max(0.01, shot.due - time)
    if (span > 3) continue
    const flown = clamp(1 - span / 1.6, 0, 1)
    const x = shot.x + (shot.tx - shot.x) * flown
    const y = shot.y + (shot.ty - shot.y) * flown
    const lift = 0.35 + Math.sin(flown * Math.PI) * 1.55
    const p = project(x, y, lift)
    const shade = project(x, y, 0.02)
    g.fillStyle = '#14110e66'
    g.beginPath()
    g.ellipse(shade.x, shade.y, 0.1, 0.05, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = shells[shot.kind][0]
    g.beginPath()
    g.ellipse(p.x, p.y, 0.11, 0.07, -0.4, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = shells[shot.kind][1]
    g.beginPath()
    g.ellipse(p.x - 0.02, p.y - 0.015, 0.045, 0.026, -0.4, 0, Math.PI * 2)
    g.fill()
  }
}

export function drawOrdnance(g: Ctx, b: Battle, time: number, project: Project) {
  const wind = b.environment?.wind ?? 'Calm'
  g.save()
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.lineCap = 'butt'
  const layer = smokeLayer(g)
  paintSmokeScreen(layer, b, time, project, wind)
  laySmoke(g, layer)
  paintFireSmoke(g, b, time, project, wind)
  drawFire(g, b, time, project, wind)
  drawBlast(g, b, time, project, wind)
  paintGas(g, b, time, project, wind)
  drawFlash(g, b, time, project)
  drawFlying(g, b, time, project)
  g.restore()
}
