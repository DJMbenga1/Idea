// Lasting wounds change what a soldier can still do in the fight and afterwards.
// Older combat revisions leave these helpers unused so recorded battles stay intact.
import { clamp, type Recovery, type Soldier } from './model'
import type { Wound } from './care'
import type { Limb } from './body'
import type { Battle, Unit } from './sim'

export const lastingRevision = 61

export type Sight = { left: number; right: number }
export type Limits = { limp?: boolean; grip?: boolean }

type Watcher = Pick<Unit, 'wounds' | 'eyes' | 's' | 'lost' | 'bleeding' | 'injury' | 'down'>

export function markUnnoticed(w: Wound) {
  w.noticed = false
}

export function noticeDelay(w: Wound, adrenaline: number) {
  if (w.severed || w.severity >= 0.55 || w.bleed >= 0.8) return 0.35
  const rush = adrenaline > 42 ? 1.45 : adrenaline > 22 ? 1.18 : 1
  if (w.severity >= 0.28 || w.bleed >= 0.28) return 1.35 * rush
  return 2.6 * rush
}

export function noticeWounds(b: Battle, u: Unit) {
  if (b.revision < lastingRevision || u.dead) return
  for (const w of u.wounds) {
    if (w.noticed !== false) continue
    if (b.time - w.time < noticeDelay(w, u.human.adrenaline)) continue
    w.noticed = true
    if (!u.down)
      b.log(
        b.name(u) + ' · Felt the wound · ' + (w.limb ?? w.region ?? w.part),
        u.side ? 'neutral' : 'bad',
        u,
      )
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
  if ((u.bleeding ?? 0) > 0.28) return true
  if (u.injury === 'leg' || u.injury === 'arm') return true
  return u.wounds.some((w) => feltWound(w) && (w.bleed > 0.2 || w.severity >= 0.32 || !!w.severed))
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

export function recoverCrawler(b: Battle, u: Unit) {
  if (b.revision < lastingRevision || u.dead || !u.down || u.human.surrendered) return
  if (!lostLeg(u) || u.conscious < 32 || u.blood < 62 || u.bleeding > 0.18) return
  u.down = false
  u.stance = 'Prone'
  u.previousStance = 'Prone'
  u.state = 'Crawling'
  b.log(b.name(u) + ' · Crawling · lost ' + (u.lost ?? 'leg'), u.side ? 'neutral' : 'bad', u)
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
