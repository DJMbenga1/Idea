import { useState } from 'react'
import {
  MapPin,
  ArrowLeftRight,
  ChevronDown,
  Crosshair,
  Eye,
  Ear,
  Radio,
  History,
  X,
} from 'lucide-react'
import { distance } from './arena'
import { last } from './model'
import { bearing, certainty, currentContact, spread, tag, type Contact } from './perception'
import { rainNoise, stepRange } from './acoustics'
import { masking, footRange, levelLabel, type Observation } from './evidence'
import { timecode } from './analysis'
import { hz, type Unit, type Battle } from './sim'

type Seek = (tick: number) => void
const icons = { Radio, Sound: Ear, Sight: Eye }
export function Listening({ b, u, now, seek }: { b: Battle; u: Unit; now: number; seek: Seek }) {
  const env = b.revision >= 18 ? b.environment : undefined
  const wet = env && rainNoise(env, u)
  const loss = masking(u, now)
  const hearing = env ? stepRange(env, u, now) : footRange(u, now)
  return (
    <div className="hearing">
      <div className="mindLine">
        <label>
          <Ear size={14} />
          Hearing
        </label>
        <span>
          {loss > 0.01 ? (wet ? 'Gunfire + rain' : 'Masked by gunfire') : wet ? 'Rain masking' : 'Clear'}
        </span>
      </div>
      <div className="earScale">
        {Array.from({ length: 24 }, (_, i) => (
          <i key={i} className={i < Math.round(24 * (1 - loss) * (wet ? 0.68 : 1)) ? 'audible' : ''} />
        ))}
      </div>
      <div className="mindLine">
        <span>Standing footsteps · {env ? 'unobstructed' : 'open ground'}</span>
        <b>~{hearing.toFixed(1)} m</b>
      </div>
      {env && (
        <>
          <p className="explain">
            Press H for the amber footstep range on this floor. Sounds give an estimate until someone
            sees the source.
          </p>
          {u.mind.heard.length > 0 && (
            <div className="soundLog">
              <label>Recent sounds</label>
              {u.mind.heard.map((s, i) => (
                <button
                  key={i}
                  title="Replay this sound estimate"
                  onClick={() => seek(Math.round(s.time * hz))}
                >
                  <time>{timecode(s.time)}</time>
                  <Ear size={14} />
                  <span>
                    <b>
                      {s.cue} · {bearing(s.origin, s)}
                    </b>
                    <small>
                      ~{Math.round(distance(s.origin, s))} m · ±{s.error.toFixed(1)} m
                      {s.muffled && s.cue !== 'Muffled shots' ? ' · muffled' : ''}
                      {s.rain ? ' · rain' : ''}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Trail({
  events,
  seek,
}: {
  events: Observation[]
  seek: (time: number, number: number) => void
}) {
  return (
    <div className="evidenceTrail">
      {events.map((e, i) => {
        const Icon = icons[e.source]
        const delayed = e.source === 'Radio' && e.time - e.observed > 0.01
        return (
          <button
            key={i}
            className={'clue ' + e.source}
            onClick={() => seek(e.time, e.number)}
            title="Replay this observation"
          >
            <time>{timecode(e.time)}</time>
            <Icon size={14} />
            <div>
              <b>
                {e.label}
                {levelLabel(e)}
              </b>
              <small>
                {e.precision
                  ? '±' + e.precision.toFixed(1) + ' m · ' + Math.round(e.confidence * 100) + '%'
                  : 'In sight'}
                {delayed ? ' · ' + (e.time - e.observed).toFixed(1) + 's delay' : ''}
              </small>
            </div>
          </button>
        )
      })}
    </div>
  )
}
function Priority({ c }: { c: Contact }) {
  return (
    <details className="weightDetail">
      <summary>Threat priority · {c.priority.toFixed(1)}</summary>
      <div className="reasonDetail">
        {Object.entries(c.reasons)
          .filter(([, v]) => Math.abs(v) > 0.01)
          .map(([key, v]) => (
            <div key={key}>
              <span>{key}</span>
              <b className={v < 0 ? 'red' : ''}>
                {v > 0 ? '+' : ''}
                {v.toFixed(1)}
              </b>
            </div>
          ))}
        <small>Scores at the last assessment. Visible contacts take priority.</small>
      </div>
    </details>
  )
}
export function ContactBook({
  u,
  list,
  now,
  seek,
  plotted,
  plot,
}: {
  u: Unit
  list: Contact[]
  now: number
  seek: Seek
  plotted?: number
  plot: (n: number) => void
}) {
  const [opened, open] = useState<number>()
  const archive = u.mind.archive
  const toggle = (n: number) => {
    if (plotted != null) plot(plotted)
    open(n === opened ? undefined : n)
  }
  const map = (n: number) => (
    <button className="mapClues" aria-pressed={plotted === n} onClick={() => plot(n)}>
      <MapPin size={13} />
      {plotted === n ? 'Close evidence map' : 'Map evidence'}
    </button>
  )
  const review = (time: number, n: number) => {
    open(n)
    seek(Math.round(time * hz))
  }
  return (
    <>
      <div className="mindSection">
        <div className="mindLine">
          <label>{u.down ? 'Last observations' : 'Contact memory'}</label>
          <span>
            {list.length} {list.length === 1 ? 'track' : 'tracks'}
          </span>
        </div>
        <p className="explain">
          {list.length
            ? 'Open a contact to see its priority and replay the evidence.'
            : 'No active tracks. Sightings, sounds and radio reports appear here.'}
        </p>
        {list.map((c) => {
          const Icon = icons[c.source],
            visual = c.visible,
            conf = certainty(c, now)
          const active = c.number === u.mind.primary,
            expanded = opened === c.number
          return (
            <div key={c.number} className={'contactRow ' + (visual ? 'visual' : '')}>
              <button
                className="trackButton"
                aria-label={'Inspect contact ' + tag(c)}
                aria-expanded={expanded}
                onClick={() => toggle(c.number)}
              >
                <span className="contactTop">
                  <Icon size={15} />
                  <strong>{tag(c)}</strong>
                  <b>{c.cue}</b>
                  {active && <Crosshair size={14} aria-label="Focus" />}
                  <span className="spacer" />
                  <span>{visual ? 'In sight' : (now - c.at).toFixed(1) + 's ago'}</span>
                  <ChevronDown size={13} />
                </span>
                <span className="contactInfo">
                  <span>
                    {c.source === 'Sight' && !visual ? 'Last seen' : c.source} · {bearing(u, c)} ·{' '}
                    {visual ? '' : '~'}
                    {Math.round(distance(u, c))} m{levelLabel(c)}
                  </span>
                  <span>{visual ? 'Confirmed' : '±' + spread(c, now).toFixed(1) + ' m'}</span>
                </span>
                <span className="trackCertainty">
                  <span>
                    <i style={{ width: 100 * conf + '%' }} />
                  </span>
                  {Math.round(conf * 100)}% certainty
                </span>
              </button>
              {expanded && (
                <div className="trackInfo">
                  <Priority c={c} />
                  {map(c.number)}
                  <Trail events={c.trail} seek={review} />
                </div>
              )}
            </div>
          )
        })}
      </div>
      {!!archive.length && (
        <div className="mindSection closedTracks">
          <div className="mindLine">
            <label>
              <History size={14} />
              Closed tracks
            </label>
            <span>Last {archive.length}</span>
          </div>
          {archive.map((a) => (
            <div key={a.number}>
              <button
                className="archiveButton"
                aria-expanded={opened === a.number}
                onClick={() => toggle(a.number)}
              >
                <b>#{String(a.number).padStart(2, '0')}</b>
                {a.reason}
                <span className="spacer" />
                <time>{timecode(a.at)}</time>
                <ChevronDown size={13} />
              </button>
              {opened === a.number && (
                <div className="trackInfo">
                  <button className="filter" onClick={() => review(a.at, a.number)}>
                    Review closure
                  </button>
                  {map(a.number)}
                  <Trail events={a.trail} seek={review} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  )
}

function summary(u: Unit) {
  const c = currentContact(u)
  return [
    u.mind.current || u.state,
    u.down ? '—' : u.mind.contacts.filter((c) => c.visible).length,
    u.down
      ? '—'
      : c
        ? (c.source === 'Sight' && !c.visible ? 'Last seen' : c.source) + ' · ' + bearing(u, c)
        : 'None',
    Math.round(u.stress) + '%',
    Math.round(u.fatigue) + '%',
    u.mag + ' / ' + u.ammo,
  ]
}
export function Compare({
  b,
  u,
  other,
  setPartner,
  swap,
}: {
  b: Battle
  u: Unit
  other?: Unit
  setPartner: (id?: number) => void
  swap: () => void
}) {
  const a = summary(u),
    d = other && summary(other)
  return (
    <div className="compare">
      <div className="mindLine">
        <label>
          <ArrowLeftRight size={14} />
          Compare
        </label>
        <select
          value={other?.s.id ?? ''}
          aria-label="Compare with soldier"
          onChange={(e) => setPartner(e.target.value === '' ? undefined : +e.target.value)}
        >
          <option value="">Select soldier</option>
          {b.units.map((v) =>
            v === u ? null : (
              <option key={v.s.id} value={v.s.id}>
                {v.side ? 'Red' : 'Gold'} · {v.s.name}
              </option>
            ),
          )}
        </select>
        {other && (
          <button aria-label="Close comparison" onClick={() => setPartner(undefined)}>
            <X size={14} />
          </button>
        )}
      </div>
      {other && d && (
        <>
          <div className="compareGrid">
            <div>
              <small>{timecode(b.time)}</small>
              <b className={u.side ? 'red' : 'gold'}>{last(u.s)}</b>
              <b className={other.side ? 'red' : 'gold'}>{last(other.s)}</b>
            </div>
            {['Intent', 'Visible', 'Focus', 'Stress', 'Fatigue', 'Ammo'].map((title, i) => (
              <div key={title}>
                <span>{title}</span>
                <span>{a[i]}</span>
                <span>{d[i]}</span>
              </div>
            ))}
          </div>
          <button className="swapView" onClick={swap}>
            <ArrowLeftRight size={13} />
            Switch to {last(other.s)}
          </button>
        </>
      )}
    </div>
  )
}
