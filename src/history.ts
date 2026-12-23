import { clamp, last, type ServiceHistory, type Soldier } from './model'
import type { Unit } from './sim'

export function service(s: Soldier): ServiceHistory {
  return (s.history ??= { trauma: 0, guilt: 0, ptsd: false, exposures: 0, resentment: {} })
}

// A campaign abstraction, not a clinical assessment. Repeated exposure can
// leave a soldier sensitive to sudden fire even after a quiet operation.
export function recoverHistory(s: Soldier, counselling = false) {
  const h = s.history
  if (!h) return
  h.trauma = clamp(h.trauma - (counselling ? 16 : h.ptsd ? 2 : 4))
  h.guilt = clamp(h.guilt - (counselling ? 20 : 3))
  if (h.trauma < 30) h.ptsd = false
  if (counselling) {
    for (const id of Object.keys(h.resentment).map(Number)) {
      h.resentment[id] = clamp(h.resentment[id] - 15)
      if (!h.resentment[id]) delete h.resentment[id]
    }
  }
}

export function recordService(s: Soldier, u: Unit, team: Unit[], day: number, captured: boolean) {
  const h = service(s)
  const changes: string[] = []
  h.rescues = (h.rescues ?? 0) + u.evacuations
  const before = h.trauma
  let witnessed = 0
  for (const mate of team) {
    if (u === mate || mate.reserve) continue
    const id = mate.s.id
    const closeness = s.bonds?.[id] ?? 0
    if (mate.dead || mate.lost) {
      delete h.resentment[id]
      if (mate.dead && u.mind.witnessed.has(id)) {
        witnessed++
        const guilt = closeness >= 50 ? 30 : 10
        h.guilt = clamp(h.guilt + guilt)
        h.lastLoss = mate.s.name
        changes.push('Survivor’s guilt after losing ' + last(mate.s))
      }
      continue
    }
    const support = u.mind.team.mates.get(id)
    const missed = support?.missed ?? 0
    const helped = support?.helped ?? 0
    const rescued =
      u.treatedBy === id || mate.treatedBy === s.id || u.evacuatedBy === id || mate.evacuatedBy === s.id
    const prior = h.resentment[id] ?? 0
    const hit = u.friendlyHits.includes(id)
    const cooperation =
      u.social?.events.filter((e) => e.peer === id && e.kind === 'Reassured').length ?? 0
    const tension = clamp(
      prior +
        (hit ? 40 : 0) +
        missed * (u.social ? 7 : 13) -
        helped * 9 -
        (rescued ? 28 : 0) -
        cooperation * 4,
    )
    if (tension > 0) h.resentment[id] = tension
    else delete h.resentment[id]
    if (tension >= 25 && prior < 25)
      changes.push(
        'Rivalry with ' + last(mate.s) + (hit ? ' after friendly fire' : ' after missed support'),
      )
    if (tension < 25 && prior >= 25) changes.push('Reconciled with ' + last(mate.s))
  }
  const burden = Math.round(
    Math.min(28, u.trauma * 24) +
      Math.min(24, u.breakdowns * 8) +
      Math.min(36, witnessed * 18) +
      (captured ? 24 : 0) +
      (u.down ? 10 : 0) +
      Math.min(16, (u.blasted ?? 0) * 5) +
      Math.min(12, (u.burned ?? 0) * 2) +
      u.human.exhaustion * 0.08,
  )
  h.trauma = clamp(before + burden)
  if (burden >= 10) h.exposures++
  if (!h.ptsd && h.exposures >= 2 && h.trauma >= 60) {
    h.ptsd = true
    changes.push('PTSD symptoms · sudden fire can interrupt aim')
  }
  if (!h.shift && (h.trauma >= 75 || h.guilt >= 50 || h.rescues >= 2)) {
    const from = u.trait
    const protective = h.guilt >= 50 || h.rescues >= 2
    const next = protective ? 'Protective' : 'Cautious'
    s.temperament = from === next ? 'Watchful' : next
    h.shift = {
      from,
      day,
      reason:
        h.rescues >= 2
          ? 'Repeated rescues'
          : protective
            ? 'Loss of teammates'
            : 'Repeated combat trauma',
    }
    changes.push('Lasting change · ' + from + ' → ' + s.temperament)
  }
  return changes
}
