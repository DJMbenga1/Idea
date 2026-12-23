// Intent belongs to one shooter, one target and one particular round. A
// crossing teammate hit by that round is still an accidental casualty.
import { distance, sight } from './arena'
import { gaze, eyeHeight } from './body'
import { visibleFraction } from './environment'
import { takingRefuge } from './human'
import { last } from './model'
import { senses, blockedPoint } from './perception'
import { shotHeight } from './posture'
import { acted, reasonToIntervene, relation } from './resolve'
import { confidenceIn } from './social'
import type { Battle, Unit } from './sim'

export type Decision = {
  peer: number
  since: number
  aim: number
  tick: number
  outcome?: 'Stopped' | 'Fired'
  intervention?: { by: number; accepted: boolean; reason: string }
  witnesses?: number[]
  hit?: boolean
}

function sees(b: Battle, u: Unit, v: Unit) {
  if (u.down || u.reserve || v.down || v.reserve || v.evacuatedAt != null || v.human.surrendered)
    return false
  const d = distance(u, v)
  const { half, range } = senses(u)
  if (d > 18 || Math.cos(Math.atan2(v.y - u.y, v.x - u.x) - gaze(u)) < Math.cos(half)) return false
  const a = eyeHeight(u, b.time),
    z = eyeHeight(v, b.time)
  return sight(b.boxes, b.terrain, u, v, a, z) && d <= range * visibleFraction(b, u, v, a, z)
}

export function standDown(b: Battle, u: Unit, why: string) {
  const choice = u.feud
  if (!choice || choice.outcome) return
  choice.outcome = 'Stopped'
  acted(b, u, choice.peer, 'Lowered weapon', why)
  u.nextThink = b.time
}

// At most one decision in a battle. No per-frame dice and no live access
// to the other man's feelings. A quiet patrol supplies no breaking point.
export function feudTarget(b: Battle, u: Unit, scanning: boolean) {
  const ties = u.reflection?.ties
  if (!ties || !u.social || u.side || u.feud?.outcome) return
  if (!u.feud && (!scanning || (u.stress < 24 && b.time - u.lastThreat > 3 && !u.friendlyHits.length)))
    return
  if (
    b.war?.retreat ||
    u.human.rally ||
    u.pinned ||
    u.panickedUntil > b.time ||
    u.duckUntil > b.time ||
    takingRefuge(u) ||
    u.mind.refuge ||
    u.drag ||
    u.aid ||
    u.reload ||
    u.jam ||
    !u.chamber ||
    !u.inserted ||
    u.burst ||
    u.cool > 0 ||
    u.suppression ||
    u.mind.team.covering != null ||
    (u.mind.duckBack && b.time < u.mind.duckBack.until) ||
    (u.feud && b.tick > u.feud.tick + 1)
  ) {
    standDown(b, u, '“Something broke the spell. I put the rifle down.”')
    return
  }
  if (!u.feud) {
    const seen = u.mind.allies
      .filter((a) => relation(u, a.id)?.feud)
      .sort((a, z) => relation(u, z.id)!.heat! - relation(u, a.id)!.heat! || a.id - z.id)[0]
    if (!seen) return
    const v = b.allies.find((x) => x.s.id === seen.id)
    if (!v || !sees(b, u, v)) return
    const tie = relation(u, seen.id)!
    const values = u.social.values
    const impulse =
      tie.heat! +
      u.stress * 0.55 +
      (u.friendlyHits.includes(seen.id) ? 24 : 0) +
      (u.s.history?.resentment[seen.id] ?? 0) * 0.24 +
      (u.s.outlook?.strain ?? 0) * 0.18 +
      (50 - (u.social.trust[seen.id] ?? 50)) * 0.35 +
      values.Initiative * 0.12
    const restraint =
      62 +
      ties.discipline * 1.7 +
      values.Empathy * 0.36 +
      values.Cooperation * 0.2 +
      u.s.stats.Composure * 0.95 +
      (tie.loyalty ?? 0) * 6
    u.feud = { peer: seen.id, since: b.time, aim: 0, tick: b.tick }
    if (impulse < restraint) {
      standDown(
        b,
        u,
        tie.cause +
          '. “I had ' +
          seen.name +
          ' in my sights. For a second I wanted to. Then I let him pass.”',
      )
      return
    }
    u.aimed = u.mind.carryAim = 0
    acted(
      b,
      u,
      seen.id,
      'Aimed at teammate',
      tie.cause + '. Turned his weapon toward ' + seen.name + '.',
    )
  }
  const choice = u.feud
  choice.tick = b.tick
  const target = b.allies.find((v) => v.s.id === choice.peer)
  if (!target || !sees(b, u, target) || b.time - choice.since > 2.5) {
    standDown(b, u, '“I lost sight of him. By the time I looked again I didn’t want to do it.”')
    return
  }
  return target
}

// Calling out takes attention away from the fight. The first person willing
// and able to speak gets one chance. Being close to the target gives someone
// a reason to try, but says nothing about the shooter's willingness to listen.
function callOut(b: Battle, u: Unit, v: Unit) {
  const volunteers = b.allies.flatMap((w) => {
    if (
      w === u ||
      w === v ||
      !w.social ||
      w.drag ||
      w.aid ||
      w.pinned ||
      w.human.rally ||
      w.human.surrendered ||
      w.stunnedUntil > b.time ||
      w.panickedUntil > b.time ||
      w.duckUntil > b.time ||
      (w.feud && !w.feud.outcome) ||
      w.cool > 0 ||
      w.burst ||
      distance(w, u) > 10 ||
      !sees(b, w, u) ||
      !sees(b, w, v)
    )
      return []
    const friend = reasonToIntervene(w.reflection?.ties, u.s.id, v.s.id)
    if (!friend) return []
    const score =
      friend.loyalty * 5 +
      w.s.stats.Composure +
      w.s.stats.Leadership +
      w.social.values.Initiative * 0.2 +
      w.social.values.Empathy * 0.15 -
      w.stress * 0.45 -
      distance(w, u)
    if (score < 35) return []
    return [{ w, score, reason: friend.name + ' · “' + friend.reason + '.”' }]
  })
  const first = volunteers.sort((a, z) => z.score - a.score || a.w.s.id - z.w.s.id)[0]
  if (!first) return false
  const { w, reason } = first
  const tie = relation(u, w.s.id)
  const influence =
    confidenceIn(u, w.s.id) +
    (tie?.loyalty ?? 0) * 4 +
    w.s.stats.Leadership -
    (tie?.heat ?? 0) * 0.6 +
    u.s.stats.Composure
  const resistance =
    52 + u.stress * 0.65 + relation(u, v.s.id)!.heat! * 0.23 + (u.friendlyHits.includes(v.s.id) ? 20 : 0)
  const accepted = influence >= resistance
  u.feud!.intervention = { by: w.s.id, accepted, reason }
  w.aimed = w.mind.carryAim = 0
  w.cool = 0.65
  const line = '“' + last(u.s) + '! Look at me. Put it down.”'
  acted(b, w, u.s.id, 'Called out', reason + ' ' + line)
  b.log(
    b.name(w) + ' · ' + line + (accepted ? ' Rifle lowered.' : ' No response.'),
    accepted ? 'good' : 'bad',
    w,
  )
  if (!accepted) {
    acted(
      b,
      u,
      w.s.id,
      'Ignored warning',
      '“I heard ' + last(w.s) + '. I knew exactly what he was asking.”',
    )
    return false
  }
  standDown(b, u, '“It was ' + last(w.s) + ' saying my name. I could hear how scared he was.”')
  u.state = 'Lowered weapon'
  u.cool = 0.65
  return true
}

export function aimedAtAlly(b: Battle, u: Unit, v: Unit, aligned: boolean, dt: number) {
  const choice = u.feud!
  u.state = 'Aiming at ' + last(v.s)
  choice.aim = aligned ? choice.aim + dt : 0
  if (b.revision >= 55 && choice.aim >= 0.25 && !choice.intervention && callOut(b, u, v)) return false
  const needed =
    0.85 + u.stress * 0.005 + u.pain * 0.006 + (u.moving ? 0.22 : 0) - u.s.stats.Marksmanship * 0.018
  if (choice.aim < needed) return false
  const height = shotHeight(b, u, v)
  if (height == null || blockedPoint(b, u, v, height, u, v)) {
    standDown(b, u, '“I couldn’t get a clear shot. It gave me time to think.”')
    return false
  }
  return true
}

export function turnedOn(b: Battle, u: Unit, v: Unit) {
  const choice = u.feud!
  choice.outcome = 'Fired'
  const detail =
    'Aimed at ' + last(v.s) + ' and fired deliberately. Grievance · ' + relation(u, v.s.id)!.cause + '.'
  acted(b, u, v.s.id, 'Turned on teammate', detail)
  b.log(b.name(u) + ' · ' + detail, 'bad', u)
  choice.witnesses = []
  for (const w of b.allies) {
    if (w === u || w === v || !sees(b, w, u) || !sees(b, w, v)) continue
    choice.witnesses.push(w.s.id)
    acted(b, w, u.s.id, 'Witnessed attack', 'Saw ' + last(u.s) + ' turn and fire at ' + last(v.s) + '.')
  }
  u.state = 'Fired at ' + last(v.s)
  u.nextThink = b.time
}
