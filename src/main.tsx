import { useState, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  Mail,
  Users,
  UserPlus,
  Package,
  ClipboardList,
  Wallet,
  Settings,
  CalendarDays,
  ChevronsRight,
  GraduationCap,
  Menu,
  X,
  ArrowLeft,
  MapPin,
  BookOpen,
  ArrowRight,
  Medal,
  Crosshair,
  Swords,
} from 'lucide-react'
import { currentRules, cash, date, rank, type Mission, type RecordBattle } from './model'
import {
  createCompany,
  advance,
  key,
  payroll,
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
  Armory,
  Training,
  Finance,
  Inbox,
  Reports,
  Profile,
  Debrief,
  Stars,
} from './ui'
import { Live } from './live'
import './style.css'
import { Playground } from './playground'

const groups: [string, [Page, typeof Mail][]][] = [
  [
    'Command',
    [
      ['Overview', LayoutDashboard],
      ['Inbox', Mail],
      ['Contracts', Crosshair],
    ],
  ],
  [
    'Company',
    [
      ['Personnel', Users],
      ['Recruitment', UserPlus],
      ['Armory', Package],
      ['Training', GraduationCap],
    ],
  ],
  [
    'Records',
    [
      ['Finances', Wallet],
      ['Reports', ClipboardList],
    ],
  ],
]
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
}
type Dialog = 'manual' | 'settings' | 'advance' | 'reset' | 'profile' | 'read'
function start(): Company {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? createCompany()
  } catch {
    return createCompany()
  }
}
function App() {
  const [c, setCompany] = useState(start),
    [saved, setSaved] = useState(true),
    [page, setPage] = useState<Page>('Overview')
  const [modal, show] = useState<Dialog>(),
    [drawer, open] = useState(false),
    [index, setIndex] = useState(0)
  const [job, brief] = useState<Mission>(),
    [r, report] = useState<Report>(),
    [replay, setReplay] = useState<RecordBattle>()
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(c))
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
  function go(p: Page) {
    setPage(p)
    show(undefined)
    brief(undefined)
    report(undefined)
    open(false)
    window.scrollTo(0, 0)
  }
  const ui: UI = {
    c,
    change,
    go,
    brief,
    report,
    read: (i) => {
      change((d) => (d.inbox[i].read = true))
      setIndex(i)
      show('read')
    },
    profile: (id) => {
      setIndex(id)
      show('profile')
    },
  }
  const record = replay ?? c.battle
  if (record)
    return (
      <Live
        record={{ ...record, rules: record.rules ?? '0.6.5' }}
        replay={!!replay}
        save={(record) => change((d) => (d.battle = record))}
        finish={(b) => {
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
  const unread = c.inbox.filter((m) => !m.read).length
  const Screen = pages[page]
  const s = c.team.find((t) => t.id === index),
    msg = c.inbox[index],
    cost = payroll(c)
  const close = () => show(undefined)
  function dialog(title: string, children: ReactNode) {
    return (
      <Modal close={close} title={title}>
        {children}
      </Modal>
    )
  }
  const end = bankrupt(c)
  return (
    <>
      {drawer && <div className="veil" onClick={() => open(false)} />}
      <aside className={drawer ? 'nav shown' : 'nav'}>
        <button className="brand" onClick={() => go('Overview')}>
          <img src="/crest.svg" alt="" />
          <span>
            Blackridge<small>PMC Manager · v0.6.10</small>
          </span>
        </button>
        <button aria-label="Close menu" className="icon mobile close" onClick={() => open(false)}>
          <X />
        </button>
        <nav>
          {groups.map(([name, links]) => (
            <div key={name}>
              <label>{name}</label>
              {links.map(([p, Icon]) => (
                <button
                  key={p}
                  className={(r ? 'Reports' : job ? 'Contracts' : page) === p ? 'selected' : ''}
                  onClick={() => go(p)}
                >
                  <Icon />
                  {p}
                  {p === 'Inbox' && unread > 0 && <span className="badge">{unread}</span>}
                  {p === 'Contracts' && <span className="navcount">3</span>}
                </button>
              ))}
            </div>
          ))}
          <div className="sandboxNav">
            <button className="gold" onClick={() => (location.hash = 'playground')}>
              <Swords />
              Playground
            </button>
          </div>
        </nav>
        <div className="bottom">
          <button
            onClick={() => {
              show('manual')
              open(false)
            }}
          >
            <BookOpen />
            Field manual
          </button>
          <button
            onClick={() => {
              show('settings')
              open(false)
            }}
          >
            <Settings />
            Settings
          </button>
        </div>
      </aside>
      <div className="body">
        <header>
          <button className="icon mobile" aria-label="Menu" onClick={() => open(true)}>
            <Menu />
          </button>
          <div className="day">
            <CalendarDays />
            <div>
              <label>Day {String(c.day).padStart(2, '0')}</label>
              <b>{date(c.day)}</b>
            </div>
          </div>
          <span className="spacer" />
          <button className="topMetric" onClick={() => go('Finances')}>
            <Wallet />
            <div>
              <label>Balance</label>
              <b>{cash(c.funds)}</b>
            </div>
          </button>
          <button
            className="topMetric reputation"
            onClick={() => go('Reports')}
            title={c.rep + ' reputation points'}
          >
            <Medal />
            <div>
              <label>Reputation</label>
              <Stars rep={c.rep} />
            </div>
          </button>
          <button className="primary" disabled={end} onClick={() => show('advance')}>
            Advance day
            <ChevronsRight />
          </button>
        </header>
        <main>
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
            <h2>
              {job
                ? 'Operation ' + job.name
                : r
                  ? 'After-action report'
                  : page === 'Overview'
                    ? 'Command overview'
                    : page}
            </h2>
            <span className="spacer" />
            {page === 'Overview' && !job && !r ? (
              <div className="sector">
                <MapPin size={16} />
                Vardania <span>/</span> Northern Sector
              </div>
            ) : (
              <small className="tablet">{saved ? 'Autosaved' : 'Session only'}</small>
            )}
          </div>
          {!saved && (
            <p className="red">Storage is unavailable. Keep this tab open to retain progress.</p>
          )}
          {end && !r ? (
            <section className="panel padding flow">
              <h2>Company dissolved</h2>
              <p>
                {c.funds < 0
                  ? 'The company ran out of funds.'
                  : 'No personnel remain and the company cannot afford a recruit.'}{' '}
                You secured {c.victories} contracts in {c.day - 1} days.
              </p>
              <button className="primary" onClick={() => show('reset')}>
                New campaign
              </button>
              <Reports ui={ui} />
            </section>
          ) : job ? (
            <Planning
              ui={ui}
              m={job}
              launch={(plan) => {
                brief(undefined)
                change(
                  (d) =>
                    (d.battle = {
                      rules: currentRules,
                      plan: structuredClone(plan),
                      tick: 0,
                      commands: [],
                    }),
                )
              }}
            />
          ) : r ? (
            <Debrief ui={ui} r={r} replay={() => setReplay(r.record)} />
          ) : (
            <Screen key={c.day} ui={ui} />
          )}
        </main>
      </div>
      {modal === 'profile' && s && dialog('Personnel file', <Profile ui={ui} s={s} />)}
      {modal === 'read' &&
        msg &&
        dialog(
          'Inbox',
          <>
            <label className="gold">
              {msg.link} · {date(msg.day)}
            </label>
            <h3>{msg.title}</h3>
            <p>{msg.body}</p>
            <button className="primary" onClick={() => go(msg.link)}>
              Open {msg.link.toLowerCase()} <ArrowRight />
            </button>
          </>,
        )}
      {modal === 'manual' &&
        dialog(
          'Field manual',
          <>
            <h3>Build Blackridge</h3>
            <p>
              Start with a pair of founders. Open a contract, choose your field team and deploy. The goal
              is to reach five stars while staying solvent. Every 30 reputation points unlock another
              rank and larger contracts. You can keep playing after rank five.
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
              withdrawal ends the mission without payment when acknowledged. Space pauses the simulation.
              Choose Soldier for a close-up, Director to follow the action or Map for the whole
              battlefield. Select a figure or roster name to follow that soldier. Scroll or pinch to zoom
              and drag to pan. The droplet button hides blood and limb loss without changing injuries.
            </p>
            <h3>Battlefield playground</h3>
            <p>
              Test a matchup without risking your company. Edit cover on the map and choose each team's
              approach, training and equipment. Select a soldier to change their temperament, assign a
              partner or choose a preferred role. The inspector opens with the leader selected. Pick
              another name, tap a map figure or use the arrows to switch soldiers. In Intent, choose a
              second soldier under Compare to see both at the same time. Switch to Roster for the field
              log and score.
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
              recovers. The permanent channel remains after recovery. Prior channel in the table shows
              how far a later shot traveled through it without losing energy. Expand Plate integrity to
              compare both plates at the current battle time.
            </p>
            <h3>Follow a magazine</h3>
            <p>
              Open Shots and choose Weapon. Each magazine keeps its original team, roster position and
              letter even when a teammate takes it. G03-A is Gold 03’s first magazine. Round numbers
              count from the first cartridge fed. The chamber holds one round separately. An early reload
              can leave a full magazine and one round from the previous magazine in the chamber.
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
              loose debris. A blind hole leaves material behind it. Select a piece to inspect the round’s
              energy loss or replay the collapse that released it.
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
              that have yielded. Their permanent bend remains even as the load changes. An overloaded
              section may buckle after a delay. Losing either end support drops a roof strip and takes
              its weight off the wall. Falling pieces tumble, collide, dislodge earlier debris and can
              interrupt a soldier’s aim. Bullets can set resting pieces in motion again. Rubble slows
              movement.
            </p>
            <h3>Wounds and first aid</h3>
            <p>
              Soldiers carry one dressing each. They can treat themselves or move to help nearby
              casualties when they feel safe. Incoming fire may interrupt treatment. A stabilized
              casualty stops bleeding and stays out of action. Select a name in playground results to
              review wounds and replay treatment. Select a name before deployment in the playground to
              rotate the figure and inspect its gear.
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
              Start new campaign
            </button>
          </>,
        )}
      {modal === 'reset' &&
        dialog(
          'Start a new campaign?',
          <>
            <p>This replaces your current company, including its personnel, history and replays.</p>
            <div className="actions">
              <button className="secondary" onClick={close}>
                Cancel
              </button>
              <button
                className="primary"
                onClick={() => {
                  setCompany(createCompany())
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
              Rest the company for one day. Today’s offers will expire. Wounded operators recover a day
              and healthy trainees progress toward their next improvement.
            </p>
            <div className="row">
              Pay & training <span className="spacer" />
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
                  go('Overview')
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
