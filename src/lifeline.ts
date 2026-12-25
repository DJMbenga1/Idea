import { resistance, type Balance } from './factions'
import { type Mission, type Plan, type Route, random, rate, places, soldier } from './model'
import { clear, distance, Paths, type Point } from './arena'
import { inWater } from './battlefield'
import { terrainFor } from './terrain'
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
export type RecoveryPlan = { beacons: Point[]; limit: number }
// Surveyed ground hides the crew somewhere different every time. The ambulance
// waits for the walk out, both dressings and the carry back.
export function planRecovery(plan: Plan): RecoveryPlan | undefined {
  const { mission: m, field } = plan
  if (!m.rescue || !m.task || !field?.ground) return
  const { boxes, land } = terrainFor(plan)
  const rng = random(Math.imul(m.seed ^ field.seed, 0x9e3779b1) ^ 0x51ed270b)
  const pickup = pickupPoint('Center')
  const paths = new Paths(boxes, undefined, undefined, { water: land?.water })
  const free = (p: Point) =>
    clear(boxes, p, p, 0, 1.2) && !inWater(land, p, 2) && paths.find(pickup, p).length > 0
  let crash = { x: 38, y: 35 }
  for (let i = 0; i < 60; i++) {
    const angle = (rng() - 0.5) * 2.2
    const far = 30 + rng() * 14
    const p = { x: pickup.x + Math.cos(angle) * far, y: pickup.y + Math.sin(angle) * far }
    if (!free(p)) continue
    crash = p
    break
  }
  const beacons = [crash]
  for (let i = 0; i < 80 && beacons.length < 2; i++) {
    const angle = rng() * Math.PI * 2
    const far = 7 + rng() * 9
    const p = { x: crash.x + Math.cos(angle) * far, y: crash.y + Math.sin(angle) * far }
    if (p.x >= 24 && free(p)) beacons.push(p)
  }
  if (beacons.length < 2) return
  const longest = Math.max(
    ...beacons.map((p) => {
      const path = paths.find(pickup, p)
      return path.reduce((n, q, i) => n + distance(q, path[i - 1] ?? pickup), 0)
    }),
  )
  return { beacons, limit: 5 * Math.ceil((60 + longest * 1.9) / 5) }
}
export const recoveryLimit = (plan: Plan) => plan.recovery?.limit ?? rescueLimit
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
