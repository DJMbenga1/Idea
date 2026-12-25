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
import { perspective, together } from './companyLife'
import { PairRoutine, Transcript } from './offDuty'
import { MindFile } from './mindFile'
import { Recent } from './recent'
import {
  capital,
  departure,
  entryTitle,
  hasLeft,
  phrases,
  fileSections,
  injuryRows,
  isCarePlan,
  isMilestone,
  isShift,
  plain,
  deathNote,
  runs,
  standing,
  times,
  tourNotes,
  uncharted,
  woundTitle,
  type Page,
  type Standing,
} from './fileNotes'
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
  identityOf,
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
import { cash, clock, date, last, places, role, timecode, weapons, type Soldier } from './model'
import { campaignHealth } from './wounds'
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

type Props = {
  ui: UI
  s: Soldier
  f: File
  active: boolean
  candidate: boolean
  at: Standing
  open: (tab: Page, day?: number) => void
}
const pct = (a: number, b: number) => (b ? Math.round((a * 100) / b) + '%' : '–')
const avg = (t: Tour[]) => (t.length ? (t.reduce((a, v) => a + v.grade, 0) / t.length).toFixed(1) : '–')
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
const labels: Record<Standing, string> = {
  Serving: 'Serving',
  Candidate: 'Candidate',
  Captive: 'Prisoner of war',
  Fallen: 'Killed in action',
  Retired: 'Retired',
  Deserted: 'Deserted',
}
const group = (ui: UI, s: Soldier) => labels[standing(ui.c, s)]
function Events({ rows, limit }: { rows: Entry[]; limit?: number }) {
  return (
    <Recent
      limit={limit}
      rows={runs(rows, (e) => e.day + e.title + e.detail).map(({ row: e, count }, i) => (
        <div className="fileItem" key={i}>
          <time>{date(e.day)}</time>
          <b>
            {entryTitle(e.title)}
            {times(count)}
          </b>
          <small>{capital(e.detail)}</small>
        </div>
      ))}
    />
  )
}
function Identity(p: Props) {
  const { ui, s, f, active, candidate, at, open } = p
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
    : labels[at]
  const left = active || candidate || at === 'Serving' ? undefined : departure(f, at)
  const held = ui.c.captives?.find((v) => v.soldier.id === s.id)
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
      {!candidate && (
        <div className="fileBars">
          <b>{status}</b>
          {active ? (
            [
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
            ))
          ) : held ? (
            <small>
              Held by {held.by} · Returns {date(held.returnDay)}
            </small>
          ) : (
            left && <small>{(left.place ? left.place + ' · ' : '') + date(left.day)}</small>
          )}
          {at === 'Retired' && s.injury && <small>{capital(s.injury)}</small>}
        </div>
      )}
      <div className="fileSummary">
        {s.ops > 0 && (
          <button onClick={() => open('Career')}>
            <Stat name={s.ops === 1 ? 'Deployment' : 'Deployments'} value={s.ops} />
          </button>
        )}
        {!!f.tours.length && (
          <button onClick={() => open('Statistics')}>
            <Stat name="Avg rating" value={avg(f.tours)} />
          </button>
        )}
        {(at === 'Serving' || candidate) && (
          <button onClick={() => open('Contract')}>
            <Stat
              name={active && s.ops >= f.contract.due ? 'Review due' : 'Daily pay'}
              value={cash(s.pay)}
            />
          </button>
        )}
      </div>
    </header>
  )
}
function Citations({ f, open }: Pick<Props, 'f' | 'open'>) {
  if (!f.ribbons.length) return null
  return (
    <div className="ribbonRow">
      {f.ribbons.map((m) => (
        <Ribbon key={m} medal={m} />
      ))}
      <button className="fileLink" onClick={() => open('Career')}>
        Citations <ChevronRight size={14} />
      </button>
    </div>
  )
}
function Overview({ s, f, ui, active, candidate, at, open }: Props) {
  const [selection, select] = useState<Attribute>()
  const [all, showAll] = useState(false)
  const bg = biography(s)
  const letters = f.events.filter((e) => e.title.startsWith('Field letter · '))
  const capped = rating(s, s.focus) >= trainingLimit(f, s.focus)
  // A captive is still on the books. His skills help decide what his release is worth.
  const left = hasLeft(at)
  const final = left && f.tours.at(-1)
  const mail = letters.map((letter) => (
    <p key={letter.day}>
      <b>{date(letter.day)}</b> · “{letter.detail}”
    </p>
  ))
  return (
    <div className="fileIntro" data-closed={left || undefined}>
      <div className="fileColumns">
        <section>
          <h3>
            Prior service<span>{f.serviceYears} years</span>
          </h3>
          <b>{bg.posting}</b>
          <p>{bg.bio}</p>
          <p className="gold">“{personalVoice(s).war}”</p>
          {letters.length > 0 &&
            (left ? (
              <>
                <h3>Field letters</h3>
                {mail}
              </>
            ) : (
              <details className="fieldNotes">
                <summary>Field letters · {letters.length}</summary>
                {mail}
              </details>
            ))}
        </section>
        {at === 'Serving' || at === 'Candidate' ? (
          <section>
            <h3>Staff assessment</h3>
            <p>{recommend(ui.c, s)}</p>
            {(s.outlook?.strain ?? 0) >= 35 && active && (
              <button className="fileLink" onClick={() => open('Outlook')}>
                Strain {s.outlook!.strain} ↗
              </button>
            )}
            {candidate && (
              <button className="fileLink" onClick={() => open('Kit')}>
                Kit · {s.guns.length ? weapons[s.gun].name : 'Unarmed'}
                {s.plates && ' · Ballistic vest'} ↗
              </button>
            )}
            {active && f.request && (
              <button className="fileLink" onClick={() => open('Personality')}>
                {f.request.promised ? 'Promise due' : 'Wants a word'} · {date(f.request.deadline)} ↗
              </button>
            )}
            {active && canReview(s, f) && (
              <button className="fileLink" onClick={() => open('Debrief')}>
                Feedback available ↗
              </button>
            )}
            {active && !f.elite && !eliteRequirement(s, f) && (
              <button className="fileLink" onClick={() => open('Development')}>
                Elite specialty available ↗
              </button>
            )}
            <Citations f={f} open={open} />
          </section>
        ) : (
          <section>
            <h3>Service{f.joined && <span>Joined {date(f.joined)}</span>}</h3>
            <p>{historyText(s, f, ui.c.companyName)}</p>
            {(at === 'Retired' || at === 'Deserted') && <p>{tastes(identityOf(s, ui.c.seed))}</p>}
            <Citations f={f} open={open} />
            {final && (
              <>
                <h3>Last operation</h3>
                <button className="fieldMemory" onClick={() => open('Career', final.day)}>
                  <b>{final.name} ↗</b>
                  <small>
                    {places[final.map]} · {clients[final.client]} · {final.outcome}
                  </small>
                  <small>{duty(final)}</small>
                </button>
              </>
            )}
          </section>
        )}
      </div>
      {!left && (
        <>
          <div className="skillHeader">
            <h3>
              {all ? 'Skills' : 'Strengths'}
              <span>/ 20</span>
            </h3>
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
                <h3>{group}</h3>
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
            </div>
          )}
        </>
      )}
      {active ? (
        <div className="fileActions">
          <button onClick={() => ui.change((d) => nominate(d, s.id, 'medic'))} aria-pressed={!!s.medic}>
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
          {(s.training || capped) && (
            <button onClick={() => open('Development')}>
              Training · {capped ? 'Choose a new focus' : labelOf(s.focus) + ' ' + s.progress + '%'}
            </button>
          )}
        </div>
      ) : (
        candidate && (
          <div className="fileActions">
            <button onClick={() => open('Contract')}>Discuss terms · {cash(s.pay)}/day</button>
          </div>
        )
      )}
    </div>
  )
}
const duty = (t: Tour) =>
  (t.led ? 'Led the detail' : 'Deployed') +
  (/^[AMO]/.test(weapons[t.gun].name) ? ' with an ' : ' with a ') +
  weapons[t.gun].name +
  ' · ' +
  phrases((t.status === 'Killed' && deathNote(t)) || t.status)
type Moment = { day: number; title: string; kind: string; key: string; t?: Tour; e?: Entry }
function chronicle(f: File, killed: boolean) {
  const end = killed ? departure(f, 'Fallen')?.day : undefined
  const list: Moment[] = f.tours.map((t) => ({
    day: t.day,
    title: t.name,
    kind: 'Deployment',
    t,
    key: 't' + t.day,
  }))
  f.events.forEach((e, i) => {
    if (e.day === end && isCarePlan(e)) return
    list.push({ e, day: e.day, title: entryTitle(e.title), kind: e.kind, key: 'e' + i })
  })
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
  const outlook = t.reflection
  const exchanges = runs(t.exchanges ?? [], (e) => e.kind + e.peer)
  const notes = tourNotes(t, t.status === 'Killed').filter((n) => !outlook?.notes.includes(n))
  const account =
    exchanges.length +
    notes.length +
    (outlook ? outlook.events.length + outlook.notes.length : 0) +
    (t.lessons?.length ?? 0)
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
      {(t.shots > 0 || t.kills > 0 || !!field?.aid || !!field?.evacs) && (
        <div className="fileNumbers">
          <Stat name="Rating" value={t.grade.toFixed(1)} />
          {t.shots > 0 && <Stat name="Hits / shots" value={t.hits + ' / ' + t.shots} />}
          {t.kills > 0 && <Stat name="Kills" value={t.kills} />}
          {!!field?.aid && <Stat name="Treated" value={field.aid} />}
          {!!field?.evacs && <Stat name="Evacuated" value={field.evacs} />}
        </div>
      )}
      <p>{duty(t)}</p>
      {t.review?.feedback && (
        <p>
          Feedback · {t.review.feedback} {t.review.reply}
        </p>
      )}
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
      {account > 0 && (
        <details className="fieldNotes">
          <summary>Field account · {account}</summary>
          {outlook && outlook.before !== outlook.after && (
            <p>
              Strain {outlook.before} → {outlook.after}
            </p>
          )}
          {outlook?.events.map((e, i) => (
            <p key={'event' + i}>
              {timecode(e.time)} · {e.kind} · {plain(e.detail)}
            </p>
          ))}
          {exchanges.map(({ row: e, count }, i) => (
            <p key={i}>
              <b>
                {clock(e.time)} · {e.kind}
                {times(count)}
              </b>
              <br />
              {plain(e.text)}
              {e.sourceDay != null && e.sourceDay > 0 && (
                <button className="fileLink" onClick={() => visit(e.sourceDay!)}>
                  Original incident ↗
                </button>
              )}
            </p>
          ))}
          {t.lessons?.map((e, i) => (
            <p key={'lesson' + i}>
              <b>
                {timecode(e.time)} · {e.kind} · {e.drill}
              </b>
              <br />
              {e.detail}
            </p>
          ))}
          {[...(outlook?.notes ?? []), ...notes].map((n, i) => (
            <p key={'note' + i}>{plain(n)}</p>
          ))}
        </details>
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
        <small>Replay expired</small>
      )}
    </>
  )
}
function Career(p: Props & { day?: number }) {
  const { s, f, day, at } = p
  const list = chronicle(f, at === 'Fallen')
  const [filter, setFilter] = useState('Key')
  const [query, setQuery] = useState('')
  const [key, choose] = useState(day ? 't' + day : '')
  const names = new Map(everyone(p.ui.c).map((v) => [v.id, v.name]))
  const periods = chapters(f, s, names)
  const shown = list.filter((m) => {
    if (
      filter === 'Key'
        ? !query.trim() && m.e && !isMilestone(m.e, hasLeft(at))
        : filter !== 'All' && filter !== m.kind
    )
      return false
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
  const place = current?.t ? f.tours.indexOf(current.t) : -1
  const earlier = f.tours[place - 1],
    later = f.tours[place + 1]
  const pick = (key: string) => {
    if (!shown.some((m) => m.key === key)) setFilter('All')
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
                'Key',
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
                  {k === 'Key' ? 'Key events' : k === 'All' ? 'All events' : k}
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
          {!shown.length && <p>No matching entries.</p>}
        </div>
      </section>
      <section className="fileStory" key={current?.key}>
        <h3>Service history</h3>
        {(at === 'Serving' || at === 'Candidate') && <p>{historyText(s, f, p.ui.c.companyName)}</p>}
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
            <p>{capital(current.e.detail)}</p>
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
function Statistics({ s, f, at, open }: Props) {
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
    ['Wounds', hasLeft(at) ? 0 : count('wounds')],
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
        {shots > 0 && <Stat name="Hits / shots" value={hits + ' / ' + shots} />}
        {ops > 1 && <Stat name="Best" value={Math.max(...tours.map((t) => t.grade)).toFixed(1)} />}
      </div>
      <div className="fileColumns">
        {new Set(tours.map((t) => t.gun)).size > 1 && (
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
        )}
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
          Figures cover {ops} of {s.ops} deployments.
        </small>
      )}
    </div>
  )
}
const tastes = (id: ReturnType<typeof identityOf>) =>
  id.values.map((v) => valueText[v]).join(' ') +
  ' Likes ' +
  id.likes.join(' and ') +
  '.' +
  (id.habits ? ' Keeps ' + id.habits.join(' and ') + '.' : '') +
  ' Little patience for ' +
  id.dislike +
  '.'
function Scale({
  name,
  value,
  initial,
  text: [low, high, explanation],
}: {
  name: string
  value: number
  initial: number
  text: readonly [string, string, string]
}) {
  return (
    <div className="characterScale" title={explanation + ' ' + value + ' of 100.'}>
      <b>{name}</b>
      <span>{low}</span>
      <i>
        <i style={{ left: value + '%' }} />
        {initial !== value && <em style={{ left: initial + '%' }} />}
      </i>
      <span>{high}</span>
      {initial !== value && <strong title="Since joining">{signed(value - initial)}</strong>}
    </div>
  )
}
function Temperament({ s, f, ui, active }: Props) {
  const values = s.character ?? disposition(s)
  const objective = ambition(s, f)
  const id = identityOf(s, ui.c.seed)
  const changes = f.events.filter(isShift).reverse()
  const manner = (
    <>
      <h3>Manner and tastes</h3>
      <p>{tastes(id)}</p>
      {facets.map((k) => (
        <Scale
          key={k}
          name={k}
          value={id.facets[k]}
          initial={id.initial?.[k] ?? id.facets[k]}
          text={facetLabels[k]}
        />
      ))}
    </>
  )
  return (
    <div className="fileColumns personalityPage">
      <section>
        {active && s.promiseEffect && (
          <div className="fileGoal">
            <b>{promiseSummary(s.promiseEffect)}</b>
          </div>
        )}
        {active && f.request && (
          <div className="fileGoal meeting">
            <strong>
              {f.request.promised ? 'Promise due' : 'Wants a word'} · {date(f.request.deadline)}
            </strong>
            <p>“{f.request.quote}”</p>
            <b>{f.request.terms}</b>
            {!f.request.promised && (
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
        <h3>Behaviour</h3>
        <p>{dispositionText(values)}</p>
        {dimensions.map((k) => (
          <Scale
            key={k}
            name={k}
            value={values[k]}
            initial={f.growth?.initial[k] ?? values[k]}
            text={qualities[k]}
          />
        ))}
        {active && manner}
      </section>
      <section>
        {active ? (
          <>
            <h3>Field learning</h3>
            {lessons.map((l) => {
              const n = f.growth?.practice[l.kind] ?? 0
              return (
                <div className="lessonRow" key={l.kind} title={l.count + ' separate days'}>
                  <div>
                    <b>{l.name}</b>
                    <span>{n === l.count ? '★ Learned' : '+1 ' + labelOf(l.skill)}</span>
                  </div>
                  <div>
                    <small>
                      {objective === l && <span>Personal goal · </span>}
                      {l.action}
                    </small>
                    <strong role="img" aria-label={n + ' of ' + l.count}>
                      {Array.from({ length: l.count }, (_, i) => (
                        <i key={i} className={i < n ? 'done' : ''} />
                      ))}
                    </strong>
                  </div>
                </div>
              )
            })}
          </>
        ) : (
          manner
        )}
        {changes.length > 0 && (
          <>
            <h3>How he changed</h3>
            <Events rows={changes} />
          </>
        )}
      </section>
    </div>
  )
}
function Relations({ s, f, ui, active, at, open, peer }: Props & { peer?: number }) {
  const c = ui.c
  const living = at === 'Serving' || at === 'Captive'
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
  // Trust, bond and routine describe two men who still serve.
  const gone = hasLeft(at) || (!!v && hasLeft(standing(c, v)))
  const views =
    v && !gone
      ? [
          [s, v],
          [v, s],
        ].map(([a, b]) => ({
          a,
          b,
          values: [reputation(a, b.id), affinity(a, b.id), a.history?.resentment[b.id] ?? 0],
        }))
      : []
  const calm = views.every(({ values }) => !values[2])
  const visits = v ? (c.encounters?.filter((e) => together(e, s.id, v.id)) ?? []) : []
  const lessonsGiven = v ? (c.files[v.id]?.growth?.sessions[s.id] ?? 0) : 0
  const lessonsTaken = v ? (f.growth?.sessions[v.id] ?? 0) : 0
  const history = f.events.filter((e) => e.kind === 'Relationship').reverse()
  if (s.id < 2)
    history.push({
      day: 1,
      kind: 'Relationship',
      title: 'Founding partners',
      detail: 'Arrived as close friends.',
    })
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
                  {!!shared.length && ' · ' + shared.length + (shared.length === 1 ? ' op' : ' ops')}
                </small>
              </div>
              <span>{!hasLeft(at) && !hasLeft(standing(c, v)) && 'Trust ' + trust + '%'}</span>
              <ChevronRight size={15} />
            </button>
          )
        })}
        {!peers.length && <p>No shared service yet.</p>}
        {history.length > 0 && (
          <>
            <h3>Personal history</h3>
            <Events rows={history} />
          </>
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
            {!gone && (
              <div className="trustTable" data-calm={calm || undefined}>
                <small>Perspective</small>
                <small>Trust</small>
                <small>Bond</small>
                {!calm && <small>Tension</small>}
                {views.map(({ a, b, values }) => (
                  <div key={a.id}>
                    <b>
                      {last(a)} → {last(b)}
                    </b>
                    {values.slice(0, calm ? 2 : 3).map((val, i) => (
                      <span key={i}>
                        {val}%<i style={{ width: val + '%' }} />
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            )}
            {(() => {
              const fit = compatibility(s, v, c.seed)
              const one = identityOf(s, c.seed),
                other = identityOf(v, c.seed)
              const likes = [sharedTaste(one, other), sharedHabit(one, other)].filter(Boolean)
              const value = sharedValue(one, other)
              const common = [
                !gone && inClique(c, s, v.id) && 'Share a clique',
                fit >= 8
                  ? gone
                    ? 'They got on easily'
                    : 'They get on easily'
                  : fit <= -6 &&
                    (gone ? 'Their manners sat badly together' : 'Their manners sit badly together'),
                likes.length && (gone ? 'Both liked ' : 'Both like ') + likes.join(' and '),
                value && (gone ? 'Both valued ' : 'Both value ') + value.toLowerCase(),
              ]
                .filter(Boolean)
                .slice(0, 3)
              return common.length ? <p className="identityFit">{common.join(' · ')}</p> : null
            })()}
            {(() => {
              const heard = f.life?.impressions?.find((row) => row.peer === v.id)
              if (!heard || gone) return null
              return (
                <p className="identityFit">
                  {heard.via.length > 1 ? 'Heard' : 'Noticed'} ·{' '}
                  {describeImpression(() => last(v), heard)}.
                </p>
              )
            })()}
            {(() => {
              // What the two share is already on the line above. The newest memory comes first.
              const kept = f.life?.keepsakes?.find(
                (row) => row.peer === v.id && (row.kind === 'Field act' || row.kind === 'Soured taste'),
              )
              return kept ? <p className="identityFit">“{kept.detail}”</p> : null
            })()}
            {[
              [s, v],
              [v, s],
            ].map(([a, b]) => {
              const r = ties(c, a),
                g = r?.ties[b.id]?.grudge,
                rival = !gone && r?.contest?.peer === b.id
              return g || rival ? (
                <button className="fileLink" key={a.id} onClick={() => ui.profile(a.id, 'Journal')}>
                  {last(a)} → {last(b)} · {rival ? 'Rivalry ' : ''}
                  {g ? 'Grudge ' + (gone ? '' : g.heat + ' ') + '· ' + g.cause : ''} ↗
                </button>
              ) : null
            })}
            {((active && c.team.includes(v)) || !!visits.length) && (
              <button className="fileLink messArchive" onClick={() => ui.offDuty(s.id, v.id)}>
                Off duty{active && c.team.includes(v) && ' · ' + perspective(s, v)} ↗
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
                  {!linked && (s.partner != null || v.partner != null) && (
                    <span>Replaces existing pairs</span>
                  )}
                </div>
                {(lessonsTaken > 0 || lessonsGiven > 0) && (
                  <small>
                    Coaching ·{' '}
                    {[
                      lessonsTaken > 0 && last(v) + ' taught ' + lessonsTaken,
                      lessonsGiven > 0 && last(s) + ' taught ' + lessonsGiven,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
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
                {s.links?.[v.id] && <PairRoutine s={s} v={v} />}
                {v.links?.[s.id] && <PairRoutine s={v} v={s} />}
              </>
            )}
            {visits.length > 0 && <Transcript ui={ui} e={visits.at(-1)!} />}
            {s.recollections
              ?.filter((m) => m.peer === v.id)
              .map((m) => (
                <MemoryCard
                  key={m.kind}
                  ui={ui}
                  m={m}
                  past={!living}
                  visit={(day) => open('Career', day)}
                />
              ))}
            {!!focus.memories.length && <h3 className="recentTitle">In the field</h3>}
            <Recent
              rows={runs(focus.memories, ({ e }) => e.kind).map(({ row: { e, t }, count }, i) => (
                <button key={i} className="fieldMemory" onClick={() => open('Career', t.day)}>
                  <span>
                    {date(t.day)} · {t.name} ↗
                  </span>
                  <b>
                    {e.kind}
                    {times(count)}
                  </b>
                  <small>{plain(e.text)}</small>
                </button>
              ))}
            />
          </>
        ) : null}
      </section>
    </div>
  )
}
function Medical({ s, f, ui, active }: Props) {
  const h = s.history
  const { open, healed } = injuryRows(f)
  const legacy = s.recovery?.filter((w) => !open.some((v) => v.name === w.name && v.day === w.day)) ?? []
  const earlier = uncharted(f)
  const health = Math.round(campaignHealth(s))
  const marks = [
    ...new Set(f.scars.map((v) => v.location + (v.penalty ? ' (−1 ' + labelOf(v.penalty) + ')' : ''))),
  ]
  const past = healed.length + earlier.length
  const burdened = !!(h && (h.trauma || h.guilt || h.ptsd || h.lastLoss))
  const counselling = active && (hasBurden(s) || h?.counselledDay === ui.c.day)
  return (
    <div className="fileColumns">
      <section>
        <h3>Medical register{health !== Math.round(s.fitness) && <span>Health {health}%</span>}</h3>
        <p>
          {s.days
            ? capital(s.injury) +
              ' · ' +
              s.days +
              (s.days === 1 ? ' day' : ' days') +
              ' of medical leave'
            : s.recovery?.length
              ? 'Cleared for light duty.'
              : 'Fit for duty.'}
        </p>
        {open.map((w, i) => (
          <div className="fileItem" key={i}>
            <time>{date(w.day)}</time>
            <b>{woundTitle(w)}</b>
            <small>
              {w.need} · {w.days} {w.days === 1 ? 'day' : 'days'} left
            </small>
            {w.course
              ?.slice(1)
              .filter((step) => step.text !== w.need)
              .map((step, n) => (
                <small key={n}>
                  {date(step.day)} · {step.text}
                </small>
              ))}
          </div>
        ))}
        {legacy.map((w, i) => (
          <p className="fileNote" key={i}>
            {capital(w.name)} · {w.need ?? 'Recovery'} · {w.days} {w.days === 1 ? 'day' : 'days'} left
          </p>
        ))}
        {(marks.length > 0 || lastingNote(s)) && (
          <p className="fileNote">
            {[marks.length > 0 && 'Scars · ' + capital(marks.join(', ')), lastingNote(s)]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
        {past > 0 && (
          <details className="fieldNotes">
            <summary>Past injuries · {past}</summary>
            {healed.map((w, i) => (
              <div className="fileItem" key={i}>
                <time>{date(w.day)}</time>
                <b>{woundTitle(w)}</b>
                <small>
                  {w.operation}
                  {w.course?.length ? ' · Healed ' + date(w.course.at(-1)!.day) : ''}
                </small>
              </div>
            ))}
            <Events rows={earlier} limit={earlier.length} />
          </details>
        )}
      </section>
      {(burdened || counselling) && (
        <section>
          <h3>Wellbeing</h3>
          {!!(h?.trauma || h?.guilt) && (
            <div className="fileNumbers">
              {!!h.trauma && <Stat name="Trauma" value={h.trauma + '%'} />}
              {!!h.guilt && <Stat name="Survivor’s guilt" value={h.guilt + '%'} />}
            </div>
          )}
          {h?.ptsd && <p className="fileNote">PTSD symptoms · Sudden fire can interrupt aim.</p>}
          {h?.lastLoss && <p>Last witnessed loss · {h.lastLoss}</p>}
          {counselling && (
            <button
              className="fileButton"
              disabled={!hasBurden(s) || ui.c.funds < counsellingCost || h?.counselledDay === ui.c.day}
              onClick={() => ui.change((d) => counsel(d, s.id))}
            >
              {h?.counselledDay === ui.c.day
                ? 'Counselled today'
                : 'Counselling · ' + cash(counsellingCost)}
            </button>
          )}
        </section>
      )}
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
          Qualification board
          <span>{s.ops < 3 && '3 deployments · '}Both skills 14+</span>
        </h3>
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
        <h3>Company rank{next && <span>Next · {next}</span>}</h3>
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
        {active && next && (
          <button
            className="fileButton"
            disabled={!!reason}
            onClick={() => ui.change((d) => promote(d, s.id))}
          >
            {reason || 'Promote to ' + next}
          </button>
        )}

        <h3>Elite specialist{!f.elite && requirement && <span>{requirement}</span>}</h3>
        {f.elite ? (
          <p>“{fieldLetter(s, 2)}”</p>
        ) : (
          <>
            <p>Choose once · +1 to both skills, +{eliteCoaching} coaching per lesson as a mentor.</p>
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

        <h3>Attribute training</h3>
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
            <p>{coach.reason || '+' + coach.bonus + ' progress on healthy days together at base.'}</p>
          </div>
        )}
        {active && <small>Slows fitness recovery.</small>}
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
  const answered = f.events.some((e) => e.kind === 'Contract' && e.day === c.day)
  const [amount, setAmount] = useState(String(wanted))
  const disabled = !due || terms.until > c.day || locked
  const valid =
    Number.isInteger(+amount) &&
    +amount % 5 === 0 &&
    +amount >= (candidate ? 5 : s.pay) &&
    +amount <= wanted + 25
  const history = f.events
    .filter(
      (e) =>
        e.kind === 'Contract' ||
        e.kind === 'Promotion' ||
        e.title === 'Signed with the company' ||
        e.title === 'Founded the company',
    )
    .reverse()
  const daily = payroll(c) + (candidate ? 0 : -s.pay) + Number(amount)
  return (
    <div className="fileColumns contractFile">
      {(active || candidate) && (
        <section>
          <h3>{candidate ? 'Proposed terms' : 'Pay review'}</h3>
          {(candidate || (active && due)) && (
            <div className="fileNumbers">
              {candidate && <Stat name="Signing fee" value={cash(s.fee)} />}
              <Stat name="Company funds" value={cash(c.funds)} />
            </div>
          )}
          {active && (
            <button className="secondary" onClick={() => ui.go('HQ')}>
              Service papers · HQ ↗
            </button>
          )}
          {(active || candidate) && (
            <>
              {terms.message && (due || terms.until > c.day || answered) && (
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
                    <p>New daily payroll · {cash(daily)}</p>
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
      )}
      {history.length > 0 && (
        <section>
          <h3>Terms and appointments</h3>
          <Events rows={history} />
        </section>
      )}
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
  initial?: 'Debrief' | 'Relationships' | 'Development' | 'Outlook' | 'Journal' | 'Mind'
  play: (t: Playback) => void
  bookmark?: Bookmark
}) {
  const c = ui.c,
    f = c.files[s.id]
  const [wanted, view] = useState<Page>(bookmark ? 'Field tapes' : (initial ?? 'Profile'))
  const [day, jump] = useState<number | undefined>(bookmark?.day)
  const tapes = tapesFor(c, s.id)
  const at = standing(c, s)
  const sections = fileSections(at, !!f.tours.length || !!tapes.length)
  // Some pages close when a man leaves the company.
  const tab = sections.some((group) => group.pages.includes(wanted)) ? wanted : 'Profile'
  const section = sections.find((group) => group.pages.includes(tab))!
  const ref = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const pool = everyone(c)
  const shift = (by: number) =>
    ui.profile(
      pool[(pool.indexOf(s) + by + pool.length) % pool.length].id,
      wanted === 'Outlook' || wanted === 'Journal' ? wanted : undefined,
    )
  const open = (name: Page, when?: number) => {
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
    at,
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
            <Journal {...p} living={at === 'Serving' || at === 'Candidate'} />
          ) : tab === 'Outlook' ? (
            <OutlookFile {...p} />
          ) : tab === 'Personality' ? (
            <Temperament {...p} />
          ) : tab === 'Mind' ? (
            <MindFile s={s} ui={ui} active={p.active} />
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
