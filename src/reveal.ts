import { clamp } from './model'

// Fine detail arrives gradually as the camera closes in. A plain threshold
// makes puddles, prints and rubble blink on and off under the mouse wheel.
export function reveal(pixelsPerMetre: number, from: number, to: number) {
  const t = clamp((pixelsPerMetre - from) / (to - from), 0, 1)
  return t * t * (3 - 2 * t)
}
