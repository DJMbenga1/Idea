import { loyalty } from './resolve'
import { bleedShare } from './risk'
import { timecode, last } from './model'
import { distance } from './arena'
import type { Battle, Unit } from './sim'
import {
  markWound,
  openWounds,
  usesWoundCare,
  woundCareRevision,
  woundControlRevision,
  woundDepthRevision,
} from './wounds'

export const criticalBlood = 35
export function needsAid(p: Unit) {
  const open = usesWoundCare(p) ? openWounds(p).length > 0 : p.wounds.some((w) => w.care === 'open')
  return (
    p.down &&
    !p.reserve &&
    !p.dead &&
    !p.human.surrendered &&
    p.evacuatedAt == null &&
    (p.bleeding > 0.05 || open)
  )
}

// At rest and without compression. Deliberately a projection, not a future event.
export function untreatedSeconds(p: Unit) {
  return needsAid(p)
    ? Math.max(0, p.blood - criticalBlood) / Math.max(0.05, p.bleeding * bleedShare(p))
    : Infinity
}

export function urgency(p: Unit) {
  const left = untreatedSeconds(p)
  return left <= 12 ? 'Immediate' : left <= 30 ? 'Urgent' : 'Delayed'
}

// Candidate visibility, danger, travel limits and exclusive claims are checked
// in assess. A priority never reveals a hidden casualty or cancels care in progress.
export function triageScore(b: Battle, u: Unit, p: Unit, d: number, friend?: number) {
  const tier = urgency(p)
  const priority = !u.side && p.s.id === b.priority
  return (
    (priority ? 1000 : 0) +
    (tier === 'Immediate' ? 300 : tier === 'Urgent' ? 200 : 100) -
    Math.min(50, untreatedSeconds(p)) -
    d * 0.5 +
    (p.s.id === friend ? 2 : 0) +
    loyalty(u, p.s.id)
  )
}
export function waiting(b: Battle, u: Unit) {
  return b.units.some(
    (p) =>
      p.side === u.side &&
      needsAid(p) &&
      (u.kit || p.kit) &&
      (p.convoyIndex != null ||
        distance(u, p) <= 2.5 ||
        u.mind.witnessed.has(p.s.id) ||
        b.time - (u.squad.casualties.get(p.s.id) ?? -Infinity) < 10) &&
      !p.draggedBy &&
      !b.units.some((v) => v.aid?.patient === p),
  )
}

function initialCasualty(p: Unit, bleeding: number, blood: number, fell: number) {
  Object.assign(p, {
    down: true,
    fell,
    trauma: 1.08,
    bleeding,
    blood,
    pain: 60,
    conscious: 8,
    injury: 'leg',
    state: 'Bleeding out',
  })
  p.wounds.push({
    part: 'leg',
    limb: 'left leg',
    time: 0,
    severity: 0.7,
    bleed: bleeding,
    blunt: false,
    dressed: false,
    angle: 0,
  })
}
function markDrillWounds(b: Battle, p: Unit) {
  if (b.revision >= woundCareRevision)
    for (const w of p.wounds)
      markWound(w, b.revision >= woundDepthRevision, b.revision >= woundControlRevision)
}

// Start beside a wounded squadmate in the open. Contact, requests, choice
// of cover and the response to the injury all run through ordinary decisions.
export function beginRescueDrill(b: Battle) {
  const [medic, patient, guard, marksman, rifleman] = b.units
  for (const [u, x, y] of [
    [medic, 22.2, 24.5],
    [patient, 22, 23.4],
    [guard, 19, 19],
    [marksman, 39, 23],
    [rifleman, 51, 40],
  ] as const) {
    Object.assign(u, {
      x,
      y,
      goal: { x, y },
      face: u.side ? Math.PI : 0,
      post: undefined,
      lift: undefined,
    })
  }
  // Start the medic looking between the casualty on his left and the
  // opposition ahead. Discovery and the call for cover still happen in play.
  if (b.revision >= 42) medic.mind.headTurn = -Math.PI / 4
  initialCasualty(patient, 1, 78, 0)
  markDrillWounds(b, patient)
  b.log('Rescue drill · ' + last(patient.s) + ' is wounded in the open.', 'neutral', patient)
}

export function beginDrill(b: Battle) {
  const [medic, near, far] = b.allies
  b.duration = 60
  Object.assign(medic, { x: 13, y: 35 })
  for (const p of [near, far]) {
    const urgent = p === far
    const bleeding = urgent ? 2 : 1
    Object.assign(p, { x: urgent ? 21 : 16, y: urgent ? 37 : 33 })
    initialCasualty(p, bleeding, urgent ? 49 : 65, -2)
    markDrillWounds(b, p)
    medic.mind.witnessed.add(p.s.id)
  }
  b.log('Triage drill · Stabilize and evacuate both casualties in 60 seconds.', 'neutral', medic)
}

export function drillResult(b: Battle) {
  return b.allies.filter((v) => v.evacuatedAt != null).length + ' of 2 evacuated'
}

// Persist the names with the result so later roster changes cannot rewrite it.
export function careHistory(p: Unit, team: Unit[]) {
  const entries: string[] = []
  const actor = (id: number | undefined) => team.find((v) => v.side === p.side && v.s.id === id)
  const carrier = actor(p.shelteredBy)
  if (carrier && p.shelteredAt != null)
    entries.push(timecode(p.shelteredAt) + ' · Pulled to cover by ' + last(carrier.s))
  const helper = actor(p.treatedBy)
  const rescuer = actor(p.evacuatedBy)
  if (helper && p.treatedAt != null)
    entries.push(
      timecode(p.treatedAt) + (helper === p ? ' · Self-aid' : ' · Treated by ' + last(helper.s)),
    )
  if (rescuer && p.evacuatedAt != null)
    entries.push(timecode(p.evacuatedAt) + ' · Evacuated by ' + last(rescuer.s))
  if (p.deathAt != null)
    entries.push(
      timecode(p.deathAt) + ' · ' + (p.blood < criticalBlood ? 'Died of blood loss' : 'Fatal injury'),
    )
  return entries
}
