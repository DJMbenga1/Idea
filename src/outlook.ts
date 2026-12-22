// Only active associations travel in a battle plan. All decisions use the
// observer's own experience and local cues. Nothing here consumes a random roll.
import { distance, sight } from './arena'
import { eyeHeight } from './body'
import { clamp, date, last, places, type Soldier } from './model'
import type { Battle, Unit } from './sim'
import { note } from './psychology'

export const responses = {
  'Second thoughts':
    'Rechecks a visible target before committing to a shot, unless the threat is close or he is already under fire.',
  'Under fire': 'The first sudden burst interrupts aim. Familiar ground makes the reaction stronger.',
  Isolation:
    'When fire arrives with nobody in sight nearby, fear rises and the soldier ducks for longer.',
  Grief: 'Seeing another casualty may draw him towards the wounded or make him pull back.',
  Doubt:
    'Gives less weight to radio sightings from this teammate. Direct verification can rebuild confidence.',
  'Safe hands':
    'A familiar helper can steady him earlier and provide more relief when close enough to speak.',
  'Self-belief': 'Having withstood pressure before, he sheds some of the first shock of incoming fire.',
} as const
export type Pattern = keyof typeof responses
export const patterns = Object.keys(responses) as Pattern[]
export const positive = (p: Pattern) => p === 'Self-belief' || p === 'Safe hands'
export type Trace = {
  kind: Pattern
  day: number
  operation: string
  map: number
  peer?: number
  name?: string
  strength: number
  count: number
  detail: string
}
export type Outlook = { strain: number; traces: Trace[] }
export type Recall = {
  kind: Pattern | 'Sleep loss' | 'Watch partner'
  time: number
  detail: string
  origin: number
  peer?: number
}
export type Reflection = {
  before: number
  after: number
  peak: number
  pinned: number
  notes: string[]
  events: Recall[]
}
export const pressureLabel = (n: number) =>
  n >= 65 ? 'Overloaded' : n >= 35 ? 'Strained' : n >= 15 ? 'Unsettled' : 'Settled'
export const source = (t: Trace) =>
  t.day ? t.operation + ' · ' + date(t.day) : 'Playground · ' + places[t.map]
export const nameOf = (t: Trace) => t.kind + (t.name ? ' · ' + t.name : '')
export function strongest(s: Soldier, kind: Pattern, peer?: number) {
  return s.outlook?.traces.find((t) => t.kind === kind && (peer == null || t.peer === peer))
}
export function fieldOutlook() {
  return {
    events: [] as Recall[],
    peak: 0,
    pinned: 0,
    underFire: 0,
    protectUntil: 0,
    patient: undefined as number | undefined,
    alone: false,
    saw: new Set<number>(),
  }
}
export type FieldOutlook = ReturnType<typeof fieldOutlook>
export function observePressure(u: Unit, dt: number) {
  const state = u.reflection
  if (!state || u.down || u.reserve) return
  state.peak = Math.max(state.peak, u.stress)
  if (u.pinned) state.pinned += dt
  if (u.stress >= 28) state.underFire += dt
}
function recall(b: Battle, u: Unit, t: Trace, line: string) {
  const detail = source(t) + '. ' + line
  u.reflection!.events.push({
    time: b.time,
    kind: t.kind,
    origin: t.day,
    ...(t.peer == null ? {} : { peer: t.peer }),
    detail,
  })
  note(b, u, 'Judgment', nameOf(t), detail)
}
function available(u: Unit, kind: Pattern, id?: number) {
  if (
    !u.reflection ||
    u.down ||
    u.reserve ||
    u.reflection.events.some((e) => e.kind === kind && (id == null || e.peer === id))
  )
    return
  return strongest(u.s, kind, id)
}
function separated(b: Battle, u: Unit) {
  return !b.units.some(
    (v) =>
      v.side === u.side &&
      v !== u &&
      !v.down &&
      !v.reserve &&
      distance(v, u) <= 12 &&
      Math.abs((v.lift ?? 0) - (u.lift ?? 0)) < 0.6 &&
      sight(b.boxes, b.terrain, u, v, eyeHeight(u, b.time), eyeHeight(v, b.time)),
  )
}
export function incomingRecall(b: Battle, u: Unit, jump: boolean) {
  const state = u.reflection
  if (!state || u.down || u.reserve) return
  observePressure(u, 0)
  if (!jump) return
  if (separated(b, u)) {
    state.alone = true
    const alone = available(u, 'Isolation')
    if (alone) {
      const fear = Math.round(6 + alone.strength * 0.12)
      const previous = u.human.fear
      u.human.fear = clamp(previous + fear)
      u.duckUntil = Math.max(u.duckUntil, b.time + 0.55)
      recall(
        b,
        u,
        alone,
        'No friendly face within sight nearby. Fear +' +
          Math.round(u.human.fear - previous) +
          '. Ducked for 0.55 s.',
      )
    }
  }
  const hurt = available(u, 'Under fire')
  if (hurt) {
    const here = hurt.map === b.plan.mission.map
    const delay = 0.15 + hurt.strength * 0.003 + (here ? 0.18 : 0)
    const was = u.stress
    u.stress = clamp(was + Math.round(2 + hurt.strength * 0.08 + (here ? 4 : 0)))
    u.aimed = u.burst = u.mind.carryAim = 0
    u.duckUntil = Math.max(u.duckUntil, b.time + delay)
    recall(
      b,
      u,
      hurt,
      (here ? 'Back at ' + places[hurt.map] + '. ' : '') +
        'Sudden fire interrupted aim for ' +
        delay.toFixed(2) +
        ' s. Stress +' +
        Math.round(u.stress - was) +
        '.',
    )
  }
  const steady = available(u, 'Self-belief')
  if (steady) {
    const relief = Math.min(u.stress, Math.round(2 + steady.strength * 0.085))
    u.stress -= relief
    u.human.fear = clamp(u.human.fear - relief * 0.65)
    recall(b, u, steady, 'Remembered holding together under fire. Stress −' + Math.round(relief) + '.')
  }
  observePressure(u, 0)
}
export function casualtyRecall(b: Battle, u: Unit, mate: Unit, seen: boolean) {
  if (!seen || !u.reflection || u.down || u.reserve) return
  u.reflection.saw.add(mate.s.id)
  const t = available(u, 'Grief')
  if (!t || u.panickedUntil > b.time) return
  const empathy = u.social!.values.Empathy
  const protective = empathy + u.s.stats.Composure - (u.s.outlook?.strain ?? 0) * 0.28 >= 65
  if (protective && !mate.dead && mate.bleeding > 0.05 && u.kit) {
    u.reflection.protectUntil = b.time + 9
    u.reflection.patient = mate.s.id
    u.nextAid = b.time
    recall(
      b,
      u,
      t,
      'Remembered ' +
        t.name +
        ' as ' +
        last(mate.s) +
        ' fell. Will look 3 m farther for a safe way to help for 9 s.',
    )
  } else {
    const prior = u.human.fear
    u.human.fear = clamp(prior + Math.round(5 + t.strength * 0.13))
    u.duckUntil = Math.max(b.time + 0.5, u.duckUntil)
    recall(
      b,
      u,
      t,
      'Seeing ' +
        last(mate.s) +
        ' fall brought back the loss of ' +
        t.name +
        '. Fear +' +
        Math.round(u.human.fear - prior) +
        '. Ducked for 0.50 s.',
    )
  }
}
export function cautionWith(b: Battle, u: Unit, id: number, normal: number) {
  if (!u.reflection) return normal
  const t = strongest(u.s, 'Doubt', id)
  if (!t) return normal
  const weight = Math.max(-22, normal - Math.round(4 + t.strength * 0.105))
  if (available(u, 'Doubt', id))
    recall(
      b,
      u,
      t,
      'Hesitated over ' + t.name + '’s radio call. Search priority ' + normal + ' → ' + weight + '.',
    )
  return weight
}
export function reassurance(u: Unit, id: number) {
  if (!u.reflection || (u.social?.trust[id] ?? u.s.trust?.[id] ?? 50) < 35) return 0
  const t = strongest(u.s, 'Safe hands', id)
  return t ? Math.round(2 + t.strength * 0.075) : 0
}
export function familiarHelp(b: Battle, u: Unit, v: Unit) {
  const bonus = reassurance(u, v.s.id)
  const t = available(u, 'Safe hands', v.s.id)
  if (t && bonus)
    recall(b, u, t, last(v.s) + ' helped before. Recognised his voice. Relief +' + bonus + '.')
  return bonus
}
export function nerveCost(u: Unit) {
  return u.reflection ? Math.round((u.s.outlook?.strain ?? 0) * 0.105) : 0
}
export function secondThoughts(b: Battle, u: Unit, target: { x: number; y: number }) {
  const t = available(u, 'Second thoughts')
  if (!t || b.time - u.lastThreat < 1.5 || distance(u, target) < 10) return 0
  const pause = Math.round(10 + t.strength * 0.32) / 100
  recall(b, u, t, 'Checked the target again before committing. Hesitation +' + pause.toFixed(2) + ' s.')
  return pause
}
