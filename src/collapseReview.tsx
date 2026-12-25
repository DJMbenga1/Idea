import { SpanTrial } from './fractureReview'
import { HeaderBend } from './responsePlots'
import { useState } from 'react'
import { timecode } from './analysis'
import { coverLabel } from './coverImpact'
import type { Collapse } from './collapse'
import { hz, type Battle } from './sim'
import { Play, CornerUpLeft } from 'lucide-react'

export const fallLabel = (e: Collapse) =>
  e.cause === 'Header'
    ? 'Header'
    : e.cause === 'Roof'
      ? 'Roof strip'
      : coverLabel(e.area.kind, e.area.face)
export type ReviewCollapse = (index: number, offset?: number, watch?: boolean) => void

function Loads({ event }: { event: Collapse }) {
  const [face, setFace] = useState(event.area.face)
  const faces = event.loads!.faces
  const { capacity, load, beam } = faces?.find((f) => f.face === face) ?? event.loads!
  const sum = (arr: number[]) => arr.reduce((a, n) => a + n, 0)
  const total = faces ? sum(faces.flatMap((f) => f.load)) : 0
  const scale = 100 / Math.max(1, ...load)
  return (
    <>
      {faces && (
        <div className="frameLoads">
          <div>Share of transferred load</div>
          <div>
            {faces.map((f) => (
              <button key={f.face} onClick={() => setFace(f.face)} aria-pressed={face === f.face}>
                {f.face}
                <b>{total ? ((100 * sum(f.load)) / total).toFixed(1) + '%' : '—'}</b>
              </button>
            ))}
          </div>
        </div>
      )}
      {beam && <HeaderBend beam={beam} />}
      <div className="wallLoads">
        <div>
          <span>{event.support ? 'Before failure' : 'After failure'}</span>
          <span>Load / Capacity</span>
        </div>
        {capacity.map((n, i) => (
          <div key={i} className={load[i] > n ? 'strained' : ''}>
            <span>#{i + 1}</span>
            <div aria-hidden="true">
              <i style={{ width: load[i] * scale + '%' }} />
              <i style={{ width: n * scale + '%' }} />
            </div>
            <span>
              {n ? (
                <>
                  {Math.round(load[i] * 100)}% / {Math.round(n * 100)}%
                </>
              ) : (
                'Open'
              )}
            </span>
          </div>
        ))}
      </div>
    </>
  )
}

export function CollapseReview({
  b,
  index,
  review,
  source,
}: {
  b: Battle
  index: number
  review: ReviewCollapse
  source: () => void
}) {
  const event = b.collapses[index]
  const { area, cause, strikes, fragments, support } = event
  const elapsed = (b.tick - event.tick) / hz
  const airborne = fragments.filter((f) => !f.resting)
  const highest = Math.max(0, ...airborne.map((f) => f.z - (area.base ?? 0)))
  return (
    <div className="mindSection timing shotReview fallReview">
      <div className="mindLine">
        <label>Collapse · {timecode(event.tick / hz)}</label>
        <span>+{elapsed.toFixed(1)} s</span>
      </div>
      <h2>
        {fallLabel(event)} · Section {event.section + 1}
      </h2>
      <p>
        {support
          ? 'Overloaded after losing support · ' +
            Math.round(support.load * 100) +
            '% load on ' +
            Math.round(support.before * 100) +
            '% strength'
          : cause === 'Header'
            ? Math.max(area.w, area.d).toFixed(1) + ' m fell after losing its last support'
            : cause === 'Roof'
              ? area.face + ' wall gave way below it'
              : 'Broken by shot #' + (event.source.shot + 1)}
      </p>
      {event.loads && (
        <details className="fieldNotes">
          <summary>Wall loads</summary>
          <Loads key={index} event={event} />
        </details>
      )}
      {b.revision >= 11 && <SpanTrial localized={b.physicsRevision >= 12} />}
      <div className="fallStats">
        {airborne.length > 0 && (
          <span>
            <b>{airborne.length}</b>Airborne
          </span>
        )}
        {fragments.length > airborne.length && (
          <span>
            <b>{fragments.length - airborne.length}</b>Settled
          </span>
        )}
        {airborne.length > 0 && (
          <span>
            <b>{highest.toFixed(1)} m</b>Highest
          </span>
        )}
        {b.revision >= 7 && event.contacts > 0 && (
          <span>
            <b>{event.contacts}</b>Collisions
          </span>
        )}
      </div>
      {strikes.map((s) => (
        <p key={s.unit}>
          {timecode(s.tick / hz)} · {b.name(b.units.find((v) => v.s.id === s.unit)!)} struck · {s.region}
        </p>
      ))}
      <div className="coverLinks">
        {[0, 0.4, 0.8, 1.6].map((t) => (
          <button key={t} aria-pressed={elapsed === t} onClick={() => review(index, t)}>
            {t ? '+' + t + ' s' : 'Start'}
          </button>
        ))}
      </div>
      <div className="coverLinks">
        <button onClick={() => review(index, 0, true)}>
          <Play size={13} /> Watch fall
        </button>
        <button onClick={source}>
          <CornerUpLeft size={13} /> Source shot
        </button>
      </div>
    </div>
  )
}
