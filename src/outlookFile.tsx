import { useState } from 'react'
import { counsel, counsellingCost, type Company } from './campaign'
import { hasBurden, listener, rest, talk } from './aftercare'
import { memberById, personality, type File, type Tour } from './career'
import { personalVoice } from './personalVoices'
import {
  nameOf,
  responseToFire,
  sameReminder,
  type Reminder,
  positive,
  pressureLabel,
  responses,
  source,
  type Recall,
  type Trace,
} from './outlook'
import { distressManner } from './identity'
import { cash, date, last, timecode, type Soldier } from './model'
import { dimensions, reputation, signed } from './social'
import type { UI } from './ui'
import './outlookFile.css'

type Props = { s: Soldier; ui: UI; f: File; active: boolean }
export function priority(c: Company) {
  return [...c.team].sort(
    (a, b) =>
      (b.outlook?.strain ?? 0) - (a.outlook?.strain ?? 0) ||
      (b.outlook?.traces[0]?.strength ?? 0) - (a.outlook?.traces[0]?.strength ?? 0),
  )[0]
}
function Watch({ ui, s, t, e }: { ui: UI; s: Soldier; t: Tour; e: Recall }) {
  const r =
    ui.c.reports.find((v) => v.day === t.day) ??
    (ui.c.lifeline?.day === t.day ? ui.c.lifeline : undefined)
  return r ? (
    <button className="outlookWatch" onClick={() => ui.watchOutlook(r, s.id, e)}>
      Watch {timecode(e.time)} ↗
    </button>
  ) : (
    <small>{timecode(e.time)} · Archived</small>
  )
}

function Recovery({ s, ui, f, active, topic }: Props & { topic?: Trace }) {
  const c = ui.c,
    peers = c.team.filter((v) => v !== s).sort((a, b) => reputation(s, b.id) - reputation(s, a.id))
  const [peer, select] = useState<number>()
  const v =
    peers.find((v) => v.id === (peer ?? (topic?.kind === 'Doubt' ? topic.peer : undefined))) ?? peers[0]
  const chat = v && listener(c, s, v, topic)
  const met = c.encounters?.findLast(
    (e) =>
      e.day === c.day &&
      e.a === s.id &&
      ['Talking it through at base', 'Not ready to talk'].includes(e.title),
  )
  const burden = hasBurden(s)
  const counselled = s.history?.counselledDay === c.day
  return (
    <section className="outlookCare">
      <h3>
        Recovery<span>{active ? date(c.day) : 'Archive'}</span>
      </h3>
      {!active ? (
        <p>Support is available to serving members at base.</p>
      ) : (
        <>
          <button className="fileLink" onClick={() => ui.barracks(s.id)}>
            [B] Barracks · {s.sleep ? s.sleep.debt + ' h owed' : 'Sleep record'} ↗
          </button>
          <button
            className="careAction"
            aria-pressed={!!s.restDay}
            onClick={() => ui.change((d) => rest(d, s.id))}
          >
            {s.restDay ? 'Cancel protected rest' : 'Give protected rest'} <span>1 day</span>
          </button>
          <small>
            {s.restDay
              ? 'Off the roster until tomorrow. Training fees paused.'
              : 'Skip deployment and classes for faster recovery.'}
          </small>
          {(burden || counselled) && (
            <>
              <button
                className="careAction"
                disabled={!burden || c.funds < counsellingCost || counselled}
                onClick={() => ui.change((d) => counsel(d, s.id))}
              >
                {counselled ? 'Attended counselling' : 'Counselling'}
                <span>{cash(counsellingCost)}</span>
              </button>
              <small>
                {counselled
                  ? f.events.findLast((e) => e.title === 'Attended counselling')?.detail
                  : 'Eases strain, difficult memories and older trauma. Once a day.'}
              </small>
            </>
          )}
          {(met || burden) && (
            <>
              <h3>
                Peer support<span>Off duty</span>
              </h3>
              {met ? (
                <div className="supportTalk">
                  <b>{met.title}</b>
                  <small>{met.context}</small>
                  {met.lines.map((line, i) => (
                    <p key={line}>
                      {last(memberById(c, i ? met.b : met.a)!)} · “{line}”
                    </p>
                  ))}
                  <small>{met.changes[0]}</small>
                </div>
              ) : v && chat ? (
                <>
                  <select
                    id="listener"
                    aria-label="Choose a listener"
                    value={v.id}
                    onChange={(e) => select(+e.target.value)}
                  >
                    {peers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · Trust {reputation(s, p.id)}%
                      </option>
                    ))}
                  </select>
                  <small>
                    {chat.reason ||
                      (!chat.ready
                        ? 'He may prefer space. Trust, tension or his listener’s strain could prevent a conversation.'
                        : (chat.concern ? nameOf(chat.concern) + ' · ' : '') +
                          'Uses today’s off-duty meeting. A trusted listener can help.')}
                  </small>
                  <button
                    className="careAction"
                    disabled={!!chat.reason}
                    onClick={(event) => {
                      // The meeting replaces this button. Keep roster shortcuts inside the file.
                      event.currentTarget.closest('dialog')?.focus({ preventScroll: true })
                      ui.change((d) => talk(d, s.id, v.id, c.day, topic))
                    }}
                  >
                    Talk with {last(v)} <span>↗</span>
                  </button>
                </>
              ) : (
                <small>No teammate available.</small>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}

export function OutlookFile(props: Props) {
  const { ui, s, f } = props
  const strain = s.outlook?.strain ?? 0,
    traces = s.outlook?.traces ?? []
  const [focus, choose] = useState<Reminder | undefined>(ui.reminder)
  const selected = traces.find((tr) => sameReminder(tr, focus)) ?? traces[0]
  const friend =
    selected?.listener == null ? undefined : ui.c.team.find((v) => v.id === selected.listener)
  const [day, view] = useState<number>()
  const [all, expand] = useState(false)
  const tours = f.tours.filter((t) => t.reflection).reverse()
  const chart = tours.slice(0, 18).reverse()
  const scale = Math.max(20, Math.ceil(Math.max(0, ...chart.map((t) => t.reflection!.after)) / 10) * 10)
  const base = f.growth?.initial
  const changed = dimensions.filter((k) => base && s.character && s.character[k] !== base[k])
  const lastEvent =
    selected && tours.find((t) => t.reflection!.events.some((e) => sameReminder(e, selected)))
  const recall = lastEvent?.reflection?.events.find((e) => sameReminder(e, selected))
  const rows = day
    ? tours.filter((t) => t.day === day)
    : tours.filter(
        (t) =>
          t.reflection!.events.length ||
          t.reflection!.notes.length ||
          t.reflection!.before !== t.reflection!.after,
      )
  const filtered = all || day ? rows : rows.slice(0, 5)
  return (
    <div className="outlookFile">
      <div className="outlookColumns">
        <section className="outlookState">
          <h3>
            Combat strain<span>Current</span>
          </h3>
          <div className="outlookScore" data-high={strain >= 35}>
            <strong>
              {strain}
              <small>/100</small>
            </strong>
            <b>{pressureLabel(strain)}</b>
          </div>
          <div className="outlookMeter">
            <i style={{ width: strain + '%' }} />
          </div>
          {strain >= 5 && <small>Nerve −{Math.round(strain * 0.105)} under pressure.</small>}
          <p>{distressManner(s, ui.c.seed)}</p>
          <h3>
            On the war<span>On joining</span>
          </h3>
          <p>“{personalVoice(s).war}”</p>
          {chart.length > 0 && (
            <>
              <h3>
                After deployment<span>0–{scale}</span>
              </h3>
              <div className="outlookChart">
                {chart.map((t) => (
                  <button
                    key={t.day}
                    title={date(t.day) + ' · ' + t.name + ' · Strain ' + t.reflection!.after}
                    aria-label={'Review ' + t.name + ' on ' + date(t.day)}
                    aria-pressed={day === t.day}
                    onClick={() => view(day === t.day ? undefined : t.day)}
                  >
                    <i style={{ height: Math.max(4, (t.reflection!.after / scale) * 100) + '%' }} />
                  </button>
                ))}
              </div>
              <div className="outlookDates">
                <small>{date(chart[0].day)}</small>
                <small>{date(chart.at(-1)!.day)}</small>
              </div>
              {day && (
                <small>
                  {rows[0].name} · Strain {rows[0].reflection!.before} → {rows[0].reflection!.after}
                </small>
              )}
            </>
          )}
          {base && s.character && changed.length > 0 && (
            <>
              <h3>
                Personality<span>Since joining</span>
              </h3>
              {changed.map((k) => (
                <div className="outlookTrait" key={k}>
                  {k}
                  <span>
                    {base[k]} → {s.character![k]}
                  </span>
                  <b>{signed(s.character![k] - base[k])}</b>
                </div>
              ))}
            </>
          )}
        </section>
        <section className="outlookMemories">
          <h3>What stayed with him{traces.length > 0 && <span>{traces.length} active</span>}</h3>
          {!selected ? (
            <p>{tours.length ? 'No active reminders.' : 'Awaiting first deployment.'}</p>
          ) : (
            <>
              <div className="outlookList">
                {traces.map((tr) => (
                  <button
                    key={tr.kind + '-' + (tr.weapon ?? tr.peer)}
                    aria-pressed={selected === tr}
                    data-positive={positive(tr.kind)}
                    onClick={() => choose(tr)}
                  >
                    <b>{nameOf(tr)}</b>
                    <span className="outlookMeter">
                      <i style={{ width: tr.strength + '%' }} />
                    </span>
                    <span>{tr.strength}</span>
                  </button>
                ))}
              </div>
              <div className="outlookDetail">
                <b>{source(selected)}</b>
                <p>{selected.detail}</p>
                <small>
                  {selected.count === 1 ? 'One incident' : selected.count + ' incidents · Latest shown'}{' '}
                  · Strength {selected.strength}/100
                </small>
              </div>
              <h3>In the field</h3>
              <p>
                {responses[selected.kind]}
                {selected.kind === 'Under fire' &&
                  ' ' + responseToFire(personality(s)) + ' for up to five seconds.'}
                {(selected.incident === 'breach' || selected.incident === 'stopped') &&
                  ' Without a vest at 60% or better he stays down longer.'}
              </p>
              {friend && (
                <small>
                  After their talk, seeing {last(friend)} free within 8 m can soften this reaction while
                  trust holds.
                </small>
              )}
              {recall && lastEvent && (
                <div className="outlookLast">
                  <small>
                    {lastEvent.name} · {date(lastEvent.day)}
                  </small>
                  <Watch ui={ui} s={s} t={lastEvent} e={recall} />
                </div>
              )}
              {selected.peer != null && (
                <button className="fileLink" onClick={() => ui.profile(selected.peer!, 'Outlook')}>
                  Open {selected.name}’s file ↗
                </button>
              )}
            </>
          )}
        </section>
        <Recovery {...props} key={selected ? nameOf(selected) : 'base'} topic={selected} />
      </div>
      {rows.length > 0 && (
        <section className="outlookRecord">
          <h3>
            Field record
            <span>
              {day
                ? 'Selected operation'
                : rows.length === 1
                  ? 'One operation with changes'
                  : rows.length + ' operations with changes'}
            </span>
          </h3>

          {day && (
            <button className="fileLink" onClick={() => view(undefined)}>
              Show recent operations ↗
            </button>
          )}
          {filtered.map((t) => {
            const info = t.reflection!
            return (
              <article key={t.day}>
                <div>
                  <b>{t.name}</b>
                  <small>{date(t.day)}</small>
                  <small>
                    Strain {info.before} → {info.after}
                  </small>
                </div>
                <div>
                  {info.events.map((e, i) => (
                    <div key={i} className="outlookEvent">
                      <p>
                        <b>{e.kind}</b> · {e.detail}
                      </p>
                      <Watch ui={ui} s={s} t={t} e={e} />
                    </div>
                  ))}
                  {info.notes.map((n, i) => (
                    <p key={i}>{n}</p>
                  ))}
                  <small>
                    Peak stress {info.peak} · Pinned {info.pinned} s · {t.status}
                  </small>
                </div>
              </article>
            )
          })}
          {!day && rows.length > 5 && (
            <button className="fileLink" onClick={() => expand(!all)}>
              {all ? 'Show recent' : 'All ' + rows.length + ' operations'} ↗
            </button>
          )}
        </section>
      )}
    </div>
  )
}
