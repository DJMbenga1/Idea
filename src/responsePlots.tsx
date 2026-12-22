import { useState } from 'react'
import { displacement, type Response } from './deformation'
import type { Bending } from './bending'

const mm = (meters: number) => (meters * 1000).toFixed(1) + ' mm'

export function TissueResponse({ response: r }: { response: Response }) {
  const [step, setStep] = useState(10)
  const t = (step * r.rise) / 10
  const stroke = displacement(r, t)
  const ratio = 1 - stroke / r.length
  const y = (s: number) => 64 - (49 * displacement(r, (s * r.rise) / 10)) / Math.max(1e-8, r.peak)
  return (
    <details className="responsePlot">
      <summary>Tissue response · {mm(r.peak)} peak</summary>
      <svg
        viewBox="0 0 280 85"
        role="img"
        aria-label="Cross-section along the shot and compression over time"
      >
        <ellipse cx="49" cy="38" rx="34" ry="24" stroke="#96abae" strokeDasharray="3 3" fill="none" />
        <ellipse
          cx={83 - 34 * ratio}
          cy="38"
          rx={34 * ratio}
          ry={24 / Math.sqrt(ratio)}
          stroke="var(--aqua)"
          fill="#5edbcb26"
        />
        <path d="M2 38H19M14 34L19 38L14 42" stroke="var(--gold)" fill="none" />
        <path d="M106 10V64H266" stroke="#61767a" fill="none" />
        <polyline
          points={Array.from({ length: 81 }, (_, i) => 106 + 2 * i + ',' + y(i)).join(' ')}
          fill="none"
          stroke="var(--aqua)"
          strokeWidth="1.6"
        />
        <path d={'M' + (106 + 2 * step) + ' 10V64'} stroke="var(--gold)" strokeDasharray="2 2" />
        <circle cx={106 + 2 * step} cy={y(step)} r="3.5" fill="var(--gold)" />
        <text x="49" y="79" textAnchor="middle">
          Section
        </text>
        <text x="106" y="79">
          0
        </text>
        <text x="266" y="79" textAnchor="end">
          {Math.round(8000 * r.rise)} ms
        </text>
      </svg>
      <input
        type="range"
        min={0}
        max={80}
        step={1}
        value={step}
        aria-label="Time after contact"
        aria-valuetext={Math.round(t * 1000) + ' ms'}
        onChange={(e) => setStep(+e.target.value)}
      />
      <div>
        <span>+{Math.round(t * 1000)} ms</span>
        <b>{mm(stroke)} compression</b>
      </div>
      <p>
        The dashed outline shows the resting shape. A later shot can meet the compressed region as it
        recovers.
      </p>
    </details>
  )
}

export function HeaderBend({ beam }: { beam: Bending }) {
  const { sag, slope, moment, step } = beam
  const permanent = beam.plasticRotation?.map(Math.abs)
  const angle = permanent ? Math.max(...permanent) : 0
  const peak = Math.max(...sag)
  if (peak < 1e-6 && !beam.fractures?.length) return null
  const dx = 264 / Math.max(1, sag.length - 1)
  const x = (i: number) => 8 + dx * i
  const offset = (i: number, k: number) =>
    sag[i] + (k * (slope[i] + (k * (beam.plasticRotation?.[i] ?? 0)) / 2) * step) / 3
  const points = sag.flatMap((d, i) => [d, offset(i, -1), offset(i, 1)])
  const scale = 36 / Math.max(0.001, ...points, ...points.map((v) => -v * 4))
  const y = (i: number, k = 0) => 12 + scale * offset(i, k)
  // Cubic Hermite shape functions using the solved end rotations.
  const path = sag
    .slice(1)
    .reduce(
      (d, _, i) =>
        beam.attached?.[i] === false || beam.fractures?.some((f) => f.span === i)
          ? d + ' M' + x(i + 1) + ' ' + y(i + 1)
          : d +
            ' C ' +
            [x(i + 1 / 3), y(i, 1), x(i + 2 / 3), y(i + 1, -1), x(i + 1), y(i + 1)].join(' '),
      'M8 ' + y(0),
    )
  return (
    <div className="responsePlot">
      <div>
        <span>Header bend · magnified</span>
        <b>{mm(peak)} sag</b>
      </div>
      <svg
        viewBox="0 0 280 71"
        role="img"
        aria-label="Deflection at each wall section compared with its original height"
      >
        <path d="M8 12H272" stroke="#96abae" strokeDasharray="4 3" />
        <path d={path} stroke="var(--gold)" strokeWidth="1.8" fill="none" />
        {beam.fractures?.map((f) => (
          <path
            key={f.span}
            d="M-4 -5L4 5M-4 5L4 -5"
            stroke="#ff987d"
            strokeWidth="2"
            transform={'translate(' + x(f.span + (f.at ?? 0.5)) + ' 12)'}
          />
        ))}
        {sag.map((d, i) => (
          <g key={i}>
            {permanent && permanent[i] > 1e-7 && (
              <circle cx={x(i)} cy={y(i)} r="6" fill="none" stroke="var(--aqua)" />
            )}
            <circle
              cx={x(i)}
              cy={y(i)}
              r="3"
              fill={beam.attached?.[i] === false ? '#657578' : 'var(--gold)'}
            >
              <title>
                Section {i + 1} · {beam.attached?.[i] === false ? 'detached' : mm(d) + ' sag'}
              </title>
            </circle>
            <text x={x(i)} y="67" textAnchor="middle">
              {i + 1}
            </text>
          </g>
        ))}
      </svg>
      <div>
        <span>Peak bending moment</span>
        <span>{Math.max(...moment.map(Math.abs)).toFixed(3)} load · m</span>
      </div>
      {beam.fractures?.map((f) => (
        <div key={f.span}>
          <span>
            Fracture · {f.span + 1}–{f.span + 2}
            {f.at != null && ' at ' + ((f.span + 0.5 + f.at) * step).toFixed(2) + ' m'}
          </span>
          <b>
            {f.demand.toFixed(2)} / {f.limit.toFixed(2)} limit
          </b>
        </div>
      ))}
      {angle > 0 && (
        <div>
          <span>Permanent bend · #{permanent!.indexOf(angle) + 1}</span>
          <b>{((angle * 180) / Math.PI).toFixed(3)}°</b>
        </div>
      )}
    </div>
  )
}
