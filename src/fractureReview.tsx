import { detachedLengths } from './rupture'
import { useMemo, useState } from 'react'
import type { Channel } from './channels'
import type { Flow } from './fluid'
import type { Box } from './arena'
import { loadSnapshot } from './structure'
import { HeaderBend } from './responsePlots'

// A separate wall with the same section model as the mill. Rebuild from
// intact supports for each trial so moving the slider back is reversible.
export function SpanTrial({ localized }: { localized: boolean }) {
  const [notch, setNotch] = useState(0)
  const [gap, setGap] = useState(1)
  const [open, setOpen] = useState(false)
  const trial = useMemo(() => {
    if (!open) return
    const box: Box = { x: 0, y: 0, w: 18, d: 0.65, h: 2.85, kind: 'masonry' }
    const first = Math.floor((9 - gap) / 2)
    const health = Array.from({ length: 9 }, (_, i) => (i >= first && i < first + gap ? 0 : 1))
    box.structure = {
      ...box,
      base: 0,
      health,
      marks:
        localized && notch ? [{ x: notch, y: 0, section: Math.floor(notch / 2), height: 2.73 }] : [],
    }
    return loadSnapshot(box, true, true, localized ? 'localized' : true)
  }, [gap, open, localized, notch])
  return (
    <details className="responsePlot spanTrial" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Test a wider gap</summary>
      {trial && (
        <>
          <p>
            This separate 18 m mill wall uses the same physics. Each trial starts with intact supports.
          </p>
          <div>
            <span>Opening</span>
            <b>
              {gap * 2} m · {gap} {gap === 1 ? 'section' : 'sections'}
            </b>
          </div>
          <input
            aria-label="Missing wall sections"
            type="range"
            min={1}
            max={5}
            value={gap}
            onChange={(e) => setGap(+e.target.value)}
          />
          <div className="trialWall">
            {trial.capacity.map((h, i) => (
              <span key={i} className={h ? '' : 'missing'}>
                {i + 1}
              </span>
            ))}
          </div>
          {localized && (
            <>
              <div>
                <span>Prior strike from left</span>
                <b>{notch ? notch.toFixed(1) + ' m' : 'None'}</b>
              </div>
              <input
                type="range"
                min={0}
                max={17.9}
                step={0.1}
                aria-label="Prior strike from left"
                aria-valuetext={notch ? notch.toFixed(1) + ' meters' : 'No strike'}
                value={notch}
                onChange={(e) => setNotch(+e.target.value)}
              />
            </>
          )}
          <HeaderBend beam={trial.beam!} />
          {localized &&
            detachedLengths(trial.beam!).map((l) => (
              <div key={l.first}>
                <span>Detached length</span>
                <b>{(l.end - l.start).toFixed(2)} m</b>
              </div>
            ))}
          <div aria-live="polite">
            <span>{trial.beam!.fractures?.length ? 'Unsupported weight shed' : 'Header intact'}</span>
            <b>{Math.round(100 * Math.max(...trial.load))}% peak load</b>
          </div>
        </>
      )}
    </details>
  )
}
type Profile = NonNullable<Channel['profile']>
export function TearProfile({ profile, flow }: { profile: Profile; flow?: Flow }) {
  const { radii, rim } = profile
  const maximum = Math.max(...radii)
  const width = (i: number) => 12 + (i * 176) / (radii.length - 1)
  const trace = (s: number) => radii.map((r, i) => width(i) + ',' + (32 + ((s * r) / maximum) * 19))
  const held = flow?.retained.reduce((s, x) => s + x, 0) ?? 0
  return (
    <>
      <svg
        viewBox="0 0 272 76"
        role="img"
        aria-label="Channel along the shot and its widest cross section, enlarged"
      >
        <polygon
          points={[...trace(-1), ...trace(1).reverse()].join(' ')}
          stroke="var(--aqua)"
          fill="#71d7c22a"
        />
        <path d="M5 32H195M188 28L195 32L188 36" stroke="var(--gold)" fill="none" />
        <polygon
          points={rim.map(([x, y]) => 234 + x * 17 + ',' + (32 + y * 17)).join(' ')}
          stroke="var(--aqua)"
          fill="#71d7c22a"
        />
        <text x="100" y="71" textAnchor="middle">
          Tear profile · enlarged
        </text>
        <text x="234" y="71" textAnchor="middle">
          Section
        </text>
      </svg>
      <div>
        <span>Nominal radius along path</span>
        <b>
          {(1000 * Math.min(...radii)).toFixed(1)}–{(1000 * maximum).toFixed(1)} mm
        </b>
      </div>
      {flow && (
        <div className="flowReport">
          <div>Fluid distribution · current replay time</div>
          {flow.path ? (
            <PathPlot flow={flow} />
          ) : (
            <div className="flowBars">
              {flow.retained.map((q, i) => (
                <span key={i}>
                  <span>{['Entry', 'Middle', flow.through ? 'Exit' : 'Closed end'][i]}</span>
                  <i style={{ width: (held ? (100 * q) / held : 0) + '%' }} />
                  {q.toFixed(2)}
                </span>
              ))}
            </div>
          )}
          <div>
            {held.toFixed(2)} retained · {flow.drained.toFixed(2)} drained
          </div>
          <p>
            Amounts use the soldier’s blood scale. Both come from the same loss of {flow.lost.toFixed(2)}
            .
          </p>
        </div>
      )}
    </>
  )
}

export function RoofProfile({ profile, cracks }: { profile: Profile; cracks: Channel[] }) {
  const { rim, radii } = profile
  const extent = Math.max(...cracks.map((c) => c.length), radii[0] * 2)
  const scale = 40 / extent
  return (
    <>
      <svg viewBox="0 0 268 105" role="img" aria-label="Puncture cross section and cracks in the tile">
        <g transform="translate(58 45)">
          <circle r="40" fill="none" stroke="#405759" strokeDasharray="2 4" />
          {cracks.map((c, i) => (
            <line
              key={i}
              x1="0"
              y1="0"
              x2={c.axis[0] * c.length * scale}
              y2={c.axis[1] * c.length * scale}
              stroke="var(--gold)"
              strokeWidth={Math.max(1, scale * c.radius)}
            />
          ))}
          <circle r={scale * radii[0]} fill="#11191d" stroke="var(--aqua)" />
        </g>
        <g transform="translate(197 45)">
          {radii.map((r, i) => (
            <polygon
              key={i}
              points={rim
                .map(
                  ([x, y]) =>
                    (x * r * 21) / Math.max(...radii) + ',' + (y * r * 21) / Math.max(...radii),
                )
                .join(' ')}
              fill="#71d7c210"
              stroke="var(--aqua)"
              strokeOpacity={0.4 + i * 0.18}
            />
          ))}
        </g>
        <text x="58" y="101" textAnchor="middle">
          Tile cracks · {cracks.length}
        </text>
        <text x="197" y="101" textAnchor="middle">
          Bore · enlarged
        </text>
      </svg>
      <div>
        <span>Widest radius</span>
        <b>
          {(1000 * Math.max(...radii) * Math.max(...rim.map(([x, y]) => Math.hypot(x, y)))).toFixed(1)}{' '}
          mm
        </b>
      </div>
    </>
  )
}

function PathPlot({ flow }: { flow: Flow }) {
  const { edges, bound } = flow.path!
  const maximum = Math.max(0.001, ...flow.retained.map((v, i) => v / flow.capacity[i]))
  const fixed = bound.reduce((s, q) => s + q, 0)
  return (
    <>
      <svg
        className="pathPlot"
        viewBox="0 0 280 76"
        role="img"
        aria-label="Blood volume relative to local capacity along the wound. Coral shows the clotted portion."
      >
        {flow.retained.map((q, i) => {
          const x = 4 + 272 * edges[i],
            w = 272 * (edges[i + 1] - edges[i])
          const scale = 46 / (flow.capacity[i] * maximum)
          return (
            <g key={i}>
              <rect x={x} y={5} width={w} height={46} fill="#223434" />
              <rect x={x} y={51 - q * scale} width={w} height={q * scale} fill="var(--aqua)" />
              <rect x={x} y={51 - bound[i] * scale} width={w} height={bound[i] * scale} fill="#ff987d" />
              <path d={'M' + x + ' 5v46'} stroke="#11191d" strokeWidth=".7" />
              <title>
                {Math.round(100 * edges[i])}–{Math.round(100 * edges[i + 1])}% of path · {q.toFixed(3)}{' '}
                retained · {bound[i].toFixed(3)} clotted
              </title>
            </g>
          )
        })}
        <text x="4" y="68">
          Entry
        </text>
        <text x="140" y="68" textAnchor="middle">
          {bound.length} cells
        </text>
        <text x="276" y="68" textAnchor="end">
          {flow.through ? 'Exit' : 'Closed end'}
        </text>
      </svg>
      <div>Peak fill · {maximum.toFixed(2)}× capacity</div>
      <div>
        <span style={{ color: '#ff987d' }}>{fixed.toFixed(2)} clotted</span> · included in retained blood
      </div>
    </>
  )
}

export function SplitPlot({ split }: { split: import('./fragmentation').Split }) {
  const cut = split.cut
  if (!cut) return null
  const points = cut.pieces.flatMap((p) => p.vertices)
  const scale = Math.min(
    170 / Math.max(...points.map(([x]) => Math.abs(x) * 2)),
    68 / Math.max(...points.map(([, y]) => Math.abs(y) * 2)),
  )
  return (
    <>
      <svg viewBox="0 0 280 88" role="img" aria-label="Cross sections on either side of the fracture">
        {cut.pieces.map((part, i) => {
          const color = i ? '#ff987d' : 'var(--aqua)'
          return (
            <polygon
              key={i}
              points={part.vertices
                .map(
                  ([x, y]) =>
                    140 +
                    x * scale +
                    (i ? 5 : -5) * cut.nx +
                    ',' +
                    (44 + y * scale + (i ? 5 : -5) * cut.ny),
                )
                .join(' ')}
              stroke={color}
              strokeWidth="1.4"
              fill={color}
              fillOpacity=".16"
            />
          )
        })}
      </svg>
      <div>
        <span>Generation {cut.generation}</span>
        <b>{(cut.length * 100).toFixed(1)} cm cut</b>
      </div>
      <div>
        <span>Absorbed / split threshold</span>
        <b>{(split.work! / split.limit!).toFixed(2)}×</b>
      </div>
    </>
  )
}
