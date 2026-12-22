import { useEffect, useRef, useState } from 'react'
import { cash, clamp, date, places, random } from './model'
import { offers, type Company } from './campaign'
import { districts, freight, policyText, recruitSource, sourceCost, supplyRoute } from './world'
import { dealers } from './market'
import type { UI } from './ui'
import './campaignMap.css'

// District boundaries follow the Orna and the east-west rail embankment.
const points = [
  [177, 104],
  [530, 87],
  [558, 280],
  [193, 276],
]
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
const colors = { USA: '#80cbe8', USSR: '#f29a78', Contested: '#b0d1ae' }

function Chart({ c, map, select }: { c: Company; map: number; select: (i: number) => void }) {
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
  const [x, y] = points[map]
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
          <path d={roads} stroke="#759570" strokeWidth="3" />
          <path d={roads} stroke="#1e3624" strokeWidth="1" />
          <path d={rail} stroke="#90a982" strokeWidth="1" />
          <path d={rail} stroke="#90a982" strokeWidth="5" strokeDasharray="1 6" />
        </g>
        <text x="363" y="28" fill="#87bfc0" transform="rotate(47 363 28)">
          ORNA R.
        </text>
        <path d="M42 21L35 45 42 39 49 45Z" fill="#b0d1ae" />
        <text x="42" y="61" textAnchor="middle" fill="#b0d1ae">
          N
        </text>
        {boundaries.map((d, i) => {
          const [px, py] = points[i]
          const held = c.control[i] ?? 'Contested'
          const color = colors[held]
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
                fillOpacity={chosen ? 0.16 : held === 'Contested' ? 0.015 : 0.09}
              />
              <g transform={`translate(${px} ${py})`}>
                <circle r="13" stroke={chosen ? '#ffe29b' : color} fill="#08140e" strokeWidth="2" />
                <path d="M-6 0L0 -6 6 0 0 6Z" fill={chosen ? '#ffe29b' : color} />
                <rect
                  x="-81"
                  y="19"
                  width="162"
                  height="47"
                  fill="#08160fed"
                  stroke={chosen ? '#ffe29b' : color}
                />
                <text textAnchor="middle" y="39" fill={chosen ? '#ffe29b' : '#c4f7ce'} fontSize="22">
                  {places[i].toUpperCase()}
                </text>
                <text textAnchor="middle" y="58" fill={color}>
                  {held.toUpperCase()}
                  {c.world.regions[i].intel ? ' · INTEL' : ''}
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
export function CampaignMap({ ui }: { ui: UI }) {
  const { c } = ui
  const w = c.world
  const { sector: map, selectSector: select } = ui
  const r = w.regions[map]
  const d = districts[map]
  const network = supplyRoute.indexOf(map)
  const m = offers(c).find((j) => j.map === map)
  const rivals = w.rivals.filter((v) => v.map === map)
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.altKey || e.metaKey || e.ctrlKey || document.querySelector('[role=dialog]')) return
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
          Vardania / Northern district · {cash(c.funds)} <span>← ↑ ↓ → Select sector</span>
        </header>
        <Chart c={c} map={map} select={select} />
        <div className="politics">
          <strong>
            {w.policy} · Until {date(w.until)}
          </strong>{' '}
          {policyText(w)}
          <div>
            Home Guard {w.guard}% <span>Parliament</span> Workers’ Front {100 - w.guard}%
          </div>
        </div>
      </section>
      <section className="sectorFile">
        <header>
          {places[map]} <span>{c.control[map] ?? 'Contested'}</span>
        </header>
        <div className="sectorBody">
          <div className="balance">
            <span>USSR</span>
            <div>
              <i style={{ left: (r.pressure + 100) / 2 + '%' }} />
            </div>
            <span>USA</span>
          </div>
          <div className="figures">
            <div>
              Population<b>{d.population.toLocaleString('en-US')}</b>
            </div>
            <div>
              Displaced<b>{r.displaced.toLocaleString('en-US')}</b>
            </div>
            <div>
              Local trust<b>{r.trust}%</b>
            </div>
            <div>
              {d.trade} supply<b>{r.supply}%</b>
            </div>
          </div>
          <button className="routeQuote" onClick={() => ui.go('Armory', network)}>
            {dealers[network].name} · Freight {freight(c, network)}% ↗
          </button>
          <div className="source">
            <strong>{d.source}</strong>
            {r.intel ? (
              <>
                <span> · {r.intel}d left</span>
                <p>
                  {rivals.length
                    ? rivals.map((v) => v.name).join(' & ') + ' inbound tonight.'
                    : 'No rival movement tonight.'}{' '}
                  One fewer hostile on larger contracts.
                </p>
              </>
            ) : (
              <>
                <p>Track rival moves and bypass one hostile on larger contracts.</p>
                <button
                  disabled={c.funds < sourceCost(r)}
                  onClick={() => ui.change((draft) => recruitSource(draft, map))}
                >
                  Recruit source · 5 days · {cash(sourceCost(r))}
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
        <header>
          District wire <span>Latest first</span>
        </header>
        <div tabIndex={0}>
          {w.dispatches.map((entry, i) => (
            <div key={i}>
              <time>{date(entry.day).slice(0, 6)}</time>
              <span>
                {entry.map != null && <b>{places[entry.map]} · </b>}
                {entry.text}
              </span>
            </div>
          ))}
        </div>
      </section>
      <section className="competition">
        <header>
          Rival companies <span>Wins / losses</span>
        </header>
        {w.rivals.map((v) => (
          <div key={v.name}>
            {v.name} · {v.client}
            <span>
              {v.wins} / {v.losses}
            </span>
          </div>
        ))}
      </section>
    </div>
  )
}
