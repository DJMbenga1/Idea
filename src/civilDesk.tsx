import { useEffect, useState } from 'react'
import { ArrowUpRight, RadioTower, Volume2, VolumeX } from 'lucide-react'
import { offers } from './campaign'
import { requisition, warning } from './civilDefence'
import { options, reply } from './management'
import { cash, clock, date, type Mission } from './model'
import { decodeClip } from './samples'
import type { UI } from './ui'
import './civilDesk.css'

export function PowerNote({ ui, m }: { ui: UI; m: Mission }) {
  const a = m.blackout
  if (!a) return null
  return (
    <button className="powerNote" onClick={ui.civil}>
      <RadioTower size={18} /> Air warning {clock(a.siren)} · Blackout {clock(a.cut)} ·{' '}
      {a.circuit === 'Off' ? 'No backup' : a.circuit + ' powered'} [C] ↗
    </button>
  )
}

function SirenTest() {
  const [audio, play] = useState<AudioContext>()
  const [failed, fail] = useState(false)
  useEffect(
    () => () => {
      void audio?.close()
    },
    [audio],
  )
  async function test() {
    if (audio) return play(undefined)
    try {
      const ctx = new AudioContext()
      play(ctx)
      const tone = ctx.createBufferSource()
      tone.buffer = await decodeClip(ctx, 'siren')
      if (ctx.state === 'closed') return
      tone.connect(ctx.destination)
      tone.onended = () => play((current) => (current === ctx ? undefined : current))
      tone.start()
    } catch {
      play(undefined)
      fail(true)
    }
  }
  return (
    <button className="sirenTest" onClick={test} disabled={failed}>
      {audio ? <VolumeX size={16} /> : <Volume2 size={16} />}
      {failed ? 'Audio unavailable' : audio ? 'Stop siren' : 'Test siren'}
    </button>
  )
}

// Silhouettes on the district repeater. Each selector lights just its own load.
function District({ load }: { load?: string }) {
  return (
    <svg className="district" viewBox="0 0 868 148" aria-hidden="true">
      <defs>
        <pattern id="graticule" width="31" height="24" patternUnits="userSpaceOnUse">
          <path d="M31 0H0V24" fill="none" stroke="#548565" opacity=".35" />
        </pattern>
        <pattern id="windows" width="12" height="14" patternUnits="userSpaceOnUse">
          <rect x="1" y="2" width="7" height="8" fill="#ffd282" />
        </pattern>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#0a1a17" />
          <stop offset="1" stopColor="#528570" />
        </linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0h868v148H0z" />
      <path
        fill="#315745"
        d="M0 89L87 63L148 79L204 62L231 67L327 23L372 38L469 16L661 71L693 62L713 65L759 39L868 68V148H0Z"
      />
      <path fill="#234439" d="M0 71L144 104L221 74L309 90L489 44L606 74L680 89L776 63L868 83V148H0Z" />
      <path fill="url(#graticule)" d="M0 0h868v148H0z" />
      <path
        fill="#071512"
        d="M0 104h21v-9h48V81h10V70h8V58h6V40h4V58h6V70h9V81h7v8h67v22h38V79h22V61h60V48h37V61h37v11h19v38h48V78l34-13v13l34-13v13l34-13v13h11l3-55h9l3 55h12l2-38h8l2 38h17v32h39V90l35-19h75l26 19v20h87v38H0Z"
      />
      <g fill="none" stroke="#091710" strokeWidth="2">
        <path d="M788 111l17-90 17 90m-32-3 27-25-20-19 15-14-12-11 5-18 5 18-12 11 15 14-20 19 28 25M779 40h52m-56 23h60M804 22l-25 18m26-18 26 18m-29-20h6" />
        <path
          d="M775 63Q681 120 609 78M779 40Q697 98 609 78M831 40Q856 53 868 54M835 63Q859 71 868 73M184 89Q221 98 247 62"
          strokeWidth="1"
        />
        <path d="M226 81V33m-9 7h18m-18 6h18M365 66V26m-10 6h20M480 65V48h38v17" />
      </g>
      <g fill="#93c69d">
        <path d="M549 22h17v4h-17zm36 17h15v3h-15zM320 51h6v6h6v6h-6v6h-6v-6h-6v-6h6z" />
        <circle cx="95" cy="78" r="4" />
      </g>
      <g fill="url(#windows)">
        <path opacity={load === 'shelter' ? 1 : 0.1} d="M37 99h139v12H37zM81 86h24v12H81z" />
        <path opacity={load === 'ward' ? 1 : 0.1} d="M253 70h119v40H253z" />
        <path opacity={load === 'field' ? 1 : 0.1} d="M457 83h143v26H457z" />
      </g>
      <g fill="#ffad5c">
        <circle cx="805" cy="20" r="2" />
        <circle cx="557" cy="20" r="2" />
        <circle cx="592" cy="37" r="2" />
      </g>
      <path fill="#071512" d="M0 111h868v37H0z" />
      {['Shelter', 'Ward', 'Night detail', 'Reserve'].map((name, i) => {
        const on = load === ['shelter', 'ward', 'field', 'hold'][i]
        return (
          <g
            key={name}
            transform={'translate(' + (108 + i * 217) + ' 132)'}
            fill={on ? '#ffcf78' : '#83ae94'}
          >
            <circle cy="-18" r="3" />
            <text
              textAnchor="middle"
              y="6"
              letterSpacing="2"
              fontSize="17"
              fontFamily="Display, monospace"
            >
              {name.toUpperCase()}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export function CivilDesk({ ui, job, close }: { ui: UI; job?: Mission; close: () => void }) {
  const { c, change } = ui
  const call = requisition(c)
  const sector = warning(c)
  const d = call?.dispatch
  const [selection, select] = useState('shelter')
  const chosen = d?.choice ?? selection
  const choices = call ? options(c, call) : []
  const item = choices.find((o) => o.key === chosen)
  const blocked = item && (item.block || (item.cost > c.funds && 'Insufficient funds'))
  const mission = offers(c).find((m) => m.blackout)
  const prior = c.inbox.find((m) => m.title.startsWith('All clear — '))
  return (
    <section className="civilDesk">
      <div className="cdStrip">
        <span className="cdBadge" aria-hidden="true" />
        <div>
          <label>Drevnik · Northern district / CD–04</label>
          <h2>{sector ? sector.location + ' · Blackout order' : 'District all clear'}</h2>
        </div>
        <span className="spacer" />
        <span>{date(c.day)}</span>
        <SirenTest />
      </div>
      <District load={sector ? chosen : undefined} />
      {sector && call && d ? (
        <>
          <div className="cdNotice">
            <div>
              <b>Night watch</b> <span>{clock(sector.siren)} Siren</span>{' '}
              <span>{clock(sector.cut)} Mains off</span>
            </div>
            <p>{call.body}</p>
          </div>
          {!d.answer && (
            <div className="cdChoices">
              {choices.map((o) => (
                <button key={o.key} aria-pressed={chosen === o.key} onClick={() => select(o.key)}>
                  <i /> {o.label} <small>{cash(o.cost)}</small>
                </button>
              ))}
            </div>
          )}
          <div className="cdDecision" role="status">
            {d.answer ? (
              <>
                <b>Order filed</b> {d.answer}
              </>
            ) : (
              item && (
                <>
                  <b>Trailer set № 1</b> {item.effect}
                  {blocked && <strong>{blocked}</strong>}
                </>
              )
            )}
          </div>
          <div className="cdFoot">
            {mission ? (
              <button
                onClick={() => {
                  close()
                  if (!job?.blackout) ui.brief(mission)
                }}
              >
                {job?.blackout ? 'Return to briefing' : 'Review ' + mission.location}{' '}
                <ArrowUpRight size={16} />
              </button>
            ) : (
              <span>Committed elsewhere · No contract in this sector</span>
            )}
            <span className="spacer" />
            {item ? (
              <>
                <span>
                  {blocked
                    ? 'Available ' + cash(c.funds)
                    : 'Balance after order ' + cash(c.funds - item.cost)}
                </span>
                <button
                  className="primary"
                  disabled={!!blocked}
                  onClick={() => change((draft) => reply(draft, d.serial, item.key))}
                >
                  File order · {cash(item.cost)}
                </button>
              </>
            ) : (
              <button className="primary" onClick={close}>
                Close log
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="cdDecision">
          <b>{prior ? prior.title + ' · ' + date(prior.day) : 'District exchange'}</b>
          {prior ? prior.body : 'No interruption scheduled tonight.'} Monitor Radio Orna on 6115 kHz for
          civil defence notices.
        </div>
      )}
    </section>
  )
}
