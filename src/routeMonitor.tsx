import { useMemo, useState, type MouseEvent } from 'react'
import { terrainFor } from './terrain'
import { type Point } from './arena'
import { flybys, onRoute, route } from './experience'
import { clamp, timecode } from './model'
import { hz, type Battle, type Unit } from './sim'

type Cursor = Point & { tick: number }
export function RouteMonitor({ b, u, seek }: { b: Battle; u: Unit; seek: (tick: number) => void }) {
  const [open, setOpen] = useState(true)
  const [cursor, preview] = useState<Cursor>()
  // Use the original map, never the positions or movements of other units.
  const { left, top, width, height } = b.bounds
  const cover = useMemo(() => terrainFor(b.plan, !!b.environment).boxes, [b])
  const path = route(u)
  const first = path[0],
    last = path.at(-1)
  const passes = flybys(u)
  const active = cursor && cursor.tick <= b.tick ? cursor : undefined
  const point = (e: MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return onRoute(path, {
      x: left + (width * (e.clientX - rect.left)) / rect.width,
      y: top + (height * (e.clientY - rect.top)) / rect.height,
    })
  }
  if (!first || !last) return null
  const line = path.map((p) => p.x.toFixed(2) + ',' + p.y.toFixed(2)).join(' ')
  const pressure = [...path, { tick: b.tick, stress: u.stress }]
    .map(
      (p) =>
        ((100 * p.tick) / Math.max(1, b.tick)).toFixed(2) +
        ',' +
        (10 - 0.095 * clamp(p.stress)).toFixed(2),
    )
    .join(' ')
  return (
    <aside className="routeMonitor" aria-label="Soldier route">
      <button
        className="routeToggle"
        aria-expanded={open}
        title="Show or hide the recorded route"
        onClick={(e) => {
          setOpen((v) => !v)
          preview(undefined)
          e.currentTarget.blur()
        }}
      >
        <span>
          {open ? '−' : '+'} Track · {Math.round(last.distance)} m
        </span>
        <span>
          {active
            ? timecode(active.tick / hz)
            : passes.length > 0 && passes.length + (passes.length === 1 ? ' near miss' : ' near misses')}
        </span>
      </button>
      {open && (
        <>
          <button
            className="routePlot"
            aria-label="Seek along the soldier’s route"
            title="Click the path to rewind · Left and right move one second"
            onMouseMove={(e) => preview(point(e))}
            onMouseLeave={() => preview(undefined)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
              e.preventDefault()
              const at = clamp(
                (active?.tick ?? b.tick) + (e.key === 'ArrowLeft' ? -hz : hz),
                first.tick,
                b.tick,
              )
              const place = path.findLast((p) => p.tick <= at) ?? first
              preview({ ...place, tick: at })
            }}
            onClick={(e) => {
              const hit = e.detail ? point(e) : (active ?? first)
              if (hit) seek(hit.tick)
              preview(undefined)
              e.currentTarget.blur()
            }}
          >
            <svg
              viewBox={[left, top, width, height].join(' ')}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <pattern id="fieldGrid" width="10" height="10" patternUnits="userSpaceOnUse">
                  <path d="M10 0H0V10" fill="none" stroke="#42624a" strokeWidth=".38" />
                </pattern>
              </defs>
              <rect x={left} y={top} width={width} height={height} fill="url(#fieldGrid)" />
              <g stroke="#6a8664" strokeWidth=".3" fill="#374b37">
                {cover.map((o, i) =>
                  o.kind === 'tree' ? (
                    <circle key={i} cx={o.x + o.w / 2} cy={o.y + o.d / 2} r={o.w / 2 + 0.65} />
                  ) : (
                    <rect key={i} x={o.x} y={o.y} width={o.w} height={o.d} />
                  ),
                )}
              </g>
              <g fill="none" stroke="#c4f7ce" strokeWidth="0.95" strokeLinejoin="round">
                <polyline points={line + ' ' + u.x + ',' + u.y} />
                <circle cx={first.x} cy={first.y} r="1.5" fill="#122219" />
              </g>
              {passes.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r="1" fill="#ffae65" />
              ))}
              <g
                transform={'translate(' + u.x + ' ' + u.y + ') rotate(' + (u.face * 180) / Math.PI + ')'}
              >
                <circle r="3.6" fill="#07150c" stroke="#a0d6ac" strokeWidth=".45" />
                {u.down ? (
                  <path d="M-2 -2L2 2 M-2 2L2 -2" stroke="#ff946f" strokeWidth="1.4" />
                ) : (
                  <path d="M4 0L-2.6 -2.4L-1.6 0L-2.6 2.4Z" fill="#feeea3" />
                )}
              </g>
              <path d="M94 10V3 M92 6L94 3L96 6" fill="none" stroke="#95b795" strokeWidth=".6" />
              {active && (
                <circle
                  cx={active.x}
                  cy={active.y}
                  r="2.4"
                  stroke="#fff4b6"
                  fill="#ffd56b47"
                  strokeWidth="0.9"
                />
              )}
            </svg>
          </button>
          {!u.down && (
            <div className="stressPlot">
              <span>Stress</span>
              <svg viewBox="0 0 100 11" preserveAspectRatio="none" aria-label="Stress over time">
                <polygon fill="#dfa45c31" points={'0,11 ' + pressure + ' 100,11'} />
                <polyline fill="none" stroke="#ffbe70" strokeWidth=".84" points={pressure} />
                {passes.map((pass, i) => (
                  <path
                    key={i}
                    d={'M' + (100 * pass.time) / Math.max(0.001, b.time) + ' 0v2.8'}
                    stroke="#ff905e"
                    strokeWidth="1"
                  />
                ))}
                {active && (
                  <path
                    d={'M' + (100 * active.tick) / Math.max(1, b.tick) + ' 0v11'}
                    stroke="#fffae9"
                    strokeWidth=".6"
                  />
                )}
              </svg>
            </div>
          )}
        </>
      )}
    </aside>
  )
}
