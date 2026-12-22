import { graphicEffects } from './trauma'
import { partnerFor } from './partners'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Clapperboard, Play, Rewind, Columns2 } from 'lucide-react'
import { clock, date, places, timecode, weapons } from './model'
import { hz, type Battle } from './sim'
import {
  featuredMark,
  playback,
  scanTape,
  tapeAngles,
  tapeMarks,
  tapeRecord,
  type Bookmark,
  type Playback,
  type Tape,
} from './tapes'
import { closeZoom, TrackingShot, type Camera } from './camera'
import { draw, fieldArtReady } from './view'
import { useFigures } from './useFigures'

type Frame = { b: Battle; subject: number }

// Use the field renderer on the personal feed. A still needs repainting when
// local textures arrive or the window changes size, but no ongoing game loop.
function Monitor({ frame }: { frame?: Frame }) {
  const { canvas, figures, software } = useFigures()
  const base = useRef<HTMLCanvasElement>(null),
    fx = useRef<HTMLCanvasElement>(null),
    hud = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const renderer = figures.current
    if (!frame || !renderer) return
    const el = base.current!
    const { b, subject } = frame
    const u = b.units.find((v) => v.side === 0 && v.s.id === subject)!
    const cam: Camera = { x: 0, y: 0, zoom: 1 }
    const shot = new TrackingShot()
    let mounted = true
    const paint = () => {
      if (!mounted || !el.clientWidth || !el.clientHeight) return
      const lens = 1.18
      shot.frame(
        b,
        u,
        b.time,
        cam,
        closeZoom(el.clientWidth, el.clientHeight) * 1.13 * lens,
        'Orbit',
        true,
        { angles: tapeAngles(u.face), lens },
      )
      draw(
        el,
        fx.current!,
        hud.current!,
        renderer,
        b,
        cam,
        graphicEffects(),
        u,
        b.time,
        u,
        u,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        true,
      )
    }
    const observer = new ResizeObserver(paint)
    observer.observe(el)
    renderer.images.onLoad = paint
    void fieldArtReady().then(paint)
    return () => {
      mounted = false
      observer.disconnect()
      renderer.images.onLoad = () => {}
    }
  }, [frame, software, figures])
  return (
    <div className="viewport tapeMonitor" aria-label="Field tape preview">
      <canvas ref={base} className="feed" />
      <canvas key={software ? 'cpu' : 'gl'} ref={canvas} className="feed actorLayer" />
      <canvas ref={fx} className="feed actorLayer" />
      <canvas ref={hud} className="actorLayer" />
      {!frame && (
        <div className="tapeWait" role="status">
          Locating frame…
        </div>
      )}
      <div className="viewfinder" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </div>
      {frame && (
        <>
          <span className="tapeBurn">STILL · CAM 05</span>
          <time className="tapeBurn">{timecode(frame.b.time)}</time>
        </>
      )}
    </div>
  )
}
type Props = {
  tapes: Tape[]
  total: number
  day?: number
  bookmark?: Bookmark
  jump: (day: number) => void
  play: (p: Playback) => void
}

export function FieldTapes({ tapes, total, day, bookmark, jump, play }: Props) {
  const tape = tapes.find((t) => t.report.day === day) ?? tapes[0]
  const report = tape?.report
  const subject = tape?.subject
  const record = useMemo(() => (tape ? tapeRecord(tape) : undefined), [report, subject])
  const [index, load] = useState<{
    end: Battle
    marks: ReturnType<typeof tapeMarks>
    selected: number
  }>()
  const [frame, preview] = useState<Frame>()
  const current = useRef<HTMLButtonElement>(null)
  const selected = index?.selected ?? 0
  const marker = index?.marks[selected]
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' })
    if (!record) return
    load(undefined)
    preview(undefined)
    return scanTape(record, record.tick, (end) => {
      const marks = tapeMarks(end, subject)
      load({
        end,
        marks,
        selected: featuredMark(marks, bookmark?.day === report.day ? bookmark : undefined),
      })
    })
  }, [record, subject, bookmark, report])
  useEffect(() => {
    if (!record || !marker) return
    preview(undefined)
    return scanTape(record, marker.tick, (b) => preview({ b, subject }))
  }, [record, marker, subject])
  if (!tape)
    return (
      <div className="emptyTapes">
        <Clapperboard size={30} />
        <h2>No field tapes</h2>
        <p>
          {total
            ? 'The written record remains in Career. The full replays have expired.'
            : 'A recording will appear here after the operator serves in a battle.'}
        </p>
      </div>
    )
  const unit = frame?.b.units.find((v) => v.side === 0 && v.s.id === subject)
  const companion = frame && unit && partnerFor(frame.b, unit, marker?.peer)
  const mission = report.record.plan.mission
  const soldier = report.record.plan.team.find((s) => s.id === subject)!
  const choose = (n: number) => {
    if (!index || n === selected) return
    preview(undefined)
    load({ ...index, selected: n })
  }
  const change = (d: number) => {
    if (d === report.day) return
    preview(undefined)
    load(undefined)
    jump(d)
  }
  return (
    <section className="tapeLibrary">
      <div className="tapeShelf">
        <div className="tapeHeading">
          <b>Recordings</b>
          <span>
            {tapes.length} of {total}
          </span>
        </div>
        <div className="tapeList" aria-label="Recorded deployments">
          {tapes.map(({ report: r, number }) => {
            const m = r.record.plan.mission
            return (
              <button
                key={r.day}
                ref={r === report ? current : undefined}
                aria-pressed={r === report}
                onClick={() => change(r.day)}
              >
                <span className="reelNumber">{number ? String(number).padStart(3, '0') : '—'}</span>
                <span>
                  <b>{m.name}</b>
                  <small>{date(r.day)}</small>
                </span>
                <time>{clock(r.record.tick / hz)}</time>
              </button>
            )
          })}
        </div>
        {total > tapes.length && <small>{total - tapes.length} earlier entries in Career only</small>}
      </div>
      <div className="tapeDeck">
        <div className="tapeHeading">
          <b>{places[mission.map]}</b>
          <span>
            {weapons[soldier.gun].name} · {date(report.day)}
          </span>
        </div>
        <Monitor frame={frame} />
        <div className="cueBar">
          <button aria-label="Previous moment" disabled={!selected} onClick={() => choose(selected - 1)}>
            <ChevronLeft size={18} />
          </button>
          <select
            aria-label="Recorded moment"
            disabled={!index}
            value={selected}
            onChange={(e) => choose(+e.currentTarget.value)}
          >
            {index ? (
              index.marks.map(({ label, tick }, i) => (
                <option key={i} value={i}>
                  {timecode(tick / hz)} · {label}
                </option>
              ))
            ) : (
              <option>Reading recording…</option>
            )}
          </select>
          <button
            aria-label="Next moment"
            disabled={!index || selected === index.marks.length - 1}
            onClick={() => choose(selected + 1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="tapePlay">
          <button
            className="fileButton"
            disabled={!frame}
            title="Start one second before this moment at half speed"
            onClick={() =>
              index && marker && unit && play(playback(tape, index.end, marker, tapeAngles(unit.face)))
            }
          >
            <Play size={15} fill="currentColor" />
            Play moment
          </button>
          <button
            className="fileLink"
            disabled={!companion}
            title={
              companion
                ? 'Follow ' + unit!.s.name + ' and ' + companion.s.name
                : 'No squadmate available at this moment'
            }
            onClick={() => {
              if (index && marker && unit && companion)
                play(playback(tape, index.end, marker, tapeAngles(unit.face), companion))
            }}
          >
            <Columns2 size={16} />
            Paired view
          </button>
          <button
            className="fileLink"
            disabled={!index}
            onClick={() => index && marker && play(playback(tape, index.end, marker))}
          >
            <Rewind size={16} />
            From deployment
          </button>
        </div>
      </div>
    </section>
  )
}
