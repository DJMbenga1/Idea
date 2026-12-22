// A replay carries the prepared routines and the current teacher, never the
// instructor's private grades or either person's complete service record.
import { distance, sight } from './arena'
import { eyeHeight } from './body'
import { date, last, clamp } from './model'
import { note } from './psychology'
import type { Attribute } from './attributes'
import type { Battle, Unit } from './sim'

export const drills = {
  'Contact check': {
    skill: 'Awareness',
    cue: 'Stop and check that report.',
    effect: 'Pauses to check a fresh sound or radio report before advancing. Still needs a sighting.',
    evidence: 'Verify a radio report by sight.',
  },
  'Cover selection': {
    skill: 'Fieldcraft',
    cue: 'Find shelter before you move.',
    effect: 'Gives reachable shelter more weight under fire, even if it slows the advance.',
    evidence: 'Reach shelter under fire or return wounded.',
  },
  'Fire discipline': {
    skill: 'Marksmanship',
    cue: 'Make each round count.',
    effect: 'Shortens distant bursts. With the M14, spends 0.16 s extra aiming for a tighter shot.',
    evidence: 'Fire at a distant target.',
  },
  'Magazine change': {
    skill: 'Weapon handling',
    cue: 'Remember the swap we practised.',
    effect: 'Changes magazines faster. Keeps the same ammunition and interruption rules.',
    evidence: 'Complete a magazine change in combat.',
  },
  'First aid': {
    skill: 'Medical',
    cue: 'Get pressure on it.',
    effect:
      'Starts pressure earlier and completes dressings sooner. Still needs a kit and a safe approach.',
    evidence: 'Complete treatment or evacuate a casualty.',
  },
  'Regain focus': {
    skill: 'Composure',
    cue: 'Take a breath. Look again.',
    effect: 'Recovers sooner from hesitation or surprise on sighting a threat.',
    evidence: 'Hesitate on contact or recover from a breakdown.',
  },
} as const satisfies Record<string, { skill: Attribute; cue: string; effect: string; evidence: string }>
export type Drill = keyof typeof drills
export const drillNames = Object.keys(drills) as Drill[]
export const stages = ['In practice', 'Trained', 'Proven', 'Instructor'] as const
export type Prepared = { drill: Drill; level: 1 | 2 | 3; source: string; taughtBy?: number }
export type Setback = {
  drill: 'Regain focus' | 'Cover selection'
  operation: string
  day: number
  left: number
}
export type Lesson = {
  time: number
  drill: Drill
  kind: 'Applied' | 'Prompt' | 'Guided' | 'Aftereffect' | 'Struggled'
  detail: string
  peer?: number
}
export function fieldStudy() {
  return { events: [] as Lesson[], evidence: new Set<Drill>(), spoken: false }
}
export type FieldStudy = ReturnType<typeof fieldStudy>
export function witnessed(u: Unit, drill: Drill) {
  u.study?.evidence.add(drill)
}
export function concernText(s: Setback) {
  return (
    (s.drill === 'Regain focus' ? 'Shaken' : 'Wary of exposure') +
    ' · ' +
    s.operation +
    ' · ' +
    date(s.day)
  )
}
function record(b: Battle, u: Unit, drill: Drill, kind: Lesson['kind'], detail: string, peer?: number) {
  const state = u.study
  if (!state || state.events.some((e) => e.kind === kind && e.drill === drill)) return
  state.events.push({ time: b.time, drill, kind, detail, peer })
  note(b, u, 'Judgment', kind + ' · ' + drill, detail)
}
export function aftereffect(b: Battle, u: Unit, drill: Drill, effect: string) {
  const s = u.s.setback
  if (!u.study || s?.drill !== drill) return
  record(b, u, drill, 'Aftereffect', concernText(s) + '. ' + effect)
}

type Use = { drill: Drill; level: number; teacher?: Unit; source: string }
// Cues are local speech. They confer no new targeting or casualty information.
function mentor(b: Battle, u: Unit, id?: number) {
  if (!u.study || id == null || u.study.spoken || u.stunnedUntil > b.time || u.human.surrendered) return
  if ((u.s.history?.resentment[id] ?? 0) >= 25 || (u.social?.trust[id] ?? u.s.trust?.[id] ?? 50) < 30)
    return
  const v = b.units.find((p) => p.s.id === id && p.side === u.side && p !== u)
  if (
    !v?.study ||
    v.study.spoken ||
    v.down ||
    v.dead ||
    v.human.surrendered ||
    v.evacuatedAt != null ||
    v.reserve ||
    v.pinned ||
    v.aid ||
    v.drag ||
    v.stair ||
    v.panickedUntil > b.time ||
    v.stunnedUntil > b.time ||
    v.stress > 42 ||
    b.time - v.lastShot < 0.6 ||
    distance(u, v) > 8 ||
    Math.abs((v.lift ?? 0) - (u.lift ?? 0)) > 0.6
  )
    return
  return sight(b.boxes, b.terrain, u, v, eyeHeight(u, b.time), eyeHeight(v, b.time)) ? v : undefined
}
// Looking up a possible response must not consume the instructor's cue.
export function recallDrill(b: Battle, u: Unit, drill: Drill): Use | undefined {
  if (!u.study || u.down || u.reserve || u.panickedUntil > b.time) return
  const p = u.s.prepared?.find((v) => v.drill === drill)
  if (p) {
    const load = u.stress + u.human.shock * 0.55 + u.pain * 0.25 + u.fatigue * 0.12
    const limit = 35 + p.level * 16 + u.s.stats.Composure * 0.45
    if (load > limit) {
      // A familiar voice can recover a faltering drill, but overwhelming
      // pressure defeats even a timely reminder. Count it as assisted.
      const teacher = load <= limit + 12 ? mentor(b, u, p.taughtBy) : undefined
      if (teacher) return { drill, level: 0, teacher, source: last(teacher.s) }
      record(
        b,
        u,
        drill,
        'Struggled',
        p.source +
          '. Pressure interrupted the drill. Load ' +
          Math.round(load) +
          ' / ' +
          Math.round(limit) +
          '.',
      )
      return
    }
    return p
  }
  const teacher = mentor(b, u, u.s.course?.drill === drill ? u.s.course.mentor : undefined)
  if (teacher) return { drill, level: 0, teacher, source: last(teacher.s) }
}
export function applied(b: Battle, u: Unit, use: Use, effect: string) {
  const { drill, teacher } = use
  if (teacher) {
    if (u.study!.spoken || teacher.study!.spoken) return
    teacher.study!.spoken = u.study!.spoken = true
    const quote = last(teacher.s) + ' to ' + last(u.s) + ' · “' + drills[drill].cue + '”'
    const reason = u.s.prepared?.some((p) => p.drill === drill)
      ? ' Recovered the drill under pressure. '
      : ' '
    record(b, u, drill, 'Prompt', quote + reason + effect, teacher.s.id)
    record(b, teacher, drill, 'Guided', quote + reason + effect, u.s.id)
    b.log(quote, u.side ? 'neutral' : 'good', teacher)
  } else record(b, u, drill, 'Applied', stages[use.level] + ' · ' + use.source + '. ' + effect)
}

export function orient(
  b: Battle,
  u: Unit,
  unexpected: boolean,
  delay: number,
  pause: number,
  competing = false,
) {
  if (!u.study) return { delay, pause }
  if (pause > 0) witnessed(u, 'Regain focus')
  if (
    unexpected &&
    u.s.setback?.drill === 'Regain focus' &&
    !u.study.events.some((e) => e.kind === 'Aftereffect')
  ) {
    pause += 0.18
    aftereffect(b, u, 'Regain focus', 'First surprise added 0.18 s of hesitation.')
  }
  if (!unexpected && !pause && !competing) return { delay, pause }
  const use = recallDrill(b, u, 'Regain focus')
  if (use) {
    const previous = delay + pause
    pause *= 1 - (0.2 + 0.15 * use.level)
    if (unexpected || competing) delay = clamp(delay - 0.025 * (1 + use.level), 0.19, 1.18)
    const saved = previous - delay - pause
    if (saved > 0.005) applied(b, u, use, 'Reoriented ' + saved.toFixed(2) + ' s sooner.')
  }
  return { delay, pause }
}
// For a single-shot rifle the decision is whether to wait for a more
// deliberate shot. Re-evaluate if the shooter starts moving or comes under fire.
export function steadyShot(b: Battle, u: Unit, v: Unit) {
  if (
    !u.study ||
    u.moving ||
    u.mind.team.covering != null ||
    distance(u, v) < 18 ||
    b.time - u.lastThreat < 1 ||
    u.stress > 32
  )
    return
  return recallDrill(b, u, 'Fire discipline')
}
export function shotFactor(b: Battle, u: Unit, use?: Use) {
  if (!use) return 1
  const percent = 8 + 4 * use.level
  applied(b, u, use, 'Spent 0.16 s settling the rifle. Dispersion −' + percent + '%.')
  return 1 - percent / 100
}
export function burstSize(b: Battle, u: Unit, v: Unit, normal: number) {
  if (!u.study || normal < 2 || u.mag < 2) return normal
  const d = distance(u, v)
  if (d >= 21) witnessed(u, 'Fire discipline')
  if (d < 16 || u.mind.team.covering != null || b.time - u.lastThreat < 1) return normal
  const use = recallDrill(b, u, 'Fire discipline')
  if (!use || d < 24 - use.level * 2) return normal
  const count = Math.max(1, normal - (use.level >= 2 ? 2 : 1))
  if (count < u.mag)
    applied(
      b,
      u,
      use,
      'Limited a ' + normal + '-round burst to ' + count + ' at ' + Math.round(d) + ' m.',
    )
  return count
}
