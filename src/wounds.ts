// Individual wounds keep their own care state in the field and afterwards.
// Older combat revisions leave these helpers unused so recorded battles stay intact.
import { clamp, type Recovery, type Soldier } from './model'
import type { Wound } from './care'
import type { Limb, Part } from './body'

type Casualty = {
  wounds: Wound[]
  dead?: boolean
  blood: number
  pain: number
  infection?: number
  human: { shock: number }
}

export const woundCareRevision = 57

export type WoundKind = 'graze' | 'penetrating' | 'organ' | 'fracture' | 'burn' | 'blunt' | 'amputation'

export type FieldCare = 'none' | 'open' | 'dressed' | 'splinted'

export interface InjuryRecord {
  day: number
  operation: string
  name: string
  part: Part
  limb?: Limb
  region?: string
  severity: number
  kind: WoundKind
  fieldCare: 'dressed' | 'untreated' | 'none'
  care: 'open' | 'recovering' | 'healed'
  need: string
  days: number
  infection?: boolean
  splinted?: boolean
  aggravated?: boolean
}

export function woundName(w: Pick<Wound, 'severed' | 'limb' | 'burn' | 'blunt' | 'organs' | 'part'>) {
  if (w.severed) return 'Loss of ' + w.limb
  if (w.burn) return w.blunt ? 'Plate flash burn' : 'Flash burn · ' + (w.organs?.join(' + ') || w.part)
  return w.blunt ? 'Vest impact' : w.organs?.length ? w.organs.join(' + ') : (w.limb ?? w.part)
}

export function woundKind(w: Wound): WoundKind {
  if (w.severed) return 'amputation'
  if (w.burn) return 'burn'
  if (w.blunt) return 'blunt'
  if (w.organs?.length) return 'organ'
  const joint =
    w.region === 'knee' || w.region === 'elbow' || w.region === 'shin' || w.region === 'forearm'
  if (w.limb && (joint || w.severity >= 0.62)) return 'fracture'
  if (w.severity < 0.25 && w.bleed < 0.28) return 'graze'
  return 'penetrating'
}

export function markWound(w: Wound) {
  w.kind = woundKind(w)
  w.care = needsDressing(w) || wantsSplint(w) ? 'open' : 'none'
}

function wantsSplint(w: Wound) {
  return woundKind(w) === 'fracture' && !w.splinted
}

export function needsDressing(w: Wound) {
  if (w.dressed || w.care === 'dressed' || w.care === 'splinted') return false
  if (w.blunt && !w.burn) return false
  return w.bleed > 0.04 || !!w.burn || !!w.severed
}

export function needsSplint(w: Wound) {
  return wantsSplint(w) && w.care !== 'splinted' && !w.dressed
}

export function needsFieldCare(w: Wound) {
  return needsDressing(w) || needsSplint(w)
}

export function openWounds(u: Pick<Casualty, 'wounds'>) {
  return u.wounds.filter(needsFieldCare)
}

export function usesWoundCare(u: Pick<Casualty, 'wounds'>) {
  return u.wounds.some((w) => w.care != null)
}

export function remainingBleed(u: Pick<Casualty, 'wounds' | 'dead'>) {
  if (u.dead) return 0
  return u.wounds.reduce(
    (n, w) => n + (w.dressed || w.care === 'dressed' || w.care === 'splinted' ? 0 : w.bleed),
    0,
  )
}

export function priorityWound(u: Pick<Casualty, 'wounds'>) {
  return openWounds(u).sort((a, b) => b.bleed - a.bleed || b.severity - a.severity)[0]
}

export function careTime(w: Wound) {
  const kind = w.kind ?? woundKind(w)
  return kind === 'amputation'
    ? 1.4
    : kind === 'organ'
      ? 1.1
      : kind === 'fracture'
        ? 0.9
        : kind === 'burn'
          ? 0.7
          : kind === 'penetrating'
            ? 0.35
            : 0
}

export function careLabel(w: Wound) {
  if (w.care === 'splinted' || w.splinted) return 'Splinted'
  if (w.dressed || w.care === 'dressed') return 'Dressed'
  if (w.care === 'none' || (w.blunt && !w.burn)) return 'Watched'
  if (needsSplint(w) && !needsDressing(w)) return 'Needs a splint'
  if (needsDressing(w)) return w.bleed.toFixed(2) + '%/s · needs care'
  return w.kind ?? woundKind(w)
}

export function woundSummary(w: Wound) {
  return woundName(w) + ' · ' + (w.kind ?? woundKind(w)) + ' · ' + careLabel(w)
}

export function vitality(u: Casualty) {
  const open = usesWoundCare(u) ? openWounds(u).length : 0
  return clamp(u.blood - u.pain * 0.12 - u.human.shock * 0.18 - open * 7 - (u.infection ?? 0) * 10)
}

export function tendInfection(
  u: Casualty & { infection?: number; pain: number; dead?: boolean },
  dt: number,
  time: number,
) {
  if (u.dead || !usesWoundCare(u)) return
  const neglected = openWounds(u).filter((w) => !w.blunt && w.severity >= 0.32 && time - w.time > 16)
  if (!neglected.length) {
    if (u.infection) u.infection = Math.max(0, u.infection - dt * 0.15)
    return
  }
  u.infection = clamp((u.infection ?? 0) + dt * neglected.length * 0.35)
  u.pain = clamp(u.pain + dt * neglected.length * 0.8)
}

export function dressWound(w: Wound, time: number, by?: number, splint = false) {
  w.dressed = true
  w.care = splint ? 'splinted' : 'dressed'
  if (splint) w.splinted = true
  w.treatedAt = time
  if (by != null) w.treatedBy = by
}

export function fieldCareOf(w: Wound): InjuryRecord['fieldCare'] {
  if (w.blunt && !w.burn && w.bleed <= 0.04) return 'none'
  return w.dressed || w.care === 'dressed' || w.care === 'splinted' ? 'dressed' : 'untreated'
}

export function aftercareNeed(kind: WoundKind, field: InjuryRecord['fieldCare']) {
  if (kind === 'amputation') return 'Surgical closure and stump care'
  if (kind === 'organ') return 'Ward observation and organ recovery'
  if (kind === 'fracture')
    return field === 'dressed'
      ? 'Splint checks and bone healing'
      : 'Set the fracture and change dressings'
  if (kind === 'burn') return 'Burn dressings and infection watch'
  if (field === 'untreated') return 'Clean, close and dress the open wound'
  if (kind === 'graze' || kind === 'blunt') return 'Rest and watch for swelling'
  return 'Dressing changes until the wound closes'
}

export function recoveryDays(w: Wound, _leave: number, field: InjuryRecord['fieldCare']) {
  const kind = w.kind ?? woundKind(w)
  const base =
    kind === 'amputation'
      ? 10
      : kind === 'organ'
        ? 8
        : kind === 'fracture'
          ? 7
          : kind === 'burn'
            ? 5
            : kind === 'penetrating'
              ? 4
              : kind === 'blunt'
                ? 3
                : 2
  const extra = field === 'untreated' ? 2 : 0
  const infect = field === 'untreated' && w.severity >= 0.32 && !w.blunt ? 2 : 0
  return Math.max(1, base + Math.ceil(w.severity * 3) + extra + infect)
}

export function residualSeverity(w: Wound, field: InjuryRecord['fieldCare']) {
  return Math.min(0.42, w.severity * (field === 'dressed' ? 0.3 : field === 'none' ? 0.22 : 0.5))
}

export function battleWoundNotes(wounds: Wound[], leave: number, day: number, operation: string) {
  return wounds.map((w) => {
    const field = fieldCareOf(w)
    const kind = w.kind ?? woundKind(w)
    const days = recoveryDays(w, leave, field)
    const need = aftercareNeed(kind, field)
    const infection = field === 'untreated' && w.severity >= 0.32 && !w.blunt
    const name = woundName(w)
    const recovery: Recovery = {
      part: w.part,
      limb: w.limb,
      name,
      severity: residualSeverity(w, field),
      days,
      kind,
      fieldCare: field,
      need,
      infection,
      splinted: !!w.splinted,
      operation,
      day,
    }
    const record: InjuryRecord = {
      day,
      operation,
      name,
      part: w.part,
      limb: w.limb,
      region: w.region,
      severity: w.severity,
      kind,
      fieldCare: field,
      care: 'open',
      need,
      days,
      infection,
      splinted: !!w.splinted,
    }
    const note =
      name +
      ' · ' +
      (w.splinted
        ? 'Splinted in the field'
        : field === 'dressed'
          ? 'Field dressed'
          : field === 'untreated'
            ? 'Left open in the field'
            : 'No dressing needed') +
      ' · ' +
      need +
      ' · ' +
      days +
      ' days'
    return { recovery, record, note, name, need, days, field }
  })
}

export function leaveFromWounds(
  wounds: Wound[],
  down: boolean,
  blood: number,
  bleeding: number,
  evacuated: boolean,
) {
  let days = (down ? 3 : 1) + (bleeding > 0.7 || blood < 65 ? 1 : 0)
  const open = wounds.filter((w) => fieldCareOf(w) === 'untreated').length
  days += Math.min(3, open)
  if (wounds.length > 2) days++
  for (const w of wounds) {
    const kind = w.kind ?? woundKind(w)
    if (kind === 'organ' || kind === 'amputation') days = Math.max(days, 5)
    else if (kind === 'fracture' || kind === 'burn') days = Math.max(days, down ? 4 : 3)
    if (fieldCareOf(w) === 'untreated' && w.severity >= 0.32 && !w.blunt) days++
  }
  if (evacuated) days = Math.max(1, days - 1)
  return days
}

export function medicalCost(wounds: Wound[], down: boolean) {
  const open = wounds.filter((w) => fieldCareOf(w) === 'untreated').length
  return (down ? 225 : 85) + open * 40 + Math.max(0, wounds.length - 1) * 18
}

function chartRow(injuries: InjuryRecord[] | undefined, day: number | undefined, name: string) {
  return injuries?.find((row) => row.day === day && row.name === name && row.care !== 'healed')
}

export function tickRecovery(s: Soldier, injuries?: InjuryRecord[]) {
  if (!s.recovery) return
  const kept: Recovery[] = []
  for (const w of s.recovery) {
    const chart = chartRow(injuries, w.day, w.name)
    if (w.infection && w.fieldCare === 'untreated') {
      w.need = 'Treat the infection, then finish wound care'
      if (chart) {
        chart.infection = true
        chart.need = w.need
        chart.care = 'open'
        chart.days = w.days
      }
      kept.push(w)
      continue
    }
    if (w.infection) {
      w.infection = false
      w.need = aftercareNeed(w.kind ?? 'penetrating', w.fieldCare ?? 'dressed')
      if (chart) {
        chart.infection = true
        chart.need = w.need
      }
    }
    w.days--
    if (w.days > 0) {
      if (chart) {
        chart.care = 'recovering'
        chart.days = w.days
      }
      kept.push(w)
    } else if (chart) {
      chart.care = 'healed'
      chart.days = 0
    }
  }
  if (kept.length) s.recovery = kept
  else delete s.recovery
}

export function clearInfections(s: Soldier, injuries?: InjuryRecord[]) {
  if (!s.recovery) return
  for (const w of s.recovery) {
    if (!w.infection) continue
    w.infection = false
    w.need = aftercareNeed(w.kind ?? 'penetrating', w.fieldCare ?? 'dressed')
    const chart = chartRow(injuries, w.day, w.name)
    if (chart) {
      chart.infection = true
      chart.need = w.need
    }
  }
}

export function aggravateRecovery(
  s: Soldier,
  prior: Recovery[],
  hitParts: Set<string>,
  down: boolean,
  injuries?: InjuryRecord[],
) {
  if (!s.recovery || !prior.length) return
  for (const old of prior) {
    const w = s.recovery.find(
      (row) => row.day === old.day && row.name === old.name && row.part === old.part,
    )
    if (!w) continue
    const hit = hitParts.has(w.part)
    if (!hit && !down) w.days++
    else {
      w.days += hit ? 3 : 1
      w.severity = Math.min(0.42, w.severity + (hit ? 0.1 : 0.04))
      if (hit) w.fieldCare = 'untreated'
    }
    w.aggravated = true
    w.need = hit ? 'Reopened on a later deployment' : 'Aggravated by another deployment'
    const chart = chartRow(injuries, w.day, w.name)
    if (chart) {
      chart.aggravated = true
      chart.days = w.days
      chart.need = w.need
      chart.care = 'open'
    }
  }
}

export function campaignHealth(s: Soldier) {
  const wounds = s.recovery ?? []
  const burden = wounds.reduce((n, w) => n + w.severity * 55, 0)
  const infect = wounds.filter((w) => w.infection).length * 8
  return clamp(s.fitness - burden - infect - (s.days ? 12 : 0))
}

export function closeOpenWounds(s: Soldier, injuries?: InjuryRecord[]) {
  if (!s.recovery) return 0
  let closed = 0
  for (const w of s.recovery) {
    if (w.fieldCare !== 'untreated') continue
    w.fieldCare = 'dressed'
    w.need = w.infection
      ? 'Treat the infection, then finish wound care'
      : aftercareNeed(w.kind ?? 'penetrating', 'dressed')
    closed++
    const chart = chartRow(injuries, w.day, w.name)
    if (chart) chart.need = w.need
  }
  return closed
}

export function shortenWounds(s: Soldier, n: number, injuries?: InjuryRecord[]) {
  if (!s.recovery) return
  s.recovery = s.recovery.filter((w) => {
    w.days -= n
    const chart = chartRow(injuries, w.day, w.name)
    if (w.days > 0) {
      if (chart) chart.days = w.days
      return true
    }
    if (chart) {
      chart.care = 'healed'
      chart.days = 0
    }
    return false
  })
  if (!s.recovery.length) delete s.recovery
}

export function healthNote(s: Soldier) {
  const open = s.recovery?.filter((w) => w.fieldCare === 'untreated').length ?? 0
  const infected = s.recovery?.filter((w) => w.infection).length ?? 0
  const recovering = s.recovery?.length ?? 0
  if (s.days) return 'On medical leave · ' + recovering + ' wounds under care'
  if (infected) return infected + ' infected wounds still need care'
  if (open) return open + ' open wounds still need care'
  if (recovering) return recovering + ' wounds still recovering'
  return 'No current wound care'
}

export function fieldCareLabel(field: InjuryRecord['fieldCare'], splinted?: boolean) {
  if (splinted) return 'Splinted in the field'
  if (field === 'untreated') return 'Reached the ward open'
  if (field === 'dressed') return 'Dressed in the field'
  return 'No dressing needed'
}
