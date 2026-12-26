import { gravity, kneels, unsettle } from './habits'
import { fleeing, roll, running } from './instinct'
import { considerFlank, travelDirection } from './attention'
import { incomingRecall, traumaReminder } from './outlook'
import { nearbySupport } from './social'
import { alarm as startle, checkNerve, takingRefuge } from './human'
import { shareMagazine } from './feed'
import { inCommand, updateSquad } from './squad'
import { observeFire, takeFire, underFire } from './firePressure'
import { staysLow, watched } from './lowWalk'
import { duckBack } from './duckBack'
import { checkCover, shotHeight } from './posture'
import { clear, distance, sight, type Point } from './arena'
import { weaponFamily, clamp, last, lifelike, seasoned } from './model'
import { eyeHeight } from './body'
import { changeStance } from './care'
import { blocked, currentContact, experience, perceive, incoming, reaction, note } from './perception'
import { hearVoices } from './hearing'
import { updateFireteam } from './fireteam'
import { decide } from './judgment'
import type { Battle, Unit } from './sim'
export { hear, blocked } from './perception'

export function turn(u: Unit, point: Point | undefined, dt: number, scanning = false) {
  if (!point) return true
  const desired = Math.atan2(point.y - u.y, point.x - u.x)
  const delta = Math.atan2(Math.sin(desired - u.face), Math.cos(desired - u.face))
  const step =
    dt *
    (3 + u.s.stats.Awareness * 0.14) *
    (u.stance === 'Prone' ? 0.58 : 1) *
    (1 - u.pain * 0.003) *
    (0.8 + u.balance * 0.2)
  if (u.mind.headTurn != null) {
    // Lead with the eyes. During a running scan keep the torso closer to
    // the route. Aimed fire still requires the weapon to finish turning.
    const limit = u.stance === 'Prone' ? 0.52 : 0.96
    const m = u.mind
    const head = u.mind.headTurn
    const turnTo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
    // A sentry keeps his body on his front and lets the head do the looking.
    const post = m.perimeter?.point
    const still = m.lifelike && scanning && !u.moving
    const front = !still
      ? travelDirection(u)
      : m.headOnly
        ? u.face
        : m.contacts.length
          ? desired
          : post
            ? Math.atan2(post.y - u.y, post.x - u.x)
            : u.side
              ? Math.PI
              : 0
    const away = still || (scanning && u.moving) ? turnTo(desired - front) : 0
    // When looking straight back either shoulder works. Avoid switching
    // shoulders every time a step takes us across the +/- pi boundary.
    const glance = still
      ? clamp(away, -limit, limit)
      : clamp(away * 0.72, -limit, limit) * clamp((Math.PI - Math.abs(away)) / 0.65, 0, 1)
    const arc = turnTo(delta - glance)
    let body = clamp(arc, -step, step)
    if (scanning && dt > 0) {
      const desiredRate = body / dt
      m.scanRate += clamp(desiredRate - m.scanRate, -32 * dt, 32 * dt)
      body = m.scanRate * dt
      if (body * arc >= 0 && Math.abs(body) >= Math.abs(arc)) {
        body = arc
        m.scanRate = 0
      }
    } else m.scanRate = 0
    u.face += body
    // Cap the combined rotation of head and body. A fast turn of the
    // shoulders must not double the observer's visual sweep speed.
    const eyes = head + clamp(turnTo(delta - head), -step, step)
    m.headTurn = clamp(eyes - body, -limit, limit)
    return Math.abs(delta - body) < 0.001 && Math.abs(m.headTurn) < 0.01
  }
  u.face += clamp(delta, -step, step)
  return Math.abs(delta) <= step + 0.001
}

// On the way through a stop with nobody about, he does not bob down and up.
const passing = (b: Battle, u: Unit, behind: boolean) =>
  behind && u.mind.threatSince < 0 && !u.mind.contacts.length && b.time - u.mind.settledAt < 1.6
// How long he stays down after the last reason to.
const patience = (b: Battle, u: Unit) =>
  (u.trait === 'Assertive' ? 2 : u.trait === 'Cautious' ? 4 : 3) + 1.6 * roll(b, u, u.stanceAt * 40 + 9)
// Whether what he is behind hides him on one knee.
function kneeHides(b: Battle, u: Unit) {
  const box = u.mind.shelter
  const from = underFire(b, u)?.bearing ?? currentContact(u)
  return !!box && !!from && !sight([box], b.terrain, u, from, 1.15, 1.6)
}
// Lying down is for shooting from the bipod. With a wall a step in front of
// his face a gunner kneels like anybody else.
function firesFromGround(b: Battle, u: Unit) {
  const c = u.mind.contacts.find((c) => c.cue !== 'Fallen')
  const at = c ?? { x: u.x + (u.side ? -20 : 20), y: u.y }
  const d = Math.max(1, distance(u, at)),
    r = Math.min(6, d * 0.6)
  const p = { x: u.x + ((at.x - u.x) * r) / d, y: u.y + ((at.y - u.y) * r) / d }
  return sight(b.boxes, b.terrain, u, p, 0.42, 0.9)
}

export function think(b: Battle, u: Unit) {
  const now = b.time,
    skill = u.s.stats,
    veteran = experience(u)
  u.nextThink = now + 0.102 + reaction(u) * 0.37 + b.rng() * 0.071
  perceive(b, u)
  if (b.revision >= 63) hearVoices(b, u)
  if (b.revision >= 63) updateFireteam(b, u)
  if (b.revision >= 50) observeFire(b, u)
  if (u.social) nearbySupport(b, u)
  const best = u.target,
    leader = b.commander(u.side)
  const supported = !!leader && inCommand(b, leader) && distance(leader, u) < 27
  const hurt = now - u.woundTime < 4.8
  const pinned = u.stress > 31 + skill.Composure + u.s.morale * 0.09 + veteran * 6
  const alarm = u.stress > 68 + skill.Composure * 0.68 + veteran * 8
  if (b.revision >= 12) checkNerve(b, u)
  if (u.down) return
  if (b.revision < 12 && alarm && u.panickedUntil === 0 && now > u.ralliedAt + 4) {
    u.panickedUntil = now + 2.25 + (20 - skill.Composure) * 0.19
    b.log(b.name(u) + ' · Shaken', u.side ? 'neutral' : 'bad', u)
  }
  if (u.panickedUntil > 0 && now >= u.panickedUntil) {
    u.ralliedAt = now
    u.panickedUntil = 0
    const passive = b.revision < 39 && supported
    u.stress *= passive ? 0.48 : 0.72
    u.human.fear *= passive ? 0.52 : 0.76
    const helper = passive && leader !== u ? last(leader.s) : u.human.steadied?.by
    b.log(
      b.name(u) + (helper ? ' · Rallied by ' + helper : ' · Regrouped'),
      u.side ? 'neutral' : 'good',
      u,
    )
  }
  if (u.mag + u.ammo === 0) shareMagazine(b, u)

  const previousPin = u.pinned
  u.pinned = (pinned && !takingRefuge(u)) || u.panickedUntil > now
  updateSquad(b, u)
  decide(b, u, supported)
  if (b.revision >= 42) considerFlank(b, u)
  const behind = !!u.cover && distance(u, u.cover) < 0.2
  const fire = underFire(b, u)
  const breakSight =
    b.revision >= 34 &&
    behind &&
    !!u.mind.shelter &&
    (u.jam > 0 ||
      !u.mag ||
      now < u.duckUntil ||
      now - u.lastThreat < 0.72 ||
      now - u.woundTime < 1.25 ||
      (!!fire && now < fire.lowUntil))
  const peek = u.mind.firingPeek
  const shouldDuck =
    (u.mind.team.crossing?.kind === 'Cover lost' && behind) ||
    (peek?.back != null && behind) ||
    (!!u.mind.refuge && !u.mind.refuge.moving) ||
    u.pinned ||
    (u.mind.blastUntil > now && !running(b, u)) ||
    u.panickedUntil > now ||
    breakSight ||
    u.mind.options[0]?.title === 'Get low' ||
    (behind && (u.reload > 0 || u.stress > 32))
  const pause = b.revision >= 47 && !peek ? duckBack(b, u, shouldDuck || hurt) : undefined
  if (!peek) checkCover(b, u, behind, shouldDuck || hurt || !!pause)
  else u.mind.duckBack = undefined
  const human = lifelike(b)
  // Stay braced for a moment when the enemy ducks. He may come up again.
  const lately = human && !u.moving && !u.advancing && watched(b, u, 4)
  const brace = (!u.advancing && (!!best || lately) && !u.cover) || behind
  const treating = u.aid?.started
  // Only a man in real trouble goes flat behind something that would hide him
  // on one knee.
  const flat =
    u.pinned ||
    u.panickedUntil > now ||
    (u.mind.blastUntil > now && !running(b, u)) ||
    u.mind.options[0]?.title === 'Get low'
  const knee = seasoned(b) && behind && !flat && kneeHides(b, u)
  const wary = u.mind.contacts.length > 0 || now - u.lastThreat < 6
  const bipod =
    brace && weaponFamily(u.s.gun) === 3 && (!human || (wary && (!seasoned(b) || firesFromGround(b, u))))
  let next: Unit['stance'] =
    (shouldDuck || bipod) && !knee
      ? 'Prone'
      : (shouldDuck && knee) || (brace && !(seasoned(b) && passing(b, u, behind))) || u.stress > 30
        ? 'Crouching'
        : 'Standing'
  // A calm gunner stays high enough to see over the obstacle while bracing.
  if (!pause && !shouldDuck && !takingRefuge(u) && best && next !== 'Standing') {
    const height = eyeHeight(best, now)
    if (
      next === 'Prone' &&
      (!sight(b.boxes, b.terrain, u, best, 0.42, height) || shotHeight(b, u, best, 0.32) == null)
    )
      next = 'Crouching'
    if (
      next === 'Crouching' &&
      (!sight(b.boxes, b.terrain, u, best, 1.15, height) || shotHeight(b, u, best, 0.97) == null)
    )
      next = 'Standing'
  }
  if (human) {
    const title = u.mind.options[0]?.title
    if (next === 'Standing' && !best && (!u.cover || behind) && !peek && kneels(b, u)) next = 'Crouching'
    if (next === 'Standing' && u.mind.wary > now) next = 'Crouching'
    // Badly hurt men do not stand about.
    if (next === 'Standing' && !u.moving && gravity(u) >= 0.3) next = 'Crouching'
    if (title === 'Overwatch' && next === 'Standing') next = 'Crouching'
    if (next === 'Standing' && !peek && staysLow(b, u)) next = 'Crouching'
    // Shooting back from where he lies.
    if (
      best &&
      next !== 'Prone' &&
      u.stance === 'Prone' &&
      fire &&
      !u.cover &&
      shotHeight(b, u, best, 0.32) != null
    )
      next = 'Prone'
    // A man struck still by fear stays as he was for a moment.
    const shock = u.human.response
    if (shock?.kind === 'Frozen' && now - shock.at < 1) next = u.stance
    if (title === 'Stay down') next = now - u.lastThreat < 6 || watched(b, u, 6) ? 'Prone' : 'Crouching'
  }
  if (next !== 'Standing') u.mind.lowAt = now
  const loses = (stance: 'Prone' | 'Crouching') => {
    if (!best) return false
    const [eye, muzzle] = stance === 'Prone' ? [0.42, 0.32] : [1.15, 0.97]
    return (
      !sight(b.boxes, b.terrain, u, best, eye, eyeHeight(best, now)) ||
      shotHeight(b, u, best, muzzle) == null
    )
  }
  // The reason to stay low does not go away the moment nobody reminds him.
  if (
    seasoned(b) &&
    next === 'Standing' &&
    u.stance !== 'Standing' &&
    u.mind.threatSince >= 0 &&
    !(best && (!u.moving || loses('Crouching'))) &&
    u.injury !== 'leg' &&
    u.fatigue <= 78 &&
    now - u.mind.lowAt < patience(b, u)
  )
    next = 'Crouching'
  // He has a man in his sights. Nothing short of danger makes him kneel down
  // out of sight of him.
  if (
    seasoned(b) &&
    next !== u.stance &&
    next !== 'Standing' &&
    u.stance !== 'Prone' &&
    !shouldDuck &&
    !hurt &&
    now - u.lastThreat > 2.3 &&
    gravity(u) < 0.3 &&
    loses(next)
  )
    next = u.stance
  if (!shouldDuck && (u.mind.peekUntil > now || u.mind.raisedUntil > now)) next = 'Standing'
  if (hurt && !shouldDuck)
    next = u.injury === 'leg' && !u.cover && now - u.woundTime < 1.6 ? 'Prone' : 'Crouching'
  if (human) {
    // Nobody hits the dirt before he has understood what that crack was.
    if (next === 'Prone' && u.mind.startleUntil > now && !u.pinned && u.mind.blastUntil <= now)
      next = u.stance === 'Prone' ? 'Prone' : now > u.lastThreat + 0.12 ? 'Crouching' : u.stance
    if (running(b, u) && !(shouldDuck && behind)) next = 'Standing'
    else if (fleeing(b, u) && !u.pinned) next = 'Standing'
  }
  // Let a movement finish before reversing it on the next scan. A hit,
  // a duck for safety or a deliberate peek can interrupt the transition.
  const settle =
    b.revision >= 42 &&
    (u.previousStance || human) &&
    !shouldDuck &&
    !hurt &&
    // Changing posture costs effort, so nobody bobs up and down for a look.
    (human && u.suppression
      ? !u.moving
      : human && !peek && !running(b, u)
        ? now - u.stanceAt < (u.stance === 'Prone' && !u.moving ? 1.5 : 1) && u.mind.raisedUntil <= now
        : now - u.stanceAt < (u.trait === 'Methodical' ? 0.62 : 0.48) &&
          u.mind.peekUntil <= now &&
          u.mind.raisedUntil <= now)
  if (!treating && (!settle || pause)) changeStance(u, pause?.stance ?? next, now, b.terrain)
  if (u.pinned && !previousPin) b.log(b.name(u) + ' · Pinned down', u.side ? 'neutral' : 'bad', u)
}
export function react(b: Battle, u: Unit, from: Unit, amount: number, angle?: number) {
  const jump = b.time - u.lastThreat > 4
  u.lastThreat = b.time
  u.stress = clamp(u.stress + amount + (jump && u.trait === 'Watchful' ? 5 : 0))
  if (b.revision >= 12) startle(u, amount * 0.52 + (jump ? 5 : 0))
  if (u.reflection) incomingRecall(b, u, jump)
  if (b.revision >= 13 && jump && u.s.history?.ptsd && b.time >= u.nextTrigger) {
    u.nextTrigger = b.time + 14
    u.stress = clamp(u.stress + 12)
    startle(u, 16)
    u.duckUntil = Math.max(u.duckUntil, b.time + 0.85)
    u.aimed = u.burst = 0
    if (b.revision >= 45) traumaReminder(b, u)
    else
      note(
        b,
        u,
        'Judgment',
        'Trauma reminder',
        'Sudden fire brought back a previous incident. Aim interrupted.',
      )
    b.log(b.name(u) + ' · Trauma reminder', 'neutral', u)
  }
  if (jump) {
    u.nextThink = Math.min(u.nextThink, b.time + 0.1)
    u.nextCover = 0
    note(b, u, 'Action', 'Under fire', 'Sudden incoming fire. Reassess nearby cover.')
  }
  if (b.revision >= 50 && from.side !== u.side)
    takeFire(b, u, angle ?? Math.atan2(u.y - from.y, u.x - from.x), 'Incoming fire')
  unsettle(b, u)
  incoming(b, u, from, angle)
}

export function sidestep(b: Battle, u: Unit, v: Unit) {
  if (underFire(b, u) || u.mind.firingPeek || u.mind.team.crossing) return
  if ((u.cover && distance(u.cover, u) > 0.15) || u.nextShift > b.time) return
  u.nextShift = b.time + 1.1
  const left = u.slot % 2 ? -1 : 1
  const persistent = u.mind.laneSince >= 0 && b.time - u.mind.laneSince > 1.25
  const distances = [1.46, -1.46, 2.95, -2.95]
  if (persistent) distances.push(4.4, -4.4)
  for (const d of distances) {
    const p = { x: u.x - Math.sin(u.face) * left * d, y: u.y + Math.cos(u.face) * left * d }
    if (!b.bounds.contains(p) || !clear(b.boxes, u, p, 0, 0.39) || blocked(b, u, v, p)) continue
    if (
      b.units.some(
        (m) =>
          m !== u &&
          (m.side === u.side || u.mind.contacts.some((c) => c.visible && c.id === m.s.id)) &&
          !m.down &&
          !m.reserve &&
          distance(m, p) < 1.34,
      )
    )
      continue
    if (
      !sight(b.boxes, b.terrain, p, v, eyeHeight(u, b.time), eyeHeight(v, b.time)) ||
      shotHeight(b, u, v, 1.46, p) == null
    )
      continue
    u.mind.coverKind = 'clear lane'
    u.mind.shelter = undefined
    u.cover = p
    u.leaveAt = b.time + 2.7
    u.path = []
    return
  }
}
