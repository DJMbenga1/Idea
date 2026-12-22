import type { Company, Report } from './campaign'
import { clamp, type RecordBattle } from './model'
import { pairedAngles } from './partners'
import { route } from './experience'
import { hz, resume, tick, restoreOrders, type Unit, type Battle } from './sim'
import type { Angles } from './orbit'
import { highlights } from './cinema'

export interface Tape {
  report: Report
  subject: number
  number: number
}
type Mark = { tick: number; label: string; peer?: number }
export type Bookmark = Mark & { day: number }
export interface Playback {
  record: RecordBattle
  end: Battle
  start: number
  subject: number
  marker: Bookmark
  angles?: Angles
  paired?: { id: number; angles: Angles }
}

// Company operations are one per day. Lifeline may be present both as a
// recent report and as a retained rescue report after the archive rolls.
export function tapesFor(c: Company, subject: number) {
  const tours = new Map(c.files[subject]?.tours.map((t) => [t.day, t]))
  const tapes = new Map<number, Tape>()
  for (const report of c.lifeline ? [...c.reports, c.lifeline] : c.reports) {
    const { day, record } = report
    if (tapes.has(day) || !tours.has(day) || !record?.tick) continue
    if (
      !record.plan.team.some((v) => v.id === subject) ||
      !report.results.some((v) => v.id === subject && v.status !== 'Reserve')
    )
      continue
    tapes.set(day, { report, subject, number: tours.get(day)!.number })
  }
  return [...tapes.values()].sort((a, b) => b.report.day - a.report.day)
}

export function tapeRecord(tape: Tape): RecordBattle {
  const record = tape.report.record
  return structuredClone({ ...record, rules: record.rules ?? '0.6.5' })
}

// Reconstruct a completed recording in bounded chunks. Only one operation
// is decoded at a time, and changing selection cancels the pending frame.
export function scanTape(record: RecordBattle, at: number, ready: (b: Battle) => void) {
  let handle: number
  let battle: Battle | undefined
  const advance = () => {
    const until = performance.now() + 12
    const b = (battle ??= resume(structuredClone(record), true))
    while (!b.outcome && b.tick < at) {
      tick(b, record)
      if (performance.now() >= until) {
        handle = requestAnimationFrame(advance)
        return
      }
    }
    restoreOrders(b, record)
    ready(b)
  }
  handle = requestAnimationFrame(advance)
  return () => cancelAnimationFrame(handle)
}

function deployed(b: Battle, subject: number) {
  const u = b.units.find((v) => v.side === 0 && v.s.id === subject)!
  return route(u)[0]?.tick ?? 0
}

export function tapeMarks(b: Battle, subject: number) {
  const events = highlights(b, subject, true)
  const start = deployed(b, subject)
  const marks: Mark[] = [{ tick: start, label: start ? 'Reinforcement' : 'Deployment' }]
  const last = new Map<string, number>()
  for (const e of events) {
    // Collapse bursts and repeated reports in the preview list. The full
    // personal timeline remains available on playback.
    if (e.tick <= start || e.tick > b.tick) continue
    const kind = e.label.split(' · ')[0]
    if (kind === 'Decision') continue
    const gap =
      kind === 'Shot' ? hz : kind === 'Radio' || kind === 'Sound' || kind === 'Sight' ? hz * 3 : 0
    if (e.tick - (last.get(kind) ?? -Infinity) <= gap) continue
    last.set(kind, e.tick)
    marks.push({ ...e, label: e.label.replace(/^Radio · Radio from /, 'Radio · From ') })
  }
  return marks
}

export function featuredMark(marks: ReturnType<typeof tapeMarks>, bookmark?: Mark) {
  if (bookmark != null) {
    const match = marks.findIndex(
      (m) => m.tick === bookmark.tick && m.label === bookmark.label && m.peer === bookmark.peer,
    )
    if (match >= 0) return match
  }
  for (const kind of ['Shot', 'Near miss', 'Sight', 'Sound', 'Radio']) {
    const i = marks.findIndex((m) => m.label.split(' · ')[0] === kind)
    if (i >= 0) return i
  }
  return marks.length > 1 ? 1 : 0
}

// Compose the portrait from the recorded facing at this moment. Playback
// starts just before the event without changing the azimuth on the way in.
export function tapeAngles(face: number): Angles {
  return { yaw: 32 - (face * 180) / Math.PI, tilt: 24 }
}
export function playback(
  tape: Tape,
  end: Battle,
  marker: Mark,
  angles?: Angles,
  companion?: Unit,
): Playback {
  const { subject, report } = tape
  const first = deployed(end, subject)
  return {
    record: tapeRecord(tape),
    end,
    subject,
    angles,
    paired: companion ? { id: companion.s.id, angles: pairedAngles(companion, true) } : undefined,
    start: angles ? clamp(marker.tick - hz, first, end.tick) : first,
    marker: { day: report.day, ...marker },
  }
}
