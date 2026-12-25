import {
  altitude,
  type Bank,
  distance,
  elevation,
  foundation,
  inside,
  intersect,
  sight,
  storey,
  type Box,
  type Point,
  type Stair,
} from './arena'
import { note } from './psychology'
import { inWater } from './battlefield'
import { onRoute, type Landscape } from './siteTerrain'
import { playable, terrainFor } from './terrain'
import { fieldBounds, original, type Bounds } from './bounds'
import { windTo, winds, windNames, weathers, intensity, frontMix } from './weather'
import { flareAt, flareLight, type Flare } from './flare'
import { damageCover } from './destruction'
import { restoreSector } from './sector'
import { interiors } from './buildings'
import {
  clamp,
  dealer,
  random,
  type Conditions,
  type Mission,
  type Plan,
  type Ruin,
  type Wind,
} from './model'
import type { Battle, Unit } from './sim'

export const daylight: Conditions = { light: 'Day', weather: 'Clear' }

export function forecast(m: Mission): Conditions {
  // Orders without the new signature keep the weather already printed on them.
  const rand = m.sky ? dealer(m.seed, m.day, 0x3a1f77).rng : random(m.seed ^ Math.imul(m.day, 19343))
  const hour = rand(),
    weather = rand()
  const foul = m.twist === 'Bad weather'
  const initial = foul
    ? weather < 0.6
      ? 'Rain'
      : 'Fog'
    : weather < 0.5
      ? 'Clear'
      : weather < 0.8
        ? 'Rain'
        : 'Fog'
  const wind = windNames[Math.floor(rand() * windNames.length)]
  const next = weathers.filter((w) => w !== initial)
  const light =
    m.blackout || m.twist === 'Night move'
      ? 'Night'
      : hour < 0.48
        ? 'Day'
        : hour < 0.72
          ? 'Dusk'
          : 'Night'
  if (rand() >= 0.5) return { light, weather: initial, wind }
  const coming = next[Math.floor(rand() * next.length)]
  const roll = rand()
  // A signed forecast turns once the squad is committed. A rescue is over
  // sooner, so its weather has to arrive while the casualties are still out.
  const start = !m.sky
    ? roll < 0.5
      ? 5
      : 10
    : m.rescue
      ? 20 + 10 * Math.floor(roll * 3)
      : 40 + 10 * Math.floor(roll * 8)
  if (foul) return { light, weather: initial, wind }
  return { light, weather: initial, wind, front: { weather: coming, start } }
}

type Brush = Point & { radius: number }
type Light = Point & { radius: number; strength: number; home?: Box }

const ranges = { Clear: 1, Rain: 0.76, Fog: 0.43 }
const cell = (x: number, y: number, grid: Bounds) =>
  Math.floor(x) - grid.left + grid.width * (Math.floor(y) - grid.top)
// Six air layers, three per storey. The lowest sample represents the whole
// breathing zone, including prone soldiers. Keep integer keys for replay order.
const step = storey / 3
// Keep the top sample below the slab. Previously it sat exactly at the
// foot of the next storey, permitting lateral flow over an intact ceiling.
const sampleOffsets = [0, 0.95, 1.6]
export function smokePosition(key: number, legacy = false, grid = original) {
  const layer = grid.area
  const height = Math.floor(key / layer)
  return {
    x: grid.left + (key % grid.width) + 0.5,
    y: grid.top + Math.floor((key % layer) / grid.width) + 0.5,
    lift: legacy ? height * step : Math.floor(height / 3) * storey + sampleOffsets[height % 3],
  }
}
function airCell(x: number, y: number, z: number, legacy: boolean, grid: Bounds) {
  const layer = grid.area
  if (legacy) return cell(x, y, grid) + layer * Math.max(0, Math.round(z / step) - 1)
  const floor = Math.max(0, Math.floor(z / storey))
  const local = z - floor * storey
  return cell(x, y, grid) + layer * (floor * 3 + (local < 1.8 ? 0 : local < 2.35 ? 1 : 2))
}

export class Environment {
  boxes: Box[]
  stairs: Stair[]
  landmarks: Box[]
  homes: Box[]
  open: Box[] = []
  ruins: Ruin[]
  brush: Brush[] = []
  foliage: Float32Array
  readonly bounds: Bounds
  readonly banks?: Bank[]
  readonly land?: Landscape
  readonly site?: number
  readonly field?: Plan['field']
  smoke = new Map<number, number>()
  private flow = new Map<number, { exits: number[]; indoor: boolean }>()
  private shadows = new Map<Light, Point[]>()
  private sources: (Point & { until: number })[] = []
  private deployed = [false, false]
  lights: Light[] = []
  // Keep the housings in the scene even after their bulbs go dark.
  yard: Light[] = []
  private standby?: Box
  flare?: Flare
  readonly wind: Wind
  private readonly windStep: number
  time = 0
  map: number
  constructor(
    plan: Plan,
    public conditions: Conditions,
    public readonly legacyAir = false,
  ) {
    const map = (this.map = plan.mission.map)
    const { boxes: envelopes, banks, land } = terrainFor(plan)
    this.land = land
    this.site = land && plan.mission.site
    this.banks = banks
    this.field = plan.field
    const grid = (this.bounds = playable(plan))
    this.foliage = new Float32Array(grid.area)
    if (banks)
      for (const o of envelopes) {
        o.base = elevation(this, o.x + o.w / 2, o.y + o.d / 2)
        for (const wall of o.shell ?? []) wall.base = o.base
      }
    this.landmarks = envelopes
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
    if (plan.sector) restoreSector(this, plan.sector)
    this.stairs = stairs
    this.wind = windTo(conditions, plan.mission.seed)
    const { x, y } = winds[this.wind]
    this.windStep = x + y * grid.width
    // Vegetation belongs to the terrain, independent of team and combat RNG.
    const rand = random(plan.field?.seed ?? map + 51439)
    const surveyed = !!plan.field?.ground
    const extent = plan.field ? fieldBounds(map, 6, plan.field.expanded, surveyed) : grid
    const scale = plan.field?.expanded ? extent.area / fieldBounds(map, 6).area : 1
    const density = this.site ? [1, 0.8, 0.6, 1.45, 1, 0.9][this.site] : 1
    for (let i = 0; i < [45, 21, 258, 12][map] * (plan.field ? 2.55 : 1) * density * scale; i++) {
      const x = extent.left + 2 + rand() * (extent.width - 4),
        y = extent.top + 2 + rand() * (extent.height - 4),
        radius = 1.3 + rand() * 2
      if (
        !grid.contains({ x, y }, 0) ||
        inWater(land, { x, y }, radius * 0.5) ||
        this.homes.some((h) => inside(h, { x, y }, -radius)) ||
        (land
          ? onRoute(land, { x, y, w: 0, d: 0 }, radius * 0.7)
          : map === 3 && x > 19 && x < 81 && y > 20 && y < 50)
      )
        continue
      this.plant({ x, y, radius })
    }
    for (const p of land?.thickets ?? []) if (grid.contains(p, p.radius)) this.plant(p)
    for (const home of this.homes) {
      const lamp = {
        home,
        x: home.x + home.w / 2,
        y: home.y + home.d / 2,
        radius: home.w * 0.7,
        strength: 0.58,
      }
      this.lights.push(lamp)
      if (home.d >= 8) this.lights.push({ ...lamp, lift: storey })
    }
    this.changed()
    if (map === 3 || map === 1) {
      // On surveyed ground the masts stand at the two works nearest the middle.
      const works = land?.places
        ?.filter((p) => !['wood', 'hill', 'quarry', 'boulders'].includes(p.kind))
        .toSorted((a, b) => distance(a, { x: 50, y: 35 }) - distance(b, { x: 50, y: 35 }))
      const masts = works?.length ? works.slice(0, 2) : [38, 62].map((x) => ({ x, y: 35 }))
      this.yard = masts.map(({ x, y }) => ({ x, y, radius: 12, strength: 0.95 }))
      this.lights.push(...this.yard)
    }
    if (plan.mission.blackout?.circuit === 'Hall') {
      const center = { x: 50, y: 35 }
      this.standby = this.lights.toSorted((a, b) => distance(a, center) - distance(b, center))[0]?.home
    }
  }
  // Grow one bush over the foliage samples used by sight and movement.
  private plant({ x, y, radius }: Brush) {
    const grid = this.bounds
    this.brush.push({ x, y, radius })
    for (let j = Math.max(grid.top, Math.floor(y - radius)); j < Math.min(grid.bottom, y + radius); j++)
      for (
        let k = Math.max(grid.left, Math.floor(x - radius));
        k < Math.min(grid.right, x + radius);
        k++
      ) {
        const r = Math.hypot(k + 0.5 - x, j + 0.5 - y) / radius
        if (r < 1)
          this.foliage[cell(k, j, grid)] = Math.min(1, this.foliage[cell(k, j, grid)] + 1 - r * r)
      }
  }
  cutPower(circuit: NonNullable<Mission['blackout']>['circuit']) {
    this.lights = this.lights.filter((lamp) =>
      lamp.home ? circuit === 'Hall' && lamp.home === this.standby : circuit === 'Yard',
    )
  }
  ambient(time: number) {
    return this.conditions.light === 'Day'
      ? 1
      : this.conditions.light === 'Night'
        ? 0.24
        : 0.78 - 0.47 * Math.min(1, time / 90)
  }
  // Project a horizontal slice of the light onto the floor for the renderer.
  // The full simulation below also tests vertical separation and occlusion.
  lightOutline(lamp: Light) {
    const cached = this.shadows.get(lamp)
    if (cached) return cached
    const z = altitude(this, lamp) + 1.5
    const blockers = this.boxes.filter((o) => foundation(this, o) <= z && foundation(this, o) + o.h > z)
    const points = Array.from({ length: 96 }, (_, i) => {
      const angle = (i * Math.PI) / 48
      const dx = lamp.radius * Math.cos(angle),
        dy = lamp.radius * Math.sin(angle)
      let t = 1
      for (const o of blockers) t = Math.min(t, intersect(lamp, dx, dy, o))
      return { x: lamp.x + t * dx, y: lamp.y + t * dy - altitude(this, lamp) }
    })
    this.shadows.set(lamp, points)
    return points
  }
  // Project a dropped roof strip onto the floor below. On the ground
  // floor of a tall house only its intersection with the stairs is open.
  roofOpening(home: Box, strip: number, lift: number) {
    const width = home.w / Math.max(1, Math.round(home.w / 2))
    const x = home.x + strip * width
    if (lift >= storey || home.d < 8) return { x, y: home.y, w: width, d: home.d }
    const stair = this.stairs.find((s) => s.home === home)!
    const left = Math.max(x, stair.lower.x)
    const right = Math.min(x + width, stair.upper.x)
    if (right > left) return { x: left, y: stair.lower.y - 0.75, w: right - left, d: 1.5 }
  }
  sheltered(p: Point) {
    const home = this.homes.find((h) => inside(h, p))
    if (!home) return false
    if (this.legacyAir) return true
    if ((p.lift ?? 0) >= (home.d < 8 ? storey : 2 * storey)) return false
    const count = Math.max(1, Math.round(home.w / 2))
    const strip = Math.min(count - 1, Math.floor(((p.x - home.x) * count) / home.w))
    if (!home.shell![0].roof!.dropped.has(strip)) return true
    const hole = this.roofOpening(home, strip, p.lift ?? 0)
    return !hole || !inside(hole, p)
  }
  flareStrength(p: Point, time: number) {
    const source = this.flare && flareAt(this.flare, this.wind, time)
    return source && flareLight(this, p, source)
  }
  illumination(p: Point, time: number, units: Unit[]) {
    let light = this.ambient(time)
    const room = this.homes.find((h) => inside(h, p))
    if (room && (this.legacyAir ? !room.shell![0].roof!.dropped.size : this.sheltered(p))) {
      // Natural light reaches the interior through the side openings.
      const inset = Math.min(p.x - room.x, room.x + room.w - p.x)
      light *= 0.54 + 0.46 * Math.max(0, 1 - inset / 3.5)
    }
    if (light === 1) return light
    if (this.flare) light += (1 - light) * (this.flareStrength(p, time) ?? 0)
    const z = altitude(this, p)
    for (const lamp of this.lights) {
      const d = distance(lamp, p)
      if (d >= lamp.radius) continue
      const strength = lamp.strength * (1 - Math.hypot(d, altitude(this, lamp) - z) / lamp.radius) + 0.2
      if (strength > light && sight(this.boxes, this, lamp, p, 1.5, 1.25)) light = strength
    }
    for (const u of units) {
      const age = time - u.lastShot
      if (age >= 0 && age < 0.45) {
        const flash = (1 - age / 0.45) * (1 - Math.hypot(distance(u, p), altitude(this, u) - z) / 8)
        if (flash > light && sight(this.boxes, this, u, p, 1.25, 1.25)) light = flash
      }
    }
    return light
  }
  smokeAt(p: Point) {
    return Math.min(
      1,
      this.smoke.get(airCell(p.x, p.y, (p.lift ?? 0) + step, this.legacyAir, this.bounds)) ?? 0,
    )
  }
  density(p: Point) {
    return p.lift ? 0 : (this.foliage[cell(p.x, p.y, this.bounds)] ?? 0)
  }
  rain(p: Point) {
    return intensity(this.conditions, this.wind, p, this.time, 'Rain', this.bounds)
  }
  exposedRain(p: Point) {
    const rain = this.rain(p)
    return rain && !this.sheltered(p) ? rain : 0
  }
  localWeather(p: Point) {
    const { weather, front } = this.conditions
    if (!front) return weather
    const mix = frontMix(this.wind, p, this.time - front.start, this.bounds)
    if (mix <= 0) return weather
    if (mix >= 1) return front.weather
    return weather + ' → ' + front.weather + ' ' + Math.round(mix * 100) + '%'
  }
  // Wading is slow and offers no shelter. The planner prefers a crossing.
  pace(p: Point) {
    const wading = !p.lift && inWater(this.land, p) ? 0.42 : 1
    return wading * (1 - 0.13 * this.exposedRain(p)) * (1 - this.density(p) * 0.32)
  }
  // Integrate obscurants along the actual sloped eye ray. A distant
  // observer above a hedge can still lose a crouching target inside it.
  visibility(from: Point, to: Point, eye: number, aim: number, time: number, units: Unit[]) {
    const d = distance(from, to)
    const start = altitude(this, from) + eye,
      end = altitude(this, to) + aim
    const n = Math.ceil(d)
    let depth = 0,
      covered = 0
    const front = this.conditions.front
    let changed = 0
    const traceWeather = !this.legacyAir && (front || this.conditions.weather !== 'Clear')
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      const x = from.x + (to.x - from.x) * t,
        y = from.y + (to.y - from.y) * t
      const index = cell(x, y, this.bounds)
      const leaves = this.foliage[index]
      if (!leaves && !this.smoke.size && !traceWeather) continue
      const z = start + (end - start) * t - elevation(this, x, y)
      if (traceWeather && this.sheltered({ x, y, lift: z })) covered++
      else if (front) changed += frontMix(this.wind, { x, y }, time - front.start, this.bounds)
      const smoke =
        this.smoke.get(
          airCell(x, y, this.legacyAir ? Math.max(step, z - 0.22) : z, this.legacyAir, this.bounds),
        ) ?? 0
      depth += leaves * clamp(2.22 - z, 0, 1.3) * 0.126 + Math.min(1, smoke) * 0.94
    }
    const outside = ranges[this.conditions.weather]
    // Each section of the sight line can be sheltered or in different weather.
    const haze =
      changed && front
        ? n / (covered + (n - covered - changed) / outside + changed / ranges[front.weather])
        : covered
          ? n / (covered + (n - covered) / outside)
          : outside
    const light = this.illumination(to, time, units)
    return Math.max(0.02, (0.19 + 0.81 * light) * haze * Math.exp(-depth))
  }
  emit(p: Point, amount: number) {
    const key = airCell(p.x, p.y, (p.lift ?? 0) + step, this.legacyAir, this.bounds)
    this.smoke.set(key, (this.smoke.get(key) ?? 0) + amount)
  }
  // Advect and diffuse four times per second. A stairwell or breach connects
  // air volumes. A solid deck keeps smoke on its side of the slab.
  private airflow(key: number) {
    const cached = this.flow.get(key)
    if (cached) return cached
    const { width, area: layer } = this.bounds
    const neighbors = [1, -1, width, -width, layer, -layer]
    const p = smokePosition(key, this.legacyAir, this.bounds)
    const home = this.homes.find((h) => inside(h, p))
    const exits = neighbors.filter((delta) => {
      if (key + delta < 0 || key + delta >= 6 * layer) return false
      const q = smokePosition(key + delta, this.legacyAir, this.bounds)
      if (distance(p, q) > 1) return false
      if (!this.legacyAir && home && Math.abs(delta) === layer && p.lift < storey !== q.lift < storey) {
        // Roofs and slabs seal both directions. Only a hole or stairwell
        // connects the upper air volume to the room beneath.
        if (home.d < 8 && this.sheltered(p.lift < q.lift ? p : q)) return false
      }
      if (
        this.legacyAir &&
        home &&
        home.d < 8 &&
        delta === layer &&
        p.lift === step &&
        !home.shell?.[0].roof?.dropped.size
      )
        return false
      return sight(this.boxes, this, p, q, step, step)
    })
    const flow = { exits, indoor: this.legacyAir ? !!home : this.sheltered(p) }
    this.flow.set(key, flow)
    return flow
  }
  spread() {
    const layer = this.bounds.area
    const next = new Map<number, number>()
    const add = (k: number, v: number) => next.set(k, (next.get(k) ?? 0) + v)
    for (const [key, mass] of this.smoke) {
      const { exits, indoor } = this.airflow(key)
      const wet = indoor
        ? 0
        : this.conditions.front
          ? this.rain(smokePosition(key, false, this.bounds))
          : Number(this.conditions.weather === 'Rain')
      const remaining = mass * (wet === 1 ? 0.88 : 0.95 - 0.07 * wet)
      let held = remaining
      for (const delta of exits) {
        const share =
          remaining *
          (delta === layer
            ? 0.115
            : delta === -layer
              ? 0.035
              : delta === this.windStep && !indoor
                ? 0.23
                : 0.095)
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
    this.shadows.clear()
    this.lights = this.lights.filter((lamp) => !lamp.home?.shell?.[0].roof?.dropped.size)
  }
  update(b: Battle) {
    // Each side has a single screen. Give exposed soldiers changing a
    // magazine or breaking contact first use, without moving the squad list.
    const urgent = (u: Unit) => !!u.mind.refuge && !u.mind.refuge.protected
    const candidates =
      b.revision >= 38 && this.deployed.includes(false)
        ? [...b.units].sort((a, d) => Number(urgent(d)) - Number(urgent(a)))
        : b.units
    for (const u of candidates) {
      const screen = b.revision >= 38 && urgent(u)
      if (
        this.deployed[u.side] ||
        u.reserve ||
        u.down ||
        u.stair ||
        (b.revision >= 38 &&
          (u.mind.refuge?.protected ||
            u.aid?.started ||
            u.stunnedUntil > b.time ||
            u.drag ||
            u.panickedUntil > b.time)) ||
        b.time - u.lastThreat > (screen ? 1.4 : 0.65) ||
        u.stress < (screen ? 6 : 12)
      )
        continue
      const bearing = screen && u.memory ? Math.atan2(u.memory.y - u.y, u.memory.x - u.x) : u.face
      const p = { x: u.x + 3 * Math.cos(bearing), y: u.y + 3 * Math.sin(bearing), lift: u.lift }
      if (
        p.x < this.bounds.left + 1 ||
        p.x >= this.bounds.right - 1 ||
        p.y < this.bounds.top + 1 ||
        p.y >= this.bounds.bottom - 1 ||
        this.boxes.some(
          (o) =>
            !!o.upper === !!u.lift &&
            o.part !== 'deck' &&
            o.h > 1.4 &&
            intersect(u, p.x - u.x, p.y - u.y, o) < 1,
        )
      )
        continue
      // A canister thrown out of an upstairs window lands in the street.
      if (!this.legacyAir && u.lift && !this.stairs.some(({ home }) => inside(home, p))) p.lift = 0
      this.deployed[u.side] = true
      this.sources.push({ ...p, until: b.time + 5 })
      if (screen)
        note(b, u, 'Action', 'Smoke deployed', 'Screen the exposed position. ' + u.mind.refuge!.reason)
      b.log(b.name(u) + ' · Smoke deployed', 'neutral', u, 'smoke')
    }
    this.sources = this.sources.filter((p) => p.until > b.time)
    for (const p of this.sources) this.emit(p, 3.8)
    if (this.smoke.size) this.spread()
  }
}

export function visibleFraction(b: Battle, from: Point, to: Point, eye: number, aim: number) {
  return b.environment?.visibility(from, to, eye, aim, b.time, b.units) ?? 1
}
