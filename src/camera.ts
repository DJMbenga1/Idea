import type { TraumaCue } from './trauma'
import { rescueFrame, impactFrame, orbitCenter, orbitView, type Angles, type OrbitView } from './orbit'
import { flybys } from './experience'
import { displayPose } from './playbackPose'
import { observable } from './field'
import { altitude } from './arena'
import { clamp } from './model'
import type { Battle, Unit } from './sim'

export type ShotStyle = 'Follow' | 'Close' | 'Contact' | 'Auto' | 'Orbit'

// Compose the shot from information already available at this tick. A seek
// or a slow machine cannot consume a different sequence of camera cues.
export function autoFrame(u: Unit, time: number) {
  const miss = flybys(u).at(-1)
  const surprise = miss ? miss.strength * clamp(1 - (time - miss.time) / 0.94, 0, 1) : 0
  if (u.down || u.drag || u.draggedBy || u.aid || u.stair || u.reserve) return { tight: 0, widen: 0 }
  const fired = clamp(1 - (time - u.lastShot) / 1.18, 0, 1)
  const working = u.reload > 0 || u.jam > 0
  const close = working ? 0.86 : Math.max(fired * 0.78, surprise)
  return { tight: close, widen: close ? 0 : u.moving ? 0.1 : 0 }
}
export type Camera = { x: number; y: number; zoom: number; orbit?: OrbitView }
// The feed is about 350 pixels across. Past these limits a soldier fills it, the
// ground runs out of pixels and the picture stops looking like a camera tape.
export const fieldZoom = 9 // closest map view
export const soldierZoom = 7.5 // following one soldier on the map
export const cinemaZoom = 24 // closest cinema lens
export const lensRange = [0.33, 1.6] as const
export function closeZoom(w: number, h: number) {
  return clamp(Math.min(h * 0.245, w * 0.216) / Math.min(w / 100, h / 50), 9, 22)
}

// Track the actual torso rather than jumping to a different camera height
// on the first frame of a stance change or fall.
export function framing(b: Battle, u: Unit, time: number, size: number, cinema: boolean) {
  const p = displayPose(b.terrain, u, time)
  const partner =
    u.drag?.patient ??
    u.draggedBy ??
    u.aid?.patient ??
    (u.down ? b.units.find((v) => v.aid?.patient === u) : undefined)
  const ground = (v: Unit) => v.y - altitude(b.terrain, v)
  const pair = partner && partner !== u && Math.hypot(partner.x - u.x, partner.y - u.y) < 2.3
  if (pair)
    return {
      x: (u.x + partner.x) / 2,
      y: ((ground(u) + ground(partner) - 1.13 * size) * 5) / 14,
      zoom: 0.69,
    }
  const lead = (1 - p.fall) * (cinema ? 0.49 : 0.25)
  const f = p.hip[0] * 0.6 + p.shoulders[0] * 0.4 + lead
  const r = p.hip[1] * 0.6 + p.shoulders[1] * 0.4
  const z = p.hip[2] * 0.68 + p.shoulders[2] * 0.32
  const c = Math.cos(p.angle),
    s = Math.sin(p.angle)
  const impact = clamp(1 - (time - u.woundTime) / 1.2, 0, 1)
  return {
    x: u.x + size * (c * f - s * r),
    y: ((ground(u) + size * (s * f + c * r - z)) * 5) / 7,
    zoom: 0.89 + (1 - p.fall) * (0.11 + impact * 0.16 + 0.08 * Math.sin(time * 0.52 + u.slot)),
  }
}

// Damp camera motion in simulation time. Pausing and seeking never leave
// the camera drifting across the field toward the old subject.
export class TrackingShot {
  private last?: { unit: Unit; time: number; zoom: number; style: ShotStyle; personal: boolean }
  frame(
    b: Battle,
    u: Unit,
    time: number,
    cam: Camera,
    lens: number,
    style: ShotStyle = 'Follow',
    personal = false,
    orbit?: { angles: Angles; lens: number; cue?: TraumaCue; rescue?: boolean },
  ) {
    if (style === 'Orbit' && orbit) {
      const center = orbitCenter(b, u, time, orbit.lens)
      const cue = personal ? undefined : orbit.cue
      const care = !personal && orbit.rescue
      const zoom = care
        ? rescueFrame(b, u, time, center)
        : cue
          ? impactFrame(b, u, time, cue, center)
          : 1
      const age = this.last?.unit === u && this.last.style === style ? time - this.last.time : Infinity
      const prev = cam.orbit
      if (
        !care &&
        (!cue || time > cue.time + 3.5 || time < cue.time - 0.85) &&
        prev &&
        age >= 0 &&
        age < 0.22 &&
        this.last?.zoom === lens
      ) {
        const damp = Math.exp(-age * 19)
        center.x += (prev.x - center.x) * damp
        center.y += (prev.y - center.y) * damp
        center.z += (prev.z - center.z) * damp
      }
      cam.orbit = orbitView(center, orbit.angles, time)
      cam.x = center.x
      cam.y = ((center.y - center.z) * 5) / 7
      cam.zoom = clamp(lens * zoom * 1.06, 9, cinemaZoom)
      this.last = { unit: u, time, zoom: lens, style, personal }
      return
    }
    delete cam.orbit
    const target = framing(b, u, time, 1, true)
    target.zoom *= lens
    if (
      style === 'Contact' &&
      !u.down &&
      u.target &&
      !u.target.down &&
      (!personal || observable(u.target, u))
    ) {
      // Compose a two-shot across the line of fire. Fit both subjects to
      // the guaranteed 100 by 50 metre field at 1x on any desktop aspect.
      const v = u.target
      const y = ((v.y - altitude(b.terrain, v) - 1) * 5) / 7
      target.zoom = Math.min(
        target.zoom,
        80 / (Math.abs(u.x - v.x) + 3),
        35 / (Math.abs(target.y - y) + 3),
      )
      target.x = (u.x + v.x) / 2
      target.y = (target.y + y) / 2
    } else if ((style === 'Close' || style === 'Auto') && !u.down && !u.drag && !u.aid) {
      const { tight, widen } = style === 'Auto' ? autoFrame(u, time) : { tight: 1, widen: 0 }
      const p = displayPose(b.terrain, u, time)
      const [f, r, z] = p.shoulders
      const closeX = u.x + Math.cos(p.angle) * (f + 0.22) - Math.sin(p.angle) * r
      const closeY =
        ((u.y - altitude(b.terrain, u) + Math.sin(p.angle) * (f + 0.22) + Math.cos(p.angle) * r - z) *
          5) /
        7
      target.x += (closeX - target.x) * tight
      target.y += (closeY - target.y) * tight
      target.zoom *= 1 + 0.72 * tight - widen
    } else if (style === 'Contact' && !u.down) target.zoom *= 0.56
    const age = this.last?.unit === u ? time - this.last.time : Infinity
    const cut =
      age < 0 ||
      age > 0.3 ||
      this.last?.zoom !== lens ||
      this.last?.style !== style ||
      this.last?.personal !== personal
    // A long cut while zoomed in would briefly lose both people.
    const t =
      cut || Math.abs(target.x - cam.x) * cam.zoom > 36 || Math.abs(target.y - cam.y) * cam.zoom > 17
        ? 1
        : 1 - Math.exp(-age * 14)
    cam.x += (target.x - cam.x) * t
    cam.y += (target.y - cam.y) * t
    cam.zoom += (clamp(target.zoom, 1, cinemaZoom) - cam.zoom) * (t === 1 ? 1 : 1 - Math.exp(-age * 5))
    this.last = { unit: u, time, zoom: lens, style, personal }
  }
}
