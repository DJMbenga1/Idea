import { CompanyMap } from './companyMap'
import { circles, ties, loyalties } from './loyalties'
import { motives } from './resolve'
import { useState } from 'react'
import { arrange, options } from './companyLife'
import { dimensions, needs, project, pursuits } from './endeavours'
import { customs, describeTale, lifeOf, lineage, wantsText, who, type JournalRow } from './lives'
import { date, last, timecode, type Soldier } from './model'
import { reputation, signed } from './social'
import type { UI } from './ui'
import './journal.css'

export function Journal({
  ui,
  s,
  active,
  candidate,
}: {
  ui: UI
  s: Soldier
  active: boolean
  candidate: boolean
}) {
  const c = ui.c
  const l = lifeOf(c, s)
  const p = project(s)
  const next = p.steps[l.step]
  const peers = c.team.filter((v) => v !== s)
  const [guest, setGuest] = useState<number>()
  const v = peers.find((v) => v.id === guest) ?? peers[0]
  const blocked = v && options(c, s, v).blocked
  const [filter, show] = useState<'All' | 'People' | 'Field' | 'Loyalties' | 'Company'>('All')
  const protest = c.challenges?.find((a) => a.origin === s.strike)
  const left = c.files[s.id].dissent?.departure
  const events = c.files[s.id].tours.flatMap((t) => {
    const r =
      c.reports.find((r) => r.day === t.day) ?? (c.lifeline?.day === t.day ? c.lifeline : undefined)
    return (t.reflection?.events ?? [])
      .filter(
        (e) =>
          e.kind !== 'Refused order' ||
          !t.reflection?.events.some(
            (v) => v.time === e.time && (v.kind === 'Insubordination' || v.kind === 'Mutiny'),
          ),
      )
      .filter((e) =>
        [...motives, 'Personal vow', 'Preoccupation', 'Custom', 'Word of mouth'].includes(e.kind),
      )
      .map((e) => ({
        day: t.day,
        title: e.kind + ' · ' + t.name,
        detail: e.detail,
        peer: e.peer,
        time: e.time,
        watch: r ? () => ui.watchOutlook(r, s.id, e, true) : undefined,
      }))
  })
  const rows: (JournalRow & { time?: number; watch?: () => void })[] = [...events, ...l.log]
    .reverse()
    .sort((a, b) => b.day - a.day)
    .filter((r) => filter === 'All' || (filter === 'People' ? r.peer != null : 'time' in r))
  const cliques = circles(c, s)
  const social = ties(c, s)
  const contest = social?.contest
  const rivals = peers.filter((v) => ties(c, v)?.contest?.peer === s.id)
  const holds = peers.filter((v) => social?.ties[v.id]?.grudge)
  const fire = [
    ...Object.entries(social?.ties ?? {}).flatMap(([id, t]) =>
      t.fire ? [{ id: Number(id), m: t.fire, outgoing: false }] : [],
    ),
    ...Object.entries(c.files).flatMap(([id, f]) => {
      const m = f.loyalties?.ties[s.id]?.fire
      return m ? [{ id: Number(id), m, outgoing: true }] : []
    }),
  ].sort((a, b) => b.m.day - a.m.day)
  const behind = peers.filter((v) => ties(c, v)?.ties[s.id]?.grudge)
  const future = active ? loyalties(c, s, c.team) : undefined
  const risks = peers.filter((v) => future?.peers[v.id]?.loyalty)
  const vow = l.vow
  const pupil = l.custom
  const legacy = l.unfinished?.[0]
  const author = legacy && c.fallen.find((v) => v.id === legacy.owner)
  const gear = c.stores.items.find((i) => i.slot === 'Weapon' && i.holder === s.id)
  const owner = gear?.formerOwners?.at(-1)
  const friend = (id: number) =>
    c.files[id] && id !== s.id ? (
      <button className="lifeName" onClick={() => ui.profile(id, 'Journal')}>
        {who(c, id)} ↗
      </button>
    ) : (
      who(c, id)
    )
  return (
    <div className="lifeSheet">
      <section>
        <h3>
          What matters <span>{candidate ? 'On joining' : 'Personal project'}</span>
        </h3>
        <strong className="lifeTitle">{p.title}</strong>
        <blockquote>“{p.lines[l.step]}”</blockquote>
        <ol>
          {p.steps.map((k, i) => (
            <li data-stage={i < l.step ? 'done' : i === l.step ? 'now' : ''} key={i}>
              <span>{i < l.step ? '✓' : i + 1}</span>
              {k}
            </li>
          ))}
        </ol>
        <p className="lifeNext">
          {next
            ? pursuits[next]
            : 'Finished · ' +
              dimensions[p.steps[2]] +
              ' reviewed. ' +
              p.steps[2] +
              ' builds more slowly.'}
        </p>
        <h3>
          Unmet needs <span>Daily rise</span>
        </h3>
        {needs.map((k) => (
          <div className="lifeNeed" key={k} data-focus={l.focus === k} title={wantsText[k]}>
            <span>{k}</span>
            <meter min="0" max="100" value={l.wants[k]} aria-label={k} />
            <b>{l.wants[k]}</b>
            <small>+{l.rates[k]}</small>
          </div>
        ))}
        <p>
          {l.focus
            ? wantsText[l.focus]
            : 'At 60 a need can start to steer field decisions. Prolonged neglect raises strain.'}
        </p>
        {l.habit && (
          <p className="lifeNext">
            Last pursuit · {l.habit} × {l.runs}
          </p>
        )}
        {active && v && (
          <div className="lifeSupper">
            <h3>
              Share a meal <span>Off duty</span>
            </h3>
            <select
              aria-label="Supper companion"
              value={v.id}
              onChange={(e) => setGuest(Number(e.target.value))}
            >
              {peers.map((g) => (
                <option value={g.id} key={g.id}>
                  {g.name} · Trust {reputation(s, g.id)}%
                </option>
              ))}
            </select>
            <p>{blocked || 'Uses today’s meeting. They can trade stories or teach a field custom.'}</p>
            <button
              className="fileButton"
              disabled={!!blocked}
              onClick={(e) => {
                e.currentTarget.closest('dialog')?.focus({ preventScroll: true })
                show('All')
                ui.change((d) => arrange(d, s.id, v.id, 'Share a meal', c.day))
              }}
            >
              Invite {last(v)} to supper ↗
            </button>
          </div>
        )}
      </section>
      <section>
        <h3>
          Journal{' '}
          <span>
            {filter === 'Loyalties' || filter === 'Company'
              ? last(s)
              : rows.length === 1
                ? '1 entry'
                : rows.length + ' entries'}
          </span>
        </h3>
        <nav aria-label="Journal entries">
          {(['All', 'People', 'Field', 'Loyalties', 'Company'] as const).map((k) => (
            <button key={k} aria-pressed={filter === k} onClick={() => show(k)}>
              {k}
            </button>
          ))}
        </nav>
        {filter === 'Company' ? (
          <CompanyMap key={s.id} ui={ui} s={s} />
        ) : filter === 'Loyalties' ? (
          <div className="lifeRows loyaltyRows">
            {!!fire.length && (
              <h3>
                Friendly fire <span>Personal accounts</span>
              </h3>
            )}
            {fire.map(({ id, m, outgoing }) => (
              <article key={'fire' + id + outgoing}>
                <b>
                  {outgoing ? 'My shot → ' : 'From '}
                  {friend(id)} · {m.last}
                </b>
                <p>
                  {date(m.day)} · {m.place} ·{' '}
                  {m.forgiven
                    ? 'Forgiven ' + date(m.forgiven)
                    : m.amends
                      ? 'Making amends'
                      : m.brooded
                        ? outgoing
                          ? 'Still blames me'
                          : 'Still blaming him'
                        : 'Unresolved'}
                </p>
                {m.attacks + m.accidents > 1 && (
                  <p>
                    First incident at {m.origin} · {date(m.first)}. Accidents {m.accidents} · Deliberate
                    attacks {m.attacks}.
                  </p>
                )}
              </article>
            ))}
            <h3>
              Cliques <span>{cliques.length || 'None'}</span>
            </h3>
            {cliques.map((group) => (
              <article key={group.join(',')}>
                <b>
                  {group.map((id) => (
                    <span key={id}>{friend(id)}</span>
                  ))}
                </b>
                <p>
                  {group
                    .filter((id) => id !== s.id)
                    .map((id) => who(c, id) + ' · ' + social!.ties[id].days + ' days together')
                    .join(' / ')}
                </p>
              </article>
            ))}
            {!!cliques.length && (
              <p>
                Each pair has spent time together on different days. They seek each other out and give
                each other’s calls more weight.
              </p>
            )}
            {!cliques.length && (
              <p>
                Sharing meals, keeping cover and looking after each other can turn a few friendships into
                a clique. Each pair needs a history of its own.
              </p>
            )}
            <h3>
              Grudges <span>{holds.length || 'None'}</span>
            </h3>
            {holds.map((v) => {
              const g = social!.ties[v.id].grudge!
              return (
                <article key={v.id} data-grudge>
                  <div>
                    {friend(v.id)}
                    <meter min="0" max="100" value={g.heat} aria-label={'Grudge against ' + v.name} />
                    <b>{g.heat}/100</b>
                  </div>
                  <b>
                    {g.cause} · {date(g.day)}
                  </b>
                  <p>
                    {g.place}
                    {g.friend != null && <> · Took the side of {friend(g.friend)}</>}.{' '}
                    {g.heat >= 25
                      ? 'May refuse his move under pressure.'
                      : 'Weighs his calls less readily.'}
                  </p>
                  {future?.peers[v.id]?.feud && (
                    <p className="feudWarning">
                      Both men are bitter enough to turn on each other under fire. Keep them apart or
                      intervene.
                    </p>
                  )}
                  {active && (
                    <button className="lifeName" onClick={() => ui.offDuty(s.id, v.id)}>
                      Clear the air ↗
                    </button>
                  )}
                </article>
              )
            })}
            {!holds.length && <p>No outstanding grudge.</p>}
            {behind.map((v) => (
              <p key={v.id}>
                {friend(v.id)} holds a grudge against {last(s)} · {ties(c, v)!.ties[s.id].grudge!.cause}
              </p>
            ))}
            <h3>Rivalry</h3>
            {contest ? (
              <article>
                <div>
                  Since {date(contest.since)} {friend(contest.peer)}
                </div>
                <b>
                  {contest.won} ahead · {contest.lost} behind · {contest.tied} level
                </b>
                <p>
                  Compares field ratings on shared deployments. Seeing his rival pull ahead can make him
                  push forward.
                </p>
              </article>
            ) : (
              <p>He’s keeping no score of his own.</p>
            )}
            {rivals.map((v) => (
              <p key={v.id}>
                {friend(v.id)} measures himself against {last(s)}.
              </p>
            ))}
            <h3>Who he’d go back for</h3>
            {risks.map((v) => (
              <article key={v.id}>
                <b>{friend(v.id)}</b>
                <p>“{future!.peers[v.id].reason}.”</p>
              </article>
            ))}
            <p>
              {risks.length
                ? 'May risk a longer approach or cross before covering fire arrives.'
                : 'No particular attachment is pushing him to take extra risks.'}
            </p>
          </div>
        ) : (
          <>
            {!rows.length && (
              <p>
                {filter === 'Field'
                  ? 'Decisions tied to his needs, stories, vows and customs appear here after deployment.'
                  : filter === 'People'
                    ? 'Conversations and obligations will appear here.'
                    : candidate
                      ? 'His journal starts after he joins the company.'
                      : 'His first evening is still ahead. At the end of a day he chooses how to spend his free time.'}
              </p>
            )}
            <div className="lifeRows" key={filter}>
              {rows.map((r, i) => (
                <article key={i} data-field={'time' in r}>
                  <div>
                    <time>{date(r.day)}</time>
                    {r.time != null && <time>{timecode(r.time)}</time>}
                    {'watch' in r && r.watch ? (
                      <button className="lifeName" onClick={r.watch}>
                        Watch ↗
                      </button>
                    ) : (
                      r.peer != null && friend(r.peer)
                    )}
                  </div>
                  <b>{r.title}</b>
                  <p>{r.detail}</p>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
      <section>
        {protest && (
          <button className="lifeSummary" onClick={() => ui.go('Personnel')}>
            <b>{protest.members.length > 1 ? 'Mutiny' : 'Refusing duty'} · Personnel ↗</b>
            <span>{protest.members.find((m) => m.id === s.id)?.reason}</span>
            <span>Respond before {date(protest.due)}</span>
          </button>
        )}
        {left && (
          <div className="lifeSummary">
            <b>Deserted · {date(left.day)}</b>
            <span>{left.reason}</span>
            <span>
              {left.with.length
                ? 'Left with ' + left.with.map((id) => who(c, id)).join(', ')
                : 'Left alone.'}
            </span>
          </div>
        )}
        {active && (
          <button className="lifeSummary" aria-label="Read loyalties" onClick={() => show('Loyalties')}>
            <b>Divided loyalties ↗</b>
            <span>
              {cliques.length
                ? cliques.length + ' clique' + (cliques.length === 1 ? '' : 's')
                : 'No clique'}{' '}
              ·{' '}
              {holds.length ? holds.length + ' grudge' + (holds.length === 1 ? '' : 's') : 'No grudges'}
            </span>
            {contest && <span>Rival · {who(c, contest.peer)}</span>}
            {!!risks.length && <span>Would risk more for {risks.map((v) => last(v)).join(', ')}</span>}
          </button>
        )}
        {legacy && author && (
          <>
            <h3>
              Left unfinished <span>{date(legacy.day)}</span>
            </h3>
            <b>
              {project(author).title} · {friend(author.id)}
            </b>
            <p>
              {pursuits[legacy.need]} He can put his own project aside for a day to remember{' '}
              {last(author)}. This eases strain and his need for purpose.
            </p>
          </>
        )}
        {l.confidant != null && <p>Shared his plans with {friend(l.confidant)}.</p>}
        <h3>Personal vows</h3>
        {vow ? (
          <>
            <b>
              {vow.kind} · {friend(vow.peer)}
            </b>
            <p>
              {vow.forWhom != null && <>In memory of {friend(vow.forWhom)}. </>}Watches his side, accepts
              more strain to cover him and looks 2 m farther for a safe route to him. A completed cover
              exchange, reassurance, aid or evacuation can settle it.
            </p>
          </>
        ) : (
          <p>No outstanding debt. Being helped or hurting a teammate can change that.</p>
        )}
        {l.regular && (
          <>
            <h3>
              Saved a seat <span>{date(l.regular.since)}</span>
            </h3>
            <p>
              {friend(l.regular.peer)} · Sharing a meal eases strain by up to 2.{' '}
              {l.regular.missed > 0 ? 'Has felt left out.' : ''}
            </p>
          </>
        )}
        <h3>Field custom</h3>
        {pupil ? (
          <>
            <b>{pupil.kind}</b>
            <p className="lifeChain">{lineage(c, pupil.line)}</p>
            <p>
              {pupil.source} · {date(pupil.day)}
            </p>
            <p>{customs[pupil.kind].effect}</p>
            <small>
              {pupil.uses
                ? 'Used on ' +
                  pupil.uses +
                  (pupil.uses === 1 ? ' deployment' : ' deployments') +
                  ' · Can teach'
                : 'Must use it before teaching'}
            </small>
          </>
        ) : (
          <p>A habit can start in the field or pass from a trusted colleague over a meal.</p>
        )}
        {gear && owner && (
          <>
            <h3>In his keeping</h3>
            <p>
              {gear.id} · {friend(owner.id)}
              <br />
              {owner.operation} · {date(owner.day)}
            </p>
            <small>
              {l.heirlooms?.includes(gear.id)
                ? 'Carried into action'
                : 'Three rounds without a fault can make it his own.'}
            </small>
          </>
        )}
        <h3>
          What he knows <span>{l.tales.length === 1 ? '1 account' : l.tales.length + ' accounts'}</span>
        </h3>
        {!l.tales.length && <p>He forms opinions from his own experience and what others tell him.</p>}
        {l.tales.map((t) => (
          <article key={t.subject}>
            {friend(t.subject)}{' '}
            <small>{t.via.length === 1 ? '· Firsthand' : '· Search ' + signed(t.weight)}</small>
            <p>{describeTale(c, t)}</p>
            {t.via.length > 1 && <small className="lifeChain">{lineage(c, t.via)}</small>}
          </article>
        ))}
      </section>
    </div>
  )
}
