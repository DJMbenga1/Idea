import {
  clamp,
  last,
  random,
  soldier,
  weapons,
  type RecordBattle,
  type Command,
  type Order,
  type Plan,
  type Soldier,
} from './model'
import { arena, objective, radius, Paths, distance, clear, intersect, type Point } from './arena'
export const hz = 40,
  limit = 135,
  captureTime = 12
type Side = 0 | 1
export type Event = { time: number; text: string; tone: 'good' | 'bad' | 'neutral' }
type Part = 'head' | 'torso' | 'leg' | 'arm'
export interface Unit extends Point {
  s: Soldier
  side: Side
  reserve: boolean
  target?: Unit
  memory?: Point
  memoryTime: number
  face: number
  goal: Point
  path: Point[]
  travel: number
  mag: number
  ammo: number
  reload: number
  cool: number
  aimed: number
  burst: number
  shots: number
  hits: number
  kills: number
  pins: number
  hold: number
  stress: number
  fatigue: number
  state: string
  down: boolean
  dead: boolean
  injury?: Part
  trauma: number
  moving: boolean
  nextThink: number
  cover?: Point
  crouch: boolean
  woundTime: number
  lastShot: number
  movingTime: number
}
interface Round extends Point {
  z: number
  vx: number
  vy: number
  vz: number
  from: Unit
  energy: number
  near: Set<Unit>
  pierced: Set<number>
}
export type Streak = {
  a: Point
  b: Point
  z: number
  end: number
  when: number
  side: Side
  impact: boolean
}
export type Outcome = 'Secured' | 'Defeated' | 'Withdrawn' | 'Timed out'
const active = (u: Unit) => !u.down && !u.reserve
export function makeUnit(
  s: Soldier,
  side: Side,
  i: number,
  n: number,
  route: number,
  reserve = false,
): Unit {
  const lane = (i % 6) - (Math.min(n, 6) - 1) / 2
  const angle = (2 * Math.PI * i) / n
  return {
    s,
    side,
    reserve,
    x: side ? 93 + Math.floor(i / 6) * 2 : 7 - Math.floor(i / 6) * 2,
    y: 35 + lane * 4.25 + route + Math.floor(i / 6) * 1.5,
    goal: {
      x: 50 + (side ? 1 : -1) * (3 + Math.cos(angle) * 2),
      y: 35 + lane * 2.25 + Math.floor(i / 6) * 1.25,
    },
    face: side ? Math.PI : 0,
    memoryTime: 0,
    path: [],
    travel: 0,
    mag: weapons[s.gun].mag,
    ammo: weapons[s.gun].mag * 4,
    reload: 0,
    cool: 0,
    aimed: 0,
    burst: 0,
    shots: 0,
    hits: 0,
    kills: 0,
    pins: 0,
    hold: 0,
    stress: 0,
    fatigue: (100 - s.fitness) * 0.55,
    state: reserve ? 'Reserve' : 'Deploying',
    down: false,
    dead: false,
    trauma: 0,
    moving: false,
    nextThink: i * 0.042,
    crouch: false,
    woundTime: 0,
    lastShot: -10,
    movingTime: 0,
  }
}
export class Battle {
  tick = 0
  get time() {
    return this.tick / hz
  }
  boxes
  paths
  rng
  units: Unit[] = []
  rounds: Round[] = []
  traces: Streak[] = []
  events: Event[] = []
  orders: Command[] = []
  order: Order
  pending?: { order: Order; due: number }
  outcome?: Outcome
  progress = [0, 0]
  leader?: Unit
  contact = false
  center: Point
  duration: number
  mode(u: Unit): Order {
    if (!u.side) return this.order
    // An attacking patrol keeps pushing. Other patrols alternate fire and movement.
    return this.plan.mission.defend || ((u.s.id % 3 === 0 || this.time > 24) && !u.cover)
      ? 'Advance'
      : 'Balanced'
  }
  constructor(public plan: Plan) {
    const { team, mission, reserve, start, route } = plan
    this.center = objective(mission.defend)
    this.duration = mission.defend ? 60 : limit
    this.boxes = arena(mission.map)
    this.paths = new Paths(this.boxes)
    this.rng = random(mission.seed)
    this.order = start
    team.forEach((s, i) =>
      this.units.push(
        makeUnit(
          s,
          0,
          i,
          team.length,
          route === 'Center' ? 0 : route === 'North' ? -11 : 11,
          i >= team.length - reserve,
        ),
      ),
    )
    this.leader = this.units[0]
    for (let i = 0; i < mission.count; i++) {
      const s = soldier(100 + i)
      s.name = 'Patrol ' + (i + 1)
      for (const k of Object.keys(s.stats) as (keyof Soldier['stats'])[])
        s.stats[k] = Math.round(7 + mission.level * 1.6 + this.rng() * 4)
      s.gun = mission.level > 0 && i % 4 === 2 ? 3 : 0
      s.plates = mission.level === 2 && i % 3 === 1
      this.units.push(makeUnit(s, 1, i, mission.count, 0))
    }
    for (const u of this.units) {
      u.goal.x += this.center.x - 50
      if (!clear(this.boxes, u, u, 0, 0.42)) u.x = u.side ? 97 : 3
      if (!clear(this.boxes, u.goal, u.goal, 0, 0.42)) u.goal.x = this.center.x
    }
    this.log('Deployed · ' + last(team[0]) + ' in command')
  }
  log(text: string, tone: Event['tone'] = 'neutral') {
    this.events.push({ time: this.time, text, tone })
  }
  get allies() {
    return this.units.filter((u) => !u.side)
  }
  get leaderSkill() {
    return this.leader?.s.stats.Leadership ?? 5
  }
  command(order: Order) {
    if (
      this.pending ||
      this.outcome ||
      this.order === order ||
      (order === 'Reinforce' && !this.units.some((u) => u.reserve))
    )
      return false
    const delay = 1.4 + (20 - this.leaderSkill) * 0.21 + (this.leader?.stress ?? 0) * 0.022
    this.pending = { order, due: this.tick + Math.round(delay * hz) }
    this.orders.push({ order, tick: this.tick })
    this.log('Radio · ' + order + ' requested')
    return true
  }
  transmit() {
    const o = this.pending!.order
    this.pending = undefined
    if (o === 'Withdraw') {
      this.finish('Withdrawn')
      return
    }
    if (o === 'Reinforce') {
      for (const u of this.allies)
        if (u.reserve) {
          u.reserve = false
          u.state = 'Deploying'
        }
    } else this.order = o
    this.log(o === 'Reinforce' ? 'Reserves deployed' : o + ' acknowledged', 'good')
    for (const u of this.allies) {
      u.path = []
      u.cover = undefined
      u.nextThink = 0
    }
  }
  finish(o: Outcome) {
    this.outcome = o
    this.log('Operation ended · ' + o, o === 'Secured' ? 'good' : 'bad')
  }
  think(u: Unit) {
    const { Awareness, Fieldcraft } = u.s.stats
    u.nextThink = this.time + 0.64 - Awareness * 0.021 + this.rng() * 0.16
    let score = Infinity,
      best: Unit | undefined
    for (const v of this.units) {
      if (!active(v) || v.side === u.side) continue
      const d = distance(u, v)
      const range =
        40 +
        Awareness * 1.35 +
        (this.time - v.lastShot < 2 ? 21 : 0) -
        (v.crouch ? 12 : 0) -
        u.stress * 0.12
      if (d > range || !clear(this.boxes, u, v, v.crouch ? 0.91 : 1.47)) continue
      const value = d + (u.target === v ? -13 : 0) + (v.moving ? 0 : 2)
      if (value < score) {
        score = value
        best = v
      }
    }
    if (best !== u.target) {
      u.aimed = 0
      u.burst = 0
    }
    u.target = best
    if (best) {
      if (!u.side && !this.contact) {
        this.contact = true
        this.log(last(u.s) + ' · Contact, ' + Math.round(distance(u, best)) + ' m')
      }
      u.memory = { x: best.x, y: best.y }
      u.memoryTime = this.time
    }
    // A soldier only repositions against a recently observed threat.
    const mode = this.mode(u)
    if (
      !u.cover &&
      u.memory &&
      this.time - u.memoryTime < 3 &&
      mode !== 'Advance' &&
      distance(u, this.center) > radius &&
      this.rng() < Fieldcraft * 0.055
    ) {
      let closest = mode === 'Hold' ? 10 : 8
      for (const b of this.boxes) {
        if (b.h > 1.4) continue
        const p = { x: b.x + (u.side ? b.w + 0.76 : -0.76), y: clamp(u.y, b.y + 0.15, b.y + b.d - 0.15) }
        const d = distance(u, p)
        const occupied = this.units.some((v) => v !== u && active(v) && distance(v.cover ?? v, p) < 2.5)
        if (
          !occupied &&
          d < closest &&
          clear(this.boxes, u, p, 0, 0.38) &&
          !clear([b], p, u.memory, 0.8)
        ) {
          closest = d
          u.cover = p
        }
      }
    }
    if (u.cover && !best && this.time - u.memoryTime > 3) {
      u.cover = undefined
      u.path = []
    }
  }
  update(u: Unit) {
    const dt = 1 / hz,
      { Composure, Fitness } = u.s.stats,
      gun = weapons[u.s.gun]
    const mode = this.mode(u)
    const leadership = u.side ? 10 : this.leaderSkill
    u.stress = clamp(u.stress - dt * (4 + Composure * 0.4 + leadership * 0.18))
    const pinned = u.stress > 41 + Composure + u.s.morale * 0.12
    u.crouch = pinned || !!(u.cover && distance(u, u.cover) < 0.16 && u.stress > 34)
    if (u.nextThink <= this.time) this.think(u)
    if (u.target?.down) {
      u.target = undefined
      u.burst = 0
    }
    const v = u.target
    const destination = u.cover ?? u.goal
    const approach = distance(u, destination) > 0.14
    const push = mode === 'Advance' || (!v && mode !== 'Hold') || !!u.cover
    const move = approach && !u.crouch && push
    u.moving = false
    if (move) {
      if (!u.path.length || u.path.at(-1) !== destination) {
        u.path = this.paths.find(u, destination)
        if (!u.path.length) {
          u.cover = undefined
          u.goal = { x: this.center.x, y: 34 + this.rng() * 2 }
        }
      }
      const p = u.path[0]
      if (p) {
        const d = distance(u, p)
        const speed =
          (2.34 + Fitness * 0.081 - gun.weight * 0.125 - (u.s.plates ? 0.35 : 0)) *
          (1 - u.fatigue * 0.004) *
          (u.injury === 'leg' ? 0.54 : 1) *
          (mode === 'Advance' ? 1.23 : 1)
        const step = Math.min(d, speed * dt)
        if (d > 0.001) {
          u.face = Math.atan2(p.y - u.y, p.x - u.x)
          const next = { x: u.x + ((p.x - u.x) * step) / d, y: u.y + ((p.y - u.y) * step) / d }
          // Steer clear of nearby teammates while keeping the next waypoint reachable.
          const mate = this.units.find(
            (other) =>
              other !== u && other.side === u.side && active(other) && distance(other, next) < 2.35,
          )
          if (mate && d > 2.5) {
            const side =
              (mate.x - u.x) * Math.sin(u.face) - (mate.y - u.y) * Math.cos(u.face) > 0 ? 1 : -1
            const angle = u.face + side * 0.86
            const alt = { x: u.x + Math.cos(angle) * step, y: u.y + Math.sin(angle) * step }
            if (clear(this.boxes, alt, p, 0, 0.37) && clear(this.boxes, u, alt, 0, 0.37))
              Object.assign(next, alt)
          }
          u.x = next.x
          u.y = next.y
          u.travel += step
          u.moving = true
          u.movingTime += dt
          u.fatigue = clamp(u.fatigue + dt * (2 - Fitness * 0.06))
        }
        if (d <= step + 0.001) u.path.shift()
      }
    }
    if (v) u.face = Math.atan2(v.y - u.y, v.x - u.x)
    const wasPinned = u.state === 'Pinned'
    u.state = u.crouch ? 'Pinned' : u.moving ? 'Moving' : u.cover ? 'In cover' : 'Holding'
    if (u.crouch && !wasPinned && !u.side && u.reload <= 0)
      this.log(last(u.s) + ' · Pinned by fire', 'bad')
    u.cool -= dt
    if (u.reload > 0) {
      u.reload -= dt
      u.state = 'Reloading'
      if (u.reload <= 0) {
        const rounds = Math.min(gun.mag, u.ammo)
        u.mag = rounds
        u.ammo -= rounds
      }
      return
    }
    if (!u.mag) {
      if (u.ammo) {
        u.reload = 3.7 - u.s.stats.Fieldcraft * 0.06
        u.burst = 0
      } else u.state = 'Out of ammo'
      return
    }
    if (u.crouch || !v) return
    u.aimed += dt
    const needed = 2.08 - u.s.stats.Marksmanship * 0.044 + u.stress * 0.008
    if (!u.moving) u.state = u.aimed < needed ? 'Aiming' : u.cover ? 'In cover' : 'Engaging'
    if (u.cool > 0 || u.aimed < needed) return
    // Avoid shooting directly through a teammate. Account for crossing traffic physically after firing.
    const front = this.units.some((p) => {
      if (p.side !== u.side || !active(p) || p === u || p.crouch) return false
      const dx = p.x - u.x,
        dy = p.y - u.y,
        forward = dx * Math.cos(u.face) + dy * Math.sin(u.face)
      return (
        forward > 0 &&
        forward < distance(u, v) &&
        Math.abs(dy * Math.cos(u.face) - dx * Math.sin(u.face)) < 0.45
      )
    })
    if (front) {
      u.state = 'Checking fire'
      if (!u.moving && mode !== 'Hold' && !u.cover) {
        const pos = { x: u.x, y: clamp(u.y + (u.s.id % 2 ? 1 : -1) * 1.8, 2, 68) }
        if (clear(this.boxes, u, pos, 0, 0.4)) u.cover = pos
      }
      return
    }
    if (!u.burst) u.burst = gun.burst
    this.fire(u, v)
    u.burst--
    u.cool = u.burst ? 0.14 : 0.44 + gun.interval + this.rng() * 0.65
  }
  fire(u: Unit, v: Unit) {
    const gun = weapons[u.s.gun],
      range = distance(u, v)
    const error =
      (0.04 - u.s.stats.Marksmanship * 0.00145) *
      gun.spread *
      (1 +
        u.stress * 0.018 +
        u.fatigue * 0.008 +
        (u.moving ? 1.15 : 0) +
        (u.injury === 'arm' ? 1 : 0) +
        (gun.burst - u.burst) * 0.24)
    const jitter = () => (this.rng() + this.rng() + this.rng() - 1.5) * 2
    const t = range / gun.speed,
      dir = u.face + jitter() * error
    const z = 1.46,
      speed = gun.speed
    this.rounds.push({
      x: u.x,
      y: u.y,
      z,
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      vz:
        ((v.crouch ? 0.72 : 1.16) - z) / Math.max(0.004, t) +
        4.905 * t +
        speed * error * jitter() * 0.73,
      from: u,
      energy: 1,
      near: new Set(),
      pierced: new Set(),
    })
    u.shots++
    u.mag--
    u.lastShot = this.time
  }
  wound(u: Unit, r: Round, z: number, edge: number) {
    const part: Part = z > 1.55 ? 'head' : z < 0.83 ? 'leg' : edge > 0.225 ? 'arm' : 'torso'
    const armor = part === 'torso' && u.s.plates
    const hit =
      (part === 'head' ? 1.65 : part === 'torso' ? 1.1 : part === 'arm' ? 0.43 : 0.57) *
      r.energy *
      (armor ? 0.43 : 1)
    if (r.from.side !== u.side) r.from.hits++
    u.trauma += hit
    u.injury = part
    u.stress = clamp(u.stress + hit * 55)
    u.woundTime = this.time
    if (u.trauma >= 0.92) {
      u.down = true
      u.dead = (part === 'head' && this.rng() < 0.55) || this.rng() < (u.side ? 0.8 : 0.12)
      if (u.dead && r.from.side !== u.side) r.from.kills++
      u.state = u.dead ? 'Killed' : 'Incapacitated'
      this.log(
        (u.side ? 'Hostile' : last(u.s)) +
          ' down · ' +
          part +
          ' hit' +
          (u.side === r.from.side ? ' · Friendly fire' : ''),
        u.side ? 'good' : 'bad',
      )
      for (const mate of this.units)
        if (mate.side === u.side && active(mate) && distance(u, mate) < 24)
          mate.stress = clamp(mate.stress + 25 - mate.s.stats.Composure * 0.7)
    } else if (!u.side) this.log(last(u.s) + (armor ? ' · Armor struck' : ' · Wounded, ' + part), 'bad')
  }
  // Swept 3D segments prevent high-speed rounds skipping obstacles between simulation ticks.
  fly(r: Round) {
    const dx = r.vx / hz,
      dy = r.vy / hz,
      dz = (r.vz - 4.905 / hz) / hz
    let end = dz < 0 ? Math.min(1, -r.z / dz) : 1
    const wood: { t: number; i: number }[] = []
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i]
      if (r.pierced.has(i)) continue
      let t = intersect(r, dx, dy, b)
      if (t > end) continue
      if (r.z + t * dz > b.h) {
        // A descending round can cross the top face after it enters the footprint.
        if (dz >= 0) continue
        t = (b.h - r.z) / dz
        if (t > end || intersect({ x: r.x + t * dx, y: r.y + t * dy }, 0, 0, b) !== 0) continue
      }
      if (b.kind === 'wood') wood.push({ t, i })
      else end = t
    }
    let hit: Unit | undefined,
      edge = 0
    const near: { v: Unit; t: number; d: number }[] = []
    for (const v of this.units) {
      if (!active(v) || v === r.from) continue
      const t = clamp(((v.x - r.x) * dx + (v.y - r.y) * dy) / (dx * dx + dy * dy), 0, end)
      const d = Math.hypot(v.x - r.x - dx * t, v.y - r.y - dy * t),
        height = (r.z + t * dz) / (v.crouch ? 0.56 : 1)
      if (height <= 1.83 && d < (height > 1.55 ? 0.16 : 0.32)) {
        hit = v
        end = t
        edge = d
      } else if (d < 2.4 && height < 3.5 && !r.near.has(v) && v.side !== r.from.side)
        near.push({ v, t, d })
    }
    for (const w of wood.sort((a, b) => a.t - b.t))
      if (w.t <= end) {
        r.pierced.add(w.i)
        r.energy *= 0.55
        if (r.energy < 0.34) {
          end = w.t
          hit = undefined
          break
        }
      }
    for (const { v, t, d } of near)
      if (t <= end) {
        r.near.add(v)
        const amt = (20 - d * 6) * (1.25 - v.s.stats.Composure * 0.026)
        v.stress = clamp(v.stress + amt * 1.36)
        r.from.pins += amt
      }
    const a = { x: r.x, y: r.y },
      z = r.z
    r.x += dx * end
    r.y += dy * end
    r.z += dz * end
    r.vz -= 9.81 / hz
    if (hit) this.wound(hit, r, r.z / (hit.crouch ? 0.56 : 1), edge)
    const impact = end < 1 || !!hit
    this.traces.push({
      a,
      b: { x: r.x, y: r.y },
      z,
      end: r.z,
      when: this.time,
      side: r.from.side,
      impact,
    })
    return !impact && r.x > 0 && r.x < 100 && r.y > 0 && r.y < 70 && r.z > 0
  }
  step() {
    if (this.outcome) return
    this.tick++
    if (this.pending && this.tick >= this.pending.due) this.transmit()
    if (this.outcome) return
    for (const u of this.units) if (active(u)) this.update(u)
    this.traces = this.traces.filter((t) => this.time - t.when < 0.52)
    this.rounds = this.rounds.filter((r) => this.fly(r))
    const alive = this.units.filter(active)
    const present = alive.filter((u) => distance(u, this.center) <= radius)
    for (const side of [0, 1] as const) {
      if (!alive.some((u) => u.side === side)) {
        if (!side && this.units.some((u) => u.reserve)) {
          for (const u of this.allies) u.reserve = false
          this.log('Reserves taking over')
        } else {
          this.finish(side ? 'Secured' : 'Defeated')
          return
        }
      }
      if (!side && this.plan.mission.defend) continue
      if (present.some((u) => u.side === side) && !present.some((u) => u.side !== side)) {
        if (this.progress[side] === 0)
          this.log((side ? 'Hostiles' : 'Allies') + ' securing zone A', side ? 'bad' : 'good')
        this.progress[side] += 1 / hz
        for (const u of present) u.hold += 1 / hz
        if (this.progress[side] >= captureTime - 1e-8) {
          this.finish(side ? 'Defeated' : 'Secured')
          return
        }
      } else this.progress[side] = 0
    }
    if (this.leader?.down) {
      this.leader = this.allies
        .filter(active)
        .sort((a, b) => b.s.stats.Leadership - a.s.stats.Leadership)[0]
      if (this.leader) this.log(last(this.leader.s) + ' takes command')
    }
    if (this.time >= this.duration) this.finish(this.plan.mission.defend ? 'Secured' : 'Timed out')
  }
}

// Checkpoints store the seed and command history. The same loop powers playback and resumption.
export function tick(b: Battle, r: RecordBattle) {
  while (r.commands[b.orders.length]?.tick === b.tick) {
    if (!b.command(r.commands[b.orders.length].order)) break
  }
  b.step()
}
export function resume(record: RecordBattle, replay: boolean) {
  const b = new Battle(record.plan)
  if (!replay) {
    while (!b.outcome && b.tick < record.tick) tick(b, record)
    for (const cmd of record.commands.slice(b.orders.length))
      if (cmd.tick === b.tick) b.command(cmd.order)
  }
  return b
}
