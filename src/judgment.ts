import { leaving } from './withdrawal'
import { nextLook, tidiesUp } from './idle'
import { watching } from './patrolTactics'
import { looksForMate, staring } from './aftermath'
import { activePlay, baseIsFiring, beginPlay, waitsHisTurn } from './plays'
import { smokeBetween } from './ordnance'
import {
  gathering,
  gravity,
  keepsOverwatch,
  lingers,
  searches,
  spent,
  staysBack,
  urged,
  winded,
  tiredAt,
} from './habits'
import { roll, running } from './instinct'
import { indispensable } from './momentum'
import { inObjective, shortOfTime } from './routeBattle'
import { fieldWeights } from './identity'
import { relation, acted, rivalry } from './resolve'
import { personalWeights, actingOn, practice, stoodBy } from './convictions'
import { checkingFlank, travelDirection } from './attention'
import { adjustedPace } from './spacing'
import { planPerimeter } from './perimeter'
import { aggression, chooseWeapon, seekSafety } from './readiness'
import { confidenceBonus } from './human'
import { memoryPriorities, purposeGuard } from './outlook'
import { chooseWatch } from './temperament'
import { flankSweep, rifleDuty, rifleman } from './rifleman'
import { combatRole, watchFromRear, suppressing } from './combatRoles'
import { recallDrill, applied, aftereffect, witnessed } from './drills'
import { memoryOf, strength, preference } from './impressions'
import { beginReload } from './feed'
import { coordinated, formationPoint } from './squad'
import { caution, familiarity } from './cooperation'
import { considerSupport, commitSupport, requestCover, radioMode, holdingCover } from './team'
import { reconsider, hesitating, reaction } from './psychology'
import { underFire } from './firePressure'
import { cancelPeek, updatePeek } from './firingPeek'
import { squadPlay } from './maneuver'
import { retainPosition, waitForFire } from './crossing'
import { believed, coverAt, planCover } from './cover'
import { searchPoint } from './memory'
import { clear, distance, inside, radius, sight, type Point } from './arena'
import { weaponFamily, clamp, last, lifelike, weapons, type Temperament, seasoned } from './model'
import { shotHeight } from './posture'
import { condition } from './care'
import { rememberDuring, applyHabit, signed, rapport } from './social'
import {
  bearing,
  certainty,
  currentContact,
  experience,
  note,
  tag,
  type Contact,
  type Option,
} from './perception'
import { heardLook } from './hearing'
import { holdingDrill } from './buildings'
import { speak } from './voice'
import type { Battle, Unit } from './sim'

export const personalities: Record<Temperament, string> = {
  Cautious: 'Checks uncertain sectors, avoids exposed routes and breaks contact more readily.',
  Protective: 'Prefers cover near teammates and accepts more risk to aid a casualty.',
  Methodical: 'Waits for a clear shot, remembers positions longer and changes magazines early.',
  Assertive: 'Reacts quickly and favors closing the distance, even under pressure.',
  Watchful: 'Looks farther to the sides, checks uncertain sounds and prefers sheltered positions.',
}

const quietPlans = new Set(['Check contact', 'Hold position', 'Recheck sector'])

function patrol(b: Battle, u: Unit) {
  const m = u.mind
  if (
    leaving(b, u) ||
    !b.plan.elimination ||
    b.mode(u) === 'Hold' ||
    u.target ||
    b.time < m.nextPatrol ||
    distance(u, u.goal) > 1.3
  )
    return
  // Search last known ground, then sweep a lane. No access to enemy positions.
  const contact = currentContact(u)
  const clue = contact ? searchPoint(b, u, contact) : m.recheck
  const lane = ((m.patrol + u.slot) % 3) - 1
  const x = [67, 87, 51, 28, 49][m.patrol % 5]
  // Sweep the whole of a surveyed field, not the district's old middle.
  const { left, top, width, height } = b.bounds
  const share = (u.side ? 100 - x : x) / 100
  const sweep = b.plan.field?.ground
    ? { x: left + width * share, y: top + height * (0.5 + lane * 0.28) }
    : { x: u.side ? 100 - x : x, y: 35 + lane * 12 }
  const p =
    b.revision >= 63
      ? humanSearch(b, u, clue, sweep)
      : clue && distance(u, clue) > 5
        ? { x: clue.x, y: clue.y }
        : sweep
  m.patrol++
  m.nextPatrol = b.time + 2
  if (p && clear(b.boxes, p, p, 0, 0.43) && b.bounds.contains(p)) u.goal = p
}

function humanSearch(
  b: Battle,
  u: Unit,
  clue: { x: number; y: number } | undefined,
  sweep: { x: number; y: number },
) {
  const m = u.mind
  if (clue && distance(u, clue) > 5) return { x: clue.x, y: clue.y }
  const quiet = !currentContact(u) && b.time - u.lastThreat > 2.5
  const fall = quiet
    ? m.archive.find((a) => a.reason === 'Saw fall' && !m.checkedFalls.includes(a.number))
    : undefined
  if (fall) {
    if (distance(u, fall.point) > 1.6) return { x: fall.point.x, y: fall.point.y }
    m.checkedFalls.push(fall.number)
  }
  const homes = b.environment?.homes ?? []
  homes.forEach((home, i) => {
    if (inside(home, u, -0.2) && !m.clearedRooms.includes(i)) m.clearedRooms.push(i)
  })
  const anchor = fall?.point ?? m.archive[0]?.point ?? u
  const room = homes
    .map((home, i) => ({ home, i }))
    .filter(({ i }) => !m.clearedRooms.includes(i))
    .sort((a, c) => distance(anchor, a.home) - distance(anchor, c.home))[0]
  if (room) {
    const center = { x: room.home.x + room.home.w / 2, y: room.home.y + room.home.d / 2 }
    const sill = b.boxes.find(
      (box) =>
        box.part === 'sill' && inside(room.home, { x: box.x + box.w / 2, y: box.y + box.d / 2 }, -0.4),
    )
    const window = sill
      ? {
          x: sill.x + (sill.x + sill.w / 2 < center.x ? -0.8 : sill.w + 0.8),
          y: sill.y + sill.d / 2,
        }
      : center
    const dest = clear(b.boxes, window, window, 0, 0.43) ? window : center
    if (distance(u, dest) > 1.6) return dest
    m.clearedRooms.push(room.i)
  }
  return sweep
}

export function decide(b: Battle, u: Unit, supported: boolean) {
  const m = u.mind,
    now = b.time,
    mode = b.mode(u)
  const previousPost = m.perimeter
  m.perimeter = undefined
  const contact = currentContact(u),
    seen = m.contacts.filter((c) => c.visible).length
  const fire = underFire(b, u)
  const incoming = !!fire || now - u.lastThreat < 2.3,
    injured = now - u.woundTime < 4.8 || u.bleeding > 0.28
  const fighting = u.human.response?.kind === 'Fighting back'
  const modern = b.revision >= 38
  const grief = u.human.response?.kind === 'Grieving'
  const risk = modern ? aggression(b, u) : 0
  const retreat = u.human.fear > 45 || u.human.shock > 25 || u.human.exhaustion > 60
  const danger = retreat || injured || incoming || u.stress > 38 || !!u.reload || u.mag === 0
  const veteran = experience(u),
    watch = u.trait === 'Watchful',
    bold = u.trait === 'Assertive',
    cautious = u.trait === 'Cautious',
    protective = u.trait === 'Protective'
  const mates = b.units.filter(
    (v) => v !== u && v.side === u.side && !v.down && !v.reserve && distance(u, v) < 18,
  )
  // On contact an occupied parapet becomes ordinary fighting cover.
  if (
    previousPost?.box &&
    previousPost.center === b.center &&
    distance(u, previousPost.stop) < 0.2 &&
    b.boxes.includes(previousPost.box) &&
    (contact || danger)
  ) {
    u.cover = previousPost.stop
    m.shelter = previousPost.box
    m.coverKind = 'perimeter'
    m.coverGoal = u.goal
    u.leaveAt = now + 4
  }
  const support = considerSupport(b, u, contact)
  const covering = holdingCover(b, u) && !injured && !u.reload && !u.jam && !u.pinned
  const partner = support ? b.units.find((v) => v.side === u.side && v.s.id === support.from) : undefined
  const t = m.team
  const duty = t.duty != null
  const committed = !!support && support.recipients[0].result === 'Moving'
  const coveringCall = t.covering == null ? undefined : b.signals[t.covering]
  const guard = covering && !!coveringCall?.fire && !danger
  const move = support?.fire && !danger && !u.pinned && !u.aid ? t.leg : undefined
  const gun = weapons[u.s.gun]
  const personal = b.revision >= 35
  const urgent = b.progress[1 - u.side] >= 2 || b.duration - now < 20 || shortOfTime(b, u)
  const prepare =
    personal &&
    u.trait === 'Methodical' &&
    !urgent &&
    !contact &&
    u.cover &&
    m.shelter &&
    distance(u, u.cover) < 0.2 &&
    b.boxes.includes(m.shelter) &&
    !leaving(b, u) &&
    !t.requests.length &&
    !support
  m.confidence = Math.round(
    clamp(
      18 +
        u.s.morale * 0.23 +
        (modern ? confidenceBonus(u) - (grief ? 10 : 0) : 0) +
        u.s.stats.Composure * 1.6 +
        veteran * 11 +
        (supported ? 5 : 0) +
        Math.min(mates.length * 3, 9) +
        (bold ? 5 : cautious ? -5 : protective && mates.length ? 4 : 0) -
        u.stress * 0.44 -
        u.fatigue * 0.16 -
        u.pain * 0.31 -
        Math.max(0, seen - 1) * 4 -
        (u.mag + u.ammo === 0 ? 34 : u.mag <= gun.burst ? 9 : 0),
    ),
  )
  const topOff =
    !u.target &&
    !covering &&
    u.mag > 0 &&
    !u.reload &&
    !u.jam &&
    !u.aid &&
    !u.pinned &&
    !incoming &&
    now - u.lastShot > 2.4 &&
    u.mag / (u.inserted?.capacity ?? gun.mag) <
      (prepare ? 0.5 : bold ? 0.15 : watch || protective ? 0.24 : 0.31)
  if (modern) {
    m.weapon = chooseWeapon(b, u)
    if (!u.advancing && !covering && !u.target && !incoming && tidiesUp(b, u))
      beginReload(b, u, 3.45 - u.s.stats.Fieldcraft * 0.06)
    if (seekSafety(b, u, topOff)) {
      cancelPeek(u)
      return
    }
  } else if (topOff && beginReload(b, u, 3.45 - u.s.stats.Fieldcraft * 0.06)) {
    note(b, u, 'Action', 'Early reload', u.mag + ' rounds left and no visible threat.')
  }
  if (b.revision >= 54) {
    if (
      !support &&
      !covering &&
      !danger &&
      !t.crossing &&
      !m.firingPeek &&
      t.requesting != null &&
      squadPlay(b, u)
    )
      waitForFire(b, u, b.signals[t.requesting])
    if (retainPosition(b, u)) return
  }
  const fresh =
    contact && !contact.visible && now - contact.at < (watch ? 2.85 : bold ? 0.8 : cautious ? 2.2 : 1.65)
  const tactical = b.revision >= 34
  const shift = m.coverKind === 'clear lane'
  const advance = mode === 'Advance'
  const lowAmmo = u.mag + u.ammo === 0
  // Checkpoint work can still be completed without ammunition. Judge the
  // approach from this operator's contacts, never the opposing roster.
  const waitForAmmo =
    lowAmmo &&
    (!b.plan.operation?.revision ||
      (!advance && (b.revision < 65 || now - u.lastThreat < 8 || !indispensable(b, u))) ||
      !!seen ||
      !!u.target ||
      fresh ||
      incoming ||
      injured ||
      u.pinned ||
      !!u.aid ||
      !!u.drag ||
      !!u.reload ||
      !!u.jam ||
      !!b.war?.closing)
  patrol(b, u)
  const human = lifelike(b)
  if (human && m.threatSince < 0 && (contact || incoming)) m.threatSince = now
  // Once he has decided he is on his own, a quiet spell does not undo it.
  const lastMan = human && !!m.alone && !m.pressOn
  const hurry = urgent || leaving(b, u)
  const play = human
    ? activePlay(
        b,
        u,
        urgent ||
          !!support ||
          covering ||
          duty ||
          !!u.aid ||
          !!u.drag ||
          !!u.post ||
          !!u.lift ||
          injured,
      )
    : undefined
  const called = play && play.state !== 'Arrived' ? play : undefined
  const falling = play?.intent === 'Break'
  // The pair waits four seconds or so for the others to open up. After that
  // it goes on its own, unless somebody is standing there looking at it.
  const tired =
    seasoned(b) &&
    !!called &&
    called.until - now < 10.5 - 1.5 * roll(b, u, called.until * 20) &&
    !contact?.visible
  const bound = called && (falling || called.state || baseIsFiring(b, u) || tired) ? called : undefined
  // Thrown smoke is worth nothing until it has built, and little after that.
  if (m.smoke && (now > m.smokeAt + 8 || distance(u, m.smoke) > 26)) m.smoke = undefined
  const screened =
    human &&
    !!m.smoke &&
    now >= m.smokeAt &&
    !u.pinned &&
    !fire &&
    m.contacts.every((c) => now - c.at > 4 || c.cue === 'Fallen' || smokeBetween(b, u, c) < 0.55)
  if (seasoned(b) && u.cover && m.shelter && m.settledAt < 0 && distance(u, u.cover) < 0.2)
    m.settledAt = now
  // Pressed to get there is one thing. Too late to take a look is another.
  const breath =
    seasoned(b) &&
    !shortOfTime(b, u) &&
    b.duration - now >= 20 &&
    !b.war?.closing &&
    !screened &&
    !bound &&
    !leaving(b, u)
  m.lingering = lingers(b, u, contact, hurry || screened || !!bound, breath)
  // He had a place in the circle a moment ago. It is still his.
  const kept =
    seasoned(b) &&
    m.stood?.center === b.center &&
    now - m.stood.at < 20 &&
    mode === 'Balanced' &&
    !hurry &&
    !b.plan.elimination &&
    inObjective(b, u)
  const arrived = distance(u, u.goal) < 0.2 || kept
  const formation = formationPoint(b, u)
  const zone = b.war?.current.zone ?? 'A'
  const far = !b.plan.elimination && distance(u, b.center) > radius
  const lostShelter = u.cover && m.shelter && !b.boxes.includes(m.shelter)
  const peek = b.revision >= 52 ? updatePeek(b, u) : undefined
  const { point, candidate, exposed, scout, threat } = peek
    ? { point: peek.home, candidate: undefined, exposed: 0, scout: false, threat: contact }
    : planCover(b, u, {
        fresh: !!fresh,
        danger,
        urgent,
        lane: bound?.point ?? formation ?? u.goal,
      })
  const behind = !!u.cover && distance(u, u.cover) < 0.2
  const watchPlan =
    personal && !contact && !urgent && !danger && !leaving(b, u)
      ? chooseWatch(b, u, behind && scout)
      : undefined
  const guarding = watchPlan?.ally != null
  const confidence = (m.confidence - 55) * 0.25
  const weights: Option[] = []
  const exhausted = unwilling(b, u)
  const urging = namedUrge(b, u)
  const unready = exhausted && !urging
  const previous = m.options[0]?.title
  // Commitment resists tiny score changes, but cannot revive an unavailable
  // action. A new focus, incoming fire or a wound suspends it.
  const interrupted = injured || incoming || u.pinned || !!u.aid || lowAmmo || m.lastFocus !== m.primary
  const settling = now - m.chosenAt < 0.78 + veteran * 0.3

  const weighMemories =
    b.revision >= 45 &&
    !urgent &&
    !risk &&
    !committed &&
    !covering &&
    !u.pinned &&
    !u.aid &&
    !u.drag &&
    !u.post &&
    !u.jam &&
    !u.reload &&
    !leaving(b, u) &&
    (!contact || distance(u, contact) >= 10)

  const rival = weighMemories && !danger && !support && mode !== 'Hold' ? rivalry(u) : undefined
  function add(title: string, reason: string, factors: Record<string, number>) {
    if (!interrupted && !m.bias && now - m.chosenAt < 1.8) {
      if (previous === title) factors['Continue current plan'] = settling ? 10 : 5
      else if (m.previousPlan === title && settling) factors['Just left this plan'] = -7
    }
    if (rival && title === 'Advance') factors.Rivalry = relation(u, rival.id)!.chasing!
    if (
      weighMemories &&
      title === 'Watch teammate' &&
      watchPlan?.ally != null &&
      relation(u, watchPlan.ally)?.circle
    )
      factors.Clique = 9
    if (weighMemories) personalWeights(u, title, factors, watchPlan?.ally)
    if (weighMemories) {
      const peerId = title === 'Watch teammate' ? watchPlan?.ally : undefined
      const peer = peerId == null ? undefined : b.units.find((v) => v.s.id === peerId)
      fieldWeights(
        b.revision,
        u.s,
        title,
        factors,
        peer?.s,
        peerId == null ? 0 : (u.mind.allies.find((a) => a.id === peerId)?.bond ?? 0),
      )
    }
    if (weighMemories)
      memoryPriorities(b, u, title, factors, !!contact && !support && !danger && mode !== 'Hold')
    const concern = u.human.concern
    if (
      concern &&
      !grief &&
      !risk &&
      !urgent &&
      !covering &&
      !committed &&
      !u.post &&
      !u.aid &&
      !leaving(b, u)
    ) {
      const cue = concern.event === 'Loss' ? 'Squadmate killed' : 'Panic nearby'
      if (title === 'Advance' && !bold) factors[cue] = cautious ? -18 : -9
      if (title === 'Seek cover' || title === 'Use cover') factors[cue] = cautious ? 19 : bold ? 0 : 8
      if (title === 'Watch teammate' && protective) factors[cue] = 14
      if (title === 'Hold position' && u.trait === 'Methodical') factors[cue] = 16
      if (title === 'Check contact' || title === 'Recheck sector') factors[cue] = watch ? 19 : 5
      if (title.startsWith('Engage') && !danger && !u.pinned && !u.jam)
        factors[cue] = bold ? 18 : protective ? 12 : cautious ? 0 : 7
    }
    if (grief) {
      if (title === 'Advance') factors['Lost a friend'] = -12
      if (title === 'Seek cover' || title === 'Use cover') factors['Lost a friend'] = 12
    }
    if (
      risk &&
      !danger &&
      !covering &&
      !support &&
      !u.post &&
      mode !== 'Hold' &&
      contact?.visible &&
      distance(u, contact) > 9
    ) {
      const reason = risk === 2 ? 'Reckless attack' : 'Overconfidence'
      if (title === 'Advance') factors[reason] = risk === 2 ? 70 : 43
      if (title === 'Seek cover' || title === 'Use cover') factors[reason] = risk === 2 ? -48 : -25
    }
    if (retreat && contact) {
      if (title === 'Advance') factors['Self-preservation'] = -24
      if (title === 'Seek cover' || title === 'Use cover') factors['Self-preservation'] = 24
    }
    if (fighting && contact && (title.startsWith('Engage') || title === 'Advance'))
      factors['Fighting back'] = 22
    if (u.social && contact) {
      const initiative = (u.social.values.Initiative - 50) * 0.25
      if (title === 'Advance' && !injured && !lowAmmo && !u.pinned) {
        factors['Personal initiative'] = initiative
        if (support) {
          factors['Trust in cover'] = rapport(u, support.from)
          const memory = memoryOf(u, support.from, 'Cover')
          if (memory) {
            factors[memory.kind] = strength(memory)
            rememberDuring(b, u, memory, 'Advance under his cover ' + signed(strength(memory)) + '.')
          }
        }
      }
      if ((title === 'Seek cover' || title === 'Use cover') && !injured && !incoming)
        factors['Personal caution'] = -initiative * 0.76
      if (title === 'Check contact' && contact.source === 'Radio') {
        const report = u.social.reports.get(contact.number)
        factors['Trust in report'] = report?.weight ?? 0
        if (b.revision >= 63 && (report?.weight ?? 0) > 4) factors['Held the report'] = 8
        const memory = report && memoryOf(u, report.from, 'Radio')
        if (memory) {
          factors[memory.kind] = strength(memory)
          rememberDuring(b, u, memory, 'Check his report ' + signed(strength(memory)) + '.')
        }
      }
      const habit = u.impressions?.habit
      if (
        habit &&
        !danger &&
        !u.pinned &&
        !u.aid &&
        !u.jam &&
        (!u.target || distance(u, u.target) >= 10)
      ) {
        const bonus = preference(
          habit,
          title,
          contact.source === 'Radio' && !u.target,
          !!support,
          !!t.requests.length,
        )
        if (bonus) factors[habit] = bonus
      }
    }
    if (human) {
      const harm = gravity(u),
        hurt = staysBack(b, u)
      // Watching and waiting are the same thing from the outside. No new
      // thought is needed to go on with either.
      if (previous === title && quietPlans.has(title) && !interrupted && now - m.chosenAt >= 1.8)
        factors['Continue current plan'] = 7
      if (title === 'Advance') {
        if (hurt && b.progress[1 - u.side] < 2)
          factors['Walking wounded'] = -Math.round(22 + harm * 25 + (u.conscious < 50 ? 15 : 0))
        if (now < m.wary && !support && !urgent && !urging) factors.Shaken = -30
      }
      if (title === 'Hold position' && hurt && harm >= 0.45) factors['Too badly hurt'] = 28
      const settled = title === 'Use cover' || title === 'Seek cover'
      if (falling && title === 'Advance') factors['Called back'] = -80
      if (play?.state === 'Arrived') {
        if (title === 'Advance') factors['Hold where he was sent'] = -45
        if (title === 'Hold position') factors['Hold where he was sent'] = 40
      }
      if (bound && (settled || title === 'Stay down')) factors['Leader intent'] = -90
      if (bound?.state && (title.startsWith('Engage') || title === 'Advance'))
        factors['Finish the move'] = -60
      if (screened && !falling) {
        if (title === 'Advance') factors['Behind the smoke'] = 38
        if (settled) factors['Behind the smoke'] = -30
      }
      // Somebody is spending ammunition so that he can cross.
      if (move && title.startsWith('Engage')) factors['His turn to move'] = -24
      if (lastMan && (!urgent || m.alone !== 'Stand')) {
        const stands = m.alone === 'Stand'
        if (title === 'Advance') factors['Last man'] = stands ? -40 : -80
        if (title === 'Hold position') factors['Last man'] = stands ? 20 : 45
        if (title === 'Seek cover' || title === 'Use cover') factors['Last man'] = stands ? 10 : 25
      }
    }
    const sum = Object.values(factors).reduce((a, b) => a + b, 0)
    const option = { title, reason, factors, score: Math.round(clamp(sum, 1, 100)) }
    // At the score ceiling, prefer protection to engaging in the open.
    if (fire && (title === 'Seek cover' || title === 'Use cover' || title === 'Get low'))
      weights.unshift(option)
    else weights.push(option)
  }
  const hint = contact ? tag(contact) + ' to the ' + bearing(u, contact) : ''
  let scan: ReturnType<typeof recallDrill>, shelterDrill: ReturnType<typeof recallDrill>
  if (!u.target && t.requests.length && !danger && !covering) {
    add('Check request', 'Look for a threat in the requested sector before agreeing to cover.', {
      'Request for support': 76,
      [u.trait]: watch || protective ? 8 : 0,
    })
  }
  const role = combatRole(b, u)
  const free =
    !danger &&
    !u.pinned &&
    !u.jam &&
    !u.aid &&
    !u.drag &&
    !covering &&
    !duty &&
    !lowAmmo &&
    !leaving(b, u)
  const missing = looksForMate(
    b,
    u,
    human && free && !support && !contact && !u.target && !t.requests.length && now - u.lastThreat > 5,
  )
  const search = searches(b, u, human && free && !support && !contact && !u.target && !t.requests.length)
  if (search)
    add('Search the zone', 'Somebody must still be hiding in here. Look behind the walls.', {
      'Zone not secure': 100,
    })
  const post =
    b.revision >= 41 && free && !support && !search ? planPerimeter(b, u, previousPost) : undefined
  if (post)
    add('Guard objective', post.reason, {
      'Secure the perimeter': 85,
      'Take over an open sector': post.relief != null ? 15 : 0,
      'Protected position': post.box ? 6 : 0,
      [u.trait]: watch ? 7 : protective ? 4 : 0,
    })
  const rifle =
    rifleman(b, u) && free && mode === 'Balanced' && !u.post && !u.stair
      ? rifleDuty(b, u, mates)
      : undefined
  const takeTurn = rifle && support && t.leg && u.s.role !== 'Guard'
  const coverPush = rifle?.covering && !support
  const fillGap =
    rifle?.assaultLost &&
    !(human && gravity(u) >= 0.45) &&
    !coverPush &&
    u.s.role !== 'Guard' &&
    !rifle.guard &&
    t.requesting == null &&
    u.fatigue < tiredAt(b, u, 70, 58) &&
    seen < 2 &&
    (!contact || distance(u, contact) >= 14)
  if (
    rifle &&
    !support &&
    !u.target &&
    !fresh &&
    !u.cover &&
    !t.requests.length &&
    t.requesting == null
  ) {
    if (rifle.guard && !post && !search) {
      add('Guard objective', 'Stay inside zone ' + zone + ' and watch the flank.', {
        'Secure the perimeter': 94,
      })
    } else if (
      u.s.role !== 'Mover' &&
      !formation &&
      !fillGap &&
      far &&
      !b.plan.mission.task &&
      !b.plan.mission.rescue &&
      b.duration - now >= 20 &&
      b.progress[1 - u.side] < 2
    ) {
      if (rifle.watch)
        add('Cover advance', 'Watch the flank while a teammate moves ahead.', {
          [rifle.supportLost ? 'Replace lost support' : 'Cover assault']: 88,
        })
      else if (rifle.regroup)
        add('Regroup', 'Let the rest of the squad close the gap.', { 'Keep formation': 88 })
    }
  }
  const push =
    role === 'Assault' &&
    free &&
    !(human && gravity(u) >= 0.45) &&
    u.s.role !== 'Guard' &&
    !u.post &&
    u.fatigue < tiredAt(b, u, 70, 58) &&
    t.requesting == null &&
    (contact
      ? distance(u, contact) >= 12
      : far && mates.some((v) => distance(v, u.goal) < distance(u, u.goal) + 4)) &&
    (seen < 2 || !!support)
  // A single quiet contact in open terrain is a chance to close. Still
  // count exposure to other contacts, active shooters and available cover.
  const opening =
    (push || fillGap) &&
    !support &&
    !lostShelter &&
    !point &&
    contact?.visible &&
    seen === 1 &&
    !contact.cue.startsWith('Firing')
  const green = b.revision >= 50 && u.s.ops < 4
  const exposure = opening && !green ? Math.max(0, exposed - 1) : exposed
  const marksman = role === 'Marksman' && u.s.role !== 'Mover' && !advance && !committed
  const able = marksman && free && !support && !u.target && !fresh && !u.cover
  const wants = able && watchFromRear(b, u, mates)
  if (human ? keepsOverwatch(b, u, wants, able, mates) : wants)
    add('Overwatch', 'Let the squad move ahead and watch the approach from here.', {
      'Marksman spacing': 87,
    })
  const quiet = !contact && !danger && !support && !covering && !duty && !u.pinned && !u.aid && !u.drag
  const together = human ? gathering(b, u, quiet && !u.target) : undefined
  if (together?.kind === 'Close up')
    add('Close up', 'Catch up with ' + last(together.mate.s) + ' before going in.', {
      'Keep together': 90,
    })
  else if (missing)
    add('Close up', 'Nobody answered for ' + missing.name + '. Go and look where he was.', {
      'No answer': 92,
    })
  else if (together)
    add('Wait for the others', 'Let ' + last(together.mate.s) + ' catch up before going in.', {
      'Keep together': 90,
    })
  if (bound)
    add(
      falling ? 'Fall back' : 'Flank',
      falling
        ? 'The leader called to break contact. Move back a bound.'
        : 'The leader sent him round the side while the others keep firing.',
      {
        'Leader intent': falling ? 96 : 90,
        'Already on the way': bound.state ? 12 : 0,
        'Exposed advance': bound.state ? 0 : -exposure * (falling ? 4 : 14),
        Unwilling: unready && !bound.state ? (falling ? -8 : -40) : 0,
      },
    )
  if (waitsHisTurn(b, u) && !u.aid && !fire && mode !== 'Advance' && mode !== 'Withdraw')
    add(u.cover ? 'Use cover' : 'Hold position', 'Cover the others while they fall back.', {
      'Covering the withdrawal': 85,
    })
  if (play?.state === 'Arrived' && play.at && !contact && !fire && !urgent)
    add(u.cover ? 'Use cover' : 'Hold position', 'Watch the ground where they were.', {
      'Hold where he was sent': 60,
      'Leader intent': 35,
    })
  if (staring(b, u)) add('Hold position', 'Still looking at the man he shot.', { 'First man down': 120 })
  // A canister is on its way to screen this ground. Give it time to bloom.
  if (human && m.smoke && now < m.smokeAt && !urgent && (behind || u.stance === 'Prone'))
    add('Wait for smoke', 'Let the smoke build before crossing.', { 'Smoke on the way': 100 })
  if (guarding) {
    add('Watch teammate', watchPlan.reason + ' to the ' + bearing(u, watchPlan.point) + '.', {
      'Teammate occupied': 78,
      Protective: protective ? 15 : 0,
      'Willing to help': (u.social?.values.Empathy ?? 50) * 0.15,
    })
  }
  if (move) {
    add('Advance', move.reason + ' while ' + last(partner!.s) + ' covers the sector.', {
      'Cover agreed': 79,
      ...(takeTurn ? { 'Rifleman · move under cover': 14 } : {}),
      ...(push ? { 'Assault push': 12 } : {}),
      ...(marksman && !committed ? { 'Keep firing distance': -25 } : {}),
      'Finish movement': committed ? 18 : 0,
      'Protected destination': move.sheltered ? 9 : 0,
      'Separated firing angles': move.flank ? 11 : 0,
      'Preferred role': u.s.role === 'Mover' ? 10 : u.s.role === 'Guard' ? -8 : 0,
      [u.trait]: bold ? 8 : cautious && !move.sheltered ? -11 : watch && move.flank ? 6 : 0,
      'Trust in cover': rapport(u, partner!.s.id),
      'Route exposure': -move.risk,
    })
  } else if (!post && !fire && mode !== 'Hold' && !arrived && !waitForAmmo && !guard) {
    const go = advance ? 83 : 61
    const advanceReason = b.plan.elimination
      ? 'Sweep the assigned lane.'
      : far
        ? 'Move toward zone ' + zone + '.'
        : 'Move into position inside zone ' + zone + '.'
    add(
      'Advance',
      lowAmmo
        ? 'Out of ammunition. The approach looks clear. Follow Advance orders to zone ' + zone + '.'
        : partner
          ? last(partner.s) + ' is covering ' + hint + '. Move while the sector is covered.'
          : push
            ? contact
              ? 'Close the distance while the approach is clear.'
              : 'Take the lead on the approach.'
            : formation
              ? 'Move into the ' +
                u.squad.order!.formation.toLowerCase() +
                ' while closing on the objective.'
              : advance
                ? advanceReason + ' Orders favor movement.'
                : bold && contact
                  ? 'Press forward despite the contact.'
                  : advanceReason + (contact ? ' Keep watching ' + hint + '.' : ' No confirmed threat.'),
      {
        [mode + ' orders']: go,
        ...(takeTurn ? { 'Rifleman · move under cover': 14 } : {}),
        ...(fillGap ? { 'Replace lost assault': 24 } : {}),
        ...(rifle && !contact && (formation || rifle.follow) ? { 'Rejoin formation': 12 } : {}),
        ...(role === 'Medic' && u.target && !advance && !committed
          ? { 'Stay available for aid': -14 }
          : {}),
        ...(push && contact ? { 'Assault push': support ? 26 : 21 } : {}),
        ...(marksman && u.target ? { 'Keep firing distance': -25 } : {}),
        ...(tactical
          ? {
              'Exposed advance': -exposure * (support ? 8 : urgent ? 15 : 32),
              ...(green && !support && exposure > 0 ? { 'First deployments': -exposure * 14 } : {}),
              'Move by cover': scout && point ? -40 : 0,
              ...(guarding ? { 'Watch teammate': -23 } : {}),
              'Finish taking cover': u.cover && !behind && !shift && !support ? -30 : 0,
              'Under direct fire': incoming && !support ? -20 : 0,
              'Weapon unavailable': u.reload || u.jam ? -22 : 0,
            }
          : {}),
        ...(b.war && far && !danger && !u.pinned && !covering && !u.aid && !b.war.closing
          ? b.progress[1 - u.side] >= 2
            ? { 'Deny capture': 22 }
            : b.war.phases.length > 1 || b.duration - now < 20
              ? { 'Objective urgency': 12 }
              : !u.side && b.plan.mission.front?.closedThrough
                ? { 'Road clearance': 7 }
                : {}
          : {}),
        Confidence: confidence,
        'Squad cohesion': coordinated(b, u) ? Math.round((u.squad.cohesion - 65) * 0.22) : 0,
        'Taking initiative': u.squad.status === 'Initiative' ? 9 : 0,
        'Veteran guidance': u.squad.guide?.active ? 16 : 0,
        'Lost direction': u.squad.status === 'Scattered' ? -24 : u.squad.status === 'Unclear' ? -13 : 0,
        [u.trait]: bold
          ? 12
          : watch
            ? -5
            : cautious && contact
              ? -10
              : protective && contact && !mates.length
                ? -6
                : 0,
        'Supporting fire': support ? (cautious ? 14 : bold ? 18 : 16) + veteran * 4 : 0,
        'Asked for cover': support?.request != null ? 8 : 0,
        'Partner experience': support ? familiarity(u, support.from) : 0,
        'Finish short move': committed ? 15 : 0,
        'Reachable stop': support && t.leg && t.leg.risk < 4 ? 6 : 0,
        'Preferred role': support ? (u.s.role === 'Mover' ? 8 : u.s.role === 'Guard' ? -8 : 0) : 0,
        'Exposed path': support && t.leg ? -t.leg.risk : 0,
        'No clear bound': support && !t.leg ? -48 : 0,
        'Earlier incoming fire': -caution(u, now, t.leg?.point ?? u.goal) * (support ? 0.5 : 1),
        'Covered reload': duty ? -32 : 0,
        'Awaiting support': t.requesting != null && !support && !danger ? -12 : 0,
        'Settle and observe': t.settleUntil > now ? -36 : 0,
        'Covering teammate': covering ? -30 : 0,
        'Outside objective': far ? 3 : 0,
        ...(m.lingering ? { 'Leaving shelter': -30 } : {}),
        'Incoming fire': incoming ? -13 : 0,
        Wounded: injured ? -25 : 0,
        'Paused to confirm':
          !u.target &&
          contact?.lastLost != null &&
          now - contact.lastLost < 0.85 &&
          (previous?.startsWith('Engage') || previous === 'Check contact')
            ? -14
            : 0,
        'Moving shot': u.target ? (weaponFamily(u.s.gun) === 3 ? -21 : -7) : 0,
        Fatigue: -u.fatigue * 0.18,
        'Fireteam watch': b.revision >= 63 && m.fireteam?.watch ? -22 : 0,
        'Heard covering':
          b.revision >= 63 && m.heardVoice?.line === 'covering' && b.time < (m.heardVoice.until ?? 0)
            ? 12
            : 0,
        'Leader intent': intentAdvance(b, u),
        Unwilling: unready ? -28 : 0,
      },
    )
  }
  // Flat on the ground with a clear lane and a second to breathe: shoot back.
  const fromGround =
    human &&
    u.stance === 'Prone' &&
    !!u.target &&
    !u.pinned &&
    now - u.lastThreat > 1.2 &&
    shotHeight(b, u, u.target, 0.32) != null
  // He is up and running because of that fire. Lying down in it helps nobody.
  const breaking = seasoned(b) && falling && !!bound?.state && !u.pinned
  if (!breaking && fire && !point && !fromGround && (!u.target || distance(u, u.target) > 8)) {
    add('Get low', 'No short route to shelter. Get down and watch the direction of fire.', {
      'Open ground under fire': 100,
    })
  } else if (
    !breaking &&
    tactical &&
    !point &&
    !u.target &&
    now - u.lastThreat < 1.1 &&
    !u.aid &&
    !leaving(b, u)
  ) {
    add('Get low', 'Incoming fire and no reachable shelter. Drop and check the bearing.', {
      'Caught in the open': 95,
    })
  }
  if (u.target && contact && !lowAmmo) {
    const suppress = modern ? m.weapon?.mode === 'Suppress contact' : suppressing(b, u, u.target)
    const reason = coverPush
      ? 'Keep firing while a teammate moves.'
      : suppress
        ? 'Pin the contact with a sustained burst.'
        : marksman && distance(u, contact) >= 12
          ? 'Stay back for a precise shot.'
          : contact.cue === 'Firing this way'
            ? 'Incoming fire makes this the most urgent threat.'
            : weaponFamily(u.s.gun) === 3
              ? 'Brace the support weapon for a steadier burst.'
              : distance(u, contact) < 12
                ? 'The contact is close. Stop for a clear shot.'
                : 'Stop moving to steady the weapon.'
    add(
      'Engage ' + tag(contact),
      (covering
        ? coveringCall?.task === 'Rescue'
          ? 'Cover the rescue while a teammate pulls a casualty to shelter.'
          : coveringCall?.task === 'Aid'
            ? 'Watch the approach during treatment.'
            : coveringCall?.task === 'Reload'
              ? 'Cover a teammate during a reload.'
              : 'Cover a teammate while they move.'
        : reason) +
        ' ' +
        Math.round(distance(u, contact)) +
        ' m ' +
        bearing(u, contact) +
        '.',
      {
        'Visible target': 70,
        ...(coverPush ? { [rifle.supportLost ? 'Replace lost support' : 'Cover assault']: 16 } : {}),
        ...(rifle && t.returnTo && !support ? { 'Return covering fire': 14 } : {}),
        ...(marksman && distance(u, contact) >= 12 ? { 'Marksman aim': 14 } : {}),
        ...(suppress ? { 'Suppress contact': 12 } : {}),
        'Covering teammate': covering ? 21 : 0,
        'Close range': distance(u, contact) < 12 ? 17 : 0,
        'Firing this way': contact.cue === 'Firing this way' ? 11 : 0,
        'Brace weapon': weaponFamily(u.s.gun) === 3 ? 8 : 0,
        Methodical: u.trait === 'Methodical' ? 5 : 0,
        Reloading: u.reload > 0 ? -34 : 0,
        // A visible man on the objective is worth stopping for. Rushing past
        // him lets the capture finish before the squad arrives.
        'Deny capture':
          b.revision >= 63 &&
          b.mode(u) === 'Advance' &&
          !!b.war &&
          b.progress[1 - u.side] >= 2 &&
          contact.visible &&
          distance(contact, b.center) <= radius
            ? 22
            : 0,
        'Leader intent':
          b.revision >= 63 &&
          b.mode(u) === 'Balanced' &&
          m.intent === 'Base of fire' &&
          contact &&
          !underFire(b, u) &&
          b.time >= u.duckUntil &&
          b.time - u.lastThreat >= 2.3
            ? 6
            : 0,
      },
    )
  }
  if (!u.target && contact) {
    if (
      fresh &&
      !danger &&
      !covering &&
      !u.aid &&
      !u.jam &&
      !u.pinned &&
      (contact.source === 'Radio' || contact.source === 'Sound')
    )
      scan = recallDrill(b, u, 'Contact check')
    add(
      'Check contact',
      (contact.source === 'Sight'
        ? 'Lost sight of '
        : contact.source === 'Radio'
          ? 'Check the reported position of '
          : 'Turn toward ') +
        hint +
        '. Wait for visual confirmation.',
      {
        ...(scan ? { 'Contact check': 6 + scan.level * 3 } : {}),
        [fresh ? 'Recent evidence' : 'Old evidence']: fresh ? 65 : 27,
        ...(fresh && !incoming && previous !== 'Check contact' && alreadyChecked(b, u, contact)
          ? { 'Same quarter as before': -38 }
          : {}),
        ...(seasoned(b) && previous === 'Check contact' && now - m.chosenAt < 1.5
          ? { 'Look properly': 25 }
          : {}),
        [u.trait]: watch ? 10 : bold ? -7 : cautious ? 6 : 0,
        'Incoming fire': incoming ? 7 : 0,
        'Hold assigned sector': covering ? 25 : 0,
      },
    )
  }
  if (!contact && m.recheck && !lowAmmo) {
    add(
      'Recheck sector',
      'No confirmed contact. Check the old sighting to the ' + bearing(u, m.recheck) + '.',
      { 'Earlier sighting': 50, [u.trait]: watch ? 13 : cautious ? 15 : bold ? -12 : 0 },
    )
  }
  if (human) {
    if (winded(b, u, incoming || urgent))
      add('Catch breath', 'Winded. Takes a knee until his breathing settles.', { Fatigue: 96 })
  } else if (!u.target && u.fatigue > 64 && !incoming && !advance) {
    add('Catch breath', 'Fatigue is slowing movement. Rest while the sector is quiet.', {
      Fatigue: u.fatigue * 0.93,
    })
  }
  if (unready && !fire && !(human && (u.target || urgent))) {
    const need = urgeName(b, u)
    m.unwillingUntil = now + 2.2
    add('Stay down', 'Too spent or frightened to bound. Waiting for ' + need + ' to call him forward.', {
      Unwilling: human ? 90 : 82,
      Fatigue: u.fatigue * 0.2,
    })
  } else if (b.revision >= 63) m.unwillingUntil = 0
  add(
    'Hold position',
    waitForAmmo
      ? 'Out of ammunition. Wait for a nearby teammate with a compatible weapon.'
      : mode === 'Hold'
        ? 'Orders are to hold this position. Scan the approaches.'
        : arrived
          ? 'Reached the assigned position. Watch the approaches.'
          : 'Pause and scan the route ahead.',
    {
      [waitForAmmo
        ? 'Out of ammunition'
        : mode === 'Hold'
          ? 'Hold orders'
          : arrived
            ? 'In position'
            : 'Base priority']: waitForAmmo ? 69 : mode === 'Hold' || arrived ? 46 : 22,
      'Leader intent':
        b.revision >= 63 &&
        b.mode(u) === 'Balanced' &&
        (m.intent === 'Base of fire' || m.intent === 'Break') &&
        contact &&
        !underFire(b, u) &&
        b.time >= u.duckUntil &&
        b.time - u.lastThreat >= 2.3
          ? 6
          : 0,
    },
  )
  if (b.revision >= 63 && holdingDrill(b, u)) {
    const drill =
      m.doorCheck && b.time < m.doorCheck.until && !m.doorCheck.opened
        ? { title: 'Check doorway', reason: m.doorCheck.reason }
        : m.cornerCheck && b.time < m.cornerCheck.until
          ? { title: 'Pie corner', reason: m.cornerCheck.reason }
          : m.roomCheck && b.time < m.roomCheck.until
            ? { title: 'Clear room', reason: m.roomCheck.reason }
            : undefined
    if (drill) add(drill.title, drill.reason, { 'Close combat drill': 97 })
  }
  if (point && scout && !guarding) {
    const kind = candidate?.kind ?? m.coverKind
    add(
      behind ? 'Use cover' : 'Seek cover',
      behind
        ? watchPlan
          ? watchPlan.reason + ' to the ' + bearing(u, watchPlan.point) + ' from the ' + kind + '.'
          : 'Scan the approaches from the ' + kind + ' before moving on.'
        : 'Move behind the ' + kind + ' along the assigned route. No confirmed contact.',
      { 'Sheltered approach': 90, 'Position chosen': u.cover ? 10 : 0 },
    )
  }
  if (peek) {
    weights.unshift({
      title: 'Use cover',
      reason: peek.reason,
      score: 100,
      factors: { [peek.back != null ? 'Break sight' : 'Fire from cover']: 100 },
    })
  } else if (point && fire) {
    const kind = candidate?.kind ?? m.coverKind
    const cause =
      fire.source === 'Cover hit'
        ? 'A round struck nearby cover.'
        : fire.source === 'Observed fire'
          ? 'Someone is firing this way.'
          : 'Incoming fire.'
    const reason = behind
      ? 'The ' + kind + ' blocks that direction. Wait for a lull.'
      : 'Take the short route to the ' + kind + ' before advancing.'
    add(behind ? 'Use cover' : 'Seek cover', cause + ' ' + reason, {
      [fire.source]: 80,
      [behind ? 'Already protected' : 'Short move to shelter']: 20,
      ...(green ? { 'First deployments': 12 } : {}),
    })
    if (behind && u.study && contact) witnessed(u, 'Cover selection')
  } else if (point && !(scout && seasoned(b)) && contact && threat && !move && !(guard && !behind)) {
    const settled = distance(u, point) < 0.2
    if (
      u.study &&
      (incoming || injured || u.stress > 38 || contact.visible || u.reload > 0) &&
      !u.pinned &&
      !u.aid
    ) {
      if (settled && (incoming || injured || u.stress > 38)) witnessed(u, 'Cover selection')
      shelterDrill = recallDrill(b, u, 'Cover selection')
    }
    const kind = candidate?.kind ?? m.coverKind
    const count =
      candidate?.protectedFrom ??
      m.contacts.filter(
        (c) =>
          (c === contact || certainty(c, now) > 0.36) &&
          !sight(b.boxes, b.terrain, point, c, 0.73, 1.45),
      ).length
    const pressure = injured
      ? 'Wounded'
      : incoming
        ? 'Under fire'
        : u.reload > 0
          ? 'Reloading'
          : watch
            ? 'Keeping a low profile'
            : seen > 1
              ? 'Multiple threats'
              : 'Contact ' + tag(contact)
    if (candidate && u.cover) {
      add(
        'Seek cover',
        (contact.visible ? 'The barrel is blocked. Move to the ' : 'The view is blocked. Move to the ') +
          kind +
          ' for another angle on the last sighting of ' +
          tag(contact) +
          '.',
        {
          'Blocked view': 65,
          'Protected firing position': 24,
          'Short crossing': 8 - candidate.exposure * candidate.length,
        },
      )
    } else if (shift && u.cover)
      add('Clear firing lane', 'A teammate is in the line of fire. Step aside to get a clear angle.', {
        'Line blocked': 96,
      })
    else
      add(
        settled ? 'Use cover' : 'Seek cover',
        pressure +
          '. ' +
          (settled ? 'Stay by the ' : 'Move to the ') +
          kind +
          (count > 1
            ? ' for protection from ' + count + ' directions.'
            : ' for protection from ' + tag(threat) + '.'),
        {
          Shelter: 69,
          ...(tactical
            ? {
                'Break line of fire': incoming || injured || u.reload || u.jam ? 24 : 0,
                'Nearby protection': distance(u, point) <= 6 && (contact.visible || fresh) ? 12 : 0,
                'Avoid open ground': exposed * 15,
                'Complete bound': u.cover && !settled ? 16 : 0,
                'Keep firing lane': covering && !settled ? -38 : 0,
                'Close threat': !danger && !settled && distance(u, contact) < 10 ? -28 : 0,
              }
            : {}),
          ...(shelterDrill ? { 'Cover selection': 5 + 4 * shelterDrill.level } : {}),
          ...(u.study &&
          u.s.setback?.drill === 'Cover selection' &&
          !injured &&
          (fresh || contact.visible)
            ? { 'Wary of exposure': 10 }
            : {}),
          'Covered route': support && !settled ? 8 : 0,
          'Finish short move': committed && !settled && u.cover ? 10 : 0,
          'Earlier incoming fire': settled ? 0 : -caution(u, now, point) * 0.45,
          [u.trait]: watch ? 9 : bold ? -4 : cautious ? 13 : 0,
          'Incoming fire': incoming ? 15 : 0,
          [injured ? 'Wounded' : 'Out of ammunition']: injured || lowAmmo ? 22 : 0,
          'Multiple threats': seen > 1 ? 6 : 0,
          Reloading: u.reload > 0 ? 11 : 0,
          'Position chosen': u.cover ? 12 : 0,
          ...(b.revision >= 50 &&
          contact.visible &&
          !shift &&
          !support &&
          !risk &&
          distance(u, contact) > 10
            ? {
                'Enemy in view':
                  (settled ? 12 : distance(u, point) < 6 ? 8 : 0) +
                  (green ? 10 : 0) +
                  (contact.cue === 'Firing this way' ? 12 : 0),
              }
            : {}),
          'Almost there': u.cover && !settled && distance(u, point) < 2 ? 7 : 0,
          'Checking from cover': settled && now < m.peekUntil ? 21 : 0,
          'Route and protection': -(candidate?.cost ?? 0) * 1.7,
          'Advance orders': advance && (!tactical || !danger) ? -12 : 0,
          'No immediate threat': settled && !u.target && !fresh && !danger && !m.lingering ? -43 : 0,
          ...(m.lingering ? { 'Watch where he went down': 25 } : {}),
          'Old evidence':
            contact.visible || fresh || m.lingering ? 0 : u.cover && !settled ? (human ? 0 : -10) : -22,
        },
      )
  }
  reconsider(
    b,
    u,
    weights,
    !!peek ||
      injured ||
      incoming ||
      !!u.aid ||
      u.pinned ||
      lowAmmo ||
      !!u.reload ||
      !!u.jam ||
      (!!u.target && distance(u, u.target) < 10),
  )
  const choice = weights[0].title
  if (choice === 'Advance' && behind && contact)
    m.leftCover = { at: now, number: contact.number, x: contact.x, y: contact.y }
  if (choice === 'Get low') m.lowSince ??= now
  else if (behind || (!fire && now - u.lastThreat > 4)) m.lowSince = undefined
  // Ask before abandoning a protected position on an exposed route.
  // Routine moves out of contact, emergencies and independent pairs continue.
  if (
    b.revision >= 54 &&
    !support &&
    !covering &&
    !danger &&
    !risk &&
    !peek &&
    !u.aid &&
    !u.drag &&
    contact &&
    (exposed > 0 || t.requesting != null) &&
    squadPlay(b, u) &&
    choice === 'Advance' &&
    coverAt(b, u, contact)
  ) {
    const id = t.requesting ?? requestCover(b, u, contact, undefined, true)
    if (id != null && waitForFire(b, u, b.signals[id]) && retainPosition(b, u)) return
  }
  if (fire && (choice === 'Seek cover' || choice === 'Use cover' || choice === 'Get low'))
    fire.decided ??= now
  const factors = weights[0].factors
  actingOn(b, u, choice, factors)
  if (rival && factors.Rivalry)
    acted(
      b,
      u,
      rival.id,
      'Rivalry',
      rival.name + ' is getting ahead. Advance priority +' + factors.Rivalry + '.',
    )
  if (factors.Clique && watchPlan?.ally != null)
    acted(
      b,
      u,
      watchPlan.ally,
      'Clique',
      'Watching ' + relation(u, watchPlan.ally)!.name + ' from his circle. Guard priority +9.',
    )
  if (scan && factors['Contact check'])
    applied(
      b,
      u,
      scan,
      'Checked a fresh ' +
        contact!.source.toLowerCase() +
        ' cue. Priority +' +
        factors['Contact check'] +
        '.',
    )
  if (shelterDrill && factors['Cover selection'])
    applied(b, u, shelterDrill, choice + ' on contact. Priority +' + factors['Cover selection'] + '.')
  if (factors['Wary of exposure'])
    aftereffect(b, u, 'Cover selection', 'Shelter priority +10 on contact.')
  const habit = u.impressions?.habit
  if (habit && weights[0].factors[habit]) applyHabit(b, u, choice, weights[0].factors[habit])
  commitSupport(b, u, choice, point)
  if (choice === 'Check contact' && contact) m.checked = { at: now, x: contact.x, y: contact.y }
  if (previous !== choice) {
    m.chosenAt = now
    m.previousPlan = previous ?? ''
  }
  m.lastFocus = m.primary
  m.evaluatedAt = now
  m.options = weights
  if (personal) {
    m.watch = choice === 'Watch teammate' || choice === 'Use cover' ? watchPlan : undefined
    if (m.watch?.purpose) purposeGuard(b, u, m.watch.reason)
    if (m.watch?.ally != null) {
      m.nextGuard = m.watch.until + 3
      practice(b, u, 'Two taps', m.watch.reason + '.')
      stoodBy(b, u, m.watch.ally, 'Watched the approach while he was occupied.')
    }
  }
  if (choice === 'Guard objective' && post) {
    m.stood = { center: b.center, at: now }
    m.perimeter = post
    if (post.stop !== previousPost?.stop) u.path = []
    if (post.relief != null && post.relief !== previousPost?.relief)
      note(b, u, 'Action', 'Sector covered', post.reason)
    u.cover = m.shelter = undefined
    m.coverKind = ''
  } else if (choice === 'Watch teammate') {
    // Keep an occupied stop. A proposed diversion has not been accepted.
    u.path = []
  } else if (choice === 'Seek cover' || choice === 'Use cover' || choice === 'Clear firing lane') {
    if (candidate) {
      u.cover = candidate.point
      u.leaveAt = now + (watch || cautious ? 7 : bold ? 3.6 : 5.1) + veteran
      if (tactical) {
        m.coverGoal = u.goal
        m.settledAt = -1
        u.leaveAt += candidate.length / 2
      }
      m.shelter = candidate.box
      m.coverKind = candidate.kind
      if (m.coverReview) m.coverReview.accepted = true
      u.path = candidate.via ? [candidate.via, candidate.point] : [candidate.point]
    }
  } else if (u.cover && !u.pinned && choice !== 'Wait for smoke') {
    u.cover = undefined
    m.coverKind = ''
    m.shelter = undefined
    u.path = []
    u.nextCover = now + (tactical ? 0.6 : 1.3)
  }
  u.advancing =
    choice === 'Advance' ||
    choice === 'Search the zone' ||
    choice === 'Close up' ||
    choice === 'Flank' ||
    choice === 'Fall back'
  m.going =
    choice === 'Close up'
      ? (missing ?? together?.point)
      : choice === 'Search the zone'
        ? search
        : choice === 'Flank' || choice === 'Fall back'
          ? bound?.point
          : undefined
  if (bound && m.going === bound.point) beginPlay(b, u)
  m.hustle =
    human && ((!!bound && m.going === bound.point) || (choice === 'Advance' && (screened || !!move)))
  if (choice === 'Wait for the others') m.gathered += now - (previous === choice ? m.waitedAt : now)
  m.waitedAt = now
  if (
    b.revision >= 63 &&
    u.advancing &&
    previous !== 'Advance' &&
    (radioMode(b, u) === 'Silent' || b.plan.coordination?.[u.side] === 'Pairs')
  )
    speak(b, u, 'moving')
  if (role === 'Assault') u.assaulting = u.advancing && push && mode === 'Balanced'
  if (!coverPush && !(rifle && t.returnTo)) requestCover(b, u, contact)
  if (now >= m.nextSweep) {
    m.nextSweep = now + 0.8 + b.rng() * 0.65
    if (human) {
      // Rest the eyes on one place, sometimes for a good while. Nerves cut
      // every look short.
      const r = b.rng()
      const tense = u.stress > 25 || now - u.lastThreat < 8
      m.nextSweep = now + (tense ? 0.6 + r * 0.8 : 0.9 + r * r * 2.6)
    }
    m.sweep = (m.sweep <= 0 ? 1 : -1) * (0.32 + b.rng() * 0.36) * (watch ? 1.4 : bold ? 0.67 : 1)
    if (tactical) m.scanStep++
    if (seasoned(b) && !contact) {
      m.idle = nextLook(b, u)
      if (u.stress <= 25 && now - u.lastThreat >= 8) m.nextSweep = now + m.idle.seconds
    }
  }
}

// He stopped and looked that way a moment ago. Another shot from the same
// quarter does not stop him again.
function alreadyChecked(b: Battle, u: Unit, c: Contact) {
  const old = u.mind.checked
  if (!seasoned(b) || !old || c.source === 'Sight' || distance(u, c) < 12) return false
  const since = b.time - old.at
  const bearingTo = (p: Point) => Math.atan2(p.y - u.y, p.x - u.x)
  const same = Math.cos(bearingTo(c) - bearingTo(old))
  return since < 5 ? same > 0.5 : since < 12 && (distance(old, c) < 10 || same > 0.88)
}

function ownedSector(b: Battle, u: Unit, ahead: number) {
  const hand = u.slot % 2 ? -1 : 1
  const strain = clamp(u.stress / 100 + u.human.fear / 120, 0, 1)
  const half = (u.trait === 'Watchful' ? 0.95 : 0.72) * (1 - strain * 0.45)
  const buddy = u.mind.allies.find((a) => a.id === (u.s.buddy ?? -1)) ?? u.mind.allies[0]
  const gap = buddy ? 0.28 : 0.42
  return { angle: ahead + hand * gap, half }
}

function sectorOffset(b: Battle, u: Unit, half: number) {
  const beat = (lifelike(b) ? u.mind.scanStep * 2 : Math.floor(b.time * 2)) + u.s.id * 3 + u.slot
  const pick = ((beat * 17) % 13) / 12
  const side = (beat + u.slot) % 2 ? 1 : -1
  // Most looks stay inside the owned sector. A staggered glance checks the
  // outer edge so a quiet flank is not left unseen.
  if ((beat + u.slot * 2) % 5 === 0) return side * (half + 0.55 + pick * 0.45)
  return side * (0.18 + pick * 0.82) * half
}

function unwilling(b: Battle, u: Unit) {
  if (lifelike(b)) return spent(b, u)
  return (
    b.revision >= 63 &&
    b.mode(u) !== 'Hold' &&
    ((u.fatigue > 72 && (b.revision < 65 || !!currentContact(u) || b.time - u.lastThreat < 6)) ||
      u.human.fear > 48 ||
      u.human.exhaustion > 55)
  )
}

function urgeName(b: Battle, u: Unit) {
  const leader = b.units.find((v) => v.side === u.side && v.s.id === u.squad.commander && !v.down)
  if (leader && leader !== u) return last(leader.s)
  const mate = u.mind.allies[0]
  return mate ? mate.name : 'a teammate'
}

function namedUrge(b: Battle, u: Unit) {
  if (b.revision < 63) return false
  if (lifelike(b)) return urged(b, u)
  return b.units.some((v) => {
    if (v === u || v.side !== u.side || v.down || v.reserve || distance(u, v) > 8) return false
    const known = distance(u, v) < 5 || u.mind.allies.some((a) => a.id === v.s.id)
    if (!known) return false
    return v.moving
  })
}

function intentAdvance(b: Battle, u: Unit) {
  const intent = u.mind.intent
  if (
    b.revision < 63 ||
    !intent ||
    b.mode(u) !== 'Balanced' ||
    !currentContact(u) ||
    b.time < u.duckUntil ||
    underFire(b, u) ||
    b.time - u.lastThreat < 2.3 ||
    holdingCover(b, u) ||
    u.mind.team.crossing
  )
    return 0
  if (intent === 'Flank') {
    if (u.mind.team.leg?.flank) return 6
    // The others go round. He stays and shoots.
    return seasoned(b) && u.mind.play?.aim && !u.mind.play.point ? -16 : 0
  }
  if (intent === 'Base of fire') return -8
  if (intent === 'Break') return -12
  return 0
}

export function lookAt(b: Battle, u: Unit) {
  u.mind.headOnly = false
  if (running(b, u) && u.path[0]) return u.path[0]
  if (u.target) return u.target
  // A man with a score to settle has eyes for nobody else.
  if (seasoned(b) && u.feud && !u.feud.outcome) {
    const him = u.mind.allies.find((a) => a.id === u.feud?.peer)
    if (him) return him
  }
  const held = u.mind.play
  if (held?.state === 'Arrived' && held.at && b.time < held.until && !currentContact(u)) return held.at
  if (u.mind.glimpse && b.time < u.mind.glimpse.until && !currentContact(u)) return u.mind.glimpse
  if (
    b.revision >= 63 &&
    u.mind.doorCheck &&
    !u.mind.doorCheck.opened &&
    b.time < u.mind.doorCheck.until
  )
    return { x: u.mind.doorCheck.x, y: u.mind.doorCheck.y }
  if (b.revision >= 63 && u.mind.cornerCheck && b.time < u.mind.cornerCheck.until)
    return { x: u.mind.cornerCheck.x, y: u.mind.cornerCheck.y }
  if (b.revision >= 63 && u.mind.roomCheck && b.time < u.mind.roomCheck.until)
    return { x: u.mind.roomCheck.x, y: u.mind.roomCheck.y }
  const corner = u.mind.corner
  if (
    corner &&
    !corner.looked &&
    b.time - corner.at < 4 &&
    u.lastThreat <= corner.at &&
    u.path.some((p) => distance(p, corner) < 1) &&
    !currentContact(u)?.visible
  )
    return corner.look
  const heard = b.revision >= 63 ? heardLook(u, b.time) : undefined
  const t = u.mind.team
  const tactical =
    !!u.mind.heardVoice?.ally &&
    (u.mind.heardVoice.line === 'covering' ||
      u.mind.heardVoice.line === 'reloading' ||
      u.mind.heardVoice.line === 'moving')
  // A fresh contact, even one just lost from sight, keeps the eyes. A shout
  // still turns the head when there is no recent sighting to hold.
  const fresh = currentContact(u)
  const holdingSight = !!fresh && fresh.source === 'Sight' && b.time - fresh.at < 3.2
  if (heard && !holdingCover(b, u) && !holdingSight && !(tactical && fresh)) return heard
  if (t.covering != null) {
    const call = b.signals[t.covering]
    const seen = currentContact(u)
    if (call.fire && seen?.number === call.fire.focus && seen.source === 'Sight') return seen
    return call.point
  }
  if (b.revision >= 63 && t.voiceUntil > b.time) {
    const seen = currentContact(u)
    if (seen?.source === 'Sight') return seen
    if (t.voicePoint) return t.voicePoint
  }
  if (t.requests.length && u.mind.options[0]?.title === 'Check request') {
    const q = b.signals[t.requests[0]]
    if (b.time >= q.recipients[0].arrived! + reaction(u) * 0.5) return q.point
  }
  const c = currentContact(u)
  if (c && c.source !== 'Sight' && b.time < u.mind.orientAt) return
  const post = u.mind.perimeter
  if (!c && post && post.center === b.center && !u.aid && !u.drag) {
    const look = u.mind.idle
    if (look && !u.moving) {
      if (look.at) {
        u.mind.headOnly = true
        return look.at
      }
      const tight = look.kind === 'Back' || look.kind === 'Wide' ? 1 : 0.7
      const angle = Math.atan2(post.point.y - u.y, post.point.x - u.x) + look.offset * tight
      return { x: u.x + Math.cos(angle) * 10, y: u.y + Math.sin(angle) * 10 }
    }
    // Stagger over-the-shoulder checks so guards can still notice a quiet
    // approach from behind without the whole line looking away at once.
    const phase = (u.mind.scanStep + u.slot) % 12
    const offset =
      !u.moving && phase % 6 === 4
        ? phase === 4
          ? 2.55
          : -2.55
        : u.mind.sweep * (u.trait === 'Watchful' ? 0.55 : 0.3)
    const angle = Math.atan2(post.point.y - u.y, post.point.x - u.x) + offset
    return { x: u.x + Math.cos(angle) * 10, y: u.y + Math.sin(angle) * 10 }
  }
  if (!c && u.mind.watch && b.time < u.mind.watch.until) return u.mind.watch.point
  if (!c && u.mind.errand) {
    const ground = watching(b, u)
    if (ground) return ground
  }
  const ahead = u.moving ? travelDirection(u) : u.side ? Math.PI : 0
  let angle = ahead,
    offset = u.mind.sweep
  const keepWatching = b.revision >= 34 ? b.time < u.mind.peekUntil : !u.moving
  // Now and then his eyes go back to where the last one was.
  const mindful = !!c && believed(b, c) > 0 && u.mind.scanStep % 4 !== 0
  // Nobody else to worry about, and he knows exactly where that one went.
  const pinsDown =
    seasoned(b) &&
    !!c &&
    !u.moving &&
    c.source === 'Sight' &&
    c.cue !== 'Fallen' &&
    u.mind.contacts.filter((k) => b.time - k.at < 8).length === 1 &&
    b.time - c.at < 5 + 1.5 * experience(u)
  if (c && (b.time - c.at < 3.2 || keepWatching || mindful || pinsDown)) {
    const estimate = searchPoint(b, u, c)
    angle = Math.atan2(estimate.y - u.y, estimate.x - u.x)
    offset *= pinsDown || b.time - c.at < 0.6 || c.cue === 'Fallen' ? 0 : 0.57
  } else if (!c && u.mind.recheck) {
    const s = u.mind.recheck
    angle = Math.atan2(s.y - u.y, s.x - u.x)
    offset *= 0.24
  } else if (!c && u.mind.idle) {
    const look = u.mind.idle
    u.mind.sector = ownedSector(b, u, ahead)
    if (look.at) {
      u.mind.headOnly = true
      return look.at
    }
    angle = ahead
    offset = look.offset
  } else if (b.revision >= 63 && !c) {
    const sector = ownedSector(b, u, ahead)
    u.mind.sector = sector
    if (rifleman(b, u) && (b.revision < 36 || (u.mind.scanStep % 4 < 2 && !leaving(b, u)))) {
      angle = u.side ? Math.PI : 0
      offset = flankSweep(b, u)
    } else {
      const phase = (u.mind.scanStep + (u.slot % 4)) % 8
      if (phase % 2 === 0) {
        const side = (phase % 4 === 0) !== !!(u.slot % 2) ? 1 : -1
        const wide = phase >= 4
        const checkingFlank = u.trait === 'Watchful' && u.moving
        angle = ahead
        offset = side * (wide ? (u.moving ? (checkingFlank ? 1.98 : 1.42) : 2.35) : 1.04)
      } else {
        angle = ahead
        offset = clamp(
          u.mind.sweep * 0.4 * 0.55 + sectorOffset(b, u, sector.half) * 0.45 + (sector.angle - ahead),
          -sector.half,
          sector.half,
        )
      }
    }
  } else if (!c && rifleman(b, u) && (b.revision < 36 || (u.mind.scanStep % 4 < 2 && !leaving(b, u)))) {
    angle = u.side ? Math.PI : 0
    offset = flankSweep(b, u)
  } else if (b.revision >= 34) {
    // Alternate forward checks with looks to both flanks. Neighbours cover
    // opposite arcs, and a stationary watch occasionally checks the rear.
    const phase = (u.mind.scanStep + (u.slot % 4)) % 8
    if (phase % 2 === 0) {
      const side = (phase % 4 === 0) !== !!(u.slot % 2) ? 1 : -1
      const wide = phase >= 4
      const checkingFlank = b.revision >= 35 && u.trait === 'Watchful' && u.moving
      offset = side * (wide ? (u.moving ? (checkingFlank ? 1.98 : 1.42) : 2.35) : 1.04)
    } else offset *= 0.4
  } else if (u.moving) offset *= 0.64
  return { x: u.x + Math.cos(angle + offset), y: u.y + Math.sin(angle + offset) }
}

// Interruptions preempt voluntary choices. Use the same state for the live
// explanation and the journal so the inspector cannot affect decisions.
export function intention(b: Battle, u: Unit) {
  if (u.down)
    return {
      title: condition(u),
      reason: '',
    }
  if (u.drag)
    return {
      title: u.state,
      reason: u.drag.rescue
        ? u.drag.rescue.detail
        : u.drag.linked
          ? 'Pull the casualty to the collection line.'
          : 'Reach the casualty for evacuation.',
    }
  if (u.stunnedUntil > b.time)
    return {
      title: 'Recover from impact',
      reason: 'The hit interrupted movement and aim.',
    }
  if (u.human.rally)
    return {
      title: 'Rally ' + u.human.rally.name,
      reason: 'Steady a squadmate within calling distance.',
    }
  const scare = u.mind.grenade
  if (scare)
    return {
      title:
        scare.action === 'Run'
          ? 'Run from grenade'
          : scare.action === 'Drop'
            ? 'Down for grenade'
            : 'Froze at a grenade',
      reason:
        scare.action === 'Run'
          ? 'A few steps can make the difference.'
          : scare.action === 'Drop'
            ? 'No time to get away. Flat on the ground.'
            : 'He sees it and cannot move.',
    }
  if (u.mind.inFire)
    return { title: 'Get out of the fire', reason: 'The ground is burning. Everything else waits.' }
  if (u.human.response?.kind === 'Frozen') return { title: 'Frozen', reason: u.human.response.detail }
  if (u.panickedUntil > b.time)
    return { title: 'Regain composure', reason: 'Overwhelmed by incoming fire.' }
  if (u.aid) {
    const patient = u.aid.patient
    return {
      title: patient === u ? 'Dress own wound' : (u.aid.started ? 'Treat ' : 'Reach ') + last(patient.s),
      reason: 'Stop treatment if the danger returns.',
    }
  }
  if (leaving(b, u) && b.war?.retreat)
    return {
      title: 'Withdraw',
      reason: 'Fall back to the deployment line. ' + b.war.retreat.reason + '.',
    }
  if (u.mind.throwing)
    return {
      title: u.mind.throwing.kind === 'smoke' ? 'Throw smoke' : 'Throw grenade',
      reason: u.mind.throwing.why + '.',
    }
  if (u.breach)
    return {
      title: 'Breach obstacle',
      reason: 'Open a route through the obstacle.',
    }
  if (u.stair) return { title: u.state, reason: 'Changing floors through the stairwell.' }
  if (
    b.revision >= 63 &&
    u.mind.doorCheck &&
    !u.mind.doorCheck.opened &&
    b.time < u.mind.doorCheck.until
  )
    return { title: 'Check doorway', reason: u.mind.doorCheck.reason }
  if (b.revision >= 63 && u.mind.cornerCheck && b.time < u.mind.cornerCheck.until)
    return { title: 'Pie corner', reason: u.mind.cornerCheck.reason }
  if (b.revision >= 63 && u.mind.roomCheck && b.time < u.mind.roomCheck.until)
    return { title: 'Clear room', reason: u.mind.roomCheck.reason }
  if (u.mind.refuge) return { title: u.mind.refuge.title, reason: u.mind.refuge.reason }
  if (u.pinned)
    return { title: 'Stay low', reason: 'Too much pressure to move or fire. Wait for a lull.' }
  if (b.time < u.duckUntil) return { title: 'Flinch', reason: 'A close pass broke concentration.' }
  if (u.jam > 0)
    return {
      title: 'Clear malfunction',
      reason: (u.fault ?? 'Weapon jammed') + ' · ' + u.jam.toFixed(1) + ' s left.',
    }
  if (u.reload > 0)
    return {
      title: 'Reload',
      reason: u.mag
        ? 'A lull gives time to replace a low magazine.'
        : 'Magazine empty. Load from reserves.',
    }
  const crossing = u.mind.team.crossing
  if (crossing && b.time < crossing.until) return { title: crossing.kind, reason: crossing.reason }
  const peek = u.mind.firingPeek
  if (peek && u.cover === peek.home) {
    if (peek.back != null) return { title: 'Duck into cover', reason: peek.reason }
    const id = u.mind.team.covering
    if (id != null && b.signals[id].task === 'Move') {
      const mate = b.units.find((v) => v.side === u.side && v.s.id === b.signals[id].recipients[0].to)
      if (mate)
        return {
          title: 'Cover ' + last(mate.s),
          reason: 'Hold the angle for short bursts while ' + last(mate.s) + ' moves.',
        }
    }
    return { title: peek.edge ? 'Peek around cover' : 'Peek over cover', reason: peek.reason }
  }
  const fire = underFire(b, u)
  const plan = u.mind.options[0]
  if (
    fire &&
    fire.decided != null &&
    plan &&
    (plan.title === 'Use cover' || plan.title === 'Seek cover' || plan.title === 'Get low')
  )
    return { title: plan.title === 'Use cover' ? 'Wait out fire' : plan.title, reason: plan.reason }
  if (b.revision >= 38 && aggression(b, u) && u.advancing && !u.cover && !u.mind.team.leg)
    return {
      title: u.human.response?.kind === 'Reckless attack' ? 'Reckless attack' : 'Pushing too far',
      reason:
        u.human.response?.kind === 'Reckless attack'
          ? u.human.response.detail
          : u.human.momentum!.detail,
    }
  const check = checkingFlank(b, u)
  if (check) return { title: 'Check flank', reason: check.reason }
  if (u.mind.firePause && u.state === 'Tracking on the move')
    return { title: 'Wait for a steadier shot', reason: u.mind.firePause.reason }
  if (u.mind.firePause && u.state === 'Steadying weapon')
    return {
      title: 'Steady weapon',
      reason: 'Settle the sights after moving.',
    }
  const pace = adjustedPace(b, u)
  if (pace && (u.state === 'Moving' || u.state === 'Moving to cover'))
    return { title: pace.crossing ? 'Let teammate cross' : 'Match pace', reason: pace.reason }
  if (u.state === 'Ducking back' && u.mind.duckBack)
    return { title: 'Duck back', reason: u.mind.duckBack.reason }
  if (u.state === 'Raising weapon')
    return {
      title: 'Clear the obstacle',
      reason: 'Cover blocks the weapon. Adjust stance.',
    }
  if (lifelike(b) && u.state === 'Suppressing')
    return {
      title: 'Suppress sector',
      reason: u.suppression?.heard
        ? 'Nobody in sight. Shoot back toward the sound.'
        : 'He was there a moment ago. Keep his head down.',
    }
  if (u.state === 'Identifying')
    return { title: 'Who is that?', reason: 'A shape in the dark. Make sure before firing.' }
  if (u.state === 'Suppressing')
    return { title: 'Suppress sector', reason: 'Finish a short burst at the last confirmed position.' }
  if (!u.target && u.mind.peekUntil > b.time && u.cover)
    return {
      title: 'Look over cover',
      reason: 'Rise briefly to check the last estimate.',
    }
  if (u.state === 'Rechecking aim') return { title: 'Recheck aim', reason: 'The lane just cleared.' }
  if (u.state === 'Checking fire')
    return { title: 'Hold fire', reason: 'A teammate is crossing the line of fire.' }
  if (hesitating(u, b.time))
    return {
      title: 'Hesitating',
      reason: 'A moment of uncertainty.',
    }
  if (u.target && b.time < u.mind.readyAt)
    return { title: 'React to contact', reason: 'Turn toward the new threat.' }
  if (!u.target && u.mind.options[0]?.title.startsWith('Engage'))
    return u.mind.primary
      ? { title: 'Check contact', reason: 'Line of sight broken.' }
      : { title: 'Scan', reason: 'No remaining contact.' }
  if (u.post && !u.target && !u.cover && b.mode(u) === 'Balanced' && u.advancing)
    return distance(u, u.post) < 0.2 && u.lift
      ? {
          title: 'Watch the approach',
          reason: 'Cover the squad from the upper window before rejoining it.',
        }
      : { title: 'Reach upper window', reason: 'Take the stairs to watch the approach from above.' }
  if (b.revision >= 63 && u.mind.team.voiceUntil > b.time) {
    const mate = b.units.find((v) => v.side === u.side && v.s.id === u.mind.team.voiceMate)
    const task = mate
      ? 'Cover ' + last(mate.s) + ' while they move.'
      : 'Hold this angle after the shout.'
    if (!u.target) return { title: 'Hold the lane', reason: task }
    return { title: 'Cover teammate', reason: task }
  }
  if (b.revision >= 36 && u.mind.team.covering != null) {
    const call = b.signals[u.mind.team.covering]
    if (call.fire && call.task === 'Move' && call.until > b.time) {
      const r = call.recipients[0]
      const mate = b.units.find((v) => v.s.id === r.to && v.side === u.side)!
      const flank = r.replyAt != null && r.destination?.flank
      const task = flank
        ? last(mate.s) + ' is flanking ' + flank.toLowerCase() + '.'
        : 'Cover ' + last(mate.s) + ' while they move.'
      if (!u.target) return { title: 'Hold the lane', reason: task }
      return {
        title: call.fire.rounds ? 'Suppress' : 'Cover teammate',
        reason: task,
      }
    }
  }
  if (u.mind.team.support != null && u.moving) {
    const c = b.signals[u.mind.team.support]
    const name = last(b.units.find((v) => v.s.id === c.from)!.s)
    return {
      title:
        c.fire && u.mind.team.leg?.flank
          ? 'Flank ' + u.mind.team.leg.flank.toLowerCase()
          : 'Covered move',
      reason: name + ' is watching the approach. ' + (u.mind.team.leg?.reason ?? 'Move forward') + '.',
    }
  }
  if (u.mind.team.covering != null && !u.target)
    return {
      title: 'Keep watch',
      reason: 'Lost sight briefly. Hold the sector.',
    }
  if (b.revision >= 63 && u.mind.fireteam?.watch && !u.advancing)
    return {
      title: 'Fireteam watch',
      reason: 'Hold this lane while the pair partner works the contact.',
    }
  if (b.revision >= 63 && b.time < u.mind.unwillingUntil && !u.moving)
    return {
      title: 'Stay down',
      reason:
        'Too spent or frightened to bound. Waiting for ' + urgeName(b, u) + ' to call him forward.',
    }
  if (u.mind.yieldSince >= 0 && b.time - u.mind.yieldSince > 0.16)
    return {
      title: 'Give way',
      reason: 'A teammate is using the same approach.',
    }
  const bias = u.mind.bias
  if (bias && u.mind.options[0]?.title === bias.title)
    return {
      title: bias.title,
      reason: bias.reason + ' Reconsidering ' + bias.opportunity.toLowerCase() + '.',
    }
  return u.mind.options[0] ?? { title: 'Deploy', reason: 'Survey the assigned sector.' }
}
export function recordIntent(b: Battle, u: Unit) {
  const intent = intention(b, u)
  if (u.mind.current === intent.title) return
  u.mind.current = intent.title
  note(b, u, 'Decision', intent.title, intent.reason)
}
