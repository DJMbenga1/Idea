import { distance, sight, type Point } from './arena'
import { roll } from './instinct'
import { seasoned } from './model'
import { stopNear } from './plays'
import { reaction } from './psychology'
import { speak } from './voice'
import type { Battle, Unit } from './sim'

// Nobody turns and runs on the same breath. The word reaches each man in his
// own time, a few stay to keep the enemy's heads down, and a broken patrol
// goes from one piece of cover to the next.
export type Leaving = {
  // When he goes. Until then he holds and fights.
  from: number
  rearguard?: boolean
  bursts: number
  off?: boolean
  // The next piece of cover on the way out.
  stop?: Point
  waits: number
}

const pullingOut = (b: Battle, u: Unit) => b.war?.retreat?.side === u.side
// True only for a man who is on his way out himself.
export function leaving(b: Battle, u: Unit) {
  if (!pullingOut(b, u)) return false
  const own = u.mind.leaving
  return !own || b.time >= own.from
}
export const covering = (b: Battle, u: Unit) => pullingOut(b, u) && !leaving(b, u)

const pressed = (b: Battle, u: Unit, seconds: number) =>
  b.time - u.lastThreat < seconds ||
  u.mind.contacts.some((c) => c.cue !== 'Fallen' && (c.visible || b.time - c.at < seconds))
// Somebody is after him, so he runs.
export const hunted = (b: Battle, u: Unit) => seasoned(b) && leaving(b, u) && pressed(b, u, 6)

// How long a shouted or radioed order takes to reach a man and sink in.
export function wordDelay(b: Battle, u: Unit, from: Unit | undefined, salt: number) {
  if (u === from) return 0.2 + reaction(u)
  const d = from ? distance(u, from) : 20
  const busy = u.pinned || u.panickedUntil > b.time ? 1.2 : u.aid || u.reload ? 0.8 : u.target ? 0.45 : 0
  const delay = 0.2 + Math.min(40, d) * 0.02 + reaction(u) + u.stress * 0.008 + busy
  return Math.min(3.2, delay + 0.7 * roll(b, u, salt))
}

const exit = (b: Battle, u: Unit): Point => ({
  x: u.side ? b.bounds.right - 3 : b.bounds.left + 3,
  y: Math.max(b.bounds.top + 4, Math.min(b.bounds.bottom - 4, u.y)),
})
function nearest(u: Unit, now: number, seconds: number) {
  return u.mind.contacts
    .filter((c) => c.cue !== 'Fallen' && (c.visible || now - c.at < seconds))
    .sort((a, c) => distance(u, a) - distance(u, c) || a.number - c.number)[0]
}

export function planWithdrawal(b: Battle, side: Unit['side']) {
  const leader = b.commander(side)
  const men = b.units.filter((u) => u.side === side && !u.down && !u.reserve)
  const salt = b.tick
  const behind = (u: Unit) => !!u.cover && distance(u, u.cover) < 0.4
  // Those who can cover the rest: in cover, unhurt, loaded and with a fresh
  // idea of where the enemy is, but not with him on top of them.
  const able = men.filter((u) => {
    const c = nearest(u, b.time, 6)
    return (
      behind(u) &&
      !u.pinned &&
      u.bleeding <= 0.2 &&
      u.mag >= 6 &&
      !u.reload &&
      !u.jam &&
      !!c &&
      distance(u, c) > 15
    )
  })
  const worth = (u: Unit) =>
    (u.target ? 5 : 0) + (u.s.role === 'Guard' ? 4 : 0) - u.human.fear * 0.08 + roll(b, u, salt + 3)
  const rear = new Set(
    men.length < 3
      ? []
      : able.sort((a, c) => worth(c) - worth(a) || a.slot - c.slot).slice(0, Math.floor(men.length / 2)),
  )
  for (const u of men) {
    // A man caught in the open has no use for the rest of the sentence.
    const word =
      behind(u) || !pressed(b, u, 3)
        ? wordDelay(b, u, leader, salt)
        : 0.15 + reaction(u) + 0.35 * roll(b, u, salt)
    const rearguard = rear.has(u)
    u.mind.leaving = {
      from: b.time + word + (rearguard ? 2 + roll(b, u, salt + 1) : 0),
      rearguard,
      bursts: 0,
      waits: 0,
    }
  }
  if (leader) speak(b, leader, 'back')
}

// Called every tick while a side pulls out.
export function followWithdrawal(b: Battle) {
  const rout = !!b.war?.retreat?.rout
  for (const u of b.units) {
    const own = u.mind.leaving
    if (!own || u.down || u.reserve || !pullingOut(b, u)) continue
    if (!leaving(b, u)) {
      if (own.rearguard) keepHeadsDown(b, u, own)
      continue
    }
    if (!own.off) {
      own.off = true
      u.goal = exit(b, u)
      u.path = []
      u.post = u.cover = undefined
      u.mind.perimeter = undefined
      u.suppression = undefined
      u.nextThink = b.time
    }
    if (rout) stopToStop(b, u, own)
  }
}

function keepHeadsDown(b: Battle, u: Unit, own: Leaving) {
  if (
    u.target ||
    u.suppression ||
    own.bursts >= 3 ||
    u.moving ||
    u.reload ||
    u.jam ||
    u.mag < 5 ||
    u.cool > 0
  )
    return
  const c = nearest(u, b.time, 8)
  if (!c || c.visible || distance(u, c) < 12) return
  if (!sight(b.boxes, b.terrain, u, c, 1.5, 1.2)) return
  own.bursts++
  u.suppression = { x: c.x, y: c.y, height: 1.15, until: b.time + 2, remaining: 3, agreed: true }
}

// Straight home while nobody is about. With somebody after him he makes for
// the next cover, gets his breath and looks back once before going on.
function stopToStop(b: Battle, u: Unit, own: Leaving) {
  if (own.stop && distance(u, own.stop) < 0.8) {
    own.stop = undefined
    const c = nearest(u, b.time, 6)
    if (c && distance(u, c) > 18 && own.waits < 3 && !u.pinned) {
      own.waits++
      own.off = false
      own.rearguard = u.mag >= 5
      own.bursts = 1
      own.from = b.time + 1.2 + 1.4 * roll(b, u, b.tick + own.waits)
      u.nextThink = b.time
      return
    }
    u.goal = exit(b, u)
    u.path = []
  }
  if (own.stop || b.tick % 10 !== u.slot % 10 || !hunted(b, u)) return
  const home = exit(b, u),
    c = nearest(u, b.time, 6),
    left = distance(u, home)
  if (!c || left < 22) return
  const at = { x: u.x + ((home.x - u.x) * 16) / left, y: u.y + ((home.y - u.y) * 16) / left }
  const taken = b.units.flatMap((v) =>
    v !== u && v.side === u.side && v.mind.leaving?.stop ? [v.mind.leaving.stop] : [],
  )
  const stop = stopNear(b, u, at, c, taken)
  if (!stop || distance(stop, home) > left - 6 || !b.paths.find(u, stop).length) return
  own.stop = u.goal = stop
  u.path = []
}
