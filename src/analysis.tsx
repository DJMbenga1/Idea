import { useState } from 'react'
import { Timer, Shield, TriangleAlert, CornerUpLeft, ChevronRight, MapPin } from 'lucide-react'
import { capital, history } from './fate'
import { hz, type Unit } from './sim'
import { bearing } from './perception'
import { timecode } from './model'
export { timecode } from './model'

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
const count = (n: number, name: string) => n > 0 && n + ' ' + name + (n === 1 ? '' : 's')
export const judgmentCount = (u: Unit) =>
  [count(u.mind.hesitations, 'hesitation'), count(u.mind.mistakes, 'error')].filter(Boolean).join(' · ')
type Review = { u: Unit; seek: (tick: number) => void }
function Timing({ u, seek }: Review) {
  // Lock a chosen response by time so new contacts cannot change its identity.
  const [chosen, select] = useState<number>()
  const list = u.mind.responses
  const r = list.find((r) => r.at === chosen) ?? list[0]
  if (!r) return null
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
        <span>{r.reason}</span>
      </div>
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
  const threatened = review?.choices.some((o) => o.threats)
  const route = marked != null ? review?.choices[marked] : undefined
  const moments = history(u)
    .filter((e) => e.kind === 'Judgment')
    .slice(-6)
    .reverse()
  const judged = moments.length > 0 || m.hesitations > 0 || m.mistakes > 0
  if (!m.responses.length && !review && !judged)
    return (
      <div className="mindSection">
        <p className="explain">Nothing to review yet.</p>
      </div>
    )
  return (
    <>
      <Timing u={u} seek={seek} />
      {review && (
        <div className="mindSection routeStudy">
          <div className="mindLine">
            <label>
              <Shield size={14} />
              Cover comparison
            </label>
            <span>
              {!review.choices.length
                ? 'None in reach'
                : review.accepted
                  ? 'Chose A'
                  : 'Passed up cover'}
            </span>
          </div>
          {review.choices.length > 0 && (
            <>
              <div className={'coverGrid headings' + (threatened ? '' : ' short')}>
                <span>Route</span>
                <span>Length</span>
                {threatened && (
                  <>
                    <span>Exposed</span>
                    <span>Blocks</span>
                  </>
                )}
              </div>
              {review.choices.map((o, i) => (
                <button
                  className={
                    'coverGrid' +
                    (threatened ? '' : ' short') +
                    (!i && review.accepted ? ' usedRoute' : '')
                  }
                  key={i}
                  onClick={() => showRoute(i)}
                  aria-pressed={marked === i}
                  aria-label={'Show route ' + 'ABC'[i] + ' on map'}
                >
                  <span>
                    <b>{'ABC'[i]}</b> {capital(o.kind)}
                  </span>
                  <span>{Math.round(o.length)} m</span>
                  {threatened && (
                    <>
                      <span>{o.threats ? Math.round(o.exposure * 100) + '%' : '—'}</span>
                      <span>{o.threats ? o.protectedFrom + '/' + o.threats : '—'}</span>
                    </>
                  )}
                </button>
              ))}
              {marked != null && review.choices[marked] && (
                <div className="markedRoute">
                  <MapPin size={13} />
                  {'ABC'[marked]} · {bearing(review.origin, review.choices[marked].point)}
                  {review.choices[marked].via ? ' · Around a corner' : ''}
                  {review.choices[marked].weak ? ' · Fragile' : ''}
                  {review.choices[marked].changing ? ' · Moving threat' : ''}
                </div>
              )}
              {route && (
                <details className="routeCost">
                  <summary>Route cost</summary>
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
                  </div>
                </details>
              )}
            </>
          )}
        </div>
      )}
      {judged && (
        <div className="mindSection judgments">
          <div className="mindLine">
            <label>
              <TriangleAlert size={14} />
              Judgment
            </label>
            <span>{judgmentCount(u)}</span>
          </div>

          {moments.map((e, i) => (
            <button key={i} className="journalEvent" onClick={() => seek(Math.round(e.time * hz))}>
              <time>{timecode(e.time)}</time>
              <div>
                <b>{e.title}</b>
                {e.detail && <p>{e.detail}</p>}
              </div>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
      )}
    </>
  )
}
