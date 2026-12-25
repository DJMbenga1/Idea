import { roleSuffix } from './combatRoles'
import { capital, fate, history, leftFight, mergeRepeats, woundLine } from './fate'
import { linkLabel, linkText } from './links'
import { habits, memories, origin } from './impressions'
import { confidenceIn, promiseSummary, dimensions, reputation, signed } from './social'
import { identityOf } from './identity'
import { flareAge, burnout, radius as flareRadius, flareAt } from './flare'
import { crossing } from './weather'
import { sameLevel, levelLabel } from './evidence'
import { nameOf, nerveCost } from './outlook'
import { stages, concernText } from './drills'
import { bond, breakingPoint, pressure, tunnelVision } from './human'
import type { ReviewCollapse } from './collapseReview'
import type { ReviewWeapon } from './weaponReview'
import { Shots } from './shots'
import type { Shot, MapShot, FlightReview } from './ballistics'
import { TeamRadio, type TraceCall } from './radio'
import { medicalStops, fieldEvent, stopGroups, terrainStop, type Stop } from './review'
import { Compare, ContactBook, Listening } from './observations'
import { useState, useEffect } from 'react'
import {
  Activity,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Eye,
  Ear,
  Radio,
  History,
  TriangleAlert,
  ScanEye,
  Brain,
  Footprints,
  Timer,
  SkipForward,
  StepForward,
  Undo2,
} from 'lucide-react'
import { altitude, distance } from './arena'
import { Avatar } from './ui'
import { type Battle, type Unit, hz } from './sim'
import { Analysis, timecode } from './analysis'
import { last, weapons } from './model'
import { sidearmOf } from './ordnance'
import { condition, bloodLossRate } from './care'
import { vitality } from './wounds'
import { lastingNote, lastingRevision, sightLabel } from './lasting'
import { gaze } from './body'
import { bearing, compass, senses, tag, currentContact, reaction } from './perception'
import { tendencies } from './temperament'
import { intention, personalities } from './judgment'
import './inspector.css'

type Props = { b: Battle; u: Unit }
function Meter({ name, value, color }: { name: string; value: number; color: string }) {
  return (
    <div className="mentalMeter">
      <div>
        {name}
        <b>{Math.round(value)}%</b>
      </div>
      <span>
        <i style={{ width: value + '%', background: color }} />
      </span>
    </div>
  )
}
function Aid({ b, u }: Props) {
  const helper = u.aid ? u : b.units.find((v) => v.aid?.patient === u)
  const aid = helper?.aid
  const carrier = u.draggedBy?.drag?.linked && u.draggedBy
  if (!aid?.started && !u.compression && !carrier) return null
  return (
    <>
      {carrier && <p>Dragged by {last(carrier.s)}</p>}
      {u.compression && <p>Pressure applied by {last(u.compression.s)}</p>}
      {aid?.started && (
        <Meter
          name={helper === u ? 'Treating' : last(helper!.s) + ' treating'}
          value={(100 * aid.elapsed) / aid.duration}
          color="var(--green)"
        />
      )}
    </>
  )
}
function Wounds({ b, u }: Props) {
  const lines = [...u.wounds].sort((a, c) => c.severity - a.severity).map((w) => woundLine(b, w, u.down))
  const wounds = [...new Set(lines)]
  const losing = bloodLossRate(u)
  return (
    <>
      {wounds.map((line) => {
        const count = lines.filter((v) => v === line).length
        return (
          <p className="injuryDetail" key={line}>
            {line}
            {count > 1 && ' ×' + count}
          </p>
        )
      })}
      {(Math.round(u.blood) < 100 || losing > 0) && (
        <div className="mindLine readout">
          <span>Blood {Math.round(u.blood)}%</span>
          {losing > 0.005 && <span className="red">Losing {losing.toFixed(1)}%/s</span>}
        </div>
      )}
    </>
  )
}

// Nobody makes decisions once he is out of the fight. A casualty still needs
// treatment. The dead need nothing.
function Fate({ b, u }: Props) {
  const { title, line } = fate(b, u)
  const patient = !u.dead && u.evacuatedAt == null
  return (
    <>
      <div className={'decision ' + (u.dead ? 'lost' : '')}>
        <h2>{title}</h2>
        {line && <p>{line}</p>}
      </div>
      {patient && (u.wounds.length > 0 || Math.round(u.blood) < 100) && (
        <div className="mindSection">
          <Wounds b={b} u={u} />
          <Aid b={b} u={u} />
        </div>
      )}
    </>
  )
}

// Every measured value stays available, but only trouble is worth a meter.
function Readings({ b, u }: Props) {
  const h = u.human
  const load = pressure(u),
    limit = breakingPoint(u, b.revision)
  const modern = b.revision >= 12
  const troubles: [string, number, string, boolean][] = [
    ['Health', vitality(u), 'var(--red)', b.revision >= 58 && vitality(u) < 80],
    ['Consciousness', u.conscious, 'var(--aqua)', modern && u.conscious < 80],
    ['Infection', u.infection ?? 0, 'var(--red)', Math.round(u.infection ?? 0) > 0],
    ['Morale', u.s.morale, 'var(--red)', b.revision >= 38 && u.s.morale < 45],
    ['Confidence', u.mind.confidence, 'var(--aqua)', u.mind.confidence < 40],
    ['Stress', u.stress, 'var(--red)', u.stress >= 40],
    ['Fatigue', u.fatigue, 'var(--gold)', u.fatigue >= 50],
  ]
  const values: [string, string][] = [
    ...troubles
      .filter(
        ([name, value, , shown]) =>
          !shown &&
          (name === 'Confidence' ||
            (name === 'Health' && b.revision >= 58) ||
            (name === 'Morale' && b.revision >= 38) ||
            ((name === 'Stress' || name === 'Fatigue') && Math.round(value) > 0)),
      )
      .map(([name, value]): [string, string] => [name, Math.round(value) + '%']),
    ...(
      [
        ['Pain', u.pain],
        ['Shock', modern ? h.shock : 0],
        ['Fear', modern ? h.fear : 0],
        ['Adrenaline', modern ? h.adrenaline : 0],
        ['Exhaustion', modern ? h.exhaustion : 0],
      ] as [string, number][]
    )
      .filter(([, n]) => Math.round(n) > 0)
      .map(([name, n]): [string, string] => [name, Math.round(n) + '%']),
    ...(modern ? [['Breaking point', Math.round(limit) + '%'] as [string, string]] : []),
    ...(h.confirmed ? [['Kills here', String(h.confirmed)] as [string, string]] : []),
    ...(b.revision >= 38 && u.s.kills ? [['Career kills', String(u.s.kills)] as [string, string]] : []),
  ]
  return (
    <>
      {modern && load >= Math.min(30, limit * 0.6) && (
        <>
          <div className="mindLine readout">
            <span>Under pressure</span>
            {tunnelVision(u) > 0 && <span>Tunnel vision</span>}
          </div>
          <div
            className="pressureGauge"
            role="img"
            aria-label={'Pressure ' + Math.round(load) + '% · Breaking point ' + Math.round(limit) + '%'}
          >
            <i style={{ width: load + '%', background: load >= limit ? 'var(--red)' : 'var(--aqua)' }} />
            <b style={{ left: limit + '%' }} />
          </div>
        </>
      )}
      {troubles.map(
        ([name, value, color, shown]) =>
          shown && <Meter key={name} name={name} value={value} color={color} />,
      )}
      <details className="fieldNotes readings">
        <summary>All readings</summary>
        <div className="tendencyGrid">
          {values.map(([name, value]) => (
            <span key={name}>
              {name} <b>{value}</b>
            </span>
          ))}
        </div>
      </details>
    </>
  )
}

function Intent({ b, u, compare }: Props & { compare: React.ReactNode }) {
  const m = u.mind,
    action = intention(b, u),
    h = u.human
  const move = m.team.crossing
  const [expanded, expand] = useState('')
  const seen = m.contacts.filter((c) => c.visible).length
  const suspected = m.contacts.length - seen
  const target = currentContact(u)
  const task = u.drag
    ? (u.drag.rescue ? 'Rescue' : 'Evacuation') +
      ' · ' +
      Math.ceil(distance(u, u.drag.exit)) +
      ' m to ' +
      (u.drag.rescue ? 'cover' : 'collection')
    : move && action.title === move.kind && move.box && distance(u, move.point) > 0.2
      ? Math.ceil(distance(u, move.point)) + ' m to cover'
      : m.perimeter && distance(u, m.perimeter.stop) > 0.2
        ? 'Perimeter · ' + Math.ceil(distance(u, m.perimeter.stop)) + ' m to position'
        : u.target && m.weapon && m.weapon.mode !== 'Watch'
          ? m.weapon.mode
          : ''
  const reaction =
    h.response && action.reason !== h.response.detail
      ? [h.response.kind, h.response.detail]
      : h.concern
        ? [h.concern.event === 'Panic' ? 'Panic nearby' : 'Squadmate killed', h.concern.detail]
        : h.momentum && action.reason !== h.momentum.detail
          ? [h.momentum.reckless ? 'Overconfident' : 'Confident', h.momentum.detail]
          : h.steadied
            ? ['Steadied by ' + h.steadied.by]
            : undefined
  const state = u.state.toLowerCase() !== action.title.toLowerCase() && u.state
  const status = condition(u)
  const sight = b.revision >= lastingRevision ? sightLabel(u) : ''
  const lasting = [sight, ...(b.revision >= lastingRevision ? lastingNote(u.s).split(' · ') : [])]
  const limits = [...new Set(lasting)].filter((s) => s && s !== status)
  const sidearm = u.drawn === 'sidearm' && u.sidearm
  const dressings = Number(u.kit) + u.sparesMedical
  return (
    <>
      <div className="decision">
        <div className="mindLine">
          <h2>{action.title}</h2>
          {state && <span>{state}</span>}
        </div>
        <p>{action.reason}</p>
        {task && <small>{task}</small>}
        {reaction && (
          <p className="fieldReaction">
            <b>{reaction[0]}</b>
            {reaction[1] && ' · ' + reaction[1]}
          </p>
        )}
      </div>
      {(m.contacts.length > 0 || (m.lastSeen >= 0 && b.time - m.lastSeen >= 1)) && (
        <div className="mindSection">
          {m.contacts.length > 0 ? (
            <div className="contactSummary">
              {seen > 0 && (
                <div className="seen">
                  <b>{seen}</b> Visible
                </div>
              )}
              {suspected > 0 && (
                <div className="suspected">
                  <b>{suspected}</b> Suspected
                </div>
              )}
              {target && (
                <div>
                  <b>{tag(target)}</b> Focus
                </div>
              )}
            </div>
          ) : (
            <div className="mindLine readout">
              <span>Last sighting {Math.round(b.time - m.lastSeen)}s ago</span>
            </div>
          )}
        </div>
      )}
      <div className="mindSection">
        <div className="mindLine">
          <label>Condition</label>
          <span>
            {status} · {u.stance}
          </span>
        </div>
        {limits.length > 0 && <p className="injuryDetail">{limits.join(' · ')}</p>}
        <Wounds b={b} u={u} />
        <Aid b={b} u={u} />
        {b.revision >= 12 &&
          u.s.recovery?.map((w, i) => (
            <p className="injuryDetail" key={'recovery-' + i}>
              Recovering · {capital(w.name)} · {w.days} {w.days === 1 ? 'day' : 'days'}
              {w.infection ? ' · Infected' : ''}
            </p>
          ))}
        <div className="vitals">
          <span>
            {sidearm ? sidearmOf(sidearm.model).name : weapons[u.s.gun].name}{' '}
            <b>
              {sidearm ? u.sideMag : u.mag} /{' '}
              {sidearm ? u.sideSpare.reduce((n, rounds) => n + rounds, 0) : u.ammo}
            </b>
          </span>
          {u.charges > 0 && (
            <span>
              Charges <b>{u.charges}</b>
            </span>
          )}
          {b.revision >= 13 && (
            <span>
              Dressings <b>{dressings}</b>
            </span>
          )}
        </div>
        <Readings b={b} u={u} />
      </div>
      {compare}
      {m.options.length > 0 && (
        <details className="mindSection fieldNotes">
          <summary>Decision scores</summary>
          {m.options.map((o, i) => (
            <div key={o.title}>
              <button
                className={'optionRow ' + (!i ? 'winner' : '')}
                aria-expanded={expanded === o.title}
                onClick={() => expand(expanded === o.title ? '' : o.title)}
              >
                {i === 0 ? <ArrowRight size={13} /> : <span className="arrowSpace" />}
                <span>{o.title}</span>
                <span className="scoreBar">
                  <i style={{ width: o.score + '%' }} />
                </span>
                <b>{o.score}</b>
                <ChevronDown size={13} />
              </button>
              {expanded === o.title && (
                <div className="reasonDetail">
                  <p className="explain">{o.reason}</p>
                  {Object.entries(o.factors)
                    .filter(([, v]) => Math.abs(v) >= 0.05)
                    .map(([name, n]) => (
                      <div key={name}>
                        <span>{name}</span>
                        <b className={n < 0 ? 'red' : 'green'}>
                          {n > 0 ? '+' : ''}
                          {Number(n.toFixed(1))}
                        </b>
                      </div>
                    ))}
                </div>
              )}
            </div>
          ))}
        </details>
      )}
    </>
  )
}

function Perception({ b, u, seek }: Props & { seek: Seek }) {
  const { half, range } = senses(u)
  const env = b.environment
  const source = env?.flare && flareAt(env.flare, env.wind, b.time)
  const strength = env?.flareStrength(u, b.time)
  const brush = env ? Math.round(env.density(u) * 100) : 0
  const smoke = env ? Math.round(env.smokeAt(u) * 100) : 0
  const flare =
    env &&
    source &&
    (distance(u, source) >= flareRadius
      ? 'Out of range'
      : env.sheltered(u)
        ? 'Sheltered'
        : strength
          ? Math.max(1, Math.round(strength * 100)) + '%'
          : 'In shadow')
  return (
    <div className="mindSection sensorStats">
      <div className="sensorRead">
        <div>
          <b>{Math.round((half * 360) / Math.PI)}°</b>Vision arc
        </div>
        <div>
          <b>{Math.round(range)} m</b>Range
        </div>
        <div>
          <b>{reaction(u).toFixed(1)}s</b>Delay
        </div>
      </div>
      {(brush > 0 || smoke > 0) && (
        <div className="mindLine">
          <label>Concealment</label>
          <span>
            {[brush > 0 && 'Brush ' + brush + '%', smoke > 0 && 'Smoke ' + smoke + '%']
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      )}
      {flare && (
        <div className="mindLine">
          <label>Flare light</label>
          <span>{flare}</span>
        </div>
      )}
      <Listening b={b} u={u} now={b.time} seek={seek} />
      {(env || b.revision >= 42) && (
        <details className="fieldNotes">
          <summary>Position and light</summary>
          {b.revision >= 42 && (
            <div className="mindLine">
              <span>Looking {compass(gaze(u))}</span>
              <span>Facing {compass(u.face)}</span>
            </div>
          )}
          {env && (
            <div className="mindLine">
              <span>
                {u.stair ? 'Stairs' : u.lift ? '2F' : 'Ground'} · {altitude(b.terrain, u).toFixed(1)} m
              </span>
              <span>
                {env.sheltered(u) ? 'Sheltered' : env.localWeather(u)} · Light{' '}
                {Math.round(env.illumination(u, b.time, b.units) * 100)}%
              </span>
            </div>
          )}
        </details>
      )}
    </div>
  )
}

function Contacts({
  b,
  u,
  seek,
  plotted,
  plot,
  reviewSound,
}: Props & { seek: Seek; plotted?: number; plot: (n: number) => void; reviewSound: Seek }) {
  const list = [...u.mind.contacts].sort((a, b) => b.priority - a.priority)
  const now = u.down ? leftFight(u) || b.time : b.time
  const areas = u.down
    ? []
    : u.mind.sectors.filter(
        (s) => !list.some((c) => sameLevel(c, s) && distance(s, c) < 8) && s.until > now,
      )
  return (
    <>
      {!u.down && <Perception b={b} u={u} seek={reviewSound} />}
      <ContactBook u={u} now={now} list={list} seek={seek} plot={plot} plotted={plotted} />
      {areas.length > 0 && (
        <div className="mindSection oldGround">
          <label>
            <History size={14} /> Remembered ground
          </label>
          {areas.map((s, i) => (
            <div className="mindLine" key={i}>
              <b>
                {bearing(u, s)} · ~{Math.round(distance(u, s))} m{levelLabel(s)}
              </b>
              <span>
                {s === u.mind.recheck ? 'Rechecking · ' : ''}
                {Math.round(now - s.at)}s ago
              </span>
            </div>
          ))}
        </div>
      )}
      {(!u.down || list.length > 0) && (
        <details className="mindSection fieldKey fieldNotes">
          <summary>Map key</summary>
          <p>
            <Eye />
            Teal · Estimated view of standing targets
          </p>
          <p>
            <CircleDot />
            Coral · Visible. Amber · Estimated. Violet · Past sightings
          </p>
          <p>
            <Footprints />
            Dashed line · Route. Crosshair · Focus
          </p>
        </details>
      )}
    </>
  )
}

type Seek = (tick: number) => void
function HistoryChart({ u, seek }: { u: Unit; seek: Seek }) {
  const samples = u.mind.samples
  const [point, setPoint] = useState<number>()
  if (samples.length < 2) return null
  const end = samples.length - 1
  const index = Math.min(end, point ?? end)
  const sample = samples[index]
  const at = (x: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    return Math.min(end, Math.max(0, Math.round(((x - r.left) * end) / r.width)))
  }
  const line = (key: 'confidence' | 'stress') =>
    samples.map((s, i) => [(300 * i) / end, 102 - s[key]].join(',')).join(' ')
  return (
    <div className="mindTimeline">
      <div className="mindLine">
        <b>Confidence {sample.confidence}%</b>
        <b>Stress {Math.round(sample.stress)}%</b>
        <time>{timecode(sample.tick / hz)}</time>
      </div>
      <button
        aria-label="Review timeline"
        title="Select a moment to pause there. Use the arrow keys and Enter for keyboard control."
        onPointerMove={(e) => setPoint(at(e.clientX, e.currentTarget))}
        onPointerLeave={() => setPoint(undefined)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault()
            setPoint(Math.max(0, Math.min(end, index + (e.key === 'ArrowLeft' ? -1 : 1))))
          }
        }}
        onClick={(e) => seek(e.detail ? samples[at(e.clientX, e.currentTarget)].tick : sample.tick)}
      >
        <svg viewBox="0 0 300 104" preserveAspectRatio="none" aria-hidden>
          <path d="M0 2H300 M0 52H300 M0 102H300" stroke="#ffffff24" strokeDasharray="3 4" />
          <polyline points={line('confidence')} stroke="var(--aqua)" />
          <polyline points={line('stress')} stroke="var(--red)" />
          <path d={'M' + (300 * index) / end + ' 0v104'} stroke="#ffffffaa" />
        </svg>
      </button>
      <div className="mindLine">
        <span>00:00</span>
        <span>{timecode(samples[end].tick / hz)}</span>
      </div>
    </div>
  )
}
const recentEntries = 12
function Journal({ u, seek }: { u: Unit; seek: Seek }) {
  const [filtered, filter] = useState(false)
  const entries = mergeRepeats(
    history(u)
      .filter((e) => !filtered || e.kind === 'Decision')
      .reverse(),
    (e) => e.kind + e.title + e.detail,
  )
  const row = ({ item: e, count }: (typeof entries)[number], i: number) => {
    const Icon = {
      Judgment: TriangleAlert,
      Decision: Brain,
      Action: Activity,
      Sound: Ear,
      Radio,
      Sight: Eye,
    }[e.kind]
    return (
      <button
        key={e.time + e.title + i}
        className={'journalEvent ' + (e.kind === 'Decision' ? 'isDecision' : '')}
        onClick={() => seek(Math.round(e.time * hz))}
      >
        <time>{timecode(e.time)}</time>
        <Icon size={14} />
        <div>
          <b>
            {e.title}
            {count > 1 && ' ×' + count}
          </b>
          {e.detail && <p>{e.detail}</p>}
        </div>
      </button>
    )
  }
  return (
    <div className="mindSection historyList">
      {!u.dead && <HistoryChart u={u} seek={seek} />}
      <button className="filter" aria-pressed={filtered} onClick={() => filter(!filtered)}>
        Decisions only
      </button>
      {entries.slice(0, recentEntries).map(row)}
      {entries.length > recentEntries && (
        <details className="fieldNotes">
          <summary>Earlier · {entries.length - recentEntries}</summary>
          {entries.slice(recentEntries).map(row)}
        </details>
      )}
      {!entries.length && <p>Nothing recorded yet.</p>}
    </div>
  )
}
export type ReviewRequest = {
  tab: 'People' | 'Team' | 'Shots' | 'Intent' | 'Contacts'
  sequence: number
  shot?: { shooter: number; index: number; layer?: number }
  weapon?: number
}
const reviewTabs = ['Shots', 'Analysis', 'History']
export function Inspector({
  reviewSound,
  reviewCollapse,
  collapse,
  reviewHit,
  reviewWeapon,
  followRound,
  mapShot,
  flight,
  review,
  b,
  u,
  choose,
  seek,
  perception,
  showMap,
  showRoute,
  signal,
  trace,
  marked,
  plot,
  plotted,
}: Props & {
  followRound: (shot: Shot) => void
  mapShot: MapShot
  flight?: FlightReview
  reviewSound: Seek
  review?: ReviewRequest
  reviewWeapon: ReviewWeapon
  collapse?: number
  reviewCollapse: ReviewCollapse
  reviewHit: (shooter: Unit, index: number, layer?: number) => void
  plotted?: number
  plot: (n: number) => void
  signal?: number
  trace: TraceCall
  showRoute: (i: number) => void
  marked?: number
  choose: (v: Unit) => void
  seek: Seek
  perception: boolean
  showMap: () => void
}) {
  const [tab, setTab] = useState<string>(review?.tab ?? 'Intent')
  // Dead or out of the fight, a soldier keeps only the pages with something on them.
  const tabs = ['Intent', 'Contacts', 'Team', 'People'].filter((t) =>
    t === 'Contacts'
      ? !u.down || u.mind.contacts.length > 0 || u.mind.archive.length > 0
      : t === 'Team'
        ? !u.down || u.mind.team.log.length > 0 || signal != null
        : t === 'People'
          ? b.revision >= 22 && (!u.down || peopleEvents(u) > 0)
          : true,
  )
  const page = tabs.includes(tab) || reviewTabs.includes(tab) ? tab : 'Intent'
  const reviewing = reviewTabs.includes(page)
  const role = roleSuffix(b, u).slice(3)
  function open(t: string) {
    if (t !== 'Shots' && (flight || collapse != null)) mapShot()
    if (t !== 'Contacts' && plotted != null) plot(plotted)
    if (t !== 'Team' && signal != null) trace()
    setTab(t)
  }
  useEffect(() => {
    if (review) setTab(review.tab)
  }, [review])
  useEffect(() => {
    if (signal != null) setTab('Team')
  }, [signal])
  const [partner, setPartner] = useState<number>()
  const other = b.units.find((v) => v.s.id === partner && v !== u)
  const at = b.units.indexOf(u)
  const units = b.units
  function shift(e: React.MouseEvent<HTMLButtonElement>, n: number) {
    if (e.detail > 0) e.currentTarget.blur()
    choose(units[(at + n + units.length) % units.length])
  }
  return (
    <div className="inspector">
      <div className="identity">
        <Avatar s={u.s} />
        <div className="who">
          <div className="personName">
            {u.s.name}
            <ChevronDown size={14} />
          </div>
          <small>
            <b className={u.side ? 'red' : 'gold'}>
              {u.side ? 'Red' : 'Gold'} {String(u.slot + 1).padStart(2, '0')}
            </b>{' '}
            · {role || u.trait}
            {!u.down && b.commander(u.side) === u ? ' · Leader' : ''}
          </small>
          <select
            aria-label="Inspect soldier"
            value={at}
            onChange={(e) => choose(units[+e.target.value])}
          >
            {[0, 1].map((side) => (
              <optgroup key={side} label={side ? 'Red team' : 'Gold team'}>
                {units.map(
                  (v, i) =>
                    v.side === side && (
                      <option key={i} value={i}>
                        {v.s.name}
                        {v.dead
                          ? ' · Killed'
                          : v.evacuatedAt != null
                            ? ' · Evacuated'
                            : v.human.surrendered
                              ? ' · Surrendered'
                              : v.down
                                ? ' · Down'
                                : roleSuffix(b, v)}
                      </option>
                    ),
                )}
              </optgroup>
            ))}
          </select>
        </div>
        <button aria-label="Previous soldier" onClick={(e) => shift(e, -1)}>
          <ChevronLeft size={16} />
        </button>
        <button aria-label="Next soldier" onClick={(e) => shift(e, 1)}>
          <ChevronRight size={16} />
        </button>
      </div>
      <nav className="mindTabs" aria-label="Soldier inspector">
        {tabs.map((t) => (
          <button key={t} aria-pressed={page === t} onClick={() => open(t)}>
            {t === 'Intent' && u.down ? 'Status' : t}
            {t === 'Contacts' && !u.down && u.mind.contacts.length > 0 && (
              <span aria-hidden="true">{u.mind.contacts.length}</span>
            )}
          </button>
        ))}
        <button aria-pressed={reviewing} onClick={() => open('Shots')}>
          Review
        </button>
      </nav>
      {reviewing && (
        <nav className="mindTabs reviewTabs" aria-label="Review">
          {reviewTabs.map((t) => (
            <button key={t} aria-pressed={page === t} onClick={() => open(t)}>
              {t}
            </button>
          ))}
        </nav>
      )}
      {/* Stepping to a new event clears any previous shot selection and scroll position. */}
      <div className="mindScroll" key={page + u.s.id + '/' + review?.sequence}>
        {page === 'Intent' && u.down ? (
          <Fate b={b} u={u} />
        ) : page === 'Intent' ? (
          <Intent
            b={b}
            u={u}
            compare={
              <Compare
                b={b}
                u={u}
                other={other}
                setPartner={setPartner}
                swap={() => {
                  if (other) {
                    setPartner(u.s.id)
                    choose(other)
                  }
                }}
              />
            }
          />
        ) : page === 'People' ? (
          <BattlePeople b={b} u={u} seek={seek} choose={choose} />
        ) : page === 'Team' ? (
          <TeamRadio seek={seek} u={u} b={b} choose={choose} signal={signal} trace={trace} />
        ) : page === 'Shots' ? (
          <Shots
            b={b}
            u={u}
            initialLayer={review?.shot?.shooter === u.s.id ? review.shot.layer : undefined}
            initial={review?.shot?.shooter === u.s.id ? review.shot.index : undefined}
            reviewCollapse={reviewCollapse}
            collapse={collapse}
            reviewHit={reviewHit}
            reviewWeapon={reviewWeapon}
            weapon={review?.weapon === u.s.id}
            choose={choose}
            seek={seek}
            followRound={followRound}
            mapShot={mapShot}
            flight={flight}
          />
        ) : page === 'Analysis' ? (
          <Analysis u={u} seek={seek} showRoute={showRoute} marked={marked} />
        ) : page === 'History' ? (
          <Journal
            u={u}
            seek={(t) => {
              seek(t)
              setTab('Intent')
            }}
          />
        ) : (
          <>
            {!perception && !u.down && (
              <button className="openField" onClick={showMap}>
                <ScanEye size={14} />
                Show perception map
              </button>
            )}
            <Contacts reviewSound={reviewSound} b={b} u={u} seek={seek} plot={plot} plotted={plotted} />
          </>
        )}
      </div>
    </div>
  )
}

const peopleEvents = (u: Unit) =>
  (u.social?.events.length ?? 0) + (u.reflection?.events.length ?? 0) + (u.study?.events.length ?? 0)

type Incident = { time: number; title: string; detail: string }
function Incidents({ list, seek }: { list: Incident[]; seek: Seek }) {
  const recent = 4
  const rows = mergeRepeats([...list].reverse(), (e) => e.title + e.detail).map(
    ({ item: e, count }, i) => (
      <button key={i} className="interactionRow" onClick={() => seek(Math.round(e.time * hz))}>
        <time>{timecode(e.time)}</time>
        <b>
          {e.title}
          {count > 1 && ' ×' + count}
        </b>
        <span>{e.detail}</span>
      </button>
    ),
  )
  return (
    <>
      {rows.slice(0, recent)}
      {rows.length > recent && (
        <details className="fieldNotes">
          <summary>Earlier · {rows.length - recent}</summary>
          {rows.slice(recent)}
        </details>
      )}
    </>
  )
}

function BattlePeople({ b, u, seek, choose }: Props & { seek: Seek; choose: (v: Unit) => void }) {
  const state = u.social
  if (!state) return <div className="mindSection">No field assessment.</div>
  const allies = b.units.filter((v) => v !== u && v.side === u.side && v.social && !v.reserve && !v.dead)
  const interactions = state.events.map((e) => ({ time: e.time, title: e.kind, detail: e.text }))
  const reactions = (u.reflection?.events ?? []).map((e) => ({
    time: e.time,
    title: e.kind,
    detail: e.detail,
  }))
  const lessons = (u.study?.events ?? []).map((e) => ({
    time: e.time,
    title: e.kind + ' · ' + e.drill,
    detail: e.detail,
  }))
  const section = (title: string, list: Incident[]) =>
    list.length > 0 && (
      <div className="mindSection">
        <label>{title}</label>
        <Incidents list={list} seek={seek} />
      </div>
    )
  if (u.down)
    return (
      <div className="peopleReview">
        {section('Interactions', interactions)}
        {section('Reactions', reactions)}
        {section('Field school', lessons)}
      </div>
    )
  const h = u.s.history
  const traces = u.s.outlook?.traces ?? []
  const outlook = [
    u.s.outlook?.strain && 'Strain ' + u.s.outlook.strain,
    u.reflection && nerveCost(u) && 'Nerve −' + nerveCost(u),
    b.revision >= 27 && u.s.sleep?.debt && 'Sleep debt ' + u.s.sleep.debt + ' h',
  ].filter(Boolean)
  const scars = [
    h?.ptsd && 'PTSD',
    h?.trauma && 'Trauma ' + h.trauma + '%',
    h?.guilt && 'Survivor’s guilt ' + h.guilt + '%',
  ].filter(Boolean)
  const mentor = allies.find((v) => v.s.id === u.s.course?.mentor)
  return (
    <div className="peopleReview">
      <div className="mindSection">
        <label>{u.trait}</label>
        <p>{b.revision >= 35 ? tendencies[u.trait] : personalities[u.trait]}</p>
        <div className="tendencyGrid">
          {dimensions.map((k) => (
            <span key={k}>
              {k} <b>{state.values[k]}</b>
            </span>
          ))}
        </div>
        {u.impressions?.habit && (
          <p>
            <b>Habit · {u.impressions.habit}</b>
            <br />
            {habits[u.impressions.habit].effect}
          </p>
        )}
        {b.revision >= 57 && (
          <p>
            {identityOf(u.s).values.join(' · ')}
            <br />
            Likes {identityOf(u.s).likes.join(' and ')}
          </p>
        )}
        {u.s.promiseEffect && <p>{promiseSummary(u.s.promiseEffect)}</p>}
      </div>
      {(outlook.length > 0 || scars.length > 0 || traces.length > 0 || reactions.length > 0) && (
        <div className="mindSection">
          <label>Outlook</label>
          {outlook.length > 0 && <p>{outlook.join(' · ')}</p>}
          {scars.length > 0 && <p className="bondLine">{scars.join(' · ')}</p>}
          {traces.length > 0 && <p>{traces.map(nameOf).join(' / ')}</p>}
          <Incidents list={reactions} seek={seek} />
        </div>
      )}
      {u.study && !!(lessons.length || u.s.prepared?.length || u.s.course || u.s.setback) && (
        <div className="mindSection">
          <label>Field school</label>
          {u.s.prepared?.map((p) => (
            <p key={p.drill}>
              {p.drill} · {stages[p.level]}
            </p>
          ))}
          {u.s.setback && <p>{concernText(u.s.setback)}</p>}
          {u.s.course && (
            <p>
              Studying {u.s.course.drill}
              {mentor && ' with ' + last(mentor.s)}
            </p>
          )}
          <Incidents list={lessons} seek={seek} />
        </div>
      )}
      {section('Interactions', interactions)}
      {state.links && allies.some((v) => linkLabel(state.links?.[v.s.id])) && (
        <div className="mindSection">
          <label>Working relationships</label>
          {allies.map((v) => {
            const link = state.links?.[v.s.id]
            const kind = linkLabel(link)
            return (
              kind && (
                <p key={v.s.id} title={linkText[kind]}>
                  <b>{last(v.s)}</b> · {kind}
                  {link?.plan && ' · ' + link.plan.left + ' left'}
                </p>
              )
            )
          })}
        </div>
      )}
      {!!u.impressions?.memories.length && (
        <div className="mindSection">
          <label>Prior experience</label>
          {u.impressions.memories.map((m) => (
            <p key={m.kind + m.peer} title={memories[m.kind].effect}>
              <b>{m.name}</b> · {m.kind}
              <br />
              {origin(m)}
            </p>
          ))}
        </div>
      )}
      {allies.length > 0 && (
        <div className="mindSection">
          <div className="mindLine">
            <label>Squad</label>
            <span>Trust / Bond</span>
          </div>
          {allies.map((v) => {
            const n = confidenceIn(u, v.s.id),
              delta = n - reputation(u.s, v.s.id)
            return (
              <button className="perspective" key={v.s.id} onClick={() => choose(v)}>
                <span>
                  {last(v.s)}
                  {v.slot === (u.s.buddy ?? u.slot ^ 1) ? ' · Partner' : ''}
                </span>
                <small>{delta ? signed(delta) : ''}</small>
                <b>
                  {n}% / {bond(b, u, v)}%
                </b>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
export function StudyControls({
  b,
  u,
  seek,
  next,
  furthest,
  hasFlare,
  medical,
}: {
  medical?: boolean
  b: Battle
  u: Unit
  seek: Seek
  next: (stop: Stop) => void
  furthest: number
  hasFlare: boolean
}) {
  const [stop, setStop] = useState<Stop>(
    medical
      ? 'pressure'
      : b.plan.rescueDrill
        ? 'rescue'
        : b.plan.perimeterDrill
          ? 'perimeter'
          : 'decision',
  )
  const available = (list: readonly Stop[]) =>
    list
      .filter((s) => s !== 'glance' || b.revision >= 42)
      .filter((s) => s !== 'held shot' || b.revision >= 43)
      .filter((s) => s !== 'pace change' || b.revision >= 44)
      .filter((s) => s !== 'duck back' || b.revision >= 47)
      .filter((s) => s !== 'under fire' || b.revision >= 50)
      .filter((s) => (s !== 'wait for fire' && s !== 'cover lost') || b.revision >= 54)
      .filter((s) => s !== 'firing peek' || b.revision >= 52)
      .filter((s) => s !== 'perimeter' || (b.revision >= 41 && !!b.war && !b.plan.elimination))
      .filter((s) => s !== 'reminder' || !!u.reflection)
      .filter((s) => s !== 'lesson' || !!u.study)
      .filter((s) => s !== 'bond' || !!u.social?.links)
      .filter((s) => s !== 'interaction' || !!u.social)
      .filter((s) => s !== 'memory' || !!u.impressions)
      .filter((s) => s !== 'habit' || !!u.impressions)
      .filter((s) => s !== 'flare' || hasFlare)
      .filter((s) => s !== 'weather change' || b.environment?.conditions.front)
      .filter((s) => s !== 'sound' || b.revision >= 18)
      .filter(
        (s) => !terrainStop(s) || (s === 'floor change' ? b.paths.stairs.length > 0 : !!b.environment),
      )
      .filter(
        (s) =>
          !medicalStops.includes(s) ||
          (s === 'rescue' ? b.revision >= 40 : s === 'evacuation' ? b.revision >= 13 : b.revision >= 14),
      )
  const groups = Object.entries(stopGroups)
    .map(([name, list]) => ({
      name,
      options: available(medical ? medicalStops.filter((s) => list.some((v) => v === s)) : list),
    }))
    .filter(({ options }) => options.length)
  return (
    <div className="studyControls">
      <span className="fineTime">
        <Timer size={15} />
        {timecode(b.time)}
      </span>
      <button
        aria-label="Rewind five seconds"
        title="Rewind five seconds"
        disabled={!b.tick}
        onClick={() => seek(b.tick - 5 * hz)}
      >
        <Undo2 size={14} />
        5s
      </button>
      <button
        aria-label="Step forward 0.25 seconds"
        disabled={!!b.outcome}
        onClick={() => seek(b.tick + hz / 4)}
      >
        <StepForward size={14} />
        0.25s
      </button>
      <div className="studyNext">
        <button
          disabled={
            !!b.outcome ||
            (stop === 'flare' &&
              !!b.environment?.flare &&
              flareAge(b.environment.flare, b.time) >= burnout) ||
            (stop === 'weather change' &&
              b.time >= (b.environment?.conditions.front?.start ?? 0) + crossing) ||
            (u.down && stop !== 'command' && !fieldEvent(stop))
          }
          onClick={(e) => {
            // Restore the battlefield Space shortcut after a mouse click.
            if (e.detail > 0) e.currentTarget.blur()
            next(stop)
          }}
          title={
            fieldEvent(stop)
              ? 'Find the next ' + stop + ' anywhere on the field'
              : 'Pause at the next ' + stop + ' for the selected soldier'
          }
        >
          <SkipForward size={15} />
          Next {stop}
        </button>
        <div className="stopSelect">
          <ChevronDown size={13} />
          <select
            aria-label="Choose next event"
            title="Choose what to pause on"
            value={stop}
            onChange={(e) => setStop(e.target.value as Stop)}
          >
            {groups.map(({ name, options }) => (
              <optgroup key={name} label={name}>
                {options.map((s) => (
                  <option key={s} value={s}>
                    {capital(s)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>
      {b.tick < furthest && (
        <button title="Return to the latest observed step" onClick={() => seek(furthest)}>
          Latest
        </button>
      )}
    </div>
  )
}
