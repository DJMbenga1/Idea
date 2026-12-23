import { key, loadCompany, loadPreviousCompany, type Company } from './campaign'
import { everyone } from './career'

export function slots(veteran: boolean) {
  const suffix = veteran ? '.veteran' : ''
  const auto = key + '.combined' + suffix
  return { auto, manual: auto + '.manual', previous: key + suffix }
}

export type SaveSlot = {
  company?: Company
  error?: 'unavailable' | 'damaged'
}

// Opening the title screen must never create a company or replace a broken save.
// Only try the old camera build if the combined edition has no slot at all.
export function readSlot(name: string, previous?: string): SaveSlot {
  let raw,
    legacy = false
  try {
    raw = localStorage.getItem(name)
    if (raw === null && previous) {
      raw = localStorage.getItem(previous)
      legacy = true
    }
  } catch {
    return { error: 'unavailable' }
  }
  if (raw === null) return {}
  try {
    // loadCompany also accepts an empty value to start a new company.
    if (!raw.trimStart().startsWith('{')) throw Error()
    const c = legacy ? loadPreviousCompany(raw) : loadCompany(raw)
    const b = c.battle
    if (
      !Number.isInteger(c.day) ||
      c.day < 1 ||
      !Number.isFinite(c.funds) ||
      !Array.isArray(c.inbox) ||
      !Array.isArray(c.reports) ||
      everyone(c).some((s) => {
        const f = c.files[s.id]
        return !s.name?.trim() || !f.contract || !Array.isArray(f.events) || !Array.isArray(f.tours)
      }) ||
      (b &&
        (!Number.isInteger(b.tick) ||
          b.tick < 0 ||
          !b.plan?.mission?.name ||
          !Array.isArray(b.commands) ||
          !b.plan.team?.length))
    )
      throw Error()
    return { company: c }
  } catch {
    return { error: 'damaged' }
  }
}

export function writeSlot(name: string, c: Company): boolean {
  try {
    // setItem replaces atomically. Never remove the last save to make room.
    localStorage.setItem(name, JSON.stringify(c))
    return true
  } catch {
    return false
  }
}
