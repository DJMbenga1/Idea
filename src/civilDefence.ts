import type { Company } from './campaign'
import { places, random } from './model'

// One district is on night duty. The opening order is fixed, then the
// blackout falls on one of two evenings per four-day rota. Use a separate
// draw so reading the notice cannot change patrols or weather.
export function warning(c: Company) {
  const { day, seed } = c
  const cycle = Math.floor(day / 4)
  const rng = random(seed ^ Math.imul(cycle, 0x9e3779b1))
  if (cycle ? day !== cycle * 4 + Math.floor(2 * rng()) : day !== 1) return
  const map = cycle ? Math.floor(rng() * places.length) : 3
  const yard = map === 1 || map === 3
  return { map, location: places[map], yard, siren: 6, cut: 14 }
}

export const requisition = (c: Company, day = c.day) =>
  c.inbox.find((m) => m.day === day && m.dispatch?.kind === 'blackout')

export function nightOrder(c: Company) {
  const w = warning(c)
  if (!w) return
  const choice = requisition(c)?.dispatch?.choice
  return { ...w, circuit: choice === 'field' ? (w.yard ? 'Yard' : 'Hall') : 'Off' } as const
}

const requests = [
  'Thirty families from the east bank are sleeping under the school. The caretaker has two hurricane lamps left.',
  'The railwaymen have opened the cellar under the booking hall. They need light on the stairs for the last busload of evacuees.',
  'The district nurse has put cots in the tram sheds. The batteries in her hand lamps gave out last night.',
  'The night shift has moved the crèche into the mill cellar. The children are eating their supper by candlelight.',
]

export function notice(w: NonNullable<ReturnType<typeof warning>>) {
  return (
    'District exchange, 0615Z. ' +
    w.location +
    ' goes dark on the air warning tonight. ' +
    requests[w.map] +
    ' The ward and the night detail want the same trailer generator. Send instructions before departure or it stays in the shed.'
  )
}

export function generatorOptions(c: Company) {
  const w = warning(c)
  if (!w) return []
  return [
    {
      key: 'shelter',
      label: 'Public shelter',
      cost: 180,
      effect: 'Light the shelter through the night. Company reputation +3 at dawn.',
    },
    {
      key: 'ward',
      label: 'Company ward',
      cost: 120,
      effect: 'Run a second treatment shift. Each patient at HQ recovers one extra day.',
      block: c.team.some((s) => s.days > 1) ? undefined : 'No patient needs a second day of care.',
    },
    {
      key: 'field',
      label: 'Night detail',
      cost: 90,
      effect:
        'Keep ' +
        (w.yard ? 'both yard lamps' : 'one building near the objective') +
        ' lit at ' +
        w.location +
        ' for both sides. Fuel is spent even if you take another job.',
    },
    {
      key: 'hold',
      label: 'Keep in reserve',
      cost: 0,
      effect: 'Save the fuel. The shelter relies on hand lamps and the sector loses all mains lighting.',
    },
  ]
}
