import { fieldWatch, sharedHabit } from './identity'
import { resisting, relation } from './resolve'
import { strongest } from './outlook'
import { observePost } from './perimeter'
import { bond, takingRefuge } from './human'
import { distance, sight, type Point } from './arena'
import { eyeHeight, gaze } from './body'
import { visibleFraction } from './environment'
import { smokeBetween } from './ordnance'
import { clamp, last, type Temperament } from './model'
import type { Battle, Unit } from './sim'

// A snapshot from the last scan, never a pointer to a teammate's current state.
export type Ally = Point & {
  id: number
  name: string
  face: number
  stopping?: boolean
  rebelAgainst?: number
  stride?: { x: number; y: number; at: number }
  busy?: keyof typeof tasks
  guarding?: number
  bond?: number
}
const tasks = {
  drag: 'moving a casualty',
  aid: 'giving first aid',
  jam: 'clearing a jam',
  reload: 'reloading',
  pinned: 'pinned down',
  panic: 'trying to regain composure',
  wounded: 'bleeding',
}
export type Watch = {
  purpose?: boolean
  point: Point
  reason: string
  ally?: number
  stop?: Point
  until: number
}

export const tendencies: Record<Temperament, string> = {
  Assertive: 'Takes longer steps between cover and presses an opening when a defender turns away.',
  Cautious: 'Prefers short crossings and sturdy shelter. Checks the ground before leaving it.',
  Watchful: 'Checks open flanks that nearby teammates cannot watch. Prioritizes threats from the side.',
  Methodical: 'Checks the next firing lane, changes magazines behind cover and favors clear shots.',
  Protective: 'Watches over a busy teammate and gives priority to anyone firing at them.',
}

export function observeAllies(b: Battle, u: Unit, { half, range }: { half: number; range: number }) {
  const nearby = u.mind.allies
  nearby.length = 0
  const eye = eyeHeight(u, b.time)
  for (const v of b.units) {
    if (u === v || v.side !== u.side || v.down || v.reserve) continue
    const d = distance(u, v)
    if (
      d > 18 ||
      ((b.revision >= 42 || d > 3) &&
        Math.cos(Math.atan2(v.y - u.y, v.x - u.x) - gaze(u)) < Math.cos(half))
    )
      continue
    const head = eyeHeight(v, b.time)
    if (!sight(b.boxes, b.terrain, u, v, eye, head) || d > range * visibleFraction(b, u, v, eye, head))
      continue
    if (b.revision >= 63 && d > 6 && smokeBetween(b, u, v) < 0.7) {
      const first = u.mind.allyDoubt.get(v.s.id)
      if (first == null) {
        u.mind.allyDoubt.set(v.s.id, b.time)
        continue
      }
      if (b.time - first < 0.45) continue
    } else u.mind.allyDoubt.delete(v.s.id)
    nearby.push({
      id: v.s.id,
      name: last(v.s),
      x: v.x,
      y: v.y,
      lift: v.lift,
      face: gaze(v),
      ...(b.revision >= 48 &&
        resisting(b, v) && {
          stopping: true,
          ...(v.squad.refusal?.until == null && { rebelAgainst: v.squad.commander }),
        }),
      ...(b.revision >= 44 && v.moving && { stride: { ...v.velocity, at: b.time } }),
      bond: b.revision >= 39 ? bond(b, u, v) : undefined,
      busy:
        b.revision >= 39 && (v.panickedUntil > b.time || takingRefuge(v))
          ? 'panic'
          : b.revision >= 39 && v.bleeding > 0.05
            ? 'wounded'
            : v.drag
              ? 'drag'
              : v.aid?.started
                ? 'aid'
                : v.jam
                  ? 'jam'
                  : v.reload
                    ? 'reload'
                    : v.pinned
                      ? 'pinned'
                      : undefined,
      guarding: v.mind.watch?.ally,
    })
    if (b.revision >= 41) observePost(b, u, v, nearby[nearby.length - 1])
  }
}

const initiative = (u: Unit) => ((u.social?.values.Initiative ?? 50) - 50) / 50
export function crossingPace(u: Unit, revision = 0) {
  // A personal score refines the habit, even for two people of the same temperament.
  const pride = revision >= 57 && u.s.identity ? (u.s.identity.facets.Pride - 50) / 50 : 0
  return clamp(
    initiative(u) * 0.6 +
      (u.trait === 'Assertive' ? 0.7 : u.trait === 'Cautious' ? -0.85 : 0) +
      pride * 0.05,
    -1,
    1,
  )
}

export function observationTime(u: Unit, normal: number, revision = 0) {
  const careful = u.trait === 'Watchful' ? 0.42 : u.trait === 'Methodical' ? 0.22 : 0
  const tension = ((u.social?.values.Sensitivity ?? 50) / 100) * Math.min(1, u.stress / 35)
  const curious = revision >= 57 && u.s.identity ? (u.s.identity.facets.Curiosity - 50) * 0.001 : 0
  return Math.max(
    0.36,
    normal * (1 - crossingPace(u, revision) * 0.44) + careful + tension * 0.5 + curious,
  )
}

// Target selection only runs after identification. A person facing an ally is
// not a threat to them until we also see fire and a plausible line of fire.
export function threatenedAlly(b: Battle, u: Unit, v: Unit) {
  const empathy = u.social?.values.Empathy ?? 50
  let best: Ally | undefined,
    score = 0
  for (const mate of u.mind.allies) {
    const close = (mate.bond ?? 0) >= 60
    if (!close && u.trait !== 'Protective' && empathy < 70) continue
    const angle = Math.atan2(mate.y - v.y, mate.x - v.x)
    if (Math.cos(v.face - angle) < 0.978 || !sight(b.boxes, b.terrain, v, mate, 1.4, 1.1)) continue
    const loyalty = close ? (mate.bond! - 40) * (u.trait === 'Cautious' ? 0.12 : 0.32) : 0
    const urgency =
      (u.trait === 'Protective' ? 14 : 5) +
      (mate.busy ? (b.revision >= 38 && u.trait === 'Protective' ? 14 : 6) : 0) +
      empathy * 0.08 +
      loyalty
    if (urgency > score) {
      best = mate
      score = urgency
    }
    if (b.revision < 39) break
  }
  if (best) return { name: best.name, score }
}

export function personalPriority(
  b: Battle,
  u: Unit,
  v: Unit,
  firing: boolean,
  facingMe: boolean,
  obstructed: boolean,
): Record<string, number> {
  if (obstructed) return {}
  switch (u.trait) {
    case 'Watchful': {
      const heading =
        distance(u, u.goal) > 3 ? Math.atan2(u.goal.y - u.y, u.goal.x - u.x) : u.side ? Math.PI : 0
      if (Math.cos(Math.atan2(v.y - u.y, v.x - u.x) - heading) < 0.55) return { 'Flank threat': 12 }
      break
    }
    case 'Assertive':
      if (!facingMe && !firing && v.stance === 'Standing') return { 'Exposed opponent': 8 }
      break
    case 'Cautious':
      if (facingMe) return { 'Personal danger': firing ? 12 : 7 }
      break
    case 'Methodical':
      if (!v.moving && sight(b.boxes, b.terrain, u, v, eyeHeight(u, b.time) - 0.2, 1.05))
        return { 'Clear stationary shot': 9 }
  }
  return {}
}

// Probe visible approaches, giving less weight to a direction already watched
// by someone in view. This is a place to look, never evidence of an opponent.
function openLane(b: Battle, u: Unit, mate?: Ally) {
  const sign = u.side ? -1 : 1
  const axis = mate
    ? { x: mate.x + sign * 12, y: mate.y }
    : distance(u, u.goal) > 3
      ? u.goal
      : { x: u.x + sign * 12, y: u.y }
  const heading = Math.atan2(axis.y - u.y, axis.x - u.x)
  const flank = !mate && u.trait === 'Watchful'
  const hand = u.slot % 2 ? -1 : 1
  const teamwork = (u.social?.values.Cooperation ?? 50) / 100
  const eye = eyeHeight(u, b.time)
  let best: Point | undefined
  let score = -Infinity
  for (const delta of [0, 0.6, -0.6, 1.27, -1.27]) {
    const angle = heading + hand * delta
    const overlap = u.mind.allies.some((a) => !a.busy && Math.cos(a.face - angle) > 0.84)
    for (const r of [17, 10, 6]) {
      const p = { x: u.x + Math.cos(angle) * r, y: u.y + Math.sin(angle) * r }
      if (!b.bounds.contains(p) || !sight(b.boxes, b.terrain, u, p, eye, 1.25)) continue
      const weight =
        r + Math.abs(delta) * (flank ? 8 : mate ? -9 : -5) - (overlap ? teamwork * (flank ? 14 : 5) : 0)
      if (weight > score) {
        best = p
        score = weight
      }
      break
    }
  }
  return best
}

export function chooseWatch(b: Battle, u: Unit, atStop: boolean): Watch | undefined {
  const m = u.mind,
    t = m.team,
    prev = m.watch
  if (
    u.aid ||
    u.drag ||
    u.pinned ||
    !u.mag ||
    u.jam ||
    u.reload ||
    u.stair ||
    u.post ||
    t.covering != null ||
    t.support != null ||
    t.duty != null ||
    t.requests.length ||
    b.plan.triageDrill ||
    b.plan.mission.rescue ||
    (u.cover && !atStop)
  )
    return
  if (prev?.ally != null && prev.until > b.time) {
    // Finish a brief check when facing away, but stand down if we see the
    // teammate finish. Never consult an unseen person's current activity.
    const seen = m.allies.find((a) => a.id === prev.ally)
    if (!seen || seen.busy) return prev
  }
  const { Empathy = 50, Cooperation = 50 } = u.social?.values ?? {}
  const warmth = b.revision >= 57 && u.s.identity ? u.s.identity.facets.Warmth : 50
  const willingness =
    Empathy * 0.65 + Cooperation * 0.35 + (warmth - 50) * 0.08 + fieldWatch(b.revision, u.s)
  const purpose = b.revision >= 45 && strongest(u.s, 'Purpose')
  const personal = u.reflection?.intentions
  const taps = personal?.custom?.kind === 'Two taps'
  const helpful = u.trait === 'Protective' || willingness >= 68
  if (b.time >= m.nextGuard) {
    let best: Ally | undefined
    let top = -Infinity
    for (const a of m.allies) {
      const d = distance(u, a)
      const distress = a.busy === 'panic' || a.busy === 'wounded'
      const loyalty = (a.bond ?? 0) >= 60 ? a.bond! * 0.45 : 0
      const circle = relation(u, a.id)?.circle
      const pledged = personal?.vow?.peer === a.id
      if (
        !circle &&
        !pledged &&
        !taps &&
        !purpose &&
        !helpful &&
        (!loyalty || willingness + loyalty + (distress ? 14 : 0) < 68)
      )
        continue
      if (
        !a.busy ||
        d >
          6 +
            Empathy * 0.1 +
            loyalty * 0.08 +
            (purpose || taps || pledged ? 2 : 0) +
            (b.revision >= 57 ? Math.max(0, warmth - 50) * 0.03 : 0) ||
        m.allies.some((v) => v.guarding === a.id)
      )
        continue
      const mate = b.units.find((v) => v.s.id === a.id)
      const habit =
        b.revision >= 61 &&
        u.s.identity &&
        mate?.s.identity &&
        sharedHabit(u.s.identity, mate.s.identity)
          ? 4
          : 0
      const score =
        (circle ? 6 : 0) +
        (pledged ? 9 : 0) +
        (a.id === u.s.partner ? 5 : 0) +
        (a.busy === 'aid' || a.busy === 'drag' ? 6 : 0) +
        (distress ? 9 : 0) +
        loyalty * 0.35 +
        habit -
        d
      if (score > top) {
        best = a
        top = score
      }
    }
    if (best?.busy) {
      const point = openLane(b, u, best)
      if (point) {
        const until = b.time + 1.25 + Cooperation * 0.02 + (purpose ? purpose.strength * 0.01 : 0)
        return {
          point,
          ally: best.id,
          ...(purpose ? { purpose: true } : {}),
          until,
          reason:
            best.name +
            ' is ' +
            tasks[best.busy] +
            '. ' +
            ((best.bond ?? 0) >= 60 ? 'Close friend · bond ' + Math.round(best.bond!) + '%. ' : '') +
            'Watch the approach',
        }
      }
    }
  }
  if (!atStop || !u.cover) return
  if (prev?.stop === u.cover) return prev
  const point = openLane(b, u)
  if (!point) return
  const reason =
    u.trait === 'Watchful'
      ? 'Check an open sector'
      : u.trait === 'Methodical'
        ? 'Check the next lane'
        : u.trait === 'Cautious'
          ? 'Check the crossing'
          : 'Look for an opening'
  return { point, stop: u.cover, until: u.leaveAt, reason }
}
