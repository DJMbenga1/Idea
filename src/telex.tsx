import { message, subject } from './brevity'
import { share } from './war'
import { factions, influenceLead, type Balance } from './factions'
import { stations } from './liaison'
import { useState, useEffect } from 'react'
import {
  Archive,
  ArchiveRestore,
  Bookmark,
  ChevronRight,
  Radio,
  Search,
  Check,
  ArrowUpRight,
} from 'lucide-react'
import type { Company, Mail } from './campaign'
import { cash, date, last, role } from './model'
import { asking, memberById } from './career'
import { active, options, peers, reply } from './management'
import { Avatar, type UI } from './ui'

export function Alignment({ influence, open }: { influence: Balance; open: () => void }) {
  const lead = influenceLead(influence)
  const state = lead ? lead.leader + (lead.gap > 0.45 ? ' dominates' : ' leads') : 'Contested'
  const title = 'Influence · ' + state + ' · Open contracts'
  return (
    <button className="alignment" title={title} aria-label={title} onClick={open}>
      <span className="influenceLabels">
        {factions.map((side) => (
          <span key={side} style={{ color: stations[side].color }}>
            {side} {share(influence[side])}
          </span>
        ))}
      </span>
      <span className="influenceTrack" aria-hidden="true">
        {factions.map((side) => (
          <span
            key={side}
            style={{ flexGrow: influence[side], backgroundColor: stations[side].color }}
          />
        ))}
      </span>
    </button>
  )
}
export function Deadline({ c }: { c: Company }) {
  const n = c.inbox.filter((m) => active(m) && m.dispatch!.due <= c.day + 1).length
  return n ? (
    <p className="red">
      [2] Inbox · {n} {n === 1 ? 'reply' : 'replies'} due today
    </p>
  ) : null
}
function Letter({ ui, m, index }: { ui: UI; m: Mail; index: number }) {
  const { c, change, go } = ui,
    d = m.dispatch
  const s = c.team.find((v) => v.id === d?.person)
  const terms = s && c.management.terms[s.id]
  const [action, choose] = useState('')
  const [offer, setOffer] = useState(s ? asking(s, c.files[s.id], false) : 0)
  const choices = options(c, m)
  const choice = choices.find((a) => a.key === action)
  const request = s ? asking(s, c.files[s.id], false) : 0
  const negotiation = s && action === 'offer'
  const blocked =
    choice &&
    (choice.block ||
      (choice.cost > 0 && choice.cost > c.funds
        ? 'Insufficient funds'
        : negotiation && (offer < s.pay || offer > request + 25 || offer % 5)
          ? 'Offer ' + cash(s.pay) + ' to ' + cash(request + 25) + ' in $5 steps.'
          : ''))
  const ties = s ? peers(c, s) : []
  const incident = d?.inquiry
  const body = message(m.body)
  const involved = (id: number) => {
    const v = memberById(c, id)
    if (!v) return <span key={id}>No. {id + 1}</span>
    return c.team.includes(v) ? (
      <button key={id} onClick={() => ui.profile(id, 'Relationships', s?.id)}>
        {last(v)} ↗
      </button>
    ) : (
      <span key={id}>{last(v)} </span>
    )
  }
  return (
    <article className="telexPaper">
      <div className="telexHead">
        <Radio size={18} /> {m.link} · {date(m.day)} <span className="spacer" />
        <button
          title={m.starred ? 'Remove bookmark' : 'Bookmark'}
          onClick={() => change((d) => (d.inbox[index].starred = !m.starred))}
        >
          <Bookmark size={17} fill={m.starred ? 'currentColor' : 'none'} />
        </button>
        {!active(m) && (
          <button
            title={m.archived ? 'Restore' : 'Archive'}
            onClick={() => change((d) => (d.inbox[index].archived = !m.archived))}
          >
            {m.archived ? <ArchiveRestore size={17} /> : <Archive size={17} />}
          </button>
        )}
      </div>
      <div className="telexSubject">
        {s && (
          <button onClick={() => ui.profile(s.id)} title="Personnel file">
            <Avatar s={s} />
          </button>
        )}
        <div>
          {active(m) && <label>Reply by {date(d!.due)}</label>}
          <h2>{subject(m.title)}</h2>
          {s && (
            <button className="text" onClick={() => ui.profile(s.id)}>
              {!m.title.includes(s.name) && s.name + ' · '}
              {role(s, c.leader)} <ArrowUpRight size={14} />
            </button>
          )}
        </div>
      </div>
      {body && <p>{body}</p>}
      {incident && s && active(m) && (
        <div className="telexFacts">
          <div>
            <label>Target</label>
            {involved(incident.target)}
          </div>
          {!!incident.witnesses.length && (
            <div>
              <label>Witnesses</label>
              {incident.witnesses.map(involved)}
            </div>
          )}
          <div>
            <label>Off duty</label>
            {s.stoodDown} d
          </div>
          {!!ties.length && (
            <div>
              <label>Close to {last(s)}</label>
              {ties.map((p) => involved(p.id))}
            </div>
          )}
        </div>
      )}
      {!incident && s && terms && active(m) && d!.kind !== 'treatment' && (
        <div className="telexFacts">
          <div>
            <label>Day rate</label>
            {cash(s.pay)}
          </div>
          <div>
            <label>Morale</label>
            {s.morale}%
          </div>
          <div>
            <label>Loyalty</label>
            {terms.loyalty}%
          </div>
          {!!ties.length && (
            <div>
              <label>Close ties</label>
              {ties.map((p) => (
                <button key={p.id} onClick={() => ui.profile(p.id, 'Relationships', s.id)}>
                  {last(p)} ↗
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {d?.answer && <p className="answer">{d.answer}</p>}
      {active(m) && !choice && (
        <div className="telexOptions">
          {choices.map((o, i) => (
            <button key={o.key} onClick={() => choose(o.key)}>
              <span>0{i + 1}</span>
              {o.label}
              <small>{o.cost ? cash(o.cost) : ''}</small>
              <ChevronRight size={17} />
            </button>
          ))}
        </div>
      )}
      {active(m) && choice && (
        <div className="reply">
          <h3>{choice.label}</h3>
          <p>{choice.effect}</p>
          {negotiation && (
            <>
              <div className="payDial">
                <button
                  aria-label="Decrease offer"
                  disabled={offer <= s.pay}
                  onClick={() => setOffer(offer - 5)}
                >
                  −
                </button>
                {cash(offer)} / day
                <button
                  aria-label="Increase offer"
                  disabled={offer >= request + 25}
                  onClick={() => setOffer(offer + 5)}
                >
                  +
                </button>
              </div>
              {c.files[s.id].contract.message && (
                <small role="status">{c.files[s.id].contract.message}</small>
              )}
            </>
          )}
          {choice.cost > 0 && (
            <small>
              {cash(choice.cost)} · {cash(c.funds - choice.cost)} left
            </small>
          )}
          {blocked && <small className="red">{blocked}</small>}
          <div className="actions">
            <button className="secondary" onClick={() => choose('')}>
              Back
            </button>
            <button
              className="primary"
              disabled={!!blocked}
              onClick={() => change((draft) => reply(draft, d!.serial, action, offer))}
            >
              {negotiation ? 'Submit offer' : 'Send reply'} <Check />
            </button>
          </div>
        </div>
      )}
      {d?.kind === 'blackout' && m.day === c.day ? (
        <button className="text" onClick={ui.civil}>
          [C] District exchange <ArrowUpRight size={16} />
        </button>
      ) : (
        (!active(m) || m.link === 'HQ' || m.link === 'Freight') && (
          <button className="text" onClick={() => go(m.link)}>
            Open {m.link} <ArrowUpRight size={16} />
          </button>
        )
      )}
    </article>
  )
}
const recentMail = 15
export function Inbox({ ui }: { ui: UI }) {
  const { c, change } = ui
  const [tab, filter] = useState('All')
  const [search, find] = useState('')
  const [selected, select] = useState(ui.message)
  const [older, showOlder] = useState(false)
  const queue = c.inbox
    .map((m, i) => ({ m, i }))
    .filter(
      ({ m }) =>
        (tab === 'Archive' ? m.archived : !m.archived) &&
        (tab !== 'Pending' || active(m)) &&
        (tab !== 'Saved' || m.starred) &&
        [m.title, m.body, m.link].join(' ').toLowerCase().includes(search.toLowerCase()),
    )
  const row = queue.find((x) => x.i === selected) ?? queue[0]
  // Older mail folds away, except an open deadline or the letter on the desk.
  const shown =
    older || tab !== 'All' || search
      ? queue
      : queue.filter((x, n) => n < recentMail || active(x.m) || x === row)
  useEffect(() => {
    if (row && !row.m.read) change((d) => (d.inbox[row.i].read = true))
  }, [row?.i])
  return (
    <div className="inboxTelex">
      <section className="telexRegister">
        <div className="telexTabs">
          {['All', 'Pending', 'Saved', 'Archive'].map((v) => (
            <button
              key={v}
              aria-pressed={tab === v}
              onClick={() => {
                filter(v)
                select(undefined)
              }}
            >
              {v}
            </button>
          ))}
        </div>
        <div className="telexFind">
          <Search size={15} />
          <input
            type="search"
            placeholder="Search traffic"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <button onClick={() => change((d) => d.inbox.forEach((m) => (m.read = true)))}>
            Mark all read
          </button>
        </div>
        <div className="telexQueue">
          {shown.map(({ m, i }) => (
            <button key={i} aria-current={i === row?.i} onClick={() => select(i)}>
              <small>
                {m.starred ? '★ ' : ''}
                {active(m) ? '► Action' : m.dispatch ? '✓ Filed' : m.link}{' '}
                <time>{date(m.day).slice(0, 6)}</time>
              </small>
              <b>
                {subject(m.title)}
                {!m.read && ' •'}
              </b>
            </button>
          ))}
          {shown.length < queue.length && (
            <button className="olderMail" onClick={() => showOlder(true)}>
              Show all {queue.length}
            </button>
          )}
          {!queue.length && <p>No matching traffic.</p>}
        </div>
      </section>
      {row && <Letter key={row.i} ui={ui} m={row.m} index={row.i} />}
    </div>
  )
}
