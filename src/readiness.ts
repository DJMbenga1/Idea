import { leaving } from './withdrawal'
import { clear, distance, sight, type Point } from './arena'
import { suppressing } from './combatRoles'
import { impairment } from './care'
import { underFire } from './firePressure'
import { coverAt, shelter, stops } from './cover'
import { beginReload, fullest } from './feed'
import { pistolOut } from './ordnance'
import { takingRefuge } from './human'
import { lifelike, weapons } from './model'
import { currentContact, type Contact } from './perception'
import { note } from './psychology'
import { interruptSupport, requestCover } from './team'
import type { Battle, Unit } from './sim'

export type WeaponPlan = {
  mode: string
  reason: string
  burst: number
  optic: boolean
  haste: number
}

export type Refuge = {
  purpose: 'Reload' | 'Hide' | 'Flee' | 'Empty'
  since: number
  check: number
  title: string
  reason: string
  protected: boolean
  moving: boolean
}

export function aggression(b: Battle, u: Unit) {
  if (
    !u.target ||
    u.down ||
    u.aid ||
    u.drag ||
    u.jam ||
    u.reload ||
    !u.mag ||
    u.pinned ||
    u.panickedUntil > b.time ||
    u.bleeding > 0.28 ||
    b.time - u.woundTime < 2 ||
    leaving(b, u) ||
    takingRefuge(u)
  )
    return 0
  if (u.human.response?.kind === 'Reckless attack') return 2
  return u.human.momentum?.reckless && u.stress < 33 ? 1 : 0
}

// Deployment assigns one firearm. The other weapons in company stores and
// parts the soldier didn't bring are never available during an encounter.
export function chooseWeapon(b: Battle, u: Unit): WeaponPlan {
  const gun = weapons[u.s.gun],
    kit = u.s.equipment
  const d = u.target ? distance(u, u.target) : 0
  const haste = aggression(b, u)
  const guard = u.mind.team.covering != null
  const optic = !!kit?.optic && d >= 18 && !haste && !u.moving && b.time - u.lastThreat > 0.65
  const plan = (mode: string, reason: string, burst = gun.burst): WeaponPlan => ({
    mode,
    reason,
    burst,
    optic,
    haste,
  })
  if (takingRefuge(u)) return plan('Hold fire', 'Trying to get out of sight.', 0)
  if (u.drag?.rescue) return plan('Hold fire', 'Both hands needed for the rescue.', 0)
  if (u.aid)
    return plan(
      u.traumaBag && u.aid.patient !== u ? 'Trauma bag' : 'Field dressing',
      'Treatment takes both hands.',
      0,
    )
  if (u.breach) return plan('Breach charge', 'Keep the area clear before opening the route.', 0)
  if (u.suppression && !u.target)
    return plan('Suppress sector', 'Finish the burst at the last sighting.', u.suppression.remaining)
  if (u.jam) return plan('Clear weapon', 'Restore the feed before firing.', 0)
  if (u.reload)
    return plan('Magazine change', 'Keep the weapon down until the new magazine is seated.', 0)
  if (!u.mag)
    return plan(
      u.ammo ? 'Reload' : 'Out of rounds',
      u.ammo ? 'Select the fullest compatible spare.' : 'Look for a compatible spare nearby.',
      0,
    )
  if (!u.target) return plan('Watch', 'Check the surroundings before committing to a shot.')
  if (haste)
    return plan(
      'Rapid fire',
      haste === 2 ? 'Grief overrides fire discipline.' : 'Overconfidence is cutting aiming time.',
      gun.burst === 1 ? 1 : gun.burst + haste,
    )
  if (u.preparation?.fire === 'Deliberate')
    return plan('Single shots', 'Deliberate fire · Take extra aim and conserve rounds.', 1)
  if ((u.heat > 0.78 || (kit && kit.condition < 45 && u.heat > 0.42)) && d > 10)
    return plan('Single shots', 'Limit heat and the chance of a stoppage.', 1)
  if (!u.ammo && u.mag <= Math.max(8, gun.burst * 2) && d > 9)
    return plan('Single shots', 'Conserve the last rounds. No spare magazine.', 1)
  if (u.mag >= 7 && suppressing(b, u, u.target))
    return plan('Suppress contact', 'Hold the lane with a sustained burst.', 7)
  if (guard && gun.burst > 1) return plan('Covering bursts', 'Keep the lane covered for a teammate.')
  if (gun.burst === 1 || optic || (d > 32 && (u.trait === 'Methodical' || u.trait === 'Cautious')))
    return plan(
      optic ? '4× optic' : 'Single shots',
      optic ? 'Take extra time to settle the sight at range.' : 'Steady the weapon for a precise shot.',
      1,
    )
  if (d > 24 && gun.burst > 2 && !kit?.brake && (u.moving || u.balance < 0.8))
    return plan('Short bursts', 'Limit recoil while unsteady.', 2)
  return plan(
    'Burst fire',
    kit?.brake
      ? 'The muzzle brake helps control recoil.'
      : 'Use a controlled burst on the visible contact.',
  )
}

// A retreat without a sighting uses the deployment direction as a terrain
// probe only. Never create a contact, target or shot from that assumption.
function escape(b: Battle, u: Unit, c: Contact | undefined, run: boolean) {
  if (u.lift) return
  const from = c ?? { x: u.x + (u.side ? -24 : 24), y: u.y }
  const away = Math.atan2(u.y - from.y, u.x - from.x)
  const near = b.mode(u) === 'Hold' ? 4.6 : takingRefuge(u) ? 8 : 6
  const options: Point[] = []
  for (const box of b.boxes) {
    if (box.upper || box.part === 'door' || box.part === 'deck' || box.part === 'lintel') continue
    options.push(...stops(u, box, from, near))
  }
  if (run)
    for (const d of [near, 3])
      for (const a of [0, 0.65, -0.65, 1.2, -1.2])
        options.push({ x: u.x + Math.cos(away + a) * d, y: u.y + Math.sin(away + a) * d })
  const mates = b.units.filter((v) => v !== u && !v.down && !v.reserve && v.side === u.side)
  let best: Point | undefined,
    high = -Infinity
  for (const p of options) {
    const length = distance(u, p),
      gain = distance(p, from) - distance(u, from)
    if (
      length > near + 0.01 ||
      length < 1 ||
      (run && gain < 1) ||
      !b.bounds.contains(p) ||
      !clear(b.boxes, u, p, 0, 0.42) ||
      mates.some((v) => distance(v, p) < 1.5)
    )
      continue
    const hidden = !sight(b.boxes, b.terrain, p, from, 0.73, 1.45)
    if (!run && !hidden) continue
    const score = (hidden ? 14 : 0) + gain * (run ? 1 : 0.2) - length * 0.45
    if (score > high) {
      high = score
      best = p
    }
  }
  return best
}

function sheltered(b: Battle, p: Point, c: Point) {
  return !sight(b.boxes, b.terrain, p, c, 0.73, 1.45)
}

// This decision owns movement only during an emergency. Magazine changes
// still pass through the normal removal, stow, insertion and chamber phases.
export function seekSafety(b: Battle, u: Unit, topOff = false) {
  const m = u.mind,
    now = b.time,
    c = currentContact(u)
  const escaping = takingRefuge(u)
  const close = !!u.target && distance(u, u.target) < 9
  const spare = fullest(u)
  const rounds = u.mag,
    cap = u.inserted?.capacity ?? weapons[u.s.gun].mag
  const low =
    rounds <=
    Math.max(
      weapons[u.s.gun].burst,
      Math.floor(cap * (u.trait === 'Cautious' ? 0.27 : u.trait === 'Assertive' ? 0.14 : 0.2)),
    )
  const canSwap = !!spare && spare.rounds > (u.inserted?.rounds ?? 0)
  const needed =
    topOff || !rounds || (low && !close && !u.burst && (m.team.covering == null || rounds <= 2))
  const purpose = escaping
    ? u.human.response?.kind === 'Fleeing'
      ? 'Flee'
      : 'Hide'
    : u.reload || (needed && canSwap && !u.jam && !pistolOut(b, u))
      ? 'Reload'
      : !rounds && !u.ammo && c
        ? 'Empty'
        : undefined
  if (
    !purpose ||
    u.convoyIndex != null ||
    u.aid ||
    u.drag ||
    u.stair ||
    u.panickedUntil > now ||
    leaving(b, u)
  ) {
    if (m.refuge && !m.shelter) {
      u.cover = undefined
      u.path = []
    }
    m.refuge = undefined
    return false
  }
  const start = m.refuge?.purpose !== purpose
  const state: Refuge = (m.refuge = start
    ? { purpose, since: now, check: 0, title: '', reason: '', protected: false, moving: false }
    : m.refuge!)
  u.advancing = false
  u.assaulting = false
  u.suppression = undefined
  if (start) {
    interruptSupport(b, u, escaping ? 'Broke contact' : 'Weapon unavailable')
    u.burst = u.aimed = m.carryAim = 0
    m.peekUntil = m.raisedUntil = 0
    m.watch = undefined
    m.bias = undefined
  }
  if (b.mode(u) === 'Hold') m.holdPoint ??= { x: u.x, y: u.y }
  else m.holdPoint = undefined
  // A man who broke in the open runs, whether or not there is a wall to reach.
  const run =
    purpose === 'Flee' ||
    (lifelike(b) &&
      u.human.response?.kind === 'Broken' &&
      !m.shelter &&
      !coverAt(b, u, c ?? { x: u.x + (u.side ? -24 : 24), y: u.y }))
  const settled = !!u.cover && distance(u, u.cover) < 0.2
  // During a lull, judge nearby shelter from the direction of approach.
  // It is a terrain check only and never creates a sighting.
  const approach = { x: u.x + (u.side ? -24 : 24), y: u.y }
  const fire = run ? undefined : underFire(b, u)
  const threat = fire?.bearing ?? c
  const safe = threat
    ? sheltered(b, u, threat)
    : (!!m.shelter && settled && b.boxes.includes(m.shelter)) ||
      !sight(b.boxes, b.terrain, u, approach, 0.73, 1.45)
  const expired = purpose === 'Reload' && now - state.since >= 3.4 && !u.reload
  if (expired && !settled) state.check = Infinity
  const reachable =
    u.cover &&
    (!m.shelter || b.boxes.includes(m.shelter)) &&
    clear(b.boxes, u.cover, u.cover, 0, 0.38) &&
    (!m.holdPoint || b.mode(u) !== 'Hold' || distance(m.holdPoint, u.cover) <= 5)
  if (
    !reachable ||
    (expired && !settled) ||
    (threat && !run && !sheltered(b, u.cover!, threat)) ||
    (fire && !settled && (safe || distance(u, u.cover!) > fire.exposedLimit)) ||
    (start && (run || (!settled && (safe || distance(u, u.cover!) > 7))))
  ) {
    u.cover = undefined
    m.shelter = undefined
    u.path = []
  }
  if (!u.cover && now >= state.check && (!safe || run) && !u.pinned) {
    state.check = now + 0.75
    const stop =
      threat && !run
        ? shelter(b, u, true, c, false, fire?.exposedLimit ?? (purpose === 'Reload' ? 7 : 11), fire)
        : undefined
    const point = stop?.point ?? ((!fire || run) && (escaping || !c) ? escape(b, u, c, run) : undefined)
    if (point && (b.mode(u) !== 'Hold' || distance(m.holdPoint!, point) <= 5)) {
      u.cover = point
      u.path = stop?.via ? [stop.via, point] : [point]
      m.shelter = stop?.box
      m.coverKind = stop?.kind ?? 'fallback'
      m.coverGoal = u.goal
      m.settledAt = -1
      if (stop && m.coverReview) m.coverReview.accepted = true
    }
  }
  if (u.cover) u.leaveAt = now + 1.4
  state.moving = !!u.cover && distance(u, u.cover) >= 0.2 && !u.pinned
  state.protected = !state.moving && safe
  const place = state.protected ? 'behind cover' : state.moving ? 'on the way to cover' : 'low in place'
  if (escaping) {
    state.title = state.moving
      ? run
        ? 'Fleeing'
        : 'Breaking for cover'
      : state.protected
        ? 'Hiding'
        : 'Keeping low'
    state.reason = u.human.response!.detail
    if (!state.moving && state.title === 'Hiding' && m.current !== 'Hiding')
      b.log(b.name(u) + ' · Hiding behind cover', u.side ? 'neutral' : 'bad', u)
  } else if (purpose === 'Empty') {
    state.title = state.moving ? 'Seek cover' : 'Out of ammunition'
    state.reason = 'No ammunition. Stay ' + place + ' and check for compatible magazines.'
  } else {
    // No endless sprint to a blocked stop. When pinned or stranded, get low
    // and ask for help while swapping rather than standing with an empty gun.
    if (!u.reload && (!state.moving || now - state.since >= 3.4)) {
      const duration = (rounds ? 3.45 : 3.7) - u.s.stats.Fieldcraft * 0.06 + impairment(u, 'arm') * 2.1
      if (beginReload(b, u, duration)) {
        note(b, u, 'Action', 'Magazine change', rounds + ' left. Reload ' + place + '.')
        requestCover(b, u, c)
      }
    }
    state.title = u.reload ? (state.protected ? 'Reload in cover' : 'Reload') : 'Cover before reload'
    state.reason = u.reload
      ? 'Changing magazines ' + place + '.'
      : rounds + ' left. Reach shelter before changing magazines.'
  }
  m.weapon = chooseWeapon(b, u)
  if (state.moving && purpose === 'Reload' && !u.reload)
    m.weapon = {
      ...m.weapon,
      mode: 'Seek cover',
      reason: 'Move before changing magazines.',
      burst: 0,
      optic: false,
    }
  m.options = [
    {
      title: state.title,
      reason: state.reason,
      score: 100,
      factors: { [escaping ? 'Self-preservation' : 'Weapon readiness']: 100 },
    },
  ]
  m.evaluatedAt = now
  m.lastFocus = m.primary
  return true
}
