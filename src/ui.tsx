import { forecast } from './environment'
import { type ReactNode, useState, useEffect, useRef } from 'react'
import {
  ArrowRight,
  ChevronRight,
  Crosshair,
  Users,
  Mail,
  UserPlus,
  Wallet,
  ChartNoAxesColumn,
  ScanLine,
  Check,
  X,
  HeartPulse,
  ShieldCheck,
  ChevronsUp,
  Play,
} from 'lucide-react'
import {
  type Soldier,
  type Mission,
  type Order,
  type Plan,
  type Route,
  type Skill,
  temperaments,
  attributes,
  ready,
  cash,
  date,
  role,
  type Standing,
  armies,
  rate,
  places,
  rank,
  clock,
  weapons,
} from './model'
import {
  type Company,
  type Mail as Message,
  type Page,
  type Report,
  maxTeam,
  strength,
  counsel,
  counsellingCost,
  secureReturn,
  releasePrisoner,
  releaseCost,
  payroll,
  available,
  equip,
  hire,
  offers,
  afterContract,
  bulletin,
} from './campaign'
import { lifeline } from './lifeline'
import { captureTime, hz } from './sim'
import { Preview } from './view'

export type UI = {
  c: Company
  go: (page: Page) => void
  change: (fn: (draft: Company) => void) => void
  profile: (id: number) => void
  brief: (m: Mission) => void
  read: (i: number) => void
  report: (r: Report) => void
}
export const risk = ['Low', 'Moderate', 'High']
export function Avatar({ s }: { s: { face: number } }) {
  return (
    <span
      className="avatar"
      style={{
        backgroundPosition: ((s.face % 4) * 100) / 3 + '% ' + (Math.floor(s.face / 4) * 100) / 3 + '%',
      }}
    />
  )
}
export function Status({ s }: { s: Soldier }) {
  return (
    <span className={'tag ' + (ready(s) ? 'green' : 'red')}>
      <i />
      {s.days
        ? 'Wounded · ' + s.days + 'd'
        : ready(s)
          ? s.recovery?.length
            ? 'Light duty'
            : 'Ready'
          : 'Resting'}
    </span>
  )
}
export function PanelTitle({
  title,
  link,
  click,
  count,
}: {
  title: string
  link?: string
  click?: () => void
  count?: number
}) {
  return (
    <div className="panelTitle">
      <h3>{title}</h3>
      {count !== undefined && <span className="num">{count}</span>}
      <span className="spacer" />
      {link && (
        <button className="text" onClick={click}>
          {link}
          <ArrowRight size={15} />
        </button>
      )}
    </div>
  )
}
export function Metric({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="metric">
      <label>{title}</label>
      <strong>{children}</strong>
    </div>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [close])
  return (
    <div
      className="shade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section role="dialog" aria-modal="true" aria-label={title} className="dialog panel">
        <div className="panelTitle">
          <h3>{title}</h3>
          <span className="spacer" />
          <button onClick={close} aria-label="Close" className="icon">
            <X />
          </button>
        </div>
        <div className="padding flow">{children}</div>
      </section>
    </div>
  )
}
export function Details({ m }: { m: Mission }) {
  return (
    <div className="details">
      <Metric title={m.rescue ? 'Full payout' : 'Payout'}>{cash(m.pay)}</Metric>
      <Metric title="Hostiles">
        <Users />
        {m.count}
      </Metric>
      <Metric title="Risk">
        <span className={'risk level' + m.level}>
          <ChartNoAxesColumn />
          {risk[m.level]}
        </span>
      </Metric>
    </div>
  )
}
function InboxRow({ m, click }: { m: Message; click: () => void }) {
  const Icon =
    (
      {
        Recruitment: UserPlus,
        Contracts: Crosshair,
        Personnel: HeartPulse,
        Finances: Wallet,
        Training: ChevronsUp,
        Reports: ScanLine,
      } as Partial<Record<Page, typeof Mail>>
    )[m.link] ?? Mail
  return (
    <button className="row inboxrow" onClick={click}>
      <span className={'mailIcon ' + (m.read ? '' : m.link)}>
        <Icon size={19} />
      </span>
      <div className="name">
        <b>{m.title}</b>
        <small>
          {m.link} <span>·</span> {date(m.day)}
        </small>
      </div>
      <span className="spacer" />
      {!m.read && <i />}
      <ChevronRight className="dim" size={16} />
    </button>
  )
}
function SoldierRow({ s, ui, full = false }: { s: Soldier; ui: UI; full?: boolean }) {
  return (
    <button className="row human" onClick={() => ui.profile(s.id)}>
      <Avatar s={s} />
      <div className="name">
        <b>{s.name}</b>
        <small>{role(s, ui.c.leader)}</small>
      </div>
      {full && (
        <>
          <div className="col desktop">
            {weapons[s.gun].name} {s.plates && <ShieldCheck size={14} />}
          </div>
          <div className="col desktop">{s.ops} ops</div>
          <div className="col tablet">{cash(s.pay)}/day</div>
        </>
      )}
      <div className="condition tablet">
        <label>Fitness</label>
        <div>
          <span className="meter">
            <i style={{ width: s.fitness + '%' }} />
          </span>
          {Math.round(s.fitness)}%
        </div>
      </div>
      <Status s={s} />
      <ChevronRight size={17} className="dim" />
    </button>
  )
}
function Rates({ standing }: { standing: Standing }) {
  return (
    <div className="rates">
      {(['USA', 'USSR'] as const).map((country) => {
        const pct = rate(standing[country])
        return (
          <div key={country}>
            <span>{armies[country]}</span>
            <b className={pct > 0 ? 'green' : pct < 0 ? 'red' : ''}>
              {pct === 0 ? 'Neutral' : (pct > 0 ? '+' : '') + pct + '% pay'}
            </b>
          </div>
        )
      })}
    </div>
  )
}
function Location({ c, m }: { c: Company; m: Mission }) {
  const army = c.control[m.map]
  return (
    <label className="gold">
      {m.location} · {m.rescue ? 'Rescue' : m.defend ? 'Defense' : 'Capture'} ·{' '}
      {army ? army + ' control' : 'Contested'}
    </label>
  )
}
function Parties({ m }: { m: Mission }) {
  return (
    <div className="parties">
      <b>{armies[m.client]}</b>
      <small>vs</small>
      <span>{armies[m.enemy]}</span>
    </div>
  )
}
function Register({ ui }: { ui: UI }) {
  const list = offers(ui.c)
  const [index, select] = useState(0)
  const register = useRef<HTMLElement>(null)
  useEffect(() => {
    function choose(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role=dialog]')) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const next = (index + (e.key === 'ArrowUp' ? -1 : 1) + list.length) % list.length
        select(next)
        register.current?.querySelectorAll<HTMLButtonElement>('button.offer')[next]?.focus()
      } else if (e.key === 'Enter' && e.target === document.body) {
        e.preventDefault()
        ui.brief(list[index])
      }
    }
    window.addEventListener('keydown', choose)
    return () => window.removeEventListener('keydown', choose)
  }, [ui, index, list])
  return (
    <section className="file register" ref={register}>
      <h2>Contract register</h2>
      <div className="columns" aria-hidden="true">
        <span />
        <span>Client</span>
        <span>Location</span>
        <span>Risk</span>
        <span>Fee</span>
      </div>
      {list.map((m, j) => (
        <button
          className={'offer columns' + (j === index ? ' cursor' : '')}
          key={m.name}
          onFocus={() => select(j)}
          onClick={() => ui.brief(m)}
          aria-label={
            armies[m.client] + ', ' + m.location + ', ' + risk[m.level] + ' risk, ' + cash(m.pay)
          }
        >
          <span>{j === index ? '>' : ''}</span>
          <span>{m.client}</span>
          <span>{m.location}</span>
          <span>{risk[m.level]}</span>
          <span>{cash(m.pay)}</span>
        </button>
      ))}
      <div className="fileEnd">
        <button onClick={() => ui.brief(list[index])}>[Enter] Review</button>
        {!ui.c.lifeline && (
          <button
            className="gold"
            onClick={() => ui.brief(lifeline(ui.c.day, ui.c.seed, ui.c.standing.USA))}
          >
            + Lifeline
          </button>
        )}
        <button onClick={() => ui.go('Contracts')}>All contracts &gt;</button>
      </div>
    </section>
  )
}

export function Overview({ ui }: { ui: UI }) {
  const { c, go } = ui
  const last = c.reports[0]
  const held = Object.values(c.control)
  const us = held.filter((side) => side === 'USA').length
  const unread = c.inbox.filter((m) => !m.read).length
  const selected = Math.max(
    0,
    c.inbox.findIndex((m) => !m.read),
  )
  return (
    <div className="home">
      <section className="file sitrep">
        <h2>Situation report</h2>
        <div className="summaryText">
          <h1>
            Vardania <span>/</span> Northern district
          </h1>
          <p>
            {last
              ? bulletin(last.record.plan.mission, last.outcome) +
                ' ' +
                (held.length === places.length
                  ? 'All sectors under military control.'
                  : places.length - held.length + ' of ' + places.length + ' sectors contested.') +
                ' U.S. control ' +
                us +
                ', Soviet control ' +
                (held.length - us) +
                '.'
              : 'Soviet units crossed the Orna River on 14 Mar. U.S. forces report contact east of Karsk. Both commands have requested local contractors.'}
          </p>
          <div className="accounts">
            <button onClick={() => go('Finances')}>
              Funds<b>{cash(c.funds)}</b>
            </button>
            <button onClick={() => go('Personnel')}>
              Fit for duty
              <b>
                {c.team.filter(ready).length} / {c.team.length}
              </b>
            </button>
            <button onClick={() => go('Reports')}>
              Rating<b>{rank(c.rep)} / 5</b>
            </button>
          </div>
        </div>
        <figure>
          <img
            src="/art/valley.webp"
            alt="Four trucks approaching the Orna River crossing in Karsk Valley"
          />
          <figcaption>
            <span>Orna bridge</span>
            <span>14 MAR 86 &nbsp; 0540Z</span>
          </figcaption>
        </figure>
      </section>
      <div className="homeGrid">
        <Register ui={ui} />
        <section className="file roster">
          <h2>Duty roster</h2>
          {[...c.team]
            .sort((a, b) => Number(ready(b)) - Number(ready(a)))
            .slice(0, 2)
            .map((s) => (
              <SoldierRow key={s.id} s={s} ui={ui} />
            ))}
          {c.team.length === 0 && <p>No personnel assigned.</p>}
          <div className="fileEnd">
            {strength(c) < maxTeam && <button onClick={() => go('Recruitment')}>[+] Recruit</button>}
            <button onClick={() => go('Personnel')}>Personnel ({c.team.length}) &gt;</button>
          </div>
        </section>
      </div>
      <button className="wire" onClick={() => ui.read(selected)}>
        <b>{unread ? 'Mail (' + unread + ')' : 'Last mail'}</b>
        <span>{c.inbox[selected].title}</span>
        <i aria-hidden="true" />
      </button>
    </div>
  )
}
export function Inbox({ ui }: { ui: UI }) {
  return (
    <section className="panel">
      <PanelTitle
        title="Messages"
        link="Mark all read"
        click={() => ui.change((c) => c.inbox.forEach((m) => (m.read = true)))}
      />
      {ui.c.inbox.map((m, i) => (
        <InboxRow m={m} key={i} click={() => ui.read(i)} />
      ))}
    </section>
  )
}
export function Board({ ui }: { ui: UI }) {
  const archive = ui.c.lifeline
  const rescue = lifeline(ui.c.day, ui.c.seed, ui.c.standing.USA)
  return (
    <div className="flow">
      <Rates standing={ui.c.standing} />
      <section className="panel rescueOffer">
        <HeartPulse size={30} />
        {archive ? (
          <>
            <div>
              <label className="gold">Belov Mill · {date(archive.day)}</label>
              <h2>Operation Lifeline</h2>
              <p>
                {archive.outcome} · {cash(archive.income)} earned
              </p>
            </div>
            <button className="secondary" onClick={() => ui.report(archive)}>
              View rescue report <ArrowRight />
            </button>
          </>
        ) : (
          <>
            <div>
              <label className="gold">U.S. Army · Belov Mill · One-time rescue</label>
              <h2>Operation Lifeline</h2>
              <p>Evacuate two wounded convoy crew. Earn {cash(rescue.pay / 2)} per survivor.</p>
            </div>
            <button className="secondary" onClick={() => ui.brief(rescue)}>
              Review rescue <ArrowRight />
            </button>
          </>
        )}
      </section>
      <p>
        Choose one contract today. A win raises your client’s rates by 10% of base pay and cuts the
        enemy’s by 5%. Failure costs 5% with your client. Rates stay within 20% of base pay.
      </p>
      <div className="grid">
        {offers(ui.c).map((m) => (
          <section key={m.name} className="panel job">
            <div className="panelTitle">
              <Parties m={m} />
            </div>
            <div className="padding flow">
              <div>
                <Location m={m} c={ui.c} />
                <h2>Operation {m.name}</h2>
              </div>
              <p>{m.story}</p>
              <small>
                Field conditions · {forecast(m).light} · {forecast(m).weather} · Wind to the{' '}
                {m.seed % 2 ? 'east' : 'west'}
              </small>
              <Details m={m} />
              <button className="secondary wide" onClick={() => ui.brief(m)}>
                Review contract <ArrowRight />
              </button>
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
export const modes = ['Balanced', 'Advance', 'Hold'] as const
export const explanation: Record<Order, string> = {
  Balanced: 'Move toward the objective. Stop to engage contacts and seek nearby cover.',
  Advance: 'Press toward the objective even under fire. Movement reduces accuracy.',
  Hold: 'Stay near the current position. Engage visible targets and use nearby cover.',
  Withdraw: 'End the contract and extract surviving operators without payment.',
  Reinforce: 'Send in all reserves under the current orders.',
}
export function Planning({ ui, m, launch }: { ui: UI; m: Mission; launch: (p: Plan) => void }) {
  const { c } = ui
  const [selected, set] = useState(
    c.team
      .filter(ready)
      .sort((a, b) => Number(b.id === c.leader) - Number(a.id === c.leader))
      .map((s) => s.id),
  )
  const [route, setRoute] = useState<Route>('Center'),
    [start, setStart] = useState<Order>('Balanced'),
    [res, setRes] = useState(0)
  const team = selected.map((id) => c.team.find((s) => s.id === id)!)
  const [deputy, setDeputy] = useState<number | null>(null)
  const choices = team.slice(1, team.length - res)
  const appointed = choices.some((v) => v.id === deputy) ? deputy : null
  const conditions = forecast(m)
  const plan: Plan = {
    conditions,
    ruins: c.ruins?.[m.map],
    sector: c.sectors?.[m.map],
    team,
    route,
    start,
    reserve: res,
    mission: m,
    deputies: [appointed, null],
  }
  const size = team.length
  return (
    <div className="grid planning">
      <div className="flow">
        <section className="panel">
          <PanelTitle title="Mission briefing" />
          <div className="padding flow">
            <Parties m={m} />
            <Location m={m} c={c} />
            <p>{m.story}</p>
            <small>
              Field conditions · {conditions.light} · {conditions.weather} · Wind to the{' '}
              {m.seed % 2 ? 'east' : 'west'}
            </small>
            <Details m={m} />
            <small>
              {m.adjustment === 0
                ? 'Base pay.'
                : `Payout includes a ${cash(Math.abs(m.adjustment))} ${m.adjustment > 0 ? 'bonus' : 'deduction'}.`}{' '}
              Rates if {m.client} wins
            </small>
            <Rates standing={afterContract(c.standing, m, true)} />
            {!!(plan.ruins?.length || plan.sector?.doors.length || plan.sector?.walls.length) && (
              <small>
                Previous fighting · Destroyed sections {plan.ruins?.length ?? 0} · Damaged structures{' '}
                {plan.sector?.walls.length ?? 0} · Open doors {plan.sector?.doors.length ?? 0}
              </small>
            )}
            <div className="mapPreview">
              <Preview plan={plan} />
            </div>
            <p>
              {m.rescue ? (
                <>
                  {' '}
                  <b>A patrol is closing in. Stabilize the crew and get them to the green cross.</b> Each
                  handoff earns {cash(m.pay / 2)}. Bring both back to win. One rescue keeps standing and
                  reputation unchanged. Sector control is unaffected.
                </>
              ) : m.defend ? (
                <>
                  <b>Defend the depot.</b> Keep the patrol from controlling the marked zone alone for{' '}
                  {captureTime} seconds. Hold out until 01:00 or neutralize the patrol to win.
                </>
              ) : (
                <>
                  <b>Secure the {m.map === 3 ? 'mill' : 'junction'}.</b> Hold the marked zone uncontested
                  for {captureTime} seconds or take all hostiles out of action. If neither side wins by
                  02:15 the contract expires.
                </>
              )}
            </p>
          </div>
        </section>
        <section className="panel">
          <PanelTitle title="Standing orders" />
          <div className="padding flow">
            <div className="field">
              <label>{m.rescue ? 'Approach and initial pickup' : 'Approach'}</label>
              <div className="segments">
                {(['North', 'Center', 'South'] as const).map((r) => (
                  <button key={r} className={route === r ? 'on' : ''} onClick={() => setRoute(r)}>
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label>Doctrine</label>
              <div className="segments">
                {modes.map((r) => (
                  <button key={r} className={start === r ? 'on' : ''} onClick={() => setStart(r)}>
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <p>{explanation[start]}</p>
            {m.rescue && (
              <p>
                Any operator can move a crew member. Medics work faster. Press T in battle to change
                pickup or prioritize a patient.
              </p>
            )}
          </div>
        </section>
      </div>
      <div className="flow">
        <section className="panel">
          <PanelTitle title="Deployment" count={size} />
          {c.team.map((s) => {
            const i = selected.indexOf(s.id)
            return (
              <button
                className={'row ' + (i < 0 ? 'unselected' : '')}
                key={s.id}
                disabled={!ready(s)}
                onClick={() => {
                  setRes(0)
                  set(i < 0 ? [...selected, s.id] : selected.filter((n) => n !== s.id))
                }}
              >
                <span className={'box ' + (i >= 0 ? 'checked' : '')}>
                  {i >= 0 && <Check size={14} />}
                </span>
                <Avatar s={s} />
                <div className="name">
                  <b>{s.name}</b>
                  <small>
                    {s.medic && 'Medic · '}
                    {weapons[s.gun].name} · {Math.round(s.fitness)}% fit
                  </small>
                </div>
                <span className="spacer" />
                {!ready(s) ? (
                  <Status s={s} />
                ) : (
                  <small className={i === 0 ? 'gold' : ''}>
                    {i === 0
                      ? 'Leader'
                      : i >= size - res
                        ? 'Reserve'
                        : s.id === appointed
                          ? 'Deputy'
                          : i >= 0
                            ? 'Field'
                            : 'Base'}
                  </small>
                )}
              </button>
            )
          })}
          <div className="padding flow">
            {size > 1 && (
              <>
                <div className="field">
                  <label>Field leader</label>
                  <select
                    value={team[0].id}
                    onChange={(e) => {
                      const id = +e.target.value
                      set([id, ...selected.filter((n) => n !== id)])
                    }}
                  >
                    {team.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} · LDR {s.stats.Leadership}
                      </option>
                    ))}
                  </select>
                </div>
                {choices.length > 0 && (
                  <div className="field">
                    <label htmlFor="deputy">Deputy</label>
                    <select
                      id="deputy"
                      value={appointed ?? ''}
                      onChange={(e) => setDeputy(e.target.value === '' ? null : +e.target.value)}
                    >
                      <option value="">Automatic</option>
                      {choices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} · LDR {v.stats.Leadership}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="field">
                  <label>Reserves</label>
                  <select value={res} onChange={(e) => setRes(+e.target.value)}>
                    {Array.from({ length: size }, (_, i) => (
                      <option value={i} key={i}>
                        {i} held back
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
            <p>
              {size
                ? 'A ready deputy takes command faster if the leader falls. Reserves enter on request or when the field team falls.'
                : 'Select a fit operator. Rest the company or recruit if nobody is available.'}
            </p>
            <button className="primary wide" disabled={!size} onClick={() => launch(plan)}>
              Deploy squad <ArrowRight />
            </button>
            <button className="secondary wide" onClick={() => ui.go(size ? 'Personnel' : 'Recruitment')}>
              {size ? 'Manage personnel' : 'Recruit operators'}
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
export function Personnel({ ui }: { ui: UI }) {
  const { c } = ui
  return (
    <div className="flow">
      <div className="summary panel">
        <Metric title="Personnel">
          {strength(c)} / {maxTeam}
        </Metric>
        <Metric title="Ready">{c.team.filter(ready).length}</Metric>
        <Metric title="Daily cost">{cash(payroll(c))}</Metric>
        <button className="primary" onClick={() => ui.go('Recruitment')}>
          <UserPlus />
          Recruit
        </button>
      </div>
      {!!(c.captives?.length || c.prisoners?.length) && (
        <section className="panel">
          <PanelTitle title="Prisoners of war" />
          {c.captives?.map(({ soldier: s, by, returnDay }) => {
            const match = c.prisoners?.find((v) => v.army === by)
            return (
              <div key={s.id} className="row">
                <Avatar s={s} />
                <div className="name">
                  <b>{s.name}</b>
                  <small>
                    Held by the {armies[by]} · Returns {date(returnDay)}
                  </small>
                </div>
                <span className="spacer" />
                {match && (
                  <button
                    className="primary"
                    onClick={() => ui.change((d) => secureReturn(d, s.id, match.id))}
                  >
                    Exchange for {match.name}
                  </button>
                )}
                <button
                  className="secondary"
                  disabled={c.funds < releaseCost}
                  onClick={() => ui.change((d) => secureReturn(d, s.id))}
                >
                  Negotiate · {cash(releaseCost)}
                </button>
              </div>
            )
          })}
          {c.prisoners?.map((p) => (
            <div className="row" key={p.id}>
              <div className="name">
                <b>
                  {p.name} · {armies[p.army]}
                </b>
                <small>In our custody · Automatic release {date(p.since + 7)}</small>
              </div>
              <span className="spacer" />
              <button className="secondary" onClick={() => ui.change((d) => releasePrisoner(d, p.id))}>
                Release prisoner
              </button>
            </div>
          ))}
        </section>
      )}
      <section className="panel">
        <PanelTitle title="Company roster" />
        {c.team.map((s) => (
          <SoldierRow full s={s} key={s.id} ui={ui} />
        ))}
        {!c.team.length && (
          <p className="padding">
            {c.captives?.length
              ? 'Awaiting return from captivity.'
              : 'No active personnel. Recruit to rebuild.'}
          </p>
        )}
      </section>
      {!!c.retired?.length && (
        <section className="panel">
          <PanelTitle title="Medical retirements" />
          {c.retired.map((s) => (
            <div key={s.id} className="row">
              <Avatar s={s} />
              <div className="name">
                <b>{s.name}</b>
                <small>{s.injury}</small>
              </div>
              <span className="spacer" />
              <small>{s.ops} operations</small>
            </div>
          ))}
        </section>
      )}
      {!!c.fallen.length && (
        <section className="panel">
          <PanelTitle title="In memoriam" />
          {c.fallen.map((s) => (
            <div className="row" key={s.id}>
              <Avatar s={s} />
              {s.name}
              <span className="spacer" />
              <small>{s.ops} operations</small>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
function Stats({ s }: { s: Soldier }) {
  return (
    <div className="stats">
      {attributes.map((a) => (
        <div key={a}>
          <span>{a}</span>
          <b className={s.stats[a] >= 15 ? 'green' : ''}>{s.stats[a]}</b>
        </div>
      ))}
    </div>
  )
}
export function Recruit({ ui }: { ui: UI }) {
  const { c } = ui
  return (
    <div className="flow">
      <p>
        Signing fees are due immediately. Shortlist refreshes on {date(c.day + 4 - ((c.day - 1) % 4))}.
      </p>
      <div className="grid">
        {c.pool.map((s) => {
          const locked = !available(c).includes(s)
          const reason = locked
            ? 'Requires rank 2'
            : c.funds < s.fee
              ? 'Insufficient funds'
              : strength(c) >= maxTeam
                ? 'Roster full'
                : ''
          return (
            <div key={s.id} className="panel padding flow">
              <div className="profile">
                <Avatar s={s} />
                <div>
                  <h3>{s.name}</h3>
                  <p>
                    {s.origin} · Age {s.age} · {cash(s.pay)}/day
                  </p>
                </div>
              </div>
              <Stats s={s} />
              <button
                className="primary wide"
                disabled={!!reason}
                onClick={() => ui.change((d) => hire(d, s.id))}
              >
                {reason || 'Sign operator · ' + cash(s.fee)}
              </button>
            </div>
          )
        })}
      </div>
      {!c.pool.length && <p>No candidates left on this shortlist.</p>}
    </div>
  )
}
export function Profile({ ui, s }: { ui: UI; s: Soldier }) {
  const { c, go } = ui
  const h = s.history
  return (
    <>
      <div className="profile">
        <Avatar s={s} />
        <div>
          <label className="gold">{role(s, c.leader)}</label>
          <h2>{s.name}</h2>
          <p>
            {s.origin} · Age {s.age} · {cash(s.pay)}/day
          </p>
        </div>
      </div>
      <div className="actions">
        <Status s={s} />
        <small>
          {s.days ? s.injury + ' injury · ' : ''}
          {Math.round(s.fitness)}% fitness · {s.morale}% morale
        </small>
      </div>
      <p>{s.temperament ?? temperaments[s.face % temperaments.length]} temperament</p>
      <button
        className="secondary wide"
        aria-pressed={!!s.medic}
        onClick={() =>
          ui.change((d) => {
            const member = d.team.find((v) => v.id === s.id)
            if (member) member.medic = !member.medic
          })
        }
      >
        <HeartPulse />
        {s.medic ? 'Stand down as medic' : 'Assign as medic'}
      </button>
      <small>
        {s.medic
          ? 'Medic · 3 dressings · Faster treatment · Evacuates nearby casualties'
          : 'Standard kit · 1 dressing'}
      </small>
      {h && (
        <section>
          <h3>After combat</h3>
          <p>
            Trauma {h.trauma}% · Survivor’s guilt {h.guilt}%
            {h.guilt > 0 && h.lastLoss ? ' · ' + h.lastLoss : ''}
          </p>
          {!!h.rescues && <p>Career evacuations · {h.rescues}</p>}
          {h.ptsd && <p className="gold">PTSD symptoms · Sudden fire can interrupt aim.</p>}
          {h.shift && (
            <p>
              Permanent change · {h.shift.from} → {s.temperament} · {h.shift.reason} on{' '}
              {date(h.shift.day)}
            </p>
          )}
          {!!(h.trauma || h.guilt || Object.keys(h.resentment).length || h.counselledDay === c.day) && (
            <>
              <small>Days off ease trauma and guilt. Counselling also reduces resentment.</small>
              <button
                className="secondary wide"
                disabled={c.funds < counsellingCost || h.counselledDay === c.day}
                onClick={() => ui.change((d) => counsel(d, s.id))}
              >
                {h.counselledDay === c.day
                  ? 'Counselled today'
                  : 'Counselling · ' + cash(counsellingCost)}
              </button>
            </>
          )}
        </section>
      )}
      {s.recovery?.map((w, i) => (
        <small className="gold" key={i}>
          Recovering · {w.name} · {w.days} rest {w.days === 1 ? 'day' : 'days'} left
        </small>
      ))}
      {c.team
        .filter((v) => s.bonds?.[v.id] || h?.resentment[v.id])
        .map((v) => {
          const tension = h?.resentment[v.id] ?? 0
          const bond = Math.max(0, (s.bonds?.[v.id] ?? 0) - tension)
          return (
            <small key={v.id}>
              {tension >= 25 ? 'Rival' : bond >= 50 ? 'Close friend' : 'Teammate'} · {v.name} · Bond{' '}
              {bond}%{tension > 0 ? ' · Resentment ' + tension + '%' : ''}
            </small>
          )
        })}
      <Stats s={s} />
      <div className="details">
        <Metric title="Operations">{s.ops}</Metric>
        <Metric title="Kills">{s.kills}</Metric>
        <Metric title="Equipment">
          {weapons[s.gun].name}
          {s.plates && <ShieldCheck />}
        </Metric>
      </div>
      <p>
        Development · {s.focus} ({s.progress}%)
      </p>
      {s.id !== c.leader && (
        <button className="primary wide" onClick={() => ui.change((d) => (d.leader = s.id))}>
          <ChevronsUp />
          Appoint squad leader
        </button>
      )}
      <div className="segments">
        <button onClick={() => go('Armory')}>Open armory</button>
        <button onClick={() => go('Training')}>Training</button>
      </div>
      {s.ops > 0 && (
        <section>
          <label>Recent operations</label>
          {c.reports
            .filter((r) => r.results.some((row) => row.id === s.id && row.rating))
            .slice(0, 3)
            .map((r) => {
              const result = r.results.find((row) => row.id === s.id)!
              return (
                <button
                  className="row"
                  key={r.day}
                  onClick={() => {
                    go('Reports')
                    ui.report(r)
                  }}
                >
                  <small>Day {r.day}</small>
                  {r.record.plan.mission.name}
                  <span className="spacer" />
                  <small>{result.status}</small>
                  <b className="gold">{result.rating.toFixed(1)}</b>
                  <ChevronRight size={15} />
                </button>
              )
            })}
        </section>
      )}
    </>
  )
}
function Focus({ s, ui }: { s: Soldier; ui: UI }) {
  const update = (fn: (p: Soldier) => void) => ui.change((d) => fn(d.team.find((t) => t.id === s.id)!))
  return (
    <div className="padding flow">
      <div className="profile">
        <Avatar s={s} />
        <div>
          <h3>{s.name}</h3>
          <small>{s.progress}% toward next improvement</small>
        </div>
      </div>
      <div className="meter">
        <i style={{ width: s.progress + '%' }} />
      </div>
      <div className="field">
        <label>Focus</label>
        <select
          value={s.focus}
          onChange={(e) =>
            update((p) => {
              p.focus = e.target.value as Skill
            })
          }
        >
          {attributes.map((a) => (
            <option key={a} value={a} disabled={s.stats[a] === 20}>
              {a} · {s.stats[a]}/20
            </option>
          ))}
        </select>
      </div>
      <button
        className={s.training ? 'secondary' : 'primary'}
        disabled={!s.training && s.stats[s.focus] >= 20}
        onClick={() => update((t) => (t.training = !t.training))}
      >
        {s.training ? 'Stop training' : 'Start training · $40/day'}
      </button>
    </div>
  )
}
export function Training({ ui }: { ui: UI }) {
  return (
    <div className="flow">
      <p>
        Survivors earn 50% progress for a win and 30% otherwise. Paid training adds 25% on healthy days
        at base. It slows fitness recovery and stays on the payroll until stopped.
      </p>
      <div className="grid">
        {ui.c.team.map((s) => (
          <section className="panel" key={s.id}>
            <Focus s={s} ui={ui} />
          </section>
        ))}
      </div>
      {!ui.c.team.length && <p>Recruit operators to start training.</p>}
    </div>
  )
}
export function Armory({ ui }: { ui: UI }) {
  const { c } = ui,
    [id, set] = useState(c.team[0]?.id)
  const s = c.team.find((p) => p.id === id)
  if (!s) return <p>Recruit an operator to issue equipment.</p>
  return (
    <div className="flow">
      <section className="panel padding flow">
        <div className="profile">
          <Avatar s={s} />
          <div>
            <label>Issue to</label>
            <select value={id} onChange={(e) => set(+e.target.value)}>
              {c.team.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p>
          Equipment stays with its operator. Owned weapons can be swapped at no cost. All equipment is
          lost on death.
        </p>
      </section>
      <div className="grid">
        {weapons.map((w, i) => {
          const current = i === s.gun,
            owned = s.guns.includes(i)
          return (
            <section className="panel padding flow" key={i}>
              <div>
                <label className="gold">{w.type}</label>
                <h2>{w.name}</h2>
              </div>
              <p>
                {w.weight} kg · 5 × {w.mag} rounds · {w.speed} m/s
                <br />
                {w.burst === 1 ? 'Single shot' : w.burst + '-shot burst'} · {Math.round(w.spread * 100)}%
                of standard spread
              </p>
              <button
                disabled={current || (!owned && w.price > c.funds)}
                className={current ? 'secondary' : 'primary'}
                onClick={() => ui.change((d) => equip(d, id, i))}
              >
                {current ? 'Equipped' : owned ? 'Equip' : 'Buy & equip · ' + cash(w.price)}
              </button>
            </section>
          )
        })}
      </div>
      <section className="panel padding flow">
        <h3>Ballistic vest</h3>
        <p>
          Front and back plates protect the center of the chest. Each loses strength on impact. The extra
          6 kg slows movement and increases fatigue.
        </p>
        <button
          disabled={s.plates || c.funds < 900}
          className="primary"
          onClick={() => ui.change((d) => equip(d, id, -1))}
        >
          {s.plates ? 'Equipped' : 'Buy & equip · $900'}
        </button>
      </section>
    </div>
  )
}
export function Finance({ ui }: { ui: UI }) {
  const { c } = ui,
    cost = payroll(c)
  return (
    <div className="flow">
      <section className="panel summary">
        <Metric title="Balance">{cash(c.funds)}</Metric>
        <Metric title="Daily cost">{cash(cost)}</Metric>
        <Metric title="Runway">{cost ? Math.floor(c.funds / cost) + ' days' : '—'}</Metric>
      </section>
      <section className="panel">
        <PanelTitle title="Company ledger" />
        {c.ledger.map((e, i) => (
          <div className="row" key={i}>
            <small>{date(e.day)}</small>
            <b>{e.text}</b>
            <span className="spacer" />
            <b className={e.amount < 0 ? 'red' : 'green'}>{cash(e.amount)}</b>
          </div>
        ))}
      </section>
    </div>
  )
}
export function Reports({ ui }: { ui: UI }) {
  const { c } = ui
  return (
    <div className="flow">
      <section className="panel summary">
        <Metric title="Contracts won">{c.victories}</Metric>
        <Metric title="Fallen">{c.fallen.length}</Metric>
        <Metric title="Reputation">{c.rep} pts</Metric>
      </section>
      <section className="panel">
        <PanelTitle title="Last 30 operations" />
        {!c.reports.length && (
          <p className="padding">
            Operation reports and replays will appear here after your first deployment.
          </p>
        )}
        {c.reports.map((r, i) => (
          <button className="row" key={i} onClick={() => ui.report(r)}>
            <small>{date(r.day)}</small>
            <b>
              {r.record.plan.mission.client} · {r.record.plan.mission.name}
            </b>
            <span className="spacer" />
            <span className={r.income ? 'green' : 'red'}>{r.outcome}</span>
            <ChevronRight size={16} />
          </button>
        ))}
      </section>
    </div>
  )
}
export function Debrief({ ui, r, replay }: { ui: UI; r: Report; replay: () => void }) {
  const m = r.record.plan.mission
  return (
    <div className="flow">
      <section className="panel hero debrief">
        <div className="heroInfo">
          <label className="eyebrow">
            {date(r.day)} · {clock(r.record.tick / hz)} · {m.name} · {m.client}
          </label>
          <h1>{r.outcome}</h1>
          <div className="location">
            {r.reason} {bulletin(m, r.outcome)}
          </div>
          <div className="details">
            <Metric title="Payout">{cash(r.income)}</Metric>
            <Metric title="Field costs">{cash(r.cost)}</Metric>
            <Metric title="Reputation">
              {r.rep > 0 ? '+' : ''}
              {r.rep}
            </Metric>
          </div>
          <div className="actions">
            <button className="primary" onClick={() => ui.go('Overview')}>
              Continue <ArrowRight />
            </button>
            <button className="secondary" onClick={replay}>
              <Play size={14} />
              Replay
            </button>
          </div>
        </div>
      </section>
      {r.crew && (
        <section className="panel">
          <PanelTitle title="Convoy crew" />
          {r.crew.map((p) => (
            <div className="row" key={p.name}>
              <Avatar s={p} />
              <div className="name">
                <b>{p.name}</b>
                {p.history.map((item) => (
                  <small key={item}>{item}</small>
                ))}
              </div>
              <span className="spacer" />
              <b className={p.status === 'Evacuated' ? 'green' : 'red'}>{p.status}</b>
            </div>
          ))}
        </section>
      )}
      <label>Updated contract rates</label>
      <Rates standing={r.standing} />
      <section className="panel">
        <PanelTitle title="Operator performance" />
        {r.results.map((s) => (
          <div className="row result" key={s.id}>
            <Avatar s={s} />
            <div className="name">
              <b>{s.name}</b>
              <small>
                {s.hits}/{s.shots} hits · {s.kills} kills
              </small>
              {s.notes?.map((note, i) => (
                <small className="gold" key={i}>
                  {note}
                </small>
              ))}
              {s.improvement && <small className="green">+1 {s.improvement}</small>}
            </div>
            <span className="spacer" />
            <small className={s.status === 'Killed' ? 'red' : ''}>{s.status}</small>
            <b className="gold">{s.rating ? s.rating.toFixed(1) : '—'}</b>
          </div>
        ))}
      </section>
      <p>
        Rating out of 10 reflects hits, suppression, field care, time securing the objective and
        survival. Field costs include ammunition and treatment. Daily pay is recorded separately in
        Finances.
      </p>
    </div>
  )
}
