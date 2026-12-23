import { sites } from './sites'
import { routeRisk } from './missionRoute'
import { DeploymentBoard, FieldBrief, RouteBrief } from './deploymentBoard'
import { clearancePay, roadReport } from './frontline'
import { FieldReview } from './fieldReview'
import { openingZone, reliefSize } from './warfare'
import { PowerNote } from './civilDesk'
import { warning } from './civilDefence'
import { openFreight, routes } from './freight'
import { Agencies, FinanceDesk, Rota } from './headquarters'
import { Deadline } from './telex'
import { active, bunks, supplements } from './management'
import { FieldPlot, type PlotControls } from './fieldPlot'
import { stations, gridRef } from './liaison'
import { morning } from './broadcast'
import { Recon } from './recon'
import { Insignia, Telex } from './liaisonTelex'
import { orders, duration, timedDefense } from './operations'
import { issued, kitProblem, roundCount } from './logistics'
import { tired, debt } from './nights'
import { priority } from './outlookFile'
import { FieldSchool, SchoolNav } from './fieldSchool'
import { teaching } from './school'
import { canReview } from './debrief'
import { last, warfareRules } from './model'
import { ReceptionNote } from './receiver'
import {
  fieldNote,
  onAir,
  sourceFor,
  stations as broadcasters,
  strengthLabel,
  type Station,
} from './shortwave'
import { changeFocus, ranks, suspended, trainingLimit } from './career'
import { disciplines, labelOf, rating, type Attribute } from './attributes'
import { portraitPosition, type Portrait } from './wardrobe'
import { type CSSProperties, type ReactNode, useState, useEffect, useRef } from 'react'
import {
  ArrowRight,
  ChevronRight,
  Users,
  UserPlus,
  ChartNoAxesColumn,
  Check,
  X,
  HeartPulse,
  ShieldCheck,
  VolumeX,
  Volume2,
  Play,
} from 'lucide-react'
import {
  type Soldier,
  type Mission,
  type Order,
  type ReserveTrigger,
  type Plan,
  type Route,
  attributes,
  ready,
  cash,
  date,
  role,
  soldierRole,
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
  type Page,
  type Report,
  strength,
  bankrupt,
  secureReturn,
  releasePrisoner,
  releaseCost,
  payroll,
  available,
  hire,
  offers,
  campaignPlan,
  afterContract,
  bulletin,
} from './campaign'
import { lifeline, rescueLimit } from './lifeline'
import { captureTime, hz } from './sim'
import { Preview } from './view'

export type UI = {
  message?: number
  sector: number
  selectSector: (map: number) => void
  quartermaster?: number
  facilities: boolean
  depot: () => void
  network?: number
  armory: (id?: number, network?: number) => void
  c: Company
  go: (page: Page, network?: number) => void
  change: (fn: (draft: Company) => void) => void
  reminder?: import('./outlook').Recall
  watchOutlook: (r: Report, id: number, e: import('./outlook').Recall) => void
  watchLesson: (r: Report, id: number, e: import('./drills').Lesson) => void
  student?: { id: number; drill?: import('./drills').Drill }
  train: (id: number, drill?: import('./drills').Drill) => void
  radio: () => void
  civil: () => void
  rest: () => void
  barracks: (id?: number) => void
  offDuty: (a?: number, b?: number) => void
  profile: (
    id: number,
    tab?: 'Debrief' | 'Relationships' | 'Development' | 'Outlook',
    withId?: number,
  ) => void
  brief: (m: Mission) => void
  read: (i: number) => void
  report: (r: Report) => void
}
export const risk = ['Low', 'Moderate', 'High']
export function Avatar({ s }: { s: Portrait }) {
  return (
    <span
      className="avatar"
      style={{
        backgroundPosition: portraitPosition(s),
      }}
    />
  )
}
function deployable(c: Company, s: Soldier) {
  return ready(s) && !kitProblem(issued(c, s.id))
}
export function Status({ s, missing = false }: { s: Soldier; missing?: boolean }) {
  if (ready(s) && missing)
    return (
      <span className="tag red">
        <i />
        Needs gear
      </span>
    )
  return (
    <span className={'tag ' + (ready(s) ? 'green' : 'red')}>
      <i />
      {s.restDay
        ? 'Protected rest'
        : s.days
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
export function Details({ m, source }: { m: Mission; source?: Station }) {
  return (
    <div className="details">
      <Metric title={m.rescue ? 'Full payout' : 'Payout'}>{cash(m.pay)}</Metric>
      <Metric title={m.estimate && m.level && !source ? 'Estimated' : 'Hostiles'}>
        <Users />
        {strengthLabel(m, source)}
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
function SoldierRow({ s, ui, full = false }: { s: Soldier; ui: UI; full?: boolean }) {
  return (
    <button className="row human" onClick={() => ui.profile(s.id)}>
      <Avatar s={s} />
      <div className="name">
        <b>{s.name}</b>
        <small>
          {full ? ranks[ui.c.files[s.id].grade] + ' · ' : ''}
          {role(s, ui.c.leader)}
          {ui.c.files[s.id]?.request && (
            <span className="gold">
              {ui.c.files[s.id].request?.promised ? ' · Promise' : ' · Wants a word'}
            </span>
          )}
        </small>
      </div>
      {full && (
        <>
          <div className="col desktop">
            {s.guns.length ? weapons[s.gun].name : 'Unarmed'} {s.plates && <ShieldCheck size={14} />}
          </div>
          <div className="col desktop">
            {s.ops} ops{' '}
            {s.ops >= ui.c.files[s.id].contract.due && <small className="gold">Pay review</small>}
          </div>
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
      <Status s={s} missing={!deployable(ui.c, s)} />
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
            <strong style={{ color: stations[country].color }}>{stations[country].call}</strong>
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
      {m.task ?? (m.rescue ? 'Rescue' : m.defend ? 'Defense' : 'Capture')} ·{' '}
      {army ? army + ' control' : 'Contested'} · {armies[m.enemy]} patrol
      {m.stage && ' · Day ' + m.stage + '/2'}
    </label>
  )
}
function Register({
  ui,
  list,
  index,
  select,
}: {
  ui: UI
  list: Mission[]
  index: number
  select: (i: number) => void
}) {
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
        <span>Operation</span>
        <span>Risk</span>
        <span>Fee</span>
      </div>
      {list.map((m, j) => (
        <button
          className={'offer columns' + (j === index ? ' cursor' : '')}
          key={m.name}
          onMouseEnter={(e) => {
            if (document.activeElement?.matches('.offer')) e.currentTarget.focus({ preventScroll: true })
            else select(j)
          }}
          onFocus={() => select(j)}
          onClick={() => ui.brief(m)}
          aria-label={
            armies[m.client] +
            ', ' +
            m.location +
            ', ' +
            sites[m.map][m.site ?? 0][0] +
            ', ' +
            (m.task ?? 'Capture') +
            ', ' +
            risk[m.level] +
            ' risk, ' +
            cash(m.pay) +
            (m.blackout ? ', blackout' : '') +
            (m.front?.closedThrough ? ', road closed' : '')
          }
        >
          <span>{j === index ? '>' : ''}</span>
          <span className="clientCode" style={{ '--client': stations[m.client].color } as CSSProperties}>
            <Insignia side={m.client} />
            {m.client}
          </span>
          <span>
            {m.location}
            {m.blackout && (
              <b className="cdMark" title="Blackout">
                {' '}
                ⚡
              </b>
            )}
            {m.front?.closedThrough && (
              <b className="cdMark" title="Road clearance available">
                {' '}
                +{cash(clearancePay)}
              </b>
            )}
          </span>
          <span>
            {m.task ?? (m.defend ? 'Defense' : 'Capture')}
            {m.stage ? ' ' + m.stage + '/2' : ''}
          </span>
          <span>{risk[m.level]}</span>
          <span>{cash(m.pay)}</span>
        </button>
      ))}
      <div className="fileEnd">
        <button onClick={() => ui.brief(list[index])}>[Enter] Review</button>
        {!ui.c.lifeline && !ui.c.world.commitment && (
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
  const sector = warning(c)
  const station = onAir(c)
  const radio = broadcasters[station ?? 'Orna']
  const list = offers(c)
  const index = Math.max(
    0,
    list.findIndex((m) => m.map === ui.sector),
  )
  const select = (i: number) => ui.selectSector(list[i].map)
  const map = list[index].map
  const unread = c.inbox.filter((m) => !m.read).length
  const pending = c.inbox.findIndex(active)
  const selected =
    pending >= 0
      ? pending
      : Math.max(
          0,
          c.inbox.findIndex((m) => !m.read),
        )
  return (
    <div className="home">
      <section className="file sitrep">
        <h2>Morning report · 0600Z</h2>
        <div className="summaryText">
          <h1>
            Vardania <span>/</span> Northern district
          </h1>
          <p>{morning(c)}</p>
          <div className="accounts">
            <button onClick={() => go('Finances')}>
              Funds<b>{cash(c.funds)}</b>
            </button>
            <button onClick={() => go('Personnel')}>
              Deployable
              <b>
                {c.team.filter((s) => deployable(c, s)).length} / {c.team.length}
              </b>
            </button>
            <button onClick={() => go('Reports')}>
              Rating<b>{rank(c.rep)} / 5</b>
            </button>
          </div>
        </div>
        <figure>
          <Recon map={map} />
          {sector && (
            <button aria-keyshortcuts="C" className="cdFlag" onClick={ui.civil}>
              [C] Blackout · {sector.location} ↗
            </button>
          )}
          <figcaption>
            <span>
              {places[map]} · {sites[map][list[index].site ?? 0][0]} · Grid {gridRef(map)}
            </span>
            <button
              onClick={() => {
                ui.selectSector(map)
                go('Map')
              }}
            >
              [0] Campaign map &gt;
            </button>
          </figcaption>
        </figure>
      </section>
      <div className="homeGrid">
        <Register ui={ui} index={index} select={select} list={list} />
        <section className="file roster">
          <h2>Duty roster</h2>
          {[...c.team]
            .sort((a, b) => Number(deployable(c, b)) - Number(deployable(c, a)))
            .slice(0, 2)
            .map((s) => (
              <SoldierRow key={s.id} s={s} ui={ui} />
            ))}
          {c.team.length === 0 && <p>No personnel assigned.</p>}
          <div className="fileEnd">
            {strength(c) < bunks(c) && <button onClick={() => go('Recruitment')}>[+] Recruit</button>}
            {(c.team.length >= 2 || !!c.encounters?.length) && (
              <button onClick={() => ui.offDuty()}>
                [O] Off duty{c.encounters?.at(-1)?.day === c.day ? ' •' : ''}
              </button>
            )}
            <button onClick={() => go('Personnel')}>Personnel ({c.team.length}) &gt;</button>
          </div>
        </section>
      </div>
      <div className="wireRow">
        <button className="wire" onClick={() => ui.read(selected)}>
          <b>
            {pending >= 0
              ? 'Action (' + c.inbox.filter(active).length + ')'
              : unread
                ? 'Mail (' + unread + ')'
                : 'Last mail'}
          </b>
          <span>{c.inbox[selected].title}</span>
          <i aria-hidden="true" />
        </button>
        <button className="radioWire" onClick={() => go('Shortwave')}>
          <i aria-hidden="true" />
          {radio.frequency} kHz · {radio.name} <b>{station ? 'Watch logged' : 'Tune [T]'} ↗</b>
        </button>
      </div>
    </div>
  )
}
function FrontNote({ m, plan }: { m: Mission; plan?: Plan }) {
  const f = m.front
  if (!f) return null
  return (
    <div className="frontNote">
      <b>
        {m.enemy} · {f.posture}
      </b>
      <small>
        {f.reason} · Last action {date(f.day)}
      </small>
      {f.closedThrough && (
        <>
          <b className="gold">
            Road blocked through {date(f.closedThrough)} · +{cash(clearancePay)}
          </b>
          <small>
            Win with an active operator in the final zone or a deployed Engineer still in action to
            reopen the road.
          </small>
          {plan && (
            <small>
              Engineers selected ·{' '}
              {plan.team
                .filter((s) => plan.engineers?.includes(s.id))
                .map(last)
                .join(', ') || 'None'}
            </small>
          )}
        </>
      )}
    </div>
  )
}

export function Board({ ui }: { ui: UI }) {
  const archive = ui.c.lifeline
  const rescue = lifeline(ui.c.day, ui.c.seed, ui.c.standing.USA)
  return (
    <div className="flow">
      <Rates standing={ui.c.standing} />
      {ui.c.management.retainer && (
        <p className="red">
          {ui.c.management.retainer.client} retainer until {date(ui.c.management.retainer.until)} ·
          $1,200 penalty for opposing work.
        </p>
      )}
      <small>
        Paid operations · USA {ui.c.management.work.USA} / USSR {ui.c.management.work.USSR} · The top bar
        counts paid work. Standing above sets rates separately.
      </small>
      {!ui.c.world.commitment && (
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
                <label className="gold">CEDAR · U.S. Army · Belov Mill · One-time rescue</label>
                <h2>Operation Lifeline</h2>
                <p>Evacuate two wounded convoy crew. Earn {cash(rescue.pay / 2)} per survivor.</p>
              </div>
              <button className="secondary" onClick={() => ui.brief(rescue)}>
                Review rescue <ArrowRight />
              </button>
            </>
          )}
        </section>
      )}
      <p>
        {ui.c.world.commitment
          ? 'Second deployment due today. Resting breaks the contract.'
          : 'Choose one contract today.'}{' '}
        A win raises your client’s rates by 10% of base pay and cuts the enemy’s by 5%. Failure costs 5%
        with your client. Rates stay within 20% of base pay.
      </p>
      <div className="grid">
        {offers(ui.c).map((m) => (
          <section key={m.name} className="panel job">
            <Telex m={m} />
            <div className="padding flow">
              <div>
                <Location m={m} c={ui.c} />
                <h2>Operation {m.name}</h2>
                <small>{sites[m.map][m.site ?? 0].join(' · ')}</small>
              </div>
              <p>{m.story}</p>
              <ContractTerms c={ui.c} m={m} />
              <FrontNote m={m} />
              <PowerNote ui={ui} m={m} />
              <ReceptionNote ui={ui} m={m} />
              <Details m={m} source={sourceFor(ui.c, m)} />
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
function ContractTerms({ c, m }: { c: Company; m: Mission }) {
  const r = c.world.regions[m.map]
  return (
    <>
      {m.stage && (
        <strong className="gold">
          {m.stage === 1
            ? 'Day 1 of 2 · Win to commit to ' +
              (m.task === 'Convoy escort' ? 'facility protection' : 'convoy escort') +
              ' here tomorrow. Resting then costs 1 standing.'
            : 'Final day · Includes $1,600 completion premium before standing.'}
        </strong>
      )}
      <small>
        Supply {r.supply}% · {r.displaced} displaced · Trust {r.trust}%
        {r.intel && m.level && m.task ? ' · Local guide bypasses one sentry' : ''}
      </small>
    </>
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
export function Planning({
  ui,
  m,
  launch,
}: {
  ui: UI
  m: Mission
  launch: (p: Plan, audio: boolean) => void
}) {
  const [deploying, deploy] = useState(false)
  const [audio, enableAudio] = useState(false)
  const { c } = ui
  const [selected, set] = useState(
    c.team
      .filter((s) => deployable(c, s))
      .sort((a, b) => Number(b.id === c.leader) - Number(a.id === c.leader))
      .map((s) => s.id),
  )
  const [route, setRoute] = useState<Route>('Center'),
    [start, setStart] = useState<Order>('Balanced'),
    [res, setRes] = useState(0),
    [trigger, setTrigger] = useState<ReserveTrigger | ''>('')
  const team = selected.map((id) => c.team.find((s) => s.id === id)!)
  const [deputy, setDeputy] = useState<number | null>(
    team.slice(1).find((s) => c.management.terms[s.id]?.billet)?.id ?? null,
  )
  const choices = team.slice(1, team.length - res)
  const appointed = choices.some((v) => v.id === deputy) ? deputy : null
  const plan = campaignPlan(c, m, team, {
    route,
    start,
    reserve: res,
    reserveTrigger: trigger || undefined,
    deputies: [appointed, null],
  })
  const { conditions } = plan
  const unfit = c.team.find((s) => ready(s) && kitProblem(issued(c, s.id)))
  const size = team.length
  const active = team.slice(0, size - res)
  const routines = active.flatMap((a, i) =>
    active.slice(i + 1).flatMap((b) => {
      const av = a.links?.[b.id]?.plan,
        bv = b.links?.[a.id]?.plan
      if (!av && !bv) return []
      const line =
        av && av.kind === bv?.kind
          ? last(a) + ' & ' + last(b) + ' · ' + av.kind + ' · ' + av.left + ' left'
          : [
              av && last(a) + ' → ' + last(b) + ' · ' + av.kind,
              bv && last(b) + ' → ' + last(a) + ' · ' + bv.kind,
            ]
              .filter(Boolean)
              .join(' / ')
      return [
        <button key={a.id + '-' + b.id} className="briefPair" onClick={() => ui.offDuty(a.id, b.id)}>
          {line} ↗
        </button>,
      ]
    }),
  )
  return (
    <div className="grid planning">
      {deploying && (
        <DeploymentBoard
          plan={plan}
          local={c.world.regions[m.map].intel > 0}
          watch={!!sourceFor(c, m)}
          close={() => deploy(false)}
          start={(order) => launch(order, audio)}
        />
      )}
      <div className="flow">
        <section className="panel">
          <Telex m={m} />
          <div className="padding flow">
            <Location m={m} c={c} />
            <p>{m.story}</p>
            <p className="missionOrder">
              {m.rescue ? (
                <>
                  <b>Stabilize the crew and get both to the green cross within {rescueLimit}s.</b> Each
                  handoff earns {cash(m.pay / 2)}. One rescue keeps standing and reputation unchanged.
                  Sector control is unaffected.
                </>
              ) : plan.operation ? (
                <>
                  <b>{routeRisk(plan.operation)}</b> Work requires an unpinned operator free to act
                  {plan.operation.task === 'Reconnaissance'
                    ? '.'
                    : plan.operation.signal
                      ? '. Clear the first stop.'
                      : ' and a clear zone.'}{' '}
                  The patrol wins after 12s alone.{' '}
                  {orders[plan.operation.task].territorial
                    ? 'Sector control at stake.'
                    : 'Sector control unchanged.'}
                </>
              ) : m.task ? (
                <>
                  <b>{orders[m.task].goal}</b>{' '}
                  {!timedDefense(m.task) && (
                    <>Time limit {duration(m.task)}s. The patrol wins after 12s alone in the zone. </>
                  )}
                  {orders[m.task].territorial ? 'Sector control at stake.' : 'Sector control unchanged.'}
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
            <ContractTerms c={ui.c} m={m} />
            <FrontNote m={m} plan={plan} />
            <PowerNote ui={ui} m={m} />
            <ReceptionNote ui={ui} m={m} />
            {conditions.light !== 'Day' && (
              <small>One illumination flare available · Press L during battle</small>
            )}
            <Details m={m} source={sourceFor(ui.c, m)} />
            <Deadline c={c} />
            {openFreight(c)
              .filter((f) => f.state === 'Booked' && f.client !== m.client)
              .map((f) => (
                <p className="red" key={f.id}>
                  Payment from {m.client} will hold {f.client} shipment {f.id} for review on{' '}
                  {date(f.arrival)}. Check Freight [L].
                </p>
              ))}
            {openFreight(c)
              .filter((f) => f.state === 'Held' && f.roadHold && routes[f.client].gate === m.map)
              .map((f) => (
                <small key={f.id} className={f.client === m.client ? 'gold' : 'red'}>
                  {f.id} ·{' '}
                  {f.client === m.client
                    ? 'Reopen this road to send the shipment back through customs.'
                    : 'Payment from ' +
                      m.client +
                      ' will keep this shipment on hold even if you clear the road.'}
                </small>
              ))}
            {c.management.retainer && m.client !== c.management.retainer.client && (
              <p className="red">
                Deploying breaks the {c.management.retainer.client} retainer. $1,200 will be withheld
                even on withdrawal.
              </p>
            )}
            <small>
              Active detail · {cash(active.reduce((n, s) => n + supplements(c, s, m, true), 0))}{' '}
              allowances on victory, {cash(active.reduce((n, s) => n + supplements(c, s, m, false), 0))}{' '}
              on failure. Reserves earn allowances only if called.
            </small>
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
            {!m.rescue && (
              <small>
                {openingZone(plan) && (
                  <b className="gold">Previous fighting moved the objective to B. </b>
                )}
                {!plan.operation &&
                  m.task === 'Reconnaissance' &&
                  'An unused listening post can move after 45s. '}
                {!m.task && !m.defend && 'A stalemate can shift the objective once. '}
                {sourceFor(c, m)
                  ? reliefSize(m.count) + ' patrol reserves.'
                  : 'Larger patrols can call reserves.'}
                {plan.operation &&
                  reliefSize(m.count) > 0 &&
                  !m.front &&
                  ' Expect a counterattack after A.'}
              </small>
            )}
            <FieldBrief plan={plan} />
            {plan.operation && <RouteBrief operation={plan.operation} />}
            <div className="mapPreview">
              <Preview plan={plan} identified={!!sourceFor(c, m)} />
            </div>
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
          <PanelTitle
            title="Deployment"
            count={size}
            link="Armory"
            click={() => ui.armory(unfit?.id ?? c.team[0]?.id)}
          />
          {active
            .filter(
              (s) =>
                (s.outlook?.strain ?? 0) >= 35 ||
                s.outlook?.traces.some((t) => t.kind === 'Under fire' && t.map === m.map),
            )
            .map((s) => (
              <button
                className="fileLink"
                key={'mind' + s.id}
                onClick={() => ui.profile(s.id, 'Outlook')}
              >
                {last(s)} · Strain {s.outlook!.strain}
                {s.outlook!.traces.some((t) => t.kind === 'Under fire' && t.map === m.map)
                  ? ' · Wary of fire here'
                  : ''}{' '}
                ↗
              </button>
            ))}
          {active.filter(tired).map((a) => (
            <button className="fileLink" key={'sleep' + a.id} onClick={() => ui.barracks(a.id)}>
              {last(a)} · {debt(a)} h sleep debt · Slower response ↗
            </button>
          ))}
          {active.map((a) => {
            const mentor =
              a.course?.mentor == null ? undefined : active.find((v) => v.id === a.course?.mentor)
            if (!mentor && !a.prepared?.length && !a.setback) return null
            return (
              <small className="briefDrill" key={a.id}>
                {last(a)} ·{' '}
                {[
                  a.prepared?.map((item) => item.drill).join(' / '),
                  a.setback && 'Setback · ' + a.setback.drill,
                  mentor && 'Student of ' + last(mentor) + ' · ' + a.course!.drill,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            )
          })}
          {!!routines.length && <div className="briefLinks">{routines}</div>}
          {c.team.map((v) => {
            const r = c.files[v.id]?.request
            if (!r?.promised) return null
            return (
              <p className="promiseBrief" key={v.id}>
                {last(v)} · Due {date(r.deadline)} · {r.terms}
              </p>
            )
          })}
          {c.team.map((s) => {
            const items = issued(c, s.id)
            const problem = kitProblem(items)
            const i = selected.indexOf(s.id)
            return (
              <button
                className={'row ' + (i < 0 ? 'unselected' : '')}
                key={s.id}
                disabled={!ready(s) || !!problem}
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
                    {(s.medic || s.demolition || !problem) && soldierRole(s) + ' · '}
                    {problem ? (
                      <span className="red">{problem} · Armory [6]</span>
                    ) : (
                      weapons[s.gun].name + ' · ' + roundCount(items) + ' rd'
                    )}{' '}
                    · {Math.round(s.fitness)}% fit
                    {s.habit && <span title={'Active field habit'}> · {s.habit}</span>}
                    {s.partner != null && (
                      <span
                        className={
                          selected.includes(s.partner) && selected.indexOf(s.partner) < size - res
                            ? 'green'
                            : 'gold'
                        }
                      >
                        {' '}
                        · Partner{' '}
                        {c.team
                          .find((v) => v.id === s.partner)
                          ?.name.split(' ')
                          .at(-1) ?? 'away'}
                      </span>
                    )}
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
                  <label htmlFor="reserves">Reserves</label>
                  <select id="reserves" value={res} onChange={(e) => setRes(+e.target.value)}>
                    {Array.from({ length: size }, (_, i) => (
                      <option value={i} key={i}>
                        {i} held back
                      </option>
                    ))}
                  </select>
                </div>
                {res > 0 && !m.rescue && (
                  <>
                    <div className="field">
                      <label htmlFor="reserveCall">Call reserves</label>
                      <select
                        id="reserveCall"
                        value={trigger}
                        onChange={(e) => setTrigger(e.target.value as ReserveTrigger | '')}
                      >
                        <option value="">Manual</option>
                        <option value="Contact">Leader sees enemy</option>
                        <option value="Casualty">Known casualty</option>
                        <option value="Zone threatened">Enemy starts capture</option>
                      </select>
                    </div>
                    {trigger && (
                      <small className={plan.team[0].equipment?.radio ? '' : 'gold'}>
                        {plan.team[0].equipment?.radio
                          ? 'The acting leader calls by radio. Command delay applies.'
                          : 'Leader has no radio. Issue one in the Armory or call manually.'}
                      </small>
                    )}
                  </>
                )}
              </>
            )}
            <p>
              {size
                ? 'A ready deputy takes command faster if the leader falls. Reserves enter on request or when the field team falls.'
                : unfit
                  ? 'Issue a functioning weapon and loaded magazine before deployment.'
                  : 'Select a fit operator. Rest the company or recruit if nobody is available.'}
            </p>
            <small>
              Place each operator on the field before combat. Auto-fill follows the chosen approach.
            </small>
            <div className="deployRow">
              <button className="primary" disabled={!size} onClick={() => deploy(true)}>
                Deploy squad <ArrowRight />
              </button>
              <button
                className="secondary"
                aria-pressed={audio}
                title="Battle sound and squad radio for this deployment"
                onClick={() => enableAudio(!audio)}
              >
                {audio ? <Volume2 size={16} /> : <VolumeX size={16} />} Sound {audio ? 'on' : 'off'}
              </button>
            </div>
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
          {strength(c)} / {bunks(c)}
        </Metric>
        <Metric title="Ready">{c.team.filter((s) => deployable(c, s)).length}</Metric>
        <Metric title="Daily cost">{cash(payroll(c))}</Metric>
        {c.team.length > 0 && (
          <button className="secondary" onClick={() => ui.profile(priority(c).id, 'Outlook')}>
            [W] Outlook
          </button>
        )}
        <button
          className="secondary"
          onClick={() => ui.offDuty()}
          disabled={c.team.length < 2 && !c.encounters?.length}
        >
          [O] Off duty
        </button>
        <button className="primary" disabled={bankrupt(c)} onClick={() => ui.go('Recruitment')}>
          <UserPlus />
          Recruit
        </button>
      </div>
      {!!(c.captives?.length || c.prisoners?.length) && (
        <section className="panel">
          <PanelTitle title="Prisoners of war" />
          {c.captives?.map(({ soldier: s, by, returnDay, operation }) => {
            const match = c.prisoners?.find((v) => v.army === by)
            return (
              <div key={s.id} className="row">
                <Avatar s={s} />
                <div className="name">
                  <button onClick={() => ui.profile(s.id)}>{s.name} ›</button>
                  <small>
                    {operation && 'Operation ' + operation + ' · '}Held by the {armies[by]} · Returns{' '}
                    {date(returnDay)}
                  </small>
                </div>
                <span className="spacer" />
                {match && !bankrupt(c) && (
                  <button
                    className="primary"
                    onClick={() => ui.change((d) => secureReturn(d, s.id, match.id))}
                  >
                    Exchange for {match.name}
                  </button>
                )}
                <button
                  className="secondary"
                  disabled={bankrupt(c) || c.funds < releaseCost}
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
                {p.operation && (
                  <small>
                    Operation {p.operation}
                    {p.guard && ' · Guarded by ' + p.guard}
                  </small>
                )}
                <small>In our custody · Automatic release {date(p.since + 7)}</small>
              </div>
              <span className="spacer" />
              <button
                className="secondary"
                disabled={bankrupt(c)}
                onClick={() => ui.change((d) => releasePrisoner(d, p.id))}
              >
                Release prisoner
              </button>
            </div>
          ))}
        </section>
      )}
      <section className="panel">
        {c.encounters?.length ? (
          <button className="row archiveName" onClick={() => ui.offDuty()}>
            <b>Off duty · {date(c.encounters.at(-1)!.day)}</b>
            <span>{c.encounters.at(-1)!.title} ↗</span>
          </button>
        ) : null}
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
            <button key={s.id} className="row archiveName" onClick={() => ui.profile(s.id)}>
              <Avatar s={s} />
              <div className="name">
                <b>{s.name}</b>
                <small>{s.injury}</small>
              </div>
              <span className="spacer" />
              <small>{s.ops} operations</small>
              <ChevronRight size={16} />
            </button>
          ))}
        </section>
      )}
      {!!c.fallen.length && (
        <section className="panel">
          <PanelTitle title="In memoriam" />
          {c.fallen.map((s) => (
            <button key={s.id} className="row archiveName" onClick={() => ui.profile(s.id)}>
              <Avatar s={s} />
              {s.name}
              <span className="spacer" />
              <small>{s.ops} operations</small>
              <ChevronRight size={16} />
            </button>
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
          <span>{labelOf(a)}</span>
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
      <Agencies ui={ui} />
      <div className="grid">
        {c.pool.map((s) => {
          const locked = !available(c).includes(s)
          const reason = suspended(c.files[s.id], c.day)
            ? 'Talks suspended'
            : locked
              ? 'Requires rank 2'
              : c.funds < s.fee
                ? 'Insufficient funds'
                : strength(c) >= bunks(c)
                  ? 'No bunk · HQ'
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
              <button className="secondary wide" onClick={() => ui.profile(s.id)}>
                Personnel file · Discuss terms
              </button>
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
export function Focus({ s, ui }: { s: Soldier; ui: UI }) {
  const file = ui.c.files[s.id]
  const occupied = s.course || teaching(ui.c, s)
  const capped = rating(s, s.focus) >= trainingLimit(file, s.focus)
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
          aria-label={'Training focus for ' + s.name}
          value={s.focus}
          onChange={(e) =>
            ui.change((d) =>
              changeFocus(
                d.team.find((v) => v.id === s.id)!,
                d.files[s.id],
                e.target.value as Attribute,
              ),
            )
          }
        >
          {Object.entries(disciplines).map(([group, list]) => (
            <optgroup label={group} key={group}>
              {list.map((a) => (
                <option key={a} value={a} disabled={rating(s, a) >= trainingLimit(file, a)}>
                  {labelOf(a)} · {rating(s, a)}/20
                  {trainingLimit(file, a) < 20 ? ' · Limit ' + trainingLimit(file, a) : ''}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <button
        className={s.training ? 'secondary' : 'primary'}
        disabled={!s.training && (capped || !!occupied)}
        onClick={() => update((t) => (t.training = !t.training))}
      >
        {s.training
          ? 'Stop training'
          : occupied
            ? 'Busy in field school'
            : capped
              ? 'At limit · Choose another skill'
              : 'Start training · $40/day'}
      </button>
    </div>
  )
}
export function Training({ ui }: { ui: UI }) {
  const [attributes, toggle] = useState(false)
  const nav = (
    <>
      <Rota ui={ui} />
      <SchoolNav ui={ui} attributes={attributes} toggle={toggle} />
    </>
  )
  if (!attributes)
    return (
      <>
        {nav}
        <FieldSchool ui={ui} />
      </>
    )
  return (
    <div className="flow">
      {nav}
      <p>
        Base progress is 50 points for a win, 30 for other deployments and 25 per healthy training day at
        base. Age, aptitude and specialty affect learning. Each skill keeps its own progress. Training
        slows recovery. Only attended sessions are charged. Set active days in the weekly schedule.
      </p>
      <div className="grid">
        {ui.c.team.map((s) => (
          <section className="panel" key={s.id}>
            <Focus s={s} ui={ui} />
            <button
              className="secondary wide"
              onClick={() => {
                toggle(false)
                ui.train(s.id)
              }}
            >
              Open field school ↗
            </button>
          </section>
        ))}
      </div>
      {!ui.c.team.length && <p>Recruit operators to start training.</p>}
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
      <FinanceDesk ui={ui} />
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
export function Debrief({
  ui,
  r,
  replay,
  watch,
  initial,
}: PlotControls & { ui: UI; r: Report; replay: (e?: import('./sim').Event) => void }) {
  const m = r.record.plan.mission
  const follow =
    !m.rescue && r.field
      ? offers(ui.c).find((v) => v.map === m.map && v.front?.day === r.day)
      : undefined
  const talks = ui.c.team.filter((s) => {
    const f = ui.c.files[s.id]
    return ui.c.funds >= 0 && f.tours.at(-1)?.day === r.day && canReview(s, f)
  })
  return (
    <div className="flow">
      <section className="panel hero debrief">
        <Telex m={m} filing />
        <FieldPlot record={r.record} tape={r.fieldTape} watch={watch} initial={initial}>
          <div className="heroInfo">
            <label className="eyebrow">
              {date(r.day)} · Operation {m.name} · {clock(r.record.tick / hz)} in action
            </label>
            <h1>{r.outcome}</h1>
            <div className="location">
              {r.reason} {bulletin(m, r.outcome)}
              {m.patrol && (
                <div className="patrolDebrief">
                  {r.source ? r.source + ' watch' : 'Unconfirmed at departure'} ·{' '}
                  {fieldNote(m, r.record.rules ?? '0.6.5')}
                </div>
              )}
              {r.impact && (
                <p>
                  <b>District report</b> · {r.impact}
                </p>
              )}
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
              <button
                className="secondary"
                onClick={() => {
                  ui.selectSector(m.map)
                  ui.go('Map')
                }}
              >
                Sector map
              </button>
              {(ui.c.team.length >= 2 || !!ui.c.encounters?.length) && (
                <button className="secondary" onClick={() => ui.offDuty()}>
                  Off duty
                </button>
              )}
              <button className="secondary" onClick={() => replay()}>
                <Play size={14} />
                Replay
              </button>
            </div>
          </div>
        </FieldPlot>
      </section>
      {(r.aftermath || follow || r.field?.forces.some((f) => f.prisoners)) && (
        <section className="panel sectorReturn">
          <div>
            <label>
              {m.location}
              {m.site != null && ' · ' + sites[m.map][m.site][0]} · Field return
            </label>
            {r.aftermath && <p>{roadReport(r.aftermath)}</p>}
            {follow && (
              <small>
                Today · {follow.enemy} {follow.front!.posture.toLowerCase()} · {follow.front!.reason}
              </small>
            )}
          </div>
          <span className="spacer" />
          {!!r.field?.forces.some((f) => f.prisoners) && (
            <button className="secondary" onClick={() => ui.go('Personnel')}>
              Prisoners ↗
            </button>
          )}
          {r.aftermath && m.map < 2 && (
            <button className="secondary" onClick={() => ui.go('Freight')}>
              Freight ↗
            </button>
          )}
          {follow && (
            <button className="secondary" onClick={() => ui.brief(follow)}>
              Review return contract ↗
            </button>
          )}
        </section>
      )}
      <FieldReview report={r.field} review={replay} />
      {r.supplies && (
        <section className="panel">
          <PanelTitle title="Quartermaster return" link="Open armory" click={() => ui.go('Armory')} />
          <div className="padding flow">
            <b>
              {r.supplies.spent} rounds expended · {r.supplies.used} dressings used
              {r.supplies.chargesUsed ? ' · ' + r.supplies.chargesUsed + ' charges used' : ''}
            </b>
            {!!r.supplies.recovered.length && <p>Recovered · {r.supplies.recovered.join(' / ')}</p>}
            {!!r.supplies.lost.length && <p className="red">Lost · {r.supplies.lost.join(' / ')}</p>}
            {!!r.supplies.service.length && <p>Service advised · {r.supplies.service.join(' / ')}</p>}
          </div>
        </section>
      )}
      {r.crew && (
        <section className="panel">
          <PanelTitle title={m.task ? 'Aircrew' : 'Convoy crew'} />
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
      {(r.record.rules === '0.9.5' ||
        r.record.rules === '0.9.6' ||
        r.record.rules === '0.9.7' ||
        r.record.rules === '0.9.8' ||
        r.record.rules === '0.9.9' ||
        warfareRules(r.record.rules)) && (
        <section className="panel talkQueue">
          <label>Combat strain</label>
          {r.day === ui.c.day - 1 &&
            ui.c.team.length > 0 &&
            (r.record.rules === '0.9.6' ||
              r.record.rules === '0.9.7' ||
              r.record.rules === '0.9.8' ||
              r.record.rules === '0.9.9' ||
              warfareRules(r.record.rules)) && (
              <button className="secondary" onClick={() => ui.barracks()}>
                [B] Barracks · {ui.c.team.filter(tired).length} tired
              </button>
            )}
          {r.results.map((v) => {
            const study = ui.c.files[v.id]?.tours.find((t) => t.day === r.day)?.reflection
            return (
              study && (
                <button className="secondary" key={v.id} onClick={() => ui.profile(v.id, 'Outlook')}>
                  {v.name} · {study.before} → {study.after} ↗
                </button>
              )
            )
          })}
        </section>
      )}
      {!!talks.length && (
        <section className="panel talkQueue">
          <label>After-action talks</label>
          {talks.map((s) => (
            <button className="secondary" key={s.id} onClick={() => ui.profile(s.id, 'Debrief')}>
              Debrief {last(s)} ↗
            </button>
          ))}
        </section>
      )}
      <label>Updated contract rates</label>
      <Rates standing={r.standing} />
      <section className="panel">
        <PanelTitle title="Operator performance" />
        {r.results.map((s) => (
          <button className="row result archiveName" key={s.id} onClick={() => ui.profile(s.id)}>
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
            <ChevronRight size={16} />
          </button>
        ))}
      </section>
      <p>
        Rating out of 10 reflects hits, suppression, field care, time securing the objective and
        survival.{' '}
        {r.supplies
          ? 'Field costs include net treatment, allowances and any retainer penalty. Replenish supplies in the Armory.'
          : 'Field costs include net treatment, allowances, any retainer penalty and ammunition.'}{' '}
        Daily pay is recorded separately in Finances.
      </p>
    </div>
  )
}
