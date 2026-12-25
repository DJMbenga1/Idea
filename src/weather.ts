import { original } from './bounds'
import type { Point } from './arena'
import { clamp, clock, type Conditions, type Weather, type Wind, type Rules } from './model'

export const winds: Record<Wind, { x: number; y: number; label: string }> = {
  North: { x: 0, y: -1, label: 'N ↑' },
  East: { x: 1, y: 0, label: 'E →' },
  South: { x: 0, y: 1, label: 'S ↓' },
  West: { x: -1, y: 0, label: '← W' },
  Calm: { x: 0, y: 0, label: 'Calm' },
}
export const windNames = Object.keys(winds) as Wind[]
export const weathers: Weather[] = ['Clear', 'Rain', 'Fog']
export const crossing = 20
const transition = 4

export function windTo(c: Conditions, seed: number): Wind {
  return c.wind ?? (seed % 2 ? 'East' : 'West')
}

// A saved Playground setup may be shared with older rule sets. The plan
// of an archived run must always use the original seed-based east/west wind.
export function fieldConditions(c: Conditions, rules: Rules): Conditions {
  if (rules === '0.8.0' || rules === '0.8.1' || rules === '0.8.2')
    return { light: c.light, weather: c.weather }
  return c
}

// The leading edge enters at start. Every point changes over four seconds
// as the front passes it. Without wind the whole map changes together.
export function frontMix(wind: Wind, p: Point, elapsed: number, bounds = original) {
  if (elapsed <= 0) return 0
  if (elapsed >= crossing) return 1
  if (wind === 'Calm') return elapsed / crossing
  const along =
    wind === 'East'
      ? (p.x - bounds.left) / bounds.width
      : wind === 'West'
        ? 1 - (p.x - bounds.left) / bounds.width
        : wind === 'South'
          ? (p.y - bounds.top) / bounds.height
          : 1 - (p.y - bounds.top) / bounds.height
  return clamp((elapsed - clamp(along, 0, 1) * (crossing - transition)) / transition, 0, 1)
}

// The dashed marker follows the midpoint of the weather transition.
export function frontPosition(wind: Wind, elapsed: number) {
  if (wind === 'Calm' || elapsed < 0 || elapsed > crossing) return
  const q = clamp((elapsed - transition / 2) / (crossing - transition), 0, 1)
  return wind === 'West' || wind === 'North' ? 1 - q : q
}

export function intensity(
  c: Conditions,
  wind: Wind,
  p: Point,
  time: number,
  kind: Weather,
  bounds = original,
) {
  const initial = Number(c.weather === kind)
  if (!c.front) return initial
  const mix = frontMix(wind, p, time - c.front.start, bounds)
  return initial + (Number(c.front.weather === kind) - initial) * mix
}

export function weatherEvent(c: Conditions, time: number) {
  const f = c.front
  if (!f) return
  const t = time - f.start
  if (t === 0) return 'Weather changing · ' + c.weather + ' to ' + f.weather
  if (t === crossing / 2) return 'Weather transition halfway · ' + f.weather
  if (t === crossing) return 'Weather settled · ' + f.weather
}

// Short times keep the plain seconds used on older field forecasts.
const frontTime = (start: number) => (start > 60 ? clock(start) : start + 's')

export function forecastText(c: Conditions, seed: number) {
  const wind = windTo(c, seed)
  const change = c.front ? ' → ' + c.front.weather + ' at ' + frontTime(c.front.start) : ''
  return (
    c.light +
    ' · ' +
    c.weather +
    change +
    ' · ' +
    (wind === 'Calm' ? 'Calm' : 'Wind to the ' + wind.toLowerCase())
  )
}
