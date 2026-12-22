import { Play } from 'lucide-react'
import { captureTime } from './sim'
import { timecode } from './model'
import type { Event } from './sim'
import type { fieldReport } from './warfare'
import './fieldReview.css'

export function FieldReview({
  report,
  review,
}: {
  report: ReturnType<typeof fieldReport>
  review: (moment: Event) => void
}) {
  if (!report) return null
  return (
    <section className="panel fieldReview">
      <div className="panelTitle">
        <h3>Field analysis</h3>
        <span className="spacer" />
        <small>Down includes fatalities · POWs are counted among surrenders</small>
      </div>
      <div className="fieldColumns">
        <div>
          <table>
            <thead>
              <tr>
                <th>Force</th>
                <th>In field</th>
                <th>Hits / shots</th>
                <th>Down</th>
                <th>Surrender</th>
                <th>POW</th>
              </tr>
            </thead>
            <tbody>
              {report.forces.map((s, i) => (
                <tr key={s.name}>
                  <th className={i ? 'red' : 'gold'}>{s.name}</th>
                  <td>{s.deployed}</td>
                  <td>
                    {s.hits} / {s.shots}
                  </td>
                  <td>{s.down}</td>
                  <td>{s.surrendered}</td>
                  <td>{s.prisoners}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {report.phases.map((p) => (
            <div className="fieldPhase" key={p.zone}>
              <label>
                Zone {p.zone} · {timecode(p.start)} · contested {p.contested.toFixed(1)}s
              </label>
              {report.forces.map((s, i) => (
                <div key={s.name} className={i ? 'red' : 'gold'}>
                  <b>{s.name}</b>
                  <span className="meter">
                    <i style={{ width: Math.min(100, (p.best[i] / captureTime) * 100) + '%' }} />
                  </span>
                  <span>
                    {p.alone[i].toFixed(1)}s alone · {p.best[i].toFixed(1)}s best claim · {p.breaks[i]}{' '}
                    interrupted
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="fieldMoments">
          <label>Turning points · replay at 0.5×</label>
          {!report.moments.length && <small>No shifts in control or deployments.</small>}
          {report.moments.map((e, i) => (
            <button key={i} onClick={() => review(e)}>
              <Play size={12} />
              <time>{timecode(e.time)}</time>
              <span>{e.text}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
