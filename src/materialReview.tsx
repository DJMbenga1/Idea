import { RoofProfile, SplitPlot } from './fractureReview'
import { Play } from 'lucide-react'
import type { Contact, Shot } from './ballistics'

const energy = (v: number) => Math.round(100 * v) + '%'
const cm = (m: number) => (m * 100).toFixed(1) + ' cm'

// A contact stores the original geometry and impulse. Live debris may
// have moved, come to rest or been struck again by the time of review.
export function MaterialReview({
  shot,
  current,
  select,
  fall,
}: {
  shot: Shot
  current?: Contact
  select: (index: number) => void
  fall: (index: number) => void
}) {
  const rows = shot.contacts.filter((c) => c.fragment || c.roof?.hole)
  if (!rows.length) return null
  const active = current && rows.includes(current) ? current : rows[0]
  const { fragment, roof, material } = active
  const hole = roof?.hole
  const layers = material!.layers
  const total = active.thickness!
  const spent = layers.reduce((s, l) => s + l.traveled, 0)
  return (
    <div className="responsePlot materialReview">
      <div>
        <b>Material contacts</b>
        <span>Energy in → out</span>
      </div>
      {rows.map((c) => {
        const index = shot.contacts.indexOf(c)
        return (
          <button key={index} aria-pressed={active === c} onClick={() => select(index)}>
            <span>{c.surface}</span>
            <span>
              {energy(c.before)} → {energy(c.after)}
            </span>
          </button>
        )
      })}
      <div className="chord" aria-hidden="true">
        {layers.map((l, i) => (
          <span key={i} style={{ width: (100 * l.length) / total + '%' }}>
            <i style={{ width: (100 * l.traveled) / l.length + '%' }} />
          </span>
        ))}
      </div>
      <div>
        <span>{cm(spent)} traveled</span>
        <span>{cm(total)} solid</span>
      </div>
      {hole && (
        <>
          <div>
            <span>
              {active.result === 'Stopped' ? 'Blind hole' : 'Through hole'} #{hole.number}
            </span>
            <b>{cm(hole.depth)} deep</b>
          </div>
          {hole.profile && <RoofProfile profile={hole.profile} cracks={hole.cracks ?? []} />}
          {!!hole.weakened && <p>{cm(hole.weakened)} of this path crossed cracked tile.</p>}
          <p>
            {!hole.profile && (2000 * hole.radius).toFixed(0) + ' mm opening. '}
            {active.result === 'Stopped'
              ? 'A later round still meets the remaining material.'
              : 'The next round can clear the same path.'}
          </p>
        </>
      )}
      {fragment && (
        <>
          <div>
            <span>{fragment.resting ? 'At rest before impact' : 'Moving before impact'}</span>
            <b>{fragment.impulse.toFixed(2)} N·s</b>
          </div>
          {fragment.split && (
            <div>
              <span>Split into two pieces</span>
              <b>
                {(fragment.split.mass * fragment.split.fraction).toFixed(2)} +{' '}
                {(fragment.split.mass * (1 - fragment.split.fraction)).toFixed(2)} kg
              </b>
            </div>
          )}
          {fragment.split && <SplitPlot split={fragment.split} />}
          {fragment.fall < 0 ? (
            <span>Debris from a previous engagement</span>
          ) : (
            <button onClick={() => fall(fragment.fall)}>
              Replay collapse #{fragment.fall + 1} <Play size={12} aria-hidden="true" />
            </button>
          )}
        </>
      )}
    </div>
  )
}
