import { stagePay } from './routeBattle'
import { stanceNote } from './stance'
import { DeadlineNotice, Muster, Deserters, MusterFlag } from './muster'
import { CampaignGoal, Epilogue, WarBoard, WarReturn, Stakes } from './warBoard'
import { reputationGain, territorial } from './war'
import { reasonToIntervene } from './resolve'
import { radioFix } from './deployment'
import { clients, factions, groups } from './factions'
import { groundNote, siteName } from './sites'
import { bonusText } from './bonus'
import { twists } from './twists'
import { secondDayPay } from './world'
import { PreparationPanel } from './preparation'
import { circleBrief, routeRisk } from './missionRoute'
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
import { stations } from './liaison'
import { forecast } from './environment'
import { morning } from './broadcast'
import { Recon } from './recon'
import { Insignia, Telex } from './liaisonTelex'
import { opening, orders, summary, timedDefense } from './operations'
import { issued, kitProblem, roundCount } from './logistics'
import { tired, debt } from './nights'
import { priority } from './outlookFile'
import { FieldSchool, SchoolNav } from './fieldSchool'
import { teaching } from './school'
import { canReview } from './debrief'
import { last } from './model'
import { ReceptionNote } from './receiver'
import {
  fieldNote,
  onAir,
  sourceFor,
  stations as broadcasters,
  strengthLabel,
  turning,
  type Station,
} from './shortwave'
import { changeFocus, eliteRequirement, ranks, suspended, trainingLimit } from './career'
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
  type Preparation,
  type Route,
  attributes,
  ready,
  cash,
  date,
  role,
  soldierRole,
  type Standing,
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
import { lifeline, recoveryLimit } from './lifeline'
import { captureTime, extendedCaptureTime, hz } from './sim'
import { Preview } from './view'

export type UI = {
  message?: number
  sector: number
  selectSector: (map: number) => void
  quartermaster?: number
  facilities: boolean
  depot: () => void
  network?: number
  factionGear?: Mission['client']
  gear: (side: Mission['client']) => void
  armory: (id?: number, network?: number) => void
  c: Company
  go: (page: Page, network?: number) => void
  change: (fn: (draft: Company) => void) => void
  reminder?: import('./outlook').Recall
  watchOutlook: (r: Report, id: number, e: import('./outlook').Recall, journal?: boolean) => void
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
    tab?: 'Debrief' | 'Relationships' | 'Development' | 'Outlook' | 'Journal',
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
      {s.strike != null
        ? 'Refusing duty'
        : s.stoodDown
          ? 'Stood down · ' + s.stoodDown + 'd'
          : s.restDay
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
          {ui.c.files[s.id].elite && <span className="gold"> · ★ Elite {ui.c.files[s.id].elite}</span>}
          {!ui.c.files[s.id].elite && !eliteRequirement(s, ui.c.files[s.id]) && (
            <span className="gold"> · Elite ready</span>
          )}
          {ui.c.files[s.id]?.request && (
            <span className="gold">
              {ui.c.files[s.id].request?.promised ? ' · Promise' : ' · Wants a word'}
            </span>
          )}
        </small>
        {!full && !ui.c.files[s.id].elite && (
          <small className="careerStep">
            {s.ops === 0
              ? 'First deployment · Field letter'
              : s.ops < 3
                ? s.ops + '/3 ops · ' + ui.c.files[s.id].track + ' assessment'
                : eliteRequirement(s, ui.c.files[s.id])}
          </small>
        )}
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
      {factions.map((country) => {
        const pct = rate(standing[country])
        return (
          <div key={country}>
            <span>{country}</span>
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
function assignment(m: Mission) {
  return m.task ?? (m.rescue ? 'Rescue' : m.defend ? 'Defense' : 'Capture')
}
function Location({ c, m }: { c: Company; m: Mission }) {
  const army = c.control[m.map]
  return (
    <label className="gold">
      {assignment(m)} · {army ? army + ' control' : 'Contested'} · {groups[m.enemy].label}
      {m.stage && ' · Day ' + m.stage + '/2'}
      {m.resistance && (
        <small className="red">
          {' '}
          · {m.resistance >= 0.3 ? 'Reinforced patrol' : 'Heightened resistance'}
        </small>
      )}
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
      <h2>Contracts</h2>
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
            clients[m.client] +
            ', ' +
            m.location +
            ', ' +
            siteName(m) +
            ', ' +
            assignment(m) +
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
            {assignment(m)}
            {m.stage ? ' ' + m.stage + '/2' : ''}
          </span>
          <span>{risk[m.level]}</span>
          <span>{cash(m.pay)}</span>
        </button>
      ))}
      <div className="fileEnd">
        <button onClick={() => ui.brief(list[index])}>[Enter] Review</button>
        {!ui.c.lifeline && (
          <button
            className="gold"
            onClick={() =>
              ui.brief(lifeline(ui.c.day, ui.c.seed, ui.c.standing.USA, ui.c.management.influence))
            }
          >
            + Lifeline
          </button>
        )}
      </div>
    </section>
  )
}

export function Overview({ ui }: { ui: UI }) {
  const { c, go } = ui
  const sector = warning(c)
  const station = onAir(c)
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
        <h2>Morning report</h2>
        <div className="summaryText">
          <CampaignGoal ui={ui} />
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
              Rank<b>{rank(c.rep)} / 5</b>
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
              {places[map]} · {siteName(list[index])}
            </span>
            <button
              onClick={() => {
                ui.selectSector(map)
                go('Map')
              }}
            >
              [0] Map ↗
            </button>
          </figcaption>
        </figure>
      </section>
      <div className="homeGrid">
        <Register ui={ui} index={index} select={select} list={list} />
        <section className="file roster">
          <h2>{c.challenges?.length ? <MusterFlag ui={ui} /> : 'On duty'}</h2>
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
            {c.team.length > 2 && <button onClick={() => go('Personnel')}>All {c.team.length} ↗</button>}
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
          <b>[T] Shortwave</b> {station && broadcasters[station].name} ↗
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
            To reopen, win with an active operator in the final zone or an active Engineer deployed.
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
  const { c } = ui
  const archive = c.lifeline
  const rescue = lifeline(c.day, c.seed, c.standing.USA, c.management.influence)
  const watch = onAir(c)
  const retainer = c.management.retainer
  return (
    <div className="flow contractBoard">
      <WarBoard ui={ui} />
      <div className="contractTools">
        <Rates standing={c.standing} />
        <button className="secondary" onClick={() => ui.go('Shortwave')}>
          [T] Shortwave{watch && ' · ' + watch} ↗
        </button>
      </div>
      {retainer && (
        <p className="red">
          {retainer.client} retainer until {date(retainer.until)} · $1,200 penalty for opposing work
        </p>
      )}
      {c.world.commitment && (
        <p className="red">
          {c.world.commitment.name}, day two, is due today. Resting or taking other work breaks the
          agreement and costs 1 {c.world.commitment.client} standing.
        </p>
      )}
      <table className="contractList">
        <caption>Today’s contracts</caption>
        <thead>
          <tr>
            <th>Client</th>
            <th>Operation</th>
            <th>Location</th>
            <th>Conditions</th>
            <th>Hostiles</th>
            <th>Risk</th>
            <th>Payout</th>
            <th aria-label="Briefing" />
          </tr>
        </thead>
        <tbody>
          {offers(c).map((m) => {
            const sky = forecast(m)
            const source = sourceFor(c, m)
            return (
              <tr key={m.seed}>
                <td>
                  <span className="contractClient" style={{ color: stations[m.client].color }}>
                    <Insignia side={m.client} /> {m.client}
                  </span>
                </td>
                <td>
                  <button onClick={() => ui.brief(m)} aria-label={'Review contract · ' + m.name}>
                    {m.name}
                  </button>
                  <small>
                    {assignment(m)}
                    {territorial(m) && ' · Territory'}
                    {m.stage && ' · Day ' + m.stage + '/2'}
                  </small>
                  <small className="jobLine">
                    {summary(m)}
                    {m.next && (
                      <>
                        {' '}
                        <i>Leads to {m.next.toLowerCase()}.</i>
                      </>
                    )}
                  </small>
                </td>
                <td>
                  {m.location}
                  <small>{siteName(m)}</small>
                </td>
                <td>
                  {sky.light} · {sky.weather}
                  {turning(m, sky) && <small>Changing</small>}
                  {m.twist && <small className="extra">{m.twist}</small>}
                  {m.blackout && <small className="gold">Blackout {clock(m.blackout.cut)}</small>}
                  {m.front?.closedThrough && (
                    <small className="gold">Road blocked · +{cash(clearancePay)}</small>
                  )}
                  {m.front && !m.front.closedThrough && <small>{m.front.posture}</small>}
                </td>
                <td>
                  {strengthLabel(m, source)} · {m.enemy}
                  {m.resistance && (
                    <small className="red">
                      {m.resistance >= 0.3 ? 'Reinforced' : 'Heightened resistance'}
                    </small>
                  )}
                  {source && <small>{source} watch</small>}
                </td>
                <td className={'level' + m.level}>{risk[m.level]}</td>
                <td>
                  {cash(m.pay)}
                  <small>+{reputationGain(m)} rep</small>
                  {m.bonus && (
                    <small className="extra" title={bonusText(m.bonus)}>
                      {m.bonus.kind} +{cash(m.bonus.pay)}
                    </small>
                  )}
                </td>
                <td>
                  <ChevronRight aria-hidden="true" size={18} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <section className="panel rescueOffer">
        <HeartPulse size={24} />
        <h2>Operation Lifeline</h2>
        <span>
          Belov Mill ·{' '}
          {archive
            ? date(archive.day) + ' · ' + archive.outcome + ' · ' + cash(archive.income)
            : 'One-time rescue · ' + cash(rescue.pay / 2) + ' per survivor'}
        </span>
        {archive ? (
          <button className="secondary" onClick={() => ui.report(archive)}>
            Rescue report <ArrowRight />
          </button>
        ) : (
          <button className="secondary" onClick={() => ui.brief(rescue)}>
            Review rescue <ArrowRight />
          </button>
        )}
      </section>
    </div>
  )
}
// Orders signed before 0.40.0 had only two possible second days.
const secondTask = (m: Mission) => (m.task === 'Convoy escort' ? 'Facility protection' : 'Convoy escort')
// The last thing to check before giving away an agreed day.
function BrokenAgreement({ c, m }: { c: Company; m: Mission }) {
  const job = c.world.commitment
  if (!job || m.stage === 2) return null
  return (
    <p className="red">
      {job.name} is due today. Deploying here breaks that agreement and costs 1 {job.client} standing.
    </p>
  )
}
function ContractTerms({ m }: { m: Mission }) {
  return (
    <strong className="gold">
      {m.stage === 1
        ? 'A win leads to ' +
          (m.next ?? secondTask(m)).toLowerCase() +
          ' here tomorrow, at +' +
          cash(secondDayPay) +
          '. Skipping it costs 1 standing.'
        : 'Second day. The fee includes ' + cash(secondDayPay) + ' for finishing the agreement.'}
    </strong>
  )
}
export const modes = ['Balanced', 'Advance', 'Hold'] as const
export const explanation: Record<Order, string> = {
  Balanced: 'Move toward the objective, stopping to engage.',
  Advance: 'Push through fire at reduced accuracy.',
  Hold: 'Hold position and engage visible targets.',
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
  const team = selected
    .map((id) => c.team.find((s) => s.id === id)!)
    .filter((s) => s && deployable(c, s))
  const [deputy, setDeputy] = useState<number | null>(
    team.slice(1).find((s) => c.management.terms[s.id]?.billet)?.id ?? null,
  )
  const choices = team.slice(1, team.length - res)
  const appointed = choices.some((v) => v.id === deputy) ? deputy : null
  const [preparations, prepare] = useState<Record<number, Preparation>>({})
  const plan = campaignPlan(c, m, team, {
    preparations,
    route,
    start,
    reserve: res,
    reserveTrigger: trigger || undefined,
    deputies: [appointed, null],
  })
  const { conditions } = plan
  const source = sourceFor(c, m)
  const unfit = c.team.find((s) => ready(s) && kitProblem(issued(c, s.id)))
  const size = team.length
  const active = team.slice(0, size - res)
  const winPay = active.reduce((n, s) => n + supplements(c, s, m, true), 0)
  const lossPay = active.reduce((n, s) => n + supplements(c, s, m, false), 0)
  const region = c.world.regions[m.map]
  const leader = active[0]
  const feuds = plan.team.flatMap((a, i) =>
    plan.team
      .slice(i + 1)
      .filter((b) => a.ties?.peers[b.id]?.feud)
      .map((b) => ({
        a,
        b,
        friends: plan.team
          .slice(0, active.length)
          .filter((w) => w !== a && w !== b && reasonToIntervene(w.ties, a.id, b.id))
          .map(last),
      })),
  )
  const dissent = leader
    ? plan.team.slice(1, active.length).filter((s) => (s.ties?.peers[leader.id]?.heat ?? 0) >= 25)
    : []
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
          finder={c.management.directionFinder}
          watch={!!source}
          close={() => deploy(false)}
          history={groundNote(c, m)}
          start={(order) => launch(order, audio)}
        />
      )}
      <div className="flow">
        <section className="panel">
          <Telex m={m} company={c.companyName} />
          <div className="padding flow">
            <Location m={m} c={c} />
            {!m.finale && <p className="missionStory">{opening(m.story)}</p>}
            <p className="missionOrder">
              {m.rescue ? (
                <>
                  <b>
                    Stabilize both casualties and bring them to the green cross in {recoveryLimit(plan)}
                    s.
                  </b>{' '}
                  {cash(m.pay / 2)} per survivor. One rescue preserves standing and reputation.
                </>
              ) : plan.operation ? (
                <>
                  <b>{routeRisk(plan.operation, m.finale)}</b>{' '}
                  {plan.operation.task === 'Reconnaissance'
                    ? 'Use an unpinned operator.'
                    : plan.operation.signal
                      ? 'Clear the first stop. Use an unpinned operator.'
                      : 'Clear each stop with an unpinned operator.'}{' '}
                  {circleBrief(plan)} {stagePay(plan)}
                </>
              ) : m.task ? (
                <>
                  <b>{orders[m.task].goal}</b>{' '}
                  {!timedDefense(m.task) && <>No time limit · Enemy wins after 12s alone.</>}
                </>
              ) : m.defend ? (
                <b>
                  Hold the western circle for 60s or defeat the patrol. They win after {captureTime}s
                  alone.
                </b>
              ) : (
                <b>
                  Hold the middle circle alone for {extendedCaptureTime}s or defeat the patrol. No time
                  limit.
                </b>
              )}{' '}
              <span className="gold">{stanceNote(plan)}</span>
            </p>
            {m.twist && (
              <p className="twist">
                <b>{m.twist}.</b> {twists[m.twist].note}
              </p>
            )}
            <Details m={m} source={source} />
            <Stakes ui={ui} m={m} plan={plan} />
            <BrokenAgreement c={c} m={m} />
            {c.management.directionFinder && (
              <small className="gold">
                {radioFix(plan, true)
                  ? 'Direction finder active · Additional patrol report'
                  : 'Direction finder idle · Equip two starting operators with radios'}
              </small>
            )}
            {m.stage && <ContractTerms m={m} />}
            <FrontNote m={m} plan={plan} />
            <PowerNote ui={ui} m={m} />
            <ReceptionNote ui={ui} m={m} />
            {conditions.light !== 'Day' && <small>[L] Illumination flare × 1</small>}
            <Deadline c={c} />
            {openFreight(c)
              .filter((f) => f.state === 'Booked' && routes[f.client].opposite === m.client)
              .map((f) => (
                <p className="red" key={f.id}>
                  Payment from {m.client} will hold {f.client} shipment {f.id} for review on{' '}
                  {date(f.arrival)}. Check Freight [L].
                </p>
              ))}
            {openFreight(c)
              .filter((f) => f.state === 'Held' && f.roadHold && routes[f.client].gate === m.map)
              .map((f) => (
                <small key={f.id} className={routes[f.client].opposite === m.client ? 'red' : 'gold'}>
                  {f.id} ·{' '}
                  {routes[f.client].opposite !== m.client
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
            {(winPay > 0 || lossPay > 0) && (
              <small>
                Allowances · {cash(winPay)} on victory · {cash(lossPay)} on failure
                {res > 0 && ' · Reserves paid if called'}
              </small>
            )}
            {openingZone(plan) && <b className="gold">Objective moved to B</b>}
            {plan.operation && reliefSize(m.count) > 0 && !m.front && (
              <small className="gold">Expect a counterattack after A.</small>
            )}
            <details className="fieldNotes">
              <summary>Background &amp; pay</summary>
              <div className="flow">
                {!m.finale && <p>{m.story}</p>}
                <small>
                  Supply {region.supply}% · {region.displaced} displaced · Trust {region.trust}%
                  {m.guided && ' · Local guide bypasses one sentry'}
                </small>
                {(m.task || m.rescue) && (
                  <small>
                    {m.task && orders[m.task].territorial
                      ? 'Sector control at stake.'
                      : 'Sector control unchanged.'}
                  </small>
                )}
                {!!(plan.ruins?.length || plan.sector?.doors.length || plan.sector?.walls.length) && (
                  <small>
                    Previous fighting · Destroyed sections {plan.ruins?.length ?? 0} · Damaged structures{' '}
                    {plan.sector?.walls.length ?? 0} · Open doors {plan.sector?.doors.length ?? 0}
                  </small>
                )}
                {!m.rescue && (
                  <small>
                    {!plan.operation &&
                      m.task === 'Reconnaissance' &&
                      'An unused listening post can move after 45s. '}
                    {!m.task && !m.defend && 'A stalemate can shift the objective once. '}
                    {source
                      ? 'Patrol reserves · ' + reliefSize(m.count)
                      : 'Larger patrols can call reserves.'}
                  </small>
                )}
                <small>
                  {m.adjustment !== 0 && 'Pay adjustment ' + cash(m.adjustment) + ' · '}
                  Rates after victory
                </small>
                <Rates standing={afterContract(c.standing, m, true)} />
              </div>
            </details>
            <div className="briefOrders">
              <div className="field">
                <label>{m.rescue ? 'Approach & pickup' : 'Approach'}</label>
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
              {m.rescue && <p>Medics work faster. [T] Change pickup or triage.</p>}
            </div>
            <FieldBrief plan={plan} history={groundNote(c, m)} />
            <div className="mapPreview">
              <Preview plan={plan} identified={!!source} />
            </div>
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
          {feuds.map(({ a, b, friends }) => (
            <button
              className="fileLink feudWarning"
              key={'feud' + a.id + '-' + b.id}
              onClick={() => ui.offDuty(a.id, b.id)}
            >
              {last(a)} &amp; {last(b)} may fire on each other · Separate or mediate ↗
              {friends.length > 0 && (
                <span className="feudFriends">
                  {' '}
                  {friends.join(', ')} may call out if close enough to see both men.
                </span>
              )}
            </button>
          ))}
          {dissent.map((s) => (
            <button
              className="fileLink"
              key={'dissent' + s.id}
              onClick={() => ui.profile(s.id, 'Journal')}
            >
              {last(s)} may break with {last(leader)} · {s.ties!.peers[leader.id].cause} ↗
            </button>
          ))}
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
            const partner = c.team.find((v) => v.id === s.partner)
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
                    {c.files[s.id].elite && (
                      <span className="gold"> · ★ Elite {c.files[s.id].elite}</span>
                    )}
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
                        · Partner {partner ? last(partner) : 'away'}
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
            {size > 0 && (
              <PreparationPanel team={team} reserve={res} orders={preparations} change={prepare} />
            )}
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
                          ? 'Radio call · Command delay applies.'
                          : 'No leader radio. Issue one or call manually.'}
                      </small>
                    )}
                  </>
                )}
              </>
            )}
            {!size && (
              <p className="gold">
                {unfit
                  ? 'Issue a working weapon and a loaded magazine in the Armory.'
                  : 'Select a fit operator, rest or recruit.'}
              </p>
            )}
            {plan.operation && <RouteBrief operation={plan.operation} />}
            <DeadlineNotice ui={ui} />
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
            {!size && (
              <button className="secondary wide" onClick={() => ui.go('Recruitment')}>
                Recruit operators
              </button>
            )}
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
      <Muster ui={ui} />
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
                    {operation && 'Operation ' + operation + ' · '}Held by {by} · Returns{' '}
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
                  {p.name} · {groups[p.army].label}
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
      <Deserters ui={ui} />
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
      <p>New shortlist · {date(c.day + 4 - ((c.day - 1) % 4))}.</p>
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
          <small>{s.progress}% progress</small>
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
      <p>Training slows recovery. Only attended sessions are charged.</p>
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
      <Epilogue ui={ui} />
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
    !m.rescue && !(m.finale && r.outcome === 'Secured') && r.field
      ? offers(ui.c).find((v) => v.map === m.map && v.front?.day === r.day)
      : undefined
  const tiredCount = r.day === ui.c.day - 1 ? ui.c.team.filter(tired).length : 0
  const supplies = r.supplies
  const used = (n: number | undefined, name: string) => n && n + ' ' + name + (n === 1 ? '' : 's')
  const spent = supplies
    ? [
        used(supplies.spent, 'round'),
        used(supplies.used, 'dressing'),
        used(supplies.chargesUsed, 'charge'),
      ]
        .filter(Boolean)
        .join(' · ')
    : ''
  const talks = ui.c.team.filter((s) => {
    const f = ui.c.files[s.id]
    return ui.c.funds >= 0 && f.tours.at(-1)?.day === r.day && canReview(s, f)
  })
  return (
    <div className="flow">
      {m.finale && r.outcome === 'Secured' && <Epilogue ui={ui} />}
      <WarReturn ui={ui} report={r} />
      <section className="panel hero debrief">
        <Telex m={m} company={ui.c.companyName} filing />
        <FieldPlot record={r.record} tape={r.fieldTape} watch={watch} initial={initial}>
          <div className="heroInfo">
            <label className="eyebrow">
              {date(r.day)} · Operation {m.name} · {clock(r.record.tick / hz)} in action
            </label>
            <h1>{r.outcome}</h1>
            <div className="location">
              {r.reason} {bulletin(m, r.outcome)}
              {m.patrol && (
                <details className="fieldNotes patrolDebrief">
                  <summary>Enemy patrol{r.source && ' · ' + r.source + ' watch'}</summary>
                  {fieldNote(m, r.record.rules ?? '0.6.5')}
                </details>
              )}
              {r.objective && (
                <p className={r.objective.met ? 'green' : ''}>
                  <b>Side goal · {r.objective.kind}</b> ·{' '}
                  {r.objective.met ? 'Met · +' + cash(r.objective.pay) : 'Missed · No extra pay'}
                </p>
              )}
              {r.impact && (
                <p>
                  <b>District report</b> · {r.impact}
                </p>
              )}
            </div>
            <div className="details">
              <Metric
                title={r.share ? 'Payout · ' + Math.round(r.share * 100) + '% of the fee' : 'Payout'}
              >
                {cash(r.income)}
              </Metric>
              {!!r.cost && <Metric title="Field costs">{cash(r.cost)}</Metric>}
              <Metric title="Reputation">
                {r.rep > 0 ? '+' : ''}
                {r.rep}
              </Metric>
            </div>
            <div className="actions">
              <button className="primary" onClick={() => ui.go('Overview')}>
                {m.finale && r.outcome === 'Secured' ? 'Continue in free play' : 'Continue'}{' '}
                <ArrowRight />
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
              {m.site != null && ' · ' + siteName(m)} · Field return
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
      <section className="panel">
        <PanelTitle
          title="Operator performance"
          link={tiredCount ? '[B] Barracks · ' + tiredCount + ' tired' : undefined}
          click={() => ui.barracks()}
        />
        {r.results.map((s) => {
          const talk = talks.find((v) => v.id === s.id)
          const member = ui.c.team.find((v) => v.id === s.id)
          const development =
            member && s.rating && ui.c.day === r.day + 1 && !ui.c.files[s.id].elite
              ? eliteRequirement(member, ui.c.files[s.id]) || 'Designate elite'
              : undefined
          const study = ui.c.files[s.id]?.tours.find((t) => t.day === r.day)?.reflection
          return (
            <div className="row operatorResult" key={s.id}>
              <button className="archiveName result" onClick={() => ui.profile(s.id)}>
                <Avatar s={s} />
                <div className="name">
                  <b>{s.name}</b>
                  {(s.shots > 0 || s.kills > 0) && (
                    <small>
                      {[
                        s.shots > 0 && s.hits + '/' + s.shots + (s.hits === 1 ? ' hit' : ' hits'),
                        s.kills > 0 && s.kills + (s.kills === 1 ? ' kill' : ' kills'),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  )}
                  {s.notes?.map((note, i) => (
                    <small className="gold" key={i}>
                      {note}
                    </small>
                  ))}
                  {s.improvement && <small className="green">+1 {s.improvement}</small>}
                </div>
                <span className="spacer" />
                <small className={s.status === 'Killed' ? 'red' : ''}>{s.status}</small>
                {s.rating > 0 && <b className="gold">{s.rating.toFixed(1)}</b>}
                <ChevronRight size={16} />
              </button>
              {development && (
                <button className="text" onClick={() => ui.profile(s.id, 'Development')}>
                  {development} ↗
                </button>
              )}
              {study && !!(study.before || study.after || study.events.length || study.notes.length) && (
                <button
                  className="text"
                  aria-label={'Outlook for ' + s.name}
                  onClick={() => ui.profile(s.id, 'Outlook')}
                >
                  Outlook ↗
                </button>
              )}
              {talk && (
                <button className="secondary" onClick={() => ui.profile(talk.id, 'Debrief')}>
                  Debrief {last(talk)} ↗
                </button>
              )}
            </div>
          )
        })}
      </section>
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
      {supplies &&
        !!(spent || supplies.lost.length || supplies.recovered.length || supplies.service.length) && (
          <section className="panel">
            <PanelTitle title="Quartermaster return" link="Open armory" click={() => ui.go('Armory')} />
            <div className="padding flow">
              {!!supplies.lost.length && <p className="red">Lost · {supplies.lost.join(' / ')}</p>}
              {!!supplies.service.length && <p>Service advised · {supplies.service.join(' / ')}</p>}
              {!!supplies.recovered.length && <p>Recovered · {supplies.recovered.join(' / ')}</p>}
              {spent && <p>Used · {spent}</p>}
            </div>
          </section>
        )}
      {r.field && (
        <details className="fieldNotes reportNotes">
          <summary>Field analysis &amp; turning points</summary>
          <FieldReview report={r.field} review={replay} />
        </details>
      )}
      <details className="fieldNotes reportTerms">
        <summary>Contract rates &amp; field costs</summary>
        <Rates standing={r.standing} />
        <p>
          Field costs cover treatment, allowances{!supplies && ', ammunition'} and retainer penalties.
          Daily pay is listed in Finances.
        </p>
      </details>
    </div>
  )
}
