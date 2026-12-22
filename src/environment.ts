import {
  altitude,
  arena,
  distance,
  elevation,
  inside,
  intersect,
  sight,
  type Box,
  type Point,
  type Stair,
} from './arena'
import { damageCover } from './destruction'
import { interiors } from './buildings'
import { clamp, random, type Conditions, type Mission, type Plan, type Ruin } from './model'
import type { Battle, Unit } from './sim'

export const daylight: Conditions = { light: 'Day', weather: 'Clear' }

export function forecast(m: Mission): Conditions {
  const rand = random(m.seed ^ Math.imul(m.day, 19343))
  const hour = rand(),
    weather = rand()
  return {
    light: hour < 0.48 ? 'Day' : hour < 0.72 ? 'Dusk' : 'Night',
    weather: weather < 0.5 ? 'Clear' : weather < 0.8 ? 'Rain' : 'Fog',
  }
}

type Brush = Point & { radius: number }
type Light = Point & { radius: number; strength: number }

const cell = (x: number, y: number) => Math.floor(x) + 100 * Math.floor(y)
const neighbors = [1, -1, 100, -100]

export class Environment {
  boxes: Box[]
  stairs: Stair[]
  homes: Box[]
  open: Box[] = []
  ruins: Ruin[]
  brush: Brush[] = []
  foliage = new Float32Array(7000)
  smoke = new Map<number, number>()
  private flow = new Map<number, number[]>()
  private sources: (Point & { until: number })[] = []
  private deployed = [false, false]
  lights: Light[] = []
  wind: number
  map: number
  constructor(
    plan: Plan,
    public conditions: Conditions,
  ) {
    const map = (this.map = plan.mission.map)
    const envelopes = arena(map, plan.placements, true)
    this.homes = envelopes.filter((o) => o.shell)
    const { boxes, stairs } = interiors(envelopes)
    this.boxes = boxes
    this.ruins = plan.ruins ?? []
    // Rebuild open routes before constructing the walking graph. Each old
    // section is applied to a fresh copy. Replays keep their original plan.
    for (const ruin of this.ruins) {
      const p = { x: ruin.x + ruin.w / 2, y: ruin.y + ruin.d / 2, z: 0 }
      const i = boxes.findIndex(
        (o) =>
          o.kind === ruin.kind && o.part === ruin.part && !!o.upper === !!ruin.upper && inside(o, p),
      )
      const wall = boxes[i]
      if (!wall) continue
      const hit = damageCover(map, wall, p, 10)
      if (!hit?.fallen) continue
      wall.structure!.marks.pop()
      wall.roof?.released.add(hit.damage.section)
      wall.roof?.dropped.add(hit.damage.section)
      boxes.splice(i, 1, ...hit.survivors)
    }
    this.stairs = stairs
    this.wind = plan.mission.seed % 2 ? 1 : -1
    // Vegetation belongs to the terrain, independent of team and combat RNG.
    const rand = random(map + 51439)
    for (let i = 0; i < [45, 21, 258, 12][map]; i++) {
      const x = 2 + rand() * 96,
        y = 2 + rand() * 66,
        radius = 1.3 + rand() * 2
      if (
        this.homes.some((h) => inside(h, { x, y }, -radius)) ||
        (map === 3 && x > 19 && x < 81 && y > 20 && y < 50)
      )
        continue
      this.brush.push({ x, y, radius })
      for (let j = Math.max(0, Math.floor(y - radius)); j < Math.min(70, y + radius); j++)
        for (let k = Math.max(0, Math.floor(x - radius)); k < Math.min(100, x + radius); k++) {
          const r = Math.hypot(k + 0.5 - x, j + 0.5 - y) / radius
          if (r < 1) this.foliage[cell(k, j)] = Math.min(1, this.foliage[cell(k, j)] + 1 - r * r)
        }
    }
    for (const h of this.homes)
      this.lights.push({ x: h.x + h.w / 2, y: h.y + h.d / 2, radius: h.w * 0.7, strength: 0.58 })
    if (map === 3 || map === 1)
      for (const x of [38, 62]) this.lights.push({ x, y: 35, radius: 12, strength: 0.95 })
  }
  ambient(time: number) {
    return this.conditions.light === 'Day'
      ? 1
      : this.conditions.light === 'Night'
        ? 0.24
        : 0.78 - 0.47 * Math.min(1, time / 90)
  }
  illumination(p: Point, time: number, units: Unit[]) {
    let light = this.ambient(time)
    if (light === 1) return light
    for (const lamp of this.lights)
      light = Math.max(light, lamp.strength * (1 - distance(lamp, p) / lamp.radius) + 0.2)
    for (const u of units) {
      const age = time - u.lastShot
      if (age < 0.45) light = Math.max(light, (1 - age / 0.45) * (1 - distance(u, p) / 8))
    }
    return light
  }
  smokeAt(p: Point) {
    return p.lift ? 0 : Math.min(1, this.smoke.get(cell(p.x, p.y)) ?? 0)
  }
  density(p: Point) {
    return p.lift ? 0 : (this.foliage[cell(p.x, p.y)] ?? 0)
  }
  pace(p: Point) {
    const wet = this.conditions.weather === 'Rain' && !this.homes.some((h) => inside(h, p))
    return (wet ? 0.87 : 1) * (1 - this.density(p) * 0.32)
  }
  // Integrate obscurants along the actual sloped eye ray. A distant
  // observer above a hedge can still lose a crouching target inside it.
  visibility(from: Point, to: Point, eye: number, aim: number, time: number, units: Unit[]) {
    const d = distance(from, to)
    const start = altitude(this.map, from) + eye,
      end = altitude(this.map, to) + aim
    const n = Math.ceil(d)
    let depth = 0
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      const x = from.x + (to.x - from.x) * t,
        y = from.y + (to.y - from.y) * t
      const index = cell(x, y)
      const leaves = this.foliage[index],
        smoke = this.smoke.get(index) ?? 0
      if (!leaves && !smoke) continue
      const z = start + (end - start) * t - elevation(this.map, x, y)
      depth +=
        leaves * clamp(2.22 - z, 0, 1.3) * 0.126 + Math.min(1, smoke) * clamp(3.2 - z, 0, 1) * 0.94
    }
    const weather = this.conditions.weather
    const haze = weather === 'Rain' ? 0.76 : weather === 'Fog' ? 0.43 : 1
    const light = this.illumination(to, time, units)
    return Math.max(0.02, (0.19 + 0.81 * light) * haze * Math.exp(-depth))
  }
  emit(p: Point, amount: number) {
    const key = cell(p.x, p.y)
    this.smoke.set(key, (this.smoke.get(key) ?? 0) + amount)
  }
  // Four steps per second. Transfer only through air at chest height,
  // retaining the blocked fraction in its source cell. Cache until a breach.
  spread() {
    const next = new Map<number, number>()
    const add = (k: number, v: number) => next.set(k, (next.get(k) ?? 0) + v)
    for (const [key, mass] of this.smoke) {
      let exits = this.flow.get(key)
      if (!exits) {
        const p = { x: (key % 100) + 0.5, y: Math.floor(key / 100) + 0.5 }
        exits = neighbors.filter((delta) => {
          const x = p.x + (Math.abs(delta) === 1 ? delta : 0),
            y = p.y + (Math.abs(delta) === 100 ? delta / 100 : 0)
          return (
            x > 0 && x < 100 && y > 0 && y < 70 && sight(this.boxes, this.map, p, { x, y }, 1.25, 1.25)
          )
        })
        this.flow.set(key, exits)
      }
      const remaining = mass * (this.conditions.weather === 'Rain' ? 0.88 : 0.95)
      let held = remaining
      for (const delta of exits) {
        const share = remaining * (delta === this.wind ? 0.23 : 0.095)
        add(key + delta, share)
        held -= share
      }
      add(key, held)
    }
    for (const [key, v] of next) if (v < 0.004) next.delete(key)
    this.smoke = next
  }
  changed() {
    this.flow.clear()
  }
  update(b: Battle) {
    for (const u of b.units) {
      if (
        this.deployed[u.side] ||
        u.reserve ||
        u.down ||
        u.lift ||
        b.time - u.lastThreat > 0.65 ||
        u.stress < 12
      )
        continue
      const p = { x: u.x + 3 * Math.cos(u.face), y: u.y + 3 * Math.sin(u.face) }
      if (
        p.x < 1 ||
        p.x >= 99 ||
        p.y < 1 ||
        p.y >= 69 ||
        this.boxes.some(
          (o) => !o.upper && o.part !== 'deck' && o.h > 1.4 && intersect(u, p.x - u.x, p.y - u.y, o) < 1,
        )
      )
        continue
      this.deployed[u.side] = true
      this.sources.push({ ...p, until: b.time + 5 })
      b.log(b.name(u) + ' · Smoke deployed', 'neutral', u)
    }
    this.sources = this.sources.filter((p) => p.until > b.time)
    for (const p of this.sources) this.emit(p, 3.8)
    if (this.smoke.size) this.spread()
  }
}

export function visibleFraction(b: Battle, from: Point, to: Point, eye: number, aim: number) {
  return b.environment?.visibility(from, to, eye, aim, b.time, b.units) ?? 1
}
