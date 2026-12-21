import { clamp } from './model'

export type Plate = 'front' | 'back'
export type Armor = Record<Plate, number[]>
export function freshArmor(): Armor {
  return { front: Array(9).fill(1), back: Array(9).fill(1) }
}

// Coordinates on the moving chest, with left/right as worn. The upper
// corners taper in toward the neck. Rows run from shoulders to waist.
export const width = 0.28
export const top = 1.03
const bottom = 0.41
export const taper = 0.87
export const halfWidth = (h: number) => width / 2 - Math.max(0, h - taper) * 0.26
export const rowAt = (h: number) => (top - h) / (top - bottom)

export interface PlateContact {
  face: Plate
  zone: number
  x: number
  y: number
  incidence: number
}

export function plateAt(
  across: number,
  h: number,
  depth: number,
  approach: number,
): PlateContact | undefined {
  if (
    h < bottom ||
    h > top ||
    Math.abs(across) >= halfWidth(h) ||
    Math.abs(depth) <= 0.064 ||
    depth * approach >= 0
  )
    return
  const x = 0.5 + across / width,
    y = rowAt(h)
  return {
    face: depth > 0 ? 'front' : 'back',
    zone: Math.min(2, Math.floor(y * 3)) * 3 + Math.floor(x * 3),
    x,
    y,
    incidence: Math.min(1, Math.abs(approach)),
  }
}

export function zoneName(zone: number) {
  return ['Upper', 'Middle', 'Lower'][Math.floor(zone / 3)] + ' ' + ['left', 'center', 'right'][zone % 3]
}

// A game model of local damage. A direct hit cracks its own zone and
// transmits a smaller shock across shared edges. A hole carries no load.
export function strikePlate(zones: number[], contact: PlateContact, energy: number, power: number) {
  const { zone, incidence } = contact
  const strength = zones[zone]
  if (!strength) return energy
  const path = 1 / Math.max(0.65, incidence)
  const residual = Math.max(0, energy - (1.12 * strength * path) / power)
  const damage = energy * power * 0.62
  const shock = Math.min(strength, damage) * 0.18
  for (let i = 0; i < zones.length; i++) {
    const distance = Math.abs((i % 3) - (zone % 3)) + Math.abs(Math.floor(i / 3) - Math.floor(zone / 3))
    if (distance === 1) zones[i] = clamp(zones[i] - shock, 0, 1)
  }
  zones[zone] = residual ? 0 : Math.max(0, strength - damage)
  return residual
}
