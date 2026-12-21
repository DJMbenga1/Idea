import { useState } from 'react'
import { Timer, Shield, TriangleAlert, CornerUpLeft, ChevronRight, MapPin } from 'lucide-react'
import { hz, type Unit } from './sim'
import { bearing } from './perception'
import { clock } from './model'

export const timecode = (s: number) =>
  clock(s) + '.' + (Math.floor(s * 100 + 0.00001) % 100).toString().padStart(2, '0')

const colors: Record<string, string> = {
  Recognition: '#b6a8e8',
  Response: '#88d8cc',
  Turning: '#81abf3',
  Aiming: '#efc26d',
  Hesitation: '#ff997d',
  Blocked: '#f68690',
  Clearance: '#9fc7eb',
  Pressure: '#ec8daa',
  Weapon: '#b8bcce',
  'First aid': '#aada94',
  Cooldown: '#abb6bf',
  'No ammo': '#d7b8a1',
}
export const judgmentCount = (u: Unit) =>
  u.mind.hesitations +
  ' hesitation' +
  (u.mind.hesitations === 1 ? '' : 's') +
  ' · ' +
  u.mind.mistakes +
  ' error' +
  (u.mind.mistakes === 1 ? '' : 's')
type Review = { u: Unit; seek: (tick: number) => void }
function Timing({ u, seek }: Review) {
  // Lock a chosen response by time so new contacts cannot change its identity.
  const [chosen, select] = useState<number>()
  const list = u.mind.responses
  const r = list.find((r) => r.at === chosen) ?? list[0]
  const recognizing = !u.down && u.mind.glimpseAt.size > 0 && !u.target
  const checking = 'Checking a possible sighting. No confirmed visual contact yet.'
  if (!r)
    return (
      <div className="mindSection">
        <label>
          <Timer size={14} /> Response time
        </label>
        <p className="explain">
          {recognizing
            ? checking
            : u.down
              ? 'No visual contact before going down.'
              : 'Waiting for visual contact. Each response ends at the first shot, a change of focus or loss of sight.'}
        </p>
      </div>
    )
  const jump = (s: number) => seek(Math.round(s * hz))
  const start = r.at - r.recognition
  const total = r.updated - start
  const phases = Object.entries(r.phases)
  if (r.recognition > 0) phases.unshift(['Recognition', r.recognition])
  const timeline = [...(r.recognition > 0 ? [{ at: start, phase: 'Recognition' }] : []), ...r.steps]
  return (
    <div className="mindSection timing">
      <div className="mindLine">
        <label>
          <Timer size={14} /> Response time
        </label>
        <span>Last {list.length}</span>
      </div>
      {recognizing && <p className="explain">{checking}</p>}
      <select
        aria-label="Review response"
        value={r.at}
        onChange={(e) => select(+e.target.value === list[0].at ? undefined : +e.target.value)}
      >
        {list.map((v, i) => (
          <option key={v.at} value={v.at}>
            {i === 0 ? 'Latest · ' : ''}
            {timecode(v.at)} · #{String(v.number).padStart(2, '0')} · {v.result ?? v.phase}
          </option>
        ))}
      </select>
      <div className="mindLine timeTotal">
        <div>
          <b>{total.toFixed(2)}s</b>{' '}
          {r.result === 'Fired'
            ? 'to first shot'
            : r.result
              ? {
                  'Saw fall': 'before contact fell',
                  'Battle ended': 'before battle ended',
                  Switched: 'before switching focus',
                  Down: 'before going down',
                  'Lost sight': 'before losing sight',
                }[r.result]
              : 'elapsed'}
        </div>
        <button className="filter" onClick={() => jump(start)}>
          <CornerUpLeft size={12} />
          Revisit
        </button>
      </div>
      <p className="explain">
        {r.reason} ·{' '}
        {r.recognition
          ? 'Multiple scans'
          : r.reason === 'Changed focus'
            ? 'Already visible'
            : 'Single scan'}
      </p>
      {r.retained > 0 && (
        <p className="explain">A brief loss of sight preserved {r.retained.toFixed(2)}s of aim.</p>
      )}
      <div className="timeStack">
        {timeline.map((step, i) => {
          const seconds = (timeline[i + 1]?.at ?? r.updated) - step.at
          return (
            seconds > 0 && (
              <button
                key={step.at}
                style={{ background: colors[step.phase], flexGrow: seconds }}
                title={step.phase + ' · ' + seconds.toFixed(2) + 's · Jump to ' + timecode(step.at)}
                aria-label={'Review ' + step.phase + ' at ' + timecode(step.at)}
                onClick={() => jump(step.at)}
              />
            )
          )
        })}
      </div>
      <div className="timeKey">
        {phases.map(([phase, n]) => (
          <button
            key={phase}
            title={'Jump to ' + phase.toLowerCase()}
            onClick={() => jump(timeline.find((s) => s.phase === phase)!.at)}
          >
            <i style={{ background: colors[phase] }} />
            {phase}
            <b>{n.toFixed(2)}s</b>
          </button>
        ))}
      </div>
      <p className="explain">Select a phase to pause where it began.</p>
    </div>
  )
}
export function Analysis({
  u,
  seek,
  showRoute,
  marked,
}: Review & { showRoute: (index: number) => void; marked?: number }) {
  const m = u.mind,
    review = m.coverReview
  const route = marked != null ? review?.choices[marked] : undefined
  const moments = m.journal
    .filter((e) => e.kind === 'Judgment')
    .slice(-6)
    .reverse()
  return (
    <>
      <Timing u={u} seek={seek} />
      <div className="mindSection routeStudy">
        <div className="mindLine">
          <label>
            <Shield size={14} />
            Cover comparison
          </label>
          <span>{review && timecode(review.at)}</span>
        </div>
        {!review ? (
          <p className="explain">Routes appear when this soldier considers cover.</p>
        ) : !review.choices.length ? (
          <p className="explain">No reachable shelter met the current constraints.</p>
        ) : (
          <>
            <p className="explain">
              {review.accepted ? 'Chose A.' : 'Passed up cover.'} Select a route to see it on the map.
            </p>
            <div className="coverGrid headings">
              <span>Route</span>
              <span>Length</span>
              <span>Exposed</span>
              <span>Blocks</span>
            </div>
            {review.choices.map((o, i) => (
              <button
                className={'coverGrid ' + (!i && review.accepted ? 'usedRoute' : '')}
                key={i}
                onClick={() => showRoute(i)}
                aria-pressed={marked === i}
                aria-label={'Show route ' + 'ABC'[i] + ' on map'}
              >
                <span>
                  <b>{'ABC'[i]}</b> {o.kind}
                </span>
                <span>{o.length.toFixed(1)} m</span>
                <span>{Math.round(o.exposure * 100)}%</span>
                <span>
                  {o.protectedFrom}/{o.threats}
                </span>
              </button>
            ))}
            {marked != null && review.choices[marked] && (
              <div className="markedRoute">
                <MapPin size={13} />
                {'ABC'[marked]} · {bearing(review.origin, review.choices[marked].point)} ·{' '}
                {review.choices[marked].via ? 'Around a corner' : 'Direct route'}
                {review.choices[marked].weak ? ' · Fragile' : ''}
                {review.choices[marked].changing ? ' · Moving threat' : ''}
              </div>
            )}
            {route && (
              <details className="routeCost">
                <summary>Route cost · {route.cost.toFixed(1)} points</summary>
                <div className="reasonDetail">
                  {Object.entries(route.factors)
                    .filter(([, v]) => Math.abs(v) >= 0.05)
                    .map(([key, v]) => (
                      <div key={key}>
                        <span>{key}</span>
                        <b className={v < 0 ? 'green' : ''}>
                          {v > 0 ? '+' : ''}
                          {v.toFixed(1)}
                        </b>
                      </div>
                    ))}
                  <small>Lower cost is better. Route A ranked first.</small>
                </div>
              </details>
            )}
            <p className="explain">
              Exposure estimates risk along the route. The last column counts contacts the cover could
              block.
            </p>
          </>
        )}
      </div>
      <div className="mindSection judgments">
        <div className="mindLine">
          <label>
            <TriangleAlert size={14} />
            Judgment
          </label>
          <span>{judgmentCount(u)}</span>
        </div>
        {!moments.length && <p className="explain">No hesitation or errors in the recent log.</p>}
        {moments.map((e, i) => (
          <button key={i} className="journalEvent" onClick={() => seek(Math.round(e.time * hz))}>
            <time>{timecode(e.time)}</time>
            <div>
              <b>{e.title}</b>
              <p>{e.detail}</p>
            </div>
            <ChevronRight size={14} />
          </button>
        ))}
      </div>
    </>
  )
}
