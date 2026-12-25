import { Play } from 'lucide-react'
import { captureTime } from './sim'
import { clock } from './model'
import { timeOfDeath } from './brevity'
import type { Report } from './campaign'
import type { Event } from './sim'
import type { fieldReport } from './warfare'
import './fieldReview.css'

export function FieldReview({
  report,
  review,
  results = [],
}: {
  results?: Report['results']
  report: ReturnType<typeof fieldReport>
  review: (moment: Event) => void
}) {
  if (!report) return null
  const surrendered = report.forces.some((s) => s.surrendered)
  const phases = report.phases.filter((p) => Math.max(...p.best) >= 1)
  // Control events can repeat within a second. Replay starts at the first one.
  // Older reports time a blast death at zero. The squad list has the real time.
  const timed = report.moments
    .flatMap((e) => {
      if (e.time > 0 || !e.text.endsWith(' down')) return e
      const at = timeOfDeath(results.find((s) => s.id === e.subject)?.notes)
      if (!at) return []
      const [minutes, seconds] = at.split(':').map(Number)
      return { ...e, time: minutes * 60 + seconds, text: e.text.replace(/down$/, 'killed') }
    })
    .sort((a, b) => a.time - b.time)
  const moments = timed.reduce<{ event: Event; count: number }[]>((list, event) => {
    const last = list.at(-1)
    if (last?.event.text === event.text && last.event.subject === event.subject) last.count++
    else list.push({ event, count: 1 })
    return list
  }, [])
  return (
    <section className="panel fieldReview">
      <div className={'fieldColumns' + (moments.length ? '' : ' alone')}>
        <div>
          <table>
            <thead>
              <tr>
                <th>Force</th>
                <th>In field</th>
                <th>Hits / shots</th>
                <th>Down</th>
                {surrendered && (
                  <>
                    <th>Surrendered</th>
                    <th>Captured</th>
                  </>
                )}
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
                  {surrendered && (
                    <>
                      <td>{s.surrendered}</td>
                      <td>{s.prisoners}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {phases.map((p, i) => (
            <div className="fieldPhase" key={i}>
              <label>
                Zone {p.zone}
                {p.start > 0 && ' · From ' + clock(p.start)} · Longest hold
              </label>
              {report.forces.map((s, i) => (
                <div key={s.name} className={i ? 'red' : 'gold'}>
                  <b>{s.name}</b>
                  <span className="meter">
                    <i style={{ width: Math.min(100, (p.best[i] / captureTime) * 100) + '%' }} />
                  </span>
                  <span>{Math.floor(p.best[i])}s</span>
                </div>
              ))}
            </div>
          ))}
        </div>
        {moments.length > 0 && (
          <div className="fieldMoments">
            <label>Turning points</label>
            {moments.map(({ event, count }, i) => (
              <button key={i} onClick={() => review(event)} title="Replay">
                <Play size={12} />
                <time>{clock(event.time)}</time>
                <span>
                  {event.text.replace(/(\d+)\.\d+s/g, '$1s')}
                  {count > 1 && ' ×' + count}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
