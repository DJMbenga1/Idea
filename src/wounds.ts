// Individual wounds keep their own care state in the field and afterwards.
// Older combat revisions leave these helpers unused so recorded battles stay intact.
import { clamp, type Recovery, type Soldier } from './model'
import type { Wound } from './care'
import type { Limb, Part } from './body'

function rememberLimits(s: Soldier, w: Pick<Recovery, 'part' | 'severity'>) {
  if (w.severity < 0.28) return
  s.limits ??= {}
  if (w.part === 'leg') s.limits.limp = true
  if (w.part === 'arm') s.limits.grip = true
}

type Casualty = {
  wounds: Wound[]
  dead?: boolean
  down?: boolean
  moving?: boolean
  blood: number
  pain: number
  bleeding?: number
  infection?: number
  human: { shock: number }
}

export const woundCareRevision = 58
export const woundDepthRevision = 59
export const woundControlRevision = 60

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
  tourniquet?: boolean
  pressure?: boolean
  aggravated?: boolean
  late?: boolean
  course?: { day: number; text: string }[]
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

export function markWound(w: Wound, depth = false, control = false) {
  w.kind = woundKind(w)
  if (depth) w.depth = true
  if (control) w.control = true
  w.care = needsDressing(w) || wantsSplint(w) || wantsTourniquet(w) ? 'open' : 'none'
}

function wantsSplint(w: Wound) {
  return woundKind(w) === 'fracture' && !w.splinted
}

function wantsTourniquet(w: Wound) {
  if (!w.control || w.tourniquet) return false
  const kind = w.kind ?? woundKind(w)
  if (kind === 'amputation') return true
  return !!w.limb && !w.blunt && !w.burn && w.bleed >= 0.88
}

export function needsDressing(w: Wound) {
  if (w.dressed || w.care === 'dressed' || w.care === 'splinted') return false
  if (w.blunt && !w.burn) return false
  return w.bleed > 0.04 || !!w.burn || !!w.severed
}

export function needsSplint(w: Wound) {
  if (!wantsSplint(w) || w.care === 'splinted') return false
  // v0.34 keeps a dressed fracture open until a medic can splint it.
  return w.depth ? true : !w.dressed
}

export function needsTourniquet(w: Wound) {
  return wantsTourniquet(w)
}

export function needsFieldCare(w: Wound) {
  return needsDressing(w) || needsSplint(w) || needsTourniquet(w)
}

export function openWounds(u: Pick<Casualty, 'wounds'>) {
  return u.wounds.filter(needsFieldCare)
}

export function usesWoundCare(u: Pick<Casualty, 'wounds'>) {
  return u.wounds.some((w) => w.care != null)
}

export function remainingBleed(u: Pick<Casualty, 'wounds' | 'dead'>) {
  if (u.dead) return 0
  return u.wounds.reduce((n, w) => {
    if (w.tourniquet) return n
    if (w.dressed || w.care === 'dressed' || w.care === 'splinted')
      return n + (w.control && needsTourniquet(w) ? w.bleed * 0.28 : 0)
    return n + w.bleed
  }, 0)
}

export function priorityWound(u: Pick<Casualty, 'wounds'>) {
  return openWounds(u).sort((a, b) => {
    const dress = Number(needsDressing(b)) - Number(needsDressing(a))
    return dress || b.bleed - a.bleed || b.severity - a.severity
  })[0]
}

export function helperCanFinish(w: Wound, medic: boolean, bag: boolean) {
  if (needsDressing(w)) return true
  if (needsTourniquet(w)) return medic && bag
  if (needsSplint(w)) return !w.depth || (medic && bag)
  return false
}

export function readyWound(u: Pick<Casualty, 'wounds'>, medic: boolean, bag: boolean) {
  return openWounds(u)
    .filter((w) => helperCanFinish(w, medic, bag))
    .sort((a, b) => {
      const dress = Number(needsDressing(b)) - Number(needsDressing(a))
      const tourniquet = Number(needsTourniquet(b)) - Number(needsTourniquet(a))
      return dress || tourniquet || b.bleed - a.bleed || b.severity - a.severity
    })[0]
}

export function helperNeedsCare(u: Pick<Casualty, 'wounds' | 'bleeding'>, medic: boolean, bag: boolean) {
  return usesWoundCare(u) ? !!readyWound(u, medic, bag) : (u.bleeding ?? 0) > 0.05
}

export function careTime(w: Wound) {
  const kind = w.kind ?? woundKind(w)
  if (needsTourniquet(w) && !needsDressing(w)) return 1.15
  if (needsSplint(w) && !needsDressing(w)) return 0.9
  const base =
    kind === 'amputation'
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
  return needsTourniquet(w) ? base + 0.35 : base
}

export function careLabel(w: Wound) {
  if (w.tourniquet) return w.splinted ? 'Tourniquet · splinted' : 'Tourniquet'
  if (w.care === 'splinted' || w.splinted) return 'Splinted'
  if (needsTourniquet(w) && (w.dressed || w.care === 'dressed'))
    return 'Pressure dressing · needs a tourniquet'
  if (needsSplint(w) && (w.dressed || w.care === 'dressed')) return 'Dressed · needs a splint'
  if (w.dressed || w.care === 'dressed') return 'Dressed'
  if (w.slipped) return 'Dressing slipped · needs care'
  if (w.care === 'none' || (w.blunt && !w.burn)) return 'Watched'
  if (needsTourniquet(w) && !needsDressing(w)) return 'Needs a tourniquet'
  if (needsSplint(w) && !needsDressing(w)) return 'Needs a splint'
  if (needsDressing(w))
    return w.bleed.toFixed(2) + '%/s · needs ' + (needsTourniquet(w) ? 'a tourniquet' : 'care')
  return w.kind ?? woundKind(w)
}

export function woundSummary(w: Wound) {
  return woundName(w) + ' · ' + (w.kind ?? woundKind(w)) + ' · ' + careLabel(w)
}

export function vitality(u: Casualty) {
  const open = usesWoundCare(u) ? openWounds(u).length : 0
  return clamp(u.blood - u.pain * 0.12 - u.human.shock * 0.18 - open * 7 - (u.infection ?? 0) * 10)
}

export function neglected(w: Wound) {
  if (w.blunt || w.severity < 0.32) return false
  if (w.dressed || w.care === 'dressed' || w.care === 'splinted') {
    if (w.treatedAt == null) return false
    return w.treatedAt - w.time > 16
  }
  return true
}

export function tendInfection(
  u: Casualty & { infection?: number; pain: number; dead?: boolean },
  dt: number,
  time: number,
) {
  if (u.dead || !usesWoundCare(u)) return
  const neglectedOpen = openWounds(u).filter((w) => !w.blunt && w.severity >= 0.32 && time - w.time > 16)
  if (!neglectedOpen.length) {
    if (u.infection) u.infection = Math.max(0, u.infection - dt * 0.15)
    return
  }
  u.infection = clamp((u.infection ?? 0) + dt * neglectedOpen.length * 0.35)
  u.pain = clamp(u.pain + dt * neglectedOpen.length * 0.8)
}

export function dressWound(w: Wound, time: number, by?: number, splint = false, tourniquet = false) {
  w.dressed = true
  w.care = splint ? 'splinted' : 'dressed'
  if (splint) w.splinted = true
  if (tourniquet) {
    w.tourniquet = true
    w.tourniquetAt = time
  }
  w.treatedAt = time
  w.slipped = false
  w.strain = 0
  if (by != null) w.treatedBy = by
}

export function slipDressings(u: Casualty, dt: number, time: number) {
  if (u.dead || !usesWoundCare(u)) return false
  let slipped = false
  for (const w of u.wounds) {
    if (!w.depth || !w.dressed || w.splinted || w.tourniquet || (w.blunt && !w.burn)) continue
    if (u.down || !u.moving) {
      w.strain = Math.max(0, (w.strain ?? 0) - dt * 0.35)
      continue
    }
    const rate = 0.018 + w.severity * 0.022 + (w.part === 'leg' ? 0.012 : 0)
    w.strain = (w.strain ?? 0) + dt * rate
    if ((w.strain ?? 0) < 1 || time - (w.treatedAt ?? w.time) < 8) continue
    w.dressed = false
    w.care = 'open'
    w.slipped = true
    w.strain = 0
    slipped = true
  }
  if (slipped && u.bleeding != null) u.bleeding = remainingBleed(u)
  return slipped
}

export function reopenDressed(u: Casualty, part: Part) {
  let opened = false
  for (const w of u.wounds) {
    if (!w.depth || w.part !== part || !w.dressed) continue
    w.dressed = false
    w.splinted = false
    w.tourniquet = false
    w.care = 'open'
    w.slipped = true
    w.strain = 0
    opened = true
  }
  if (opened && u.bleeding != null) u.bleeding = remainingBleed(u)
  return opened
}

export function startingBlood(s: Soldier) {
  const wounds = s.recovery ?? []
  if (!wounds.length) return 100
  const loss =
    wounds.reduce((n, w) => n + w.severity * 38, 0) + wounds.filter((w) => w.infection).length * 5
  return clamp(100 - loss, 68, 100)
}

export function fieldCareOf(w: Wound): InjuryRecord['fieldCare'] {
  if (w.blunt && !w.burn && w.bleed <= 0.04) return 'none'
  return w.dressed || w.tourniquet || w.care === 'dressed' || w.care === 'splinted'
    ? 'dressed'
    : 'untreated'
}

export function aftercareNeed(
  kind: WoundKind,
  field: InjuryRecord['fieldCare'],
  splinted = true,
  tourniquet = true,
) {
  if (kind === 'amputation')
    return tourniquet
      ? 'Release the tourniquet, then close the stump'
      : 'Control the stump and arrange surgical closure'
  if (kind === 'organ') return 'Ward observation and organ recovery'
  if (kind === 'fracture')
    return field === 'dressed' && splinted
      ? 'Splint checks and bone healing'
      : field === 'dressed'
        ? 'Splint the fracture and change dressings'
        : 'Set the fracture and change dressings'
  if (kind === 'burn') return 'Burn dressings and infection watch'
  if (field === 'dressed' && !tourniquet) return 'Apply a tourniquet and watch the limb'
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
  const late = w.depth && field === 'dressed' && neglected(w) ? 1 : 0
  const unsplinted = w.depth && kind === 'fracture' && !w.splinted ? 2 : 0
  const pressure = w.control && needsTourniquet(w) && field === 'dressed' ? 2 : 0
  const infect =
    (field === 'untreated' || (w.depth && neglected(w))) && w.severity >= 0.32 && !w.blunt ? 2 : 0
  return Math.max(1, base + Math.ceil(w.severity * 3) + extra + late + unsplinted + pressure + infect)
}

export function tourniquetHold(w: Wound, time: number) {
  if (!w.control || !w.tourniquet || w.tourniquetAt == null) return 0
  return time - w.tourniquetAt >= 48 ? 2 : time - w.tourniquetAt >= 28 ? 1 : 0
}

export function residualSeverity(w: Wound, field: InjuryRecord['fieldCare']) {
  return Math.min(0.42, w.severity * (field === 'dressed' ? 0.3 : field === 'none' ? 0.22 : 0.5))
}

function noteCourse(chart: InjuryRecord | undefined, day: number, text: string) {
  if (!chart) return
  chart.course ??= []
  if (chart.course.at(-1)?.text === text) return
  chart.course.push({ day, text })
}

export function battleWoundNotes(
  wounds: Wound[],
  leave: number,
  day: number,
  operation: string,
  time = 0,
) {
  return wounds.map((w) => {
    const field = fieldCareOf(w)
    const kind = w.kind ?? woundKind(w)
    const hold = tourniquetHold(w, time)
    const days = recoveryDays(w, leave, field) + hold
    const infection =
      (field === 'untreated' || (!!w.depth && neglected(w))) && w.severity >= 0.32 && !w.blunt
    const need = infection
      ? 'Treat the infection, then finish wound care'
      : aftercareNeed(
          kind,
          field,
          !!w.splinted || kind !== 'fracture',
          !!w.tourniquet || !needsTourniquet(w),
        )
    const name = woundName(w)
    const late = !!(w.depth && field === 'dressed' && neglected(w))
    const pressure = !!(w.control && needsTourniquet(w) && field === 'dressed')
    const fieldText = w.tourniquet
      ? 'Tourniquet applied in the field'
      : w.splinted
        ? 'Splinted in the field'
        : field === 'dressed' && w.control && needsTourniquet(w)
          ? 'Pressure dressing in the field'
          : field === 'dressed'
            ? late
              ? 'Dressed late in the field'
              : 'Dressed in the field'
            : field === 'untreated'
              ? 'Left open in the field'
              : 'No dressing needed'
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
      tourniquet: !!w.tourniquet,
      pressure,
      late,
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
      tourniquet: !!w.tourniquet,
      pressure,
      late,
      course: [
        {
          day,
          text:
            fieldText +
            (infection ? ' · infection risk recorded' : '') +
            (hold ? ' · tourniquet left on too long' : ''),
        },
      ],
    }
    const note = name + ' · ' + fieldText + ' · ' + need + ' · ' + days + ' days'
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
    if (w.depth && kind === 'fracture' && !w.splinted) days++
    if (w.control && needsTourniquet(w) && fieldCareOf(w) === 'dressed') days++
    if (w.depth && neglected(w) && fieldCareOf(w) === 'dressed') days++
  }
  if (evacuated) days = Math.max(1, days - 1)
  return days
}

export function medicalCost(wounds: Wound[], down: boolean) {
  const open = wounds.filter((w) => fieldCareOf(w) === 'untreated').length
  const late = wounds.filter((w) => w.depth && neglected(w) && fieldCareOf(w) === 'dressed').length
  const pressure = wounds.filter((w) => w.control && needsTourniquet(w)).length
  return (down ? 225 : 85) + open * 40 + late * 18 + pressure * 22 + Math.max(0, wounds.length - 1) * 18
}

function chartRow(injuries: InjuryRecord[] | undefined, day: number | undefined, name: string) {
  return injuries?.find((row) => row.day === day && row.name === name && row.care !== 'healed')
}

export function tickRecovery(s: Soldier, injuries?: InjuryRecord[], day = 0) {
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
        noteCourse(chart, day, 'Infection held recovery')
      }
      kept.push(w)
      continue
    }
    if (w.infection) {
      w.infection = false
      w.need = aftercareNeed(w.kind ?? 'penetrating', w.fieldCare ?? 'dressed', w.splinted !== false)
      if (chart) {
        chart.infection = true
        chart.need = w.need
        noteCourse(chart, day, 'Infection treated on the ward')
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
      noteCourse(chart, day, 'Wound closed')
    }
    if (w.days <= 0) rememberLimits(s, w)
  }
  if (kept.length) s.recovery = kept
  else delete s.recovery
}

export function holdRecovery(s: Soldier, injuries?: InjuryRecord[], day = 0) {
  if (!s.recovery) return
  for (const w of s.recovery) {
    const chart = chartRow(injuries, w.day, w.name)
    if (chart) {
      chart.days = w.days
      noteCourse(chart, day, 'Training held wound recovery')
    }
  }
}

export function worsenInfection(s: Soldier, injuries?: InjuryRecord[], day = 0) {
  if (!s.recovery) return
  for (const w of s.recovery) {
    if (!w.infection) continue
    w.severity = Math.min(0.42, w.severity + 0.03)
    w.need = 'Treat the infection, then finish wound care'
    const chart = chartRow(injuries, w.day, w.name)
    if (chart) {
      chart.infection = true
      chart.need = w.need
      noteCourse(chart, day, 'Infection worsened overnight')
    }
  }
}

export function clearInfections(s: Soldier, injuries?: InjuryRecord[], day = 0) {
  if (!s.recovery) return
  for (const w of s.recovery) {
    if (!w.infection) continue
    w.infection = false
    w.need = aftercareNeed(w.kind ?? 'penetrating', w.fieldCare ?? 'dressed', w.splinted !== false)
    const chart = chartRow(injuries, w.day, w.name)
    if (chart) {
      chart.infection = true
      chart.need = w.need
      noteCourse(chart, day, 'Infection cleared by referral')
    }
  }
}

export function aggravateRecovery(
  s: Soldier,
  prior: Recovery[],
  hitParts: Set<string>,
  down: boolean,
  injuries?: InjuryRecord[],
  day = 0,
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
      noteCourse(chart, day, w.need)
    }
  }
}

export function campaignHealth(s: Soldier) {
  const wounds = s.recovery ?? []
  const burden = wounds.reduce((n, w) => n + w.severity * 55, 0)
  const infect = wounds.filter((w) => w.infection).length * 8
  return clamp(s.fitness - burden - infect - (s.days ? 12 : 0))
}

export function closeOpenWounds(s: Soldier, injuries?: InjuryRecord[], day = 0) {
  if (!s.recovery) return 0
  let closed = 0
  for (const w of s.recovery) {
    if (w.fieldCare !== 'untreated') continue
    w.fieldCare = 'dressed'
    w.need = w.infection
      ? 'Treat the infection, then finish wound care'
      : aftercareNeed(w.kind ?? 'penetrating', 'dressed', w.splinted !== false)
    closed++
    const chart = chartRow(injuries, w.day, w.name)
    if (chart) {
      chart.need = w.need
      noteCourse(chart, day, 'Dressed on the ward')
    }
  }
  return closed
}

export function shortenWounds(s: Soldier, n: number, injuries?: InjuryRecord[], day = 0) {
  if (!s.recovery) return
  s.recovery = s.recovery.filter((w) => {
    w.days -= n
    const chart = chartRow(injuries, w.day, w.name)
    if (w.days > 0) {
      if (chart) {
        chart.days = w.days
        noteCourse(chart, day, 'Care shortened by ' + n + (n === 1 ? ' day' : ' days'))
      }
      return true
    }
    if (chart) {
      chart.care = 'healed'
      chart.days = 0
      noteCourse(chart, day, 'Wound closed')
    }
    rememberLimits(s, w)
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

export function fieldCareLabel(
  field: InjuryRecord['fieldCare'],
  splinted?: boolean,
  late?: boolean,
  tourniquet?: boolean,
) {
  if (tourniquet) return 'Tourniquet in the field'
  if (splinted) return 'Splinted in the field'
  if (field === 'untreated') return 'Reached the ward open'
  if (field === 'dressed' && late) return 'Dressed late in the field'
  if (field === 'dressed') return 'Dressed in the field'
  return 'No dressing needed'
}

export function recoveryCareLabel(w: {
  kind?: string
  fieldCare?: InjuryRecord['fieldCare']
  splinted?: boolean
  tourniquet?: boolean
  pressure?: boolean
}) {
  if (w.tourniquet) return 'tourniquet'
  if (w.pressure) return 'pressure dressing · no tourniquet'
  if (w.splinted) return 'splinted'
  if (w.kind === 'fracture' && w.fieldCare === 'dressed') return 'dressed · unsplinted'
  if (w.fieldCare === 'untreated') return 'left open in the field'
  if (w.fieldCare === 'dressed') return 'dressed'
  return ''
}
