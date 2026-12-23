import type { Battle, Unit } from './sim'
import type { Aid, Wound } from './care'
import { clamp } from './model'

export type RescueStage =
  | 'First aid'
  | 'Self-aid'
  | 'Pressure'
  | 'Dressing secured'
  | 'Treatment interrupted'
  | 'Lift'
  | 'Grip lost'
  | 'In cover'
  | 'Evacuated'

export type RescueMark = {
  stage: RescueStage
  time: number
  patient: number
  helper: number
  heading: number
}

// Keep the tape separate from decisions, save data and the rotating event log.
// A seek rebuilds exactly the part of the log that has happened so far.
const tapes = new WeakMap<Battle, RescueMark[]>()
export const rescueMarks = (b: Battle): readonly RescueMark[] => tapes.get(b) ?? []

export function recordRescue(b: Battle, helper: Unit, patient: Unit, stage: RescueStage) {
  let tape = tapes.get(b)
  if (!tape) tapes.set(b, (tape = []))
  const heading =
    patient === helper ? helper.face : Math.atan2(patient.y - helper.y, patient.x - helper.x)
  tape.push({ time: b.time, patient: patient.s.id, helper: helper.s.id, heading, stage })
}

// Index each casualty once. A second rescuer or a broken grip adds a chapter,
// not another patient. Never retain mutable Unit references across a rewind.
export function rescueCases(b: Battle) {
  const entries = new Map<number, RescueMark>()
  for (const mark of rescueMarks(b)) {
    if (entries.has(mark.patient)) continue
    if (mark.stage === 'First aid' || mark.stage === 'Self-aid' || mark.stage === 'Lift')
      entries.set(mark.patient, mark)
  }
  return [...entries.values()]
}

export function nextCase(b: Battle, time: number, current?: number) {
  const entries = rescueCases(b)
  if (!entries.length) return
  const index = entries.findIndex((e) => e.patient === current)
  return index >= 0
    ? entries[(index + 1) % entries.length]
    : (entries.find((e) => e.time >= time) ?? entries[0])
}

export function mainWound(patient: Unit) {
  let best: Wound | undefined
  for (const w of patient.wounds)
    if (!w.dressed && w.bleed > 0 && (!best || w.bleed > best.bleed)) best = w
  return best
}

export function smooth(t: number) {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

// Use the aid clock. A trained medic's shorter pressure delay and duration
// also shorten the gestures, with no dependency on rendering rate.
export function wrapping(aid: Aid) {
  const pressure = aid.pressureDelay ?? 0.4
  const t = (aid.elapsed - pressure) / Math.max(0.01, aid.duration - pressure)
  return smooth((t - 0.16) / 0.68)
}

// The chapter list belongs to the full replay. Never use it for live
// observations. Pre-existing convoy injuries are already present at 00:00.
export function rescueChapters(end: Battle, id: number) {
  const patient = end.units.find((v) => v.s.id === id)
  const chapters: { time: number; stage: string }[] = rescueMarks(end).filter((m) => m.patient === id)
  if (!patient || !chapters.length) return chapters
  const wound = patient.wounds.findLast((w) => w.time <= chapters[0].time && w.bleed > 0)
  if (wound && wound.time > 0) chapters.unshift({ time: wound.time, stage: 'Wounded' })
  if (patient.deathAt != null) chapters.push({ time: patient.deathAt, stage: 'Died' })
  return chapters
}
