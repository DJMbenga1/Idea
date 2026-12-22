import { FieldTapes } from './fieldTapes'
import { tapesFor, type Playback, type Bookmark } from './tapes'
import { chapters, downloadBook } from './serviceBook'
import { useState, useRef, useEffect, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, X, Star, ChevronUp, Search, ArrowUpRight } from 'lucide-react'
import { Avatar, Focus, type UI } from './ui'
import {
  available,
  bankrupt,
  counsel,
  counsellingCost,
  hire,
  maxTeam,
  payroll,
  strength,
} from './campaign'
import { armies, cash, date, last, places, role, weapons, type Soldier } from './model'
import {
  biography,
  disciplines,
  effects,
  labelOf,
  paths,
  rating,
  specialties,
  type Attribute,
  type Specialty,
} from './attributes'
import {
  asking,
  nominate,
  everyone,
  historyText,
  medals,
  negotiate,
  personality,
  promote,
  promotion,
  ranks,
  recommend,
  suspended,
  thresholds,
  trainingLimit,
  trainAs,
  type Medal,
  type File,
  type Tour,
  type Entry,
} from './career'

const sections = [
  'Profile',
  'Career',
  'Field tapes',
  'Statistics',
  'Relationships',
  'Medical',
  'Development',
  'Contract',
] as const
type Section = (typeof sections)[number]
type Props = {
  ui: UI
  s: Soldier
  f: File
  active: boolean
  candidate: boolean
  open: (tab: Section, day?: number) => void
}
const pct = (a: number, b: number) => (b ? Math.round((a * 100) / b) + '%' : '—')
const avg = (t: Tour[]) => (t.length ? (t.reduce((a, v) => a + v.grade, 0) / t.length).toFixed(1) : '—')
const idCode = (s: Soldier) => 'BR–' + String(s.id + 1).padStart(4, '0')
const ribbons = Object.keys(medals) as Medal[]
function Ribbon({ medal }: { medal: Medal }) {
  return (
    <span
      title={medal + ' · ' + medals[medal]}
      aria-label={medal}
      className={'ribbon stripe' + ribbons.indexOf(medal)}
    >
      <Star size={11} fill="currentColor" />
    </span>
  )
}
function Stat({ name, value }: { name: string; value: ReactNode }) {
  return (
    <div className="fileStat">
      <strong>{value}</strong>
      <span>{name}</span>
    </div>
  )
}
function group(ui: UI, s: Soldier) {
  const c = ui.c
  return c.team.includes(s)
    ? 'Serving'
    : c.pool.includes(s)
      ? 'Candidate'
      : c.fallen.includes(s)
        ? 'Killed in action'
        : c.retired?.includes(s)
          ? 'Retired'
          : 'Prisoner of war'
}
function Identity(p: Props) {
  const { ui, s, f, active, candidate, open } = p
  const empty = !f.tours.length
  const status = active
    ? s.days
      ? 'Leave · ' + s.days + 'd'
      : s.fitness < 35
        ? 'Resting'
        : s.recovery
          ? 'Light duty'
          : 'Ready'
    : group(ui, s)
  return (
    <header className="fileHead">
      <Avatar s={s} />
      <div className="fileIdentity">
        <div>
          {candidate ? 'Applicant' : ranks[f.grade]} <span>/</span>{' '}
          {active ? role(s, ui.c.leader) : biography(s).specialty}
        </div>
        <h1>{s.name}</h1>
        <p>
          {s.origin} · Age {s.age} · {personality(s)}
        </p>
      </div>
      <div className="fileBars">
        <b>{status}</b>
        {active ? (
          <>
            {[
              ['Fitness', s.fitness],
              ['Morale', s.morale],
            ].map(([n, v]) => (
              <div key={n}>
                <span>{n}</span>
                <i>
                  <i style={{ width: v + '%' }} />
                </i>
                {Math.round(+v)}%
              </div>
            ))}
          </>
        ) : (
          <small>{f.joined ? 'Joined ' + date(f.joined) : biography(s).posting}</small>
        )}
      </div>
      <div className="fileSummary">
        <button onClick={() => open('Career')}>
          <Stat name="Deployments" value={s.ops} />
        </button>
        <button onClick={() => open('Statistics')}>
          <Stat name="Avg rating" value={empty ? '—' : avg(f.tours)} />
        </button>
        <button onClick={() => open('Contract')}>
          <Stat
            name={active && s.ops >= f.contract.due ? 'Review due' : 'Daily pay'}
            value={cash(s.pay)}
          />
        </button>
      </div>
    </header>
  )
}
function Overview({ s, f, ui, active, candidate, open }: Props) {
  const [selection, select] = useState<Attribute>(s.focus)
  const bg = biography(s)
  const capped = rating(s, s.focus) >= trainingLimit(f, s.focus)
  return (
    <div className="fileIntro">
      <section className="matrix">
        {Object.entries(disciplines).map(([group, keys]) => (
          <div className="skillColumn" key={group}>
            <h3>
              {group}
              <span>/ 20</span>
            </h3>
            {keys.map((k) => {
              const score = rating(s, k)
              const change = f.events
                .filter((e) => e.skill === k)
                .reduce((a, e) => a + (e.delta ?? 0), 0)
              return (
                <button
                  key={k}
                  aria-pressed={selection === k}
                  onClick={() => select(k)}
                  onFocus={() => select(k)}
                  title={effects[k]}
                >
                  <span>{labelOf(k)}</span>
                  <em>{change > 0 ? '+' + change : change || ''}</em>
                  <i>
                    <i style={{ width: score * 5 + '%' }} />
                  </i>
                  <b data-level={score >= 15 ? 'high' : score < 10 ? 'low' : 'base'}>{score}</b>
                </button>
              )
            })}
          </div>
        ))}
      </section>
      <div className="effectLine">
        <b>{labelOf(selection)}</b>
        {effects[selection]}
        <span>
          {s.focus === selection && active
            ? capped
              ? 'Training limit reached'
              : 'Training focus · ' + s.progress + '%'
            : ''}
        </span>
      </div>
      <div className="fileColumns">
        <section>
          <h3>
            Before Blackridge<span>{f.serviceYears} years</span>
          </h3>
          <b>{bg.posting}</b>
          <p>{bg.bio}</p>
        </section>
        <section>
          <h3>
            Staff assessment<span>{f.track}</span>
          </h3>
          <p>{recommend(ui.c, s)}</p>
          <div className="ribbonRow">
            {f.ribbons.map((m) => (
              <Ribbon key={m} medal={m} />
            ))}
            <button className="fileLink" onClick={() => open('Career')}>
              {f.ribbons.length ? 'View citations' : 'Service record'} <ChevronRight size={14} />
            </button>
          </div>
        </section>
      </div>
      <div className="fileActions">
        {active ? (
          <>
            <button onClick={() => ui.change((d) => nominate(d, s.id, true))} aria-pressed={!!s.medic}>
              {s.medic ? 'Stand down as medic' : 'Assign as medic'}
            </button>
            {s.id !== ui.c.leader && (
              <button onClick={() => ui.change((d) => nominate(d, s.id))}>Appoint squad leader</button>
            )}
            <button onClick={() => ui.go('Armory')}>Open armory · {weapons[s.gun].name}</button>
            <button onClick={() => open('Development')}>
              Development · {capped ? 'Choose a new focus' : labelOf(s.focus) + ' ' + s.progress + '%'}
            </button>
            {s.ops >= f.contract.due && <button onClick={() => open('Contract')}>Pay review due</button>}
          </>
        ) : candidate ? (
          <button onClick={() => open('Contract')}>Discuss terms · {cash(s.pay)}/day</button>
        ) : (
          <button onClick={() => open('Career')}>Read service record</button>
        )}
      </div>
    </div>
  )
}
type Moment = { day: number; title: string; kind: string; key: string; t?: Tour; e?: Entry }
function chronicle(f: File) {
  const list: Moment[] = f.tours.map((t) => ({
    day: t.day,
    title: t.name,
    kind: 'Deployment',
    t,
    key: 't' + t.day,
  }))
  f.events.forEach((e, i) => list.push({ e, day: e.day, title: e.title, kind: e.kind, key: 'e' + i }))
  return list.sort((a, b) => b.day - a.day)
}
function Operation({ t, p }: { t: Tour; p: Props }) {
  const { s, ui } = p
  const c = ui.c
  const r = [...c.reports, ...(c.lifeline ? [c.lifeline] : [])].find(
    (r) => r.day === t.day && r.results.some((v) => v.id === s.id),
  )
  const recorded = r && tapesFor(c, s.id).some((tape) => tape.report === r)
  const peers = everyone(c).filter((v) => t.peers.includes(v.id))
  const field = t.field
  return (
    <>
      <div className="eventBy">
        {date(t.day)} /{' '}
        {t.number ? 'Deployment ' + String(t.number).padStart(3, '0') : 'Transferred report'}
      </div>
      <h2>Operation {t.name}</h2>
      <p>
        {places[t.map]} · {armies[t.client]} · {t.outcome}
      </p>
      <div className="fileNumbers">
        <Stat name="Rating" value={t.grade.toFixed(1)} />
        <Stat name="Hits / shots" value={t.hits + ' / ' + t.shots} />
        <Stat name="Kills" value={t.kills} />
        {field && (
          <>
            <Stat name="Treated" value={field.aid} />
            <Stat name="Evacuated" value={field.evacs} />
          </>
        )}
      </div>
      <p>
        {last(s)} {t.led ? 'led the detail' : 'deployed'} with{' '}
        {weapons[t.gun].name === 'AKM' ? 'an' : 'a'} {weapons[t.gun].name}.{' '}
        {t.status === 'Unhurt' ? 'Returned without injury.' : 'Field status · ' + t.status + '.'}
      </p>
      {field && (
        <small>
          {field.seconds}s in battle · {field.metres} m travelled · {field.hold}s on objective ·{' '}
          {field.support} completed support exchanges
        </small>
      )}
      {t.notes.map((n, i) => (
        <p key={i} className="fileNote">
          {n}
        </p>
      ))}
      {!!peers.length && (
        <div className="peerList">
          <span>Alongside</span>
          {peers.map((v) => (
            <button key={v.id} className="fileLink" onClick={() => ui.profile(v.id)}>
              {v.name} ↗
            </button>
          ))}
        </div>
      )}
      {recorded && (
        <button className="fileButton playTour" onClick={() => p.open('Field tapes', t.day)}>
          View field tape
        </button>
      )}
      {r ? (
        <button
          className="fileLink"
          onClick={() => {
            ui.go('Reports')
            ui.report(r)
          }}
        >
          Open report and replay <ArrowUpRight size={15} />
        </button>
      ) : (
        <small>Field report archived · Replay expired</small>
      )}
    </>
  )
}
function Career(p: Props & { day?: number }) {
  const { s, f, day } = p
  const list = chronicle(f)
  const periods = chapters(f, s)
  const [filter, setFilter] = useState('All')
  const [query, setQuery] = useState('')
  const [key, choose] = useState(day ? 't' + day : '')
  const names = new Map(everyone(p.ui.c).map((v) => [v.id, v.name]))
  const shown = list.filter((m) => {
    if (filter !== 'All' && filter !== m.kind) return false
    const t = m.t
    const corpus = [
      m.title,
      m.kind,
      date(m.day),
      m.e?.detail,
      t?.number,
      t?.status,
      t?.outcome,
      t ? places[t.map] : '',
      t?.notes.join(' '),
      t?.peers.map((v) => names.get(v)).join(' '),
    ].join(' ')
    return corpus.toLowerCase().includes(query.toLowerCase().trim())
  })
  const current = shown.find((m) => m.key === key) ?? shown[0]
  const at = current?.t ? f.tours.indexOf(current.t) : -1
  const earlier = f.tours[at - 1],
    later = f.tours[at + 1]
  const pick = (key: string) => {
    setFilter('All')
    setQuery('')
    choose(key)
  }
  const selected = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    selected.current?.scrollIntoView({ block: 'nearest' })
  }, [current?.key])
  return (
    <div className="careerPane">
      <section className="careerIndex">
        <div className="searchLine">
          <label>
            <Search size={14} />
            <input
              aria-label="Search service record"
              placeholder="Name, place, operation"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                choose('')
              }}
            />
          </label>
          <select
            aria-label="Filter service record"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              choose('')
            }}
          >
            {[
              'All',
              'Deployment',
              'Decoration',
              'Promotion',
              'Training',
              'Medical',
              'Character',
              'Relationship',
              'Contract',
              'Service',
            ].map((k) => (
              <option key={k} value={k}>
                {k === 'All' ? 'All events' : k}
              </option>
            ))}
          </select>
        </div>
        <div className="fileCount">
          {shown.length} entries · Newest first{' '}
          <button className="fileLink" onClick={() => downloadBook(p.ui.c, s)}>
            Download record ↓
          </button>
        </div>
        <div className="timeList">
          {shown.map((m) => (
            <button
              ref={current === m ? selected : undefined}
              key={m.key}
              onClick={() => choose(m.key)}
              aria-pressed={current === m}
            >
              <time>{date(m.day)}</time>
              <span>
                {m.t ? (m.t.number ? '#' + String(m.t.number).padStart(3, '0') : 'Op') : m.kind}
              </span>
              <b>{m.title}</b>
              {m.t ? <strong>{m.t.grade.toFixed(1)}</strong> : <ChevronRight size={14} />}
            </button>
          ))}
          {!shown.length && <p>{list.length ? 'No matching entries.' : 'Awaiting first contract.'}</p>}
        </div>
      </section>
      <section className="fileStory" key={current?.key}>
        <h3>
          Service history<span>{idCode(s)}</span>
        </h3>
        <p>{historyText(s, f)}</p>
        {f.tours.length < s.ops && (
          <p className="fileNote">
            Details survive for {f.tours.length} of {s.ops} deployments in the previous save.
          </p>
        )}
        <div className="ribbonRow">
          {f.ribbons.map((m) => (
            <button key={m} title={m} onClick={() => pick(list.find((v) => v.e?.title === m)!.key)}>
              <Ribbon medal={m} />
            </button>
          ))}
        </div>
        {periods.length > 0 && (
          <details className="storyChapters">
            <summary>
              Read in order · {periods.length} {periods.length === 1 ? 'chapter' : 'chapters'}
            </summary>
            {periods.map((part) => (
              <div key={part.day}>
                <button className="fileLink" onClick={() => pick('t' + part.day)}>
                  {part.title} ↗
                </button>
                <p>{part.text}</p>
              </div>
            ))}
          </details>
        )}
        {current?.t && (
          <>
            <Operation t={current.t} p={p} />
            {(earlier || later) && (
              <div className="fileCount">
                {earlier && (
                  <button className="fileLink" onClick={() => pick('t' + earlier.day)}>
                    ‹ Earlier · {earlier.name}
                  </button>
                )}
                {later && (
                  <button className="fileLink" onClick={() => pick('t' + later.day)}>
                    Later · {later.name} ›
                  </button>
                )}
              </div>
            )}
          </>
        )}
        {current?.e && (
          <>
            <div className="eventBy">
              {date(current.day)} / {current.kind}
            </div>
            <h2>{current.title}</h2>
            <p>{current.e.detail}</p>
            {f.tours.some((t) => t.day === current.day) && (
              <button className="fileLink" onClick={() => pick('t' + current.day)}>
                Read the deployment entry <ChevronRight size={14} />
              </button>
            )}
          </>
        )}
      </section>
    </div>
  )
}
function Statistics({ s, f, open }: Props) {
  const tours = f.tours,
    ops = tours.length
  const wins = tours.filter((t) => t.outcome === 'Secured').length
  const field = tours.flatMap((t) => (t.field ? [t.field] : []))
  const count = (k: keyof NonNullable<Tour['field']>) => field.reduce((a, t) => a + t[k], 0)
  const shots = tours.reduce((n, t) => n + t.shots, 0),
    hits = tours.reduce((n, t) => n + t.hits, 0)
  const [hover, mark] = useState<Tour>()
  const latest = tours.slice(-50),
    target = hover ?? latest.at(-1)
  return (
    <div className="fileStats">
      <h3>
        Field ratings<span>Last {latest.length} / 50 · Select a bar to open the entry</span>
      </h3>
      {target ? (
        <>
          <div className="formChart">
            {latest.map((t) => (
              <button
                key={t.day}
                className={t === target ? 'selected' : ''}
                onFocus={() => mark(t)}
                onMouseEnter={() => mark(t)}
                onClick={() => open('Career', t.day)}
                aria-label={t.name + ' · ' + date(t.day) + ' · ' + t.grade.toFixed(1)}
              >
                <span style={{ height: t.grade * 10 + '%' }} />
              </button>
            ))}
          </div>
          <div className="fileCount">
            <span>
              {date(target.day)} / {target.name} · {target.outcome}
            </span>
            <b>{target.grade.toFixed(1)} / 10</b>
          </div>
        </>
      ) : (
        <p>Ratings appear after the first deployment.</p>
      )}
      <div className="fileNumbers">
        <Stat name="Career kills" value={s.kills} />
        <Stat name="Wins" value={wins + ' / ' + ops} />
        <Stat name="Led" value={tours.filter((t) => t.led).length} />
        <Stat name="Shots" value={shots} />
        <Stat name="Hits" value={hits} />
        <Stat name="Accuracy" value={pct(hits, shots)} />
        <Stat name="Best" value={ops ? Math.max(...tours.map((t) => t.grade)).toFixed(1) : '—'} />
      </div>
      <div className="fileColumns">
        <section>
          <h3>
            Weapon record<span>{ops} reports</span>
          </h3>
          <table>
            <thead>
              <tr>
                <th>Weapon</th>
                <th>Ops</th>
                <th>Hits</th>
                <th>Rate</th>
                <th>Kills</th>
                <th>Avg</th>
              </tr>
            </thead>
            <tbody>
              {weapons.map((gun, id) => {
                const list = tours.filter((t) => t.gun === id)
                const hits = list.reduce((a, v) => a + v.hits, 0)
                return (
                  <tr key={gun.name}>
                    <td>{gun.name}</td>
                    <td>{list.length}</td>
                    <td>{hits}</td>
                    <td>
                      {pct(
                        hits,
                        list.reduce((a, v) => a + v.shots, 0),
                      )}
                    </td>
                    <td>{list.reduce((a, v) => a + v.kills, 0)}</td>
                    <td>{avg(list)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
        <section>
          <h3>
            Field contributions<span>{field.length} detailed logs</span>
          </h3>
          <div className="metricList">
            {Object.entries({
              Treatments: count('aid'),
              Evacuations: count('evacs'),
              'Support exchanges': count('support'),
              'Objective time': count('hold') + 's',
              Distance: count('metres') + ' m',
              Wounds: count('wounds'),
              'Weapon stoppages': count('jams'),
              Breakdowns: count('breaks'),
            }).map(([k, n]) => (
              <div key={k}>
                {k}
                <b>{n}</b>
              </div>
            ))}
          </div>
        </section>
      </div>
      {ops !== s.ops && (
        <small>
          Career kills include earlier service. Other figures cover the reports retained in this file.
        </small>
      )}
    </div>
  )
}
function Relations({ s, f, ui }: Props) {
  const peers = everyone(ui.c)
    .filter((v) => v.id !== s.id)
    .map((v) => {
      const ops = f.tours.filter((t) => t.peers.includes(v.id))
      const tension = s.history?.resentment[v.id] ?? 0
      const trust = Math.max(0, (s.bonds?.[v.id] ?? 0) - tension)
      return { v, ops, tension, trust }
    })
    .filter(
      (p) =>
        p.ops.length ||
        p.tension ||
        p.trust ||
        f.events.some((e) => e.kind === 'Relationship' && e.title.includes(p.v.name)),
    )
    .sort((a, b) => b.ops.length - a.ops.length || b.trust - a.trust)
  return (
    <div className="fileColumns relations">
      <section>
        <h3>
          Shared service<span>{peers.length} records</span>
        </h3>
        {peers.map(({ v, ops, tension, trust }) => {
          const who = group(ui, v)
          return (
            <button className="friend" key={v.id} onClick={() => ui.profile(v.id)}>
              <Avatar s={v} />
              <div>
                <b>{v.name}</b>
                <small>
                  {who !== 'Serving'
                    ? who
                    : tension >= 25
                      ? 'Rival'
                      : trust >= 50
                        ? 'Close friend'
                        : 'Teammate'}{' '}
                  · {ops.length} shared ops
                </small>
              </div>
              <span>
                {who === 'Serving' ? 'Trust ' + trust + '%' : ops.length ? ops.at(-1)?.name : ''}
                {tension > 0 && <small>Tension {tension}%</small>}
              </span>
              <ChevronRight size={15} />
            </button>
          )
        })}
        {!peers.length && <p>No shared service yet.</p>}
      </section>
      <section>
        <h3>Personal history</h3>
        <p>
          Friends strengthen each other under pressure. Broken promises and friendly fire can erode
          trust. Rescues can repair it.
        </p>
        {f.events
          .filter((e) => e.kind === 'Relationship' || e.kind === 'Character')
          .reverse()
          .map((e, i) => (
            <div key={i} className="fileItem">
              <time>{date(e.day)}</time>
              <b>{e.title}</b>
              <small>{e.detail}</small>
            </div>
          ))}
        {s.id < 2 && (
          <div className="fileItem">
            <time>{date(1)}</time>
            <b>Founding partners</b>
            <small>Voss and Hayes arrived in Vardania as close friends.</small>
          </div>
        )}
      </section>
    </div>
  )
}
function Medical({ s, f, ui, active }: Props) {
  const h = s.history
  return (
    <div className="fileColumns">
      <section>
        <h3>
          Medical register<span>{f.scars.length} permanent records</span>
        </h3>
        <p>
          {s.days
            ? s.injury + ' · ' + s.days + ' days of medical leave'
            : s.recovery?.length
              ? 'Cleared for light duty.'
              : active
                ? 'No current medical restrictions.'
                : s.injury || group(ui, s)}
        </p>
        {s.recovery?.map((w, i) => (
          <p className="fileNote" key={i}>
            {w.name} · {w.days} rest days to full recovery
          </p>
        ))}
        {f.events
          .filter((e) => e.kind === 'Medical')
          .reverse()
          .map((e, i) => (
            <div className="fileItem" key={i}>
              <time>{date(e.day)}</time>
              <b>{e.title}</b>
              <small>{e.detail}</small>
            </div>
          ))}
      </section>
      <section>
        <h3>
          Wellbeing<span>{personality(s)}</span>
        </h3>
        <div className="fileNumbers">
          <Stat name="Trauma" value={(h?.trauma ?? 0) + '%'} />
          <Stat name="Survivor’s guilt" value={(h?.guilt ?? 0) + '%'} />
          <Stat name="Exposures" value={h?.exposures ?? 0} />
        </div>
        {h?.ptsd && <p className="fileNote">PTSD symptoms · Sudden fire can interrupt aim.</p>}
        {h?.lastLoss && <p>Last witnessed loss · {h.lastLoss}</p>}
        {h?.shift && (
          <p>
            {h.shift.from} → {personality(s)} · {h.shift.reason} on {date(h.shift.day)}
          </p>
        )}
        {active && (
          <>
            <p>
              Rest eases trauma and guilt. Counselling can also address resentment. Scars remain after
              medical leave.
            </p>
            <button
              className="fileButton"
              disabled={
                !h ||
                (!h.trauma && !h.guilt && !Object.keys(h.resentment).length) ||
                ui.c.funds < counsellingCost ||
                h.counselledDay === ui.c.day
              }
              onClick={() => ui.change((d) => counsel(d, s.id))}
            >
              {h?.counselledDay === ui.c.day
                ? 'Counselled today'
                : 'Counselling · ' + cash(counsellingCost)}
            </button>
          </>
        )}
        {f.events
          .filter((e) => e.kind === 'Character')
          .reverse()
          .map((e, i) => (
            <div key={i} className="fileItem">
              <time>{date(e.day)}</time>
              <b>{e.title}</b>
              <small>{e.detail}</small>
            </div>
          ))}
      </section>
    </div>
  )
}
function Development({ s, f, ui, active }: Props) {
  const next = ranks[f.grade + 1]
  const reason = promotion(s, f)
  return (
    <div className="fileColumns development">
      <section>
        <h3>
          Qualification board<span>{f.qualifications.length} earned</span>
        </h3>
        <p>
          Choose a specialty to focus on its weaker skill. Earn a certificate with three deployments and
          both grades at 14 or higher. Assessment follows training or deployment.
        </p>
        {specialties.map((path) => {
          const [a, b] = paths[path]
          return (
            <button
              key={path}
              aria-pressed={f.track === path}
              disabled={!active}
              onClick={() => ui.change((d) => trainAs(d, s.id, path as Specialty))}
            >
              <b>{path}</b>
              <span>
                {labelOf(a)} {rating(s, a)} · {labelOf(b)} {rating(s, b)}
              </span>
              <strong>
                {f.qualifications.includes(path) ? '★' : f.track === path ? 'In study' : '›'}
              </strong>
            </button>
          )
        })}
        <small>
          Graduation adds a skill point where possible. A qualified engineer can earn a site inspection
          fee at a depot or damaged site after a win.
        </small>
      </section>
      <section>
        <h3>
          Company rank<span>{ranks[f.grade]}</span>
        </h3>
        <div className="rankPath">
          {ranks.map((r, i) => (
            <div
              key={r}
              className={f.grade >= i ? 'earned' : ''}
              title={r + ' · ' + thresholds[i] + ' deployments'}
            >
              <ChevronUp size={18} />
              {thresholds[i]}
            </div>
          ))}
        </div>
        {next && (
          <p>
            Next rank · {next} / {thresholds[f.grade + 1]} deployments
          </p>
        )}
        {active && next && (
          <button
            className="fileButton"
            disabled={!!reason}
            onClick={() => ui.change((d) => promote(d, s.id))}
          >
            {reason || 'Promote to ' + next}
          </button>
        )}
        <p>Promotion improves morale and opens a pay review. Field command is a separate appointment.</p>
        <h3>
          Individual training<span>{s.training ? 'Enrolled' : 'Off duty'}</span>
        </h3>
        {active ? (
          <Focus s={s} ui={ui} />
        ) : (
          <p>
            {labelOf(s.focus)} · {s.progress}% progress
          </p>
        )}
        {active && (
          <small>
            Each skill retains its progress. Paid training runs on healthy rest days and slows fitness
            recovery.
          </small>
        )}
      </section>
    </div>
  )
}
function Contract({ s, f, ui, active, candidate }: Props) {
  const c = ui.c,
    terms = f.contract
  const due = candidate || s.ops >= terms.due
  const locked = candidate && !available(c).includes(s)
  const wanted = asking(s, f, candidate)
  const [amount, setAmount] = useState(String(wanted))
  const disabled = !due || terms.until > c.day || locked
  const valid =
    Number.isInteger(+amount) &&
    +amount % 5 === 0 &&
    +amount >= (candidate ? 5 : s.pay) &&
    +amount <= wanted + 25
  const daily = payroll(c) + (candidate ? 0 : -s.pay) + Number(amount)
  return (
    <div className="fileColumns contractFile">
      <section>
        <h3>
          {candidate ? 'Proposed terms' : active ? 'Pay review' : 'Final terms'}
          <span>{idCode(s)}</span>
        </h3>
        <div className="fileNumbers">
          <Stat name="Daily pay" value={cash(s.pay)} />
          <Stat name="Signing fee" value={cash(s.id < 2 ? 0 : s.fee)} />
          {(candidate || active) && <Stat name="Company funds" value={cash(c.funds)} />}
        </div>
        {(active || candidate) && (
          <>
            {terms.message && (
              <p role="status" className="fileNote">
                {terms.message}
              </p>
            )}
            {locked ? (
              <p>Reach company rank 2 to negotiate.</p>
            ) : terms.until > c.day ? (
              <p>Terms locked through {date(terms.until - 1)}.</p>
            ) : !due ? (
              <p>
                Next review at {terms.due} deployments or after promotion. {terms.due - s.ops}{' '}
                deployments remaining.
              </p>
            ) : (
              <>
                <p>
                  {last(s)} requests <b>{cash(wanted)} per day</b>.{' '}
                  {terms.counter ? 'This is the final round.' : 'You may make a lower offer.'}
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (valid) ui.change((d) => negotiate(d, s.id, +amount))
                  }}
                >
                  <label htmlFor="newWage">Daily offer ($)</label>
                  <input
                    type="number"
                    id="newWage"
                    min={candidate ? 5 : s.pay}
                    step="5"
                    max={wanted + 25}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                  <button className="fileButton" disabled={!valid || disabled}>
                    Submit offer
                  </button>
                </form>
                {valid ? (
                  <p>New daily payroll · {cash(daily)} including training.</p>
                ) : (
                  <p>
                    Offer {cash(candidate ? 5 : s.pay)} to {cash(wanted + 25)} in $5 increments.
                  </p>
                )}
                {terms.counter != null && (
                  <button
                    className="fileLink"
                    onClick={() => ui.change((d) => negotiate(d, s.id, wanted))}
                  >
                    Accept counteroffer · {cash(wanted)} / day
                  </button>
                )}
              </>
            )}
            {candidate && (
              <button
                className="fileButton"
                disabled={locked || suspended(f, c.day) || c.funds < s.fee || strength(c) >= maxTeam}
                onClick={() => ui.change((d) => hire(d, s.id))}
              >
                {suspended(f, c.day)
                  ? 'Talks suspended'
                  : strength(c) >= maxTeam
                    ? 'Roster full'
                    : c.funds < s.fee
                      ? 'Insufficient funds'
                      : 'Sign operator · ' + cash(s.fee)}
              </button>
            )}
            <p>
              Two refusals suspend talks for three days. An overdue review costs morale at weekly checks.
              Signing costs are fixed.
            </p>
          </>
        )}
      </section>
      <section>
        <h3>Terms and appointments</h3>
        <p>{recommend(c, s)}</p>
        {f.events
          .filter(
            (e) =>
              e.kind === 'Contract' ||
              e.kind === 'Promotion' ||
              e.title === 'Signed with Blackridge' ||
              e.title === 'Founded Blackridge',
          )
          .reverse()
          .map((e, i) => (
            <div className="fileItem" key={i}>
              <time>{date(e.day)}</time>
              <b>{e.title}</b>
              <small>{e.detail}</small>
            </div>
          ))}
      </section>
    </div>
  )
}
export function Dossier({
  ui,
  s,
  close,
  play,
  bookmark,
}: {
  ui: UI
  s: Soldier
  close: () => void
  play: (t: Playback) => void
  bookmark?: Bookmark
}) {
  const c = ui.c,
    f = c.files[s.id]
  const [tab, view] = useState<Section>(bookmark ? 'Field tapes' : 'Profile')
  const [day, jump] = useState<number | undefined>(bookmark?.day)
  const tapes = tapesFor(c, s.id)
  const ref = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const pool = everyone(c)
  const shift = (by: number) => ui.profile(pool[(pool.indexOf(s) + by + pool.length) % pool.length].id)
  const open = (name: Section, when?: number) => {
    view(name)
    jump(when)
    if (body.current) body.current.scrollTop = 0
  }
  const p = {
    ui,
    s,
    f,
    active: c.team.includes(s) && !bankrupt(c),
    candidate: c.pool.includes(s) && !bankrupt(c),
    open,
  }
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      role="dialog"
      ref={ref}
      className="dossier"
      aria-label="Personnel file"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if ((e.target as HTMLElement).matches('input,select,textarea')) return
        if (e.key === '[' || e.key === ']') {
          e.preventDefault()
          shift(e.key === '[' ? -1 : 1)
        }
      }}
    >
      <div className="fileShell">
        <div className="fileTop">
          <span>Blackridge / Personnel file</span>
          <b>{idCode(s)}</b>
          <button aria-label="Previous operator" onClick={() => shift(-1)}>
            <ChevronLeft size={16} />[
          </button>
          <button aria-label="Next operator" onClick={() => shift(1)}>
            ]<ChevronRight size={16} />
          </button>
          <button aria-label="Close" onClick={close}>
            Esc <X size={16} />
          </button>
        </div>
        <Identity {...p} />
        <nav className="fileNav" aria-label="Personnel file sections">
          {sections.map((name) => (
            <button key={name} aria-pressed={tab === name} onClick={() => open(name)}>
              {name}
              {name === 'Field tapes' && !!tapes.length && (
                <span className="tapeCount"> {tapes.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="fileBody" ref={body}>
          {tab === 'Profile' ? (
            <Overview {...p} />
          ) : tab === 'Career' ? (
            <Career {...p} day={day} />
          ) : tab === 'Field tapes' ? (
            <FieldTapes
              tapes={tapes}
              day={day}
              bookmark={bookmark}
              jump={jump}
              play={play}
              total={f.tours.length}
            />
          ) : tab === 'Statistics' ? (
            <Statistics {...p} />
          ) : tab === 'Relationships' ? (
            <Relations {...p} />
          ) : tab === 'Medical' ? (
            <Medical {...p} />
          ) : tab === 'Development' ? (
            <Development {...p} />
          ) : (
            <Contract {...p} />
          )}
        </div>
      </div>
    </dialog>
  )
}
