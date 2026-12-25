import { clear, distance, elevation, objective, type Box, type Point } from './arena'
import { random, type Plan } from './model'
import type { Task } from './operations'
import { onRoute } from './siteTerrain'
import { playable, terrainFor } from './terrain'

export type Assignment = Exclude<Task, 'Search and rescue'>
type Ground = 'road' | 'shelter' | 'ridge' | 'cover' | 'clearing' | 'highway'
type Work =
  | 'secure'
  | 'repair'
  | 'listen'
  | 'escort'
  | 'board'
  | 'collect'
  | 'deliver'
  | 'guard'
  | 'intercept'
  | 'record'
  | 'cargo'
  | 'extract'
type Order = [name: string, ground: Ground, work: Work, seconds: number]
type RouteOrders = {
  first: Order
  diversion: Order
  last: Order
  risk: string
}
const routes: Record<Assignment, RouteOrders> = {
  'Road interception': {
    first: ['Find lookout', 'ridge', 'secure', 5],
    diversion: ['East roadblock', 'highway', 'intercept', 5],
    last: ['West roadblock', 'highway', 'intercept', 5],
    risk: 'Hold the road for the final 5s before each car arrives.',
  },
  'Signal hunt': {
    first: ['Tune receiver', 'cover', 'secure', 5],
    diversion: ['Fix bearing', 'ridge', 'listen', 6],
    last: ['Record bursts', 'ridge', 'record', 12],
    risk: 'Record 12s across three broadcasts. Contested time counts.',
  },
  'Supply drop': {
    first: ['Mark approach', 'ridge', 'secure', 5],
    diversion: ['Light beacon', 'cover', 'guard', 5],
    last: ['Secure cargo', 'clearing', 'cargo', 7],
    risk: 'Cover the drop zone. Once the crates land, hold without interruption.',
  },
  'Demolition raid': {
    first: ['Breach perimeter', 'cover', 'guard', 5],
    diversion: ['Arm charges', 'shelter', 'guard', 8],
    last: ['Reach transport', 'road', 'extract', 4],
    risk: 'At least one operator present at arming must reach the western transport.',
  },
  'Convoy escort': {
    first: ['Form column', 'road', 'secure', 5],
    diversion: ['Clear bypass', 'road', 'guard', 7],
    last: ['Open crossing', 'road', 'guard', 9],
    risk: 'Escort trucks east. Losing control resets clearance.',
  },
  'Facility protection': {
    first: ['Start generator', 'shelter', 'repair', 6],
    diversion: ['Splice cable', 'cover', 'repair', 6],
    last: ['Restore exchange', 'shelter', 'repair', 14],
    risk: 'Guard the linemen. Interruptions undo repairs at half speed.',
  },
  'Village defense': {
    first: ['Secure school', 'shelter', 'secure', 6],
    diversion: ['Hold barricade', 'cover', 'guard', 6],
    last: ['Hold exit road', 'road', 'guard', 14],
    risk: 'Hold the exit road continuously. Enemy time adds up across stops.',
  },
  Recovery: {
    first: ['Recover film', 'cover', 'collect', 5],
    diversion: ['Clear retreat', 'ridge', 'secure', 5],
    last: ['Deliver film', 'road', 'deliver', 5],
    risk: 'Return the film west. If the carrier falls, pick it up where he fell.',
  },
  'VIP protection': {
    first: ['Meet envoy', 'cover', 'escort', 5],
    diversion: ['Change cars', 'road', 'escort', 5],
    last: ['Guard council', 'shelter', 'escort', 10],
    risk: 'Keep the original leader alive and at each stop for the full timer.',
  },
  Reconnaissance: {
    first: ['Find signal', 'ridge', 'listen', 6],
    diversion: ['Trace relay', 'shelter', 'listen', 5],
    last: ['Triangulate', 'ridge', 'listen', 8],
    risk: 'Record at each stop, even under contest, for seven days of intel.',
  },
  Evacuation: {
    first: ['Load bus 1', 'shelter', 'board', 7],
    diversion: ['Load bus 2', 'road', 'board', 7],
    last: ['Load bus 3', 'shelter', 'board', 7],
    risk: 'All three buses must leave for payment. Interruptions reset boarding.',
  },
}

export type Stop = Point & { name: string; work: Work; seconds: number; landmark: string }
export type CircleRole = 'contest' | 'defend' | 'attack'
export type Operation = {
  // Unversioned orders keep the original movement, pickup and radio rules on replay.
  // Revision 3 measures the walk to the checkpoint, including closed doors.
  // Revision 4 places each circle as a contest, a defence or an assault.
  revision?: 2 | 3 | 4
  task: Assignment
  stops: Stop[]
  limit: number
  bypassBy?: number
  extractionSeconds?: number
  flightSeconds?: number
  // Absent on the original signed routes, including their recordings.
  requireRaider?: boolean
  traffic?: { travel: [number, number]; twoCars: boolean }
  signal?: { delay: number; length: number; gap: number; count: number }
}

export const letters = ['A', 'B', 'C'] as const
export const routeAssignments = Object.keys(routes) as Assignment[]
export const conditionalStop = (op: Operation, index: number) =>
  (index === 1 && !!op.bypassBy) || (index === 2 && op.traffic?.twoCars === false)
export const routeRisk = (op: Operation) => routes[op.task].risk
export const surveyedRoute = (revision?: number) => (revision ?? 0) >= 3
export const fairCircles = (revision?: number) => (revision ?? 0) >= 4
// Opening patrols contest a middle circle. Standard defence holds the western
// circle. Checkpoint contracts keep the defend flag from the signed mission.
export function circleRole(plan: Plan): CircleRole | undefined {
  if (plan.elimination || plan.mission.rescue || plan.triageDrill) return
  if (plan.operation || plan.mission.task) return plan.mission.defend ? 'defend' : 'attack'
  return plan.mission.defend ? 'defend' : 'contest'
}
export function patrolOverruns(plan: Plan) {
  if (plan.elimination || plan.mission.rescue) return false
  if (plan.operation && fairCircles(plan.operation.revision)) return circleRole(plan) !== 'attack'
  return circleRole(plan) !== undefined
}
export function circleBrief(plan: Plan) {
  const role = circleRole(plan)
  if (!role) return ''
  if (plan.operation && fairCircles(plan.operation.revision) && role === 'attack')
    return 'The patrol holds the circles. Clear each stop. They win by stopping the squad.'
  if (role === 'defend') return 'Hold each circle. The patrol wins after 12s alone.'
  if (role === 'contest') return 'Hold the middle circle alone, or defeat the other team.'
  return 'The patrol wins after 12s alone.'
}

// Flood the survey with short walking segments, treating entire building
// footprints as solid. Even a closed courtyard with an open centre is excluded.
// The central crossing is reserved on all sixteen sites.
function survey(plan: Plan) {
  const bounds = playable(plan)
  const { map, site } = plan.mission
  const { boxes, banks, land } = terrainFor(plan)
  // Roadblocks belong to the main through road, never to a parallel railway.
  const main = land && { roads: land.roads.slice(0, 1), rails: [], plots: [] }
  const homes = boxes.filter((o) => o.shell)
  // Reuse the surrounding cover for every sample in a ten-metre square.
  // Seven metres covers the largest probe and every three-metre walk.
  const sectors = new Map<number, Box[]>()
  function nearby(x: number, y: number) {
    const left = Math.floor(x / 10) * 10
    const top = Math.floor(y / 10) * 10
    const key = top * bounds.width + left
    let local = sectors.get(key)
    if (!local) {
      local = boxes.filter(
        (o) => o.x <= left + 17 && o.x + o.w >= left - 7 && o.y <= top + 17 && o.y + o.d >= top - 7,
      )
      sectors.set(key, local)
    }
    return local
  }
  // The western five metres are kept clear for deployment. Rounding the
  // crossing back to a grid point can put it inside a tree at metre five.
  const origin = objective(false)
  if (plan.adversary) {
    origin.x -= 3 * Math.floor((origin.x - bounds.left - 3) / 3)
    // Keep established Playground seeds on their original grid when possible.
    if (!clear(boxes, origin, origin, 0, 0.55)) origin.x = bounds.left + 3
  }
  function flood(step: number) {
    const pending = [origin]
    const cell = (p: Point) => p.y * bounds.width + p.x
    const visited = new Set([cell(origin)])
    for (let i = 0; i < pending.length; i++) {
      const p = pending[i]
      const { x, y } = p
      const local = nearby(x, y)
      for (const q of [
        { x: x + step, y },
        { x: x - step, y },
        { x, y: y + step },
        { x, y: y - step },
      ]) {
        const id = cell(q)
        if (visited.has(id) || !bounds.contains(q, 3) || !clear(local, p, q, 0, 0.55)) continue
        visited.add(id)
        pending.push(q)
      }
    }
    return pending
  }
  // Custom barricades can leave walkable openings between coarse grid rows.
  // Refine the survey only when the first pass misses the far deployment lane.
  let reached = flood(3)
  if (plan.adversary && !reached.some((p) => p.x >= bounds.right - 5)) reached = flood(1)
  const points = []
  for (const p of reached) {
    const { x, y } = p
    const local = nearby(x, y)
    if (x < 20 || !bounds.contains(p, 10) || !clear(local, p, p, 0, 1.4)) continue
    const road = land ? onRoute(land, { x, y, w: 0, d: 0 }) : Math.abs(y - 35) < 3
    const rail = land?.rails.some((v) => Math.abs(v - y) <= 2)
    const high = elevation({ map, site, banks }, x, y)
    const home = !clear(homes, p, p, 0, 6)
    const cover = !clear(local, p, p, 0, 5)
    const landmark = rail
      ? 'Tracks'
      : road
        ? 'Road'
        : home
          ? 'Buildings'
          : high > 0.8
            ? 'High ground'
            : cover
              ? 'Cover'
              : 'Open ground'
    points.push({
      x,
      y,
      landmark,
      value: {
        highway: (main ? onRoute(main, { x, y, w: 0, d: 0 }, 0.75) : road) ? 80 : 0,
        clearing: clear(local, p, p, 0, 7) ? 24 : cover ? 0 : 10,
        road: road ? 21 : 0,
        shelter: home ? 19 : cover ? 6 : 0,
        ridge: Math.min(18, high * 10) + (cover ? 3 : 0),
        cover: cover ? 13 : 0,
      },
    })
  }
  return points
}

// Freeze all options at signing. Positioning, squad changes and replay must
// never reroll a checkpoint or consume a draw from the combat random stream.
export function planOperation(plan: Plan): Operation | undefined {
  const { mission: m, field } = plan
  const task = m.task
  if (!field || !task || m.rescue || task === 'Search and rescue') return
  // In the Playground the same input seeds terrain and orders. Mix the
  // order seed first so the two copies do not cancel in the XOR.
  const orderSeed = plan.adversary ? Math.imul(m.seed, 0x9e3779b1) : m.seed
  const rng = random(orderSeed ^ field.seed ^ 0x647b67dc)
  const { first, diversion, last } = routes[task]
  const { height, right, left } = playable(plan)
  const raid = task === 'Demolition raid'
  const roadblock = task === 'Road interception'
  const hunt = task === 'Signal hunt'
  const major = m.level === 2 || m.stage === 2
  const extended = task === 'Evacuation' || major || ((raid || hunt) && m.level === 1)
  const optional = !roadblock && !hunt && !raid && !extended && (m.level === 1 || rng() < 0.45)
  const side = rng() < 0.5 ? -1 : 1
  const spread = height * (0.16 + rng() * 0.09)
  const tier = field.tier
  const west = task === 'Recovery' || raid
  const convoy = task === 'Convoy escort'
  const hold = !!m.defend
  const eastKeep = hold ? 40 : 24
  const points = survey(plan)
  const stops: Stop[] = []
  function add(order: Order, target: Point, lo: number, hi: number) {
    const [name, ground, work, seconds] = order
    const previous = stops.at(-1)
    const home = work === 'extract' || work === 'deliver'
    const minX = hold ? Math.max(lo, left + 18) : lo
    const maxX = home
      ? Math.min(hi, 36)
      : hold
        ? Math.min(hi, right - eastKeep)
        : Math.min(hi, right - 24)
    let best = -Infinity,
      pick
    for (const p of points) {
      if (p.x < minX || p.x > maxX || stops.some((s) => distance(s, p) < 28)) continue
      const travel = previous ? distance(p, previous) : 0
      const score =
        p.value[ground] - distance(p, target) * 0.77 - Math.max(0, travel - 50) * 0.6 + rng() * 10
      if (score > best) {
        best = score
        pick = p
      }
    }
    // A stack of crates can block every road sample in the preferred
    // stretch. Follow the through road before accepting an off-road stop.
    if (ground === 'highway' && !pick?.value.highway) {
      const road = points.filter((p) => p.value.highway && p.x >= 29)
      const west = Math.min(...road.map((p) => p.x))
      const alternate = road
        .filter((p) => (previous ? p.x <= previous.x - 28 : p.x >= west + 28))
        .sort((a, b) => distance(a, target) - distance(b, target))[0]
      if (alternate) pick = alternate
    }
    // A narrow lane can be fully occupied by a settlement. Widen the search
    // while keeping the starting distance and the gap between stops intact.
    const fallbackMin =
      !previous || order === first ? 45 : work === 'extract' || work === 'deliver' ? 20 : hold ? 28 : 20
    pick ??= points
      .filter((p) =>
        hold
          ? p.x >= fallbackMin && p.x <= (home ? 36 : 56) && stops.every((s) => distance(s, p) >= 28)
          : p.x >= fallbackMin && stops.every((s) => distance(s, p) >= 28),
      )
      .sort((a, b) => distance(a, target) - distance(b, target))[0]
    pick ??= points
      .filter((p) => stops.every((s) => distance(s, p) >= 28))
      .sort((a, b) => distance(a, target) - distance(b, target))[0]
    if (!pick) throw new Error('No reachable ground for ' + name)
    const { x, y } = pick
    const landmark = ground === 'highway' && pick.value.highway ? 'Road' : pick.landmark
    stops.push({ x, y, landmark, name, work, seconds })
  }
  if (roadblock) {
    // Choose both roadblocks first so the observation post must be off the road.
    add(diversion, { x: 81 + tier, y: 35 }, 80, 95 + tier)
    add(last, { x: 34, y: 35 }, 29, 50)
    add(first, { x: 50, y: 35 + side * height * 0.36 }, 45, 59)
    stops.unshift(stops.pop()!)
  } else {
    add(
      raid && !extended ? diversion : first,
      { x: west ? 54 : 47, y: 35 + side * spread },
      45 + Math.floor(tier / 2),
      west ? 59 : 53,
    )
    if (extended || optional) {
      add(
        diversion,
        {
          x: hold ? 40 : west && !raid ? 44 : 62,
          y: 35 - side * spread,
        },
        hold ? 30 : west && !raid ? 35 : 50,
        hold ? 54 : west && !raid ? 59 : 78,
      )
    }
    // Defence finishes on ground the squad can hold. Assaults push toward the
    // patrol, while reconnaissance still uses the eastern outskirts.
    const remote = field.expanded && task === 'Reconnaissance'
    const finalY = stops.length > 1 ? 35 + side * spread * 0.5 : 35 - side * spread
    add(
      last,
      {
        x: remote ? right - 28 : west ? 26 : hold ? 42 : convoy ? 68 + tier : 66 + tier,
        y: finalY,
      },
      remote ? right - 42 : raid ? 29 : west ? 20 : hold ? 28 : 52,
      remote ? right - 24 : raid ? 38 : west ? 32 : hold ? 54 : right - 24,
    )
  }
  // Keep the original route budget for older Playground rules and recordings.
  const length = stops.reduce((n, p, i) => n + distance(p, stops[i - 1] ?? { x: 12, y: 35 }), 0)
  const work = stops.reduce((n, p) => n + p.seconds, 0)
  const limit = 5 * Math.ceil((56 + work + length * 0.63) / 5)
  const finalDistance = distance(stops.at(-2)!, stops.at(-1)!)
  return {
    revision: 4,
    task,
    stops,
    limit,
    ...(optional ? { bypassBy: 31 + tier * 2 } : {}),
    ...(raid ? { requireRaider: true, extractionSeconds: 20 + Math.ceil(finalDistance / 2) } : {}),
    ...(roadblock
      ? {
          traffic: {
            twoCars: major,
            travel: [
              14 + Math.ceil(distance(stops[0], stops[1]) / 2),
              12 + Math.ceil(finalDistance / 2),
            ] as [number, number],
          },
        }
      : {}),
    ...(hunt ? { signal: { delay: Math.ceil(finalDistance / 3), length: 8, gap: 6, count: 3 } } : {}),
    ...(task === 'Supply drop' ? { flightSeconds: 21 + tier } : {}),
  }
}
