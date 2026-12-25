import { dangerous } from './friendlyFire'
import { ties } from './loyalties'
import { useState, useRef, useEffect } from 'react'
import { X, ArrowLeftRight } from 'lucide-react'
import { Avatar, type UI } from './ui'
import { memberById } from './career'
import { date, last, clock, type Soldier } from './model'
import { affinity, reputation } from './social'
import { linkLabel, linkText, strain } from './links'
import { arrange, options, perspective, together, type Encounter } from './companyLife'
import type { Company } from './campaign'
import { standing } from './fileNotes'
import { reasons } from './yard'
import './offDuty.css'

export function Transcript({ ui, e }: { ui: UI; e: Encounter }) {
  const a = memberById(ui.c, e.a)!,
    b = memberById(ui.c, e.b)!
  const trace = e.field
  // What the talk changed no longer matters once either man has left for good.
  const lasting = [a, b].every((s) => !['Fallen', 'Retired', 'Deserted'].includes(standing(ui.c, s)))
  const report = trace && [...ui.c.reports, ui.c.lifeline].find((r) => r?.day === trace.day)
  return (
    <article className="messTalk">
      <div className="messWhen">
        {date(e.day)}
        {e.arranged && ' · Arranged'}
      </div>
      <b>{e.title}</b>
      <small>{e.context}</small>
      {[a, b].map((s, i) => (
        <div className="messLine" key={s.id}>
          <Avatar s={s} />
          <div>
            <strong>{last(s)}</strong> “{e.lines[i]}”
            {lasting && e.changes[i] && <small>{e.changes[i]}</small>}
          </div>
        </div>
      ))}
      {lasting && e.result && <div className="messResult">{e.result}</div>}
      {trace && (
        <div className="messTrace">
          <b>
            {trace.name} · {date(trace.day)} / {clock(trace.time)}
          </b>
          <small>{trace.text}</small>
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
function status(c: Company, s: Soldier) {
  if (c.fallen.some((v) => v.id === s.id)) return 'Killed'
  if (c.captives?.some((v) => v.soldier.id === s.id)) return 'Captured'
  return 'No longer with the company'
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
  const { c } = ui
  const serving = c.team.includes(s)
  const choices = serving ? c.team : [s, ...c.team]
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
        {!serving ? (
          <small>{status(c, s)}</small>
        ) : (
          c.team.includes(v) && (
            <>
              <small>{perspective(s, v)}</small>
              <div className="messMeters">
                {(['Trust', 'Bond', 'Tension'] as const).map((name, i) => {
                  const score = [trust, bond, tension][i]
                  if (name === 'Tension' && !score) return null
                  return (
                    <span key={name}>
                      {name} <b>{score}%</b>
                      <i>
                        <em style={{ width: score + '%' }} />
                      </i>
                    </span>
                  )
                })}
              </div>
            </>
          )
        )}
      </div>
    </section>
  )
}
export function PairRoutine({ s, v }: { s: Soldier; v: Soldier }) {
  const link = s.links?.[v.id],
    kind = linkLabel(link)
  if (!kind && !link?.proof) return null
  return (
    <div className="messRoutine">
      <div>
        <b>
          {last(s)} → {last(v)}
        </b>
        <span>{kind ? (link?.plan ? link.plan.left + ' ops left' : '') : link!.proof + '/3'}</span>
      </div>
      <small>
        <strong>{kind ?? 'Learning his voice'}</strong>
        {kind && ' · ' + linkText[kind]}
      </small>
    </div>
  )
}
function Reasons({ ui, s, v }: { ui: UI; s: Soldier; v: Soldier }) {
  const list = reasons(ui.c, s, v)
  return (
    <div>
      <b>
        {last(s)} on {last(v)}
      </b>
      {list.map((r) => {
        const row = (
          <>
            {r.text}
            <i data-bad={r.weight < 0 || undefined}>{r.weight > 0 ? '+' + r.weight : '−' + -r.weight}</i>
          </>
        )
        return r.event == null ? (
          <span key={r.text}>{row}</span>
        ) : (
          <button key={r.text} onClick={() => ui.annals(r.event)}>
            {row}
          </button>
        )
      })}
      {!list.length && <span>Has no strong opinion yet.</span>}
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
  const [all, expand] = useState(false)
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
  const feed = all ? list : list.slice(0, 8)
  const serving = c.team.includes(a) && c.team.includes(b)
  const { blocked, actions } = options(c, a, b)
  // Two activities can be ruled out for the same reason. State it once.
  const common = actions.find(
    (v, i) => v.reason && actions.some((w, j) => j > i && w.reason === v.reason),
  )?.reason
  const shared = c.files[first].tours.filter((t) => t.peers.includes(second))
  const pairs = c.team
    .flatMap((s, i) => c.team.slice(i + 1).map((v) => ({ s, v })))
    .sort(
      (p, q) =>
        Math.max(strain(q.s, q.v), strain(q.v, q.s)) - Math.max(strain(p.s, p.v), strain(p.v, p.s)),
    )
  const note = (s: Soldier, v: Soldier) =>
    dangerous(c, s, v)
      ? 'Risk of deliberate fire'
      : Math.max(strain(s, v), strain(v, s)) > 0
        ? 'Tension ' + strain(s, v) + ' / ' + strain(v, s)
        : (linkLabel(s.links?.[v.id]) ?? linkLabel(v.links?.[s.id]))
  const absent = [a, b].filter((s) => !c.team.includes(s))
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
                  {k}
                </button>
              ))}
            </nav>
            <div>
              {view === 'Company' ? (
                list.length ? (
                  feed.map(({ e, i }) => (
                    <button
                      key={i}
                      aria-pressed={visits[0]?.i === i}
                      onClick={() => select(e.a, e.b, i)}
                    >
                      <time>{date(e.day).slice(0, 6)}</time>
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
                    {note(s, v) && <span>{note(s, v)}</span>}
                  </button>
                ))
              )}
              {view === 'Company' && list.length > feed.length && (
                <button className="messMore" onClick={() => expand(true)}>
                  Show all {list.length}
                </button>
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
              {shared.length > 0 && (
                <span>
                  {shared.length} {shared.length === 1 ? 'op' : 'ops'}
                </span>
              )}
            </h3>
            {serving && dangerous(c, a, b) && (
              <p className="feudWarning">
                Mutual hatred · Either may shoot at the other under pressure.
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
                        : m.amends
                          ? 'Making amends'
                          : 'Grudge ' + (t.grudge?.heat ?? 0) + '/100'}
                    </small>
                  </div>
                )
              )
            })}
            {c.yard && (
              <div className="messReasons">
                <Reasons ui={ui} s={a} v={b} />
                <Reasons ui={ui} s={b} v={a} />
              </div>
            )}
            {history.length !== visits.length && (
              <button className="fileLink" onClick={() => show(undefined)}>
                Return to latest talk ↑
              </button>
            )}
            {!history.length && (
              <div className="messIntro">
                <p>
                  {a.id + b.id === 1
                    ? 'They arrived in Drevnik as close friends.'
                    : shared.length
                      ? 'They served together on ' + shared.at(-1)!.name + '.'
                      : 'They have yet to deploy together.'}
                </p>
              </div>
            )}
            {visits.slice(0, 3).map(({ e, i }) => (
              <Transcript key={i} e={e} ui={ui} />
            ))}
            {visits.length > 3 && (
              <details className="fieldNotes">
                <summary>Earlier talks · {visits.length - 3}</summary>
                {visits.slice(3).map(({ e, i }) => (
                  <Transcript key={i} e={e} ui={ui} />
                ))}
              </details>
            )}
          </div>
          <div className="messPlans">
            <h3>Today’s meeting{serving && !blocked && <span>One a day</span>}</h3>
            {!serving ? (
              <p>
                {absent.map(last).join(' and ')} {absent.length > 1 ? 'are' : 'is'} no longer on duty.
              </p>
            ) : blocked ? (
              <p className="messResult">{blocked}</p>
            ) : (
              <>
                {common && <small>{common}</small>}
                {actions.map(({ label, note, reason }) => (
                  <button
                    key={label}
                    disabled={!!reason}
                    title={reason || undefined}
                    onClick={() => {
                      ui.change((d) => arrange(d, first, second, label, c.day))
                      show(undefined)
                      filter('Company')
                    }}
                  >
                    <b>{label}</b>
                    {(!reason || reason !== common) && <small>{reason || note}</small>}
                  </button>
                ))}
                <small className="messWait">This pair then waits 3 days.</small>
              </>
            )}
            {serving && [a.links?.[b.id], b.links?.[a.id]].some((l) => l && (l.proof || l.plan)) && (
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
