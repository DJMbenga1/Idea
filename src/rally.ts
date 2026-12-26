import { leaving } from './withdrawal'
import { distance } from './arena'
import { fieldRally } from './identity'
import { bond, takingRefuge } from './human'
import { clamp, last, seasoned } from './model'
import { experience } from './psychology'
import { confidenceIn, exchange, withinCall } from './social'
import { inCommand } from './squad'
import type { Battle, Unit } from './sim'

// Anybody with his own nerves in order can talk another man round.
const steady = (b: Battle, u: Unit) =>
  seasoned(b) &&
  !u.down &&
  !u.reserve &&
  !takingRefuge(u) &&
  !u.mind.throwing &&
  u.stress < 38 &&
  u.human.fear < 44 &&
  b.time - u.lastThreat > 0.8

function available(b: Battle, u: Unit) {
  const team = u.mind.team
  return (
    (b.commander(u.side) === u ? inCommand(b, u) : steady(b, u)) &&
    !u.pinned &&
    u.stunnedUntil <= b.time &&
    u.panickedUntil <= b.time &&
    !leaving(b, u) &&
    b.time - u.woundTime > 1 &&
    !u.drag &&
    !u.stair &&
    !u.aid &&
    !u.breach &&
    !u.reload &&
    !u.jam &&
    !u.burst &&
    !u.suppression &&
    !u.mind.refuge &&
    team.covering == null &&
    team.support == null &&
    team.duty == null &&
    u.human.response?.kind !== 'Reckless attack' &&
    !u.mind.contacts.some((c) => c.visible && distance(u, c) < 12)
  )
}

// A voice carries round a corner when the man is only a few steps away.
const besideHim = (b: Battle, u: Unit, v: Unit) =>
  seasoned(b) && distance(u, v) < 7 && !!u.lift === !!v.lift

function episode(b: Battle, leader: Unit, v: Unit) {
  const r = v.human.response
  if (
    !r ||
    r.until <= b.time ||
    v.down ||
    v.reserve ||
    v.stunnedUntil > b.time ||
    v.side !== leader.side ||
    v === leader ||
    v.human.steadied?.episode === r.at ||
    (!takingRefuge(v) && r.kind !== 'Panicking' && r.kind !== 'Frozen') ||
    !(withinCall(b, leader, v, distance(leader, v)) || besideHim(b, leader, v))
  )
    return
  return r
}

// The man beside him, a friend or an old hand will speak up when the leader
// is not near enough to do it.
function mayCall(b: Battle, u: Unit, v: Unit) {
  const leader = b.commander(u.side)
  if (distance(u, v) > 12) return false
  if (b.units.some((m) => m !== u && m.side === u.side && m.human.rally?.mate === v.s.id)) return false
  if (leader && leader !== v && available(b, leader) && withinCall(b, leader, v, distance(leader, v)))
    return false
  return (
    v.slot === (u.s.buddy ?? u.slot ^ 1) ||
    bond(b, u, v) >= 35 ||
    experience(u) >= 0.6 ||
    u.trait === 'Protective'
  )
}

// Commit to one person and one breakdown. Check the voice path and urgent
// duties throughout the call, even between decision scans.
export function rally(b: Battle, u: Unit, scanning: boolean) {
  const h = u.human,
    call = h.rally
  if (!call && (!scanning || b.time < (h.nextRally ?? 0))) return
  if (!available(b, u)) {
    h.rally = undefined
    return
  }
  const skill = u.s.stats.Leadership
  if (!call) {
    const delay = 1.15 - skill * 0.03
    let best = -Infinity
    for (const v of b.units) {
      const r = episode(b, u, v)
      const spare = seasoned(b) ? 0.6 : 0.7
      if (!r || r.until - b.time < delay + spare) continue
      if (b.commander(u.side) !== u && !mayCall(b, u, v)) continue
      const priority =
        (r.until - b.time) * 3 +
        v.human.fear * 0.08 +
        bond(b, u, v) * 0.05 -
        distance(u, v) * 0.55 +
        fieldRally(b.revision, u.s, bond(b, u, v))
      if (priority <= best) continue
      best = priority
      h.rally = { mate: v.s.id, name: last(v.s), episode: r.at, at: b.time, due: b.time + delay }
    }
    if (h.rally) {
      h.nextRally = b.time + 2
      u.aimed = u.mind.carryAim = 0
    }
    return
  }
  const v = b.units.find((v) => v.side === u.side && v.s.id === call.mate)
  const r = v && episode(b, u, v)
  if (!v || !r || r.at !== call.episode) {
    h.rally = undefined
    return
  }
  if (b.time < call.due) return
  h.rally = undefined
  // They still need time to collect themselves. A trusted leader helps
  // more, but cannot chain calls to instantly erase a breakdown.
  const effect = clamp(
    0.15 + 0.012 * skill + confidenceIn(v, u.s.id) * 0.0025 + (u.social?.values.Empathy ?? 50) * 0.001,
    0.2,
    0.68,
  )
  const left = r.until - b.time
  const saved = Math.min(left * effect, left - 0.55)
  if (saved <= 0) return
  r.until -= saved
  if (r.kind === 'Panicking' || r.kind === 'Frozen') v.panickedUntil = r.until
  v.stress *= 1 - effect * 0.42
  v.human.fear *= 1 - effect * 0.65
  v.human.steadied = { by: last(u.s), episode: r.at, at: b.time, saved }
  h.nextRally = b.time + 4
  if (u.social) u.social.nextCall = Math.max(u.social.nextCall, h.nextRally)
  if (v.social) v.social.nextCalm = Math.max(v.social.nextCalm, b.time + 6)
  const words = last(u.s) + ' steadied ' + call.name + ' · recovery ' + saved.toFixed(1) + ' s sooner.'
  exchange(b, u, v.s.id, 'Steadied teammate', words)
  exchange(b, v, u.s.id, 'Reassured', words, 2)
  b.log(words, u.side ? 'neutral' : 'good', u)
}
