import type { Company } from './campaign'
import { who } from './lives'
import { date, last } from './model'
import { demands, mediators, resolveChallenge, walkers, type Challenge } from './mutiny'
import type { UI } from './ui'
import './muster.css'

const label = (p: Challenge) => (p.members.length > 1 ? 'Mutiny' : 'Refusing duty')

export function MusterFlag({ ui }: { ui: UI }) {
  const { c } = ui
  const p = c.challenges?.[0]
  if (!p) return null
  return (
    <button className="musterFlag" onClick={() => ui.go('Personnel')}>
      {label(p)} · {c.team.filter((s) => s.strike != null).length} out ·{' '}
      {p.due <= c.day + 1 ? 'Last day' : date(p.due)} ↗
    </button>
  )
}
export function DeadlineNotice({ ui }: { ui: UI }) {
  const { c } = ui
  if (!c.challenges?.length) return null
  return (
    <button className="musterWarning" onClick={() => ui.go('Personnel')}>
      {c.challenges.map((p) => (
        <span key={p.origin}>
          <b>
            {label(p)} · {who(c, p.origin)}
          </b>{' '}
          ·{' '}
          {p.due <= c.day + 1
            ? 'Last day. ' +
              walkers(c, p)
                .map((id) => who(c, id))
                .join(', ') +
              ' may desert.'
            : 'Respond before ' + date(p.due)}{' '}
          ↗
        </span>
      ))}
    </button>
  )
}
const group = (c: Company, ids: number[]) => ids.map((id) => who(c, id)).join(', ')
function Case({ ui, p }: { ui: UI; p: Challenge }) {
  const { c } = ui
  const risk = walkers(c, p)
  const days = p.due - c.day
  const offer = mediators(c, p)
  const count = p.members.length
  const against = p.against
  return (
    <section className="panel muster" aria-label={label(p) + ' led by ' + who(c, p.origin)}>
      <header>
        <h3>
          {label(p)}
          {count > 1 && ' · ' + count + ' off the roster'}
        </h3>
        <span>{days === 1 ? 'Last day to act' : 'Respond before ' + date(p.due)}</span>
      </header>
      <div className="musterGrid">
        <section>
          <h4>Statement</h4>
          <p>{p.reason}</p>
          <div className="signatures">
            {p.members.map((m) => (
              <button key={m.id} onClick={() => ui.profile(m.id, 'Journal')}>
                <b>{who(c, m.id)} ↗</b>
                <span>
                  {count === 1
                    ? ''
                    : m.id === p.origin
                      ? 'Organizer'
                      : m.field
                        ? 'In the field'
                        : m.via == null
                          ? 'Own complaint'
                          : 'Backs ' + who(c, m.via)}
                </span>
                <strong>{risk.includes(m.id) && 'Ready to leave'}</strong>
              </button>
            ))}
          </div>
          <p>Anyone still committed on {date(p.due)} deserts for good.</p>
        </section>
        <section>
          <h4>Demand</h4>
          <strong>{demands(c, p)}</strong>
          <p>
            {against != null
              ? who(c, against) + ' loses 12 morale and confidence in management.'
              : p.raise
                ? 'The increase is permanent.'
                : 'Paid leave. Nobody who signed can deploy during the break.'}
          </p>
          <button
            className="primary"
            onClick={() => ui.change((d) => resolveChallenge(d, p.origin, 'Accept'))}
          >
            Accept demand
          </button>
          <h4>Private hearing</h4>
          {p.mediated != null ? (
            <p>{who(c, p.mediated)} has already intervened.</p>
          ) : offer.length ? (
            <>
              {offer.map(({ s, returns }) => (
                <button
                  className="secondary"
                  key={s.id}
                  onClick={() => ui.change((d) => resolveChallenge(d, p.origin, 'Mediate', s.id))}
                >
                  Send {last(s)} · brings back {group(c, returns)}
                </button>
              ))}
              <p>The mediator sits out today. Each man he brings back loses 4 morale.</p>
            </>
          ) : (
            <p>Nobody free can bring them back.</p>
          )}
        </section>
      </div>
    </section>
  )
}
export function Muster({ ui }: { ui: UI }) {
  return (
    <>
      {ui.c.challenges?.map((p) => (
        <Case key={p.origin} ui={ui} p={p} />
      ))}
    </>
  )
}
export function Deserters({ ui }: { ui: UI }) {
  const { c } = ui
  if (!c.deserted?.length) return null
  return (
    <section className="panel muster archive">
      <header>
        <h3>Deserters · {c.deserted.length}</h3>
      </header>
      {c.deserted.map((s) => {
        const d = c.files[s.id].dissent!.departure!
        return (
          <button className="row archiveName" key={s.id} onClick={() => ui.profile(s.id, 'Journal')}>
            <b>{s.name} ↗</b>
            <span>{date(d.day)}</span>
            {d.with.length > 0 && <span>Left with {group(c, d.with)}</span>}
          </button>
        )
      })}
    </section>
  )
}
