import { TearProfile } from './fractureReview'
import { TissueResponse } from './responsePlots'
import type { Track } from './anatomy'
import { useEffect, useId, useRef, useState } from 'react'
import { ArrowRight, Shield } from 'lucide-react'
import { halfWidth, rowAt, taper, top, width, zoneName, type Armor, type Plate } from './armor'
import type { ImpactReview, Shot } from './ballistics'
import { drawImpact } from './impactView'

const percent = (n: number) => Math.round(n * 100) + '%'

function PlateGrid({ armor, face, zone }: { armor: Armor; face: Plate; zone?: number }) {
  const id = useId()
  const cut = 100 * (0.5 - halfWidth(top) / width)
  const outline = `${cut},0 ${100 - cut},0 100,${rowAt(taper) * 100} 100,100 0,100 0,${rowAt(taper) * 100}`
  const values = armor[face]
  return (
    <svg
      viewBox="-1 -1 102 102"
      role="img"
      aria-label={
        face + ' plate integrity by row, left to right as worn. ' + values.map(percent).join(', ')
      }
    >
      <defs>
        <clipPath id={id}>
          <polygon points={outline} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        {values.map((n, i) => {
          const x = ((i % 3) * 100) / 3,
            y = (Math.floor(i / 3) * 100) / 3
          return (
            <g key={i}>
              <title>
                {zoneName(i)} · {percent(n)} integrity
              </title>
              <rect
                x={x}
                y={y}
                width={100 / 3}
                height={100 / 3}
                fill={n === 0 ? '#732f32' : n < 0.5 ? '#775625' : n < 1 ? '#375654' : '#264447'}
                stroke="#121a1d"
                strokeWidth={1.2}
              />
              {zone === i && (
                <rect
                  x={x + 1.5}
                  y={y + 1.5}
                  width={100 / 3 - 3}
                  height={100 / 3 - 3}
                  fill="none"
                  stroke="var(--gold)"
                  strokeWidth={2}
                />
              )}
              <text
                textAnchor="middle"
                x={x + 100 / 6}
                y={y + (i === 0 || i === 2 ? 23 : 20)}
                fontSize={10}
                fontWeight="600"
                fill={n === 1 ? '#96d7cc' : '#fff5e1'}
              >
                {Math.round(100 * n)}
              </text>
            </g>
          )
        })}
      </g>
      <polygon points={outline} fill="none" stroke="#84a6a5" />
    </svg>
  )
}

export function PlateStatus({ armor }: { armor: Armor }) {
  return (
    <details className="plateStatus">
      <summary>
        <Shield size={13} />
        Plate integrity
      </summary>
      <div>
        {(['front', 'back'] as const).map((face) => (
          <div key={face}>
            <PlateGrid armor={armor} face={face} />
            {face} plate
          </div>
        ))}
      </div>
      <p>Percent remaining in each zone, from the wearer’s left to right.</p>
    </details>
  )
}

function LayerPath({ track, depth, through }: { track: Track; depth: number; through: boolean }) {
  const cm = (v: number) => (v * 100).toFixed(1) + ' cm'
  return (
    <div className="tissuePath">
      <div className="pathScale" aria-hidden="true">
        {track.layers.map((l, i) => (
          <span key={i} className={l.kind} style={{ width: percentOf(l.end - l.start, depth) }} />
        ))}
      </div>
      <div className="pathRow">
        <span>Layer</span>
        <span>Distance</span>
        <span>Absorbed</span>
      </div>
      {track.layers.map((l, i) => (
        <div key={i} className="pathRow">
          <span className={l.kind}>{l.name}</span>
          <span>{cm(l.end - l.start)}</span>
          <span>{(l.absorbed * 100).toFixed(1)}%</span>
        </div>
      ))}
      <p>
        {through
          ? (track.remainder * 100).toFixed(1) + '% carried into the next part of the flight'
          : track.remainder > 0
            ? 'Region boundary reached · ' +
              (100 * track.remainder).toFixed(1) +
              '% left when tracing ended'
            : 'Energy spent at ' + cm(track.traveled)}
        . Percentages use launch energy.
      </p>
    </div>
  )
}
const percentOf = (n: number, total: number) => (total ? (100 * n) / total : 0) + '%'

function Projection({
  hit,
  profile = false,
  internal,
}: {
  hit: ImpactReview
  profile?: boolean
  internal: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (canvas.current) drawImpact(canvas.current, hit, profile, internal)
  }, [hit, profile, internal])
  return (
    <figure>
      <canvas
        ref={canvas}
        width="220"
        height="220"
        role="img"
        aria-label={
          (profile ? 'Side view of ' : 'Incoming path to ') + hit.name + ' · ' + hit.strike.region
        }
      />
      <figcaption>
        {profile ? (internal ? 'Side view · detail' : 'Side view') : 'Along flight'}
      </figcaption>
    </figure>
  )
}

export function ImpactDetail({
  flow,
  hit,
  shot,
  select,
  inspect,
  time,
}: {
  flow?: import('./fluid').Flow
  hit: ImpactReview
  shot: Shot
  select: (hit: ImpactReview) => void
  inspect: () => void
  time: string
}) {
  const { armor, strike, before, incident, residual } = hit
  const [showAnatomy, setShowAnatomy] = useState(true)
  const track = strike.tissue?.track
  const internal = !!track && showAnatomy
  const contact = armor && strike.contact
  const location = (strike.limb ? strike.limb.split(' ')[0] + ' ' : '') + strike.region
  return (
    <div className="mindSection impactReview">
      <div className="mindLine">
        <label>At impact · {time}</label>
        <button onClick={inspect} aria-label={'Inspect ' + hit.name}>
          {hit.name} <ArrowRight size={13} />
        </button>
      </div>
      {shot.impacts && shot.impacts.length > 1 && (
        <div className="impactChain">
          <div>
            <span>Body contacts</span>
            <span>Energy in → out</span>
          </div>
          {shot.impacts.map((h, i) => {
            const c = shot.contacts[h.contactIndex]
            return (
              <button key={h.contactIndex} aria-pressed={h === hit} onClick={() => select(h)}>
                <strong>{i + 1}</strong>
                <span>
                  {h.name.split(' · ').at(-1)} · {h.strike.limb?.split(' ')[0]} {h.strike.region}
                </span>
                <span>
                  {percent(h.incident)} → {percent(c.after)}
                </span>
              </button>
            )
          })}
        </div>
      )}
      <div className="impactViews">
        <Projection hit={hit} internal={internal} />
        <Projection hit={hit} profile internal={internal} />
      </div>
      <div className="mindLine">
        <b>{location}</b>
        <span>
          {hit.stance} · {internal ? 'Internal view' : armor ? 'Teal marks armor' : 'No plates'}
        </span>
      </div>
      {track && (
        <label className="toggleBones">
          <input type="checkbox" checked={internal} onChange={(e) => setShowAnatomy(e.target.checked)} />
          Show anatomy
        </label>
      )}
      {strike.tissue && (
        <p>
          Path across region · {(strike.tissue.depth * 100).toFixed(1)} cm ·{' '}
          {strike.tissue.graze
            ? 'Graze'
            : strike.tissue.bone
              ? 'Bone in path · ' + strike.tissue.bone
              : track?.layers.some((l) => l.kind === 'Organ')
                ? 'Organ contact'
                : 'Soft tissue'}
        </p>
      )}
      {track && (
        <LayerPath
          through={shot.contacts[hit.contactIndex].result === 'Through'}
          track={track}
          depth={strike.tissue!.depth}
        />
      )}
      {strike.response?.channel && (
        <div className="responsePlot channelReport">
          <div>
            <span>Permanent channel</span>
            <b>{(strike.response.channel.length * 100).toFixed(1)} cm long</b>
          </div>
          {strike.response.channel.profile ? (
            <TearProfile profile={strike.response.channel.profile} flow={flow} />
          ) : (
            <div>
              <span>Diameter at rest</span>
              <b>{(strike.response.channel.radius * 2000).toFixed(1)} mm</b>
            </div>
          )}
          <p>
            The teal outline in Side view marks the channel. A later shot spends no energy over the part
            it follows.
          </p>
        </div>
      )}
      {strike.response && <TissueResponse key={hit.contactIndex} response={strike.response} />}
      {armor && contact && before != null ? (
        <div className="plateImpact">
          <PlateGrid armor={armor} face={contact.face} zone={contact.zone} />
          <div>
            <b>
              {contact.face} plate ·{' '}
              {residual === 0 ? 'Stopped' : before === 0 ? 'Open zone' : 'Penetrated'}
            </b>
            <p>
              {zoneName(contact.zone)} as worn
              <br />
              {percent(before)} → {percent(armor[contact.face][contact.zone])} integrity
              <br />
              {Math.round((Math.acos(contact.incidence) * 180) / Math.PI)}° from normal
            </p>
          </div>
        </div>
      ) : armor ? (
        <p>This contact fell outside plate coverage.</p>
      ) : null}
      {shot.contacts[hit.contactIndex + 1]?.surface.endsWith('plate on exit') && (
        <p>
          {shot.contacts[hit.contactIndex + 1].surface} · {shot.contacts[hit.contactIndex + 1].result} ·{' '}
          {percent(shot.contacts[hit.contactIndex + 1].after)} left
        </p>
      )}
      <p>
        {percent(incident)} energy on arrival
        {contact &&
          (residual === 0 ? ' · Blunt impact only' : ' · ' + percent(residual) + ' reached the body')}
      </p>
    </div>
  )
}
