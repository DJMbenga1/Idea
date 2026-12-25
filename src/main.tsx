import { DeadlineNotice, MusterFlag } from './muster'
import { CivilDesk } from './civilDesk'
import { Alignment, Deadline, Inbox } from './telex'
import { Headquarters } from './headquarters'
import { active } from './management'
import { fieldLines } from './fieldNet'
import { Receiver } from './fieldReceiver'
import { finalMission } from './world'
import { onAir } from './shortwave'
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
  advance,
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
import { Annals } from './annalsView'
import { timetable } from './school'
import { Dossier } from './dossier'
import { memberById } from './career'
import './dossier.css'
import { Armory } from './armory'
import { Freight } from './freightBoard'
import { Shortwave } from './receiver'
import { openFreight } from './freight'
import { FieldManual } from './fieldManual'
import { CommandMenu, CompanyForm, SaveControls, Insignia } from './commandMenu'
import { readSlot, writeSlot, slots } from './saves'
import './command.css'
import './war.css'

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
const bindings: Record<Page, string> = {
  Overview: '1',
  Inbox: '2',
  Contracts: '3',
  Personnel: '4',
  Recruitment: '5',
  Armory: '6',
  Training: '7',
  Finances: '8',
  Reports: '9',
  Map: '0',
  HQ: 'H',
  Freight: 'L',
  Shortwave: 'T',
}
const programs = Object.keys(bindings) as Page[]
const primary: Page[] = ['Overview', 'Inbox', 'Contracts', 'Personnel', 'Armory', 'Map']
type Dialog =
  | 'directory'
  | 'radio'
  | 'civil'
  | 'shortwave'
  | 'barracks'
  | 'offDuty'
  | 'annals'
  | 'manual'
  | 'settings'
  | 'advance'
  | 'reset'
  | 'rename'
  | 'profile'
// The optional veteran edition opens a simulated squad in its own save slot.
const example = document.getElementById('example-company')?.textContent
const storage = slots(!!example)
function initialCompany(name: string) {
  return example ? { ...loadCompany(example), companyName: name } : createCompany(undefined, name)
}

function App({
  c,
  setCompany,
  saved,
  menu,
  profile,
}: {
  c: Company
  setCompany: React.Dispatch<React.SetStateAction<Company>>
  saved: boolean
  menu: () => void
  profile: boolean
}) {
  const [resuming] = useState(c.battle)
  // The header unmounts in combat. Show its previous position briefly when
  // the field return opens so the player sees the effect of the job.
  const [influence, setInfluence] = useState(c.management.influence)
  useEffect(() => {
    const timer = window.setTimeout(() => setInfluence(c.management.influence), 180)
    return () => window.clearTimeout(timer)
  }, [c.management.influence])
  const [sector, selectSector] = useState(c.world.commitment?.map ?? 0),
    [page, setPage] = useState<Page>('Overview')
  const [modal, show] = useState<Dialog | undefined>(profile ? 'profile' : undefined),
    [index, setIndex] = useState(0)
  const [initialTab, showTab] = useState<
    'Debrief' | 'Relationships' | 'Development' | 'Outlook' | 'Journal' | 'Mind'
  >()
  const [reminder, chooseReminder] = useState<UI['reminder']>()
  const [tape, project] = useState<Playback>()
  const [bookmark, mark] = useState<Bookmark>()
  const [message, jump] = useState<number>()
  const [other, showOther] = useState<number>()
  const [pair, choosePair] = useState<number[]>()
  const [passage, turnTo] = useState<{ id?: number; person?: number }>()
  const [facilities, openFacilities] = useState(false)
  const [network, setNetwork] = useState<number>()
  const [gear, selectGear] = useState<UI['factionGear']>()
  const [quartermaster, selectOperator] = useState<number>()
  const [student, chooseStudent] = useState<UI['student']>()
  const [played, rememberCall] = useState<{ report: Report; index: number }>()
  const [startSound, armSound] = useState(false)
  const [job, brief] = useState<Mission>(),
    [r, report] = useState<Report>(),
    [replay, setReplay] = useState<{
      record: RecordBattle
      moment?: BattleEvent & {
        field?: true
        lesson?: true
        outlook?: true
        barracks?: boolean
        journal?: boolean
      }
    }>()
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
    selectGear(undefined)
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
    watchOutlook: (r, id, e, journal) => {
      chooseReminder(e)
      showTab(journal ? 'Journal' : 'Outlook')
      setIndex(id)
      const moment = {
        time: e.time,
        subject: id,
        decision: true,
        text: (journal ? 'Journal · ' : 'Outlook · ') + e.kind,
        journal,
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
    factionGear: gear,
    gear: (side) => {
      go('Armory')
      selectGear(side)
    },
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
    annals: (id, person) => {
      if (!c.yard) return
      turnTo({ id, person })
      show('annals')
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
  const station = onAir(c)
  useEffect(() => {
    if (c.battle || replay || tape || (modal && modal !== 'directory')) return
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
      const target = programs.find((p) => bindings[p] === key.toUpperCase())
      if (key === 'escape' && modal) return
      if (key === 'escape' && (job || r)) {
        brief(undefined)
        report(undefined)
      } else if (key === '0') {
        selectSector(job?.map ?? r?.record.plan.mission.map ?? c.world.commitment?.map ?? sector)
        go('Map')
      } else if (target) go(target)
      else if (key === '+' && !end) go('Recruitment')
      else if (key === 'w' && c.team.length) ui.profile(priority(c).id, 'Outlook')
      else if (key === 'j' && c.team.length) ui.profile(c.team[0].id, 'Journal')
      else if (key === 'b') ui.barracks()
      else if (key === 'a') ui.annals()
      else if (key === 'o') ui.offDuty()
      else if (key === 'c' && !end) ui.civil()
      else if (key === 'r' && !end) show('radio')
      else if (key === 'd') show(modal ? undefined : 'directory')
      else if (key === 'm') {
        e.preventDefault()
        show('manual')
      } else if (key === 's') show('settings')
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
        startPaused={resuming === record}
        replay={!!replay || !!tape}
        tape={tape}
        moment={replay?.moment}
        save={(battle, closing) => {
          // Page teardown can run before React commits the last update.
          if (closing) writeSlot(storage.auto, { ...c, battle })
          setCompany((old) => ({ ...old, battle }))
        }}
        controls={
          c.battle && !replay && !tape
            ? (snapshot, canExit) => (
                <SaveControls
                  saved={saved}
                  canExit={canExit}
                  save={() => {
                    const current = { ...c, battle: snapshot() }
                    setCompany(current)
                    return writeSlot(storage.manual, current)
                  }}
                  menu={() => {
                    setCompany({ ...c, battle: snapshot() })
                    menu()
                  }}
                />
              )
            : undefined
        }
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
  const current = r ? 'Reports' : job ? 'Contracts' : page
  function program(p: Page) {
    const binding = bindings[p]
    const count =
      p === 'Inbox' ? c.inbox.filter(active).length : p === 'Freight' ? openFreight(c).length : 0
    return (
      <button
        key={p}
        aria-keyshortcuts={binding}
        aria-current={current === p ? 'page' : undefined}
        onClick={() => go(p)}
      >
        <span>{binding}</span>
        {p}
        {count > 0 && <em className="dispatchCount">{count}</em>}
      </button>
    )
  }
  return (
    <>
      <div className="body" inert={!!modal}>
        <header className="systemLine">
          <button className="brand" onClick={() => go('Overview')}>
            <Insignia />
            <b title={c.companyName}>{c.companyName}</b>
            {example && <span> / Veteran</span>}
          </button>
          <span className="spacer" />
          <Alignment influence={influence} open={() => go('Contracts')} />
          <span className="spacer" />
          {!end && (
            <button className="tuneIn" aria-keyshortcuts="R" onClick={ui.radio} title="Spoken bulletins">
              <i aria-hidden="true" /> [R] Field radio
            </button>
          )}
          <span className="today">
            {date(c.day)} <span> &nbsp; Day {String(c.day).padStart(3, '0')}</span>
          </span>
          <SaveControls
            saved={saved}
            menu={menu}
            save={() => writeSlot(storage.manual, c)}
            canExit={!job && !r && !modal}
          />
        </header>
        <nav className="programs" aria-label="Company">
          {primary.map(program)}
          <span className="spacer" />
          <button
            className="directoryKey"
            aria-keyshortcuts="D"
            aria-haspopup="dialog"
            aria-current={!primary.includes(current) ? 'page' : undefined}
            onClick={() => show('directory')}
          >
            <span>D</span>
            {primary.includes(current) ? 'Directory' : current} +
          </button>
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
              {current !== 'Finances' && (
                <small className="tablet">
                  {cash(c.funds)} · Rank {rank(c.rep)}
                </small>
              )}
              {page === 'Contracts' && !job && !r && !end && (
                <button className="secondary" onClick={() => go('Shortwave')}>
                  [T] Shortwave{station && ' · ' + station} ↗
                </button>
              )}
            </div>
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
              m={
                job.finale
                  ? (finalMission(c) ?? job)
                  : job.blackout || job.front
                    ? (offers(c).find((m) => m.seed === job.seed) ?? job)
                    : job
              }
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
              // Every settlement ends the day, so no two reports share one.
              key={r.day}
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
          <button onClick={() => show('settings')}>
            <kbd>S</kbd>Settings
          </button>
          <button disabled={!c.team.length} onClick={() => ui.barracks()}>
            <kbd>B</kbd>Barracks{' '}
            {c.team.some(tired) ? ' · ' + c.team.filter(tired).length + ' tired' : ''}
          </button>
          <button disabled={end} aria-keyshortcuts="C" onClick={ui.civil}>
            <kbd>C</kbd>Civil defence
          </button>
          <span className="spacer" />
          {!end && <MusterFlag ui={ui} />}
          <button className="nextDay" disabled={end} onClick={() => show('advance')}>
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
      {modal === 'annals' && (
        <Annals ui={ui} initial={passage?.id} person={passage?.person} close={close} />
      )}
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
      {modal === 'civil' && dialog('Civil defence', <CivilDesk ui={ui} job={job} close={close} />)}
      {modal === 'shortwave' &&
        job &&
        dialog(
          'Shortwave · Operation ' + job.name,
          <Shortwave
            initial={job.client === 'Drevnik' ? 'Orna' : job.client}
            ui={{
              ...ui,
              brief: (m) => {
                close()
                if (m.seed !== job.seed || m.name !== job.name) brief(m)
              },
            }}
          />,
        )}
      {modal === 'directory' &&
        dialog(
          'Command directory',
          <div className="directory">
            <section>
              <h3>Company</h3>
              {program('Overview')}
              {program('Inbox')}
              {program('HQ')}
              {program('Finances')}
              {program('Freight')}
              {program('Armory')}
            </section>
            <section>
              <h3>Personnel</h3>
              {program('Personnel')}
              {program('Recruitment')}
              {program('Training')}
              <button disabled={!c.team.length} onClick={() => ui.barracks()}>
                <span>B</span>Barracks
              </button>
              <button disabled={c.team.length < 2 && !c.encounters?.length} onClick={() => ui.offDuty()}>
                <span>O</span>Off duty
              </button>
              <button disabled={!c.yard} onClick={() => ui.annals()}>
                <span>A</span>Annals
              </button>
              <button disabled={!c.team.length} onClick={() => ui.profile(priority(c).id, 'Outlook')}>
                <span>W</span>Outlook
              </button>
              <button disabled={!c.team.length} onClick={() => ui.profile(c.team[0].id, 'Journal')}>
                <span>J</span>Journal
              </button>
            </section>
            <section>
              <h3>Operations</h3>
              {program('Contracts')}
              {program('Map')}
              {program('Reports')}
              {program('Shortwave')}
              <button disabled={end} onClick={ui.civil}>
                <span>C</span>Civil defence
              </button>
              <button disabled={end} onClick={ui.radio}>
                <span>R</span>Field radio
              </button>
              <button onClick={() => (location.hash = 'playground')}>
                <span>P</span>Playground
              </button>
            </section>
          </div>,
        )}
      {modal === 'manual' && <FieldManual close={close} />}
      {modal === 'settings' &&
        dialog(
          'Settings',
          <>
            <h3 className="slotName">{c.companyName}</h3>
            <p>
              {saved
                ? 'Autosave on · Ctrl+S saves a separate copy.'
                : 'Progress is kept only in this tab.'}
            </p>
            <button className="secondary wide" onClick={() => show('rename')}>
              Rename company
            </button>
            <button className="secondary wide" onClick={() => show('manual')}>
              Read field manual
            </button>
            <button className="secondary wide red" onClick={() => show('reset')}>
              {example ? 'Restore veteran campaign' : 'Start new campaign'}
            </button>
          </>,
        )}
      {modal === 'rename' && (
        <CompanyForm
          current={c.companyName}
          close={close}
          submit={(name) => {
            change((d) => (d.companyName = name))
            close()
          }}
        />
      )}
      {modal === 'reset' && (
        <CompanyForm
          veteran={!!example}
          warning={
            example
              ? 'This replaces your autosave with Voss’s veteran campaign. Your regular company has a separate save.'
              : 'This replaces your current company, including its personnel, history and replays. Your manual save stays available.'
          }
          close={close}
          submit={(name) => {
            setCompany(initialCompany(name))
            go('Overview')
          }}
        />
      )}
      {modal === 'advance' &&
        dialog(
          'Advance to ' + date(c.day + 1) + '?',
          <>
            <p>
              Today’s offers expire.
              {c.world.commitment && (
                <strong className="red">
                  {' '}
                  This abandons {c.world.commitment.name} and costs one point of{' '}
                  {c.world.commitment.client} standing.
                </strong>
              )}
            </p>
            <DeadlineNotice ui={ui} />
            <Deadline c={c} />
            {c.funds - projection(c).at(-1)!.balance > c.management.budget && (
              <p className="red">
                Over your seven-day budget of {cash(c.management.budget)}. Finances [8].
              </p>
            )}
            {timetable(c).map(({ s, course, cost }) => (
              <small key={s.id}>
                {s.name} · {course.drill} · {cash(cost)}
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
  const [initial] = useState(() => readSlot(storage.auto, storage.previous))
  const [company, setCompany] = useState<Company>(() => initial.company ?? initialCompany(''))
  const [started, start] = useState(false)
  const [playing, play] = useState(false)
  const [profile, showProfile] = useState(false)
  const [saved, setSaved] = useState(initial.error !== 'unavailable')
  useEffect(() => {
    if (started) setSaved(writeSlot(storage.auto, company))
  }, [company, started])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [playing])
  useEffect(() => {
    const onChange = () => {
      route(location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  function enter(c: Company, veteran: boolean) {
    setCompany(c)
    showProfile(veteran)
    start(true)
    play(true)
  }
  if (hash === '#playground') return <Playground fromMenu={!playing} />
  if (!playing)
    return (
      <CommandMenu
        slot={started ? { company, error: saved ? undefined : 'unavailable' } : initial}
        veteran={!!example}
        manualKey={storage.manual}
        enter={(c) => enter(c, false)}
        start={(name) => enter(initialCompany(name), !!example)}
      />
    )
  return (
    <App c={company} setCompany={setCompany} saved={saved} profile={profile} menu={() => play(false)} />
  )
}
createRoot(document.getElementById('root')!).render(<Router />)
