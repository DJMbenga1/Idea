import type { Faction, Mission } from './model'

export const stations = {
  USA: { call: 'CEDAR', officer: 'Maj. Harlan', color: '#90d4eb' },
  Vardania: { call: 'LINDEN', officer: 'Capt. Ilic', color: '#f2ca78' },
  USSR: { call: 'VOLNA', officer: 'Maj. Sokolov', color: '#ffa184' },
} satisfies Record<Faction, { call: string; officer: string; color: string }>

// Blackridge's local map sheet. Read eastings first, then northings.
// The coordinate frame is fixed to the printed grid, independent of zoom.
export const ornaBridge = [352, 102] as const
export const fixes = [
  [177, 104],
  [530, 87],
  [558, 280],
  [193, 276],
] as const
export const easting = (x: number) => 30 + Math.floor(x / 40)
export const northing = (y: number) => 80 - Math.ceil(y / 40)
export const gridSquare = (x: number, y: number) => String(easting(x)) + northing(y)
export function gridRef(map: number) {
  const [x, y] = fixes[map]
  return gridSquare(x, y)
}
export function cable(m: Mission) {
  return (
    stations[m.client].call +
    ' ' +
    String(m.day).padStart(3, '0') +
    '/' +
    (m.rescue && !m.task ? 'L' : gridRef(m.map))
  )
}
