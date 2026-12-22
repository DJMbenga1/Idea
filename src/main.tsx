import { CivilDesk } from './civilDesk'
import { Alignment, Deadline, Inbox } from './telex'
import { Headquarters } from './headquarters'
import { active } from './management'
import { fieldLines } from './fieldNet'
import { Receiver } from './fieldReceiver'
import { CampaignMap } from './campaignMap'
import { Barracks } from './barracks'
import { tired } from './nights'
import { priority } from './outlookFile'
import { hz, type Event as BattleEvent } from './sim'
import { useState, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ChevronsRight, ArrowLeft } from 'lucide-react'
import { campaignRules, cash, date, rank, type Mission, type RecordBattle } from './model'
import {
  offers,
  createCompany,
  loadCompany,
  loadPreviousCompany,
  advance,
  key,
  payroll,
  projection,
  bankrupt,
  settle,
  type Report,
  type Company,
  type Page,
} from './campaign'
import {
  type UI,
  Overview,
  Modal,
  Board,
  Planning,
  Personnel,
  Recruit,
  Training,
  Finance,
  Reports,
  Debrief,
} from './ui'
import { Live } from './live'
import './style.css'
import { Playground } from './playground'

import './terminal.css'
import './management.css'
import type { Bookmark, Playback } from './tapes'
import { OffDuty } from './offDuty'
import { timetable } from './school'
import { Dossier } from './dossier'
import { memberById } from './career'
import './dossier.css'
import { Armory } from './armory'
import { Freight } from './freightBoard'
import { Shortwave } from './receiver'
import { openFreight } from './freight'
const pages = {
  Overview,
  Inbox,
  Contracts: Board,
  Personnel,
  Recruitment: Recruit,
  Armory,
  Training,
  Finances: Finance,
  Reports,
  Map: CampaignMap,
  HQ: Headquarters,
  Freight,
  Shortwave,
}
const programs = (Object.keys(pages) as Page[]).filter((p) => p !== 'Freight' && p !== 'Shortwave')
type Dialog =
  | 'radio'
  | 'civil'
  | 'shortwave'
  | 'barracks'
  | 'offDuty'
  | 'manual'
  | 'settings'
  | 'advance'
  | 'reset'
  | 'profile'
// The optional veteran edition opens a simulated squad in its own save slot.
const example = document.getElementById('example-company')?.textContent
const storageKey = example ? key + '.combined.veteran' : key + '.combined'
function initialCompany() {
  return example ? loadCompany(example) : createCompany()
}
function start(): Company {
  try {
    const combined = localStorage.getItem(storageKey)
    if (combined) return loadCompany(combined)
    const previous = localStorage.getItem(example ? key + '.veteran' : key)
    return previous ? loadPreviousCompany(previous) : initialCompany()
  } catch {
    return initialCompany()
  }
}
function App() {
  const [c, setCompany] = useState(start),
    [sector, selectSector] = useState(c.world.commitment?.map ?? 0),
    [saved, setSaved] = useState(true),
    [page, setPage] = useState<Page>('Overview')
  const [modal, show] = useState<Dialog | undefined>(example ? 'profile' : undefined),
    [index, setIndex] = useState(0)
  const [initialTab, showTab] = useState<'Debrief' | 'Relationships' | 'Development' | 'Outlook'>()
  const [reminder, chooseReminder] = useState<UI['reminder']>()
  const [tape, project] = useState<Playback>()
  const [bookmark, mark] = useState<Bookmark>()
  const [message, jump] = useState<number>()
  const [other, showOther] = useState<number>()
  const [pair, choosePair] = useState<number[]>()
  const [facilities, openFacilities] = useState(false)
  const [network, setNetwork] = useState<number>()
  const [quartermaster, selectOperator] = useState<number>()
  const [student, chooseStudent] = useState<UI['student']>()
  const [played, rememberCall] = useState<{ report: Report; index: number }>()
  const [startSound, armSound] = useState(false)
  const [job, brief] = useState<Mission>(),
    [r, report] = useState<Report>(),
    [replay, setReplay] = useState<{
      record: RecordBattle
      moment?: BattleEvent & { field?: true; lesson?: true; outlook?: true; barracks?: boolean }
    }>()
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(c))
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }, [c])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page, job, r, c.day])
  function change(fn: (d: Company) => void) {
    setCompany((old) => {
      const draft = structuredClone(old)
      fn(draft)
      return draft
    })
  }
  function go(p: Page, dealer?: number) {
    if (job && p === 'Shortwave') {
      show('shortwave')
      return
    }
    jump(undefined)
    setNetwork(dealer)
    openFacilities(false)
    setPage(p)
    show(undefined)
    brief(undefined)
    report(undefined)
    window.scrollTo(0, 0)
  }
  const ui: UI = {
    sector,
    selectSector,
    c,
    change,
    go,
    brief,
    report,
    message,
    read: (i) => {
      change((d) => (d.inbox[i].read = true))
      go('Inbox')
      jump(i)
    },
    reminder,
    watchOutlook: (r, id, e) => {
      chooseReminder(e)
      showTab('Outlook')
      setIndex(id)
      const moment = {
        time: e.time,
        subject: id,
        decision: true,
        text: 'Outlook · ' + e.kind,
        tone: 'neutral' as const,
        outlook: true as const,
        barracks: modal === 'barracks',
      }
      setReplay({ record: { ...r.record, tick: Math.round(e.time * hz) }, moment })
      window.scrollTo(0, 0)
    },
    watchLesson: (r, id, e) => {
      chooseStudent({ id, drill: e.drill })
      const moment = {
        time: e.time,
        subject: id,
        decision: true,
        text: e.kind + ' · ' + e.drill,
        tone: 'neutral' as const,
        lesson: true as const,
      }
      setReplay({ record: { ...r.record, tick: Math.round(e.time * hz) }, moment })
      window.scrollTo(0, 0)
    },
    facilities,
    depot: () => {
      go('HQ')
      openFacilities(true)
    },
    quartermaster,
    network,
    armory: (id, n) => {
      selectOperator(id)
      go('Armory')
      setNetwork(n)
    },
    student,
    train: (id, drill) => {
      chooseStudent({ id, drill })
      go('Training')
    },
    radio: () => show('radio'),
    civil: () => show('civil'),
    rest: () => show('advance'),
    barracks: (id) => {
      if (!c.team.length) return
      chooseReminder(undefined)
      setIndex(id ?? -1)
      show('barracks')
    },
    offDuty: (a, b) => {
      if (c.team.length < 2 && !c.encounters?.length) return
      choosePair(a != null && b != null ? [a, b] : undefined)
      show('offDuty')
    },
    profile: (id, tab, withId) => {
      chooseReminder(undefined)
      showOther(withId)
      showTab(tab)
      mark(undefined)
      setIndex(id)
      show('profile')
    },
  }
  const end = bankrupt(c)
  useEffect(() => {
    if (c.battle || replay || tape || modal) return
    const keydown = (e: KeyboardEvent) => {
      if (
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.repeat ||
        (e.target instanceof HTMLElement && e.target.matches('input,select,textarea,[contenteditable]'))
      )
        return
      const key = e.key.toLowerCase()
      if (key === 'escape') {
        brief(undefined)
        report(undefined)
      } else if (key === '0') {
        selectSector(job?.map ?? r?.record.plan.mission.map ?? c.world.commitment?.map ?? sector)
        go('Map')
      } else if (/^[1-9]$/.test(key)) go(programs[Number(key) - 1])
      else if (key === 'h') go('HQ')
      else if (key === '+' && !end) go('Recruitment')
      else if (key === 'w' && c.team.length) ui.profile(priority(c).id, 'Outlook')
      else if (key === 'b') ui.barracks()
      else if (key === 'o') ui.offDuty()
      else if (key === 'c' && !end) ui.civil()
      else if (key === 'l') go('Freight')
      else if (key === 't') go('Shortwave')
      else if (key === 'r' && !end) show('radio')
      else if (key === 'm') show('manual')
      else if (key === 's') show('settings')
      else if (key === 'n' && !end) show('advance')
      else if (key === 'p') location.hash = 'playground'
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [c, replay, tape, modal, end, job, r, sector])
  const record = tape?.record ?? replay?.record ?? c.battle
  if (record)
    return (
      <Live
        record={{ ...record, rules: record.rules ?? '0.6.5' }}
        startSound={startSound}
        replay={!!replay || !!tape}
        tape={tape}
        moment={replay?.moment}
        save={(record) => change((d) => (d.battle = record))}
        finish={(b) => {
          if (tape) {
            mark(tape.marker)
            project(undefined)
            return
          }
          if (replay) {
            setReplay(undefined)
            return
          }
          const next = structuredClone(c)
          settle(next, b)
          setCompany(next)
          go('Reports')
          report(next.reports[0])
        }}
      />
    )
  const Screen = pages[page]
  const s = memberById(c, index),
    cost = payroll(c)
  const close = () => show(undefined)
  function dialog(title: string, children: ReactNode) {
    return (
      <Modal close={close} title={title}>
        {children}
      </Modal>
    )
  }
  return (
    <>
      <div className="body">
        <header className="systemLine">
          <button className="brand" onClick={() => go('Overview')}>
            Blackridge<span> / {example ? 'Veteran' : 'Vardania'} · v0.11.4</span>
          </button>
          <span className="spacer" />
          <Alignment work={c.management.work} open={() => go('Contracts')} />
          <span className="spacer" />
          {!end && (
            <button
              className="tuneIn"
              aria-keyshortcuts="R"
              onClick={ui.radio}
              title="Open field radio · Spoken bulletins with captions"
            >
              <i aria-hidden="true" /> [R] Field radio
            </button>
          )}
          <span className="today">
            {date(c.day)} <span> &nbsp; Day {String(c.day).padStart(3, '0')}</span>
          </span>
        </header>
        <nav className="programs" aria-label="Company">
          {programs.map((p, i) => (
            <button
              key={p}
              aria-keyshortcuts={p === 'HQ' ? 'H' : String((i + 1) % 10)}
              aria-current={(r ? 'Reports' : job ? 'Contracts' : page) === p ? 'page' : undefined}
              onClick={() => go(p)}
            >
              <span>{p === 'HQ' ? 'H' : (i + 1) % 10}</span>
              {p}
              {p === 'Inbox' && c.inbox.some(active) && (
                <em className="dispatchCount">{c.inbox.filter(active).length}</em>
              )}
            </button>
          ))}
        </nav>
        <main>
          {(job || r || (page !== 'Overview' && page !== 'Map') || end) && (
            <div className="heading">
              {(job || r) && (
                <button
                  aria-label="Back"
                  className="icon"
                  onClick={() => {
                    brief(undefined)
                    report(undefined)
                  }}
                >
                  <ArrowLeft />
                </button>
              )}
              <h2>{job ? 'Operation ' + job.name : r ? 'After-action report' : page}</h2>
              <span className="spacer" />
              <small className="tablet">
                {cash(c.funds)} · Rank {rank(c.rep)} · {saved ? 'Saved' : 'Session only'}
              </small>
            </div>
          )}
          {!saved && (
            <p className="red">Storage is unavailable. Keep this tab open to retain progress.</p>
          )}
          {end && !r && page !== 'Personnel' ? (
            <section className="panel padding flow">
              <h2>Company dissolved</h2>
              <p>
                {c.funds < 0
                  ? 'The company ran out of funds.'
                  : 'No personnel remain and the company cannot afford a recruit.'}{' '}
                You secured {c.victories} contracts in {c.day - 1} days.
              </p>
              <button className="primary" onClick={() => show('reset')}>
                {example ? 'Restore veteran campaign' : 'New campaign'}
              </button>
              <button className="secondary" onClick={() => go('Personnel')}>
                Service archive
              </button>
              <Reports ui={ui} />
            </section>
          ) : job ? (
            <Planning
              ui={ui}
              key={
                job.name +
                '-' +
                job.seed +
                '-' +
                c.team
                  .filter((s) => s.restDay)
                  .map((s) => s.id)
                  .join(',')
              }
              m={job.blackout || job.front ? (offers(c).find((m) => m.seed === job.seed) ?? job) : job}
              launch={(plan, audio) => {
                armSound(audio)
                brief(undefined)
                change(
                  (d) =>
                    (d.battle = {
                      rules: campaignRules,
                      plan: structuredClone(plan),
                      tick: 0,
                      commands: [],
                    }),
                )
              }}
            />
          ) : r ? (
            <Debrief
              ui={ui}
              r={r}
              replay={(moment) =>
                setReplay({
                  record: moment
                    ? {
                        ...r.record,
                        tick: Math.max(
                          0,
                          Math.round((moment.time - (moment.cue === 'Reserves' ? 0 : 3)) * hz),
                        ),
                      }
                    : r.record,
                  moment,
                })
              }
              initial={played?.report === r ? played.index : undefined}
              watch={(call, index) => {
                rememberCall({ report: r, index })
                setReplay({
                  record: { ...r.record, tick: Math.max(0, call.tick - 2 * hz) },
                  moment: {
                    field: true,
                    time: call.tick / hz,
                    subject: call.subject,
                    text: fieldLines[call.cue][1],
                    tone: 'neutral',
                  },
                })
              }}
            />
          ) : (
            <Screen key={page === 'Training' ? page : c.day} ui={ui} muted={modal === 'radio'} />
          )}
        </main>
        <footer className="shortcuts">
          <button onClick={() => show('manual')}>
            <kbd>M</kbd>Manual
          </button>
          <button onClick={() => (location.hash = 'playground')}>
            <kbd>P</kbd>Playground
          </button>
          <button onClick={() => show('settings')}>
            <kbd>S</kbd>Settings
          </button>
          <button disabled={!c.team.length} onClick={() => ui.barracks()}>
            <kbd>B</kbd>Barracks{' '}
            {c.team.some(tired) ? ' · ' + c.team.filter(tired).length + ' tired' : ''}
          </button>
          <button aria-keyshortcuts="T" onClick={() => go('Shortwave')}>
            <kbd>T</kbd>Shortwave
          </button>
          <button aria-keyshortcuts="L" onClick={() => go('Freight')}>
            <kbd>L</kbd>Freight{openFreight(c).length ? ' · ' + openFreight(c).length : ''}
          </button>
          <button disabled={end} aria-keyshortcuts="C" onClick={ui.civil}>
            <kbd>C</kbd>Civil defence
          </button>
          <span className="spacer" />
          <button disabled={end} onClick={() => show('advance')}>
            <kbd>N</kbd>Advance day
          </button>
        </footer>
      </div>
      {modal === 'radio' && (
        <Receiver
          ui={ui}
          close={close}
          job={job}
          map={!job && !r && page === 'Map' ? sector : undefined}
        />
      )}
      {modal === 'barracks' && c.team.length > 0 && <Barracks ui={ui} initial={index} close={close} />}
      {modal === 'offDuty' && <OffDuty ui={ui} initial={pair} close={close} />}
      {modal === 'profile' && s && (
        <Dossier
          play={project}
          bookmark={bookmark}
          peer={other}
          initial={initialTab}
          key={s.id}
          ui={ui}
          s={s}
          close={close}
        />
      )}
      {modal === 'civil' &&
        dialog('Civil defence · District exchange', <CivilDesk ui={ui} job={job} close={close} />)}
      {modal === 'shortwave' &&
        job &&
        dialog(
          'Shortwave · Operation ' + job.name,
          <Shortwave
            initial={job.client}
            ui={{
              ...ui,
              brief: (m) => {
                close()
                if (m.seed !== job.seed || m.name !== job.name) brief(m)
              },
            }}
          />,
        )}
      {modal === 'manual' &&
        dialog(
          'Field manual',
          <>
            <h3>Company command · 1986</h3>
            <p>
              The top bar counts paid operations for each side, including a partial Lifeline rescue. More
              work moves the marker toward that client. Standing affects prices independently. Select the
              bar for the contract register.
            </p>
            <p>
              Press 2 for priority cables. Reply before the date shown. Reading or filing a cable does
              not settle a grievance. A day passes on deployment or rest. Close colleagues share the cost
              of a delayed answer.
            </p>
            <p>
              Press H for HQ. Renew service papers, assign allowances, check injuries, hire staff and
              expand the base. Press 5 to commission an agency, 7 for the weekly rota and 8 for the
              budget, insurance and bank.
            </p>
            <h3>Vardania, March 1986</h3>
            <p>
              War broke out when the Soviet Army crossed the Orna. U.S. troops are fighting back.
              Blackridge is an independent private military company. Each army normally offers two jobs,
              including one small patrol. A two-day agreement reserves tomorrow if you win the first
              stage. Refit and deploy again for a completion premium, or rest to break the agreement at a
              cost of one point of standing.
            </p>
            <p>
              A win adds two points of standing with your client and costs one with the enemy. Failure or
              withdrawal costs one with the client. Each point changes that army’s offers by 5%, up to
              20% in either direction. Rest leaves standing unchanged unless you abandon a second stage.
            </p>
            <p>
              Capture, convoy, recovery, village and facility jobs decide control. Victory gives the
              sector to your client. Defeat or withdrawal gives it to the other army. Timeouts leave
              contested ground. Other jobs affect local conditions while leaving the flag in place.
            </p>
            <h3>Field radio · R</h3>
            <p>
              At base, press R or click Field radio to switch on the receiver. Tune with the wheel or
              left and right arrows. Use the up and down arrows to step through the calls on a channel.
              Space replays a call. M mutes the receiver and keeps the transcript. Escape switches it
              off.
            </p>
            <p>
              Preset 1 carries Radio Vardania. Presets 2 and 3 carry CEDAR and VOLNA orders. Review a
              contract directly from its call. Preset 4 connects the district offices. When a source is
              active, you hear its patrol report instead. Opening the radio in a briefing tunes to the
              client. Opening it on the map tunes to the selected sector.
            </p>
            <p>
              On Overview, point to a contract or use the up and down arrows to see the sector’s
              reconnaissance photograph. Photographs are from the opening morning of the war.
            </p>
            <h3>Squad radio and after-action plot</h3>
            <p>
              Switch on Sound beside Deploy squad to hear the opening call. In the live roster, R
              switches between the field log and radio traffic. Orders take time to reach the squad.
              Listen for the leader’s reply. First contact gives range and bearing from the observer.
            </p>
            <p>
              In a new report, select a call along the bottom of the plot. Use the left and right arrows
              to step through calls. Select a name to trace that operator. The red diamond marks the
              first sighting. Play call repeats the message. Watch starts just before the call at half
              speed. Back to results leaves the deployment and its costs unchanged.
            </p>
            <h3>Campaign map · 0</h3>
            <p>
              Click a sector or use the arrow keys. Turn the wheel to zoom. On the Front sheet, crossed
              rectangles mark garrisons and diamonds mark contested ground. Blue arrows show American
              pressure and red arrows show Soviet pressure. Longer arrows mean a stronger push. The
              hollow mark on the pressure bar shows yesterday’s position. Signed figures in the sector
              file include both the last deployment and the night that followed.
            </p>
            <p>
              Press F for the Contracts sheet. Each envelope shows who is paying and the fee on offer.
              CEDAR is Major Harlan of the U.S. Army. VOLNA is Major Sokolov of the Soviet Army. Either
              can hire you behind enemy lines. Match the number on a telex to the campaign day and
              four-digit grid square. Radio Vardania reports changes of control on the district wire.
            </p>
            <p>
              Rival companies, neighbouring garrisons and Parliament shift the pressure bar every night,
              even when Blackridge rests. A push into either coloured end takes the sector. A garrison
              losing most of its advantage withdraws. Newly visited sectors get two nights of respite.
            </p>
            <p>
              Shortages and displacement raise larger contracts’ fees. Supply and trust cut dealer
              freight costs. Shelter civilians to earn trust and contacts. Structural damage drives
              families out and harms trust. Recruit sources on the map or complete reconnaissance to
              reveal rival moves and face one fewer hostile on larger jobs.
            </p>
            <h3>Build Blackridge</h3>
            <p>
              Start with a pair of founders. Open a contract, choose your field team and deploy. The goal
              is to reach rank five while staying solvent. Every 30 reputation points unlock another rank
              and larger contracts. You can keep playing after rank five.
            </p>
            <h3>Keyboard</h3>
            <p>
              Keys 1 through 9 open the corresponding menu. Press H for HQ and L for freight. On
              Overview, use the up and down arrows to select a contract and Enter to review it. Escape
              closes a file. M opens this manual, P opens the playground, S opens settings and N opens
              the next-day confirmation.
            </p>
            <h3>Civil defence · C</h3>
            <p>
              On blackout nights, check the district exchange [C] or the Inbox before you deploy or rest.
              The clock runs from the start of the marked night operation. At 00:06 a siren warns both
              sides. At 00:14 the mains go off for the rest of that operation. Use L for a flare. The
              warning is visible even with battle sound off.
            </p>
            <p>
              One generator can support the public shelter, a second medical shift at HQ or lighting at
              the night detail for both sides. Filing an order pays for fuel immediately. Silence keeps
              the set in reserve. Radio Orna carries the wardens’ report at 0600Z.
            </p>
            <h3>Shortwave · T</h3>
            <p>
              Use a preset or tune with the mouse wheel and arrow keys. Hold Shift for five-kilohertz
              steps. Switch on audio for the station calls and morning news. Each service has its own
              version of yesterday’s fighting. The company log records what your men reported.
            </p>
            <p>
              You can listen to all three stations but only follow up one set of leads per day. Forces
              Radio covers both U.S. contracts. Moscow covers both Soviet contracts. Radio Orna covers
              one local road and supplies wind and front forecasts for every sector. Check the Inbox for
              a chance to arrange a separate weather line.
            </p>
            <p>
              A question mark on the map means the patrol’s approach is unknown. A confirmed report marks
              its entry lane and strength. Patrols can change direction once fighting begins. Contract
              fees stay fixed even if the opposition is stronger than expected.
            </p>
            <h3>Wartime freight · L</h3>
            <p>
              On 14 March, buy from stocks already in Orna or save 20% by ordering on the next flight or
              train. From 15 March, all imports travel on scheduled services. Orna Supply and Karsk
              Surplus still issue locally. Orders are prepaid and reserve depot space. Check Freight for
              arrival dates and answer any hold in the Inbox.
            </p>
            <p>
              The liaison office checks the route on arrival. Enemy control, standing at −2 or below, an
              opposing retainer or an opposing lead of two paid jobs can stop a load. Getting paid by the
              other side in transit also triggers a hold. Request an escort, pay a neutral carrier or
              recover 80% of the invoice.
            </p>
            <h3>Equipment and logistics</h3>
            <p>
              Press 6 to open the Armory. Pick an operator, then select a slot to see his issue, matching
              stores and dealer offers. Return an item before issuing it to a teammate. A weapon change
              stows incompatible magazines and draws up to five loaded ones. Dealer weapons include three
              full magazines. The AKM and RPK share 30- and 40-round magazines. Spare magazines come
              empty. Top up draws loose rounds of the right caliber. Everyone deploying needs a working
              weapon and ammunition.
            </p>
            <p>
              Each recruit brings a starter kit. The pack raises the carrying limit from 12 to 22 kg.
              Weight slows movement. Without a radio, the operator relies on nearby visual orders.
              Weapons wear with use and jam more often in poor condition. Service restores condition and
              repairs plate damage.
            </p>
            <p>
              On a secured battlefield, crews collect dropped magazines and can bring back an enemy
              weapon. Lost gear and spent supplies need replacing. See the return sheet after each
              contract. Dealers restock daily. Standing affects prices and stock on foreign supply lines.
            </p>
            <h3>Barracks · v0.9.6</h3>
            <p>
              Press B at base. Use the up and down arrows to compare soldiers. Pick a night to see what
              kept someone awake. Sleep debt can build over several deployments. Two hours owed slows the
              first response to a new sighting. Five hours can cause a second lapse after 25 seconds.
              Prior warning halves the delay.
            </p>
            <p>
              A trusted teammate may volunteer for the morning watch. Accepting uses today’s off-duty
              meeting. The soldier gets two hours back and the volunteer owes one more. If both spot the
              same contact nearby, the volunteer can call out to help. Protected rest stands a soldier
              down until morning. Wages continue.
            </p>
            <p>
              In the Playground, edit Sleep debt and Morning watch, then follow Next reminder in the
              inspector. These settings represent the balance after any relief.
            </p>
            <h3>Combat psychology · v0.9.5</h3>
            <p>
              Press W at base to check the most strained soldier. Open Outlook in any file and use [ and
              ] to compare people. Select a memory for the originating operation, or a chart bar for that
              deployment’s record. Watch replays an incident from the soldier’s point of view. In the
              Playground, set Outlook in Edit soldier and choose Next reminder in the inspector.
            </p>
            <p>
              Strain lowers the pressure a soldier can withstand. A familiar location, a casualty, a
              particular voice or an unexpected burst can bring back an experience. Trust is specific to
              the people involved. Holding together and coming through a similar situation safely can
              build confidence.
            </p>
            <p>
              Choose protected rest to skip tomorrow’s duties and pause training fees for one day. At
              base, counselling helps ease distress. A conversation with a trusted peer uses the off-duty
              meeting for today. Someone may decline, particularly during a dispute. These are game
              abstractions.
            </p>
            <h3>Field school · v0.9.4</h3>
            <p>
              Open Training with 7. Choose a soldier and a drill. Specific field experiences earn
              practice without a course. Study alone or choose a mentor and a workload. A mentor must
              have grade 14 and a two-grade lead, or instructor status in that drill. They each need a
              free day at base. A paused class is free. Light practice leaves more time for recovery.
              Intensive classes cost fitness.
            </p>
            <p>
              At 100 points a drill is learned. Two prepared drills travel with each soldier. The first
              two fill automatically. Select another learned drill to replace either one. Two independent
              uses on separate operations make a drill more reliable under pressure. Four qualify the
              soldier to teach it. A nearby mentor can prompt a pupil once during a battle. Even after
              graduation, a reminder can help when the pupil struggles under pressure. Guided actions do
              not count toward independent use.
            </p>
            <p>
              A wound can make a soldier favour shelter. A breakdown can bring hesitation on the next
              unexpected sighting. These effects last two deployments at most. Matching practice or
              applying the drill can clear them sooner. Review Inspector → People → Next lesson and the
              Learning record in Training. Choose Watch to open the original replay at a recorded lesson.
            </p>
            <h3>Off duty · v0.9.3</h3>
            <p>
              Press O at base or open Off duty in Personnel. Pairs compares both sides of every
              relationship. Company keeps their conversations. Soldiers at base can make their own plans,
              visit a wounded friend or confront a colleague. You can arrange one meeting a day. Allow
              three days between appointments for the same pair.
            </p>
            <p>
              Rehearse calls to recognise each other's messages sooner. Watch each other lets a nearby
              soldier spot distress earlier, briefly holding fire. Either replaces the pair’s earlier
              routine for three shared deployments. A dispute delays calls for two shared deployments.
              Clear the air to ease it, or share a meal to build a bond without changing a routine.
            </p>
            <p>
              Real help, verified reports and reliable cover earn one step per operation. At three steps
              a familiar voice speeds up radio exchanges even without rehearsal. Friendly fire or lost
              cover costs a step. In a replay use Inspector → People and Next bond to see these effects.
            </p>
            <h3>Personnel files · v0.9.6</h3>
            <p>
              Open a name in Personnel or a field report. Career keeps each operation and major event.
              Search for a name or operation and select an entry to read it. Read in order groups the
              record into chapters of ten deployments. Download record saves a printable copy. Select any
              bar in Statistics to revisit that operation. Only recent reports and Lifeline keep full
              replays. Fallen and retired operators keep their files.
            </p>
            <p>
              Development sets a specialty and training focus. Qualify with three deployments and both
              skills at 14. Promote eligible soldiers here. Use Contract to review pay every five
              deployments or after a promotion. Two refused offers suspend talks for three days. Medical
              lists lasting injuries and counselling. Use [ and ] to switch files and Esc to close.
            </p>
            <h3>Memories and habits · v0.9.2</h3>
            <p>
              Open Debrief in a personnel file or select a soldier under After-action talks on the field
              report. Give feedback once before his next deployment. Reinforce something he practised or
              talk through a difficult incident to halve its remaining effect. A habit takes three
              deployments of practice, or two with coaching. An active habit changes how he weighs
              decisions in battle.
            </p>
            <p>
              A soldier can trust a colleague’s reports while avoiding his cover. Shared memories fade as
              the pair deploy together. A witnessed loss fades over three personal deployments. Open a
              memory to revisit its source. In Playground or a replay choose Next memory or Next habit
              and look in Inspector → People. Intent shows the scores behind each choice.
            </p>
            <h3>Personalities and partners</h3>
            <p>
              Personality shows how a soldier has changed and what he wants to learn. Each lesson counts
              once per day. A soldier who wants a word will wait three days. Listen without committing or
              give your word and follow through in the next four days. The result affects morale and his
              breaking point over the next two deployments.
            </p>
            <p>
              Relationships compares two views of trust, friendship and tension. Select a teammate to
              pair them for field support. At base, start paid training under Development. A healthy
              partner who is two grades ahead can coach the trainee if both stay behind.
            </p>
            <p>
              In a replay or Playground, open Inspector → People and select Next interaction. Compare
              each soldier’s view by selecting a teammate. A trusted report can change a search, but the
              listener still needs to see a target before firing.
            </p>
            <h3>Command by radio</h3>
            <p>
              Gold markers are yours. Red markers are hostiles. The observer sees both sides, but
              soldiers need line of sight to fire. On a junction contract, hold the zone alone for 12
              seconds or neutralize the enemy. During depot defense, deny the enemy a capture for one
              minute.
            </p>
            <p>
              Issue squad orders from the radio bar. Stress and low leadership delay responses. A
              withdrawal gives survivors up to eight seconds to break contact without payment. Lifeline
              ends on acknowledgment. Space pauses the simulation. Choose Soldier for a close-up,
              Director to follow the action or Map for the whole battlefield. Select a figure or roster
              name to follow that soldier. Drag to pan. Use the mouse wheel or + and − to zoom, 0 to
              reset the view and 1 through 5 to set playback speed. The droplet button hides blood,
              exposed organs, skull damage, severed limbs and burns without changing injuries. In
              Playground or a replay, choose Cinema and turn off the personal feed. Press J for Next
              impact to follow a major injury at half speed. Press J again for the next one. To step
              through a specific hit, resolve the fight and choose a Battlefield trauma entry under
              Events. Press Play for a quarter-speed orbit.
            </p>
            <h3>Emergent warfare · v0.10</h3>
            <p>
              Four seconds of contested control, or an empty capture zone after 45 seconds, can shift the
              objective once. Capture and reconnaissance can reuse that ground. Fixed sites and convoy
              stops keep their assigned positions. Patrols keep one man in four back until pressure,
              losses or a capture attempt brings them in. Relief is due at 14 seconds on fresh ground, 8
              for an entrenched force and 20 for one regrouping. Shortwave can confirm timing and the
              approach lane.
            </p>
            <p>
              With reserves selected you can set a standing order. The acting leader needs a radio and
              must see an enemy, know about a casualty or see the enemy claim begin, depending on the
              trigger. You can call manually before the trigger. If everyone in the field falls, reserves
              take over immediately.
            </p>
            <p>
              Fighting can close an access road for three days. Win the return contract with an active
              operator in the final zone or a deployed Engineer still in action to earn $300 and reopen
              it. Karsk affects Atlantic Line and Lesna affects Volga Export. A road hold gets another
              customs check if the road opens by the inbox deadline. Other clearance rules still apply.
            </p>
            <h3>Cinema · v0.9.9</h3>
            <p>
              For a night patrol, reset the Playground and choose Belov Mill, Night and Rain. Start the
              battle, press C, select Evan Hayes and press O for Orbit. Watch the lamps and reflections
              as he opens fire around 13.7 seconds. Use Q and E to turn, the wheel to zoom and H to hide
              the controls.
            </p>
            <p>
              Press K for Next rescue in the Playground or a recording. Use the single observer view.
              Press K during the search to cancel it, or after playback starts to follow another patient.
              Use Rescue chapters to pause at an injury, treatment, lift or handoff. The field care
              monitor follows the responder, blood remaining and treatment time. Try Operation Lifeline
              to see an interrupted evacuation. Rescue review also works with graphic effects off.
            </p>
            <p>
              Open a personnel file and choose Field tapes. Select a deployment and a recorded moment.
              Play moment rolls back one second and follows the operator at half speed. From deployment
              starts with their arrival in the field. Back to tapes returns to the same moment. The
              company keeps the last 30 battle recordings. Older entries remain in Career.
            </p>
            <p>
              In Field tapes choose Paired view, or press B in Cinema during a replay or Playground
              battle. Select a squadmate in each name menu. Drag either picture to orbit and use the
              wheel to zoom both. Turn on sound and press X or click a picture to switch listeners. Q and
              E turn the selected camera. Events above the timeline belong to A and those below to B.
              Press B again to keep just camera A.
            </p>
            <p>
              Press C in battle and choose a name at the upper left. Follow keeps the soldier in frame
              during movement and field care. Close shows weapon handling. Contact widens the view to
              include the current target. Turn on sound for spatial audio. Press C again for the
              instruments or 0 for the map.
            </p>
            <p>
              Choose Orbit or press O in Cinema to turn around the soldier. Drag sideways to rotate and
              vertically to tilt. Q and E turn in 15° steps. O resets the angle and zoom. Sweep rotates
              with playback. H hides the controls for a clean shot. Press H or Escape to bring them back.
            </p>
            <p>
              Press V for the Personal feed. Follow your soldier’s sightings, radio reports, decisions
              and estimates of where a sound came from. Contact only frames opponents they can see. The
              camera and listener follow them upstairs. Press V again for the spectator view.
            </p>
            <p>
              In the Playground or a recording, press R to replay your selected soldier from deployment.
              Auto keeps them in frame and moves in for firing, reloading and near misses. From start
              restarts with the current camera settings. Use comma and period to pause and move one frame
              back or forward. Live campaign battles cannot rewind.
            </p>
            <p>
              Click a point on the personal track to rewind to that spot. With the map focused, use the
              left and right arrows to select a time and Enter to jump. Amber dots show where rounds
              passed close. The graph tracks stress. Click Track to fold the map away.
            </p>
            <p>
              Drag the timeline to seek. Events lists moments observed so far for that soldier. Choose
              one to pause half a second before it, then press 1 for quarter speed and Space to play.
            </p>
            <h3>Battlefield playground</h3>
            <p>
              Test a matchup without risking your company. Edit cover on the map and choose each team's
              approach, training and equipment. Under Appearance, choose PMC, U.S. Army or Soviet Army.
              Generate gives the squad new faces and field gear while keeping its weapons and battle
              seed. Select a soldier to inspect him, change his temperament, assign a partner or choose a
              preferred role. The inspector opens with the leader selected. Pick another name, click a
              map figure or use the arrows to switch soldiers. In Intent, choose a second soldier under
              Compare to see both at the same time. Switch to Roster for the field log and score.
            </p>
            <h3>The living battlefield · v0.8</h3>
            <p>
              Try the same Playground seed in the village, woodland and mill. Change Light or Weather and
              compare first contact in the field log. Use Inspector → Contacts to check local light,
              elevation, foliage and smoke. Older simulations remain under Simulation.
            </p>
            <p>
              Doors open as soldiers approach. Low windows protect a prone soldier. Striped stairs lead
              to the upper floor, marked 2F. A Balanced squad can send a guard upstairs. Only soldiers on
              the ground can capture A. Medics follow the stairs to reach casualties.
            </p>
            <p>
              Press F or use the floor buttons to cycle between Auto, Ground and 2F. Auto follows your
              selected soldier. The arrow counts known soldiers on the other floor. Choose Next door,
              Next floor change or Next smoke in the Inspector playback menu to pause and follow the
              soldier involved.
            </p>
            <p>
              Rain and fog affect the exposed part of a sight line. Check Contacts for shelter. An intact
              ceiling blocks smoke. A hole in the roof lets rain reach the room below and any open stairs
              beneath the hole.
            </p>
            <p>
              Brush slows movement and hides low silhouettes. Fog shortens sight lines. Rain slows
              outdoor movement and clears smoke faster. Each side can deploy smoke once under fire. Smoke
              can enter through windows and rise through stairwells. A damaged roof can knock out the
              lamps. Open doors, structural damage and rubble remain on return visits in the campaign. A
              replay starts with the sector as it was before that battle.
            </p>
            <h3>Battlefield acoustics · v0.8.2</h3>
            <p>
              In Playground or a report replay, open Inspector and press H for Hearing. The solid amber
              line shows where the selected soldier could hear standing footsteps on this floor. A brief
              ring marks their estimate of a sound source. Press H again for Perception.
            </p>
            <p>
              Choose Next sound to pause at a new estimate or open Contacts and select a recent sound to
              replay it. Walls, floors, brush and ridges muffle sound. Listen through open doors, windows
              and stairwells. Rain masks footsteps outdoors. A noise can draw attention, but the listener
              must see the enemy before firing. Radio reports and sighting histories mark the ground
              floor with G and the upper floor with 2F.
            </p>
            <h3>Shifting weather · v0.8.3</h3>
            <p>
              In Playground, choose Wind to for the direction smoke drifts. Leave Changes to on Steady or
              pick a second weather condition and a start time. Drag Forecast to preview the next 20
              seconds of changing weather. In calm air the whole map changes together.
            </p>
            <p>
              Press W or click the forecast during a battle to toggle the moving front marker. In the
              Inspector, Next weather change pauses at the start, midpoint and end of the crossing.
              Compare Contacts and Hearing on either side. Rain slows exposed soldiers, masks footsteps
              and disperses smoke faster. The briefing shows initial conditions. Radio Orna provides the
              extended forecast.
            </p>
            <h3>Illumination flares · v0.8.4</h3>
            <p>
              At dusk or night, press L or click Flare to pause and aim. The dashed ring marks the
              initial reach of the light. With wind, the dotted ring shows where the light will end up.
              Click the map to launch or move the reticle with the arrows and press Enter. Hold Shift for
              five-metre steps. Esc cancels. You have one flare per battle.
            </p>
            <p>
              The flare ignites after two seconds and burns for sixteen. It can expose either squad.
              Trees and buildings cast shadows. Smoke, rain and fog weaken the light. In Inspector,
              choose Next flare to pause at ignition, halfway and burnout. Open Contacts to compare flare
              exposure with the soldier’s total local light.
            </p>
            <h3>Squad coordination</h3>
            <p>
              Open Team and choose Next formation to follow a soldier’s instructions. Leaders call for a
              wedge in open ground, a column around obstacles and a line under threat. Missed orders slow
              movement. After a loss, veterans can steady nearby teammates while a successor takes
              charge. Use Next repeat to follow a clarification. Open Formation log for replies and
              replay times. Choose Pairs only in the playground to compare the same setup without squad
              coordination.
            </p>
            <h3>Changes of command</h3>
            <p>
              Choose a deputy before deployment to shorten the handover. If they are unavailable, the
              squad selects a successor. Next command follows the team through succession, the first
              order and each soldier’s receipt. Open Why in Team to see the selection. Next rally follows
              a nearby veteran helping a scattered teammate keep pace.
            </p>
            <h3>Team radio</h3>
            <p>
              Each team can share reports and cover each other, share reports only or stay silent. In the
              inspector, open Team to see a soldier’s partner and calls. Next request finds a request for
              cover. Next bound finds an accepted move. Next assist finds a guarded reload or treatment.
              Next handoff finds an offer to cover a teammate in return. Use Watch to follow both sides
              at half speed. Purple links show calls. The red arrow points toward the threat. The gold
              diamond marks the intended stop and the solid line traces the path taken. The meter shows
              how much of the move happened while the guard had a target in sight and could provide
              support.
            </p>
            <h3>Inside a decision</h3>
            <p>
              Choose Perception to hide unseen opponents and show what the selected soldier remembers.
              Open a track in Contacts to see its priority, check what the soldier heard and replay each
              observation. Map evidence plots the most recent estimates and how uncertain they were when
              received. Expand a priority under Intent to see how the soldier weighed each choice. Violet
              circles mark areas worth a second look.
            </p>
            <p>
              Open Analysis to review a hesitation, a judgment error or the time spent aiming. Select a
              phase to revisit it. Choose a cover route to pause when it was considered and compare it
              with the alternatives on the map.
            </p>
            <p>
              Use the arrow beside Next decision to choose a moment such as a sighting, a peek over cover
              or a judgment error. Press the button to advance to it. Use History to revisit an entry or
              a point on the stress chart. Latest returns to the furthest step you have watched. In
              Results, open a soldier’s report to replay decisions or a battle log entry to watch at half
              speed.
            </p>
            <h3>Review a shot</h3>
            <p>
              Open Shots in the playground Inspector or a campaign replay. Choose Next shot, then Track
              to end. Select Map shot to compare the white aim point with the gold flight path. Drag the
              slider or select a flight log entry to see the round’s position and remaining energy while
              the battle stays paused. The graph shows height over distance traveled. Latest returns to
              the furthest step you’ve watched.
            </p>
            <p>
              Select Hits received to trace a hit back to the shooter. At impact shows the soldier’s pose
              when the round arrived. The ring marks first contact on the moving body. The head can turn
              independently, and arms and legs narrow toward the hands and feet. Each plate has nine
              zones. A strike weakens its own zone and those sharing an edge. An intact zone can still
              stop a round beside a breach. With Map shot open, select the plate and body entries
              separately to see how much energy got through.
            </p>
            <p>
              Show anatomy reveals the bones and organs at impact. The gold bracket in Side view ends
              where the round spends its energy or leaves the selected region. When a round continues,
              choose a row in Body contacts to see the next region or soldier it reached. With Map shot
              open, the cursor follows your selection. The table lists distance and energy absorbed in
              each layer. Turn off Show anatomy to see plate coverage. A shallow clip that misses bones
              and organs counts as a graze. Select the name beside At impact to inspect that soldier.
              Expand Tissue response and drag the slider to see how quickly the region compresses and
              recovers. The tear profile shows where the channel widens. Fluid distribution shows how
              much blood remains along the channel at the current replay time and how much has drained.
              Teal shows mobile blood. Coral shows clotted blood. Hover over a column to read the local
              amounts. Prior channel in the table shows how far a later shot traveled through it without
              losing energy. Expand Plate integrity to compare both plates at the current battle time.
            </p>
            <h3>Follow a magazine</h3>
            <p>
              Open Shots and choose Weapon. Campaign magazines retain their BR serial. In the playground
              each magazine keeps its original team, roster position and letter even when a teammate
              takes it. G03-A is Gold 03’s first magazine. Round numbers count from the first cartridge
              fed. The chamber holds one round separately. An early reload can leave a full magazine and
              one round from the previous magazine in the chamber.
            </p>
            <p>
              Next reload and Next malfunction search both teams. Follow the action to completion or
              select a timestamp in Weapon history to revisit a stage. A misfire discards one dud. A feed
              jam keeps the blocked round for another attempt. Neither launches a projectile.
            </p>
            <p>
              Choose a shot in Weapon history to open its flight log. Weapon at launch shows which round
              fired and what the weapon holds at the end of that step. Latest brings back later events.
            </p>
            <h3>Review a breach</h3>
            <p>
              Choose Next breach to find the next crate, barricade or building section that breaks
              anywhere on the map. In Shots, open Breaches to revisit an earlier opening. Teal outlines
              show the sections still standing. Dashed gold outlines mark gaps that let soldiers and
              rounds through.
            </p>
            <p>
              Inspect a numbered cover contact to see where the round struck. Before and After switch the
              diagram between the two states of the same piece of cover. Gold marks the selected strike.
              The battlefield stays paused at the end of that step. Choose Show full flight to follow the
              round through other surfaces.
            </p>
            <p>
              Resistance shows how much of the original material strength remained before impact. The
              table lists the layers along the shot line and the energy each absorbed. A glancing strike
              can deflect off stone, brick or roof tile. A wall hit opens a cutaway view. The roof still
              intercepts rounds until its supports fail and the strip drops. A round can cross the room
              and strike a second wall. Soldiers need a gap to enter. A hit close to a previous chip can
              pass deeper into the same material. Material contacts shows the path through a roof or
              loose debris. A blind hole leaves material behind it. Cracks weaken the tile where a later
              shot crosses them. Select a piece to inspect the round’s energy loss or replay the collapse
              that released it.
            </p>
            <h3>Follow a collapse</h3>
            <p>
              Next collapse finds a falling wall section or roof strip. Choose Watch fall to replay two
              seconds at half speed. The dashed outline marks its original footprint. Use the time
              buttons to compare airborne and settled pieces. Source shot returns to the strike that
              started the failure.
            </p>
            <p>
              Select a wall under Share of transferred load to see how much weight reached it through
              corners and roof supports. The gold bars show extra weight on each section. Teal shows
              remaining capacity. Header bend magnifies the sag at each section. Teal rings mark joints
              that have yielded. Coral crosses mark fractures between sections. Choose Test a wider gap
              to remove supports from a separate mill wall without changing the replay. Move Prior strike
              from left to compare break positions and the length of the falling header. An overloaded
              section may buckle after a delay. Losing either end support drops a roof strip and takes
              its weight off the wall. Falling pieces tumble, collide, dislodge earlier debris and can
              interrupt a soldier’s aim. Bullets can set resting pieces in motion again or split them in
              two. Material contacts shows the cut, the new masses and the energy absorbed relative to
              the threshold for that material. Each generation can split again if large enough. Rubble
              slows movement.
            </p>
            <h3>Wounds and first aid</h3>
            <p>
              Campaign soldiers carry issued dressings. In the playground medics carry three and others
              carry one. They can treat themselves or move to help nearby casualties when they feel safe.
              Incoming fire may interrupt treatment. A stabilized casualty stops bleeding and stays out
              of action. Select a name in playground results to review wounds and replay treatment.
              Select a name before deployment in the playground to rotate the figure and inspect its
              gear.
            </p>
            <h3>The human cost · v0.7</h3>
            <p>
              A dressing stops blood loss. Shock subsides slowly and lost blood still limits alertness.
              Personnel lists lingering injuries. A soldier cleared for light duty can deploy, but only
              days off count toward full recovery.
            </p>
            <p>
              Shared operations and first aid strengthen bonds. A bond of 50% marks a close friend.
              Playground partners start close. Seeing or hearing a friend fall can make a soldier freeze,
              try to help or fight harder. Experience and temperament shape the response.
            </p>
            <p>
              Adrenaline speeds reactions but narrows vision with fear. Sustained combat lowers each
              soldier’s breaking point. An isolated soldier facing a nearby enemy can surrender and leave
              the fight alive. Use Inspector → Intent and Next reaction to follow these changes.
            </p>
            <h3>After combat · v0.7.1</h3>
            <p>
              Open a Personnel file to assign a medic. Medics treat wounds faster and can drag stable
              casualties to the collection line. Fire can interrupt the rescue. Try Playground → Medic
              drill, then open Inspector and choose Next evacuation. Sound enables spoken calls. Captions
              stay on when muted.
            </p>
            <p>
              Witnessing a death can leave survivor’s guilt. Repeated trauma can lead to PTSD symptoms,
              and sudden fire may disrupt aim. Days off and counselling ease the burden. A lasting change
              in temperament remains. Missed calls and friendly fire breed resentment. Helping each other
              can rebuild trust.
            </p>
            <p>
              A guard within five metres for two uncontested seconds can hold a prisoner even on
              withdrawal. Losing contact breaks custody. The side that secures the field takes any
              remaining prisoners. On a timeout only guarded prisoners are held. Personnel shows return
              dates and lets you release prisoners, pay for a return or exchange prisoners with the same
              army.
            </p>
            <h3>Triage · v0.7.2</h3>
            <p>
              Press T to review downed teammates. Select a name to follow the casualty. Enable automatic
              pause to catch the next teammate who falls and needs help. Time estimates assume no care.
              Immediate means 12 seconds or less, urgent means up to 30 seconds, and delayed means more
              than 30.
            </p>
            <p>
              Prioritize a casualty to move them to the front of the queue. Helpers still need a report
              or a sighting, supplies and a safe approach. They finish care already in progress. Pressure
              reduces blood loss while a dressing is applied. If the helper runs out, they can use the
              casualty’s dressing.
            </p>
            <p>
              Playground → Triage drill starts paused. Evacuate two men with one medic. Choose Next
              pressure, Next stabilization or Next evacuation to follow each stage. A rematch clears
              priority orders.
            </p>
            <h3>Operation Lifeline · v0.7.3</h3>
            <p>
              Open Contracts → Review rescue or practice in Playground → Operation Lifeline. Two wounded
              convoy crew are stranded west of Belov Mill. Stabilize and evacuate both before the
              75-second deadline. A patrol is closing in. Clearing the patrol alone leaves the rescue
              unfinished.
            </p>
            <p>
              Press T to select the north, center or south pickup. The green cross marks the active post.
              Changing posts reroutes rescuers already dragging crew. Anyone can evacuate convoy crew. A
              medic treats them faster. Incoming fire can interrupt either task.
            </p>
            <p>
              You get one attempt per campaign. The rescue report stays in Contracts. Each handoff earns
              half the advertised fee. With one survivor, reputation and standing stay unchanged. With
              both, the company wins the contract. This operation leaves sector control unchanged.
            </p>
            <h3>Keep the company running</h3>
            <p>
              Each deployment or rest advances one day. Wages and training are due daily. Spending more
              than your balance ends the campaign. Rest injured operators and anyone below 35% fitness.
              Survivors who lose a limb retire permanently. Use Training to set the skill improved by
              field experience. Ratings run from 1 to 20.
            </p>
            <p>Saving is automatic in this browser. Settings lets you start over.</p>
          </>,
        )}
      {modal === 'settings' &&
        dialog(
          'Settings',
          <>
            <h3>Campaign</h3>
            <p>
              Day {c.day} · Rank {rank(c.rep)} · {c.victories} victories
              <br />
              {saved
                ? 'Progress is saved automatically in this browser.'
                : 'Progress is kept only in this tab.'}
            </p>
            <button className="secondary wide" onClick={() => show('manual')}>
              Read field manual
            </button>
            <button className="secondary wide red" onClick={() => show('reset')}>
              {example ? 'Restore veteran campaign' : 'Start new campaign'}
            </button>
          </>,
        )}
      {modal === 'reset' &&
        dialog(
          example ? 'Restore the veteran campaign?' : 'Start a new campaign?',
          <>
            <p>
              {example
                ? 'This discards your changes to the example squad and returns to Voss’s fiftieth deployment. Your regular company has a separate save.'
                : 'This replaces your current company, including its personnel, history and replays.'}
            </p>
            <div className="actions">
              <button className="secondary" onClick={close}>
                Cancel
              </button>
              <button
                className="primary"
                onClick={() => {
                  setCompany(initialCompany())
                  go('Overview')
                }}
              >
                Start over
              </button>
            </div>
          </>,
        )}
      {modal === 'advance' &&
        dialog(
          'Advance to ' + date(c.day + 1) + '?',
          <>
            <p>
              Rest the company for one day. The front will move and daily offers expire.
              {c.world.commitment && (
                <strong className="red">
                  {' '}
                  This abandons {c.world.commitment.name} and costs one point of{' '}
                  {c.world.commitment.client} standing.
                </strong>
              )}
              {!c.lifeline && ' Operation Lifeline will remain available.'} Wounded operators recover a
              day and healthy trainees progress toward their next improvement.
            </p>
            <Deadline c={c} />
            {c.funds - projection(c).at(-1)!.balance > c.management.budget && (
              <p className="red">
                Projected costs exceed your seven-day budget of {cash(c.management.budget)}. Review
                Finances [8].
              </p>
            )}
            {timetable(c).map(({ s, v, course, cost, points }) => (
              <small key={s.id}>
                {s.name} · {course.drill}
                {v ? ' with ' + v.name : ''} · +{points} · {cash(cost)}
              </small>
            ))}
            <div className="row">
              Operating costs <span className="spacer" />
              {cash(-cost)}
            </div>
            <div className="row">
              Closing balance
              <span className="spacer" />
              {cash(c.funds - cost)}
            </div>
            {cost > c.funds && (
              <p className="red">This will bankrupt your company and end the campaign.</p>
            )}
            <div className="actions">
              <button className="secondary" onClick={close}>
                Cancel
              </button>
              <button
                className="primary"
                onClick={() => {
                  change((d) => advance(d))
                  go(
                    (page === 'Training' ||
                      page === 'Map' ||
                      page === 'Freight' ||
                      page === 'Shortwave') &&
                      !job &&
                      !r
                      ? page
                      : 'Overview',
                  )
                }}
              >
                Confirm <ChevronsRight />
              </button>
            </div>
          </>,
        )}
    </>
  )
}
function Router() {
  const [hash, route] = useState(location.hash)
  useEffect(() => {
    const onChange = () => {
      route(location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return hash === '#playground' ? <Playground /> : <App />
}
createRoot(document.getElementById('root')!).render(<Router />)
