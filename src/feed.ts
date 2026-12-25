import { takingRefuge } from './human'
import { eject } from './spent'
import { recallDrill, applied, witnessed } from './drills'
import { acceptsMagazine, weapons } from './model'
import type { Battle, Unit } from './sim'
import { speak } from './voice'

export type Magazine = { readonly id: string; rounds: number; readonly capacity?: number }
// Position in the original magazine, counted from the first cartridge fed.
// The source survives a magazine change or a transfer to another soldier.
export type Cartridge = { readonly source: string; readonly number: number }
export type Fault = 'Misfire' | 'Feed jam'
export type WeaponEvent = { tick: number; soldier: number } & (
  | { kind: 'Reload'; next: string; retained?: Cartridge; duration: number }
  | { kind: 'Stowed' | 'Dropped' | 'Inserted'; magazine: string; rounds: number }
  | { kind: 'Ready' | 'Cleared'; chamber?: Cartridge }
  | { kind: 'Passed'; magazine: string; rounds: number; recipient: number }
  | { kind: Fault; round: Cartridge; duration: number; chance: number; heat: number }
)
export interface Feed {
  inserted?: Magazine
  spares: Magazine[]
  chamber?: Cartridge
  blockedRound?: Cartridge
  swap?: { next: string; stow: boolean; duration: number; phase: 'Removing' | 'Inserting' | 'Finishing' }
}
export interface LaunchFeed {
  round: Cartridge
  inserted: string
  rounds: number
  heat: number
  load: number
}

function take(magazine: Magazine, capacity: number): Cartridge | undefined {
  if (!magazine.rounds) return
  magazine.rounds--
  return { source: magazine.id, number: (magazine.capacity ?? capacity) - magazine.rounds }
}

export function issue(side: number, slot: number, capacity: number, stock?: Magazine[]): Feed {
  const prefix = (side ? 'R' : 'G') + String(slot + 1).padStart(2, '0')
  const [inserted, ...spares] =
    stock?.map((m) => ({ ...m, capacity: m.capacity ?? capacity })) ??
    Array.from('ABCDE', (letter) => ({
      id: prefix + '-' + letter,
      rounds: capacity,
      capacity,
    }))
  return { inserted, spares, chamber: inserted && take(inserted, capacity) }
}

export function cycle(u: Unit) {
  u.chamber = u.inserted && take(u.inserted, weapons[u.s.gun].mag)
}

export function fullest(u: Unit) {
  let pick: Magazine | undefined
  for (const m of u.spares) if (m.rounds > (pick?.rounds ?? 0)) pick = m
  return pick
}

export function shareMagazine(b: Battle, u: Unit) {
  if (takingRefuge(u) || u.mag || u.ammo || u.down || u.reserve || u.reload || u.jam) return
  for (const donor of b.units) {
    if (
      donor === u ||
      donor.down ||
      takingRefuge(donor) ||
      donor.reserve ||
      donor.side !== u.side ||
      (b.revision >= 29 ? !acceptsMagazine(u.s.gun, donor.s.gun) : donor.s.gun !== u.s.gun) ||
      donor.reload ||
      donor.jam ||
      donor.aid ||
      donor.drag ||
      donor.stunnedUntil > b.time ||
      Math.hypot(donor.x - u.x, donor.y - u.y) >= 5
    )
      continue
    const m = fullest(donor)
    if (!m || donor.mag + donor.ammo <= m.rounds) continue
    donor.spares.splice(donor.spares.indexOf(m), 1)
    u.spares.push(m)
    b.weaponEvents.push({
      tick: b.tick,
      soldier: donor.s.id,
      kind: 'Passed',
      recipient: u.s.id,
      magazine: m.id,
      rounds: m.rounds,
    })
    b.log(b.name(u) + ' · Magazine received · ' + m.rounds + ' rounds', 'neutral', u)
    return
  }
}

export function beginReload(b: Battle, u: Unit, duration: number) {
  // One pair of hands. The grenade goes first.
  if (u.mind.throwing) return false
  if (u.reload || u.jam || u.down || u.reserve || (!u.inserted && b.revision < 38)) return false
  const next = fullest(u)
  if (!next || next.rounds <= (u.inserted?.rounds ?? 0)) return false
  const use = recallDrill(b, u, 'Magazine change')
  if (use) {
    const saved = duration * (0.065 + use.level * 0.045)
    duration -= saved
    applied(b, u, use, 'Swap time reduced by ' + saved.toFixed(2) + ' s.')
  }
  u.swap = {
    next: next.id,
    stow: !!u.inserted?.rounds,
    duration,
    phase: u.inserted ? 'Removing' : 'Inserting',
  }
  u.reload = duration
  if (b.revision >= 63) speak(b, u, 'reloading')
  u.burst = 0
  b.weaponEvents.push({
    tick: b.tick,
    soldier: u.s.id,
    kind: 'Reload',
    next: next.id,
    retained: u.chamber,
    duration,
  })
  return true
}

// Use the running action timer. Stuns, panic and first aid pause the swap
// without moving a magazine or inventing a new chambered cartridge.
export function advanceReload(b: Battle, u: Unit, dt: number) {
  u.reload = Math.max(0, u.reload - dt)
  const swap = u.swap
  if (!swap) return
  const stamp = { tick: b.tick, soldier: u.s.id }
  if (swap.phase === 'Removing' && u.reload <= (swap.duration * 2) / 3) {
    const m = u.inserted!
    u.inserted = undefined
    if (m.rounds) u.spares.push(m)
    else eject(b, u)
    b.weaponEvents.push({
      ...stamp,
      kind: m.rounds ? 'Stowed' : 'Dropped',
      magazine: m.id,
      rounds: m.rounds,
    })
    swap.phase = 'Inserting'
  }
  if (swap.phase === 'Inserting' && u.reload <= swap.duration / 3) {
    const index = u.spares.findIndex((m) => m.id === swap.next)
    if (index < 0) throw new Error('Reserved magazine missing')
    const [m] = u.spares.splice(index, 1)
    u.inserted = m
    b.weaponEvents.push({ ...stamp, kind: 'Inserted', magazine: m.id, rounds: m.rounds })
    swap.phase = 'Finishing'
  }
  if (!u.reload) {
    if (!u.chamber) cycle(u)
    witnessed(u, 'Magazine change')
    u.swap = undefined
    u.aimed = u.mind.carryAim = 0
    b.weaponEvents.push({ ...stamp, kind: 'Ready', chamber: u.chamber })
  }
}

export function advanceClearance(b: Battle, u: Unit, dt: number) {
  u.jam = Math.max(0, u.jam - dt)
  if (u.jam || !u.fault) return
  if (u.blockedRound) u.chamber = u.blockedRound
  else cycle(u)
  u.blockedRound = undefined
  u.fault = undefined
  b.weaponEvents.push({ tick: b.tick, soldier: u.s.id, kind: 'Cleared', chamber: u.chamber })
}
