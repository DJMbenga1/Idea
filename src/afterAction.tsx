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
import { plain, runs, times } from './fileNotes'
import { Recent } from './recent'

type Props = {
  s: Soldier
  f: File
  ui: UI
  active: boolean
  open: (tab: 'Career' | 'Relationships', day?: number) => void
}
export function MemoryCard({
  m,
  ui,
  past,
  visit,
}: {
  m: Recollection
  ui: UI
  past?: boolean
  visit: (day: number) => void
}) {
  const fallen = ui.c.fallen.find((s) => s.id === m.peer)
  const peer = ui.c.team.find((s) => s.id === m.peer) ?? fallen
  const context = memories[m.kind]
  // Only his loss still follows a man into the field once the teammate is dead.
  const spent = past || (fallen && context.context !== 'Loss')
  return (
    <button
      className={'memoryCard' + (adverse(m) ? ' troubled' : '')}
      title={context.effect}
      onClick={() => visit(m.day)}
    >
      <span className="memoryHeader">
        {peer && <Avatar s={peer} />}
        <span>
          <b>
            {m.name} · {m.kind}
          </b>
          <small>{origin(m)} ↗</small>
        </span>
        {!spent && (
          <span className="memoryLife">
            {m.left} {context.context === 'Loss' ? '' : 'shared '}
            {m.left === 1 ? 'deployment' : 'deployments'} left
          </span>
        )}
      </span>
      <span className="memoryQuote">“{context.thought}”</span>
      {m.discussed && <small>Discussed</small>}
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
          ? 'One more deployment to form this habit.'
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
          {t && <span>{t.name}</span>}
        </h3>
        {t && (
          <button className="fileLink" onClick={() => open('Career', t.day)}>
            Open operation ↗
          </button>
        )}
        {choice && t ? (
          <div className="reviewChoices">
            <p>Choose one topic before {last(s)}’s next deployment.</p>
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
            {f.events.findLast((e) => e.title === t.review?.feedback)?.detail}
          </p>
        ) : (
          <p>{t?.review ? 'No new coaching point from this deployment.' : 'No field feedback yet.'}</p>
        )}
        <details className="fieldNotes">
          <summary>
            Field habits · {s.habit ?? habitNames.filter((h) => progress(f, h) >= 3).length + ' learned'}
          </summary>
          {habitNames.map((h) => {
            const n = progress(f, h)
            return (
              <div className={'habitLine' + (s.habit === h ? ' selectedHabit' : '')} key={h}>
                <div>
                  <b>{h}</b>
                  <span>
                    {s.habit === h
                      ? '★ Active'
                      : f.emphasis === h
                        ? 'In focus'
                        : n === 3
                          ? 'Learned'
                          : ''}{' '}
                    {n}/3
                  </span>
                </div>
                <small>{habits[h].effect}</small>
                {n < 3 && <small>Practice · {habits[h].evidence}</small>}
              </div>
            )
          })}
        </details>
      </section>
      <section>
        {recall.length > 0 && (
          <>
            <h3>What he remembers</h3>
            {recall.map((m) => (
              <MemoryCard key={m.kind + m.peer} m={m} ui={ui} visit={(day) => open('Career', day)} />
            ))}
          </>
        )}
        {!!examples.length && (
          <>
            <h3 className="recentTitle">Decisions in the field</h3>
            <Recent
              rows={runs(examples, ({ e }) => e.kind + e.text).map(({ row: { op, e }, count }, i) => (
                <button key={i} className="fieldMemory" onClick={() => open('Career', op.day)}>
                  <span>
                    {date(op.day)} · {op.name} ↗
                  </span>
                  <b>
                    {e.kind}
                    {times(count)}
                  </b>
                  <small>{plain(e.text)}</small>
                </button>
              ))}
            />
          </>
        )}
      </section>
    </div>
  )
}
