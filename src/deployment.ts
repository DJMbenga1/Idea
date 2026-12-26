import { clear, distance, elevation, sight, type Point } from './arena'
import { inWater } from './battlefield'
import { random, type Plan, type Route, seasoned } from './model'
import type { Battle } from './sim'
import { likes, startingPost } from './patrolTactics'
import { heldStop, patrolStance } from './stance'

export type Intelligence = 0 | 1 | 2
export function radioFix(plan: Plan, installed = false) {
  return (
    installed &&
    plan.team.slice(0, plan.team.length - plan.reserve).filter((s) => s.equipment?.radio).length >= 2
  )
}
export function surveyIntel(plan: Plan, local = false, watch = false, installed = false): Intelligence {
  if (plan.adversary) return 2
  const reports = Number(local) + Number(watch) + Number(radioFix(plan, installed))
  return reports >= 2 ? 2 : reports ? 1 : 0
}
export function patrolSurvey(b: Battle, intel: Intelligence) {
  if (!intel) return []
  const positions = b.units.filter((u) => u.side && !u.reserve).map(({ x, y }) => ({ x, y }))
  if (intel === 2) return positions
  // A single report identifies occupied grid squares, never the number
  // of soldiers in one square or their exact distance from its centre.
  const cells = new Map<string, Point>()
  for (const p of positions) {
    const x = Math.floor((p.x - b.bounds.left) / 20) * 20 + b.bounds.left + 10
    const y = Math.floor((p.y - b.bounds.top) / 20) * 20 + b.bounds.top + 10
    cells.set(x + ',' + y, { x, y })
  }
  return [...cells.values()]
}

export function deploymentStrip(b: Battle) {
  const { left, top, bottom } = b.bounds
  // Let the squad deploy in the new western approaches without moving
  // the forward line back from the ambulance or the first checkpoint.
  const front = b.plan.mission.rescue ? 10 : 16
  return {
    left: left + 5,
    right: b.plan.field?.expanded ? front : Math.min(front, left + 0.26 * b.bounds.width),
    top: top + 3,
    bottom: bottom - 3,
  }
}

export function placementError(b: Battle, p: Point, others: Point[]) {
  const zone = deploymentStrip(b)
  if (!(p.x >= zone.left && p.x <= zone.right && p.y >= zone.top && p.y <= zone.bottom) || p.lift)
    return 'Choose a position inside the gold strip.'
  if (others.some((q) => distance(p, q) < 2)) return 'Leave 2 m between operators.'
  if (!clear(b.boxes, p, p, 0, 0.55)) return 'Blocked by cover. Choose open ground.'
  if (inWater(b.environment?.land, p, 0.6)) return 'Choose dry ground.'
  if (!b.paths.find(p, b.center).length) return 'No route to the objective.'
}

function nearestFree(b: Battle, target: Point, used: Point[]) {
  if (!placementError(b, target, used)) return target
  const zone = deploymentStrip(b)
  const choices: Point[] = []
  for (let y = zone.top + 1; y < zone.bottom; y += 3)
    for (let x = zone.left + 1; x < zone.right; x += 3) choices.push({ x, y })
  return choices
    .sort((a, c) => distance(a, target) - distance(c, target))
    .find((q) => !placementError(b, q, used))
}

export function fillPositions(b: Battle, placed: (Point | undefined)[]) {
  const result = placed.slice()
  const used = placed.filter((p): p is Point => !!p)
  for (const [i, u] of b.units.filter((u) => !u.side && !u.reserve && u.convoyIndex == null).entries()) {
    if (result[i]) continue
    const p = nearestFree(b, { x: u.x, y: u.y }, used)
    if (p) {
      result[i] = p
      used.push(p)
    }
  }
  return result
}

function approach(route?: Route) {
  return route === 'North' ? -1 : route === 'South' ? 1 : 0
}

// Generate the patrol from the signed mission alone. No player coordinates,
// UI state or draws from the combat random stream affect the result.
function patrolPositions(b: Battle, men: Battle['units']) {
  const count = men.length
  const { mission, adversary } = b.plan
  const { height, top, right } = b.bounds
  const rand = random(mission.seed ^ 0x8abb2619)
  const flank = approach(adversary?.route ?? mission.patrol)
  const lane = 35 + flank * height * 0.24
  const ground = !!b.plan.field?.ground
  // Whoever holds a stop first must be able to walk there before the patrol.
  const squad = { x: 12, y: 35 }
  const stance = patrolStance(b.plan)
  const gap =
    ground && (mission.defend || mission.rescue)
      ? Math.max(55, distance(squad, b.center) + 22)
      : ground
        ? // Those who dug in are already around the stop they mean to keep.
          stance === 'Strongpoint'
          ? 10
          : 34
        : 26
  const west = ground ? (mission.defend || mission.rescue ? 44 : 62) : mission.defend ? 57 : 66
  const candidates: { p: Point; score: number; high: number; watches: boolean }[] = []
  function assess(p: Point, cover: number) {
    if (p.x < west || p.x > right - 5 || !b.bounds.contains(p, 3) || !clear(b.boxes, p, p, 0, 0.55))
      return
    if (inWater(b.environment?.land, p, 0.6)) return
    if (ground && (distance(p, squad) < 62 || distance(p, b.center) < gap)) return
    if (b.plan.operation) {
      if (distance(p, b.center) < Math.min(gap, 26)) return
      if (
        (b.plan.operation.revision ?? 0) >= 4 &&
        b.plan.mission.defend &&
        b.plan.operation.stops.some((s) => distance(p, s) < 26)
      )
        return
    }
    const high = elevation(b.terrain, p.x, p.y)
    const watches = sight(b.boxes, b.terrain, p, b.center, 1.55, 1.3)
    // Nobody should be shot at before the squad has taken its first steps.
    const exposed = ground && distance(p, squad) < 100 && sight(b.boxes, b.terrain, p, squad, 1.6, 1.4)
    candidates.push({
      p,
      high,
      watches,
      score: cover + Math.min(high, 3) * 1.2 + Number(watches) * 3 + rand() * 5 - Number(exposed) * 14,
    })
  }
  // Sample the sheltered side of standing cover and the open ridge line.
  for (const o of b.boxes) {
    if (o.upper || o.part || o.x < west - 8) continue
    assess({ x: o.x + o.w + 1, y: o.y + o.d / 2 }, o.kind === 'tree' ? 2 : 4)
  }
  for (let i = 0; i < 90; i++)
    assess({ x: west + rand() * (right - 5 - west), y: top + 4 + rand() * (height - 8) }, 0)
  const occupied: Point[] = []
  const stops = b.plan.operation?.stops ?? [b.center]
  // Older plans must draw the same numbers as before.
  const side = flank || (stance && rand() < 0.5 ? 1 : -1)
  // Where each man of a patrol with a common plan would like to stand.
  function post(i: number): Point | undefined {
    const first = stops[0]
    const row = (i % 5) - 2
    if (stance === 'Ambush')
      return { x: first.x + 26 + (i % 3) * 5, y: first.y + (i % 2 ? -1 : 1) * (14 + (i % 3) * 5) }
    if (stance === 'Strongpoint') {
      const keep = heldStop(stops)
      const angle = (i * Math.PI * 2) / Math.max(3, count) + 0.5
      return { x: keep.x + Math.cos(angle) * 11, y: keep.y + Math.sin(angle) * 11 }
    }
    if (stance === 'Sweep')
      return { x: first.x + 42 + (i % 2) * 5, y: 35 + side * height * 0.33 + row * 6 }
    if (stance === 'Push') return { x: first.x + 58 + (i % 2) * 5, y: first.y + row * 6 }
    if (stance === 'Outposts')
      // Pairs well forward, and the rest waiting behind them.
      return i < count / 2
        ? { x: first.x + 28, y: first.y + ((i >> 1) % 2 ? -1 : 1) * height * 0.24 + (i % 2) * 6 }
        : { x: first.x + 58, y: first.y + row * 6 }
    if (stance === 'Depth' || stance === 'Waves')
      return {
        x: first.x + (stance === 'Depth' ? 30 : 44) + (i % 3) * 14,
        y: first.y + (Math.floor(i / 3) - (Math.ceil(count / 3) - 1) / 2) * 11 + (i % 3) * 4,
      }
    if (stance === 'High ground') return { x: first.x + 40, y: first.y + row * 9 }
    if (stance === 'Pincer')
      return { x: first.x + 50 + (i % 3) * 5, y: first.y + (i % 2 ? -1 : 1) * height * 0.3 }
  }
  for (let i = 0; i < count; i++) {
    const wanted = startingPost(b, men[i], i, stops[0], stance) ?? post(i)
    // The lead element follows the approach reported on shortwave.
    // Other patrols screen the checkpoints from cover.
    const guard = b.plan.operation?.stops[i % 3]
    const targetY =
      wanted?.y ??
      (i === 0
        ? lane
        : (guard?.y ??
          (i % 3 === 1
            ? 35 + (flank || (rand() < 0.5 ? 1 : -1)) * height * 0.3
            : i % 3 === 2
              ? 70 - lane
              : 35)))
    const targetX = wanted
      ? Math.max(west, Math.min(right - 8, wanted.x))
      : guard
        ? Math.max(west + 5, guard.x + 18)
        : west + (right - 5 - west) * [0.25, 0.6, 0.85][i % 3]
    const ranked = candidates
      .map(({ p, score, high, watches }) => {
        const gap = occupied.reduce((n, q) => Math.min(n, distance(p, q)), height)
        return {
          p,
          gap,
          value:
            score -
            Math.abs(p.y - targetY) * 0.28 -
            Math.abs(p.x - targetX) * 0.13 +
            Math.min(gap, 18) * 0.32 +
            likes(men[i], stance, high, watches),
        }
      })
      .sort((a, c) => c.value - a.value)
    const chosen = ranked.find(({ p, gap }) => gap >= 5 && b.paths.find(p, b.center).length)
    // The eastern entry lane is always clear, including in edited maps.
    if (chosen) occupied.push(chosen.p)
    else {
      const fallback = Array.from({ length: Math.floor((height - 8) / 5) + 1 }, (_, row) => ({
        x: right - 4,
        y: top + 4 + row * 5,
      }))
        .filter(
          (p) =>
            !inWater(b.environment?.land, p, 0.6) &&
            clear(b.boxes, p, p, 0, 0.55) &&
            b.paths.find(p, b.center).length,
        )
        .map((p) => ({ p, gap: occupied.reduce((min, q) => Math.min(min, distance(p, q)), height) }))
        .sort((a, c) => c.gap - a.gap)[0]
      if (!fallback || fallback.gap < 2) throw new Error('No accessible patrol position')
      occupied.push(fallback.p)
    }
  }
  return occupied
}

// Bring a relief force in a short walk from the fighting, on its own side and
// out of everyone's sight. On wide ground it would otherwise arrive too late.
export function approachBy(b: Battle, side: 0 | 1, waiting: Battle['units']) {
  const rivals = b.units.filter((u) => u.side !== side && !u.down && !u.reserve)
  // Start from the direction the force came from, then try the flanks.
  // A patrol's reserve goes round the side where its leader has met nobody.
  const boss = seasoned(b) && side ? b.commander(1) : undefined
  const met = boss && !boss.down ? boss.mind.contacts.find((c) => b.time - c.at < 20) : undefined
  const home = side ? (met ? (met.y > b.center.y ? -0.7 : 0.7) : 0) : Math.PI
  const placed: Point[] = []
  const free = (p: Point, gap: number) =>
    b.bounds.contains(p, 4) &&
    clear(b.boxes, p, p, 0, 0.5) &&
    !inWater(b.environment?.land, p, 0.6) &&
    placed.every((q) => distance(p, q) >= gap) &&
    rivals.every(
      (u) => distance(u, p) > 40 && (distance(u, p) > 60 || !sight(b.boxes, b.terrain, u, p, 1.6, 1.5)),
    )
  let entry: Point | undefined
  search: for (const far of [46, 54, 40, 64])
    for (let i = 0; i < 9; i++) {
      const angle = home + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.35
      // Never from behind the squad.
      if (met && Math.cos(angle) < 0.15) continue
      const p = { x: b.center.x + Math.cos(angle) * far, y: b.center.y + Math.sin(angle) * far }
      if (!free(p, 0) || !b.paths.find(p, b.center).length) continue
      entry = p
      break search
    }
  // Nobody is teleported away from a closer position than the new one.
  if (!entry || waiting.every((u) => distance(u, b.center) <= distance(entry, b.center))) return
  for (const u of waiting) {
    for (let i = 0; i < 24; i++) {
      const p = { x: entry.x + ((i % 5) - 2) * 2.2, y: entry.y + (Math.floor(i / 5) - 2) * 2.2 }
      if (!free(p, 2) || !clear(b.boxes, entry, p, 0.1, 0.4)) continue
      placed.push(p)
      Object.assign(u, p)
      break
    }
    u.path = []
    u.goal = { ...b.center }
  }
}

export function deployField(b: Battle) {
  const { field, route } = b.plan
  if (!field) return
  const squad = b.units.filter((u) => !u.side && !u.reserve && u.convoyIndex == null)
  const zone = deploymentStrip(b)
  const placed: Point[] = []
  const center = 35 + approach(route) * b.bounds.height * 0.2
  for (const [i, u] of squad.entries()) {
    const p = field.positions?.[i]
    const target = {
      x: zone.right - 4 - Math.floor(i / 6) * 3,
      y: center + ((i % 6) - (Math.min(6, squad.length) - 1) / 2) * 4,
    }
    const spot = p && !placementError(b, p, placed) ? p : nearestFree(b, target, placed)
    if (!spot) throw new Error('No accessible squad deployment position')
    u.x = spot.x
    u.y = spot.y
    placed.push(spot)
  }
  const enemy = b.units.filter((u) => u.side && !u.reserve)
  const patrol = patrolPositions(b, enemy)
  enemy.forEach((u, i) => Object.assign(u, patrol[i]))
  for (const side of [0, 1]) {
    const reserves = b.units.filter((u) => u.side === side && u.reserve)
    for (const [i, u] of reserves.entries()) {
      u.x = u.side ? b.bounds.right - 2 : b.plan.field?.ground ? zone.left + 1 : b.bounds.left + 2
      u.y = 35 + (reserves.length > 6 ? i - (reserves.length - 1) / 2 : (u.slot % 6) - 2.5) * 4
    }
  }
}
