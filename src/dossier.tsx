import { ties, together as inClique } from './loyalties'
import { Journal } from './journal'
import { personalVoice } from './personalVoices'
import { fieldLetter } from './fieldLetters'
import { clients } from './factions'
import { openCase, reply, bunks } from './management'
import { OutlookFile } from './outlookFile'
import { hasBurden } from './aftercare'
import { FieldTapes } from './fieldTapes'
import { tapesFor, type Playback, type Bookmark } from './tapes'
import { SchoolSummary } from './fieldSchool'
import { timecode } from './model'
import { perspective, together } from './companyLife'
import { PairRoutine, Transcript } from './offDuty'
import { AfterAction, MemoryCard } from './afterAction'
import { canReview } from './debrief'
import { answer } from './conversations'
import {
  affinity,
  dimensions,
  disposition,
  dispositionText,
  qualities,
  promiseSummary,
  reputation,
  signed,
} from './social'
import {
  compatibility,
  describeImpression,
  facetLabels,
  facets,
  distressManner,
  identityOf,
  identityText,
  innerLife,
  needNote,
  sharedHabit,
  sharedTaste,
  sharedValue,
  valueText,
} from './identity'
import { ambition, assignPair, coaching, lessons } from './growth'
import { chapters, downloadBook } from './serviceBook'
import { useState, useRef, useEffect, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, X, Star, ChevronUp, Search, ArrowUpRight } from 'lucide-react'
import { SoldierName } from './soldierName'
import { Inspection } from './inspection'
import { Avatar, Focus, type UI } from './ui'
import {
  available,
  bankrupt,
  counsel,
  counsellingCost,
  hire,
  payroll,
  renameSoldier,
  strength,
} from './campaign'
import { cash, clock, date, last, places, role, weapons, type Soldier } from './model'
import { campaignHealth, fieldCareLabel, recoveryCareLabel } from './wounds'
import { lastingNote } from './lasting'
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
  designateElite,
  eliteRequirement,
  eliteCoaching,
  eliteTours,
  nominate,
  everyone,
  hasRelationship,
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
  { name: 'Profile', pages: ['Profile', 'Kit', 'Development'] },
  { name: 'Character', pages: ['Personality', 'Relationships', 'Outlook', 'Journal'] },
  { name: 'Service', pages: ['Career', 'Debrief', 'Field tapes', 'Statistics'] },
  { name: 'Medical', pages: ['Medical'] },
  { name: 'Contract', pages: ['Contract'] },
] as const
type Section = (typeof sections)[number]['pages'][number]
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
const idCode = (s: Soldier) => 'HQ–' + String(s.id + 1).padStart(4, '0')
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
    : c.deserted?.includes(s)
      ? 'Deserted'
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
    ? s.strike != null
      ? 'Refusing duty'
      : s.stoodDown
        ? 'Stood down · ' + s.stoodDown + 'd'
        : s.restDay
          ? 'Protected rest'
          : s.days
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
        <div className="fileRank">
          {candidate ? 'Applicant' : ranks[f.grade]} <span>/</span>{' '}
          {f.elite ? '★ Elite ' + f.elite : active ? role(s, ui.c.leader) : biography(s).specialty}
        </div>
        <SoldierName
          heading="h1"
          name={s.name}
          onRename={(name) => ui.change((c) => renameSoldier(c, s.id, name))}
        />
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
        {s.ops > 0 && (
          <button onClick={() => open('Career')}>
            <Stat name={s.ops === 1 ? 'Deployment' : 'Deployments'} value={s.ops} />
          </button>
        )}
        {!empty && (
          <button onClick={() => open('Statistics')}>
            <Stat name="Avg rating" value={avg(f.tours)} />
          </button>
        )}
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
  const [selection, select] = useState<Attribute>()
  const [all, showAll] = useState(false)
  const bg = biography(s)
  const letters = f.events.filter((e) => e.title.startsWith('Field letter · '))
  const capped = rating(s, s.focus) >= trainingLimit(f, s.focus)
  return (
    <div className="fileIntro">
      <div className="fileColumns">
        <section>
          <h3>
            Prior service<span>{f.serviceYears} years</span>
          </h3>
          <b>{bg.posting}</b>
          <p>{bg.bio}</p>
          <p className="gold">“{personalVoice(s).war}”</p>
          <button className="fileLink" onClick={() => open('Journal')}>
            Personal journal ↗
          </button>
          {letters.length > 0 && (
            <details className="fieldNotes">
              <summary>Field letters · {letters.length}</summary>
              {letters.map((letter) => (
                <p key={letter.day}>
                  <b>{date(letter.day)}</b> · “{letter.detail}”
                </p>
              ))}
            </details>
          )}
          {!candidate && (
            <button className="fileLink" onClick={() => open('Development')}>
              {f.elite
                ? '★ Elite ' + f.elite
                : 'Elite path · ' + (eliteRequirement(s, f) || 'Select specialty')}{' '}
              ↗
            </button>
          )}
          {!candidate && (
            <button className="fileLink" onClick={() => open('Relationships')}>
              Relationships ↗
            </button>
          )}
        </section>
        <section>
          <h3>
            Staff assessment<span>{f.track}</span>
          </h3>
          <p>{recommend(ui.c, s)}</p>
          {!!s.outlook?.strain && (
            <button className="fileLink" onClick={() => open('Outlook')}>
              Strain {s.outlook.strain} ↗
            </button>
          )}
          {f.request && (
            <button className="fileLink" onClick={() => open('Personality')}>
              {f.request.promised ? 'Promise due' : 'Wants a word'} · {date(f.request.deadline)} ↗
            </button>
          )}
          {active && canReview(s, f) && (
            <button className="fileLink" onClick={() => open('Debrief')}>
              Feedback available ↗
            </button>
          )}
          <div className="ribbonRow">
            {f.ribbons.map((m) => (
              <Ribbon key={m} medal={m} />
            ))}
            {!!f.ribbons.length && (
              <button className="fileLink" onClick={() => open('Career')}>
                Citations <ChevronRight size={14} />
              </button>
            )}
          </div>
        </section>
      </div>
      <div className="skillHeader">
        <h3>{all ? 'Skills' : 'Strengths'}</h3>
        <button
          className="fileLink"
          aria-expanded={all}
          onClick={() => {
            showAll(!all)
            select(undefined)
          }}
        >
          {all ? 'Show strengths' : 'All skills'}{' '}
          {all ? <ChevronUp size={16} /> : <ChevronRight size={16} />}
        </button>
      </div>
      <section className="matrix">
        {Object.entries(disciplines).map(([group, keys]) => (
          <div className="skillColumn" key={group}>
            <h3>
              {group}
              <span>/ 20</span>
            </h3>
            {(all ? keys : [...keys].sort((a, b) => rating(s, b) - rating(s, a)).slice(0, 3)).map(
              (k) => {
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
              },
            )}
          </div>
        ))}
      </section>
      {selection && (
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
      )}
      <div className="fileActions">
        {active ? (
          <>
            <button
              onClick={() => ui.change((d) => nominate(d, s.id, 'medic'))}
              aria-pressed={!!s.medic}
            >
              {s.medic ? 'Stand down as medic' : 'Assign as medic'}
            </button>
            <button
              onClick={() => ui.change((d) => nominate(d, s.id, 'demolition'))}
              aria-pressed={!!s.demolition}
            >
              {s.demolition ? 'Stand down from demolition' : 'Assign demolition'}
            </button>
            {s.id !== ui.c.leader && (
              <button onClick={() => ui.change((d) => nominate(d, s.id))}>Appoint squad leader</button>
            )}
            <button onClick={() => ui.armory(s.id)}>
              Armory · {s.guns.length ? weapons[s.gun].name : 'Unarmed'}
            </button>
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
function Operation({ t, p, visit }: { t: Tour; p: Props; visit: (day: number) => void }) {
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
        {places[t.map]} · {clients[t.client]} · {t.outcome}
      </p>
      <div className="fileNumbers">
        <Stat name="Rating" value={t.grade.toFixed(1)} />
        {t.shots > 0 && <Stat name="Hits / shots" value={t.hits + ' / ' + t.shots} />}
        {t.kills > 0 && <Stat name="Kills" value={t.kills} />}
        {!!field?.aid && <Stat name="Treated" value={field.aid} />}
        {!!field?.evacs && <Stat name="Evacuated" value={field.evacs} />}
      </div>
      <p>
        {last(s)} {t.led ? 'led the detail' : 'deployed'} with{' '}
        {/^[AMO]/.test(weapons[t.gun].name) ? 'an' : 'a'} {weapons[t.gun].name}.{' '}
        {t.status === 'Unhurt' ? 'Returned without injury.' : 'Field status · ' + t.status + '.'}
      </p>
      {field && (
        <small>
          {field.seconds}s in battle
          {field.metres > 0 && ' · ' + field.metres + ' m travelled'}
          {field.hold > 0 && ' · ' + field.hold + 's on objective'}
          {field.support > 0 && ' · Support exchanges ' + field.support}
        </small>
      )}
      {!!t.review?.practice.length && <p>Practised · {t.review.practice.join(' / ')}</p>}
      {t.review?.feedback && (
        <p>
          Feedback · {t.review.feedback} {t.review.reply}
        </p>
      )}
      {t.reflection &&
        !!(
          t.reflection.before ||
          t.reflection.after ||
          t.reflection.events.length ||
          t.reflection.notes.length
        ) && (
          <div className="fileNote">
            <b>
              Outlook · Strain {t.reflection.before} → {t.reflection.after}
            </b>
            {t.reflection.events.map((e, i) => (
              <p key={i}>
                {timecode(e.time)} · {e.kind} · {e.detail}
              </p>
            ))}
            {t.reflection.notes.map((n, i) => (
              <p key={i}>{n}</p>
            ))}
          </div>
        )}
      {t.lessons?.map((e, i) => (
        <p className="fileNote" key={'lesson' + i}>
          <b>
            {timecode(e.time)} · {e.kind} · {e.drill}
          </b>
          <br />
          {e.detail}
        </p>
      ))}
      {t.exchanges?.map((e, i) => (
        <p className="fileNote" key={i}>
          <b>
            {clock(e.time)} · {e.kind}
          </b>
          <br />
          {e.text}
          {e.sourceDay != null && e.sourceDay > 0 && (
            <button className="fileLink" onClick={() => visit(e.sourceDay!)}>
              Original incident ↗
            </button>
          )}
        </p>
      ))}
      {t.notes
        .filter((n) => !t.exchanges?.some((e) => e.text === n))
        .map((n, i) => (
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
  const [filter, setFilter] = useState('All')
  const [query, setQuery] = useState('')
  const [key, choose] = useState(day ? 't' + day : '')
  const names = new Map(everyone(p.ui.c).map((v) => [v.id, v.name]))
  const periods = chapters(f, s, names)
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
      t?.review?.practice.join(' '),
      t?.review?.feedback,
      t?.exchanges?.map((e) => e.kind + ' ' + e.text).join(' '),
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
        {list.length > 1 && (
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
        )}
        <div className="fileCount">
          {shown.length === 1 ? '1 entry' : shown.length + ' entries'}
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
        <p>{historyText(s, f, p.ui.c.companyName)}</p>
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
            <Operation t={current.t} p={p} visit={(day) => pick('t' + day)} />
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
  const contributions = [
    ['Treatments', count('aid')],
    ['Evacuations', count('evacs')],
    ['Support exchanges', count('support')],
    ['Objective time', count('hold'), 's'],
    ['Distance', count('metres'), ' m'],
    ['Wounds', count('wounds')],
    ['Weapon stoppages', count('jams')],
    ['Breakdowns', count('breaks')],
  ].filter(([, n]) => n)
  const led = tours.filter((t) => t.led).length
  const shots = tours.reduce((n, t) => n + t.shots, 0),
    hits = tours.reduce((n, t) => n + t.hits, 0)
  const [hover, mark] = useState<Tour>()
  if (!ops) return <p>{s.kills ? s.kills + ' career kills · ' : ''}No deployment reports on file.</p>
  const latest = tours.slice(-50),
    target = hover ?? latest.at(-1)!
  return (
    <div className="fileStats">
      <h3>Field ratings{ops > latest.length && <span>Last {latest.length}</span>}</h3>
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
      <div className="fileNumbers">
        <Stat name="Wins" value={wins + ' / ' + ops} />
        {led > 0 && <Stat name="Led" value={led} />}
        {s.kills > 0 && <Stat name="Career kills" value={s.kills} />}
        {shots > 0 && (
          <>
            <Stat name="Hits / shots" value={hits + ' / ' + shots} />
            <Stat name="Accuracy" value={pct(hits, shots)} />
          </>
        )}
        {ops > 1 && <Stat name="Best" value={Math.max(...tours.map((t) => t.grade)).toFixed(1)} />}
      </div>
      <div className="fileColumns">
        <section>
          <h3>Weapon record</h3>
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
                if (!list.length) return null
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
        {contributions.length > 0 && (
          <section>
            <h3>Field contributions</h3>
            <div className="metricList">
              {contributions.map(([k, n, unit]) => (
                <div key={k}>
                  {k}
                  <b>
                    {n}
                    {unit}
                  </b>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
      {ops !== s.ops && (
        <small>
          Career kills include earlier service. Other figures cover the reports retained in this file.
        </small>
      )}
    </div>
  )
}
function Temperament({ s, f, open, ui, active }: Props) {
  const values = s.character ?? disposition(s)
  const objective = ambition(s, f)
  const recent = f.events.filter((e) => e.kind === 'Character').reverse()
  const partner = everyone(ui.c).find((p) => p.id === s.partner)
  return (
    <div className="fileColumns personalityPage">
      <section>
        {active && s.promiseEffect && (
          <div className="fileGoal">
            <b>{promiseSummary(s.promiseEffect)}</b>
            <p>
              {s.promiseEffect.nerve > 0
                ? 'He trusts your word and can take more pressure in the field.'
                : 'He doubts your word and is more likely to break under pressure.'}
            </p>
          </div>
        )}
        {active && f.request && (
          <div className="fileGoal meeting">
            <strong>
              {f.request.promised ? 'Promise due' : 'Wants a word'} · {date(f.request.deadline)}
            </strong>
            <p>“{f.request.quote}”</p>
            <b>{f.request.terms}</b>
            {f.request.promised ? (
              <small>Affects morale and stress tolerance for two deployments.</small>
            ) : (
              <>
                <small>A promise lasts four days and affects morale for two deployments.</small>
                <div>
                  <button className="fileButton" onClick={() => ui.change((c) => answer(c, s.id, true))}>
                    Make a promise
                  </button>
                  <button className="fileLink" onClick={() => ui.change((c) => answer(c, s.id, false))}>
                    Listen only
                  </button>
                </div>
              </>
            )}
          </div>
        )}
        <h3>
          Behavioural assessment<span>{personality(s)}</span>
        </h3>
        <p>{dispositionText(values)}</p>
        <p>{identityText(identityOf(s, ui.c.seed))}</p>
        {dimensions.map((k) => {
          const n = values[k],
            initial = f.growth?.initial[k] ?? n
          const [low, high, explanation] = qualities[k]
          return (
            <div className="characterScale" key={k} title={explanation}>
              <div>
                <b>{k}</b>
                <span>{low}</span>
                <i>
                  <i style={{ left: n + '%' }} />
                  <em style={{ left: initial + '%' }} />
                </i>
                <span>{high}</span>
                <strong>{n}</strong>
              </div>
              {initial !== n && <small>Change {signed(n - initial)}</small>}
            </div>
          )
        })}
        {dimensions.some((k) => f.growth && f.growth.initial[k] !== values[k]) && (
          <small>Gold marks the initial assessment.</small>
        )}
        <h3>Manner, values and tastes</h3>
        {facets.map((k) => {
          const id = identityOf(s, ui.c.seed)
          const n = id.facets[k]
          const initial = id.initial?.[k] ?? n
          const [low, high, explanation] = facetLabels[k]
          return (
            <div className="characterScale" key={k} title={explanation}>
              <div>
                <b>{k}</b>
                <span>{low}</span>
                <i>
                  <i style={{ left: n + '%' }} />
                  {initial !== n && <em style={{ left: initial + '%' }} />}
                </i>
                <span>{high}</span>
                <strong>{n}</strong>
              </div>
              {initial !== n && <small>Change {signed(n - initial)}</small>}
            </div>
          )
        })}
        {facets.some((k) => {
          const id = identityOf(s, ui.c.seed)
          return (id.initial?.[k] ?? id.facets[k]) !== id.facets[k]
        }) && <small>Gold marks the manner he arrived with.</small>}
        <p className="identityTastes">
          Holds {identityOf(s, ui.c.seed).values.join(' and ').toLowerCase()}. Likes{' '}
          {identityOf(s, ui.c.seed).likes.join(' and ')}.
          {identityOf(s, ui.c.seed).habits
            ? ' Keeps ' + identityOf(s, ui.c.seed).habits!.join(' and ') + '.'
            : ''}{' '}
          Little patience for {identityOf(s, ui.c.seed).dislike}.
        </p>
        <p className="identityTastes">
          {valueText[identityOf(s, ui.c.seed).values[0]]} {valueText[identityOf(s, ui.c.seed).values[1]]}
        </p>
        {needNote(s, ui.c.seed) && <p className="identityTastes">{needNote(s, ui.c.seed)}</p>}
        <p className="identityTastes">{innerLife(s, ui.c.seed)}</p>
        <p className="identityTastes">{distressManner(s, ui.c.seed)}</p>
        <button className="fileLink" onClick={() => open('Relationships')}>
          {partner ? 'Partner · ' + partner.name : 'View relationships'} ↗
        </button>
        {recent.length > 0 && (
          <>
            <h3>How he changed</h3>
            {recent.map((e, i) => (
              <div className="fileItem" key={i}>
                <time>{date(e.day)}</time>
                <b>{e.title}</b>
                <small>{e.detail}</small>
              </div>
            ))}
          </>
        )}
      </section>
      <section>
        <h3>
          Field learning
          <span>
            {lessons.filter((t) => f.growth?.practice[t.kind] === t.count).length} / {lessons.length}{' '}
            learned
          </span>
        </h3>
        {objective ? (
          <div className="fileGoal">
            <strong>Personal goal · {objective.name}</strong>
            <p>
              {objective.action} on {objective.count} separate days.
            </p>
          </div>
        ) : (
          <p>All field lessons completed.</p>
        )}
        {lessons.map((l) => {
          const n = f.growth?.practice[l.kind] ?? 0
          return (
            <div className="lessonRow" key={l.kind}>
              <div>
                <b>{l.name}</b>
                <span>{n === l.count ? '★ Learned' : '+1 ' + labelOf(l.skill)}</span>
              </div>
              <div>
                <small>{l.action}</small>
                <strong>
                  {Array.from({ length: l.count }, (_, i) => (
                    <i key={i} className={i < n ? 'done' : ''} />
                  ))}
                  {n}/{l.count}
                </strong>
              </div>
            </div>
          )
        })}

        <button className="fileLink" onClick={() => open('Development')}>
          View development ↗
        </button>
      </section>
    </div>
  )
}
function Relations({ s, f, ui, active, open, peer }: Props & { peer?: number }) {
  const c = ui.c
  const peers = everyone(c)
    .filter((v) => v.id !== s.id && !c.pool.includes(v))
    .map((v) => {
      const shared = f.tours.filter((t) => t.peers.includes(v.id))
      const memories = shared
        .flatMap((t) => (t.exchanges ?? []).filter((e) => e.peer === v.id).map((e) => ({ t, e })))
        .reverse()
      return {
        v,
        shared,
        memories,
        bond: affinity(s, v.id),
        trust: reputation(s, v.id),
        tension: s.history?.resentment[v.id] ?? 0,
      }
    })
    .filter(
      (p) =>
        (active && c.team.includes(p.v)) ||
        p.v.id === s.partner ||
        p.shared.length ||
        p.bond ||
        p.tension ||
        hasRelationship(f, p.v),
    )
    .sort(
      (a, b) =>
        Number(s.partner === b.v.id) - Number(s.partner === a.v.id) ||
        Number(c.team.includes(b.v)) - Number(c.team.includes(a.v)) ||
        b.shared.length - a.shared.length ||
        b.bond - a.bond,
    )
  const [id, choose] = useState<number | undefined>(peer)
  const focus = peers.find((p) => p.v.id === id) ?? peers[0]
  const v = focus?.v
  const linked = !!v && s.partner === v.id
  const visits = v ? (c.encounters?.filter((e) => together(e, s.id, v.id)) ?? []) : []
  const lessonsGiven = v ? (c.files[v.id]?.growth?.sessions[s.id] ?? 0) : 0
  const lessonsTaken = v ? (f.growth?.sessions[v.id] ?? 0) : 0
  return (
    <div className="fileColumns relations">
      <section>
        <h3>Shared service</h3>
        {peers.map(({ v, shared, bond, trust, tension }) => {
          const status = group(ui, v)
          return (
            <button
              className="friend"
              aria-pressed={v === focus?.v}
              key={v.id}
              onClick={() => choose(v.id)}
            >
              <Avatar s={v} />
              <div>
                <b>{v.name}</b>
                <small>
                  {v.id === s.partner ? 'Partner · ' : ''}
                  {status !== 'Serving'
                    ? status
                    : tension >= 25
                      ? 'Rival'
                      : bond >= 50
                        ? 'Close friend'
                        : shared.length
                          ? 'Teammate'
                          : 'New acquaintance'}
                  {!!shared.length && ' · ' + shared.length + ' ops'}
                </small>
              </div>
              <span>
                Trust {trust}%<small>Bond {bond}%</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )
        })}
        {!peers.length && <p>No shared service yet.</p>}
        {(s.id < 2 || f.events.some((e) => e.kind === 'Relationship')) && <h3>Personal history</h3>}
        {f.events
          .filter((e) => e.kind === 'Relationship')
          .reverse()
          .map((e, i) => (
            <div className="fileItem" key={i}>
              <time>{date(e.day)}</time>
              <b>{e.title}</b>
              <small>{e.detail}</small>
            </div>
          ))}
        {s.id < 2 && (
          <div className="fileItem">
            <time>{date(1)}</time>
            <b>Founding partners</b>
            <small>The founding partners arrived in Drevnik as close friends.</small>
          </div>
        )}
      </section>
      <section>
        {focus && v ? (
          <>
            <h3>
              {v.name}
              <button className="fileLink" onClick={() => ui.profile(v.id)}>
                Open file ↗
              </button>
            </h3>
            {(!active || !c.team.includes(v)) && <p>Last recorded relationship.</p>}
            <div className="trustTable">
              <small>Perspective</small>
              <small>Trust</small>
              <small>Bond</small>
              <small>Tension</small>
              {[
                [s, v],
                [v, s],
              ].map(([a, b]) => (
                <div key={a.id}>
                  <b>
                    {last(a)} → {last(b)}
                  </b>
                  {[reputation(a, b.id), affinity(a, b.id), a.history?.resentment[b.id] ?? 0].map(
                    (val, i) => (
                      <span key={i}>
                        {val}%<i style={{ width: val + '%' }} />
                      </span>
                    ),
                  )}
                </div>
              ))}
            </div>
            {inClique(c, s, v.id) && (
              <p className="gold">Share a clique · More likely to back each other in the field.</p>
            )}
            {(() => {
              const fit = compatibility(s, v, c.seed)
              const taste = sharedTaste(identityOf(s, c.seed), identityOf(v, c.seed))
              const habit = sharedHabit(identityOf(s, c.seed), identityOf(v, c.seed))
              const value = sharedValue(identityOf(s, c.seed), identityOf(v, c.seed))
              return (
                <p className="identityFit">
                  Compatibility {fit > 0 ? '+' : ''}
                  {fit}.{' '}
                  {fit >= 8
                    ? 'They get on easily'
                    : fit <= -6
                      ? 'Their manners sit badly together'
                      : 'They can work in the same room'}
                  {taste ? ' · both like ' + taste : ''}
                  {habit ? ' · both keep ' + habit : ''}
                  {value ? ' · both hold ' + value.toLowerCase() : ''}.
                </p>
              )
            })()}
            {(() => {
              const heard = c.files[s.id]?.life?.impressions?.find((row) => row.peer === v.id)
              if (!heard) return null
              return (
                <p className="identityFit">
                  {heard.via.length > 1 ? 'Heard' : 'Noticed'} ·{' '}
                  {describeImpression(() => last(v), heard)}.
                </p>
              )
            })()}
            {(c.files[s.id]?.life?.keepsakes ?? [])
              .filter((row) => row.peer === v.id)
              .map((row) => (
                <p className="identityFit" key={row.kind}>
                  Kept · {row.detail}
                </p>
              ))}
            {[
              [s, v],
              [v, s],
            ].map(([a, b]) => {
              const r = ties(c, a),
                g = r?.ties[b.id]?.grudge,
                rival = r?.contest?.peer === b.id
              return g || rival ? (
                <button className="fileLink" key={a.id} onClick={() => ui.profile(a.id, 'Journal')}>
                  {last(a)} → {last(b)} · {rival ? 'Rivalry ' : ''}
                  {g ? 'Grudge ' + g.heat + ' · ' + g.cause : ''} ↗
                </button>
              ) : null
            })}
            {((active && c.team.includes(v)) || !!visits.length) && (
              <button className="fileLink messArchive" onClick={() => ui.offDuty(s.id, v.id)}>
                Off duty · {perspective(s, v)} ↗
              </button>
            )}
            {active && c.team.includes(v) && (
              <>
                <div className="pairDecision">
                  <button
                    className="fileButton"
                    onClick={() => ui.change((d) => assignPair(d, s.id, linked ? undefined : v.id))}
                  >
                    {linked ? 'End partnership' : 'Pair with ' + last(v)}
                  </button>
                  <span>
                    {linked
                      ? 'Field partners'
                      : s.partner != null || v.partner != null
                        ? 'Replaces existing pairs'
                        : 'Available'}
                  </span>
                </div>
                {(lessonsTaken > 0 || lessonsGiven > 0) && (
                  <small>
                    Coaching · {last(v)} taught {lessonsTaken} sessions, {last(s)} taught {lessonsGiven}.
                  </small>
                )}
                {linked && (
                  <button className="fileLink" onClick={() => open('Development')}>
                    Set training focus ↗
                  </button>
                )}
              </>
            )}
            {linked && !c.team.includes(v) && active && (
              <button className="fileButton" onClick={() => ui.change((d) => assignPair(d, s.id))}>
                End partnership
              </button>
            )}
            {active && c.team.includes(v) && (
              <>
                <PairRoutine s={s} v={v} />
                <PairRoutine s={v} v={s} />
              </>
            )}
            {visits.length > 0 && <Transcript ui={ui} e={visits.at(-1)!} />}
            {s.recollections
              ?.filter((m) => m.peer === v.id)
              .map((m) => (
                <MemoryCard key={m.kind} ui={ui} m={m} visit={(day) => open('Career', day)} />
              ))}
            {!!focus.memories.length && <h3 className="recentTitle">In the field</h3>}
            {focus.memories.map(({ e, t }, i) => (
              <button key={i} className="fieldMemory" onClick={() => open('Career', t.day)}>
                <span>
                  {date(t.day)} · {t.name} / {clock(e.time)} ↗
                </span>
                <b>{e.kind}</b>
                <small>{e.text}</small>
              </button>
            ))}
          </>
        ) : null}
      </section>
    </div>
  )
}
function Medical({ s, f, ui, active }: Props) {
  const h = s.history
  return (
    <div className="fileColumns">
      <section>
        <h3>Medical register{!!f.scars.length && <span>{f.scars.length} permanent records</span>}</h3>
        <p>
          {s.days
            ? s.injury + ' · ' + s.days + ' days of medical leave'
            : s.recovery?.length
              ? 'Cleared for light duty.'
              : active
                ? 'No current medical restrictions.'
                : s.injury || group(ui, s)}
        </p>
        <p className="fileNote">Health {Math.round(campaignHealth(s))}%</p>
        {lastingNote(s) && <p className="fileNote">{lastingNote(s)}</p>}
        {s.recovery?.map((w, i) => (
          <p className="fileNote" key={i}>
            {w.name}
            {w.kind ? ' · ' + w.kind : ''}
            {recoveryCareLabel(w) ? ' · ' + recoveryCareLabel(w) : ''}
            {w.infection ? ' · infected' : ''}
            {w.aggravated ? ' · aggravated' : ''}
            {' · '}
            {w.need ?? 'Recovery'} · {w.days} days of care remaining
          </p>
        ))}
        {!!f.injuries?.length && <h3>Injury chart</h3>}
        {f.injuries
          ?.slice()
          .reverse()
          .map((w, i) => (
            <div className="fileItem" key={i}>
              <time>{date(w.day)}</time>
              <b>
                {w.name} · {w.kind}
              </b>
              <small>
                {w.operation} · {fieldCareLabel(w.fieldCare, w.splinted, w.late, w.tourniquet)}
                {w.pressure ? ' · pressure dressing' : ''}
                {w.kind === 'fracture' && !w.splinted ? ' · unsplinted' : ''}
                {' · '}
                {w.care === 'healed' ? 'Healed' : w.need + ' · ' + w.days + ' days left'}
                {w.infection ? ' · Infection recorded' : ''}
                {w.aggravated ? ' · Aggravated later' : ''}
              </small>
              {w.course?.map((step, n) => (
                <small key={n}>
                  {date(step.day)} · {step.text}
                </small>
              ))}
            </div>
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
        {h && (h.trauma || h.guilt || h.exposures) ? (
          <div className="fileNumbers">
            <Stat name="Trauma" value={(h?.trauma ?? 0) + '%'} />
            <Stat name="Survivor’s guilt" value={(h?.guilt ?? 0) + '%'} />
            <Stat name="Exposures" value={h?.exposures ?? 0} />
          </div>
        ) : (
          <p>No trauma reported.</p>
        )}
        {h?.ptsd && <p className="fileNote">PTSD symptoms · Sudden fire can interrupt aim.</p>}
        {h?.lastLoss && <p>Last witnessed loss · {h.lastLoss}</p>}
        {h?.shift && (
          <p>
            {h.shift.from} → {personality(s)} · {h.shift.reason} on {date(h.shift.day)}
          </p>
        )}
        {active && (hasBurden(s) || h?.counselledDay === ui.c.day) && (
          <>
            <button
              className="fileButton"
              disabled={!hasBurden(s) || ui.c.funds < counsellingCost || h?.counselledDay === ui.c.day}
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
  const coach = coaching(ui.c, s)
  const next = ranks[f.grade + 1]
  const reason = promotion(s, f)
  const requirement = eliteRequirement(s, f)
  return (
    <div className="fileColumns development">
      <section>
        <SchoolSummary ui={ui} s={s} />
        <h3>
          Qualification board{!!f.qualifications.length && <span>{f.qualifications.length} earned</span>}
        </h3>
        <p>Requires 3 deployments and both skills at 14+.</p>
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

        <h3>
          Elite specialist<span>{requirement || 'Eligible'}</span>
        </h3>
        {f.elite ? (
          <p>
            “{fieldLetter(s, 2)}”<br />+{eliteCoaching} coaching points per lesson as a mentor.
          </p>
        ) : (
          <>
            <p>
              Complete {eliteTours} deployments, make Corporal and qualify in a specialty. Choose once
              for +1 to both skills up to their limits and +{eliteCoaching} coaching points per lesson as
              a mentor.
            </p>
            {active &&
              !requirement &&
              f.qualifications.map((path) => (
                <button
                  key={path}
                  className="fileButton"
                  onClick={() => ui.change((c) => designateElite(c, s.id, path))}
                >
                  Designate elite {path}
                </button>
              ))}
          </>
        )}

        <h3>
          Attribute training<span>{s.training ? 'Enrolled' : 'Inactive'}</span>
        </h3>
        {active ? (
          <Focus s={s} ui={ui} />
        ) : (
          <p>
            {labelOf(s.focus)} · {s.progress}% progress
          </p>
        )}
        {active && coach && (
          <div className="coachNote">
            <b>Coach · {coach.mentor.name}</b>
            <p>
              {coach.reason ||
                '+' +
                  coach.bonus +
                  ' base progress on healthy days together. Both partners must stay at base.'}
            </p>
          </div>
        )}
        {active && <small>Paid training on healthy rest days slows fitness recovery.</small>}
      </section>
    </div>
  )
}
function Contract({ s, f, ui, active, candidate }: Props) {
  const c = ui.c,
    terms = f.contract
  const wire = openCase(c, 'pay', s.id) ?? openCase(c, 'review', s.id)
  const submit = (d: typeof c, amount: number) =>
    wire?.dispatch ? reply(d, wire.dispatch.serial, 'offer', amount) : negotiate(d, s.id, amount)
  const due = candidate || !!wire || s.ops >= terms.due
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
          {candidate && <Stat name="Signing fee" value={cash(s.fee)} />}
          {(candidate || active) && <Stat name="Company funds" value={cash(c.funds)} />}
        </div>
        {active && (
          <button className="secondary" onClick={() => ui.go('HQ')}>
            Service papers · HQ ↗
          </button>
        )}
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
              <p>Next review at {terms.due} deployments or after promotion.</p>
            ) : (
              <>
                <p>
                  {last(s)} requests <b>{cash(wanted)} per day</b>. {terms.counter && 'Final round.'}
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (valid) ui.change((d) => submit(d, +amount))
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
                  <button className="fileLink" onClick={() => ui.change((d) => submit(d, wanted))}>
                    Accept counteroffer · {cash(wanted)} / day
                  </button>
                )}
              </>
            )}
            {candidate && (
              <button
                className="fileButton"
                disabled={locked || suspended(f, c.day) || c.funds < s.fee || strength(c) >= bunks(c)}
                onClick={() => ui.change((d) => hire(d, s.id))}
              >
                {suspended(f, c.day)
                  ? 'Talks suspended'
                  : strength(c) >= bunks(c)
                    ? 'Roster full'
                    : c.funds < s.fee
                      ? 'Insufficient funds'
                      : 'Sign operator · ' + cash(s.fee)}
              </button>
            )}
            {!disabled && (
              <p>
                Two refusals suspend talks for three days.{active && ' Overdue reviews cost morale.'}
              </p>
            )}
          </>
        )}
      </section>
      <section>
        <h3>Terms and appointments</h3>
        {candidate && <p>{recommend(c, s)}</p>}
        {f.events
          .filter(
            (e) =>
              e.kind === 'Contract' ||
              e.kind === 'Promotion' ||
              e.title === 'Signed with the company' ||
              e.title === 'Founded the company',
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
  initial,
  peer,
  play,
  bookmark,
}: {
  peer?: number
  ui: UI
  s: Soldier
  close: () => void
  initial?: 'Debrief' | 'Relationships' | 'Development' | 'Outlook' | 'Journal'
  play: (t: Playback) => void
  bookmark?: Bookmark
}) {
  const c = ui.c,
    f = c.files[s.id]
  const [tab, view] = useState<Section>(bookmark ? 'Field tapes' : (initial ?? 'Profile'))
  const section = sections.find((group) => group.pages.some((page) => page === tab))!
  const [day, jump] = useState<number | undefined>(bookmark?.day)
  const tapes = tapesFor(c, s.id)
  const ref = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const pool = everyone(c)
  const shift = (by: number) =>
    ui.profile(
      pool[(pool.indexOf(s) + by + pool.length) % pool.length].id,
      tab === 'Outlook' || tab === 'Journal' ? tab : undefined,
    )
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
        if (e.key.toLowerCase() === 'b' && p.active && !e.ctrlKey && !e.altKey && !e.metaKey)
          ui.barracks(s.id)
        if (e.key === '[' || e.key === ']') {
          e.preventDefault()
          shift(e.key === '[' ? -1 : 1)
        }
      }}
    >
      <div className="fileShell">
        <div className="fileTop">
          <span>{c.companyName} / Personnel file</span>
          <b>{idCode(s)}</b>
          {p.active && <button onClick={() => ui.barracks(s.id)}>[B] Barracks</button>}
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
          {sections.map((group) => (
            <button
              key={group.name}
              aria-pressed={group === section}
              onClick={() => open(group.pages[0])}
            >
              {group.name}
            </button>
          ))}
          {section.pages.length > 1 && (
            <div className="filePages" role="group" aria-label={section.name}>
              {section.pages.map((name) => (
                <button key={name} aria-pressed={tab === name} onClick={() => open(name)}>
                  {name === 'Profile' ? 'Overview' : name}
                  {name === 'Field tapes' && !!tapes.length && (
                    <span className="tapeCount"> {tapes.length}</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </nav>
        <div className="fileBody" ref={body}>
          {tab === 'Profile' ? (
            <Overview {...p} />
          ) : tab === 'Kit' ? (
            <Inspection operator={s} leader={s.id === c.leader} side={0} />
          ) : tab === 'Journal' ? (
            <Journal {...p} />
          ) : tab === 'Outlook' ? (
            <OutlookFile {...p} />
          ) : tab === 'Personality' ? (
            <Temperament {...p} />
          ) : tab === 'Debrief' ? (
            <AfterAction {...p} />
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
            <Relations {...p} peer={peer} />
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
