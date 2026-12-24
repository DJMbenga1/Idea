import { reserved } from './freight'
import { useState } from 'react'
import { Avatar, PanelTitle, type UI } from './ui'
import { payroll, strength, projection } from './campaign'
import { cash, date, last, rank, type Soldier } from './model'
import { campaignHealth, recoveryCareLabel } from './wounds'
import { lastingNote } from './lasting'
import { labelOf } from './attributes'
import { ranks } from './career'
import {
  active,
  agreement,
  agencyCost,
  agencies,
  build,
  buildingCost,
  bunks,
  days,
  employ,
  facilities,
  finderCost,
  installFinder,
  finance,
  insured,
  overhead,
  scout,
  staff,
  storage,
  stored,
  trainingBoost,
  type Room,
  type Job,
} from './management'

type Desk = { ui: UI }
function RecordCard({ ui, s }: Desk & { s: Soldier }) {
  const { c, change } = ui,
    t = c.management.terms[s.id],
    f = c.files[s.id]
  const [bonus, win] = useState(t.bonus),
    [hazard, risk] = useState(t.hazard),
    [term, length] = useState(28)
  const [filed, set] = useState('')
  const pending = c.inbox.findIndex((m) => active(m) && m.dispatch!.person === s.id)
  function selector(name: string, n: number, update: (v: number) => void, period = false) {
    return (
      <label>
        {name}
        <select
          aria-label={name}
          value={n}
          onChange={(e) => {
            set('')
            update(+e.target.value)
          }}
        >
          {(period ? [14, 28, 56] : [0, 25, 50, 100]).map((v) => (
            <option key={v} value={v}>
              {period ? v + ' days' : cash(v)}
            </option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <div className="hqPerson">
      <button className="hqIdentity" onClick={() => ui.profile(s.id)}>
        <Avatar s={s} />
        <div>
          {s.name} ↗
          <small>
            {ranks[f.grade]}
            {t.billet ? ' · Deputy' : ''} · {cash(s.pay)}/day
          </small>
        </div>
      </button>
      <div className="hqNumbers">
        <div>
          <label>Morale</label>
          {s.morale}%
        </div>
        <div>
          <label>Confidence</label>
          {t.confidence}%
        </div>
        <div>
          <label>Loyalty</label>
          {t.loyalty}%
        </div>
      </div>
      <div className="hqSelects">
        {selector('Win bonus', bonus, win)}
        {selector('High risk', hazard, risk)}
        {selector('Validity', term, length, true)}
      </div>
      <button
        className="secondary"
        disabled={c.funds < term * 5 || !!filed}
        onClick={() => {
          change((d) => agreement(d, s.id, term, bonus, hazard))
          set('Papers filed')
        }}
      >
        {filed || 'Sign · ' + cash(term * 5)}
      </button>
      <div className="hqNote">
        <span>
          {t.expires ? 'Expires ' + date(t.expires) : 'Casual rate'} · Current allowances {cash(t.bonus)}{' '}
          / {cash(t.hazard)} {t.review ? ' · Review ' + date(t.review) : ''}
        </span>
        {pending >= 0 && <button onClick={() => ui.read(pending)}>► {c.inbox[pending].title}</button>}
      </div>
    </div>
  )
}
function Ward({ ui }: { ui: UI }) {
  const { c } = ui
  const patients = c.team.filter(
    (s) => s.days || s.recovery || s.sight || s.limits || c.files[s.id].scars.length,
  )
  return (
    <section className="panel">
      <PanelTitle title="Orna field hospital" link="Insurance" click={() => ui.go('Finances')} />
      <div className="padding flow">
        <p>{insured(c) ? 'War risk cover · 70%' : 'No war risk cover'}</p>
        {patients.map((s) => {
          const i = c.inbox.findIndex(
            (m) => active(m) && m.dispatch!.person === s.id && m.dispatch?.kind === 'treatment',
          )
          return (
            <div className="caseRow" key={s.id}>
              <button className="hqIdentity" onClick={() => ui.profile(s.id)}>
                <Avatar s={s} />
                {s.name} ↗
              </button>
              <div>
                <b>{s.days ? s.injury + ' · until ' + date(s.days + c.day) : 'Cleared for duty'}</b>
                <small>Health {Math.round(campaignHealth(s))}%</small>
                {lastingNote(s) && <small>{lastingNote(s)}</small>}
                {s.recovery?.map((w, i) => (
                  <small key={i}>
                    {w.name}
                    {w.kind ? ' · ' + w.kind : ''}
                    {recoveryCareLabel(w) ? ' · ' + recoveryCareLabel(w) : ''}
                    {w.infection ? ' · infected' : ''}
                    {w.aggravated ? ' · aggravated' : ''}
                    {' · '}
                    {w.need ?? 'Residual'} · {w.days} days
                  </small>
                ))}
                {c.files[s.id].scars.map((w, i) => (
                  <small key={i}>
                    {w.location} · {w.penalty ? 'permanent −1 ' + labelOf(w.penalty) : 'scar'}
                  </small>
                ))}
              </div>
              {i >= 0 ? (
                <button className="primary" onClick={() => ui.read(i)}>
                  Choose treatment
                </button>
              ) : (
                <small>
                  {(c.management.terms[s.id].rehab ?? 0) > c.day
                    ? 'Supervised rehabilitation'
                    : 'On file'}
                </small>
              )}
            </div>
          )
        })}
        {!patients.length && <small>No injuries on the active roster.</small>}
        {c.retired?.map((s) => (
          <button className="secondary" key={s.id} onClick={() => ui.profile(s.id)}>
            {s.name} · medically retired · {s.injury} ↗
          </button>
        ))}
      </div>
    </section>
  )
}
export function Headquarters({ ui }: Desk) {
  const { c, go, change } = ui,
    h = c.management
  const [tab, select] = useState(ui.facilities ? 'Facilities' : 'Service contracts')
  const cases = c.team.filter((s) => s.days).length
  return (
    <div className="flow commandOffice">
      <div className="deskMenu">
        {['Service contracts', 'Sick bay', 'Staff', 'Facilities'].map((v) => (
          <button key={v} aria-pressed={tab === v} onClick={() => select(v)}>
            {v}
            {v === 'Sick bay' && cases ? ' (' + cases + ')' : ''}
          </button>
        ))}
        <span className="spacer" />
        <button onClick={() => go('Finances')}>Daily costs {cash(payroll(c))} ↗</button>
      </div>
      {tab === 'Service contracts' && (
        <section className="panel">
          <PanelTitle title="Company register" link="Recruitment" click={() => go('Recruitment')} />
          <p className="hqIntro">
            $5 per day up front · Expired contracts cost +$10/day and −10 loyalty. High-risk pay applies
            even on failure.
          </p>
          {c.team.map((s) => (
            <RecordCard key={s.id} ui={ui} s={s} />
          ))}
          {!c.team.length && <p className="padding">No operators on station.</p>}
        </section>
      )}
      {tab === 'Sick bay' && <Ward ui={ui} />}
      {tab === 'Staff' && (
        <div className="grid">
          {(Object.keys(staff) as Job[]).map((k) => {
            const [name, pay, note] = staff[k],
              on = h.staff.includes(k)
            return (
              <section className="panel padding flow" key={k}>
                <label>
                  {on ? 'On payroll' : 'Available'} / {cash(pay)} per day
                </label>
                <h3>
                  {k} · {name}
                </h3>
                <p>{note}</p>
                <button
                  className="secondary"
                  disabled={!on && c.funds < pay}
                  onClick={() => change((d) => employ(d, k))}
                >
                  {on ? 'Dismiss ' + k : 'Hire ' + k + ' · ' + cash(pay) + ' mobilisation'}
                </button>
              </section>
            )
          })}
        </div>
      )}
      {tab === 'Facilities' && (
        <div className="grid">
          {(Object.keys(facilities) as Room[]).map((k) => {
            const n = h.levels[k],
              price = buildingCost(c, k)
            return (
              <section className="panel padding flow" key={k}>
                <label>Orna depot / Level {n + 1} of 3</label>
                <h3>
                  {k}{' '}
                  {k === 'Depot'
                    ? stored(c) + ' held + ' + reserved(c) + ' reserved / ' + storage(c) + ' slots'
                    : k === 'Quarters'
                      ? strength(c) + ' / ' + bunks(c) + ' beds'
                      : ''}
                </h3>
                <p>
                  {facilities[k][1]}
                  {n < 2 && ' · Upkeep +$10/day'}
                </p>
                <button
                  disabled={n === 2 || c.funds < price}
                  className="secondary"
                  onClick={() => change((d) => build(d, k))}
                >
                  {n === 2 ? 'At capacity' : 'Upgrade ' + k + ' · ' + cash(price)}
                </button>
              </section>
            )
          })}
          <section className="panel padding flow">
            <label>Signals · Rank 3</label>
            <h3>Radio direction finder</h3>
            <p>
              Put field radios on two starting operators to locate patrols within 20 m squares. Add a
              local source or Shortwave watch for exact positions.
            </p>
            <button
              className="secondary"
              disabled={!!h.directionFinder || rank(c.rep) < 3 || c.funds < finderCost}
              onClick={() => change(installFinder)}
            >
              {h.directionFinder
                ? 'Installed'
                : (rank(c.rep) < 3 ? 'Requires rank 3' : 'Install') + ' · ' + cash(finderCost)}
            </button>
          </section>
        </div>
      )}
    </div>
  )
}
export function Agencies({ ui }: Desk) {
  const { c, change } = ui
  return (
    <section className="panel">
      <PanelTitle
        title="Agency wires"
        link={strength(c) + ' / ' + bunks(c) + ' bunks · HQ'}
        click={() => ui.go('HQ')}
      />
      {agencies.map(([name, , note], i) => {
        const cost = agencyCost(c, i),
          used = c.management.scouted.includes(i)
        const full =
          new Set([...c.pool, ...c.team, ...(c.captives ?? []).map((v) => v.soldier)].map((s) => s.face))
            .size >= 16
        return (
          <div className="caseRow" key={name}>
            <b>{name}</b>
            <small>{note}</small>
            <button
              className="secondary"
              disabled={used || full || cost > c.funds}
              onClick={() => change((d) => scout(d, i))}
            >
              {used ? 'Cable sent' : full ? 'No further leads' : 'Scout · ' + cash(cost)}
            </button>
          </div>
        )
      })}
    </section>
  )
}
export function Rota({ ui }: Desk) {
  const { c, change } = ui
  return (
    <details className="panel rota">
      <summary>
        Weekly schedule · {days[(c.day - 1) % 7]}
        {trainingBoost(c) > 0 && ' · Training bonus +' + trainingBoost(c)}
      </summary>

      {c.team.map((s) => (
        <div className="caseRow" key={s.id}>
          <b>{last(s)}</b>
          <small>{s.training ? labelOf(s.focus) : (s.course?.drill ?? 'Not enrolled')}</small>
          <div className="weekDays">
            {days.map((day, i) => (
              <button
                key={day}
                aria-label={s.name + ' ' + day}
                aria-pressed={c.management.terms[s.id].schedule[i]}
                onClick={() =>
                  change((d) => {
                    const schedule = d.management.terms[s.id].schedule
                    schedule[i] = !schedule[i]
                  })
                }
              >
                {day}
              </button>
            ))}
          </div>
        </div>
      ))}
    </details>
  )
}
export function FinanceDesk({ ui }: Desk) {
  const { c, change } = ui,
    h = c.management
  const rows = projection(c),
    total = c.funds - rows.at(-1)!.balance
  return (
    <div className="grid financeDesk">
      <section className="panel padding flow">
        <h3>Seven-day projection</h3>
        <div className="ledgerLine">
          <span>Operating budget</span>
          <div className="payDial">
            <button
              aria-label="Lower budget"
              disabled={h.budget <= 500}
              onClick={() => change((c) => (c.management.budget -= 500))}
            >
              −
            </button>
            {cash(h.budget)}
            <button
              aria-label="Raise budget"
              onClick={() => change((c) => (c.management.budget += 500))}
            >
              +
            </button>
          </div>
        </div>
        <p className={total > h.budget ? 'red' : ''}>
          {cash(total)} committed · {cash(Math.abs(total - h.budget))}{' '}
          {total > h.budget ? 'over target' : 'headroom'}
        </p>
        <div className="forecastRow">
          <label>Close of day</label>
          <label>Costs</label>
          <label>Balance</label>
        </div>
        {rows.map((r) => (
          <div className="forecastRow" key={r.day}>
            <span>{date(r.day)}</span>
            <b>{cash(r.spending)}</b>
            <b className={r.balance < 0 ? 'red' : ''}>{cash(r.balance)}</b>
          </div>
        ))}
        <small>
          Estimate for the current roster and schedule, excluding deployments and new orders.
        </small>
      </section>
      <section className="panel padding flow">
        <h3>Daily commitments</h3>
        <div className="ledgerLine">
          Wages & training <b>{cash(payroll(c) - overhead(c))}</b>
        </div>
        <div className="ledgerLine">
          Staff & facilities <b>{cash(overhead(c) - (insured(c) ? 25 : 0) - (h.loan ? 220 : 0))}</b>
        </div>
        <h3>War risk insurance</h3>
        <p>
          70% of field hospital bills and surgical referrals.{' '}
          {insured(c) ? 'Covered until ' + date(h.insuredUntil) + '.' : 'No active policy.'}
        </p>
        <button
          className="secondary"
          disabled={insured(c)}
          onClick={() => change((d) => finance(d, 'insure'))}
        >
          {insured(c) ? 'Insured · $25/day' : 'Bind for 14 days · $25/day'}
        </button>
        <h3>Orna Commercial Bank</h3>
        <p>
          {h.loan
            ? h.loan + ' payments of $220 remaining.'
            : 'Receive $4,000 today. Repay $220 daily for 20 days, including $400 interest.'}
        </p>
        <button
          className="secondary"
          disabled={c.funds < h.loan * 220}
          onClick={() => change((d) => finance(d, h.loan ? 'repay' : 'borrow'))}
        >
          {h.loan ? 'Settle balance · ' + cash(h.loan * 220) : 'Draw loan · $4,000'}
        </button>
      </section>
    </div>
  )
}
