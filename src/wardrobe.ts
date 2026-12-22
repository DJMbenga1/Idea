import type { Soldier } from './model'

// The render palette is chosen for tonal separation on a monochrome monitor.
// Plain cloth is tinted over the grey canvas swatch. Woodland is printed fabric.
const khaki = 0xffe5ad
const sand = 0xe6c58d
const sage = 0xc7c99c
const olive = 0x969863
const fatigue = 0x797c57
const slate = 0x647487
const wool = 0x4c504b
const woodland = 0xffffff

type Cover = 'patrol' | 'bush' | 'knit' | 'steel' | 'covered'
export type Kit = {
  cover: Cover
  hat: number
  shirt: number
  trousers: number
  rolled: boolean
  harness: number
  canvas: number
}
type Outfit = [Cover, number, number, number, boolean]
const outfits: Outfit[] = [
  ['patrol', olive, khaki, olive, true], // Voss
  ['bush', sage, olive, woodland, true], // Hayes
  ['knit', wool, sage, fatigue, false],
  ['patrol', olive, woodland, sand, true],
  ['knit', fatigue, khaki, slate, false],
  ['bush', sage, sand, fatigue, false],
  ['patrol', slate, sage, woodland, true],
  ['knit', wool, olive, khaki, false],
  ['bush', olive, khaki, slate, true],
  ['patrol', sand, sage, fatigue, true],
  ['knit', olive, slate, sand, false],
  ['bush', khaki, woodland, olive, true],
  ['patrol', fatigue, sand, slate, false],
  ['bush', sage, fatigue, khaki, true],
  ['knit', wool, sand, woodland, false],
  ['patrol', khaki, olive, sand, true],
]
const contractors = outfits.map<Kit>(([cover, hat, shirt, trousers, rolled], i) => ({
  cover,
  hat,
  shirt,
  trousers,
  rolled,
  harness: i % 2 ? 0x665535 : 0x414531,
  canvas: i % 2 ? 0xe2c695 : 0x989866,
}))
const american: Kit = {
  cover: 'covered',
  hat: woodland,
  shirt: woodland,
  trousers: woodland,
  rolled: false,
  harness: 0x484831,
  canvas: 0xa2a574,
}
const soviet: Kit = {
  cover: 'steel',
  hat: 0x5b6040,
  shirt: sand,
  trousers: sand,
  rolled: false,
  harness: 0x593926,
  canvas: 0xb2a174,
}

// Nationality is personal history for Blackridge, even on an American contract.
export function fieldKit(s: Pick<Soldier, 'face' | 'origin'>, side: 0 | 1) {
  if (side === 0) return contractors[s.face]
  return s.origin === 'United States' ? american : soviet
}
export const printed = (cloth: number) => cloth === woodland
