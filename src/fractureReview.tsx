import { useMemo, useState } from 'react'
import type { Channel } from './channels'
import type { Flow } from './fluid'
import type { Box } from './arena'
import { loadSnapshot } from './structure'
import { HeaderBend } from './responsePlots'

// A separate wall with the same section model as the mill. Rebuild from
// intact supports for each trial so moving the slider back is reversible.
export function SpanTrial() {
  const [gap, setGap] = useState(1)
  const [open, setOpen] = useState(false)
  const trial = useMemo(() => {
    if (!open) return
    const box: Box = { x: 0, y: 0, w: 18, d: 0.65, h: 2.85, kind: 'masonry' }
    const first = Math.floor((9 - gap) / 2)
    const health = Array.from({ length: 9 }, (_, i) => (i >= first && i < first + gap ? 0 : 1))
    box.structure = { ...box, base: 0, health, marks: [] }
    return loadSnapshot(box, true, true, true)
  }, [gap, open])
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
          <HeaderBend beam={trial.beam!} />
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
          <div className="flowBars">
            {flow.retained.map((q, i) => (
              <span key={i}>
                <span>{['Entry', 'Middle', flow.through ? 'Exit' : 'Closed end'][i]}</span>
                <i style={{ width: (held ? (100 * q) / held : 0) + '%' }} />
                {q.toFixed(2)}
              </span>
            ))}
          </div>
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
