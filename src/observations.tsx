import { useState } from 'react'
import { MapPin, ArrowLeftRight, ChevronDown, Crosshair, Eye, Ear, Radio, X } from 'lucide-react'
import { distance } from './arena'
import { last } from './model'
import { bearing, certainty, currentContact, spread, tag, type Contact } from './perception'
import { stepRange } from './acoustics'
import { masking, footRange, levelLabel, type Observation } from './evidence'
import { timecode } from './analysis'
import { hz, type Unit, type Battle } from './sim'

type Seek = (tick: number) => void
const icons = { Radio, Sound: Ear, Sight: Eye }
const recentSounds = 2
export function Listening({ b, u, now, seek }: { b: Battle; u: Unit; now: number; seek: Seek }) {
  const env = b.revision >= 18 ? b.environment : undefined
  const wet = env?.exposedRain(u) ?? 0
  const loss = masking(u, now)
  const range = Math.round(env ? stepRange(env, u, now) : footRange(u, now))
  const masked = loss > 0.01 ? (wet ? 'Gunfire + rain' : 'Masked by gunfire') : wet ? 'Rain' : ''
  const sound = (s: Unit['mind']['heard'][number], i: number) => (
    <button key={i} title="Replay this sound estimate" onClick={() => seek(Math.round(s.time * hz))}>
      <time>{timecode(s.time)}</time>
      <Ear size={14} />
      <span>
        <b>
          {s.cue} · {bearing(s.origin, s)}
        </b>
        <small>
          ~{Math.round(distance(s.origin, s))} m
          {s.muffled && s.cue !== 'Muffled shots' ? ' · Muffled' : ''}
        </small>
      </span>
    </button>
  )
  return (
    <div className="hearing">
      <div className="mindLine">
        <label>
          <Ear size={14} />
          Hearing
        </label>
        <span>
          {[masked, (range > 0 || !masked) && 'Footsteps to ~' + range + ' m']
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>
      {env && u.mind.heard.length > 0 && (
        <div className="soundLog">
          {u.mind.heard.slice(0, recentSounds).map(sound)}
          {u.mind.heard.length > recentSounds && (
            <details className="fieldNotes">
              <summary>Earlier sounds</summary>
              {u.mind.heard.slice(recentSounds).map(sound)}
            </details>
          )}
        </div>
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
      <summary>Threat priority</summary>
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
  const [showClosed, setShowClosed] = useState(false)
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
      <div className={'mindSection contactList' + (list.length || archive.length ? '' : ' empty')}>
        {!list.length && <p className="explain">No contacts</p>}
        {list.map((c) => {
          const Icon = icons[c.source],
            visual = c.visible && !u.down,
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
                  {active && !u.down && <Crosshair size={14} aria-label="Focus" />}
                  <span className="spacer" />
                  <span>
                    {visual ? 'In sight' : u.down ? timecode(c.at) : Math.round(now - c.at) + 's ago'}
                  </span>
                  <ChevronDown size={13} />
                </span>
                <span className="contactInfo">
                  <span>
                    {visual ? '' : c.source === 'Sight' ? 'Last seen · ' : c.source + ' · '}
                    {bearing(u, c)} · {visual ? '' : '~'}
                    {Math.round(distance(u, c))} m{levelLabel(c)}
                  </span>
                  {!visual && !u.down && <span>±{Math.max(1, Math.round(spread(c, now)))} m</span>}
                </span>
                {!visual && !u.down && (
                  <span className="trackCertainty">
                    <span>
                      <i style={{ width: 100 * conf + '%' }} />
                    </span>
                    {Math.round(conf * 100)}% certain
                  </span>
                )}
              </button>
              {expanded && (
                <div className="trackInfo">
                  {!u.down && <Priority c={c} />}
                  {map(c.number)}
                  <Trail events={c.trail} seek={review} />
                </div>
              )}
            </div>
          )
        })}
      </div>
      {!!archive.length && (
        <details
          className="mindSection fieldNotes closedTracks"
          open={showClosed || archive.some((a) => a.number === opened)}
          onToggle={(e) => setShowClosed(e.currentTarget.open)}
        >
          <summary>Closed tracks · {archive.length}</summary>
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
        </details>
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
            v === u || (v.down && v !== other) ? null : (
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
