import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Radio, Square, Video, Volume2 } from 'lucide-react'
import { siteName } from './sites'
import { playable, terrainFor } from './terrain'
import { objective, radius } from './arena'
import { fieldClip, fieldLines, sender, type FieldCall, type FieldTape } from './fieldNet'
import { beacon, pickupPoint } from './lifeline'
import { clock, last, livingRules, timecode, type RecordBattle } from './model'
import { receive } from './fieldAudio'
import { hz } from './sim'
import './fieldPlot.css'

const colors = ['#c0fad0', '#81dafa', '#fbca79', '#e9a6ed', '#f99c89', '#d6ea81']

function Plot({ record, tape, index }: { record: RecordBattle; tape: FieldTape; index: number }) {
  const { plan, commands, rules } = record
  const { mission: m, team } = plan
  const bounds = playable(plan)
  // Twenty-metre squares keep the letters within the alphabet on wide fields.
  const step = bounds.width >= 260 ? 20 : 10
  const place = m.site == null ? m.location : siteName(m)
  const { boxes, land } = useMemo(
    () => terrainFor(plan, livingRules(rules ?? '0.6.5')),
    [plan, m.map, rules],
  )
  const { tick, subject, sighting, flank, target, zone: label } = tape.calls[index]
  const [highlight, mark] = useState<number>()
  const selected = highlight ?? subject
  const tracks = tape.tracks
    .map(({ id, points }, i) => ({
      id,
      number: i + 1,
      color: colors[i % colors.length],
      points: points.filter((p) => p[0] <= tick),
      name: last(team.find((s) => s.id === id)!),
    }))
    .filter((t) => t.points.length)
  const observer = tracks.find((t) => t.id === subject)?.points.at(-1)
  const moved = tape.calls.slice(0, index + 1).some((c) => c.cue === 'Column' || c.cue === 'Film')
  const zone = target
    ? { x: target[0], y: target[1] }
    : flank
      ? { x: flank[0], y: flank[1] }
      : objective(moved ? !m.defend : m.defend)
  const pickup = commands.findLast((c) => c.tick <= tick && c.order === 'Pickup')
  const exit = pickupPoint(pickup?.order === 'Pickup' ? pickup.route : plan.route)
  return (
    <aside className="fieldPlot">
      <header>
        <span>Squad plot &nbsp; / &nbsp; {place}</span>
        <time>{timecode(tick / hz)}</time>
      </header>
      <div className="plotSheet">
        <svg
          viewBox={[bounds.left - 5, bounds.top - 5, bounds.width + 10, bounds.height + 10].join(' ')}
          className="tacticalSheet"
          role="img"
          aria-label={'Friendly routes through ' + clock(tick / hz) + ' at ' + place}
        >
          <defs>
            <pattern
              id="plotGrid"
              x={bounds.left}
              y={bounds.top}
              width={step}
              height={step}
              patternUnits="userSpaceOnUse"
            >
              <path d={'M' + step + ' 0H0V' + step} stroke="#508765" strokeWidth=".23" fill="none" />
              <path d="M2 0H0V2" stroke="#70b284" fill="none" strokeWidth=".4" />
            </pattern>
            <pattern
              id="roofHatch"
              width="1.5"
              height="1.5"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="1.5" height="1.5" fill="#203f32" />
              <path d="M0 0V1.5" stroke="#679076" strokeWidth=".5" />
            </pattern>
          </defs>
          <rect
            x={bounds.left}
            y={bounds.top}
            width={bounds.width}
            height={bounds.height}
            fill="#0b211b"
          />
          <rect
            x={bounds.left}
            y={bounds.top}
            width={bounds.width}
            height={bounds.height}
            fill="url(#plotGrid)"
            stroke="#7bab89"
            strokeWidth=".27"
          />
          {land && (
            <svg
              x={bounds.left}
              y={bounds.top}
              width={bounds.width}
              height={bounds.height}
              viewBox={[bounds.left, bounds.top, bounds.width, bounds.height].join(' ')}
              overflow="hidden"
              aria-hidden
            >
              {land.water?.map((o, i) => (
                <rect
                  key={'w' + i}
                  x={o.x}
                  y={o.y}
                  width={o.w}
                  height={o.d}
                  fill="#3f86a5"
                  opacity=".42"
                />
              ))}
              {land.roads.map(({ width, path }, i) => (
                <polyline
                  key={i}
                  points={path.map((p) => p.x + ',' + p.y).join(' ')}
                  stroke="#9abc8a"
                  strokeWidth={width}
                  opacity=".19"
                  fill="none"
                  strokeLinejoin="round"
                />
              ))}
              {land.rails.map((y) => (
                <line
                  key={y}
                  x1={bounds.left}
                  x2={bounds.right}
                  y1={y}
                  y2={y}
                  stroke="#9abc8a"
                  opacity=".56"
                  strokeWidth="1.3"
                  strokeDasharray=".4 .7"
                />
              ))}
            </svg>
          )}
          <g fontFamily="Display" fontSize="4" fill="#88bd95" textAnchor="middle">
            {Array.from({ length: Math.floor(bounds.width / step) }, (_, i) => (
              <text key={i} x={bounds.left + i * step + step / 2} y={bounds.top - 1.4}>
                {String.fromCharCode(65 + i)}
              </text>
            ))}
            {Array.from({ length: Math.floor(bounds.height / step) }, (_, i) => (
              <text key={i} x={bounds.left - 2.7} y={bounds.top + i * step + step / 2 + 1}>
                {i + 1}
              </text>
            ))}
          </g>
          {boxes.map((o, i) =>
            o.kind === 'tree' ? (
              <circle
                key={i}
                cx={o.x + o.w / 2}
                cy={o.y + o.d / 2}
                r=".83"
                fill="#37684d"
                stroke="#80a377"
                strokeWidth=".17"
              />
            ) : (
              <rect
                key={i}
                x={o.x}
                y={o.y}
                width={o.w}
                height={o.d}
                fill={o.kind === 'house' ? 'url(#roofHatch)' : o.kind === 'wood' ? '#826d44' : '#4e7662'}
                stroke={o.kind === 'wood' ? '#c0a169' : '#84ac90'}
                strokeWidth=".25"
              />
            ),
          )}
          {land?.places && (
            <g fontFamily="Display" fontSize="3.6" fill="#b9d8b4" textAnchor="middle" opacity=".85">
              {land.places
                .filter((p) => bounds.contains(p, 6))
                .map((p, i) => (
                  <text key={i} x={p.x} y={p.y}>
                    {p.name}
                  </text>
                ))}
            </g>
          )}
          {m.rescue ? (
            <>
              {[0, 1].map((i) => {
                const p = plan.recovery?.beacons[i] ?? beacon(m, i)
                return (
                  <path
                    key={i}
                    transform={'translate(' + p.x + ' ' + p.y + ')'}
                    d="M-2 0H2M0 -2V2"
                    stroke="#ff937f"
                    strokeWidth="1.15"
                  />
                )
              })}
              <rect x={exit.x - 3} y={exit.y - 3} width="6" height="6" fill="#c2efca" />
              <path
                transform={'translate(' + exit.x + ' ' + exit.y + ')'}
                d="M-2 0H2M0 -2V2"
                stroke="#1c4127"
                strokeWidth="1.15"
              />
            </>
          ) : (
            <g transform={'translate(' + zone.x + ' ' + zone.y + ')'}>
              <circle
                r={radius}
                stroke="#f4bc6d"
                strokeDasharray="1.6 .8"
                fill="#dbac351a"
                strokeWidth=".44"
              />
              <text textAnchor="middle" y={-radius - 1} fill="#ffd48b" fontFamily="Display" fontSize="5">
                {label ?? (flank ? 'B' : 'A')}
              </text>
              <path d="M-2 0H2M0 -2V2" stroke="#f9c878" strokeWidth=".45" />
            </g>
          )}
          {sighting && observer && (
            <g stroke="#ff9975" strokeWidth=".5" fill="none">
              <line
                x1={observer[1]}
                y1={observer[2]}
                x2={sighting[0]}
                y2={sighting[1]}
                strokeDasharray="1.5 1"
              />
              <path
                transform={'translate(' + sighting[0] + ' ' + sighting[1] + ')'}
                d="M0 -3L3 0 0 3 -3 0Z"
                fill="#602618"
              />
            </g>
          )}
          {tracks
            .slice()
            .sort((a, b) => Number(a.id === selected) - Number(b.id === selected))
            .map(({ id, points, color, number }) => {
              const [, x, y] = points.at(-1)!
              const active = id === selected
              return (
                <g key={id} opacity={selected == null || active ? 1 : 0.48}>
                  <polyline
                    points={points.map((p) => p[1] + ',' + p[2]).join(' ')}
                    stroke={color}
                    fill="none"
                    strokeWidth={active ? 0.7 : 0.47}
                    strokeLinejoin="round"
                  />
                  {active && (
                    <circle cx={x} cy={y} r="3.4" stroke={color} strokeWidth=".25" fill="none" />
                  )}
                  <circle cx={x} cy={y} r="2.25" stroke="#092219" strokeWidth=".3" fill={color} />
                  <text
                    x={x}
                    y={y + 1.32}
                    textAnchor="middle"
                    fontSize="4.2"
                    fontFamily="Display"
                    fill="#0a2315"
                  >
                    {number}
                  </text>
                </g>
              )
            })}
          <path d="M0 71V72H10V71" stroke="#97cca1" strokeWidth=".3" fill="none" />
          <text x="12" y="73.6" fontFamily="Display" fontSize="3.8" fill="#97cca1">
            10 M
          </text>
        </svg>
        <div className="plotRoster">
          <small>Tracks</small>
          {tracks.map(({ name, number, color, id }) => (
            <button
              key={id}
              style={{ color }}
              aria-pressed={id === highlight}
              onClick={() => mark(id === highlight ? undefined : id)}
              title={'Highlight ' + name}
            >
              <i>{number}</i>
              {name}
            </button>
          ))}
          <small>
            {m.rescue
              ? '✚ Beacons'
              : label
                ? label + ' · Objective'
                : flank
                  ? 'Ⓑ Objective'
                  : 'Ⓐ Objective'}
          </small>
          {sighting && <small style={{ color: '#ff9975' }}>◇ Sighted</small>}
        </div>
      </div>
    </aside>
  )
}

function Listen({ call }: { call: FieldCall }) {
  const stop = useRef<() => void>(undefined)
  const [playing, play] = useState(false)
  const [failed, fail] = useState(false)
  useEffect(() => () => stop.current?.(), [])
  function toggle() {
    if (playing) {
      stop.current?.()
      play(false)
      return
    }
    try {
      const ctx = new AudioContext()
      void ctx.resume()
      const cut = receive(ctx, fieldClip(call.cue), null, (ok) => {
        stop.current?.()
        play(false)
        fail(!ok)
      })
      stop.current = () => {
        stop.current = undefined
        cut()
        void ctx.close()
      }
      fail(false)
      play(true)
    } catch {
      fail(true)
    }
  }
  return (
    <button className="secondary" onClick={toggle} aria-pressed={playing}>
      {playing ? <Square size={14} /> : <Volume2 size={16} />}
      {failed ? 'Retry audio' : playing ? 'Stop' : 'Play call'}
    </button>
  )
}

export type PlotControls = { initial?: number; watch: (call: FieldCall, index: number) => void }
export function FieldPlot({
  record,
  tape,
  initial,
  watch,
  children,
}: PlotControls & { record: RecordBattle; tape?: FieldTape; children: ReactNode }) {
  const [index, select] = useState(initial ?? (tape?.calls.length ?? 1) - 1)
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = strip.current
    const target = row?.children[index] as HTMLElement | undefined
    if (row && target) row.scrollLeft = target.offsetLeft + (target.offsetWidth - row.clientWidth) / 2
  }, [index])
  if (!tape?.calls.length) return children
  const call = tape.calls[index]
  const { mission, team } = record.plan
  return (
    <>
      <div className="plotReturn">
        {children}
        <Plot key={index} record={record} tape={tape} index={index} />
      </div>
      <section className="callReview" aria-label="Squad radio recording">
        <header>
          <div className="callCounter">
            <Radio size={20} /> Field net{' '}
            <span>
              {index + 1}/{tape.calls.length}
            </span>
          </div>
          <div className="callWords" aria-live="polite">
            <b>
              {sender(mission, call, team)}
              {call.detail && ' · ' + call.detail}
            </b>
            <span>{fieldLines[call.cue][1]}</span>
          </div>
          <Listen call={call} key={index} />
          <button className="secondary" onClick={() => watch(call, index)}>
            <Video size={16} />
            Watch
          </button>
        </header>
        <div
          className="tapeTransport"
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
            e.preventDefault()
            const next = index + (e.key === 'ArrowLeft' ? -1 : 1)
            const target = strip.current?.children[next] as HTMLButtonElement | undefined
            if (target) {
              select(next)
              target.focus({ preventScroll: true })
            }
          }}
        >
          <button aria-label="Previous call" onClick={() => select(index - 1)} disabled={!index}>
            <ChevronLeft size={20} />
          </button>
          <div className="tapeStrip" ref={strip}>
            {tape.calls.map((c, i) => (
              <button key={i} aria-pressed={i === index} onClick={() => select(i)}>
                <time>{clock(c.tick / hz)}</time>
                {fieldLines[c.cue][0]}
              </button>
            ))}
          </div>
          <button
            aria-label="Next call"
            onClick={() => select(index + 1)}
            disabled={index === tape.calls.length - 1}
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </section>
    </>
  )
}
