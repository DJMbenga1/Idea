import { Paths, type Box } from '../src/arena'
import { daylight } from '../src/environment'
import { campaignRules, type Rules } from '../src/model'
import { perceive, maintain } from '../src/perception'
import { defaults, toPlan } from '../src/scenario'
import { Battle, hz } from '../src/sim'
import { updateTeam } from '../src/team'

// Give both soldiers a personal sighting, then introduce the obstacles.
// Hold the enemy still and run the two allies, including movement, stance,
// perception, radio delays and live shot creation, without resolving impacts.
export function lane(side = 0, corner = false, rules: Rules = campaignRules) {
  const s = defaults(daylight)
  s.map = 0
  for (const t of s.teams) {
    t.roster.length = 2
    t.radio = 'Full'
    t.order = 'Balanced'
  }
  const b = new Battle(toPlan(s, true), rules)
  b.tick = 5 * hz
  const dir = side ? -1 : 1
  const [guard, mover] = b.units.filter((v) => v.side === side)
  const [enemy, other] = b.units.filter((v) => v.side !== side)
  other.reserve = true
  const x = 50,
    face = side ? Math.PI : 0
  const box: Box = {
    x: x + (side ? -2 : 1),
    y: corner ? 29.8 : 28,
    w: 1,
    d: 4,
    h: corner ? 2.3 : 1.27,
    kind: 'stone',
  }
  const next: Box = { x: x + (side ? -7 : 6), y: 33, w: 1, d: 4.0, h: 1.12, kind: 'wood' }
  const start: Box = { x: x + (side ? -2 : 1), y: 33.2, w: 1, d: 1.45, h: 1.12, kind: 'stone' }
  function terrain(...boxes: Box[]) {
    Object.assign(b.environment!, { site: 1, banks: [], boxes })
    b.paths = new Paths(boxes)
    b.boxes = boxes
    b.environment!.changed()
  }
  terrain()
  const set = (v: typeof guard, y: number, role: 'Mover' | 'Guard', trait: typeof guard.trait) => {
    Object.assign(v, {
      x,
      y,
      face,
      goal: { x: x + dir * 25, y },
      trait,
      post: undefined,
      nextCall: Infinity,
      advancing: false,
      moving: false,
      nextThink: 0,
    })
    v.s.role = role
  }
  set(guard, 30, 'Guard', 'Protective')
  set(mover, 35, 'Mover', 'Assertive')
  Object.assign(enemy, { x: x + dir * 21, y: 30, post: undefined, face: face + Math.PI })
  for (const v of [guard, mover]) perceive(b, v)
  b.tick += hz
  for (const v of [guard, mover]) perceive(b, v)
  const hide = (v: typeof guard, wall: Box) => {
    v.cover = { x: v.x, y: v.y }
    v.mind.coverGoal = v.goal
    v.mind.shelter = wall
    v.mind.coverKind = 'stone wall'
    v.mind.settledAt = b.time - 1
    v.leaveAt = b.time + 8
  }
  hide(guard, box)
  hide(mover, start)
  guard.stance = 'Prone'
  terrain(box, start, next)
  b.tick++
  maintain(b, guard)
  const tick = () => {
    b.tick++
    b.update(guard)
    if (b.signals.some((s) => s.kind === 'Cover')) b.update(mover)
    updateTeam(b, guard)
    updateTeam(b, mover)
  }
  return { b, guard, mover, enemy, tick, terrain, box, start, next }
}
