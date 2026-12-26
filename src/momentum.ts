import { clear, distance, radius, type Point } from './arena'
import { lifelike } from './model'
import { envoyEscort, missionWindow } from './routeBattle'
import type { Battle, Unit } from './sim'
import { lying, patrolStance } from './stance'

// Rules that keep a battle moving. None of them apply to recordings made
// before v0.40.0, and none tell a soldier anything they could not know.

const present = (u: Unit) => !u.down && !u.reserve && u.convoyIndex == null

// Someone caught in a fire runs clear of it and then goes back to the job they
// had. Rewriting their goal used to leave them standing in a field for good.
export function escapeFire(b: Battle, u: Unit) {
  const fires = b.ordnance.fires.filter((f) => f.until > b.time)
  const inside = fires.find((f) => distance(u, f) < f.radius)
  if (inside && !u.escape) {
    const away = Math.atan2(u.y - inside.y, u.x - inside.x) || 0.2
    for (const turn of [0, 0.8, -0.8, 1.6, -1.6]) {
      const reach = inside.radius + 2.5
      const p: Point = {
        x: inside.x + Math.cos(away + turn) * reach,
        y: inside.y + Math.sin(away + turn) * reach,
      }
      if (u.lift) p.lift = u.lift
      if (!b.bounds.contains(p, 1) || !clear(b.boxes, p, p, 0, 0.42) || !b.paths.find(u, p).length)
        continue
      u.escape = p
      u.cover = undefined
      u.path = []
      break
    }
  }
  if (!u.escape) return
  u.state = 'Leaving fire'
  // Wait beside the flames rather than walking back through them.
  const ahead = u.cover ?? u.goal
  const step = Math.min(1, 6 / Math.max(0.1, distance(u, ahead)))
  const next = { x: u.x + (ahead.x - u.x) * step, y: u.y + (ahead.y - u.y) * step }
  const middle = { x: (u.x + next.x) / 2, y: (u.y + next.y) / 2 }
  if (fires.some((f) => [u, middle, next].some((p) => distance(p, f) < f.radius + 1.5))) return
  u.escape = undefined
  u.path = []
  u.nextThink = b.time
}

// The one person who can finish the current stop still goes without ammunition.
export function indispensable(b: Battle, u: Unit) {
  if (u === b.carrier) return true
  if (b.plan.mission.task === 'VIP protection' && !u.side && u === envoyEscort(b)) return true
  return !b.units.some((v) => v.side === u.side && present(v) && v.mag + v.ammo > 0)
}

export type Lull = { since: number; work: number; nearest: number; stage: number; standoff?: number }
export const quietStart = (): Lull => ({ since: 0, work: 0, nearest: Infinity, stage: 0 })

export function slot(b: Battle, u: Unit) {
  const p = { x: b.center.x + (u.side ? 3 : -3), y: b.center.y + ((u.slot % 5) - 2) * 2 }
  return clear(b.boxes, p, b.center, 0.1, 0.45) && b.paths.find(u, p).length ? p : { ...b.center }
}
export function send(b: Battle, u: Unit, goal: Point) {
  u.goal = goal
  u.path = []
  u.post = u.cover = u.mind.team.leg = undefined
  u.mind.perimeter = undefined
  u.nextThink = b.time
}

// Without a clock, two forces can wait for each other for ever. Called once a
// second. A quiet spell first sends both back to the job, then the patrol
// comes looking. The player's own standing order is never changed.
export function watchLull(b: Battle) {
  const { lull, war } = b
  if (!war || war.closing || b.plan.elimination) return
  const shot = b.units.some((u) => b.time - u.lastShot < 1.01)
  const allies = b.allies.filter(present)
  const work = b.leg * 100 + b.progress[0] - b.progress[1]
  const nearest = Math.min(...allies.map((u) => distance(u, b.center)))
  const moment = b.plan.operation ? missionWindow(b)?.kind : undefined
  const waiting = moment === 'quiet' || moment === 'car' || (b.dropAt ?? 0) > b.time
  const care = allies.some((u) => u.aid || u.drag)
  if (shot || waiting || care || Math.abs(work - lull.work) > 0.01 || nearest < lull.nearest - 3) {
    lull.since = b.time
    lull.stage = 0
    if (nearest < lull.nearest - 3 || Math.abs(work - lull.work) >= 50) lull.nearest = nearest
  }
  lull.work = work
  const quiet = b.time - lull.since
  if (quiet >= 25 && lull.stage < 1) {
    lull.stage = 1
    for (const u of allies) if (b.mode(u) !== 'Hold' && !u.target) send(b, u, slot(b, u))
  }
  if (quiet >= 40 && lull.stage < 2) {
    lull.stage = 2
    war.deploy(b, 1, 'Closing in')
    // A man on a post was told to stay there for longer than this.
    const posted = (u: Unit) => b.time < 75 && !!u.mind.stand && u.goal === u.mind.stand
    const patrol = b.units.filter((u) => u.side && present(u) && !posted(u))
    if (patrol.length && !war.routed) {
      for (const u of patrol) {
        const clue = u.mind.contacts[0] ?? u.mind.archive[0]?.point
        send(b, u, clue ? { x: clue.x, y: clue.y } : slot(b, u))
      }
      b.log('Patrol is moving on the circle', 'bad')
    }
    // Look again if nothing came of it.
    lull.since = b.time - 15
    lull.stage = 1
  }
  // Two guards who share a circle but cannot see each other start searching it.
  const inside = b.units.filter((u) => present(u) && !u.lift && distance(u, b.center) <= radius)
  const shared = inside.some((u) => u.side) && inside.some((u) => !u.side)
  if (!shared || shot) lull.standoff = undefined
  else lull.standoff ??= b.time
  if (!searching(b)) return
  const beat = Math.floor((b.time - lull.standoff!) / 6)
  for (const u of inside) {
    if (b.mode(u) === 'Hold' || u.target || b.time - lull.standoff! < 14) continue
    const angle = beat * (Math.PI / 2) + (u.side ? Math.PI : 0)
    const p = { x: b.center.x + Math.cos(angle) * 5, y: b.center.y + Math.sin(angle) * 5 }
    if (distance(u.goal, p) > 1 && clear(b.boxes, p, p, 0, 0.45) && b.paths.find(u, p).length)
      send(b, u, p)
  }
}
// A patrol lying in wait moves off once one of them has seen or heard the fight.
export function springTrap(b: Battle) {
  if (b.sprung || b.leg || !lying(patrolStance(b.plan))) return
  const patrol = b.units.filter((u) => u.side && present(u))
  const alert = patrol.some((u) => u.mind.contacts.some((c) => c.visible) || b.time - u.lastThreat < 1.5)
  if (!alert && b.time < 45) return
  b.sprung = true
  // Those who dug in fight from there. Leave them to their own judgment.
  if (patrolStance(b.plan) === 'Ambush') for (const u of patrol) send(b, u, slot(b, u))
}
// From v0.41.0 one man per side goes to look for himself (habits.ts).
export const searching = (b: Battle) =>
  !lifelike(b) && b.lull.standoff != null && b.time - b.lull.standoff >= 8

// Walking across a wide field tires people, but only a fight exhausts them.
export function marchingEffort(b: Battle, u: Unit) {
  if (b.revision < 65 || u.target || b.time - u.lastThreat <= 6) return 1
  return Math.min(1, Math.max(0.1, (60 - u.fatigue) / 35))
}
