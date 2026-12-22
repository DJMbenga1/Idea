import { SchoolSummary } from './fieldSchool'
import { useState } from 'react'
import type { UI } from './ui'
import type { File } from './career'
import { date, last, type Soldier } from './model'
import { concerns, progress, review } from './debrief'
import {
  habits,
  habitNames,
  memories,
  origin,
  adverse,
  type Recollection,
  type Habit,
} from './impressions'
import { Avatar } from './ui'

type Props = {
  s: Soldier
  f: File
  ui: UI
  active: boolean
  open: (tab: 'Career' | 'Relationships', day?: number) => void
}
export function MemoryCard({ m, ui, visit }: { m: Recollection; ui: UI; visit: (day: number) => void }) {
  const peer = ui.c.team.find((s) => s.id === m.peer) ?? ui.c.fallen.find((s) => s.id === m.peer)
  const context = memories[m.kind]
  return (
    <button className={'memoryCard' + (adverse(m) ? ' troubled' : '')} onClick={() => visit(m.day)}>
      <span className="memoryHeader">
        {peer && <Avatar s={peer} />}
        <span>
          <b>
            {m.name} · {m.kind}
          </b>
          <small>{origin(m)} ↗</small>
        </span>
        <span className="memoryLife">
          {m.left} {context.context === 'Loss' ? 'deployments' : 'together'}
          <span>
            {Array.from({ length: context.duration }, (_, i) => (
              <i className={i < m.left ? 'filled' : ''} key={i} />
            ))}
          </span>
        </span>
      </span>
      <span className="memoryQuote">“{context.thought}”</span>
      <small>
        {context.effect} {m.discussed && 'Discussed · Half strength.'}
      </small>
    </button>
  )
}

export function AfterAction({ s, f, ui, active, open }: Props) {
  const [selected, pick] = useState(0)
  const t = f.tours.at(-1)
  const rows: { value: Habit | Recollection; title: string; reason: string; result: string }[] = []
  if (t?.review && active && !t.review.feedback) {
    for (const m of concerns(s, t)) {
      const tension = s.history?.resentment[m.peer] ?? 0
      rows.push({
        value: m,
        title: 'Discuss ' + m.kind.toLowerCase() + ' · ' + m.name,
        reason: '“' + memories[m.kind].thought + '”',
        result:
          'Halve this memory’s remaining effect.' +
          (tension ? ' Ease tension by ' + Math.min(8, tension) + ' points.' : ''),
      })
    }
    for (const h of t.review.practice) {
      if (h === s.habit || h === f.emphasis) continue
      const n = progress(f, h)
      const effect =
        n === 1
          ? 'One more deployment practising this will make it his active habit.'
          : s.habit
            ? 'Replaces “' + s.habit + '”.'
            : 'Becomes his active habit.'
      rows.push({
        value: h,
        title: h + ' · ' + (n === 3 ? 'Learned' : 'In practice'),
        reason: habits[h].evidence + '.',
        result: effect + ' ' + habits[h].effect,
      })
    }
  }
  const choice = rows[selected] ?? rows[0]
  const recall = s.recollections ?? []
  const examples = f.tours
    .flatMap((op) =>
      (op.exchanges ?? [])
        .filter(
          (e) =>
            e.kind === 'Remembered' ||
            e.kind === 'Field habit' ||
            e.kind === 'Buddy check' ||
            e.kind === 'Returned favour' ||
            e.kind === 'Short calls' ||
            e.kind === 'Friction',
        )
        .map((e) => ({ op, e })),
    )
    .reverse()
  return (
    <div className="fileColumns afterAction">
      <section>
        <h3>
          After-action talk
          <span>
            {t ? '#' + String(t.number).padStart(3, '0') + ' · ' + t.name : 'Awaiting deployment'}
          </span>
        </h3>
        {t && (
          <button className="fileLink" onClick={() => open('Career', t.day)}>
            {date(t.day)} · {t.status} · Open operation ↗
          </button>
        )}
        {choice && t ? (
          <div className="reviewChoices">
            <p>
              Pick one topic with {last(s)} before his next deployment. Feedback stays in his record.
            </p>
            {rows.map((row, i) => (
              <button
                key={row.title}
                className="adviceOption"
                aria-pressed={choice === row}
                onClick={() => pick(i)}
              >
                <b>{row.title}</b>
                <small>{row.reason}</small>
              </button>
            ))}
            <div className="fileGoal">
              <p>{choice.result}</p>
              <button
                className="fileButton"
                onClick={() => ui.change((c) => review(c, s.id, t.day, choice.value))}
              >
                Give feedback
              </button>
            </div>
          </div>
        ) : t?.review?.feedback ? (
          <p className="fileGoal">
            <b>{t.review.feedback}</b>
            <br />
            Feedback recorded. {f.events.findLast((e) => e.title === t.review?.feedback)?.detail}
          </p>
        ) : (
          <p>
            {!active
              ? 'Field development is on hold.'
              : t?.review
                ? 'No new coaching point from this deployment.'
                : 'After his next deployment you can discuss a difficult memory or reinforce something he practised.'}
          </p>
        )}
        <SchoolSummary s={s} ui={ui} />
        <h3>
          Field habits
          <span>
            {habitNames.filter((h) => progress(f, h) >= 3).length} / {habitNames.length} learned
          </span>
        </h3>
        {habitNames.map((h) => {
          const n = progress(f, h)
          return (
            <div className={'habitLine' + (s.habit === h ? ' selectedHabit' : '')} key={h}>
              <div>
                <b>{h}</b>
                <span>
                  {s.habit === h ? '★ Active' : f.emphasis === h ? 'In focus' : n === 3 ? 'Learned' : ''}{' '}
                  {n}/3
                </span>
              </div>
              <small>{habits[h].effect}</small>
              {n < 3 && <small>Practice · {habits[h].evidence}</small>}
            </div>
          )
        })}
        <p>
          Practise a habit on three deployments or reinforce it after one of the first two. Only one
          habit is active. He chooses according to temperament until you coach him.
        </p>
      </section>
      <section>
        <h3>
          What he remembers<span>{recall.length} active</span>
        </h3>
        {recall.length ? (
          <>
            <small>
              Bars show deployments left. Shared memories fade only when both serve together. Choose one
              to see where it began.
            </small>
            {recall.map((m) => (
              <MemoryCard key={m.kind + m.peer} m={m} ui={ui} visit={(day) => open('Career', day)} />
            ))}
          </>
        ) : (
          <p>
            Confirmed calls, cover, panic, reassurance, rescues and witnessed losses can affect a later
            decision.
          </p>
        )}
        <button className="fileLink" onClick={() => open('Relationships')}>
          View both sides of a relationship ↗
        </button>
        {!!examples.length && (
          <>
            <h3 className="recentTitle">
              Decisions in the field<span>{examples.length} recorded</span>
            </h3>
            {examples.slice(0, 8).map(({ op, e }, i) => (
              <button key={i} className="fieldMemory" onClick={() => open('Career', op.day)}>
                <span>
                  {date(op.day)} · {op.name} ↗
                </span>
                <b>{e.kind}</b>
                <small>{e.text}</small>
              </button>
            ))}
          </>
        )}
      </section>
    </div>
  )
}
