import { daylight } from './environment'
import { habits, memories } from './impressions'
import { livingRules, weapons, type Rules } from './model'
import { specialKinds } from './ordnance'
import { defaults, levels, maps, objectives, routes, traits, type Setup, type Squad } from './scenario'
import { sites } from './sites'
import { weathers, windNames } from './weather'

const key = 'blackridge.playground.v2'
// The Playground opens on surveyed ground. The hand-made sites are one pick away.
export const opening = (): Setup => ({ ...defaults(daylight), site: 1 })

export type PlaygroundSetup = Setup & { simulation?: Rules }

function validSquad(s: Squad) {
  return (
    Array.isArray(s?.roster) &&
    s.roster.length >= 1 &&
    s.roster.length <= 12 &&
    (s.force == null || ['PMC', 'USA', 'USSR'].includes(s.force)) &&
    routes.includes(s.route) &&
    ['Balanced', 'Advance', 'Hold'].includes(s.order) &&
    new Set(s.roster.map((v) => v?.face)).size === s.roster.length &&
    s.roster.every(
      (v) =>
        Number.isInteger(v?.face) &&
        v.face >= 0 &&
        v.face < 16 &&
        Number.isInteger(v.level) &&
        !!levels[v.level] &&
        Number.isInteger(v.gun) &&
        !!weapons[v.gun] &&
        traits.includes(v.trait) &&
        (v.pouch == null || specialKinds.includes(v.pouch)) &&
        (v.name == null || typeof v.name === 'string') &&
        (v.habit == null || Object.hasOwn(habits, v.habit)) &&
        (v.memory == null || Object.hasOwn(memories, v.memory)),
    )
  )
}

function valid(s: PlaygroundSetup) {
  const c = s?.conditions
  return (
    Number.isInteger(s?.map) &&
    !!maps[s.map] &&
    (s.site === undefined || (Number.isInteger(s.site) && !!sites[s.map][s.site])) &&
    Number.isInteger(s.objective) &&
    !!objectives[s.objective] &&
    Number.isSafeInteger(s.seed) &&
    (s.fieldTier == null || [0, 1, 4, 6].includes(s.fieldTier)) &&
    Array.isArray(s.teams) &&
    s.teams.length === 2 &&
    s.teams.every(validSquad) &&
    (!c ||
      (['Day', 'Dusk', 'Night'].includes(c.light) &&
        weathers.includes(c.weather) &&
        (c.wind == null || windNames.includes(c.wind)) &&
        (!c.front || (weathers.includes(c.front.weather) && Number.isFinite(c.front.start))))) &&
    (s.placements == null ||
      (Array.isArray(s.placements) &&
        s.placements.length <= 16 &&
        s.placements.every(
          (p) =>
            Number.isFinite(p?.x) &&
            Number.isFinite(p.y) &&
            ['crate', 'horizontal', 'vertical'].includes(p.shape),
        )))
  )
}

export function readPlayground(): { setup: PlaygroundSetup; warning?: string } {
  let raw
  try {
    raw = localStorage.getItem(key)
  } catch {
    return {
      setup: opening(),
      warning: 'Storage unavailable. Changes will last only in this tab.',
    }
  }
  if (raw === null) return { setup: opening() }
  try {
    const setup: PlaygroundSetup = JSON.parse(raw)
    if (valid(setup)) {
      setup.conditions ??= daylight
      // Older setups predate the simulation selector. Keep their rosters and terrain.
      const v = setup.simulation
      if (
        v != null &&
        !(livingRules(v) && v !== '0.9.0') &&
        !['0.7.0', '0.7.1', '0.7.2', '0.7.3', '0.6.11', '0.6.12'].includes(v)
      )
        delete setup.simulation
      return { setup }
    }
  } catch {
    // Truncated setup. Leave the original untouched until the player edits or resets.
  }
  return {
    setup: opening(),
    warning: 'Cannot read the saved Playground setup. Editing or resetting will replace it.',
  }
}

export function writePlayground(setup: PlaygroundSetup) {
  try {
    localStorage.setItem(key, JSON.stringify(setup))
    return true
  } catch {
    return false
  }
}
