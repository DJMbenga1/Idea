import { distance, type Point } from './arena'
import { knownDown } from './cooperation'
import { roll } from './instinct'
import { seasoned } from './model'
import { send } from './momentum'
import type { Battle, Unit } from './sim'
import { patrolStance } from './stance'

// A push arrives together, a pincer closes from both sides at once and a
// second wave follows the first. Agreed beforehand, then kept to by men who
// only know what they can hear and what they have been told.
function attacking(b: Battle) {
  if (!seasoned(b) || !b.plan.mission.defend || b.plan.adversary) return
  return patrolStance(b.plan)
}

// Which part of the attack he belongs to.
function element(b: Battle, u: Unit) {
  if (u.mind.element != null) return u.mind.element
  const stance = patrolStance(b.plan)
  const men = b.units.filter((v) => v.side === 1)
  const i = men.indexOf(u)
  if (stance === 'Waves') u.mind.element = u.reserve ? 9 : i < Math.ceil(men.length / 2) ? 0 : 1
  else u.mind.element = stance === 'Pincer' ? i % 2 : 0
  return u.mind.element
}

// The last covered ground before the circle. The first there wait for the
// rest of their element, a pincer waits for its other arm and a second wave
// waits to hear the first. Nobody waits here longer than twelve seconds.
export function startLine(b: Battle, u: Unit): Unit | undefined {
  const stance = attacking(b)
  if (!stance || !u.side || b.war?.routed) return
  if (b.progress[0] >= 6 || u.mind.gathered > 12 || u.mind.errand) return
  const range = distance(u, b.center)
  if (range > 48 || range < 27) return
  const mine = element(b, u)
  const others = b.units.filter(
    (v) => v !== u && v.side === 1 && !v.reserve && !knownDown(u, v.s.id) && !v.mind.errand,
  )
  if (stance === 'Waves' && mine > 0) {
    const first = others.filter((v) => element(b, v) < mine)
    const opened = first.some((v) => v.lastShot > 0 && b.time - v.lastShot < 20 && distance(u, v) < 90)
    if (first.length && !opened) return first[0]
  }
  return others.find(
    (v) =>
      (stance === 'Pincer' || element(b, v) === mine) &&
      distance(v, b.center) > 48 &&
      distance(v, b.center) < 110 &&
      b.time - v.lastThreat > 5,
  )
}

// The men with the shorter walk start later, so an element arrives as one.
export function planStart(b: Battle) {
  const stance = attacking(b)
  if (!stance) return
  const men = b.units.filter((u) => u.side === 1 && !u.reserve && !u.mind.errand)
  const legs = new Map(
    men.map((u) => {
      let from: Point = u,
        sum = 0
      for (const p of b.paths.find(u, b.center)) {
        sum += distance(from, p)
        from = p
      }
      return [u, sum]
    }),
  )
  for (const u of men) {
    const wave = stance === 'Waves' ? element(b, u) : 0
    const mates = stance === 'Waves' ? men.filter((v) => element(b, v) === wave) : men
    const last = Math.max(...mates.map((v) => legs.get(v)!))
    const wait = Math.min(14, (last - legs.get(u)!) / 2.7) + (wave ? 22 : 0)
    if (wait < 1) continue
    u.mind.startAt = { at: wait + 1.5 * roll(b, u, 810), wave, goal: u.goal }
    u.goal = { x: u.x, y: u.y }
  }
}
// Once a second. The second wave goes when its time comes or when it hears
// the first one fighting. A man who meets somebody has started already.
export function runStart(b: Battle) {
  for (const u of b.units) {
    const m = u.mind,
      w = m.startAt
    if (!w || u.down) continue
    const heard =
      w.wave > 0 && m.heard.some((h) => h.cue !== 'Footsteps' && b.time - h.time < 12) && b.time > 8
    if (b.time < w.at && !heard && b.time - u.lastThreat > 2 && !m.contacts.some((c) => c.visible))
      continue
    m.startAt = undefined
    if (!b.war?.routed) send(b, u, m.word?.goal ?? w.goal)
    m.word = undefined
  }
}
