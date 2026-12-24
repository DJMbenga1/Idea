import { clear, distance, elevation, sight, type Point } from './arena'
import { random, type Plan, type Route } from './model'
import type { Battle } from './sim'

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
function patrolPositions(b: Battle, count: number) {
  const { mission, adversary } = b.plan
  const { height, top, right } = b.bounds
  const rand = random(mission.seed ^ 0x8abb2619)
  const flank = approach(adversary?.route ?? mission.patrol)
  const lane = 35 + flank * height * 0.24
  const west = mission.defend ? 57 : 66
  const candidates: { p: Point; score: number }[] = []
  function assess(p: Point, cover: number) {
    if (p.x < west || p.x > right - 5 || !b.bounds.contains(p, 3) || !clear(b.boxes, p, p, 0, 0.55))
      return
    if (b.plan.operation) {
      if (distance(p, b.center) < 26) return
      if (
        (b.plan.operation.revision ?? 0) >= 4 &&
        b.plan.mission.defend &&
        b.plan.operation.stops.some((s) => distance(p, s) < 26)
      )
        return
    }
    const high = elevation(b.terrain, p.x, p.y)
    const watches = sight(b.boxes, b.terrain, p, b.center, 1.55, 1.3)
    candidates.push({ p, score: cover + Math.min(high, 3) * 1.2 + Number(watches) * 3 + rand() * 5 })
  }
  // Sample the sheltered side of standing cover and the open ridge line.
  for (const o of b.boxes) {
    if (o.upper || o.part || o.x < west - 8) continue
    assess({ x: o.x + o.w + 1, y: o.y + o.d / 2 }, o.kind === 'tree' ? 2 : 4)
  }
  for (let i = 0; i < 90; i++)
    assess({ x: west + rand() * (right - 5 - west), y: top + 4 + rand() * (height - 8) }, 0)
  const occupied: Point[] = []
  for (let i = 0; i < count; i++) {
    // The lead element follows the approach reported on shortwave.
    // Other patrols screen the checkpoints from cover.
    const guard = b.plan.operation?.stops[i % 3]
    const targetY =
      i === 0
        ? lane
        : (guard?.y ??
          (i % 3 === 1
            ? 35 + (flank || (rand() < 0.5 ? 1 : -1)) * height * 0.3
            : i % 3 === 2
              ? 70 - lane
              : 35))
    const targetX = guard
      ? Math.max(west + 5, guard.x + 18)
      : west + (right - 5 - west) * [0.25, 0.6, 0.85][i % 3]
    const ranked = candidates
      .map(({ p, score }) => {
        const gap = occupied.reduce((n, q) => Math.min(n, distance(p, q)), height)
        return {
          p,
          gap,
          value:
            score -
            Math.abs(p.y - targetY) * 0.28 -
            Math.abs(p.x - targetX) * 0.13 +
            Math.min(gap, 18) * 0.32,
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
        .filter((p) => clear(b.boxes, p, p, 0, 0.55) && b.paths.find(p, b.center).length)
        .map((p) => ({ p, gap: occupied.reduce((min, q) => Math.min(min, distance(p, q)), height) }))
        .sort((a, c) => c.gap - a.gap)[0]
      if (!fallback || fallback.gap < 2) throw new Error('No accessible patrol position')
      occupied.push(fallback.p)
    }
  }
  return occupied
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
  const patrol = patrolPositions(b, enemy.length)
  enemy.forEach((u, i) => Object.assign(u, patrol[i]))
  for (const side of [0, 1]) {
    const reserves = b.units.filter((u) => u.side === side && u.reserve)
    for (const [i, u] of reserves.entries()) {
      u.x = u.side ? b.bounds.right - 2 : b.bounds.left + 2
      u.y = 35 + (reserves.length > 6 ? i - (reserves.length - 1) / 2 : (u.slot % 6) - 2.5) * 4
    }
  }
}
