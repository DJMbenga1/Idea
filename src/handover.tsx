import { ChevronRight, UserCheck } from 'lucide-react'
import { timecode } from './analysis'
import { partnerName } from './cooperation'
import { hz, type Battle, type Unit } from './sim'

type Props = { b: Battle; u: Unit; seek: (tick: number) => void }

export function CommandReview({ b, u, seek }: Props) {
  const h = b.handovers.findLast((v) => v.side === u.side)
  if (!h) return null
  const name = (id: number) => partnerName(b, id)
  const successor = b.units.find((v) => v.s.id === h.next)!
  const ended = successor.down || b.outcome
  const receivers = h.candidates.filter((v) => v.id !== h.next)
  const count = receivers.filter((v) => v.received != null).length
  const prepared = h.deputy === h.next && !h.bypassed
  function moment(at: number, label: string) {
    return (
      <button
        aria-current={b.time === at ? 'time' : undefined}
        onClick={() => seek(Math.round(at * hz))}
      >
        <time>{timecode(at)}</time>
        <span>{label}</span>
        <ChevronRight size={13} />
      </button>
    )
  }
  return (
    <section className="commandReview" aria-label="Command change">
      <div className="mindLine">
        <label>
          <UserCheck size={14} /> Command change
        </label>
        <span>Observer view</span>
      </div>
      <div className="succession">
        <strong>
          {name(h.fallen)} → {name(h.next)}
        </strong>
        <span>{prepared ? 'Named deputy' : 'Automatic'}</span>
      </div>
      {h.bypassed && h.deputy != null && (
        <p>
          Deputy {name(h.deputy)} unavailable · {h.bypassed}
        </p>
      )}
      {moment(h.at, 'Took command')}
      {h.issued != null ? (
        moment(h.issued, 'First order · +' + (h.issued - h.at).toFixed(2) + 's')
      ) : (
        <p>
          {ended
            ? 'No order issued'
            : b.time < h.ready
              ? 'Reorganizing · ' + (h.ready - b.time).toFixed(1) + 's remaining'
              : 'Waiting to issue first order'}
        </p>
      )}
      {receivers.length > 0 && (
        <>
          <div className="receiptCount">
            <span>Received clear orders</span>
            <b>
              {count} / {receivers.length}
            </b>
          </div>
          <div className="receiptBar">
            {receivers.map((v) => (
              <i key={v.id} className={v.received != null ? 'heard' : ''} />
            ))}
          </div>
          {receivers
            .sort((a, c) => (a.received ?? Infinity) - (c.received ?? Infinity))
            .map((v) => (
              <div key={v.id}>
                {v.received != null ? (
                  moment(v.received, name(v.id) + ' · +' + (v.received - h.at).toFixed(2) + 's')
                ) : (
                  <p>
                    {name(v.id)} ·{' '}
                    {ended || b.units.find((m) => m.s.id === v.id)?.down ? 'No receipt' : 'Waiting'}
                  </p>
                )}
              </div>
            ))}
        </>
      )}
      <details>
        <summary>Why {name(h.next)}?</summary>
        <p>
          {prepared
            ? 'The deputy was ready. The planned handover shortens reorganization by 40%.'
            : 'Ready soldiers rank first. The highest score wins, with roster order breaking ties.'}
        </p>
        {h.candidates.map((v) => (
          <div key={v.id} className="candidateScore">
            <b>
              {name(v.id)}
              {v.id === h.next ? ' · Selected' : ''}
            </b>
            <strong>{v.score.toFixed(1)}</strong>
            <small>
              Leadership {v.leadership} · Experience +{v.experience.toFixed(1)} · Pressure −
              {v.pressure.toFixed(1)}
              {v.unavailable && ' · ' + v.unavailable}
            </small>
          </div>
        ))}
        <p>
          Scores and roster at the moment of succession. Receipts show when each teammate first
          understood the new leader’s orders.
        </p>
      </details>
    </section>
  )
}
