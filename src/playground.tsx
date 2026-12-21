import { useEffect, useState, type MouseEvent, type CSSProperties } from 'react'
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Dices,
  Play,
  RotateCcw,
  Shuffle,
  Shield,
  Users,
  Plus,
  Minus,
  RefreshCw,
} from 'lucide-react'
import {
  attributes,
  clock,
  missions,
  random,
  soldier,
  weapons,
  type Plan,
  type Route,
  type Temperament,
} from './model'
import { Avatar, Modal, modes } from './ui'
import { Live } from './live'
import { Inspection } from './inspection'
import { Preview } from './view'
import { arena, elevation, fits, piece, type Placement } from './arena'
import { condition, injuryName } from './care'
import { hz, type Event, type Battle, type Unit } from './sim'
import './playground.css'

const maps = [
  ['Karsk Valley', 'Open fields · Farmhouses'],
  ['Lesna Depot', 'Freight yard · Barricades'],
  ['Drava Pass', 'Woodland · Elevated ridges'],
  ['Belov Mill', 'Interior · Multiple entrances'],
]
const objectives = ['Capture', 'Defense', 'Elimination'] as const
const rules = [
  'Control A alone for 12 seconds or defeat the opposing force.',
  'Gold defends A for one minute. Red needs 12 seconds of uncontested control.',
  'Take the opposing force out of action before 02:15. No capture zone.',
]
const routes: Route[] = ['North', 'Center', 'South']
const traits: Temperament[] = ['Methodical', 'Assertive', 'Watchful']
const levels = ['Recruit', 'Regular', 'Veteran', 'Elite']
type Slot = { face: number; level: number; gun: number; plates: boolean; trait: Temperament }
type Squad = { roster: Slot[]; route: Route; order: (typeof modes)[number] }
interface Setup {
  placements?: Placement[]
  map: number
  objective: number
  seed: number
  teams: [Squad, Squad]
}
const key = 'blackridge.playground.v2'
const teamName = ['Gold', 'Red']
function slot(i: number, side: number): Slot {
  const face = (side * 8 + i) % 16
  return { face, level: 1, gun: [1, 0, 3, 2][i % 4], plates: i === 0, trait: traits[i % 3] }
}
function defaults(): Setup {
  const squad = (side: number): Squad => ({
    roster: Array.from({ length: 4 }, (_, i) => slot(i, side)),
    route: 'Center',
    order: 'Balanced',
  })
  return { map: 3, objective: 0, seed: 42817, teams: [squad(0), squad(1)] }
}
function restore() {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as Setup) ?? defaults()
  } catch {
    return defaults()
  }
}
function member(config: Slot, side: number) {
  const s = soldier(config.face)
  const rng = random(122 + config.face * 813)
  for (const k of attributes) s.stats[k] = [7, 11, 14, 17][config.level] + Math.floor(rng() * 4)
  s.ops = [0, 4, 12, 28][config.level]
  s.gun = config.gun
  s.plates = config.plates
  s.temperament = config.trait
  s.id += side * 100
  return s
}
function toPlan(settings: Setup): Plan {
  const { teams, map, objective, seed } = settings
  const [a, b] = teams
  return {
    placements: settings.placements,
    mission: {
      ...missions(1, 0, seed)[0],
      seed,
      map,
      defend: objective === 1,
      count: b.roster.length,
      name: maps[map][0],
    },
    team: a.roster.map((s) => member(s, 0)),
    reserve: 0,
    route: a.route,
    start: a.order,
    adversary: { team: b.roster.map((s) => member(s, 1)), route: b.route, start: b.order },
    elimination: objective === 2,
  }
}
function randomSeed() {
  return Math.floor(Math.random() * 999999) + 1
}
function Team({ squad, side, change }: { squad: Squad; side: number; change: (s: Squad) => void }) {
  const { roster, route, order } = squad
  const [editing, edit] = useState<number>()
  const selected = editing == null ? undefined : roster[editing]
  const operator = selected && member(selected, side)
  function update(index: number, values: Partial<Slot>) {
    change({ ...squad, roster: roster.map((p, i) => (i === index ? { ...p, ...values } : p)) })
  }
  const same = roster.every((p) => p.level === roster[0].level)
  return (
    <section className={'panel force team' + side}>
      <div className="panelTitle">
        <span className="flag" />
        <h3>{teamName[side]} team</h3>
        <span className="spacer" />
        <button
          className="icon"
          aria-label={'Remove ' + teamName[side] + ' soldier'}
          disabled={roster.length === 1}
          onClick={() => change({ ...squad, roster: roster.slice(0, -1) })}
        >
          <Minus />
        </button>
        <b>{roster.length}</b>
        <button
          className="icon"
          aria-label={'Add ' + teamName[side] + ' soldier'}
          disabled={roster.length === 12}
          onClick={() => {
            const s = slot(roster.length, side)
            while (roster.some((p) => p.face === s.face)) s.face = (s.face + 1) % 16
            if (same) s.level = roster[0].level
            change({ ...squad, roster: [...roster, s] })
          }}
        >
          <Plus />
        </button>
      </div>
      <div className="forceSettings">
        <label>
          Training
          <select
            value={same ? String(roster[0].level) : ''}
            onChange={(e) =>
              change({ ...squad, roster: roster.map((p) => ({ ...p, level: +e.target.value })) })
            }
          >
            <option value="" disabled>
              Mixed
            </option>
            {levels.map((l, i) => (
              <option key={l} value={i}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Approach
          <select value={route} onChange={(e) => change({ ...squad, route: e.target.value as Route })}>
            {routes.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label>
          Doctrine
          <select
            value={order}
            onChange={(e) => change({ ...squad, order: e.target.value as Squad['order'] })}
          >
            {modes.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
      </div>
      {roster.map((p, i) => {
        const s = member(p, side)
        return (
          <div key={i} className="row">
            <button className="member" onClick={() => edit(i)}>
              <Avatar s={s} />
              <div className="name">
                <b>{s.name}</b>
                <small>
                  {i === 0 ? 'Leader · ' : ''}
                  {levels[p.level]}
                </small>
              </div>
              <ChevronDown size={15} />
            </button>
            <select
              aria-label={s.name + ' weapon'}
              value={p.gun}
              onChange={(e) => update(i, { gun: +e.target.value })}
            >
              {weapons.map((w, id) => (
                <option key={w.name} value={id}>
                  {w.name}
                </option>
              ))}
            </select>
            <button
              className={'icon plate ' + (p.plates ? 'armored' : '')}
              title={p.plates ? 'Unequip vest' : 'Equip vest'}
              aria-label={s.name + ' vest'}
              aria-pressed={p.plates}
              onClick={() => update(i, { plates: !p.plates })}
            >
              <Shield />
            </button>
          </div>
        )
      })}
      {selected && operator && editing != null && (
        <Modal title="Edit soldier" close={() => edit(undefined)}>
          <Inspection operator={operator} leader={editing === 0} side={side} />
          <div className="editSettings">
            <div className="profile">
              <Avatar s={operator} />
              <div>
                <h3>{operator.name}</h3>
                <p>
                  {operator.origin} · {operator.ops} deployments
                </p>
              </div>
            </div>
            <div className="field">
              <label htmlFor="identity">Operator</label>
              <select
                id="identity"
                value={selected.face}
                onChange={(e) => update(editing, { face: +e.target.value })}
              >
                {Array.from({ length: 16 }, (_, i) => (
                  <option
                    key={i}
                    value={i}
                    disabled={roster.some((p, j) => j !== editing && p.face === i)}
                  >
                    {soldier(i).name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="training">Training</label>
              <select
                id="training"
                value={selected.level}
                onChange={(e) => update(editing, { level: +e.target.value })}
              >
                {levels.map((l, i) => (
                  <option key={l} value={i}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="personality">Personality</label>
              <select
                id="personality"
                value={selected.trait}
                onChange={(e) => update(editing, { trait: e.target.value as Temperament })}
              >
                {traits.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="inspectWeapon">Weapon</label>
              <select
                id="inspectWeapon"
                value={selected.gun}
                onChange={(e) => update(editing, { gun: +e.target.value })}
              >
                {weapons.map((w, i) => (
                  <option key={w.name} value={i}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              className="text"
              aria-pressed={selected.plates}
              onClick={() => update(editing, { plates: !selected.plates })}
            >
              <Shield size={15} />
              {selected.plates ? 'Remove vest' : 'Equip vest'}
            </button>
            <div className="stats">
              {attributes.map((k) => (
                <div key={k}>
                  {k}
                  <b>{operator.stats[k]}</b>
                </div>
              ))}
            </div>
            {editing !== 0 && (
              <button
                className="secondary"
                onClick={() => {
                  change({ ...squad, roster: [selected, ...roster.filter((_, i) => i !== editing)] })
                  edit(0)
                }}
              >
                <ChevronUp />
                Make team leader
              </button>
            )}
            <button className="primary" onClick={() => edit(undefined)}>
              Done
            </button>
          </div>
        </Modal>
      )}
    </section>
  )
}
const tools = [
  ['crate', 'Crate'],
  ['horizontal', 'Wall ↔'],
  ['vertical', 'Wall ↕'],
] as const
function Terrain({ plan, change }: { plan: Plan; change: (placements: Placement[]) => void }) {
  const [tool, select] = useState<Placement['shape']>()
  const [cursor, hover] = useState<Placement>()
  const [notice, hint] = useState('')
  const placed = plan.placements ?? []
  const map = plan.mission.map
  const boxes = arena(map, placed)
  function position(e: MouseEvent<HTMLDivElement>): Placement {
    const bounds = e.currentTarget.getBoundingClientRect()
    const x = Math.round(((e.clientX - bounds.left) / bounds.width) * 100)
    const raw = ((e.clientY - bounds.top) / bounds.height) * 70
    let y = raw
    for (let i = 0; i < 9; i++) y = raw + elevation(map, x, y)
    return { x, y: Math.round(y), shape: tool! }
  }
  function marker(p: Placement): CSSProperties {
    const box = piece(p)
    return {
      left: p.x + '%',
      top: ((p.y - elevation(map, p.x, p.y)) * 100) / 70 + '%',
      width: box.w + '%',
      height: (box.d * 100) / 70 + '%',
    }
  }
  function place(p: Placement) {
    if (placed.length >= 16) {
      hint('Remove an object to make space.')
      return
    }
    if (!fits(boxes, piece(p))) {
      hint('Leave room around cover, spawns and objective centers.')
      return
    }
    change([...placed, p])
    hint('')
  }
  return (
    <div className="terrain">
      <div
        className={'testMap ' + (tool ? 'placing' : '')}
        onMouseMove={tool ? (e) => hover(position(e)) : undefined}
        onMouseLeave={() => hover(undefined)}
        onClick={tool ? (e) => place(position(e)) : undefined}
      >
        <Preview plan={plan} />
        {tool &&
          placed.map((p, i) => (
            <button
              key={i}
              className="mark"
              style={marker(p)}
              aria-label={'Remove cover ' + (i + 1)}
              title="Remove this object"
              onClick={(e) => {
                e.stopPropagation()
                hint('')
                change(placed.filter((_, j) => i !== j))
              }}
            >
              ×
            </button>
          ))}
        {tool && cursor && cursor.shape === tool && (
          <div
            style={marker(cursor)}
            className={'ghost ' + (placed.length === 16 || !fits(boxes, piece(cursor)) ? 'blocked' : '')}
          />
        )}
      </div>
      <div className="coverTools">
        <button
          className="text gold"
          aria-expanded={!!tool}
          onClick={() => {
            select(tool ? undefined : 'crate')
            hint('')
            hover(undefined)
          }}
        >
          {tool ? 'Done' : 'Edit cover'}
        </button>
        {tool ? (
          <>
            <div className="segments">
              {tools.map(([key, label]) => (
                <button
                  key={key}
                  className={key === tool ? 'on' : ''}
                  onClick={() => {
                    select(key)
                    hint('')
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              className="text"
              disabled={!placed.length}
              onClick={() => {
                hint('')
                change([])
              }}
            >
              Clear
            </button>
          </>
        ) : (
          <small>
            {placed.length
              ? placed.length + ' placed · Changing terrain resets cover'
              : 'Place crates and barricades on the map'}
          </small>
        )}
      </div>
      {tool && (
        <div className="coverHint" role="status">
          {placed.length}/16 · {notice || 'Tap to place. Select a marked object to remove it.'}
        </div>
      )}
    </div>
  )
}
function SoldierReport({
  u,
  b,
  close,
  review,
}: {
  u: Unit
  b: Battle
  close: () => void
  review: (e: Event) => void
}) {
  const moments = b.events.filter((e) => e.subject === u.s.id)
  return (
    <Modal title="Soldier report" close={close}>
      <div className="profile">
        <Avatar s={u.s} />
        <div>
          <h3>{u.s.name}</h3>
          <p>
            {teamName[u.side]} · {u.trait} · {weapons[u.s.gun].name}
          </p>
        </div>
      </div>
      <div className="reportStats">
        <div>
          <label>Condition</label>
          <b className={u.dead ? 'red' : u.injury ? 'gold' : 'green'}>{condition(u)}</b>
        </div>
        <div>
          <label>Shots on target</label>
          <b>
            {u.hits} / {u.shots}
          </b>
        </div>
        <div>
          <label>Blood remaining</label>
          <b>{u.dead ? '—' : Math.round(u.blood) + '%'}</b>
        </div>
        <div>
          <label>Teammates stabilized</label>
          <b>{u.helped}</b>
        </div>
      </div>
      {!!u.wounds.length && (
        <section>
          <label>Injuries</label>
          {u.wounds.map((w, i) => (
            <div className="row wound" key={i}>
              <small>{clock(w.time)}</small>
              <b>{injuryName(w)}</b>
              <span className="spacer" />
              <small className={w.dressed ? 'green' : 'red'}>
                {w.blunt
                  ? 'Plate stopped round'
                  : u.lost && u.lost === w.limb && i === u.wounds.length - 1
                    ? 'Limb lost'
                    : w.dressed
                      ? 'Dressed'
                      : w.bleed > 1
                        ? 'Severe bleeding'
                        : 'Bleeding'}
              </small>
            </div>
          ))}
        </section>
      )}
      {moments.length > 0 && (
        <section>
          <label>Replay a moment</label>
          {moments.map((e, i) => (
            <button key={i} className="row moment" onClick={() => review(e)}>
              <Play size={13} />
              <small>{clock(e.time)}</small>
              {e.text}
            </button>
          ))}
        </section>
      )}
    </Modal>
  )
}
function Results({ battle: b, review }: { battle: Battle; review: (event: Event) => void }) {
  const [inspected, show] = useState<Unit>()
  const winner = b.outcome === 'Secured' ? 'Gold wins' : b.outcome === 'Defeated' ? 'Red wins' : 'Draw'
  return (
    <div className="flow">
      <div className="labTitle">
        <div>
          <label className="gold">Simulation complete · {clock(b.time)}</label>
          <h2>{winner}</h2>
        </div>
        <p>
          {b.progress.some((p) => p >= 11.999)
            ? 'Zone captured'
            : b.time >= b.duration
              ? 'Time expired'
              : 'Opposing force incapacitated'}
        </p>
      </div>
      <small className="reportHint">
        Select a soldier for injuries, field care and individual replays.
      </small>
      {inspected && <SoldierReport b={b} u={inspected} review={review} close={() => show(undefined)} />}
      <div className="grid">
        {[0, 1].map((side) => {
          const units = b.units.filter((u) => u.side === side)
          return (
            <section key={side} className={'panel force team' + side}>
              <div className="panelTitle">
                <span className="flag" />
                <h3>{teamName[side]} team</h3>
                <span className="spacer" />
                <small>
                  {units.filter((u) => !u.down).length} active · {units.filter((u) => u.dead).length}{' '}
                  killed
                </small>
              </div>
              {units.map((u) => (
                <button onClick={() => show(u)} key={u.s.id} className="row reportRow">
                  <Avatar s={u.s} />
                  <div className="name">
                    <b>{u.s.name}</b>
                    <small>
                      Hits {u.hits}/{u.shots} · Jams {u.jams}
                    </small>
                  </div>
                  <span className="spacer" />
                  <div className="name">
                    <b className={u.down ? 'red' : u.injury ? 'gold' : 'green'}>
                      {u.injury ? condition(u) : 'Active'}
                    </b>
                    <small>
                      {u.lost
                        ? 'Lost ' + u.lost
                        : u.wounds.length > 1
                          ? u.wounds.length + ' impacts'
                          : u.wounds[0]
                            ? injuryName(u.wounds[0])
                            : weapons[u.s.gun].name}
                    </small>
                  </div>
                  <ChevronDown size={13} />{' '}
                </button>
              ))}
            </section>
          )
        })}
      </div>
      <section className="panel">
        <div className="panelTitle">
          <h3>Battle log</h3>
          <span className="spacer" />
          <small>Replay a moment at 0.5×</small>
        </div>
        {b.events.map((e, i) => (
          <button key={i} onClick={() => review(e)} className="row moment">
            <Play size={13} />
            <small>{clock(e.time)}</small>
            {e.text}
          </button>
        ))}
      </section>
    </div>
  )
}
export function Playground() {
  const [setup, set] = useState(restore),
    [live, run] = useState<Plan>(),
    [result, end] = useState<Battle>()
  const [moment, review] = useState<Event>()
  const [draft, type] = useState(String(setup.seed))
  const update = (patch: Partial<Setup>) => set({ ...setup, ...patch })
  function seed(n: number) {
    type(String(n))
    update({ seed: n })
  }
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(setup))
    } catch {}
  }, [setup])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [live, result, moment])
  if (moment && result)
    return (
      <Live
        moment={moment}
        record={{
          plan: result.plan,
          tick: Math.max(0, Math.round((moment.time - 3) * hz)),
          commands: [],
        }}
        replay
        save={() => {}}
        finish={() => review(undefined)}
      />
    )
  if (live)
    return (
      <Live
        record={{ plan: live, tick: 0, commands: [] }}
        replay={false}
        save={() => {}}
        finish={(battle) => {
          run(undefined)
          end(battle.outcome ? battle : undefined)
        }}
        leave={() => {
          run(undefined)
          end(undefined)
        }}
      />
    )
  const plan = toPlan(setup)
  return (
    <div className="playground">
      <header>
        <button
          className="text"
          onClick={() => {
            if (result) end(undefined)
            else location.hash = ''
          }}
        >
          <ArrowLeft />
          {result ? 'Edit setup' : 'Back to command'}
        </button>
        <span className="spacer" />
        <div className="seed">
          <label htmlFor="seed">Seed</label>
          <input
            id="seed"
            value={draft}
            inputMode="numeric"
            disabled={!!result}
            onBlur={() => type(String(setup.seed))}
            onChange={(e) => {
              const text = e.target.value.replace(/\D/g, '').slice(0, 9)
              type(text)
              if (text) update({ seed: +text })
            }}
          />
          {!result && (
            <button
              className="icon"
              aria-label="Random seed"
              title="Random seed"
              onClick={() => seed(randomSeed())}
            >
              <Dices />
            </button>
          )}
        </div>
        {result && (
          <button
            className="secondary"
            onClick={() => {
              const n = randomSeed()
              seed(n)
              run(toPlan({ ...setup, seed: n }))
            }}
          >
            <Shuffle />
            New seed
          </button>
        )}
        <button className="primary" onClick={() => run(plan)}>
          {result ? <RotateCcw /> : <Play />}
          {result ? 'Rematch' : 'Start battle'}
        </button>
      </header>
      <main>
        {result ? (
          <Results battle={result} review={review} />
        ) : (
          <>
            <div className="labTitle">
              <div>
                <h2>Battlefield playground</h2>
                <p>Simulate a match without affecting your company. Repeat a seed to compare changes.</p>
              </div>
              <button
                className="text"
                onClick={() => {
                  set(defaults())
                  type(String(defaults().seed))
                }}
              >
                <RefreshCw size={14} />
                Reset setup
              </button>
            </div>
            <section className="panel scenario">
              <Terrain key={setup.map} plan={plan} change={(placements) => update({ placements })} />
              <div className="scenarioControls">
                <label htmlFor="terrain">Terrain</label>
                <select
                  id="terrain"
                  value={setup.map}
                  onChange={(e) => update({ map: +e.target.value, placements: [] })}
                >
                  {maps.map(([name, text], i) => (
                    <option key={i} value={i}>
                      {name} — {text}
                    </option>
                  ))}
                </select>
                <label>Objective</label>
                <div className="segments">
                  {objectives.map((o, i) => (
                    <button
                      className={setup.objective === i ? 'on' : ''}
                      key={o}
                      onClick={() => update({ objective: i })}
                    >
                      {o}
                    </button>
                  ))}
                </div>
                <p>{rules[setup.objective]}</p>
              </div>
            </section>
            <div className="labHelp">
              <Users size={15} />
              Select a soldier to change their identity, training or leadership. <Shield size={14} />
              Toggle body armor.
            </div>
            <div className="grid">
              {setup.teams.map((s, i) => (
                <Team
                  key={i}
                  squad={s}
                  side={i}
                  change={(team) => {
                    const teams: [Squad, Squad] = [...setup.teams]
                    teams[i] = team
                    update({ teams })
                  }}
                />
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  )
}
