import { useEffect, useMemo, useRef, useState } from 'react'
import { Volume2, VolumeX, X } from 'lucide-react'
import { channels, liaisonPreset, transmissions, type Preset } from './broadcast'
import { receive } from './fieldAudio'
import { Recon } from './recon'
import { cable, gridRef } from './liaison'
import { cash, date, places, type Mission } from './model'
import type { UI } from './ui'
import './fieldReceiver.css'

const muteKey = 'blackridge.receiver.muted'
function mutedAtStart() {
  try {
    return localStorage.getItem(muteKey) === '1'
  } catch {
    return false
  }
}
const wrap = (value: number, size: number) => (value + size) % size

function Scale({ preset, tune }: { preset: Preset; tune: (p: Preset) => void }) {
  const position = (dial: number) => ((dial - 30) * 100) / 60 + '%'
  return (
    <div className="tuningScale">
      <div className="ruler">
        {Array.from({ length: 61 }, (_, i) => (
          <i key={i} style={{ left: (100 * i) / 60 + '%' }}>
            {i % 10 === 0 && <b>{3 + i / 10}</b>}
          </i>
        ))}
        {channels.map((ch, i) => (
          <button
            key={ch.name}
            title={'Tune ' + ch.name}
            style={{ left: position(ch.dial) }}
            onClick={() => tune(i as Preset)}
          >
            {'0' + (i + 1)}
          </button>
        ))}
        <span className="dialPointer" style={{ left: position(channels[preset].dial) }} />
      </div>
    </div>
  )
}

export function Receiver({
  ui,
  close,
  job,
  map,
}: {
  ui: UI
  close: () => void
  job?: Mission
  map?: number
}) {
  const start = job ? liaisonPreset(job.client) : map != null ? 3 : 0
  const [preset, setPreset] = useState<Preset>(start)
  const calls = useMemo(() => transmissions(ui.c, preset), [ui.c, preset])
  const [index, select] = useState(() =>
    job
      ? Math.max(
          0,
          calls.findIndex((v) => v.order?.name === job.name),
        )
      : (map ?? 0),
  )
  const [muted, mute] = useState(mutedAtStart)
  const [repeat, replay] = useState(0)
  const [status, setStatus] = useState<'Receiving' | 'Filed' | 'Text only'>('Receiving')
  const [hidden, setHidden] = useState(document.hidden)
  const box = useRef<HTMLDialogElement>(null)
  const needle = useRef<SVGLineElement>(null)
  const audio = useRef<AudioContext | null>(null)
  const lastWheel = useRef(-Infinity)
  const { order, clip, words, detail, title, map: sector } = calls[index]
  const channel = channels[preset]
  function tune(next: Preset) {
    if (next === preset) return
    setPreset(next)
    select(next === 3 ? sector : 0)
  }
  function step(direction: number) {
    tune(wrap(preset + direction, channels.length) as Preset)
  }
  function message(step: number) {
    select((i) => wrap(i + step, calls.length))
  }
  function toggle() {
    mute(!muted)
    try {
      localStorage.setItem(muteKey, muted ? '0' : '1')
    } catch {
      /* Session only. */
    }
  }
  function play() {
    if (muted) toggle()
    replay((i) => i + 1)
  }
  function open() {
    ui.selectSector(sector)
    if (order) {
      if (job?.name === order.name) {
        close()
        return
      }
      ui.go('Contracts')
      ui.brief(order)
    } else ui.go('Map')
  }
  useEffect(() => {
    const dialog = box.current!
    dialog.showModal()
    dialog.focus()
    const update = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => {
      document.removeEventListener('visibilitychange', update)
      dialog.close()
      void audio.current?.close()
    }
  }, [])
  useEffect(() => {
    if (muted || hidden) return
    setStatus('Receiving')
    try {
      audio.current ??= new AudioContext()
      return receive(audio.current, clip, needle.current!, (ok) => setStatus(ok ? 'Filed' : 'Text only'))
    } catch {
      setStatus('Text only')
    }
  }, [clip, sector, repeat, muted, hidden])
  return (
    <dialog
      ref={box}
      role="dialog"
      aria-label="Field radio"
      className="fieldReceiver"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === box.current) close()
      }}
      onWheel={(e) => {
        if (!e.deltaY || e.ctrlKey || e.timeStamp - lastWheel.current < 180) return
        lastWheel.current = e.timeStamp
        step(Math.sign(e.deltaY))
      }}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return
        const key = e.key.toLowerCase()
        if (key === 'arrowright' || key === 'arrowleft') step(key === 'arrowright' ? 1 : -1)
        else if (key === 'arrowup' || key === 'arrowdown') message(key === 'arrowdown' ? 1 : -1)
        else if (e.repeat) return
        else if (key === 'r') close()
        else if (key === 'm') toggle()
        else if (key === ' ') play()
        else if (/^[1-5]$/.test(key)) tune((Number(key) - 1) as Preset)
        else return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <div className="receiverCase">
        <div className="mounts" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
        <header>
          <b>Blackridge &nbsp; / &nbsp; HF receiver</b>
          <span>Orna district · {date(ui.c.day)}</span>
          <button aria-label={muted ? 'Enable receiver sound' : 'Mute receiver'} onClick={toggle}>
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />} {muted ? 'Muted' : 'Sound'} [M]
          </button>
          <button aria-label="Close field radio" onClick={close}>
            <X size={20} /> Esc
          </button>
        </header>
        <div className="instrument">
          <svg viewBox="0 0 148 85" className="vuMeter" aria-label="Signal level">
            <path d="M14 39 Q69 -7 134 39" stroke="#483625" strokeWidth="1" fill="none" />
            <path d="M102 21 Q119 26 134 39" stroke="#ae3926" strokeWidth="4" fill="none" />
            {Array.from({ length: 21 }, (_, i) => (
              <path
                key={i}
                d={i % 5 === 0 ? 'M74 14v11' : 'M74 16v6'}
                transform={'rotate(' + (i * 4 - 40) + ' 74 108)'}
                stroke="#493822"
              />
            ))}
            <text x="74" y="50" textAnchor="middle">
              SIGNAL
            </text>
            <text x="74" y="67" textAnchor="middle">
              dB
            </text>
            <path d="M32 37l-8 0M115 37h8m-4-4v8" stroke="#332517" />
            <line ref={needle} x1="74" y1="108" x2="74" y2="12" stroke="#81341c" />
          </svg>
          <Scale preset={preset} tune={tune} />
          <button
            className="fieldTuningKnob"
            title="Next preset · Wheel to tune"
            aria-label="Next station"
            onClick={() => step(1)}
          >
            <span style={{ transform: 'rotate(' + (-115 + (channel.dial - 39) * 5) + 'deg)' }} />
          </button>
        </div>
        <div className="fieldPresets">
          {channels.map((v, i) => (
            <button key={v.name} aria-pressed={preset === i} onClick={() => tune(i as Preset)}>
              <i />
              {i + 1} &nbsp; {v.name}
            </button>
          ))}
        </div>
        <div className="reception">
          <header>
            <span>
              {(channel.dial / 10).toFixed(2)} MHz &nbsp; / &nbsp; {channel.name}
            </span>
            <span className="status">{muted ? 'Silent copy' : status}</span>
            <span>{order ? cable(order) : 'Log ' + (index + 1) + ' / ' + calls.length}</span>
          </header>
          <div className="copy">
            <figure>
              <Recon map={sector} />
              <figcaption>
                {places[sector]} &nbsp; / &nbsp; Grid {gridRef(sector)}
              </figcaption>
            </figure>
            <div aria-live="polite">
              <h3>{title}</h3>
              <p>“{words}”</p>
              <div>{detail}</div>
            </div>
          </div>
          <div className="receiverButtons">
            <button onClick={play}>[Space] Replay</button>
            {calls.length > 1 && (
              <>
                <button onClick={() => message(-1)} aria-label="Previous transmission">
                  ↑
                </button>
                {index + 1} / {calls.length}
                <button onClick={() => message(1)} aria-label="Next transmission">
                  ↓
                </button>
              </>
            )}
            <button onClick={open}>
              {order ? 'Review contract · ' + cash(order.pay) : 'Open sector map'} &gt;
            </button>
          </div>
        </div>
        <footer>
          ← → &nbsp; Tune / Wheel &nbsp; &nbsp; ↑ ↓ &nbsp; Traffic{' '}
          <span>BR–86 &nbsp; · &nbsp; SET 05</span>
        </footer>
      </div>
    </dialog>
  )
}
