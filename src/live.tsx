import { useEffect, useState, useRef } from 'react'
import {
  Pause,
  Play,
  ZoomIn,
  ZoomOut,
  Maximize,
  ArrowRight,
  Radio,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { draw, type Camera } from './view'
import { Battle, captureTime, hz, limit, type Unit, tick, resume } from './sim'
import { clock, last, clamp, type RecordBattle, type Order } from './model'
import { Avatar, Modal, modes, explanation } from './ui'
import './live.css'

function gunshot(ctx: AudioContext, side: number) {
  const n = ctx.sampleRate * 0.24,
    buf = ctx.createBuffer(1, n, ctx.sampleRate),
    data = buf.getChannelData(0)
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * Math.exp((-i * 10) / n) * 0.39
  const source = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter()
  filter.frequency.value = side ? 550 : 1100
  source.buffer = buf
  source.connect(filter)
  filter.connect(ctx.destination)
  source.start()
}
export function Live({
  record,
  replay,
  finish,
  save,
}: {
  record: RecordBattle
  replay: boolean
  finish: (b: Battle) => void
  save: (r: RecordBattle) => void
}) {
  const [b] = useState(() => resume(record, replay))
  const [speed, setSpeed] = useState(1),
    [paused, pause] = useState(!replay && record.tick > 0)
  const [confirm, ask] = useState(false),
    [focus, follow] = useState<Unit>()
  const [audio, sound] = useState<AudioContext>()
  const [, refresh] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null),
    camera = useRef<Camera>({ x: 50, y: 25, zoom: 1 })
  const initial = useRef(record)
  const update = () => refresh((t) => t + 1)
  const checkpoint = () => {
    if (!replay) save({ plan: b.plan, commands: b.orders.map((o) => ({ ...o })), tick: b.tick })
  }
  function zoom(f: number) {
    const cam = camera.current
    cam.zoom = clamp(cam.zoom * f, 1, 4)
    update()
  }
  function reset() {
    follow(undefined)
    camera.current = { x: 50, y: 25, zoom: 1 }
    update()
  }
  function command(order: Order) {
    if (order === 'Withdraw') {
      ask(true)
      return
    }
    if (b.command(order)) {
      checkpoint()
      update()
    }
  }
  function advance(n: number) {
    for (let i = 0; i < n && !b.outcome; i++) tick(b, initial.current)
  }
  function skip() {
    advance(limit * hz)
    checkpoint()
    update()
  }
  useEffect(() => {
    const el = canvas.current!,
      points = new Map<number, number[]>()
    function wheel(e: WheelEvent) {
      e.preventDefault()
      zoom(Math.exp(-e.deltaY * 0.0015))
    }
    function down(e: PointerEvent) {
      el.setPointerCapture(e.pointerId)
      points.set(e.pointerId, [e.clientX, e.clientY])
    }
    function move(e: PointerEvent) {
      const p = points.get(e.pointerId)
      if (!p) return
      const cam = camera.current,
        s = Math.min(el.clientWidth / 100, el.clientHeight / 50) * cam.zoom
      const q = [...points].find(([id]) => id !== e.pointerId)?.[1]
      if (q)
        zoom(
          Math.hypot(e.clientX - q[0], e.clientY - q[1]) /
            Math.max(1, Math.hypot(p[0] - q[0], p[1] - q[1])),
        )
      else {
        follow(undefined)
        cam.x -= (e.clientX - p[0]) / s
        cam.y -= (e.clientY - p[1]) / s
      }
      points.set(e.pointerId, [e.clientX, e.clientY])
    }
    function up(e: PointerEvent) {
      points.delete(e.pointerId)
    }
    function space(e: KeyboardEvent) {
      if (e.code === 'Space' && !e.repeat && !confirm && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        pause((v) => !v)
      }
    }
    el.addEventListener('wheel', wheel, { passive: false })
    el.onpointerdown = down
    el.onpointermove = move
    el.onlostpointercapture = up
    window.addEventListener('keydown', space)
    return () => {
      el.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', space)
    }
  }, [confirm])
  useEffect(() => {
    let frame = 0,
      t = performance.now(),
      acc = 0,
      lastUI = -1000,
      saved = b.tick
    function loop(now: number) {
      if (!paused && !confirm && !document.hidden && !b.outcome) {
        acc += Math.min(0.15, (now - t) / 1000) * speed * hz
        const n = Math.floor(acc)
        acc -= n
        const shots = b.units.reduce((a, u) => a + u.shots, 0)
        advance(n)
        if (audio && shots !== b.units.reduce((a, u) => a + u.shots, 0))
          gunshot(audio, b.traces.at(-1)?.side ?? 0)
        if (b.tick - saved > 2 * hz || b.outcome) {
          checkpoint()
          saved = b.tick
          if (b.outcome) update()
        }
      }
      t = now
      if (now - lastUI > 95 && ((!paused && !b.outcome) || lastUI < 0)) {
        update()
        lastUI = now
      }
      if (canvas.current) draw(canvas.current, b, camera.current, focus)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    const store = () => checkpoint()
    window.addEventListener('pagehide', store)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pagehide', store)
    }
  }, [speed, paused, confirm, focus, audio])
  useEffect(
    () => () => {
      audio?.close()
    },
    [audio],
  )
  const done = b.outcome
  return (
    <div className="live">
      <div className="liveHead">
        <div>
          <label className="gold">
            {replay ? 'Replay' : done ? 'Ended' : paused ? 'Paused' : 'Live operation'}
          </label>
          <h3>{b.plan.mission.name}</h3>
        </div>
        <div className="timer">
          {clock(b.time)} <small>/ {clock(b.duration)}</small>
        </div>
        <span className="spacer" />
        {!done && (
          <>
            <button
              className="icon"
              title={audio ? 'Mute' : 'Enable battle sound'}
              aria-label={audio ? 'Mute' : 'Enable battle sound'}
              onClick={() => sound(audio ? undefined : new AudioContext())}
            >
              {audio ? <Volume2 /> : <VolumeX />}
            </button>
            <button
              className="icon"
              aria-label={paused ? 'Play' : 'Pause'}
              onClick={(e) => {
                e.currentTarget.blur()
                pause(!paused)
                checkpoint()
              }}
            >
              {paused ? <Play /> : <Pause />}
            </button>
            <div className="segments">
              {[0.5, 1, 2, 4].map((v) => (
                <button
                  key={v}
                  className={speed === v ? 'on' : ''}
                  onClick={(e) => {
                    setSpeed(v)
                    e.currentTarget.blur()
                  }}
                >
                  {v}×
                </button>
              ))}
            </div>
            <button className="secondary" onClick={skip}>
              Resolve
            </button>
          </>
        )}
        {(done || replay) && (
          <button className="primary" onClick={() => finish(b)}>
            {replay ? 'Exit replay' : 'View report'} <ArrowRight />
          </button>
        )}
      </div>
      <div className="arena">
        <div className="viewport">
          <canvas aria-label="Battle at junction A" ref={canvas} />
          <div className="zoom">
            <button className="icon" aria-label="Zoom in" onClick={() => zoom(1.28)}>
              <ZoomIn />
            </button>
            <button className="icon" aria-label="Zoom out" onClick={() => zoom(0.78)}>
              <ZoomOut />
            </button>
            <button className="icon" aria-label="Reset camera" onClick={reset}>
              <Maximize />
            </button>
          </div>
          {done && (
            <div className="outcome">
              <h2>{done}</h2>
              <button className="primary" onClick={() => finish(b)}>
                {replay ? 'Exit replay' : 'After-action report'} <ArrowRight />
              </button>
            </div>
          )}
        </div>
        <div className="intel">
          <section className="capture">
            <label>
              {b.plan.mission.defend ? 'Defend A · 60s' : 'Junction A · Hold ' + captureTime + 's'}
            </label>
            {b.progress.map((n, i) =>
              b.plan.mission.defend && !i ? (
                <div key={0} className="gold">
                  <span>Hold</span>
                  <span className="meter">
                    <i style={{ width: (100 * b.time) / b.duration + '%' }} />
                  </span>
                  {Math.ceil(b.duration - b.time)}s
                </div>
              ) : (
                <div key={i} className={i ? 'red' : 'gold'}>
                  <span>{i ? 'Enemy' : 'Allies'}</span>
                  <span className="meter">
                    <i style={{ width: (100 * n) / captureTime + '%' }} />
                  </span>
                  {Math.min(captureTime, n).toFixed(1)}s
                </div>
              ),
            )}
          </section>
          <section className="squad">
            <label>Field team · Click to follow</label>
            {b.allies.map((u) => (
              <button
                disabled={u.reserve}
                key={u.s.id}
                onClick={() => {
                  if (focus === u) reset()
                  else {
                    follow(u)
                    camera.current.zoom = 2.4
                  }
                }}
                className={'row ' + (u === focus ? 'watch' : '')}
              >
                <Avatar s={u.s} />
                <div className="name">
                  <b>{last(u.s)}</b>
                  <small className={u.down ? 'red' : ''}>
                    {u.state}
                    {u.injury && !u.down ? ' · Wounded' : ''}
                  </small>
                </div>
                <span className="spacer" />
                {!u.down && (
                  <div className="ammo">
                    {u.mag} / {u.ammo}
                    <small>Stress {Math.round(u.stress)}%</small>
                  </div>
                )}
              </button>
            ))}
          </section>
          <section className="events">
            <label>Field log</label>
            {b.events
              .slice()
              .reverse()
              .map((e, i) => (
                <div key={i}>
                  <time>{clock(e.time)}</time>
                  <span className={e.tone === 'bad' ? 'red' : e.tone === 'good' ? 'green' : ''}>
                    {e.text}
                  </span>
                </div>
              ))}
          </section>
        </div>
      </div>
      <div className="orders">
        <div className="radio">
          <Radio size={19} />
          <span>
            {b.pending
              ? b.pending.order + ' · ' + ((b.pending.due - b.tick) / hz).toFixed(1) + 's'
              : (b.leader ? last(b.leader.s) : 'Team') + ' · ' + b.order}
          </span>
        </div>
        <span className="spacer" />
        {!done && !replay && (
          <>
            {[...modes, 'Reinforce', 'Withdraw'].map((o) => {
              const order = o as Order
              return (
                <button
                  key={order}
                  title={explanation[order]}
                  className={
                    'secondary ' + (order === b.order ? 'current' : order === 'Withdraw' ? 'red' : '')
                  }
                  disabled={
                    !!b.pending ||
                    b.order === order ||
                    (order === 'Reinforce' && !b.allies.some((u) => u.reserve))
                  }
                  onClick={(e) => {
                    e.currentTarget.blur()
                    command(order)
                  }}
                >
                  {order}
                </button>
              )
            })}
          </>
        )}
        {replay && <small>Recorded orders</small>}
      </div>
      {confirm && (
        <Modal title="Order withdrawal?" close={() => ask(false)}>
          <p>Survivors will return to base without a payout. Radio delay still applies.</p>
          <div className="actions">
            <button className="secondary" onClick={() => ask(false)}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                b.command('Withdraw')
                checkpoint()
                ask(false)
                pause(false)
              }}
            >
              Confirm withdrawal
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
