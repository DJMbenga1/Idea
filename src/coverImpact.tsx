import { useId, useState } from 'react'
import type { Box } from './arena'
import type { Contact } from './ballistics'
import { sectionWidth } from './destruction'
import { clamp } from './model'

export const remaining = (hp: number) =>
  hp === 0 ? 'Gone' : hp < 0.005 ? '<1%' : Math.round(hp * 100) + '%'

export function coverLabel(kind: string, face?: Box['face']) {
  switch (kind) {
    case 'wood':
      return 'Crate'
    case 'masonry':
      return 'Mill wall'
    case 'house':
      return face ? face + ' wall' : 'House wall'
    default:
      return 'Stone barricade'
  }
}

function LayerReport({ contact }: { contact: Contact }) {
  if (!contact.material) return null
  const { strength, layers, chipping } = contact.material
  const depth = layers.reduce((n, l) => n + l.traveled, 0)
  const last = layers.findLast((l) => l.traveled > 0)
  const bounce = contact.result === 'Deflected'
  return (
    <section className="layerReport" aria-label="Material resistance">
      <div>
        <b>Resistance</b>
        <span>{Math.round(strength * 100)}% of intact</span>
      </div>
      {chipping >= 0.005 && (
        <p>Earlier chip · {Math.round(chipping * 100)}% less resistance at the entry face</p>
      )}
      {bounce ? (
        <p>
          Glanced off {layers[0].name.toLowerCase()} at{' '}
          {Math.round((Math.asin(contact.incidence!) * 180) / Math.PI)}° to the surface.
        </p>
      ) : (
        <>
          <div className="layerPath" aria-hidden="true">
            {layers.map((l, i) => (
              <div key={i} style={{ flexGrow: l.length }}>
                <span style={{ width: (100 * l.traveled) / l.length + '%' }} />
              </div>
            ))}
          </div>
          <div className="layerRow layerHead">
            <span>Layer</span>
            <span>Thickness</span>
            <span>Energy lost</span>
          </div>
          {layers.map(({ name, length, absorbed }, i) => (
            <div key={i} className="layerRow">
              <span>{name}</span>
              <span>{(length * 100).toFixed(1)} cm</span>
              <span>
                {!absorbed ? 'Unreached' : absorbed < 0.005 ? '<1%' : Math.round(absorbed * 100) + '%'}
              </span>
            </div>
          ))}
          {contact.result === 'Stopped' && last && (
            <p>
              <b>Stopped in {last.name.toLowerCase()}</b> · {(100 * depth).toFixed(1)} cm into cover
            </p>
          )}
          <p>Gold shows depth reached along the shot line. Losses use launch energy.</p>
        </>
      )}
    </section>
  )
}

// Unfold the long face from west to east or north to south. Vertical
// placement is relative to the original foundation, even after a split.
export function CoverImpact({
  contact,
  fullFlight,
  follow,
}: {
  contact: Contact
  fullFlight: () => void
  follow?: () => void
}) {
  const d = contact.damage!
  const [before, setBefore] = useState(false)
  const pattern = useId()
  const vertical = d.d > d.w,
    span = Math.max(d.w, d.d),
    part = sectionWidth(d)
  const after = d.health[d.section],
    count = d.health.length
  const wood = contact.surface === 'wood'
  const visible = before ? d.marks.slice(0, -1) : d.marks
  const width = 264 / count
  const z = contact.z - d.base
  return (
    <div className="coverImpact">
      <div className="mindLine">
        <label>
          {coverLabel(contact.surface, d.face)} · {span.toFixed(1)} m
        </label>
        <div className="damageToggle">
          <button aria-pressed={before} onClick={() => setBefore(true)}>
            Before
          </button>
          <button aria-pressed={!before} onClick={() => setBefore(false)}>
            After
          </button>
        </div>
      </div>
      <svg
        viewBox="0 0 288 114"
        role="img"
        aria-label={`${before ? 'Before' : 'After'} contact, section ${d.section + 1} of ${count}, ${remaining(before ? d.before : after)} remaining`}
      >
        <defs>
          <pattern id={pattern} width="8" height="8" patternUnits="userSpaceOnUse">
            <path d="M-2,2L2,-2 M0,8L8,0 M6,10L10,6" stroke="#d4b57840" strokeWidth="1.5" />
          </pattern>
        </defs>
        {d.health.map((hp, i) => {
          const active = i === d.section
          const n = active && before ? d.before : hp
          const x = 12 + width * i
          return (
            <g key={i}>
              <rect
                x={x + 1}
                y="12"
                width={width - 2}
                height="59"
                rx="2"
                fill={n === 0 ? `url(#${pattern})` : wood ? '#745338' : '#47595b'}
                stroke={active ? '#ffce75' : '#98aaab88'}
                strokeWidth={active ? 1.6 : 1}
                strokeDasharray={n ? '' : '4 3'}
              />
              {n > 0 && (
                <g stroke="#10191a66" strokeWidth="1">
                  {wood ? (
                    <path d="M16 15 L272 68 M16 68 L272 15 M16 31 H272 M16 52 H272" />
                  ) : (
                    <>
                      <path
                        d={`M${x + 1} 31H${x + width - 1} M${x + 1} 51H${x + width - 1} M${x + width / 2} 12V31 M${x + width / 2} 51V71 M${x + width / 4} 31V51 M${x + width * 0.75} 31V51`}
                      />
                    </>
                  )}
                </g>
              )}
              <text
                textAnchor="middle"
                x={x + width / 2}
                y="87"
                fill={active ? '#ffce75' : '#c7d5d5'}
                fontSize="11"
              >
                {remaining(n)}
              </text>
            </g>
          )
        })}
        {visible.map((m, i) => {
          const x = 12 + (264 * (vertical ? m.y - d.y : m.x - d.x)) / span
          const y = 71 - 59 * clamp(m.height / d.height, 0, 1)
          const latest = i === d.marks.length - 1
          return (
            <g key={i}>
              {latest && <circle cx={x} cy={y} r={7} fill="none" stroke="white" strokeWidth="1.4" />}
              <circle
                cx={x}
                cy={y}
                r={latest ? 4.2 : 2.7}
                fill={latest ? '#ffbf50' : '#a0ded5'}
                stroke="#151c20"
                strokeWidth="1.5"
              />
            </g>
          )
        })}
        <g fill="#a9bfc1" fontSize="10">
          <text x="12" y="105">
            {vertical ? 'North' : 'West'}
          </text>
          <text x="144" y="105" textAnchor="middle">
            {visible.length} {visible.length === 1 ? 'strike' : 'strikes'} · Integrity
          </text>
          <text x="276" y="105" textAnchor="end">
            {vertical ? 'South' : 'East'}
          </text>
        </g>
      </svg>
      <b>
        {after === 0
          ? wood
            ? 'Crate shattered'
            : part.toFixed(2) + ' m section collapsed'
          : 'Cover held'}{' '}
        · {remaining(d.before)} → {remaining(after)}
      </b>
      <p>
        {contact.result} at {Math.abs(z).toFixed(2)} m {z < 0 ? 'below' : 'above'} the base ·{' '}
        {Math.round(contact.before * 100)}% → {Math.round(contact.after * 100)}% energy
      </p>
      {follow && (
        <button className="openFlight" onClick={follow}>
          Watch collapse
        </button>
      )}
      <LayerReport contact={contact} />
      <button className="openFlight" onClick={fullFlight}>
        Show full flight
      </button>
    </div>
  )
}
