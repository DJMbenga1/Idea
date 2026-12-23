import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight, Radio, Volume2, VolumeX } from 'lucide-react'
import { offers } from './campaign'
import { active } from './management'
import { clamp, date, type Mission } from './model'
import {
  band,
  broadcast,
  fieldNote,
  hasWire,
  listen,
  localSpot,
  lower,
  onAir,
  outlook,
  previous,
  reception,
  sourceFor,
  stations,
  upper,
  type Station,
} from './shortwave'
import { ReceiverAudio } from './receiverAudio'
import type { UI } from './ui'
import './receiver.css'

function SignalMeter({ strength }: { strength: number }) {
  return (
    <svg viewBox="0 0 178 86" aria-hidden="true" className="signalMeter">
      <path d="M14 45Q89 -7 164 45" stroke="#4b3824" fill="none" strokeWidth="1.3" />
      <path d="M122 24Q146 31 164 45" stroke="#972e20" strokeWidth="4" fill="none" />
      {Array.from({ length: 31 }, (_, i) => (
        <path
          key={i}
          transform={'rotate(' + (i - 15) * 2.35 + ' 89 144)'}
          d={'M89 20v' + (i % 3 === 0 ? 9 : 4)}
          stroke={i > 20 ? '#912415' : '#3f3021'}
          strokeWidth={i % 3 === 0 ? 1.8 : 0.9}
        />
      ))}
      {[1, 3, 5, 7, 9, '+20'].map((n, i) => (
        <text
          key={n}
          x={89}
          y={41}
          textAnchor="middle"
          fontWeight="bold"
          fontSize="12"
          fill={i === 5 ? '#8b261b' : '#302418'}
          transform={'rotate(' + (i * 12 - 30) + ' 89 144)'}
        >
          {n}
        </text>
      ))}
      <text
        x="89"
        y="71"
        fill="#463523"
        textAnchor="middle"
        fontWeight="bold"
        fontSize="12"
        letterSpacing="2"
      >
        SIGNAL
      </text>
      <path
        className="meterArm"
        style={{ transform: 'rotate(' + (-32 + strength * 59) + 'deg)' }}
        d="M87 144L88.5 12H89.5L91 144Z"
        fill="#9d1f0f"
      />
    </svg>
  )
}

function Receiver({
  khz,
  tune,
  headline,
  muted,
  notice,
}: {
  muted?: boolean
  khz: number
  tune: (n: number) => void
  headline: ReturnType<typeof broadcast>['key']
  notice: ReturnType<typeof broadcast>['notice']
}) {
  const { strength, station } = reception(khz)
  const [sound, play] = useState<ReceiverAudio>()
  const [volume, gain] = useState(52)
  const [error, fail] = useState(false)
  const rail = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; khz: number } | null>(null)
  useEffect(() => () => sound?.close(), [sound])
  useEffect(() => sound?.tune(khz, headline, notice), [sound, khz, headline, notice])
  useEffect(() => sound?.volume(muted ? 0 : volume), [sound, volume, muted])
  useEffect(() => {
    const node = rail.current!
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || e.metaKey || !e.deltaY) return
      e.preventDefault()
      tune(khz - Math.sign(e.deltaY) * (e.shiftKey ? 5 : 1))
    }
    function keys(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        document.querySelector('dialog[open], [role=dialog]:not(:has(.receiver))')
      )
        return
      if (e.target instanceof HTMLInputElement && e.target.classList.contains('speakerVolume')) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        tune(khz + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 5 : 1))
      }
    }
    node.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', keys)
    return () => {
      node.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', keys)
    }
  }, [khz, tune])
  function toggle() {
    if (sound) {
      play(undefined)
      return
    }
    try {
      play(new ReceiverAudio())
      fail(false)
    } catch {
      fail(true)
    }
  }
  return (
    <div className="receiver" ref={rail}>
      {[0, 1, 2, 3].map((i) => (
        <i className={'bolt bolt' + i} key={i} />
      ))}
      <div className="radioPlate">
        <b>BR–86</b>
        <span>HF COMMUNICATIONS RECEIVER</span>
        <span className="spacer" />
        <span>AM &nbsp; / &nbsp; 49 m</span>
        <span className={'carrier' + (station ? ' locked' : '')}>{station ? 'TUNED' : 'SEARCH'}</span>
      </div>
      <div className="instruments">
        <SignalMeter strength={strength} />
        <div className="bandGlass">
          <div className="scaleMarks" aria-hidden="true">
            {Array.from({ length: 61 }, (_, n) => (
              <span key={n} style={{ left: (n / 60) * 100 + '%' }}>
                {n % 10 === 0 && <b>{lower + n * 5}</b>}
              </span>
            ))}
            {band.map((s) => (
              <i
                key={s}
                style={{ left: ((stations[s].frequency - lower) / (upper - lower)) * 100 + '%' }}
              />
            ))}
            <em
              className="tuningNeedle"
              style={{ left: ((khz - lower) / (upper - lower)) * 100 + '%' }}
            />
          </div>
          <input
            aria-label="Frequency in kilohertz"
            type="range"
            min={lower}
            max={upper}
            step={1}
            value={khz}
            onChange={(e) => tune(+e.target.value)}
          />
        </div>
        <output className="digitalDial" aria-label="Frequency">
          {(khz / 1000).toFixed(3)} <small>MHz</small>
        </output>
        <div className="knobGroup">
          <button onClick={() => tune(khz - 1)} aria-label="Tune down" disabled={khz <= lower}>
            <ChevronLeft size={19} />
          </button>
          <div
            className="tuningKnob"
            title="Drag horizontally or use the wheel to tune"
            aria-hidden="true"
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, khz }
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onLostPointerCapture={() => (drag.current = null)}
            onPointerMove={(e) => {
              const p = drag.current
              if (p) tune(p.khz + Math.round(e.clientX - p.x))
            }}
            style={{ transform: 'rotate(' + (khz - lower) * 3 + 'deg)' }}
          />
          <button onClick={() => tune(khz + 1)} aria-label="Tune up" disabled={khz >= upper}>
            <ChevronRight size={19} />
          </button>
        </div>
        <div className="speakerGrille" aria-hidden="true" />
      </div>
      <div className="presets">
        <button aria-pressed={!!sound} className="speakerKey" onClick={toggle} disabled={error}>
          {sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
          {error ? 'No audio' : sound ? 'Mute audio' : 'Play audio'}
        </button>
        {band.map((key, i) => {
          const s = stations[key]
          return (
            <button key={key} aria-pressed={station === key} onClick={() => tune(s.frequency)}>
              <span>0{i + 1}</span>
              {s.name}
              <b>{s.frequency}</b>
            </button>
          )
        })}
        <label>
          VOL
          <input
            type="range"
            className="speakerVolume"
            aria-label="Speaker volume"
            min={0}
            max={100}
            value={volume}
            onChange={(e) => gain(+e.target.value)}
          />
        </label>
      </div>
    </div>
  )
}

function DutyWatch({
  ui,
  list,
  khz,
  station,
  retune,
}: {
  ui: UI
  list: Mission[]
  khz: number
  station?: Station
  retune: (v: number) => void
}) {
  const { c } = ui
  const watch = onAir(c)
  const target = watch ?? station
  const local = localSpot(c, list)
  const files = target === 'Orna' ? [local] : list.filter((m) => m.client === target)
  const cable = c.inbox.findIndex((m) => active(m) && m.dispatch?.kind === 'weather')
  return (
    <section className="watchDesk">
      <div className="watchTop">
        <b>Listening watch</b>
        <span>{watch ? 'LOGGED / ' + stations[watch].frequency + ' kHz' : 'ONE PER DAY'}</span>
      </div>
      <div className="watchText">
        {target ? (
          <>
            <h3>{stations[target].source}</h3>
            {!watch && (
              <p>
                {target === 'Orna'
                  ? 'Get a road crew’s patrol count and approach at ' +
                    local.location +
                    ', plus wind and front forecasts across the district.'
                  : files.length
                    ? 'Check enemy numbers, weapons, specialists and approach for ' +
                      target +
                      ' assignments.'
                    : 'No contracts from this office during your current commitment.'}
              </p>
            )}
            {files.map((m) => (
              <button className="stationFile" key={m.seed} onClick={() => ui.brief(m)}>
                <div>
                  <b>
                    {m.location} · {m.client}
                  </b>
                  <small>{sourceFor(c, m) ? fieldNote(m) : m.name + ' · Open briefing'}</small>
                </div>
                <ArrowUpRight size={17} />
              </button>
            ))}
            {watch === 'Orna' && <p>District forecast received. See reports in Contracts [3].</p>}
            {watch && watch !== station && (
              <button className="returnWatch" onClick={() => retune(stations[watch].frequency)}>
                Retune to {stations[watch].name} ↗
              </button>
            )}
            {cable >= 0 && (
              <button className="weatherCable" onClick={() => ui.read(cable)}>
                Inbox · The line to Orna Hill ↗
              </button>
            )}
            {!watch && files.length > 0 && (
              <button className="logWatch" onClick={() => ui.change((d) => listen(d, khz, offers(d)))}>
                Assign today’s watch · {target === 'Orna' ? 'Orna' : target} <ArrowUpRight size={17} />
              </button>
            )}
          </>
        ) : (
          <p>Tune to a marked frequency to assign the watch.</p>
        )}
      </div>
    </section>
  )
}

export function Shortwave({ ui, initial, muted }: { ui: UI; initial?: Station; muted?: boolean }) {
  const { c } = ui
  const [khz, set] = useState(() => stations[onAir(c) ?? initial ?? 'Orna'].frequency)
  const tune = (v: number) => set(clamp(v, lower, upper))
  const list = offers(c)
  const { station, nearest } = reception(khz)
  const report = broadcast(c, nearest)
  return (
    <div className="shortwave">
      <Receiver
        key={c.day}
        muted={muted}
        khz={khz}
        tune={tune}
        headline={report.key}
        notice={report.notice}
      />
      <div className="monitorLog">
        <section className="stationText">
          <div className="watchTop">
            <b>
              <Radio size={17} /> Morning broadcast
            </b>
            <span>{date(c.day)} &nbsp; 0600Z</span>
          </div>
          <div className="watchText">
            {station ? (
              <>
                <div className="transmitter">
                  <h3>{stations[station].name}</h3>
                  <span>{stations[station].desk}</span>
                </div>
                <p className="spoken">“{report.text}”</p>
                <div className="fieldReturn">
                  <label>Company log</label>
                  {previous(c)}
                </div>
              </>
            ) : (
              <>
                <h3>Between stations</h3>
                <p>
                  Use the tuning knob, wheel or arrow keys to follow the signal meter. The three preset
                  keys tune directly.
                </p>
              </>
            )}
          </div>
        </section>
        <DutyWatch ui={ui} station={station} khz={khz} list={list} retune={tune} />
      </div>
      <div className="dialHelp">
        <span>← → or wheel to tune · Shift for 5 kHz</span>
        <span>
          {hasWire(c)
            ? 'Weather wire through ' + date(c.management.wireUntil! - 1)
            : 'Listen freely · Your watch lasts until morning'}
        </span>
      </div>
    </div>
  )
}

export function ReceptionNote({ ui, m }: { ui: UI; m: Mission }) {
  const { c } = ui
  const source = sourceFor(c, m)
  return (
    <div className="receptionNote">
      <small>Field conditions · {outlook(c, m)}</small>
      {m.patrol &&
        (source ? (
          <b>
            {source} watch · {fieldNote(m)}
          </b>
        ) : onAir(c) ? (
          <small>Patrol approach unknown · Watch assigned elsewhere</small>
        ) : (
          <button onClick={() => ui.go('Shortwave')}>[T] Shortwave · Check patrol reports ↗</button>
        ))}
    </div>
  )
}
