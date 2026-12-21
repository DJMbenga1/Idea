import type { Handover } from './command'
import { formationPoint, inCommand, squadState, succeed, type SquadState } from './squad'
import { spacedStep } from './spacing'
import { offerCover, updateTeam, type TeamCall } from './team'
import { muzzle, shotHeight } from './posture'
import { finishResponse, hesitating, recordResponse } from './psychology'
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
  type Temperament,
  temperaments,
} from './model'
import {
  arena,
  objective,
  radius,
  Paths,
  distance,
  clear,
  elevation,
  sight,
  type Box,
  type Point,
} from './arena'
import { fly, vitals, type Impact } from './physics'
import { createMind, maintain, type Message, type Source } from './perception'
import { lookAt, recordIntent } from './judgment'
import { think, turn, hear, blocked, sidestep } from './tactics'
import { assess, impairment, treat, type Aid, type Wound } from './care'
import { aimHeight, eyeHeight, type Limb, type Part, type Stance } from './body'
export const hz = 40,
  limit = 135,
  captureTime = 12
const patrolNames = {
  USA: [
    'Mills',
    'Davis',
    'Hicks',
    'Dean',
    'Brooks',
    'Hart',
    'Wells',
    'Holt',
    'Lucas',
    'Grant',
    'Frost',
    'Cruz',
    'Long',
    'Jones',
  ],
  USSR: [
    'Volkov',
    'Zorin',
    'Popov',
    'Pavlov',
    'Antonov',
    'Gusev',
    'Fomin',
    'Lebedev',
    'Smirnov',
    'Zhukov',
    'Sorokin',
    'Volin',
    'Bely',
    'Morozov',
  ],
}
type Side = 0 | 1
export type Event = {
  handover?: boolean
  decision?: boolean
  signal?: number
  subject?: number
  time: number
  text: string
  tone: 'good' | 'bad' | 'neutral'
}

export interface Unit extends Point {
  squad: SquadState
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
  slot: number
  trait: Temperament
  stance: Stance
  previousStance?: Stance
  stanceAt: number
  advancing: boolean
  pinned: boolean
  panickedUntil: number
  ralliedAt: number
  nextCover: number
  leaveAt: number
  nextCall: number
  lastThreat: number
  mind: ReturnType<typeof createMind>
  message?: Message
  source?: Source
  heading: number
  wounds: Wound[]
  stunnedUntil: number
  pain: number
  kit: boolean
  aid?: Aid
  nextAid: number
  duckUntil: number
  threatAngle: number
  nextShift: number
  helped: number
  lastDrop: number
  treatedAt?: number
  injuries: Limb[]
  lost?: Limb
  attacker?: Unit
  blood: number
  bleeding: number
  conscious: number
  plateHealth: number
  jam: number
  jams: number
  fell: number
  woundTime: number
  lastShot: number
  movingTime: number
}
export interface Round extends Point {
  z: number
  vx: number
  vy: number
  vz: number
  from: Unit
  energy: number
  near: Set<Unit>
  pierced: Set<Box>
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
    squad: squadState(),
    mind: createMind(),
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
    slot: i,
    trait: s.temperament ?? temperaments[s.face % temperaments.length],
    stance: 'Standing',
    stanceAt: 0,
    advancing: false,
    pinned: false,
    panickedUntil: 0,
    ralliedAt: -8,
    nextCover: 0,
    leaveAt: 0,
    nextCall: 0,
    lastThreat: -6,
    heading: side ? Math.PI : 0,
    wounds: [],
    stunnedUntil: -1,
    pain: 0,
    kit: true,
    nextAid: 0,
    duckUntil: -1,
    threatAngle: 0,
    nextShift: 0,
    helped: 0,
    lastDrop: -1,
    injuries: [],
    blood: 100,
    bleeding: 0,
    conscious: 100,
    plateHealth: 1,
    jam: 0,
    jams: 0,
    fell: 0,
    woundTime: -10,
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
  handovers: Handover[] = []
  signals: TeamCall[] = []
  rounds: Round[] = []
  traces: Streak[] = []
  events: Event[] = []
  orders: Command[] = []
  dirty = false
  drops: Point[] = []
  effects: Impact[] = []
  rubble: Box[] = []
  oppositionLeader?: Unit
  get map() {
    return this.plan.mission.map
  }
  commander(side: Side) {
    return side ? this.oppositionLeader : this.leader
  }
  name(u: Unit) {
    if (this.plan.adversary) return (u.side ? 'Red · ' : 'Gold · ') + last(u.s)
    return (u.side ? this.plan.mission.enemy + ' · ' : '') + last(u.s)
  }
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
    if (this.plan.adversary) return this.plan.adversary.start
    // An attacking patrol keeps pushing. Other patrols alternate fire and movement.
    return this.plan.mission.defend || ((u.s.id % 3 === 0 || this.time > 24) && !u.cover)
      ? 'Advance'
      : 'Balanced'
  }
  constructor(public plan: Plan) {
    const { team, mission, reserve, start, route } = plan
    this.center = objective(mission.defend)
    this.duration = mission.defend ? 60 : limit
    this.boxes = arena(mission.map, plan.placements)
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
      if (plan.adversary) {
        const { team: other, route: r } = plan.adversary
        this.units.push(
          makeUnit(other[i], 1, i, other.length, r === 'Center' ? 0 : r === 'North' ? -11 : 11),
        )
        continue
      }
      const s = soldier(100 + i)
      const american = mission.enemy === 'USA'
      s.origin = american ? 'United States' : 'Soviet Union'
      s.name = (american ? 'Pvt. ' : 'Rfn. ') + patrolNames[mission.enemy][i]
      for (const k of Object.keys(s.stats) as (keyof Soldier['stats'])[])
        s.stats[k] = Math.round(7 + mission.level * 1.6 + this.rng() * 4)
      const specialist = mission.level > 0 && i % 4 === 2
      s.gun = american ? (specialist ? 2 : 1) : specialist ? 3 : 0
      s.guns = [s.gun]
      s.plates = mission.level === 2 && i % 3 === 1
      this.units.push(makeUnit(s, 1, i, mission.count, 0))
    }
    this.oppositionLeader = this.units[team.length]
    for (const u of this.units) {
      u.squad.commander = this.commander(u.side)!.s.id
      u.goal.x += this.center.x - 50
      if (!clear(this.boxes, u, u, 0, 0.42)) u.x = u.side ? 97 : 3
      if (!clear(this.boxes, u.goal, u.goal, 0, 0.42)) u.goal = { ...this.center }
      u.advancing = this.mode(u) === 'Advance'
      u.cool = this.rng() * 0.2
    }
    this.log(this.name(this.leader) + ' in command', 'neutral', this.leader)
    if (plan.adversary)
      this.log(this.name(this.oppositionLeader) + ' in command', 'neutral', this.oppositionLeader)
  }
  log(text: string, tone: Event['tone'] = 'neutral', subject?: Unit) {
    this.events.push({ time: this.time, text, tone, subject: subject?.s.id })
  }
  get allies() {
    return this.units.filter((u) => !u.side)
  }
  get leaderSkill() {
    return this.leader && inCommand(this, this.leader) ? this.leader.s.stats.Leadership : 5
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
      if (!u.down && !u.reserve) {
        u.squad.repeat = u.squad.pending = u.squad.order = undefined
        u.squad.lastHeard = this.time
        u.squad.listeners = []
        u.squad.replies = []
        u.squad.nextCall = 0
        if (u.squad.status === 'Linked') u.squad.status = 'Assembling'
      }
      u.path = []
      u.cover = undefined
      u.mind.shelter = undefined
      u.mind.coverKind = ''
      u.mind.bias = undefined
      u.mind.options = []
      u.nextThink = 0
    }
  }
  finish(o: Outcome) {
    this.outcome = o
    for (const u of this.units) finishResponse(this, u, 'Battle ended')
    this.log(
      this.plan.adversary
        ? o === 'Secured'
          ? 'Gold wins'
          : o === 'Defeated'
            ? 'Red wins'
            : 'Draw'
        : 'Operation ended · ' + o,
      o === 'Secured' ? 'good' : 'bad',
    )
  }
  update(u: Unit) {
    const dt = 1 / hz,
      { Composure, Fitness } = u.s.stats,
      gun = weapons[u.s.gun]
    const mode = this.mode(u)
    const leader = this.commander(u.side)
    const leadership =
      leader && inCommand(this, leader) && distance(u, leader) < 27 ? leader.s.stats.Leadership : 4
    u.stress = clamp(u.stress - dt * (4 + Composure * 0.4 + leadership * 0.18))
    if (!u.moving && this.time - u.lastThreat > 1.4)
      u.fatigue = clamp(u.fatigue - dt * (0.75 + Fitness * 0.075))
    if (u.nextThink <= this.time && u.stunnedUntil <= this.time) {
      think(this, u)
      assess(this, u)
    } else maintain(this, u)
    if (u.stunnedUntil > this.time) {
      u.moving = false
      u.state = u.wounds.at(-1)?.blunt
        ? 'Winded'
        : u.injury === 'leg'
          ? 'Buckling'
          : u.injury === 'arm'
            ? 'Guarding arm'
            : 'Reeling'
      return
    }
    if (u.aid) {
      if (u.aid.patient !== u) turn(u, u.aid.patient, dt)
      if (treat(this, u, dt)) return
    }
    if (u.target?.down) {
      u.target = undefined
      u.burst = 0
    }
    const v = u.target
    const destination =
      u.aid?.stop ?? u.cover ?? u.mind.team.leg?.point ?? formationPoint(this, u) ?? u.goal
    const approach = distance(u, destination) > 0.14
    const push = !!u.aid || u.advancing || !!u.cover
    const move =
      approach &&
      (u.aid || u.cover || !hesitating(u, this.time)) &&
      !u.pinned &&
      push &&
      u.panickedUntil <= this.time
    u.moving = false
    if (!move) u.mind.yieldSince = -1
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
          (1 - impairment(u, 'leg') * 0.77) *
          (1 - u.pain * 0.0026) *
          (1 - impairment(u, 'abdomen') * 0.18) *
          (u.stance === 'Prone' ? 0.2 : u.stance === 'Crouching' ? 0.62 : 1) *
          (1 -
            clamp(
              elevation(
                this.map,
                u.x + (p.x - u.x) / Math.max(0.01, d),
                u.y + (p.y - u.y) / Math.max(0.01, d),
              ) - elevation(this.map, u.x, u.y),
              0,
              0.4,
            )) *
          (mode === 'Advance' ? 1.23 : 1) *
          (u.aid || u.cover || u.mind.team.leg
            ? 1
            : u.squad.status === 'Scattered'
              ? u.squad.guide?.active
                ? 0.86
                : 0.58
              : u.squad.status === 'Unclear'
                ? 0.74
                : 1)
        const step = Math.min(d, speed * dt)
        const next = d > 0.001 ? spacedStep(this, u, p, d, step) : undefined
        if (!next && u.path[0] === p && d > 0.001) {
          if (u.mind.yieldSince < 0) u.mind.yieldSince = this.time
          if (this.time - u.mind.yieldSince > 1.1 && u.cover && !u.aid) {
            u.cover = undefined
            u.mind.shelter = undefined
            u.mind.coverKind = ''
            u.path = []
            u.nextCover = this.time + 0.8
            u.nextThink = this.time
          }
        } else u.mind.yieldSince = -1
        if (next) {
          u.heading = Math.atan2(next.y - u.y, next.x - u.x)
          if (u.bleeding > 0.16 && u.travel - u.lastDrop > 0.58 / Math.min(1, u.bleeding)) {
            this.drops.push({ x: u.x, y: u.y })
            u.lastDrop = u.travel
          }
          u.x = next.x
          u.y = next.y
          u.travel += step
          u.moving = true
          u.movingTime += dt
          u.fatigue = clamp(u.fatigue + dt * (2 - Fitness * 0.06))
        }
        if (u.path[0] === p && distance(u, p) <= 0.001) u.path.shift()
      }
    }
    if (u.moving && (u.x < 1 || u.x > 99 || u.y < 1 || u.y > 69)) {
      u.x = clamp(u.x, 1, 99)
      u.y = clamp(u.y, 1, 69)
      u.path = []
    }
    if (u.aid) {
      u.state = 'Going to aid'
      return
    }
    const aligned = (!v || this.time >= u.mind.readyAt) && turn(u, lookAt(this, u), dt)
    u.state = u.pinned ? 'Pinned' : u.moving ? 'Moving' : u.cover ? 'In cover' : 'Holding'
    if (u.moving && u.cover) u.state = u.injury ? 'Seeking shelter' : 'Moving to cover'
    if (u.panickedUntil > this.time) {
      u.state = 'Shaken'
      return
    }
    if (u.jam > 0) {
      u.jam = Math.max(0, u.jam - dt)
      u.state = 'Clearing jam'
      return
    }
    u.cool -= dt
    if (u.reload > 0) {
      u.reload -= dt
      u.state = 'Reloading'
      if (u.reload <= 0) {
        const rounds = Math.min(gun.mag - u.mag, u.ammo)
        u.mag += rounds
        u.reload = 0
        u.ammo -= rounds
      }
      return
    }
    if (!u.mag) {
      if (u.ammo) {
        u.reload = 3.7 - u.s.stats.Fieldcraft * 0.06 + impairment(u, 'arm') * 2.1
        u.burst = 0
      } else u.state = 'Out of ammo'
      return
    }
    if (u.pinned) return
    if (!v) {
      if (!u.moving && (u.memory || u.mind.recheck)) u.state = 'Scanning'
      return
    }
    if (this.time < u.mind.readyAt) {
      u.state = hesitating(u, this.time) ? 'Hesitating' : 'Orienting'
      return
    }
    if (!aligned) {
      u.state = 'Turning'
      return
    }
    if (this.time < u.duckUntil) {
      u.state = 'Flinching'
      return
    }
    if (u.mind.carryAim > 0) {
      const r = u.mind.responses[0]
      if (r && r.end == null && this.time - r.at < 1.2 && !u.pinned && this.time - u.woundTime > 1.2) {
        r.retained = u.mind.carryAim
        u.aimed += r.retained
      }
      u.mind.carryAim = 0
    }
    u.aimed += dt
    const needed = (u.mind.aimTime = clamp(
      0.88 +
        Math.min(65, distance(u, v)) * 0.0135 -
        u.s.stats.Marksmanship * 0.034 +
        u.stress * 0.006 +
        u.pain * 0.007 +
        impairment(u, 'arm') * 0.6 +
        u.fatigue * 0.0019 +
        (u.moving ? 0.14 : 0) +
        (u.trait === 'Methodical' ? 0.09 : u.trait === 'Assertive' ? -0.06 : 0),
      0.37,
      3.1,
    ))
    if (!u.moving) u.state = u.aimed < needed ? 'Aiming' : u.cover ? 'In cover' : 'Engaging'
    if (u.cool > 0 || u.aimed < needed) return
    if (!sight(this.boxes, this.map, u, v, eyeHeight(u, this.time), eyeHeight(v, this.time))) {
      u.target = undefined
      u.burst = 0
      u.aimed = 0
      u.nextThink = this.time + 0.15
      u.state = 'Lost sight'
      return
    }
    const obstruction = shotHeight(this, u, v) == null
    if (obstruction || blocked(this, u, v)) {
      u.burst = 0
      u.state = obstruction ? 'Raising weapon' : 'Checking fire'
      const m = u.mind
      if (m.laneSince < 0) m.laneSince = this.time
      if (obstruction) m.raisedUntil = this.time + 0.6
      // Give a crossing teammate or an ongoing stance change time to clear.
      if (mode !== 'Hold' && this.time - m.laneSince > (obstruction ? 0.5 : 0.22) && !u.moving)
        sidestep(this, u, v)
      return
    }
    u.mind.laneSince = -1
    if (this.rng() < 0.004 + 0.00036 * (20 - u.s.stats.Fieldcraft) + u.fatigue * 0.00005) {
      u.burst = 0
      u.jam = 4.8 - u.s.stats.Fieldcraft * 0.14
      u.jams++
      this.log(this.name(u) + ' · Weapon jam', 'neutral', u)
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
      (u.stance === 'Prone' ? 0.69 : u.stance === 'Crouching' ? 0.83 : 1) *
      (1 - Math.min(u.s.ops, 20) * 0.005) *
      (1 +
        u.stress * 0.018 +
        u.fatigue * 0.008 +
        (u.moving ? 1.15 : 0) +
        impairment(u, 'arm') * 1.75 +
        u.pain * 0.006 +
        (gun.burst - u.burst) * 0.24)
    const jitter = () => (this.rng() + this.rng() + this.rng() - 1.5) * 2
    const t = range / gun.speed,
      dir = u.face + jitter() * error
    const z = elevation(this.map, u.x, u.y) + muzzle(u, this.time),
      speed = gun.speed
    const aim = shotHeight(this, u, v) ?? aimHeight(v, this.time)
    this.rounds.push({
      x: u.x,
      y: u.y,
      z,
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      vz:
        (elevation(this.map, v.x, v.y) + aim - z) / Math.max(0.004, t) +
        4.905 * t +
        speed * error * jitter() * 0.73,
      from: u,
      energy: 1,
      near: new Set(),
      pierced: new Set(),
    })
    finishResponse(this, u, 'Fired')
    u.shots++
    u.mag--
    u.lastShot = this.time
    hear(this, u)
    offerCover(this, u)
  }
  fly(r: Round) {
    return fly(this, r, 1 / hz)
  }
  step() {
    if (this.outcome) return
    this.tick++
    if (this.pending && this.tick >= this.pending.due) this.transmit()
    if (this.outcome) return
    for (const u of this.units) {
      vitals(this, u, 1 / hz)
      if (active(u)) this.update(u)
    }
    this.traces = this.traces.filter((t) => this.time - t.when < 0.52)
    this.rounds = this.rounds.filter((r) => this.fly(r))
    if (this.dirty) {
      this.dirty = false
      this.paths = new Paths(this.boxes)
      for (const u of this.units) u.path = []
    }
    for (const u of this.units) {
      if (u.reserve) continue
      updateTeam(this, u)
      recordResponse(this, u)
      recordIntent(this, u)
      if (this.plan.adversary && this.tick % (hz / 4) === 0 && !u.down)
        u.mind.samples.push({ tick: this.tick, confidence: u.mind.confidence, stress: u.stress })
    }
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
      if (this.plan.elimination || (!side && this.plan.mission.defend)) continue
      if (present.some((u) => u.side === side) && !present.some((u) => u.side !== side)) {
        if (this.progress[side] === 0)
          this.log(
            (this.plan.adversary ? (side ? 'Red' : 'Gold') : side ? this.plan.mission.enemy : 'PMC') +
              ' securing zone A',
            side ? 'bad' : 'good',
            present.find((u) => u.side === side),
          )
        this.progress[side] += 1 / hz
        for (const u of present) u.hold += 1 / hz
        if (this.progress[side] >= captureTime - 1e-8) {
          this.finish(side ? 'Defeated' : 'Secured')
          return
        }
      } else this.progress[side] = 0
    }
    if (this.oppositionLeader?.down) this.oppositionLeader = succeed(this, this.oppositionLeader)
    if (this.leader?.down) this.leader = succeed(this, this.leader)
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
