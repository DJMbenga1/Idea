// The annals: what the men did to each other, and what came of it.
import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import {
  called,
  causes,
  effects,
  groups,
  involves,
  kinds,
  newest,
  nick,
  openYard,
  seen,
  threads,
  type Happening,
} from './annals'
import type { Company } from './campaign'
import { memberById } from './career'
import { ties } from './loyalties'
import { date, last } from './model'
import { fateText, forms } from './works'
import { mindOf } from './feelings'
import { Avatar, type UI } from './ui'
import './annalsView.css'

const views = ['Everything', ...Object.keys(groups)]
const shelf = ['Threads', 'Made here', 'Unsettled'] as const

export function Annals({
  ui,
  initial,
  person = -1,
  close,
}: {
  ui: UI
  initial?: number
  person?: number
  close: () => void
}) {
  const { c } = ui
  const dialog = useRef<HTMLDialogElement>(null)
  const detail = useRef<HTMLDivElement>(null)
  const chosen = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    chosen.current?.scrollIntoView({ block: 'center' })
    return () => d.close()
  }, [])
  const [view, look] = useState('Everything')
  const [man, only] = useState(person)
  const [major, weigh] = useState(false)
  const [id, open] = useState(initial ?? (person < 0 ? newest(c)?.id : undefined))
  const [side, turn] = useState<(typeof shelf)[number]>('Threads')
  useEffect(() => {
    detail.current?.scrollTo(0, 0)
  }, [id])
  // A company that has never spent a night here has nothing written yet.
  const book = c.yard
    ? c
    : (() => {
        const copy = structuredClone(c)
        openYard(copy)
        return copy
      })()
  const all = seen(book)
  const list = all
    .filter(
      (e) =>
        (view === 'Everything' || groups[view].includes(e.kind)) &&
        (man < 0 || involves(e, man)) &&
        (!major || e.weight === 3),
    )
    .reverse()
  const e = all.find((v) => v.id === id) ?? list[0]
  const people = [
    ...new Set(all.flatMap((v) => [v.by, ...(v.to == null ? [] : [v.to]), ...(v.also ?? [])])),
  ]
    .flatMap((n) => memberById(c, n) ?? [])
    .sort(
      (a, b) =>
        Number(c.team.includes(b)) - Number(c.team.includes(a)) || last(a).localeCompare(last(b)),
    )
  const step = (n: number) => {
    const at = list.findIndex((v) => v.id === e?.id)
    const next = list[Math.max(0, Math.min(list.length - 1, at + n))]
    if (next) open(next.id)
    requestAnimationFrame(() => chosen.current?.scrollIntoView({ block: 'nearest' }))
  }
  return (
    <dialog
      ref={dialog}
      className="dossier annals"
      aria-label="Annals"
      onCancel={close}
      onClick={(v) => {
        if (v.target === v.currentTarget) close()
      }}
      onKeyDown={(v) => {
        if (v.target instanceof HTMLSelectElement || !['ArrowDown', 'ArrowUp'].includes(v.key)) return
        v.preventDefault()
        step(v.key === 'ArrowDown' ? 1 : -1)
      }}
    >
      <div className="fileShell">
        <div className="fileTop">
          <span>{c.companyName} / Annals</span>
          <b>{date(c.day)}</b>
          <button aria-label="Close" onClick={close}>
            Esc <X size={16} />
          </button>
        </div>
        <nav className="annalsBar" aria-label="Filter the annals">
          {views.map((k) => (
            <button key={k} aria-pressed={view === k} onClick={() => look(k)}>
              {k}
            </button>
          ))}
          <select aria-label="Person" value={man} onChange={(v) => only(+v.target.value)}>
            <option value={-1}>Everyone</option>
            {people.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <button aria-pressed={major} onClick={() => weigh(!major)}>
            Turning points
          </button>
        </nav>
        <div className="annalsDesk">
          <aside className="annalsList">
            {list.map((v, i) => (
              <button
                key={v.id}
                ref={v.id === e?.id ? chosen : undefined}
                aria-pressed={v.id === e?.id}
                data-weight={v.weight}
                onClick={() => open(v.id)}
              >
                {list[i - 1]?.day !== v.day && <time>{date(v.day)}</time>}
                <b>{v.title}</b>
              </button>
            ))}
            {!list.length && (
              <p>
                {all.length
                  ? 'Nothing of that kind yet.'
                  : 'Nothing has happened yet. Give them a night.'}
              </p>
            )}
          </aside>
          <div className="annalsEntry" ref={detail}>
            {e && <Entry ui={ui} book={book} e={e} open={open} />}
          </div>
          <aside className="annalsShelf">
            <nav aria-label="Company shelf">
              {shelf.map((k) => (
                <button key={k} aria-pressed={side === k} onClick={() => turn(k)}>
                  {k}
                </button>
              ))}
            </nav>
            <div>
              {side === 'Threads' ? (
                <Threads c={book} e={e} open={open} />
              ) : side === 'Made here' ? (
                <Gallery c={book} open={open} />
              ) : (
                <Unsettled c={book} open={open} />
              )}
            </div>
          </aside>
        </div>
      </div>
    </dialog>
  )
}

function Entry({
  ui,
  book,
  e,
  open,
}: {
  ui: UI
  book: Company
  e: Happening
  open: (id: number) => void
}) {
  const { c } = ui
  const w = e.work == null ? undefined : book.yard!.works.find((v) => v.id === e.work)
  const people = [...new Set([e.by, ...(e.to == null ? [] : [e.to]), ...(e.also ?? [])])].flatMap(
    (id) => memberById(c, id) ?? [],
  )
  const pair = e.to != null && [e.by, e.to].every((id) => c.team.some((s) => s.id === id))
  return (
    <article>
      <small>
        {date(e.day)} · {kinds[e.kind]}
        {e.place && ' · ' + e.place}
      </small>
      <h2>{e.title}</h2>
      <p>{e.text}</p>
      {e.lines?.map((r, i) => {
        const s = memberById(c, r.id)
        return (
          <div className="annalsLine" key={i}>
            {s && <Avatar s={s} />}
            <div>
              <strong>{called(c, r.id)}</strong>“{r.text}”
            </div>
          </div>
        )
      })}
      {w && <p className="annalsFate">{fateText(book, w)}.</p>}
      <div className="annalsPeople">
        {people.map((s) => (
          <button key={s.id} className="fileLink" onClick={() => ui.profile(s.id, 'Mind')}>
            {s.name}
            {nick(c, s) && ' “' + nick(c, s) + '”'} ↗
          </button>
        ))}
        {pair && (
          <button className="fileLink" onClick={() => ui.offDuty(e.by, e.to)}>
            Between them ↗
          </button>
        )}
      </div>
      <Chain c={book} e={e} open={open} />
    </article>
  )
}
const Row = ({ e, open }: { e: Happening; open: (id: number) => void }) => (
  <button className="annalsRow" onClick={() => open(e.id)}>
    <time>{date(e.day).slice(0, 6)}</time>
    <b>{e.title}</b>
  </button>
)
function Chain({ c, e, open }: { c: Company; e: Happening; open: (id: number) => void }) {
  const before = causes(c, e)
  const after = effects(c, e)
  return (
    <>
      {before.length > 0 && (
        <>
          <h3>What led to it</h3>
          {before.map((v) =>
            v.hidden ? (
              <p className="annalsGap" key={v.id}>
                Something nobody has owned up to.
              </p>
            ) : (
              <Row key={v.id} e={v} open={open} />
            ),
          )}
        </>
      )}
      {after.length > 0 && (
        <>
          <h3>What came of it</h3>
          {after.map((v) => (
            <Row key={v.id} e={v} open={open} />
          ))}
        </>
      )}
    </>
  )
}

function Threads({ c, e, open }: { c: Company; e?: Happening; open: (id: number) => void }) {
  const list = threads(c)
  if (!list.length)
    return <p>When one thing has led to another, and that to a third, the story is kept here.</p>
  return (
    <>
      {list.map((chain) => (
        <button
          key={chain[0].id}
          className="annalsThread"
          aria-pressed={chain.some((v) => v.id === e?.id)}
          onClick={() => open(chain[0].id)}
        >
          <b>{chain.at(-1)!.title}</b>
          <small>
            {date(chain.at(-1)!.day).slice(0, 6)} to {date(chain[0].day).slice(0, 6)} · {chain.length}{' '}
            steps
          </small>
          <span>{chain[0].title}</span>
        </button>
      ))}
    </>
  )
}
function Gallery({ c, open }: { c: Company; open: (id: number) => void }) {
  const works = [...c.yard!.works].reverse()
  if (!works.length) return <p>Nobody has made anything yet.</p>
  return (
    <>
      {works.map((w) => (
        <button key={w.id} className="annalsThread" onClick={() => open(w.event)}>
          <b>“{w.name}”</b>
          <small>
            {forms[w.form].noun} · {called(c, w.by)}
          </small>
          <span>{fateText(c, w)}</span>
        </button>
      ))}
    </>
  )
}
function Unsettled({ c, open }: { c: Company; open: (id: number) => void }) {
  const y = c.yard!
  const has = (id: number) => y.events.some((e) => e.id === id && !e.hidden)
  const thefts = y.thefts.filter((t) => !t.solved && has(t.event) && c.day - t.day <= 40)
  const sore = c.team
    .flatMap((s) =>
      Object.entries(ties(c, s)?.ties ?? {}).flatMap(([id, t]) => {
        const v = c.team.find((p) => p.id === +id)
        return v && t.grudge && t.grudge.heat >= 20 ? [{ s, v, g: t.grudge }] : []
      }),
    )
    .sort((a, b) => b.g.heat - a.g.heat)
    .slice(0, 8)
  const busy = c.team.flatMap((s) => {
    const k = mindOf(c, s).making
    return k ? [{ s, k }] : []
  })
  const ban = y.banned != null && y.banned > c.day
  if (!thefts.length && !y.debts.length && !sore.length && !busy.length && !ban)
    return <p>Nobody owes anybody anything. It cannot last.</p>
  return (
    <>
      {thefts.map((t) => (
        <button key={t.event} className="annalsThread" onClick={() => open(t.accused ?? t.event)}>
          <b>{called(c, t.victim)}’s money</b>
          <small>${t.amount} · Nobody has owned up</small>
          {t.accused != null && t.suspect != null && (
            <span>{called(c, t.suspect)} is blamed for it</span>
          )}
        </button>
      ))}
      {sore.map(({ s, v, g }) => (
        <div className="annalsThread" key={s.id + '-' + v.id}>
          <b>
            {last(s)} → {last(v)}
          </b>
          <small>
            {g.cause} · {g.heat >= 60 ? 'Bitter' : g.heat >= 35 ? 'Sore' : 'Cooling'}
          </small>
        </div>
      ))}
      {y.debts.map((d, i) => (
        <button key={i} className="annalsThread" disabled={!has(d.event)} onClick={() => open(d.event)}>
          <b>
            {called(c, d.from)} owes {called(c, d.to)}
          </b>
          <small>
            ${d.amount} · since {date(d.day).slice(0, 6)}
          </small>
        </button>
      ))}
      {busy.map(({ s, k }) => (
        <div className="annalsThread" key={s.id}>
          <b>{last(s)} is at work on something</b>
          <small>
            {k.taken
              ? k.brought == null
                ? 'He needs ' + k.wants
                : 'He will not say what'
              : forms[k.form].noun}
          </small>
        </div>
      ))}
      {ban && <p>No cards until {date(y.banned!)}.</p>}
    </>
  )
}
