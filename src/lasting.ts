// Lasting wounds change what a soldier can still do in the fight and afterwards.
// Older combat revisions leave these helpers unused so recorded battles stay intact.
import { clamp, lifelike, type Recovery, type Soldier } from './model'
import type { Wound } from './care'
import type { Limb } from './body'
import { distance } from './arena'
import { speak } from './voice'
import type { Battle, Unit } from './sim'

export const lastingRevision = 62

export type Sight = { left: number; right: number }
export type Limits = { limp?: boolean; grip?: boolean }

type Watcher = Pick<Unit, 'wounds' | 'eyes' | 's' | 'lost' | 'bleeding' | 'injury' | 'down'>

export function feltNow(w: Pick<Wound, 'severed' | 'severity' | 'bleed' | 'blunt'>) {
  return !!w.severed || !!w.blunt || w.severity >= 0.55 || w.bleed >= 0.8
}

export function markUnnoticed(w: Wound, pain = 0) {
  w.noticed = false
  if (feltNow(w)) w.feltAt = w.time
  else if (pain > 0) w.heldPain = pain * 0.72
}

export function noticeDelay(w: Wound, adrenaline: number, awareness = 8) {
  if (feltNow(w)) return 0.35
  const rush = adrenaline > 42 ? 1.45 : adrenaline > 22 ? 1.18 : 1
  const trained = clamp(1.14 - awareness * 0.016, 0.84, 1.14)
  if (w.severity >= 0.28 || w.bleed >= 0.28) return 1.35 * rush * trained
  return 2.6 * rush * trained
}

function feelWound(b: Battle, u: Unit, w: Wound) {
  w.noticed = true
  w.feltAt = b.time
  if (w.heldPain) {
    u.pain = clamp(u.pain + w.heldPain)
    delete w.heldPain
  }
  if (u.down) return
  speak(b, u, w.severity >= 0.5 ? 'cry' : w.bleed > 0.35 ? 'medic' : 'hurt')
  u.state = w.part === 'leg' ? 'Buckling' : w.part === 'arm' ? 'Guarding arm' : 'Reeling'
  b.log(
    b.name(u) + ' · Felt the wound · ' + (w.limb ?? w.region ?? w.part),
    u.side ? 'neutral' : 'bad',
    u,
  )
}

export function noticeWounds(b: Battle, u: Unit) {
  if (b.revision < lastingRevision || u.dead) return
  for (const w of u.wounds) {
    if (w.noticed !== false) continue
    const seenBlood = w.bleed > 0.42 && b.time - w.time > 0.8
    if (!seenBlood && b.time - w.time < noticeDelay(w, u.human.adrenaline, u.s.stats.Awareness)) continue
    feelWound(b, u, w)
  }
}

export function feltWound(w: Wound) {
  return w.noticed !== false
}

export function feltWounds(u: Pick<Unit, 'wounds'>) {
  return u.wounds.filter(feltWound)
}

export function visibleWound(u: Watcher) {
  if (u.down || u.lost) return true
  if ((u.bleeding ?? 0) > 0.18) return true
  if (u.injury === 'leg' || u.injury === 'arm') return true
  return u.wounds.some((w) => w.bleed > 0.16 || w.severity >= 0.28 || !!w.severed)
}

export function sightOf(u: Pick<Unit, 'eyes' | 's'>): Sight {
  return {
    left: Math.max(u.eyes?.left ?? 0, u.s.sight?.left ?? 0),
    right: Math.max(u.eyes?.right ?? 0, u.s.sight?.right ?? 0),
  }
}

export function sightLoss(u: Pick<Unit, 'eyes' | 's'>) {
  const eyes = sightOf(u)
  return Math.max(eyes.left, eyes.right) * 0.62 + Math.min(eyes.left, eyes.right) * 0.38
}

export function blinded(u: Pick<Unit, 'eyes' | 's'>) {
  const eyes = sightOf(u)
  return eyes.left >= 0.72 && eyes.right >= 0.72
}

export function sightLabel(u: Pick<Unit, 'eyes' | 's'>) {
  const eyes = sightOf(u)
  if (blinded(u)) return 'Blind'
  if (eyes.left >= 0.35 && eyes.right >= 0.35) return 'Both eyes damaged'
  if (eyes.left >= 0.35) return 'Left eye damaged'
  if (eyes.right >= 0.35) return 'Right eye damaged'
  if (eyes.left > 0.08 || eyes.right > 0.08) return 'Vision blurred'
  return ''
}

export function applyEyeHit(
  u: Unit,
  part: string,
  region: string | undefined,
  amount: number,
  armor: boolean,
  threatAngle: number,
) {
  if (armor || part !== 'head' || amount < 0.18) return
  const facial = region === 'jaw' || region === 'Mandible' || amount >= 0.28
  if (!facial && amount < 0.42) return
  const side = Math.sin(threatAngle - u.face)
  const primary = side >= 0 ? 'right' : 'left'
  const other = primary === 'right' ? 'left' : 'right'
  u.eyes ??= { left: u.s.sight?.left ?? 0, right: u.s.sight?.right ?? 0 }
  const power = clamp(amount * (region === 'jaw' || region === 'Mandible' ? 1.15 : 0.72), 0, 1)
  u.eyes[primary] = clamp(u.eyes[primary] + power)
  if (amount >= 0.55) u.eyes[other] = clamp(u.eyes[other] + power * 0.45)
}

export function lostArm(u: Pick<Unit, 'lost' | 'wounds'>) {
  return (
    u.lost === 'left arm' ||
    u.lost === 'right arm' ||
    u.wounds.some((w) => w.severed && (w.limb === 'left arm' || w.limb === 'right arm'))
  )
}

export function lostLeg(u: Pick<Unit, 'lost' | 'wounds'>) {
  return (
    u.lost === 'left leg' ||
    u.lost === 'right leg' ||
    u.wounds.some((w) => w.severed && (w.limb === 'left leg' || w.limb === 'right leg'))
  )
}

export function keepsArmFight(limb: Limb | undefined, conscious: number, trauma: number) {
  return !!limb?.includes('arm') && conscious > 12 && trauma < 1.05
}

export function canClimb(u: Pick<Unit, 'lost' | 'wounds' | 'eyes' | 's'>) {
  return !lostLeg(u) && !blinded(u)
}

export function hearReach(u: Pick<Unit, 'eyes' | 's'>, reach: number) {
  return blinded(u) ? reach * 1.28 : reach
}

export function throwReach(u: Pick<Unit, 'lost' | 'wounds'>, reach: number) {
  return lostArm(u) ? Math.min(reach, 16) : reach
}

export function recoverCrawler(b: Battle, u: Unit) {
  if (b.revision < lastingRevision || u.dead || !u.down || u.human.surrendered) return
  if (!lostLeg(u) || u.conscious < (lifelike(b) ? 28 : 32) || u.blood < 62 || u.bleeding > 0.18) return
  u.down = false
  u.stance = 'Prone'
  u.previousStance = 'Prone'
  u.state = 'Crawling'
  b.log(b.name(u) + ' · Crawling · lost ' + (u.lost ?? 'leg'), u.side ? 'neutral' : 'bad', u)
}

export function keepGuide(b: Battle, u: Unit) {
  if (b.revision < lastingRevision || u.dead || u.down || u.aid || u.drag || u.target) return
  if (!blinded(u)) return
  let guide: Unit | undefined
  let gap = Infinity
  for (const mate of b.units) {
    if (mate === u || mate.side !== u.side || mate.dead || mate.down || mate.reserve) continue
    const d = distance(u, mate)
    if (d < gap) {
      gap = d
      guide = mate
    }
  }
  if (!guide || gap <= 6.5) return
  u.goal = { x: guide.x, y: guide.y, lift: guide.lift }
  u.state = 'Following a teammate'
}

export function shownMissing(gore: boolean, revision: number | undefined, missing: boolean) {
  return missing && (gore || (revision ?? 0) >= lastingRevision)
}

export function lastingNote(s: Soldier) {
  const notes: string[] = []
  if (s.sight && (s.sight.left >= 0.35 || s.sight.right >= 0.35))
    notes.push(
      s.sight.left >= 0.72 && s.sight.right >= 0.72
        ? 'Blind'
        : s.sight.left >= 0.35 && s.sight.right >= 0.35
          ? 'Both eyes damaged'
          : s.sight.left >= 0.35
            ? 'Left eye damaged'
            : 'Right eye damaged',
    )
  if (s.limits?.limp) notes.push('Lasting limp')
  if (s.limits?.grip) notes.push('Weak grip')
  return notes.join(' · ')
}

export function rememberLimits(s: Soldier, w: Pick<Recovery, 'part' | 'severity'>) {
  if (w.severity < 0.28) return
  s.limits ??= {}
  if (w.part === 'leg') s.limits.limp = true
  if (w.part === 'arm') s.limits.grip = true
}

export function persistSight(s: Soldier, u: Pick<Unit, 'eyes'>) {
  if (!u.eyes) return
  s.sight = {
    left: Math.max(s.sight?.left ?? 0, u.eyes.left),
    right: Math.max(s.sight?.right ?? 0, u.eyes.right),
  }
}

export function startSight(u: Unit) {
  if (u.s.sight) u.eyes = { left: u.s.sight.left, right: u.s.sight.right }
}

export function easeSight(s: Soldier) {
  if (!s.sight) return
  if (s.sight.left < 0.72) s.sight.left = Math.max(0, s.sight.left - 0.035)
  if (s.sight.right < 0.72) s.sight.right = Math.max(0, s.sight.right - 0.035)
  if (s.sight.left < 0.08 && s.sight.right < 0.08) delete s.sight
}
