import { resistance, type Balance } from './factions'
import { type Mission, type Route, rate, places, soldier } from './model'
import type { Battle, Unit } from './sim'
import { careHistory } from './triage'

export const rescueLimit = 75
export const convoy = [
  { name: 'Luis Ortega', x: 22, y: 32, blood: 54, bleeding: 2, limb: 'left leg' },
  { name: 'Daniel Park', x: 20, y: 43, blood: 69, bleeding: 1, limb: 'right leg' },
] as const

export function lifeline(day: number, seed: number, standing = 0, influence?: Balance): Mission {
  const adjustment = 36 * rate(standing)
  const mission: Mission = {
    rescue: true,
    map: 3,
    location: places[3],
    name: 'Lifeline',
    client: 'USA',
    enemy: 'Vympel',
    defend: false,
    count: 2,
    day,
    level: 1,
    seed: (seed + 317 * day + 419) >>> 0,
    pay: 3600 + adjustment,
    adjustment,
    story:
      'Vympel hit a convoy west of Belov Mill. You have one attempt to evacuate Ortega and Park before the ambulance leaves in 75 seconds.',
  }
  return influence ? resistance(mission, influence) : mission
}
// The beacon fixes are shared by the briefing and the live recovery team.
// Leave the two original Lifeline casualties in their recorded positions.
export function beacon(m: Mission, i: number) {
  if (!m.task) return convoy[i]
  const fixes =
    i === 0
      ? [
          [22, 32],
          [23, 29],
          [21, 37],
        ]
      : [
          [20, 43],
          [24, 39],
          [20, 43],
        ]
  const [x, y] = fixes[m.seed % fixes.length]
  return { x, y }
}
export function pickupPoint(route: Route) {
  return { x: 12, y: route === 'North' ? 24 : route === 'South' ? 46 : 35 }
}
// Separate handoff positions keep the two rescuers from blocking each other.
export function handoff(p: Unit, route: Route) {
  const q = pickupPoint(route)
  return { ...q, y: q.y + (p.convoyIndex === 0 ? -1 : 1) }
}
export function crewMember(i: number, usedFaces: number[]) {
  const s = soldier(8 + i)
  for (let n = 0; n < 16 && usedFaces.includes(s.face); n++) s.face = (s.face + 1) % 16
  s.id = 1000000 + i
  s.name = convoy[i].name
  s.origin = 'United States'
  s.buddy = -1
  return s
}
export function strand(p: Unit, i: number) {
  const { x, y, blood, bleeding, limb } = convoy[i]
  Object.assign(p, {
    convoyIndex: i,
    x,
    y,
    blood,
    bleeding,
    down: true,
    fell: -2,
    trauma: 1.08,
    pain: 60,
    conscious: 8,
    injury: 'leg',
    state: 'Bleeding out',
  })
  p.wounds.push({
    part: 'leg',
    limb,
    time: 0,
    severity: 0.7,
    bleed: bleeding,
    blunt: false,
    dressed: false,
    angle: 0,
  })
}
export function rescued(b: Battle) {
  return b.crew.filter((p) => p.evacuatedAt != null).length
}
export function rescueTitle(b: Battle) {
  return rescued(b) + ' of ' + convoy.length + ' crew evacuated'
}
export function rescueReport(b: Battle) {
  return b.crew.map((p) => ({
    name: p.s.name,
    id: p.s.id,
    appearance: p.s.appearance,
    face: p.s.face,
    status:
      p.evacuatedAt != null
        ? 'Evacuated'
        : p.dead
          ? 'Died'
          : p.treatedAt != null
            ? 'Stabilized · left behind'
            : 'Left behind',
    history: careHistory(p, b.units),
  }))
}
