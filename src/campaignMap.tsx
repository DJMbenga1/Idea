import { useEffect, useRef, useState } from 'react'
import { cash, clamp, date, places, random } from './model'
import { offers, type Company } from './campaign'
import { stations, fixes, ornaBridge, easting, northing } from './liaison'
import { Insignia } from './liaisonTelex'
import type { Mission } from './model'
import { districts, freight, policyText, recruitSource, sourceCost, supplyRoute } from './world'
import { dealers } from './market'
import { wireEntries } from './districtWire'
import type { UI } from './ui'
import './campaignMap.css'

// District boundaries follow the Orna and the east-west rail embankment.
const riverN = 'M325 -4 L337 21 332 37 348 54 341 69 365 101 355 116 359 132 343 152 351 174 372 188'
const riverS = 'L382 209 370 232 397 247 399 269 387 279 413 309 410 337 431 362 423 384'
const west = 'L316 192 291 179 245 194 212 185 158 202 105 193 88 181 -4 181'
const east = 'L421 167 442 173 478 155 511 160 530 183 589 189 613 177 724 186'
const boundaries = [
  riverN + west + 'V-4Z',
  riverN + east + 'V-4Z',
  'M423 384 H724 V186 L613 177 589 189 530 183 511 160 478 155 442 173 421 167 372 188 ' + riverS,
  'M423 384 H-4 V181 L88 181 105 193 158 202 212 185 245 194 291 179 316 192 372 188 ' + riverS,
]
const roads =
  'M-5 76 L103 115 177 104 215 119 267 99 299 111 352 102 388 101 439 70 486 72 530 87 608 54 727 48 M177 104 L154 158 171 198 170 228 193 276 150 308 129 389 M530 87 L578 131 580 188 545 232 558 280 620 329 674 389 M-4 328 L98 314 193 276 243 285 316 255 398 264 476 254 511 280 558 280 622 246 731 234'
const rail =
  'M200 -5 L234 51 347 66 388 62 460 31 531 79 593 99 652 96 721 126 M593 99 L617 163 579 223 558 280 519 380'
const terrain = (() => {
  const rng = random(19860314)
  const paths = []
  for (const [x, y, size] of [
    [20, 16, 128],
    [278, 196, 70],
    [649, 329, 174],
    [470, 35, 64],
    [70, 339, 117],
    [706, 47, 81],
    [490, 230, 47],
  ]) {
    for (let r = 12; r < size; r += 8) {
      const line = []
      for (let j = 0; j < 90; j++) {
        const angle = (j * Math.PI) / 45
        const d =
          r * (1 + 0.11 * Math.sin(5 * angle + x) + 0.07 * Math.cos(7 * angle + r / 38)) + 2 * rng()
        line.push(Math.round(x + 1.35 * d * Math.cos(angle)) + ' ' + Math.round(y + d * Math.sin(angle)))
      }
      paths.push('M' + line.join(' ') + 'Z')
    }
  }
  return paths.join(' ')
})()
// Small building footprints follow the road and rail approaches.
const settlements = (() => {
  const rng = random(3491)
  const blocks: string[] = []
  for (const [x, y, bearing] of [
    [98, 114, -0.2],
    [236, 110, -0.36],
    [163, 169, 1.28],
    [454, 71, 0.14],
    [587, 108, 0.22],
    [622, 246, -0.1],
    [549, 238, -1.02],
    [134, 305, -0.4],
    [264, 273, -0.38],
  ]) {
    for (let i = 0; i < 22; i++) {
      const a = (rng() - 0.5) * 58
      const b = (5 + rng() * 13) * (i % 2 ? 1 : -1)
      const dx = Math.round(x + a * Math.cos(bearing) - b * Math.sin(bearing))
      const dy = Math.round(y + a * Math.sin(bearing) + b * Math.cos(bearing))
      blocks.push('M' + dx + ' ' + dy + 'h' + Math.round(2 + rng() * 5) + 'v3H' + dx + 'Z')
    }
  }
  return blocks.join(' ')
})()
function MapGrid() {
  return (
    <g
      fill="#92bda0"
      fontSize="14"
      textAnchor="middle"
      stroke="#0a1d13"
      strokeWidth="3"
      paintOrder="stroke"
    >
      {Array.from({ length: 16 }, (_, i) => {
        const x = 60 + 40 * i
        return (
          <text key={x} x={x} y={354}>
            {easting(x)}
          </text>
        )
      })}
      {Array.from({ length: 7 }, (_, i) => {
        const y = 60 + 40 * i
        return (
          <text key={y} x={14} y={y + 4}>
            {northing(y)}
          </text>
        )
      })}
    </g>
  )
}

function Chart({
  c,
  map,
  select,
  jobs,
}: {
  c: Company
  map: number
  select: (i: number) => void
  jobs?: Mission[]
}) {
  const [zoom, setZoom] = useState(1)
  const frame = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = frame.current!
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey) return
      e.preventDefault()
      setZoom((z) => Math.min(2, Math.max(1, z - Math.sign(e.deltaY) * 0.25)))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  const [x, y] = fixes[map]
  const w = 720 / zoom,
    h = 380 / zoom
  return (
    <div className="chartFrame" ref={frame}>
      <svg
        preserveAspectRatio="xMidYMid slice"
        viewBox={[clamp(x - w / 2, 0, 720 - w), clamp(y + 20 - h / 2, 0, 380 - h), w, h].join(' ')}
        aria-label="Northern district campaign map"
      >
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M0 40V0H40" fill="none" stroke="#8dc897" opacity=".29" />
            <path
              d="M0 5V0H5M35 0H40V5M0 35V40H5M35 40H40V35"
              stroke="#9be5aa"
              opacity=".45"
              fill="none"
            />
          </pattern>
        </defs>
        <rect width="720" height="380" fill="#0a1d13" />
        <g fill="none">
          <path d={terrain} stroke="#305335" strokeWidth=".9" />
          <rect width="720" height="380" fill="url(#grid)" />
          <path d={riverN + riverS} stroke="#244e57" strokeWidth="12" />
          <path d={riverN + riverS} stroke="#538c90" strokeWidth="5" />
          <path d={settlements} fill="#96b386" opacity=".52" />
          <path d={roads} stroke="#96ae85" strokeWidth="3" />
          <path d={roads} stroke="#1e3624" strokeWidth="1" />
          <g transform={`translate(${ornaBridge[0]} ${ornaBridge[1]}) rotate(-7)`}>
            <title>Orna bridge · Air photo 0540Z</title>
            <path d="M-14 -6L-10 -3H10L14 -6M-14 6L-10 3H10L14 6" stroke="#eadba1" strokeWidth="2" />
          </g>
          <path d={rail} stroke="#90a982" strokeWidth="1" />
          <path d={rail} stroke="#90a982" strokeWidth="5" strokeDasharray="1 6" />
        </g>
        <MapGrid />
        <text x="363" y="34" fill="#95cccc" transform="rotate(47 363 34)">
          ORNA R.
        </text>
        <path d="M42 32L35 56 42 50 49 56Z" fill="#b0d1ae" />
        <text x="42" y="71" textAnchor="middle" fill="#b0d1ae">
          N
        </text>
        {boundaries.map((d, i) => {
          const [px, py] = fixes[i]
          const held = c.control[i]
          const offer = jobs?.find((job) => job.map === i)
          const side = jobs ? offer?.client : held
          const color = side ? stations[side].color : '#b0d1ae'
          const { pressure, intel } = c.world.regions[i]
          const axis = pressure > 0 ? 'USA' : 'USSR'
          const length = 22 + Math.abs(pressure) * 0.6
          const chosen = map === i
          return (
            <g
              key={i}
              role="button"
              aria-label={places[i]}
              aria-pressed={chosen}
              tabIndex={0}
              onClick={() => select(i)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  select(i)
                }
              }}
            >
              <path
                d={d}
                stroke="#97b198"
                strokeWidth="1.4"
                strokeDasharray="5 4"
                fill={color}
                fillOpacity={chosen ? 0.16 : side ? 0.09 : 0.015}
              />
              <g transform={`translate(${px} ${py})`}>
                {!jobs && Math.abs(pressure) >= 8 && (
                  <g
                    transform={`scale(${pressure > 0 ? 1 : -1} 1)`}
                    stroke={stations[axis].color}
                    fill="none"
                    strokeWidth="2.5"
                  >
                    <path d={`M-${25 + length} 0H-25L-35 -6M-25 0L-35 6`} />
                  </g>
                )}
                {chosen && (
                  <path
                    stroke="#ffe29b"
                    strokeWidth="2"
                    fill="none"
                    d="M-26 -6v-12h12 M14 -18h12v12 M-26 6v9h12 M14 15h12V6"
                  />
                )}
                {side ? (
                  <g stroke={color} strokeWidth="2">
                    <rect x="-18" y="-13" width="36" height="23" fill="#09150f" />
                    {jobs ? (
                      <path d="M-18 -13L0 1 18 -13" fill="none" />
                    ) : (
                      <path d="M-18 -13L18 10M18 -13L-18 10" />
                    )}
                  </g>
                ) : (
                  <g>
                    <circle r="11" stroke={color} fill="#08140e" strokeWidth="2" />
                    <path d="M-5 0L0 -5 5 0 0 5Z" fill={color} />
                  </g>
                )}
                <rect
                  x="-85"
                  y="20"
                  width="170"
                  height="42"
                  fill="#06150ef5"
                  stroke={chosen ? '#ffe29b' : color}
                />
                <text textAnchor="middle" y="38" fill={chosen ? '#ffe29b' : '#c4f7ce'} fontSize="21">
                  {places[i].toUpperCase()}
                </text>
                <text textAnchor="middle" y="56" fill={color}>
                  {jobs
                    ? offer
                      ? offer.client.toUpperCase() + ' · ' + cash(offer.pay)
                      : 'NO ORDER'
                    : (held ?? 'Contested').toUpperCase() + (intel ? ' · INTEL' : '')}
                </text>
              </g>
            </g>
          )
        })}
      </svg>
      <button onClick={() => setZoom(1)} title="Reset zoom">
        Wheel zoom · {Math.round(zoom * 100)}%
      </button>
    </div>
  )
}
function Shift({ now, before, lower = false }: { now: number; before?: number; lower?: boolean }) {
  if (before == null || now === before) return null
  const delta = now - before
  const label = (delta > 0 ? '+' : '') + delta
  return (
    <span
      className={'dailyShift ' + (delta > 0 !== lower ? 'green' : 'red')}
      title={'Since yesterday · ' + label}
    >
      {label}
    </span>
  )
}
export function CampaignMap({ ui }: { ui: UI }) {
  const { c } = ui
  const w = c.world
  const { sector: map, selectSector: select } = ui
  const r = w.regions[map]
  const d = districts[map]
  const prior = w.previous?.[map]
  const network = supplyRoute.indexOf(map)
  const [traffic, showTraffic] = useState(false)
  const jobs = offers(c)
  const m = jobs.find((j) => j.map === map)
  const rivals = w.rivals.filter((v) => v.map === map)
  const quote = freight(c, network)
  const wire = wireEntries(w)
  const recent = 6
  const entry = (i: number) => {
    const { day, map, from, text, count } = wire[i]
    return (
      <div className="wireEntry" key={i}>
        <time>{(!i || i === recent || wire[i - 1].day !== day) && date(day).slice(0, 6)}</time>
        <span>
          {from && <strong>{from.toUpperCase()} / </strong>}
          {map != null && <b>{places[map]} · </b>}
          {text}
          {count > 1 && ' ×' + count}
        </span>
      </div>
    )
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.altKey || e.metaKey || e.ctrlKey || document.querySelector('[role=dialog]')) return
      if (e.key.toLowerCase() === 'f' && !e.repeat) showTraffic((on) => !on)
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault()
        select(e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? map ^ 1 : 3 - map)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [map, select])
  return (
    <div className="theater">
      <section className="atlas">
        <header>
          <div>
            Orna · Sheet 04 <span> / ← ↑ ↓ →</span>
          </div>
          <div className="overlayKeys" role="group" aria-label="Map overlay" aria-keyshortcuts="F">
            <button aria-pressed={!traffic} onClick={() => showTraffic(false)}>
              Front
            </button>
            <button aria-pressed={traffic} onClick={() => showTraffic(true)}>
              Contracts
            </button>
            <span>[F]</span>
          </div>
        </header>
        <Chart c={c} map={map} select={select} jobs={traffic ? jobs : undefined} />
        <div className="politics">
          <strong>
            {w.policy} · Until {date(w.until).slice(0, 6)}
          </strong>{' '}
          {policyText(w)}
          <div>
            <b style={{ color: stations.USA.color }}>Home Guard {w.guard}%</b>
            <span>Parliament</span>
            <b style={{ color: stations.USSR.color }}>Workers’ Front {100 - w.guard}%</b>
          </div>
        </div>
      </section>
      <section className="sectorFile">
        <header>
          {places[map]} <span>{c.control[map] ? c.control[map] + ' control' : 'Contested'}</span>
        </header>
        <div className="sectorBody">
          <div
            className="balance"
            title="Net military pressure. A coloured end indicates enough strength to take the sector."
          >
            <span>USSR</span>
            <div>
              {prior && r.pressure !== prior.pressure && (
                <span
                  className="lastPressure"
                  title="Yesterday’s front"
                  style={{ left: (prior.pressure + 100) / 2 + '%' }}
                />
              )}
              <i style={{ left: (r.pressure + 100) / 2 + '%' }} />
            </div>
            <span>USA</span>
          </div>
          <div className="figures">
            <div>
              Displaced
              <b>
                {r.displaced.toLocaleString('en-US')}
                <Shift now={r.displaced} before={prior?.displaced} lower />
              </b>
            </div>
            <div>
              Local trust
              <b>
                {r.trust}%<Shift now={r.trust} before={prior?.trust} />
              </b>
            </div>
            <div>
              {d.trade} supply
              <b>
                {r.supply}%<Shift now={r.supply} before={prior?.supply} />
              </b>
            </div>
          </div>
          <button className="routeQuote" onClick={() => ui.go('Armory', network)}>
            {dealers[network].name}
            {quote !== 0 && ' · Freight ' + (quote > 0 ? '+' : '') + quote + '%'} ↗
          </button>
          <div className="source">
            <strong>{d.source}</strong>
            {r.intel ? (
              <>
                <span> · {r.intel}d left</span>
                <p>
                  {rivals.length ? rivals.map((v) => v.name).join(' & ') : 'No rivals'} inbound tonight.
                </p>
              </>
            ) : (
              <>
                <span className="mapCash">{cash(c.funds)}</span>
                <p>5 days of reports · One fewer sentry on larger jobs</p>
                <button
                  disabled={c.funds < sourceCost(r)}
                  onClick={() => ui.change((draft) => recruitSource(draft, map))}
                >
                  Recruit source · {cash(sourceCost(r))}
                </button>
              </>
            )}
          </div>
          {m ? (
            <button className="mapJob" onClick={() => ui.brief(m)}>
              <span>
                {m.client} · {m.task ?? 'Capture'}
                {m.stage && ' · ' + m.stage + '/2'}
              </span>
              <span>
                Review {m.name} · {cash(m.pay)} &gt;
              </span>
            </button>
          ) : (
            <button className="mapJob" onClick={() => select(w.commitment!.map)}>
              Return to {w.commitment!.name} &gt;
            </button>
          )}
        </div>
      </section>
      <section className="wireLog">
        <header>District wire</header>
        <div tabIndex={0}>
          {wire.slice(0, recent).map((_, i) => entry(i))}
          {wire.length > recent && (
            <details className="fieldNotes">
              <summary>Earlier · {wire.length - recent}</summary>
              {wire.slice(recent).map((_, i) => entry(i + recent))}
            </details>
          )}
        </div>
      </section>
      <section className="competition">
        <header>
          Rival companies <span>Wins / losses</span>
        </header>
        {w.rivals.map((v) => (
          <div key={v.name}>
            <b style={{ color: stations[v.client].color }}>
              <Insignia side={v.client} />
              {v.name} · {v.client}
            </b>
            <span>
              {v.wins} / {v.losses}
            </span>
          </div>
        ))}
      </section>
    </div>
  )
}
