import { timecode, last } from './model'
import { distance } from './arena'
import type { Battle, Unit } from './sim'

export const criticalBlood = 35
export function needsAid(p: Unit) {
  return (
    p.down && !p.reserve && !p.dead && !p.human.surrendered && p.evacuatedAt == null && p.bleeding > 0.05
  )
}

// At rest and without compression. Deliberately a projection, not a future event.
export function untreatedSeconds(p: Unit) {
  return needsAid(p) ? Math.max(0, p.blood - criticalBlood) / p.bleeding : Infinity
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
    (p.s.id === friend ? 2 : 0)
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
      !b.units.some((v) => v.aid?.patient === p),
  )
}

export function beginDrill(b: Battle) {
  const [medic, near, far] = b.allies
  b.duration = 60
  Object.assign(medic, { x: 13, y: 35 })
  for (const p of [near, far]) {
    const urgent = p === far
    const bleeding = urgent ? 2 : 1
    Object.assign(p, {
      x: urgent ? 21 : 16,
      y: urgent ? 37 : 33,
      down: true,
      fell: -2,
      trauma: 1.08,
      bleeding,
      blood: urgent ? 49 : 65,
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
