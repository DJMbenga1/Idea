import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Moon, X } from 'lucide-react'
import { rest } from './aftercare'
import { sleepDelay } from './alertness'
import { memberById } from './career'
import { date, last, ready, clock, type Soldier } from './model'
import { debt, relief, stateOf, takeShift, tired, type Night } from './nights'
import { reputation } from './social'
import { Avatar, type UI } from './ui'
import './barracks.css'

function Band({ n }: { n: Night }) {
  // Eight hourly bins from lights out. The pattern records the part of
  // the night disturbed, not a series of simulated vital signs.
  const start =
    n.pattern === 'Late' ? 0 : n.pattern === 'Early' ? 8 - n.lost : Math.floor((8 - n.lost) / 2)
  return (
    <span className="nightBand" aria-hidden>
      {Array.from({ length: 8 }, (_, i) => (
        <i key={i} data-awake={i >= start && i < start + n.lost} />
      ))}
    </span>
  )
}
function Log({ ui, s }: { ui: UI; s: Soldier }) {
  const f = ui.c.files[s.id]
  const rows = f.nights?.slice().reverse() ?? []
  const [day, choose] = useState<number>()
  const n = rows.find((x) => x.day === day) ?? rows[0]
  const recent = f.tours
    .slice()
    .reverse()
    .flatMap((t) =>
      (t.reflection?.events ?? [])
        .filter((e) => e.kind === 'Sleep loss' || e.kind === 'Watch partner')
        .map((e) => ({
          t,
          e,
          report:
            ui.c.reports.find((r) => r.day === t.day) ??
            (ui.c.lifeline?.day === t.day ? ui.c.lifeline : undefined),
        })),
    )
    .filter((x) => x.report)
  const [selection, select] = useState(() =>
    recent.findIndex(
      ({ e }) =>
        e.time === ui.reminder?.time && e.origin === ui.reminder.origin && e.kind === ui.reminder.kind,
    ),
  )
  const lastEvent = recent[Math.max(0, selection)]
  const peer = n?.relief && memberById(ui.c, n.relief.peer)
  return (
    <section className="nightHistory">
      <div className="nightTitle">
        <div>
          <h3>{s.name}</h3>
          {!!s.outlook?.strain && <small>Strain {s.outlook.strain}/100</small>}
        </div>
        <button className="fileLink" onClick={() => ui.profile(s.id, 'Outlook')}>
          Outlook <ArrowUpRight size={15} />
        </button>
      </div>
      <div className="nightKey">
        <b>Morning log</b>
        {n && (
          <>
            <span>Asleep</span>
            <span>Awake</span>
          </>
        )}
      </div>
      {!n ? (
        <div className="nightEmpty">
          <Moon size={28} />
          <p>First night ahead</p>
        </div>
      ) : (
        <>
          <div className="nightTable">
            <div className="nightAxis">
              <span>Date</span>
              <div>
                {['22', '23', '00', '01', '02', '03', '04', '05'].map((x) => (
                  <span key={x}>{x}</span>
                ))}
              </div>
              <span>Slept</span>
            </div>
            <div className="nightRows">
              {rows.map((x) => (
                <button
                  key={x.day}
                  aria-pressed={x === n}
                  aria-label={date(x.day) + ' · ' + (8 - x.lost) + ' hours asleep'}
                  onClick={() => {
                    choose(x === rows[0] ? undefined : x.day)
                    select(recent.findIndex(({ e }) => e.origin === x.day))
                  }}
                >
                  <span>{date(x.day).slice(0, 6)}</span>
                  <Band n={x} />
                  <b>{8 - x.lost} h</b>
                </button>
              ))}
            </div>
          </div>
          <div className="nightNote">
            <small>
              {n.duty} · Sleep owed {n.before === n.after ? '' : n.before + ' → '}
              {n.after} h
            </small>
            <b>{n.cause}</b>
            <p>“{n.quote}”</p>
            {n.relief && peer && (
              <small>
                {n.relief.hours > 0
                  ? 'Covered for ' + last(peer) + ' · +1 h owed'
                  : last(peer) + ' took the watch · −2 h owed'}
              </small>
            )}
          </div>
        </>
      )}
      {lastEvent && (!day || lastEvent.e.origin === day) && (
        <div className="nightReplay">
          <div className="nightTitle">
            <select
              aria-label="Combat reactions"
              value={Math.max(0, selection)}
              onChange={(e) => {
                select(+e.target.value)
                choose(undefined)
              }}
            >
              {recent.map(({ t, e }, i) => (
                <option key={i} value={i}>
                  {date(t.day).slice(0, 6)} · {t.name} · {e.kind}
                </option>
              ))}
            </select>
            <button
              className="fileLink"
              title={lastEvent.e.detail}
              onClick={() => ui.watchOutlook(lastEvent.report!, s.id, lastEvent.e)}
            >
              Watch {clock(lastEvent.e.time)} ↗
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
function Plans({ ui, s }: { ui: UI; s: Soldier }) {
  const c = ui.c
  const offer = relief(c, s)
  const exchange = c.encounters?.findLast(
    (e) => e.day === c.day && e.title === 'Took the morning watch' && (e.a === s.id || e.b === s.id),
  )
  const volunteer = exchange && memberById(c, exchange.a)
  const short = tired(s) && ready(s)
  return (
    <section className="nightPlan">
      {(exchange || offer || short) && <h3>Morning watch</h3>}
      {exchange && volunteer ? (
        <div className="nightOffer">
          <p>{exchange.context}</p>
          <p>
            {last(volunteer)} · “{exchange.lines[0]}”
          </p>
          <p>
            {last(memberById(c, exchange.b)!)} · “{exchange.lines[1]}”
          </p>
          <small>{exchange.changes[s.id === exchange.a ? 0 : 1]}</small>
        </div>
      ) : offer ? (
        <div className="nightOffer">
          <div className="nightCaller">
            <Avatar s={offer.v} />
            <div>
              <b>{offer.v.name}</b>
              <small>
                {offer.kind} · Trust {reputation(s, offer.v.id)}%
              </small>
            </div>
          </div>
          <p>“{offer.line}”</p>
          <div className="nightCost">
            <span>{last(s)}</span>
            <b>
              {debt(s)} → {debt(s) - 2} h owed
            </b>
          </div>
          <div className="nightCost">
            <span>{last(offer.v)}</span>
            <b>
              {debt(offer.v)} → {debt(offer.v) + 1} h owed
            </b>
          </div>
          <button
            className="nightAction accept"
            disabled={!!offer.blocked}
            onClick={() => ui.change((d) => takeShift(d, s.id, offer.v.id, c.day))}
          >
            Accept {last(offer.v)}’s offer ↗
          </button>
          <small>{offer.blocked || 'Uses today’s off-duty meeting.'}</small>
        </div>
      ) : (
        short && <p>No volunteer today.</p>
      )}
      <h3>Duty status</h3>
      <button
        className="nightAction"
        disabled={c.funds < 0}
        aria-pressed={!!s.restDay}
        onClick={() => ui.change((d) => rest(d, s.id))}
      >
        {s.restDay ? 'Cancel protected rest' : 'Give protected rest'}
        <span>1 day</span>
      </button>
      <small>Misses deployment and training. Recovers up to 7 h.</small>
      {tired(s) && ready(s) && (
        <>
          <h3>On deployment</h3>
          <p title={'Recognition +' + sleepDelay(s).toFixed(2) + ' s'}>
            Slower response{debt(s) >= 5 ? ' · Risk of further lapses' : ''}
          </p>
        </>
      )}
    </section>
  )
}
export function Barracks({ ui, initial, close }: { ui: UI; initial: number; close: () => void }) {
  const c = ui.c
  const roster = [...c.team].sort(
    (a, b) => debt(b) - debt(a) || (b.outlook?.strain ?? 0) - (a.outlook?.strain ?? 0),
  )
  const [id, set] = useState(initial >= 0 ? initial : roster[0].id)
  const s = roster.find((x) => x.id === id) ?? roster[0]
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  useEffect(() => {
    ref.current?.querySelector('.nightRoster [aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
  }, [s.id, c])
  return (
    <dialog
      ref={ref}
      className="dossier barracks"
      aria-label="Barracks"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLSelectElement) return
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          const i = (roster.indexOf(s) + (e.key === 'ArrowUp' ? -1 : 1) + roster.length) % roster.length
          set(roster[i].id)
        }
      }}
    >
      <div className="fileShell">
        <div className="fileTop">
          <span>{c.companyName} / Barracks</span>
          <b>{date(c.day)} · 0600</b>
          <span>↑ ↓ Select</span>
          <button aria-label="Close" onClick={close}>
            Esc <X size={16} />
          </button>
        </div>
        <div className="nightDesk">
          <aside className="nightRoster">
            <div className="nightTitle">
              <h3>Roll call</h3>
              {roster.some((v) => debt(v) > 0) && <small>Sleep owed</small>}
            </div>
            <div>
              {roster.map((v) => (
                <button key={v.id} aria-pressed={s === v} onClick={() => set(v.id)}>
                  <Avatar s={v} />
                  <div>
                    <b>{last(v)}</b>
                    <small>{v.restDay ? 'Protected rest' : v.days ? 'Medical leave' : stateOf(v)}</small>
                  </div>
                  {debt(v) > 0 && <strong data-tired={tired(v)}>{debt(v)} h</strong>}
                </button>
              ))}
            </div>
          </aside>
          <Log ui={ui} s={s} key={'night' + s.id} />
          <Plans ui={ui} s={s} key={'plan' + s.id} />
        </div>
      </div>
    </dialog>
  )
}
