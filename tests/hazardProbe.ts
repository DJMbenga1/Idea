import { distance, type Point } from '../src/arena'
import { hazards } from '../src/ordnance'
import type { Battle } from '../src/sim'

export const hasHazard = (b: Battle, p: Point) => hazards(b).some((f) => distance(f, p) < f.radius)
