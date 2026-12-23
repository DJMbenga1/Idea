import { clients } from './factions'
import { type Faction, type Mission } from './model'
import { cable, gridRef, stations } from './liaison'

// These symbols identify the sender, independent of the colours used for
// friendly and opposing units in the field monitor.
export function Insignia({ side }: { side: Faction }) {
  return (
    <svg viewBox="-18 -13 36 26" width="34" height="25" aria-hidden="true" className="insignia">
      {side === 'USA' ? (
        <>
          <path d="M-17 -4H17V4H-17Z" fill="currentColor" />
          <path d="M-17 0H17" stroke="var(--inset, #102129)" strokeWidth="2" />
          <circle r="11" fill="var(--inset, #102129)" stroke="currentColor" />
        </>
      ) : side === 'Drevnik' ? (
        <path
          d="M-12 -11H12V0Q12 8 0 12Q-12 8 -12 0Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
      ) : (
        <path
          d="M-14 -6Q-17 8 0 12Q17 8 14 -6"
          fill="none"
          stroke="currentColor"
          strokeDasharray="3 1"
        />
      )}
      <path
        d="M0 -10L2.4 -3.2 9.6 -3.1 3.8 1.4 5.9 8.1 0 4 -5.9 8.1 -3.8 1.4 -9.6 -3.1 -2.4 -3.2Z"
        fill="currentColor"
      />
    </svg>
  )
}

export function Telex({
  m,
  company,
  filing = false,
}: {
  m: Mission
  company: string
  filing?: boolean
}) {
  const desk = stations[m.client]
  return (
    <div className="telex" style={{ color: desk.color }}>
      <Insignia side={m.client} />
      <div>
        <b>
          {filing ? 'To' : 'From'} {desk.officer} · {clients[m.client]}
        </b>
        <span>
          {filing ? company + ' field return' : 'To ' + company} / {m.location} · Grid {gridRef(m.map)}
        </span>
      </div>
      <strong>{cable(m)}</strong>
    </div>
  )
}
