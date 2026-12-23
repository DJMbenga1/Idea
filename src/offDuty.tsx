import { dangerous } from './friendlyFire'
import { ties } from './loyalties'
import { useState, useRef, useEffect } from 'react'
import { X, ArrowLeftRight } from 'lucide-react'
import { Avatar, type UI } from './ui'
import { memberById } from './career'
import { date, last, timecode, type Soldier } from './model'
import { affinity, reputation } from './social'
import { linkLabel, linkText, strain } from './links'
import { arrange, options, perspective, together, type Encounter } from './companyLife'
import './offDuty.css'

export function Transcript({ ui, e }: { ui: UI; e: Encounter }) {
  const a = memberById(ui.c, e.a)!,
    b = memberById(ui.c, e.b)!
  const trace = e.field
  const report = trace && [...ui.c.reports, ui.c.lifeline].find((r) => r?.day === trace.day)
  return (
    <article className="messTalk">
      <div className="messWhen">
        {e.arranged ? 'Command meeting' : 'Off duty'} · {date(e.day)}
      </div>
      <b>{e.title}</b>
      <small>{e.context}</small>
      {[a, b].map((s, i) => (
        <div className="messLine" key={s.id}>
          <Avatar s={s} />
          <div>
            <strong>{last(s)}</strong> “{e.lines[i]}”{e.changes[i] && <small>{e.changes[i]}</small>}
          </div>
        </div>
      ))}
      {e.result && <div className="messResult">{e.result}</div>}
      {trace && (
        <div className="messTrace">
          <b>
            {trace.name} · {date(trace.day)} / {timecode(trace.time)}
          </b>
          <small>
            {last(trace.id === a.id ? a : b)}’s perspective · {trace.text}
          </small>
          {report && (
            <button
              className="fileLink"
              onClick={() => {
                ui.go('Reports')
                ui.report(report)
              }}
            >
              Open report ↗
            </button>
          )}
        </div>
      )}
    </article>
  )
}
function PairMember({
  ui,
  s,
  v,
  choose,
  label,
}: {
  ui: UI
  s: Soldier
  v: Soldier
  choose: (n: number) => void
  label: string
}) {
  const choices = ui.c.team.includes(s) ? ui.c.team : [s, ...ui.c.team]
  const bond = affinity(s, v.id),
    trust = reputation(s, v.id),
    tension = strain(s, v)
  return (
    <section className="messMember">
      <Avatar s={s} />
      <div>
        <select aria-label={label} value={s.id} onChange={(e) => choose(+e.target.value)}>
          {choices.map((p) => (
            <option key={p.id} disabled={p === v} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button className="fileLink" onClick={() => ui.profile(s.id, 'Relationships', v.id)}>
          File ↗
        </button>
        <small>
          {last(s)} on {last(v)} · {perspective(s, v)}
        </small>
        <div className="messMeters">
          {(['Trust', 'Bond', 'Tension'] as const).map((name, i) => {
            const score = [trust, bond, tension][i]
            return (
              <span key={i}>
                {name} <b>{score}%</b>
                <i>
                  <em style={{ width: score + '%' }} />
                </i>
              </span>
            )
          })}
        </div>
      </div>
    </section>
  )
}
export function PairRoutine({ s, v }: { s: Soldier; v: Soldier }) {
  const link = s.links?.[v.id],
    kind = linkLabel(link)
  return (
    <div className="messRoutine">
      <div>
        <b>
          {last(s)} → {last(v)}
        </b>
        <span>{link?.proof ?? 0}/3</span>
      </div>
      <small>
        {kind ? (
          <>
            <strong>{kind}</strong>
            {link?.plan ? ' · ' + link.plan.left + ' left' : ''} · {linkText[kind]}
          </>
        ) : (
          'Learning his voice in the field.'
        )}
      </small>
    </div>
  )
}
export function OffDuty({ ui, initial, close }: { ui: UI; initial?: number[]; close: () => void }) {
  const { c } = ui
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])
  const log = c.encounters ?? []
  const current =
    log.findLast((e) => c.team.some((s) => s.id === e.a) && c.team.some((s) => s.id === e.b)) ??
    log.at(-1)
  const [[first, second], pick] = useState(
    initial ?? (current ? [current.a, current.b] : c.team.slice(0, 2).map((s) => s.id)),
  )
  const [past, show] = useState<number>()
  const [view, filter] = useState<'Pairs' | 'Company'>(log.length ? 'Company' : 'Pairs')
  const a = memberById(c, first),
    b = memberById(c, second)
  const focus = useRef<HTMLDivElement>(null)
  useEffect(() => {
    focus.current?.scrollTo(0, 0)
  }, [first, second, past, log.length])
  if (!a || !b) return null
  const list = log.map((e, i) => ({ e, i })).reverse()
  const history = list.filter(({ e }) => together(e, first, second))
  const visits = past == null ? history : history.filter((v) => v.i <= past)
  const serving = c.team.includes(a) && c.team.includes(b)
  const { blocked, actions } = options(c, a, b)
  const shared = c.files[first].tours.filter((t) => t.peers.includes(second))
  const pairs = c.team
    .flatMap((s, i) => c.team.slice(i + 1).map((v) => ({ s, v })))
    .sort(
      (p, q) =>
        Math.max(strain(q.s, q.v), strain(q.v, q.s)) - Math.max(strain(p.s, p.v), strain(p.v, p.s)),
    )
  const select = (x: number, y: number, i?: number) => {
    pick([x, y])
    show(i)
  }
  return (
    <dialog
      ref={dialog}
      className="dossier offDuty"
      aria-label="Off duty"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="fileShell">
        <div className="fileTop">
          <span>{c.companyName} / Off duty</span>
          <b>{date(c.day)}</b>
          <button aria-label="Close" onClick={close}>
            Esc <X size={16} />
          </button>
        </div>
        <div className="messDesk">
          <aside className="messFeed">
            <nav>
              {(['Company', 'Pairs'] as const).map((k) => (
                <button key={k} aria-pressed={view === k} onClick={() => filter(k)}>
                  {k} · {k === 'Pairs' ? pairs.length : log.length}
                </button>
              ))}
            </nav>
            <div>
              {view === 'Company' ? (
                list.length ? (
                  list.map(({ e, i }) => (
                    <button
                      key={i}
                      aria-pressed={visits[0]?.i === i}
                      onClick={() => select(e.a, e.b, i)}
                    >
                      <small>
                        {date(e.day)} · {e.arranged ? 'Arranged' : 'Off duty'}
                      </small>
                      <b>
                        {last(memberById(c, e.a)!)} &amp; {last(memberById(c, e.b)!)}
                      </b>
                      <span>{e.title}</span>
                    </button>
                  ))
                ) : (
                  <p>No conversations yet.</p>
                )
              ) : (
                pairs.map(({ s, v }) => (
                  <button
                    key={s.id + '-' + v.id}
                    aria-pressed={(s === a && v === b) || (s === b && v === a)}
                    onClick={() => select(s.id, v.id)}
                  >
                    <b>
                      {last(s)} &amp; {last(v)}
                    </b>
                    <small>
                      {s.partner === v.id ? 'Partners · ' : ''}Bond {affinity(s, v.id)} /{' '}
                      {affinity(v, s.id)}
                    </small>
                    <span>
                      {dangerous(c, s, v)
                        ? 'Risk of deliberate fire'
                        : Math.max(strain(s, v), strain(v, s)) > 0
                          ? 'Tension ' + strain(s, v) + ' / ' + strain(v, s)
                          : (linkLabel(s.links?.[v.id]) ??
                            linkLabel(v.links?.[s.id]) ??
                            perspective(s, v))}
                    </span>
                  </button>
                ))
              )}
            </div>
          </aside>
          <div className="messPeople">
            <PairMember ui={ui} s={a} v={b} choose={(id) => select(id, second)} label="First soldier" />
            <button aria-label="Swap perspectives" onClick={() => select(second, first)}>
              <ArrowLeftRight size={18} />
            </button>
            <PairMember ui={ui} s={b} v={a} choose={(id) => select(first, id)} label="Second soldier" />
          </div>
          <div className="messHistory" ref={focus}>
            <h3>
              Shared history
              <span>
                {shared.length} {shared.length === 1 ? 'op' : 'ops'} · {history.length}{' '}
                {history.length === 1 ? 'talk' : 'talks'}
              </span>
            </h3>
            {serving && dangerous(c, a, b) && (
              <p className="feudWarning">
                Mutual hatred · Either may shoot at the other under pressure. Keep them off the same
                detail until tensions ease.
              </p>
            )}
            {[
              [a, b],
              [b, a],
            ].map(([s, v]) => {
              const t = ties(c, s)?.ties[v.id],
                m = t?.fire
              return (
                m && (
                  <div className="messTalk" key={s.id}>
                    <b>
                      {m.last} · {last(v)} {m.last === 'Accidental hit' ? 'hit' : 'fired at'} {last(s)}
                    </b>
                    <small>
                      {m.place} · {date(m.day)} ·{' '}
                      {m.forgiven
                        ? 'Forgiven ' + date(m.forgiven)
                        : 'Grudge ' + (t.grudge?.heat ?? 0) + '/100'}
                      {!m.forgiven && m.amends ? ' · Making amends' : ''}
                    </small>
                  </div>
                )
              )
            })}
            {history.length !== visits.length && (
              <button className="fileLink" onClick={() => show(undefined)}>
                Return to latest talk ↑
              </button>
            )}
            {!history.length && (
              <div className="messIntro">
                <h2>
                  {last(a)} &amp; {last(b)}
                </h2>
                <p>
                  {a.id + b.id === 1
                    ? 'They arrived in Drevnik as close friends.'
                    : shared.length
                      ? 'They served together on ' + shared.at(-1)!.name + '.'
                      : 'They have yet to deploy together.'}
                </p>
              </div>
            )}
            {visits.map(({ e, i }) => (
              <Transcript key={i} e={e} ui={ui} />
            ))}
          </div>
          <div className="messPlans">
            <h3>
              Today’s meeting<span>{!serving ? 'Archive' : blocked ? 'Closed' : 'Available'}</span>
            </h3>
            {!serving ? (
              <p>Last assessment on file. </p>
            ) : blocked ? (
              <p className="messResult">{blocked}</p>
            ) : (
              <>
                <small>One meeting daily · 3 days between meetings for this pair.</small>
                {actions.map(({ label, note, reason }) => (
                  <button
                    key={label}
                    disabled={!!reason}
                    onClick={() => {
                      ui.change((d) => arrange(d, first, second, label, c.day))
                      show(undefined)
                      filter('Company')
                    }}
                  >
                    <b>{label}</b>
                    <small>{reason || note}</small>
                  </button>
                ))}
              </>
            )}
            {serving && !!(a.links?.[b.id] || b.links?.[a.id]) && (
              <>
                <h3>In the field</h3>
                <PairRoutine s={a} v={b} />
                <PairRoutine s={b} v={a} />
              </>
            )}
          </div>
        </div>
      </div>
    </dialog>
  )
}
