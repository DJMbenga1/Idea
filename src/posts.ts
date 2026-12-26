import { distance, radius, sight, type Point } from './arena'
import { roll } from './instinct'
import { seasoned } from './model'
import { send, slot } from './momentum'
import { goAgain } from './patrolTactics'
import type { Battle, Unit } from './sim'
import { patrolStance } from './stance'

// A patrol that was there first keeps the ground it chose. It does not walk
// off the hill in the first second to stand in an empty circle.
function posted(b: Battle) {
  if (!seasoned(b)) return
  const { operation, mission } = b.plan
  const stance = patrolStance(b.plan)
  if (!operation || mission.defend || mission.rescue) return
  if (stance === 'Screen' || stance === 'Outposts' || stance === 'Depth' || stance === 'High ground')
    return stance
}
const present = (u: Unit) => u.side === 1 && !u.down && !u.reserve
const met = (b: Battle, u: Unit) =>
  b.time - u.lastThreat < 3 ||
  u.mind.contacts.some((c) => c.cue !== 'Fallen' && (c.visible || b.time - c.at < 6))

// Shooting, being shot at or looking after somebody.
const busy = (b: Battle, u: Unit) =>
  b.time - u.lastThreat < 3 ||
  !!u.aid ||
  u.mind.contacts.some(
    (c) =>
      c.cue !== 'Fallen' &&
      c.source === 'Sight' &&
      (c.visible || b.time - c.at < 4) &&
      distance(u, c) < 45,
  )

const watches = (b: Battle, p: Point) =>
  distance(p, b.center) < 60 && sight(b.boxes, b.terrain, p, b.center, 1.5, 1.2)
// A picket who cannot see the circle draws back only as far as he has to.
function drawBack(b: Battle, u: Unit): Point | undefined {
  const d = distance(u, b.center)
  for (const left of [54, 46, 38]) {
    if (left > d) continue
    for (const side of [0, 7, -7, 14, -14]) {
      const c = (u.x - b.center.x) / d,
        s = (u.y - b.center.y) / d
      const p = { x: b.center.x + c * left - s * side, y: b.center.y + s * left + c * side }
      if (b.bounds.contains(p, 4) && watches(b, p) && b.paths.find(u, p).length) return p
    }
  }
}

export function takePosts(b: Battle) {
  const stance = posted(b)
  if (!stance) return
  const men = b.units.filter((u) => u.side && !u.reserve && !u.mind.errand)
  // One or two garrison the circle. The rest stay where they can see it, and
  // the pairs sent forward stay where they are.
  const garrison = [...men]
    .sort((p, q) => distance(p, b.center) - distance(q, b.center) || p.slot - q.slot)
    .slice(0, men.length > 5 ? 2 : 1)
  for (const u of men) {
    if (garrison.includes(u)) continue
    const forward = stance === 'Outposts' && u.slot < men.length / 2
    const at = forward || stance === 'High ground' || watches(b, u) ? u : drawBack(b, u)
    if (at) u.goal = u.mind.stand = { x: at.x, y: at.y }
  }
}
// Once a second. Men who can see the enemy fight from where they are. The
// others come up when word reaches them, and everybody goes in when the squad
// is seen at the circle.
export function runPosts(b: Battle) {
  if (!posted(b) || b.leg || b.war?.routed) return
  const men = b.units.filter(present),
    state = b.garrison
  if (men.some((u) => met(b, u))) state.alarm ??= b.time
  const taken =
    state.alarm != null &&
    men.some((u) => u.mind.contacts.some((c) => b.time - c.at < 4 && distance(c, b.center) < radius + 3))
  if (taken) state.counter ??= b.time
  for (const u of men) {
    const m = u.mind
    if (!m.stand || u.goal !== m.stand) continue
    const wait = 0.8 + roll(b, u, 301) * 2
    if (state.counter != null) {
      const since = b.time - state.counter
      if (since < wait || (busy(b, u) && since < 15)) continue
    } else if (state.alarm != null) {
      // Whoever has nothing to shoot at closes up.
      if (met(b, u) || b.time - state.alarm < 1 + wait || distance(u, b.center) < 26) continue
    } else if (b.time < 75) continue
    m.stand = undefined
    send(b, u, slot(b, u))
  }
}

// News of a finished stage reaches the leader first, then the others.
export function tell(b: Battle, u: Unit, goal: Point) {
  const leader = b.commander(1)
  const heard = 1.2 + roll(b, leader ?? u, 400 + b.leg) * 1.8
  const passed =
    u === leader
      ? 0
      : 0.5 + (leader ? Math.min(60, distance(u, leader)) / 40 : 1) + roll(b, u, 410 + b.leg) * 1.5
  u.mind.word = { goal, at: b.time + heard + passed }
}
// Nobody turns his back on a man who is shooting at him to go somewhere else.
// After fifteen seconds he goes all the same.
export function hearWord(b: Battle) {
  for (const u of b.units) {
    const m = u.mind,
      w = m.word
    if (!w || !u.side) continue
    if (u.dead || b.war?.routed) {
      m.word = undefined
      continue
    }
    // A man who is down acts on it if he gets up.
    if (u.down) continue
    if (b.time < w.at || m.startAt) continue
    if (busy(b, u) && b.time < w.at + 15) continue
    m.word = m.stand = undefined
    m.gathered = 0
    send(b, u, w.goal)
    goAgain(b, u)
  }
}
