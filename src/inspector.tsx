import { fieldKit, roleSuffix } from './combatRoles'
import { underFire } from './firePressure'
import { adjustedPace } from './spacing'
import { linkLabel, linkText } from './links'
import { habits, memories, origin } from './impressions'
import { confidenceIn, promiseSummary, dimensions, dispositionText, reputation, signed } from './social'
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
import { medicalStops, fieldEvent, stops, terrainStop, type Stop } from './review'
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
  Shield,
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
import { condition, injuryName, bloodLossRate } from './care'
import { careLabel, vitality, woundKind } from './wounds'
import { lastingNote, lastingRevision, sightLabel } from './lasting'
import { gaze } from './body'
import { bearing, compass, senses, tag, currentContact, reaction } from './perception'
import { tendencies } from './temperament'
import { intention, personalities, watchSector } from './judgment'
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
function HumanCost({ b, u }: Props) {
  const h = u.human
  const friends = b.units.filter((v) => bond(b, u, v) >= 50)
  const limit = breakingPoint(u, b.revision)
  const load = pressure(u)
  const pressureVisible =
    [load, h.fear, h.adrenaline, h.exhaustion].some((n) => Math.round(n) > 0) || tunnelVision(u) > 0
  const history = u.s.history
  const affected = history && (history.ptsd || history.trauma || history.guilt)
  if (!pressureVisible && !affected && !friends.length) return null
  return (
    <div className="mindSection">
      {pressureVisible && (
        <>
          <div className="mindLine">
            <label>Under pressure</label>
            <span>Breaking point {Math.round(limit)}%</span>
          </div>
          <div className="pressureGauge" aria-label={'Pressure ' + Math.round(load) + '%'}>
            <i style={{ width: load + '%', background: load >= limit ? 'var(--red)' : 'var(--aqua)' }} />
            <b style={{ left: limit + '%' }} />
          </div>
          <div className="mindLine">
            <span>Pressure {Math.round(load)}%</span>
            <span>
              {tunnelVision(u) > 0 ? 'Tunnel vision' : 'Field of view'} ·{' '}
              {Math.round((senses(u).half * 360) / Math.PI)}°
            </span>
          </div>
          {Math.round(h.fear) > 0 && <Meter name="Fear" value={h.fear} color="var(--red)" />}
          {Math.round(h.adrenaline) > 0 && (
            <Meter name="Adrenaline" value={h.adrenaline} color="var(--gold)" />
          )}
          {Math.round(h.exhaustion) > 0 && (
            <Meter name="Exhaustion" value={h.exhaustion} color="var(--gold)" />
          )}
        </>
      )}
      {!!affected && (
        <p className="bondLine">
          {history.ptsd ? 'PTSD · ' : ''}Trauma {history.trauma}% · Survivor’s guilt {history.guilt}%
        </p>
      )}
      {friends.length > 0 && (
        <p className="bondLine">
          Close to {friends.map((v) => last(v.s) + ' (' + bond(b, u, v) + '%)').join(', ')}
        </p>
      )}
    </div>
  )
}

function Intent({ b, u, compare }: Props & { compare: React.ReactNode }) {
  const m = u.mind,
    action = intention(b, u)
  const fire = !u.down && underFire(b, u)
  const move = m.team.crossing
  const peek = !u.down && !u.aid && u.cover === m.firingPeek?.home && m.firingPeek
  const pace = adjustedPace(b, u)
  const [expanded, expand] = useState('')
  const seen = m.contacts.filter((c) => c.visible).length
  const target = currentContact(u)
  const delayed = action.title === 'React to contact' || action.title === 'Hesitating'
  const aid = u.aid ?? b.units.find((v) => v.aid?.patient === u)?.aid
  return (
    <>
      <div className="decision">
        <div className="mindLine">
          <label>
            <Brain size={14} />
            Current intent
          </label>
          <span>{u.down ? 'Inactive' : u.state}</span>
        </div>
        <h2>{action.title}</h2>
        <p>{action.reason}</p>
        {move && action.title === move.kind && (
          <small>
            {move.kind === 'Wait for fire'
              ? 'Waiting up to ' + Math.max(0, move.until - b.time).toFixed(1) + ' s'
              : move.box && distance(u, move.point) > 0.2
                ? distance(u, move.point).toFixed(1) + ' m to cover'
                : 'Recheck in ' + Math.max(0, move.until - b.time).toFixed(1) + ' s'}
          </small>
        )}
        {peek && (
          <small>
            {peek.edge ? 'Corner' : 'Over cover'} · {u.shots - peek.shots} shots ·{' '}
            {peek.back != null
              ? 'Returning to safety'
              : 'Recheck in ' + Math.max(0, peek.until - b.time).toFixed(1) + ' s'}
          </small>
        )}
        {fire && !m.refuge && (
          <small>
            {fire.source} ·{' '}
            {u.s.ops === 0
              ? 'First deployment'
              : u.s.ops === 1
                ? '1 deployment'
                : u.s.ops + ' deployments'}
            {' · '}Reassess advance in {(fire.until - b.time).toFixed(1)} s
          </small>
        )}
        {m.duckBack && u.state === 'Ducking back' && (
          <small>
            {m.duckBack.stance} · Recheck in {Math.max(0, m.duckBack.until - b.time).toFixed(1)} s
          </small>
        )}
        {!u.down && seen > 1 && target?.visible && target.personalReason && (
          <small>
            Focus {tag(target)} · {target.personalReason} (+
            {Number(target.reasons[target.personalReason].toFixed(1))})
          </small>
        )}
        {b.revision >= 13 && (
          <small>
            {fieldKit(b, u)} · Dressings {Number(u.kit) + u.sparesMedical}
            {u.evacuations > 0 && ' · Evacuations ' + u.evacuations}
          </small>
        )}
        {m.firePause && (u.state === 'Tracking on the move' || u.state === 'Steadying weapon') && (
          <small>
            <b>{Math.hypot(u.velocity.x, u.velocity.y).toFixed(1)} m/s</b>
            {u.cover && m.shelter && ' · ' + distance(u, u.cover).toFixed(1) + ' m to cover'}
            {' · Shot held ' + (b.time - m.firePause.since).toFixed(2) + 's'}
          </small>
        )}
        {pace && (
          <small>
            <b>{Math.hypot(u.velocity.x, u.velocity.y).toFixed(1)} m/s</b>
            {' · ' + (action.reason === pace.reason ? 'Adjusting stride' : pace.reason)}
          </small>
        )}
        {m.weapon && !u.down && (
          <small>
            <b>{m.weapon.mode}</b> · {m.weapon.reason}
          </small>
        )}
        {watchSector(b, u) && (
          <small>
            Own sector · {(watchSector(b, u)!.half * (180 / Math.PI)).toFixed(0)}° · Stress shrinks the
            look
          </small>
        )}
        {m.perimeter && !u.down && (
          <small>
            <b>{m.perimeter.relief != null ? 'Taking over' : 'Perimeter'}</b> ·{' '}
            {distance(u, m.perimeter.stop) > 0.2
              ? Math.ceil(distance(u, m.perimeter.stop)) + ' m to position'
              : m.perimeter.box
                ? 'Behind cover'
                : 'In position'}
          </small>
        )}
        {u.human.concern && !u.down && (
          <p className="fieldReaction">
            <b>{u.human.concern.event === 'Panic' ? 'Panic nearby' : 'Squadmate killed'}</b> ·{' '}
            {u.human.concern.detail}
          </p>
        )}
        {u.human.steadied && !u.down && (
          <p className="fieldReaction">
            <b>Steadied by {u.human.steadied.by}</b> · Recovery {u.human.steadied.saved.toFixed(1)} s
            sooner.
          </p>
        )}
        {u.human.momentum && !u.down && (
          <p className="fieldReaction">
            <b>{u.human.momentum.reckless ? 'Overconfident' : 'Confident'}</b> ·{' '}
            {u.human.momentum.detail}
          </p>
        )}
        {u.drag && (
          <small>
            {u.drag.rescue ? 'Rescue' : 'Evacuation'} · {last(u.drag.patient.s)} ·{' '}
            {Math.ceil(distance(u, u.drag.exit))} m to {u.drag.rescue ? 'cover' : 'collection'}
          </small>
        )}
        {delayed && <small>Ready in {(m.readyAt - b.time).toFixed(2)}s</small>}
        {u.human.response && action.reason !== u.human.response.detail && (
          <p className="fieldReaction">
            <b>{u.human.response.kind}</b> · {u.human.response.detail}
          </p>
        )}
        {m.bias && !u.down && action.title === m.bias.title && (
          <small className="gold">{m.bias.label} · Reassessing shortly</small>
        )}
      </div>
      <div className="mindSection pulse">
        <div className="mindLine">
          <label>Awareness</label>
          <span>
            {m.lastSeen < 0
              ? 'No visual yet'
              : seen && !u.down
                ? 'Visual contact'
                : 'Last sighting ' + (b.time - m.lastSeen).toFixed(1) + 's ago'}
          </span>
        </div>
        {!u.down && m.contacts.length > 0 && (
          <div className="contactSummary">
            <div>
              <b>{seen}</b> Visible
            </div>
            <div>
              <b>{m.contacts.length - seen}</b> Suspected
            </div>
            <div>
              <b>{target ? tag(target) : '—'}</b> Focus
            </div>
          </div>
        )}
      </div>
      <div className="mindSection">
        <div className="mindLine">
          <label>Condition</label>
          <span>
            {condition(u)} · {u.down && !u.human.surrendered ? 'Down' : u.stance}
          </span>
        </div>
        {b.revision >= lastingRevision && sightLabel(u) && (
          <div className="mindLine">
            <label>Sight</label>
            <span>{sightLabel(u)}</span>
          </div>
        )}
        {b.revision >= lastingRevision && lastingNote(u.s) && (
          <div className="mindLine">
            <label>Lasting</label>
            <span>{lastingNote(u.s)}</span>
          </div>
        )}
        {b.revision >= 12 && (
          <>
            {Math.round(u.human.shock) > 0 && (
              <Meter name="Shock" value={u.human.shock} color="var(--red)" />
            )}
            {Math.round(u.conscious) < 100 && (
              <Meter name="Consciousness" value={u.conscious} color="var(--aqua)" />
            )}
            {b.revision >= 58 && <Meter name="Health" value={vitality(u)} color="var(--green)" />}
            {Math.round(u.infection ?? 0) > 0 && (
              <Meter name="Infection" value={u.infection ?? 0} color="var(--red)" />
            )}
            {u.wounds.map((w, i) => (
              <p className="injuryDetail" key={i}>
                {w.limb ?? w.region ?? w.part} ·{' '}
                {w.severity >= 0.7 ? 'Severe' : w.severity >= 0.25 ? 'Moderate' : 'Minor'}
                {b.revision >= 58 ? ' · ' + (w.kind ?? woundKind(w)) : ''}
                {b.revision >= lastingRevision && w.noticed === false ? ' · Not yet felt' : ''} ·{' '}
                {w.blunt && b.revision < 58
                  ? 'Blunt'
                  : u.dead
                    ? 'Untreated'
                    : b.revision >= 58
                      ? careLabel(w)
                      : w.dressed
                        ? 'Dressed'
                        : w.bleed.toFixed(2) + '%/s'}
              </p>
            ))}
            {u.s.recovery?.map((w, i) => (
              <p className="injuryDetail" key={'recovery-' + i}>
                Recovering · {w.name}
                {w.kind ? ' · ' + w.kind : ''}
                {w.infection ? ' · infected' : ''}
                {w.aggravated ? ' · aggravated' : ''}
                {w.tourniquet ? ' · tourniquet' : w.pressure ? ' · pressure dressing' : ''}
                {w.splinted ? ' · splinted' : ''}
                {' · '}
                {w.days} days
                {w.need ? ' · ' + w.need : ''}
              </p>
            ))}
          </>
        )}
        {u.wounds.length > 0 &&
          (b.revision < 12 || bloodLossRate(u) > 0 || u.wounds.some((w) => w.organs?.length)) && (
            <p className="injuryDetail">
              {[
                ...new Set(u.wounds.filter((w) => b.revision < 12 || w.organs?.length).map(injuryName)),
                ...(bloodLossRate(u) > 0 ? ['Losing ' + bloodLossRate(u).toFixed(2) + '% blood/s'] : []),
              ].join(' · ')}
            </p>
          )}
        {u.compression && <p className="injuryDetail">Pressure applied · Blood loss reduced 65%</p>}
        {aid?.started && (
          <Meter name="First aid" value={(100 * aid.elapsed) / aid.duration} color="var(--green)" />
        )}
        {b.revision >= 38 && (
          <>
            <Meter
              name="Morale"
              value={u.s.morale}
              color={u.s.morale < 45 ? 'var(--red)' : 'var(--gold)'}
            />
            {!!(u.s.kills || u.human.confirmed) && (
              <div className="mindLine">
                <span>Career kills · {u.s.kills}</span>
                <span>Confirmed here · {u.human.confirmed ?? 0}</span>
              </div>
            )}
          </>
        )}
        <Meter name="Confidence" value={u.down ? 0 : m.confidence} color="var(--aqua)" />
        {Math.round(u.stress) > 0 && <Meter name="Stress" value={u.stress} color="var(--red)" />}
        {Math.round(u.fatigue) > 0 && <Meter name="Fatigue" value={u.fatigue} color="var(--gold)" />}
        <div className="vitals">
          <span>
            {u.drawn === 'sidearm' && u.sidearm
              ? sidearmOf(u.sidearm.model).name + ' drawn'
              : weapons[u.s.gun].name}{' '}
            <b>
              {u.drawn === 'sidearm' && u.sidearm ? u.sideMag : u.mag} /{' '}
              {u.drawn === 'sidearm' && u.sidearm
                ? u.sideSpare.reduce((n, rounds) => n + rounds, 0)
                : u.ammo}
            </b>
          </span>
          <span>
            Blood <b>{Math.round(u.blood)}%</b>
          </span>
          {Math.round(u.pain) > 0 && (
            <span>
              Pain <b>{Math.round(u.pain)}%</b>
            </span>
          )}
        </div>
      </div>
      {b.revision >= 12 && <HumanCost b={b} u={u} />}
      {compare}
      {m.options.length > 0 && (
        <details className="mindSection fieldNotes">
          <summary>Decision scores · {timecode(m.evaluatedAt)}</summary>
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
          {!u.down && m.options[0] && m.options[0].title !== action.title && (
            <p className="explain">The immediate reaction takes priority over the last plan.</p>
          )}
        </details>
      )}
      <div className="mindSection profileRead">
        <div className="mindLine">
          <label>{u.trait}</label>
          <span>
            {u.s.ops} deployments · {b.mode(u)}
          </span>
        </div>
        <p>{b.revision >= 35 ? tendencies[u.trait] : personalities[u.trait]}</p>
        <div className="vitals">
          <span>
            Awareness <b>{u.s.stats.Awareness}</b>
          </span>
          <span>
            Composure <b>{u.s.stats.Composure}</b>
          </span>
          <span>
            Fieldcraft <b>{u.s.stats.Fieldcraft}</b>
          </span>
        </div>
      </div>
    </>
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
  const { half, range } = senses(u)
  const list = [...u.mind.contacts].sort((a, b) => b.priority - a.priority)
  const now = u.down ? u.fell : b.time
  const env = b.environment
  const source = env?.flare && flareAt(env.flare, env.wind, now)
  const strength = env?.flareStrength(u, now)
  const areas = u.mind.sectors.filter(
    (s) => !list.some((c) => sameLevel(c, s) && distance(s, c) < 8) && s.until > now,
  )
  return (
    <>
      <div className="mindSection sensorStats">
        <div className="mindLine">
          <label>
            <ScanEye size={14} /> {u.down ? 'At last contact' : 'Perception'}
          </label>
          <span>{u.down ? 'Inactive' : u.stance}</span>
        </div>
        <div className="sensorRead">
          <div>
            <b>{Math.round((half * 360) / Math.PI)}°</b>Vision arc
          </div>
          <div>
            <b>{Math.round(range)} m</b>Base range
          </div>
          <div>
            <b>{reaction(u).toFixed(2)}s</b>Base delay
          </div>
        </div>
        {b.revision >= 42 && !u.down && (
          <div className="mindLine">
            <span style={{ color: '#7ce3d9' }}>Looking {compass(gaze(u))}</span>
            <span className="gold">Facing {compass(u.face)}</span>
          </div>
        )}
        {b.environment && !u.down && (
          <>
            <div className="mindLine">
              <label>Ground + floor</label>
              <span>
                {altitude(b.terrain, u).toFixed(1)} m · {u.stair ? 'Stairs' : u.lift ? '2F' : 'Ground'}
              </span>
            </div>
            <div className="mindLine">
              <label>Local light</label>
              <span>
                {Math.round(b.environment.illumination(u, now, b.units) * 100)}% ·{' '}
                {b.environment.sheltered(u) ? 'Sheltered' : b.environment.localWeather(u)}
              </span>
            </div>
            {env && source && (
              <div className="mindLine">
                <label>Flare light</label>
                <span>
                  {distance(u, source) >= flareRadius
                    ? 'Out of range'
                    : env.sheltered(u)
                      ? 'Sheltered'
                      : strength
                        ? Math.max(1, Math.round(strength * 100)) + '%'
                        : 'In shadow'}
                </span>
              </div>
            )}
            <div className="mindLine">
              <label>Concealment</label>
              <span>
                Brush {Math.round(b.environment.density(u) * 100)}% · Smoke{' '}
                {Math.round(b.environment.smokeAt(u) * 100)}%
              </span>
            </div>
          </>
        )}
        <Listening b={b} u={u} now={now} seek={reviewSound} />
      </div>
      <ContactBook u={u} now={now} list={list} seek={seek} plot={plot} plotted={plotted} />
      {areas.length > 0 && (
        <div className="mindSection oldGround">
          <div className="mindLine">
            <label>
              <History size={14} /> Remembered ground
            </label>
            <span>
              {areas.length} {areas.length === 1 ? 'area' : 'areas'}
            </span>
          </div>
          <p className="explain">Violet circles mark past sightings.</p>
          {areas.map((s, i) => (
            <div className="mindLine" key={i}>
              <b>
                {bearing(u, s)} · ~{Math.round(distance(u, s))} m{levelLabel(s)}
              </b>
              <span>
                {s === u.mind.recheck && !u.down ? 'Rechecking · ' : ''}
                {(now - s.at).toFixed(1)}s ago
              </span>
            </div>
          ))}
        </div>
      )}
      <details className="mindSection fieldKey fieldNotes">
        <summary>Map key</summary>
        <p>
          <Eye />
          Teal · Estimated view of standing targets
        </p>
        <p>
          <CircleDot />
          Coral · Visible contacts. Amber · Estimated positions.
        </p>
        <p>
          <Footprints />
          Dashed line · Route. Crosshair · Focus.
        </p>
        <p>
          <Shield />
          Contact numbers are unique to each observer.
        </p>
      </details>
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
        <span>
          {u.down ? 'Last active · ' : ''}
          {timecode(samples[end].tick / hz)}
        </span>
      </div>
    </div>
  )
}
function Journal({ u, seek }: { u: Unit; seek: Seek }) {
  const [filtered, filter] = useState(false)
  const entries = u.mind.journal.filter((e) => !filtered || e.kind === 'Decision').reverse()
  return (
    <div className="mindSection historyList">
      <div className="mindLine">
        <label>
          <History size={14} />
          Replay a change
        </label>
        <button className="filter" aria-pressed={filtered} onClick={() => filter(!filtered)}>
          Decisions only
        </button>
      </div>
      <HistoryChart u={u} seek={seek} />

      {entries.map((e, i) => {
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
            key={u.mind.changes - i}
            className={'journalEvent ' + (e.kind === 'Decision' ? 'isDecision' : '')}
            onClick={() => seek(Math.round(e.time * hz))}
          >
            <time>{timecode(e.time)}</time>
            <Icon size={14} />
            <div>
              <b>{e.title}</b>
              <p>{e.detail}</p>
            </div>
          </button>
        )
      })}
      {!entries.length && <p>Waiting for a decision.</p>}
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
  const reviewing = reviewTabs.includes(tab)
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
            · {u.trait}
            {b.commander(u.side) === u ? ' · Leader' : ''}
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
                        {roleSuffix(b, v)}
                        {v.evacuatedAt != null
                          ? ' · Evacuated'
                          : v.human.surrendered
                            ? ' · Surrendered'
                            : v.down
                              ? ' · Down'
                              : ''}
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
        {['Intent', 'Contacts', 'Team', ...(b.revision >= 22 ? ['People'] : [])].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => open(t)}>
            {t}
            {t === 'Contacts' && u.mind.contacts.length > 0 && (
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
            <button key={t} aria-pressed={tab === t} onClick={() => open(t)}>
              {t}
            </button>
          ))}
        </nav>
      )}
      {/* Stepping to a new event clears any previous shot selection and scroll position. */}
      <div className="mindScroll" key={tab + u.s.id + '/' + review?.sequence}>
        {tab === 'Intent' ? (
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
        ) : tab === 'People' ? (
          <BattlePeople b={b} u={u} seek={seek} choose={choose} />
        ) : tab === 'Team' ? (
          <TeamRadio seek={seek} u={u} b={b} choose={choose} signal={signal} trace={trace} />
        ) : tab === 'Shots' ? (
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
        ) : tab === 'Analysis' ? (
          <Analysis u={u} seek={seek} showRoute={showRoute} marked={marked} />
        ) : tab === 'History' ? (
          <Journal
            u={u}
            seek={(t) => {
              seek(t)
              setTab('Intent')
            }}
          />
        ) : (
          <>
            {!perception && (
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

function BattlePeople({ b, u, seek, choose }: Props & { seek: Seek; choose: (v: Unit) => void }) {
  const state = u.social
  if (!state) return <div className="mindSection">No field assessment for this casualty.</div>
  const allies = b.units.filter((v) => v !== u && v.side === u.side && v.social && !v.reserve)
  return (
    <div className="peopleReview">
      <div className="mindSection">
        <div className="mindLine">
          <label>{u.trait}</label>
          <span>
            {state.events.length} {state.events.length === 1 ? 'interaction' : 'interactions'}
          </span>
        </div>
        <div className="tendencyGrid">
          {dimensions.map((k) => (
            <span key={k}>
              {k} <b>{state.values[k]}</b>
            </span>
          ))}
        </div>
        {u.impressions?.habit ? (
          <p>
            <b>Habit · {u.impressions.habit}</b>
            <br />
            {habits[u.impressions.habit].effect}
          </p>
        ) : (
          <p>{dispositionText(state.values)}</p>
        )}
        {b.revision >= 57 && (
          <p>
            {identityOf(u.s).values.join(' · ')} · likes {identityOf(u.s).likes.join(' and ')}
            {b.revision >= 61 && u.s.identity
              ? '. In the field this manner changes who he watches, how far he will go to give aid, and whether strain keeps him in cover.'
              : ''}
          </p>
        )}
        {u.s.promiseEffect && <p>{promiseSummary(u.s.promiseEffect)}</p>}
      </div>
      {u.reflection &&
      (u.s.outlook?.traces.length ||
        u.s.outlook?.strain ||
        (b.revision >= 27 && u.s.sleep) ||
        u.reflection.events.length) ? (
        <div className="mindSection">
          <div className="mindLine">
            <label>Outlook</label>
            <span>
              Strain {u.s.outlook?.strain ?? 0}
              {nerveCost(u) ? ' · Nerve −' + nerveCost(u) : ''}
            </span>
          </div>
          {b.revision >= 27 && u.s.sleep && (
            <p>
              Sleep debt · {u.s.sleep.debt} h {u.s.sleep.cover != null ? ' · Watch covered' : ''}
            </p>
          )}
          <p>{u.s.outlook?.traces.map(nameOf).join(' / ')}</p>

          {u.reflection.events
            .slice()
            .reverse()
            .map((e, i) => (
              <button
                key={i}
                className="interactionRow reactionRow"
                onClick={() => seek(Math.round(e.time * hz))}
              >
                <time>{timecode(e.time)}</time>
                <b>{e.kind}</b>
                <span>{e.detail}</span>
              </button>
            ))}
        </div>
      ) : null}
      {u.study && !!(u.study.events.length || u.s.prepared?.length || u.s.course || u.s.setback) && (
        <div className="mindSection">
          <div className="mindLine">
            <label>Field school</label>
            <span>{u.study.events.length} recorded</span>
          </div>
          {u.s.prepared?.map((p) => (
            <p key={p.drill}>
              <b>
                {p.drill} · {stages[p.level]}
              </b>
              <br />
              {p.source}
            </p>
          ))}
          {u.s.setback && <p>{concernText(u.s.setback)}</p>}
          {u.s.course && (
            <p>
              Studying {u.s.course.drill} ·{' '}
              {allies.find((v) => v.s.id === u.s.course?.mentor)?.s.name ??
                (u.s.course.mentor == null ? 'Independent' : 'Mentor absent')}
            </p>
          )}
          {u.study.events
            .slice()
            .reverse()
            .map((e, i) => (
              <button key={i} className="interactionRow" onClick={() => seek(Math.round(e.time * hz))}>
                <time>{timecode(e.time)}</time>
                <b>
                  {e.kind} · {e.drill}
                </b>
                <span>{e.detail}</span>
              </button>
            ))}
        </div>
      )}
      {state.events.length > 0 && (
        <div className="mindSection">
          <div className="mindLine">
            <label>Interactions</label>
          </div>
          {state.events
            .slice()
            .reverse()
            .map((e, i) => (
              <button key={i} className="interactionRow" onClick={() => seek(Math.round(e.time * hz))}>
                <time>{timecode(e.time)}</time>
                <b>{e.kind}</b>
                <span>{e.text}</span>
              </button>
            ))}
        </div>
      )}
      {state.links && allies.some((v) => linkLabel(state.links?.[v.s.id])) && (
        <div className="mindSection">
          <div className="mindLine">
            <label>Working relationships</label>
            <span>At deployment</span>
          </div>
          {allies.map((v) => {
            const link = state.links?.[v.s.id]
            const kind = linkLabel(link)
            return (
              kind && (
                <p key={v.s.id}>
                  <b>
                    {last(v.s)} · {kind}
                  </b>
                  {link?.plan && ' · ' + link.plan.left + ' left'}
                  <br />
                  {linkText[kind]}
                </p>
              )
            )
          })}
        </div>
      )}
      {!!u.impressions?.memories.length && (
        <div className="mindSection">
          <div className="mindLine">
            <label>Prior experience</label>
            <span>At deployment</span>
          </div>
          {u.impressions.memories.map((m) => (
            <p key={m.kind + m.peer}>
              <b>
                {m.name} · {m.kind}
              </b>{' '}
              · {origin(m)}
              <br />
              {memories[m.kind].effect} {m.discussed && 'Discussed · Half strength.'}
            </p>
          ))}
        </div>
      )}
      <div className="mindSection">
        <div className="mindLine">
          <label>{last(u.s)}’s perspective</label>
          <span>Trust / Bond</span>
        </div>
        {allies.map((v) => {
          const n = confidenceIn(u, v.s.id),
            delta = n - reputation(u.s, v.s.id)
          return (
            <button className="perspective" key={v.s.id} onClick={() => choose(v)}>
              <span>
                {last(v.s)}
                {v.slot === (u.s.buddy ?? u.slot ^ 1) ? ' · Partner' : ''} ↗
              </span>
              <small>{delta ? signed(delta) : ''}</small>
              <b>
                {n}% / {bond(b, u, v)}%
              </b>
            </button>
          )
        })}
      </div>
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
            {(medical ? medicalStops : stops)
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
                (s) =>
                  !terrainStop(s) ||
                  (s === 'floor change' ? b.paths.stairs.length > 0 : !!b.environment),
              )
              .filter(
                (s) =>
                  !medicalStops.includes(s) ||
                  (s === 'rescue'
                    ? b.revision >= 40
                    : s === 'evacuation'
                      ? b.revision >= 13
                      : b.revision >= 14),
              )
              .map((s) => (
                <option key={s} value={s}>
                  Next {s}
                </option>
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
