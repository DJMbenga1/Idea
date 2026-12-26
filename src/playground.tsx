import { circleBrief, routeAssignments, routeRisk, type Assignment } from './missionRoute'
import { operationReturn } from './operations'
import { OrderFields, OrderNotes } from './preparation'
import { DeploymentBoard, RouteBrief } from './deploymentBoard'
import { sites, type Site } from './sites'
import { canBuild, playable, terrainFor } from './terrain'
import { deathTime, history } from './fate'
import { fieldLog } from './fieldLog'
import { FieldReview } from './fieldReview'
import { fieldReport } from './warfare'
import { makeIdentity } from './identity'
import { patterns, recentPattern, responses } from './outlook'
import { drillNames, stages } from './drills'
import { routines, linkText } from './links'
import { habits, habitNames, memories, memoryNames } from './impressions'
import { disposition, dimensions, qualities } from './social'
import { fieldConditions, windNames, weathers, crossing } from './weather'
import type { Wind, Weather } from './model'
import { daylight } from './environment'
import { originCall, taskName } from './cooperation'
import { timecode } from './analysis'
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
  UserCheck,
  Users,
  Plus,
  Minus,
  RefreshCw,
  Radio,
  Sun,
  Moon,
  Sunset,
  CloudRain,
  CloudFog,
  CloudSun,
} from 'lucide-react'
import {
  currentRules,
  campaignRules,
  openBattles,
  soldierRole,
  surveyedFields,
  warfareRules,
  warfareVersions,
  livingRules,
  type Rules,
  armies,
  type Soldier,
  attributes,
  last,
  clock,
  soldier,
  arsenalRevision,
  weaponFamily,
  weaponRoles,
  weapons,
  type Plan,
  type Route,
  type Temperament,
} from './model'
import { grenadeKinds } from './ordnance'
import { Avatar, Modal, modes } from './ui'
import { Live } from './live'
import { SoldierName } from './soldierName'
import { Inspection } from './inspection'
import { Preview } from './view'
import { fits, piece, type Placement } from './arena'
import { groundPoint, projectedRow } from './groundProjection'
import { rescueTitle } from './lifeline'
import { drillResult, careHistory } from './triage'
import { lostLimbText } from './body'
import { condition, injuryName } from './care'
import { capital } from './unitText'
import { extendedCaptureTime, hz, type Event, type Battle, type Unit } from './sim'
import './playground.css'

import {
  maps,
  pair,
  promote,
  resize,
  teammate,
  objectives,
  rules,
  routes,
  traits,
  levels,
  type Slot,
  type Squad,
  type Setup,
  teamName,
  slot,
  medicDrill,
  rallyDrill,
  rescueDrill,
  perimeterDrill,
  sixRoles,
  breachDrill,
  triageDrill,
  lifelineDrill,
  member,
  fieldExercise,
  toPlan,
  applyReadiness,
  changeSquad,
} from './scenario'
import { tendencies } from './temperament'
import { personalities } from './judgment'
import { opening, readPlayground, writePlayground, type PlaygroundSetup } from './playgroundSave'
// Every weapon, under the kind of soldier who carries it.
const weaponOptions = weaponRoles.map((role, family) => (
  <optgroup key={role} label={role}>
    {weapons.map((w, id) =>
      weaponFamily(id) === family ? (
        <option key={w.name} value={id}>
          {w.name}
        </option>
      ) : null,
    )}
  </optgroup>
))

function randomSeed() {
  return Math.floor(Math.random() * 999999) + 1
}
const forceNames = { PMC: 'PMC', ...armies }
function Team({
  squad,
  people,
  side,
  change,
  medical,
  newTactics,
  readiness,
  arsenal,
  soldierOrders,
  specialists,
  personal,
  lived,
  relations,
  school,
  outlook,
  newMemories,
  nights,
}: {
  nights: boolean
  outlook: boolean
  newMemories: boolean
  school: boolean
  relations: boolean
  lived: boolean
  newTactics: boolean
  readiness: boolean
  arsenal: boolean
  soldierOrders: boolean
  personal: boolean
  medical: boolean
  specialists: boolean
  squad: Squad
  people: Soldier[]
  side: number
  change: (s: Squad) => void
}) {
  const { roster, route, order } = squad
  const [editing, edit] = useState<number>()
  const [page, showPage] = useState('Operator')
  const pages = ['Operator', 'Team', ...(personal ? ['Personality'] : []), ...(lived ? ['History'] : [])]
  const selected = editing == null ? undefined : roster[editing]
  const operator = editing == null ? undefined : people[editing]
  const force = squad.force ?? (side ? 'USSR' : 'PMC')
  const others = roster.filter((v) => v !== selected)
  const remembered =
    others.find((v) => v.face === selected?.rememberFace) ??
    roster[teammate(roster, editing ?? 0)] ??
    others[0]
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
          onClick={() => change({ ...squad, roster: resize(roster) })}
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
            change({ ...squad, roster: resize(roster, s) })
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
      <details className="fieldNotes teamOptions">
        <summary>{medical && 'Roles, '}command, radio &amp; appearance</summary>
        {medical && (
          <div className="radioSetting">
            <UserCheck size={15} />
            <span>Field medic</span>
            <select
              aria-label={teamName[side] + ' medic'}
              value={roster.findIndex((v) => v.medic)}
              onChange={(e) =>
                change({
                  ...squad,
                  roster: roster.map((v, i) => ({
                    ...v,
                    medic: i === +e.target.value,
                    demolition: i === +e.target.value ? false : v.demolition,
                  })),
                })
              }
            >
              <option value={-1}>None</option>
              {roster.map((v, i) => (
                <option key={i} value={i}>
                  {member(v, side).name}
                </option>
              ))}
            </select>
          </div>
        )}
        {specialists && (
          <div className="radioSetting">
            <UserCheck size={15} />
            <span>Demolition</span>
            <select
              aria-label={teamName[side] + ' demolition'}
              value={roster.findIndex((v) => v.demolition)}
              onChange={(e) =>
                change({
                  ...squad,
                  roster: roster.map((v, i) => ({
                    ...v,
                    demolition: i === +e.target.value,
                    medic: i === +e.target.value ? false : v.medic,
                  })),
                })
              }
            >
              <option value={-1}>None</option>
              {roster.map((v, i) => (
                <option key={i} value={i}>
                  {member(v, side).name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="radioSetting">
          <Users size={15} />
          <span>Coordination</span>
          <select
            aria-label={teamName[side] + ' coordination'}
            value={squad.coordination ?? 'Squad'}
            onChange={(e) => change({ ...squad, coordination: e.target.value as Squad['coordination'] })}
          >
            <option value="Squad">Adaptive squad</option>
            <option value="Pairs">Pairs only</option>
          </select>
        </div>
        {squad.coordination !== 'Pairs' && roster.length > 1 && (
          <div className="radioSetting">
            <UserCheck size={15} />
            <span>Deputy</span>
            <select
              aria-label={teamName[side] + ' deputy'}
              value={roster.findIndex((v, i) => i > 0 && v.deputy)}
              onChange={(e) =>
                change({
                  ...squad,
                  roster: roster.map((v, i) => ({ ...v, deputy: i === +e.target.value })),
                })
              }
            >
              <option value={-1}>Automatic</option>
              {roster.map(
                (v, i) =>
                  i > 0 && (
                    <option key={i} value={i}>
                      {member(v, side).name}
                    </option>
                  ),
              )}
            </select>
          </div>
        )}
        <div className="radioSetting">
          <Radio size={15} />
          <span>Team radio</span>
          <select
            aria-label={teamName[side] + ' radio'}
            value={squad.radio ?? 'Full'}
            onChange={(e) => change({ ...squad, radio: e.target.value as Squad['radio'] })}
          >
            <option value="Full">Reports + cover</option>
            <option value="Reports">Reports only</option>
            <option value="Silent">Radio silence</option>
          </select>
        </div>
        <div className="radioSetting appearanceSetting">
          <Users size={15} />
          <span>Appearance</span>
          <select
            aria-label={teamName[side] + ' appearance'}
            value={force}
            onChange={(e) => change({ ...squad, force: e.target.value as Squad['force'] })}
          >
            {Object.entries(forceNames).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
          <button
            className="secondary"
            aria-label={'Generate ' + teamName[side] + ' appearances'}
            title="Randomize faces and field gear"
            onClick={() => change({ ...squad, appearanceSeed: randomSeed() })}
          >
            <Shuffle size={14} /> Generate
          </button>
        </div>
      </details>
      {roster.map((p, i) => {
        const s = people[i]
        return (
          <div key={i} className="row">
            <button
              className="member"
              title="Edit soldier"
              onClick={() => {
                showPage('Operator')
                edit(i)
              }}
            >
              <Avatar s={s} />
              <div className="name">
                <b>{s.name}</b>
                <small>
                  {[
                    i === 0 ? 'Leader' : squad.coordination !== 'Pairs' && p.deputy && 'Deputy',
                    specialists ? soldierRole(p) : medical && p.medic && 'Medic',
                    !same && levels[p.level],
                    p.role !== 'Flexible' && p.role,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </div>
              <ChevronDown size={15} />
            </button>
            <select
              aria-label={s.name + ' weapon'}
              value={p.gun}
              onChange={(e) => update(i, { gun: +e.target.value })}
            >
              {weaponOptions}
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
                <SoldierName
                  key={operator.id}
                  heading="h3"
                  name={operator.name}
                  onRename={(name) => update(editing, { name })}
                />
                {operator.appearance && <p>{forceNames[force]}</p>}
              </div>
            </div>
            <nav className="segments" aria-label="Soldier settings">
              {pages.map((name) => (
                <button
                  key={name}
                  className={page === name ? 'on' : ''}
                  aria-pressed={page === name}
                  onClick={() => showPage(name)}
                >
                  {name}
                </button>
              ))}
            </nav>
            {page === 'Operator' && (
              <>
                <div className="field">
                  <label htmlFor="identity">Operator</label>
                  <select
                    id="identity"
                    value={selected.face}
                    onChange={(e) => update(editing, { face: +e.target.value, name: undefined })}
                  >
                    {Array.from({ length: 16 }, (_, i) => (
                      <option
                        key={i}
                        value={i}
                        disabled={roster.some((p, j) => j !== editing && p.face === i)}
                      >
                        {roster.find((p) => p.face === i)?.name ?? soldier(i).name}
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
                  <label htmlFor="personality">Temperament</label>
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
                    {weaponOptions}
                  </select>
                </div>
                {arsenal && (
                  <div className="field">
                    <label htmlFor="pouch">Extra grenade</label>
                    <select
                      id="pouch"
                      value={selected.pouch ?? ''}
                      onChange={(e) =>
                        update(editing, { pouch: (e.target.value || undefined) as Slot['pouch'] })
                      }
                    >
                      <option value="">None</option>
                      {grenadeKinds.map(
                        (g) =>
                          g.kind !== 'frag' &&
                          g.kind !== 'smoke' && (
                            <option key={g.kind} value={g.kind}>
                              {g.name}
                            </option>
                          ),
                      )}
                    </select>
                  </div>
                )}
                {readiness && (
                  <>
                    <div className="field">
                      <label htmlFor="supply">Ammunition</label>
                      <select
                        id="supply"
                        value={selected.supply ?? 'Standard'}
                        onChange={(e) => update(editing, { supply: e.target.value as Slot['supply'] })}
                      >
                        <option value="Standard">5 full magazines</option>
                        <option value="Short">9 rounds + 1 spare</option>
                        <option value="Last">1 full magazine</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="fitting">Weapon fitting</label>
                      <select
                        id="fitting"
                        value={selected.fitting ?? 'Standard'}
                        onChange={(e) => update(editing, { fitting: e.target.value as Slot['fitting'] })}
                      >
                        <option value="Standard">Standard</option>
                        <option value="Optic">4× optic</option>
                        <option value="Brake">Muzzle brake</option>
                      </select>
                    </div>
                  </>
                )}
                {soldierOrders && (
                  <details className="fieldNotes preparation">
                    <summary>
                      Soldier orders · {selected.preparation?.pace ?? 'Normal'} /{' '}
                      {selected.preparation?.fire ?? 'Adaptive'}
                    </summary>
                    <div className="prepGrid">
                      <label>Pace / fire</label>
                      <OrderFields
                        name={operator.name}
                        order={selected.preparation}
                        change={(preparation) => update(editing, { preparation })}
                      />
                    </div>
                    <OrderNotes />
                  </details>
                )}
                <button
                  className="text"
                  aria-pressed={selected.plates}
                  onClick={() => update(editing, { plates: !selected.plates })}
                >
                  <Shield size={15} />
                  {selected.plates ? 'Remove vest' : 'Equip vest'}
                </button>
                <p className="personalityNote">
                  {newTactics ? tendencies[selected.trait] : personalities[selected.trait]}
                </p>
                {editing !== 0 && (
                  <button
                    className="secondary"
                    onClick={() => {
                      change({ ...squad, roster: promote(roster, editing) })
                      edit(0)
                    }}
                  >
                    <ChevronUp />
                    Make team leader
                  </button>
                )}
              </>
            )}
            {page === 'Team' && (
              <>
                <div className="pairEditor">
                  <div className="field">
                    <label htmlFor="buddy">Partner</label>
                    <select
                      id="buddy"
                      value={teammate(roster, editing)}
                      onChange={(e) =>
                        change({ ...squad, roster: pair(roster, editing, +e.target.value) })
                      }
                    >
                      <option value={-1}>Unpaired</option>
                      {roster.map((v, i) =>
                        i === editing ? null : (
                          <option key={i} value={i}>
                            {member(v, side).name}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="role">Team preference</label>
                    <select
                      id="role"
                      value={selected.role ?? 'Flexible'}
                      onChange={(e) => update(editing, { role: e.target.value as Slot['role'] })}
                    >
                      <option>Flexible</option>
                      <option>Mover</option>
                      <option>Guard</option>
                    </select>
                  </div>
                  {school ? (
                    <>
                      <div className="field">
                        <label htmlFor="drill">Prepared drill</label>
                        <select
                          id="drill"
                          value={selected.drill ?? ''}
                          onChange={(e) =>
                            update(editing, { drill: (e.target.value || undefined) as Slot['drill'] })
                          }
                        >
                          <option value="">None</option>
                          {drillNames.map((d) => (
                            <option key={d}>{d}</option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor="proficiency">Drill level</label>
                        <select
                          disabled={!selected.drill}
                          id="proficiency"
                          value={selected.proficiency ?? 1}
                          onChange={(e) =>
                            update(editing, { proficiency: +e.target.value as Slot['proficiency'] })
                          }
                        >
                          {stages.slice(1).map((s, i) => (
                            <option key={s} value={i + 1}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  ) : (
                    squad.radio &&
                    squad.radio !== 'Full' && <p>Partner support needs Reports + cover.</p>
                  )}
                </div>
                <details className="fieldNotes">
                  <summary>Attributes</summary>
                  <div className="stats">
                    {attributes.map((k) => (
                      <div key={k}>
                        {k}
                        <b>{operator.stats[k]}</b>
                      </div>
                    ))}
                  </div>
                </details>
              </>
            )}
            {page === 'Personality' && (
              <>
                {readiness && (
                  <div className="field">
                    <label htmlFor="morale">Morale</label>
                    <select
                      id="morale"
                      value={selected.morale ?? 85}
                      onChange={(e) => update(editing, { morale: +e.target.value })}
                    >
                      {[15, 35, 55, 70, 85, 100].map((n) => (
                        <option key={n} value={n}>
                          {n}%
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <section className="personalityEdit">
                  <div>
                    <b>Personality</b>
                    <button
                      onClick={() =>
                        update(editing, {
                          character: undefined,
                          confidence: undefined,
                          attachment: undefined,
                          habit: undefined,
                          memory: undefined,
                          routine: undefined,
                          rememberFace: undefined,
                          drill: undefined,
                          debt: undefined,
                          watch: undefined,
                          outlook: undefined,
                          proficiency: undefined,
                        })
                      }
                    >
                      Reset
                    </button>
                  </div>
                  {dimensions.map((key) => {
                    const scores = selected.character ?? disposition(operator)
                    return (
                      <label key={key} title={qualities[key][2]}>
                        {key}
                        <input
                          type="range"
                          aria-label={key}
                          min={5}
                          max={95}
                          value={scores[key]}
                          onChange={(e) =>
                            update(editing, { character: { ...scores, [key]: +e.target.value } })
                          }
                        />
                        <b>{scores[key]}</b>
                      </label>
                    )
                  })}
                  {teammate(roster, editing) !== -1 && (
                    <>
                      <label>
                        Partner trust
                        <input
                          type="range"
                          aria-label="Partner trust"
                          min={5}
                          max={95}
                          value={selected.confidence ?? 65}
                          onChange={(e) => update(editing, { confidence: +e.target.value })}
                        />
                        <b>{selected.confidence ?? 65}</b>
                      </label>
                      <label>
                        Partner bond
                        <input
                          type="range"
                          aria-label="Partner bond"
                          min={0}
                          max={100}
                          value={selected.attachment ?? 65}
                          onChange={(e) => update(editing, { attachment: +e.target.value })}
                        />
                        <b>{selected.attachment ?? 65}</b>
                      </label>
                      <small>
                        How {last(operator)} sees {last(member(roster[teammate(roster, editing)], side))}
                        .
                      </small>
                    </>
                  )}
                </section>
              </>
            )}
            {page === 'History' && (
              <div className="historyEditor">
                {readiness && (
                  <>
                    <div className="field">
                      <label htmlFor="careerKills">Career kills</label>
                      <select
                        id="careerKills"
                        value={selected.careerKills ?? 0}
                        onChange={(e) => update(editing, { careerKills: +e.target.value })}
                      >
                        {[0, 3, 6, 12, 20].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
                {nights && (
                  <>
                    <div className="field">
                      <label htmlFor="sleepDebt">Sleep debt</label>
                      <select
                        id="sleepDebt"
                        value={selected.debt ?? 0}
                        onChange={(e) => update(editing, { debt: +e.target.value })}
                      >
                        {Array.from({ length: 9 }, (_, i) => (
                          <option value={i} key={i}>
                            {i ? i + ' h owed' : 'Rested'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="watchPartner">Morning watch</label>
                      <select
                        id="watchPartner"
                        value={selected.watch && remembered ? 'paired' : 'solo'}
                        disabled={!remembered}
                        onChange={(e) => update(editing, { watch: e.target.value === 'paired' })}
                      >
                        <option value="solo">No relief</option>
                        <option value="paired">Teammate covered</option>
                      </select>
                    </div>
                  </>
                )}
                {outlook && (
                  <div className="field">
                    <label htmlFor="outlook">Outlook</label>
                    <select
                      id="outlook"
                      value={selected.outlook ?? ''}
                      title={
                        selected.outlook
                          ? responses[selected.outlook]
                          : 'A prior experience at this location'
                      }
                      onChange={(e) =>
                        update(editing, { outlook: (e.target.value || undefined) as Slot['outlook'] })
                      }
                    >
                      <option value="">No prior experience</option>
                      {patterns
                        .filter((kind) => newMemories || !recentPattern(kind))
                        .map((kind) => (
                          <option
                            value={kind}
                            key={kind}
                            disabled={!remembered && (kind === 'Doubt' || kind === 'Safe hands')}
                          >
                            {kind}
                            {kind === 'Doubt' || kind === 'Safe hands' ? ' · teammate' : ''}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
                <div className="field">
                  <label htmlFor="habit">Field habit</label>
                  <select
                    id="habit"
                    value={selected.habit ?? ''}
                    onChange={(e) =>
                      update(editing, { habit: (e.target.value || undefined) as Slot['habit'] })
                    }
                  >
                    <option value="">None</option>
                    {habitNames.map((h) => (
                      <option key={h}>{h}</option>
                    ))}
                  </select>
                </div>
                {selected.habit && <small>{habits[selected.habit].effect}</small>}
                {remembered && (
                  <>
                    <div className="field">
                      <label htmlFor="memoryPeer">{relations ? 'Teammate' : 'Memory of'}</label>
                      <select
                        id="memoryPeer"
                        value={remembered.face}
                        onChange={(e) => update(editing, { rememberFace: +e.target.value })}
                      >
                        {others.map((v) => (
                          <option key={v.face} value={v.face}>
                            {member(v, side).name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="incident">Past incident</label>
                      <select
                        id="incident"
                        value={
                          selected.rememberFace == null || selected.rememberFace === remembered.face
                            ? (selected.memory ?? '')
                            : ''
                        }
                        onChange={(e) =>
                          update(editing, {
                            memory: (e.target.value || undefined) as Slot['memory'],
                            rememberFace: remembered.face,
                          })
                        }
                      >
                        <option value="">None</option>
                        {memoryNames
                          .filter((k) => k !== 'Witnessed loss')
                          .map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                      </select>
                    </div>
                    {relations && (
                      <div className="field">
                        <label htmlFor="routine">Off duty</label>
                        <select
                          id="routine"
                          title={
                            selected.routine
                              ? linkText[selected.routine]
                              : 'Choose a relationship with this teammate'
                          }
                          value={
                            selected.rememberFace == null || selected.rememberFace === remembered.face
                              ? (selected.routine ?? '')
                              : ''
                          }
                          onChange={(e) =>
                            update(editing, {
                              routine: (e.target.value || undefined) as Slot['routine'],
                              rememberFace: remembered.face,
                            })
                          }
                        >
                          <option value="">None</option>
                          {routines.map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    {selected.memory &&
                      (selected.rememberFace == null || selected.rememberFace === remembered.face) && (
                        <small>{memories[selected.memory].effect}</small>
                      )}
                  </>
                )}
              </div>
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
function Terrain({
  plan,
  version,
  change,
}: {
  plan: Plan
  version: Rules
  change: (placements: Placement[]) => void
}) {
  const [previewOffset, scrub] = useState(crossing / 2)
  const front = plan.conditions?.front
  const time = front ? Math.max(0, front.start + previewOffset) : 0
  const [tool, select] = useState<Placement['shape']>()
  const [cursor, hover] = useState<Placement>()
  const [notice, hint] = useState('')
  const placed = plan.placements ?? []
  const map = plan.mission.map
  const { boxes, banks, land } = terrainFor(plan, !!plan.conditions)
  const terrain = plan.conditions ? { map, banks, site: plan.mission.site } : map
  const bounds = playable(plan)
  const accepts = (p: Placement) =>
    plan.field ? canBuild(boxes, piece(p), plan, land) : fits(boxes, piece(p))
  function position(e: MouseEvent<HTMLDivElement>): Placement {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.round(bounds.left + ((e.clientX - rect.left) / rect.width) * bounds.width)
    const raw = bounds.top + ((e.clientY - rect.top) / rect.height) * bounds.height
    const { y } = groundPoint(terrain, x, raw, bounds)
    return { x, y: Math.round(y), shape: tool! }
  }
  function marker(p: Placement): CSSProperties {
    const box = piece(p)
    return {
      left: ((p.x - bounds.left) * 100) / bounds.width + '%',
      top: ((projectedRow(terrain, p) - bounds.top) * 100) / bounds.height + '%',
      width: (box.w * 100) / bounds.width + '%',
      height: (box.d * 100) / bounds.height + '%',
    }
  }
  function place(p: Placement) {
    if (placed.length >= 16) {
      hint('Remove an object to make space.')
      return
    }
    if (!accepts(p)) {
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
        <Preview plan={plan} time={time} />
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
            className={'ghost ' + (placed.length === 16 || !accepts(cursor) ? 'blocked' : '')}
          />
        )}
      </div>
      {front && plan.conditions && (
        <div className="weatherScrubber">
          <label htmlFor="forecastPreview">Forecast · {time}s</label>
          <span>{plan.conditions.weather}</span>
          <input
            id="forecastPreview"
            type="range"
            aria-label="Preview weather at second"
            min={0}
            max={front.start + crossing}
            value={time}
            onChange={(e) => scrub(+e.target.value - front.start)}
          />
          <span>{front.weather}</span>
        </div>
      )}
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
          placed.length > 0 && (
            <small>
              {placed.length} placed · Changing {plan.field ? 'seed, size or site' : 'terrain'} resets
              cover
            </small>
          )
        )}
        {!tool && plan.field && (
          <small className="fieldSize">
            {bounds.width} × {bounds.height} m
          </small>
        )}
      </div>
      {tool && (
        <div className="coverHint" role="status">
          {placed.length}/16 · {notice || 'Click to place. Select a marked object to remove it.'}
        </div>
      )}
      {plan.operation && <RouteBrief operation={plan.operation} rules={version} />}
    </div>
  )
}
// The injury list already covers hits and dressings. The dead keep neither.
const bodily = (text: string) =>
  / hit · | (dressed|splinted|tourniquet applied)$/.test(text) && !/ killed · /.test(text)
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
  const moments = fieldLog(
    b.events.filter(
      (e) => e.subject === u.s.id && !bodily(e.text) && !(u.dead && / down · /.test(e.text)),
    ),
  )
  // Whatever else he was about to do when he died is not worth a line.
  const told = history(u).filter((e) => !u.dead || e.time !== deathTime(u) || e.title === 'Killed')
  const decisions = told.filter((e) => e.kind === 'Decision').slice(-6)
  const judgments = told.filter((e) => e.kind === 'Judgment' && e.title !== 'Reassessed').slice(-4)
  return (
    <Modal title="Soldier report" close={close}>
      <div className="profile">
        <Avatar s={u.s} />
        <div>
          <h3>{u.s.name}</h3>
          <p>
            {teamName[u.side]}
            {!u.dead && ' · ' + u.trait}
          </p>
        </div>
      </div>
      <div className="reportStats">
        <div>
          <label>Condition</label>
          <b className={u.dead ? 'red' : u.injury ? 'gold' : 'green'}>
            {condition(u)}
            {u.deathAt != null && ' · ' + clock(u.deathAt)}
          </b>
        </div>
        {u.shots > 0 && (
          <div>
            <label>Shots on target</label>
            <b>
              {u.hits} / {u.shots}
            </b>
          </div>
        )}
        {!u.dead && u.blood < 90 && (
          <div>
            <label>Blood remaining</label>
            <b>{Math.round(u.blood)}%</b>
          </div>
        )}
        {u.helped > 0 && (
          <div>
            <label>Teammates stabilized</label>
            <b>{u.helped}</b>
          </div>
        )}
        {u.evacuations > 0 && (
          <div>
            <label>Casualties evacuated</label>
            <b>{u.evacuations}</b>
          </div>
        )}
      </div>
      {!u.dead &&
        b.revision >= 14 &&
        careHistory(u, b.units).map((item) => (
          <small key={item}>{item.replace(/^(\d+:\d+)\.\d+/, '$1')}</small>
        ))}
      {!u.dead && !!u.wounds.length && (
        <section>
          <label>Injuries</label>
          {u.wounds.map((w, i) => (
            <div className="row wound" key={i}>
              <small>{clock(w.time)}</small>
              <b>{injuryName(w)}</b>
              <span className="spacer" />
              <small className={w.dressed || w.blunt ? 'green' : 'red'}>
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
      {!u.dead && !u.down && !u.human.surrendered && u.evacuatedAt == null && b.revision >= 12 && (
        <details className="fieldNotes">
          <summary>Stress</summary>
          <p>
            Shock {Math.round(u.human.shock)}% · Fear {Math.round(u.human.fear)}% · Exhaustion{' '}
            {Math.round(u.human.exhaustion)}%
          </p>
        </details>
      )}
      {judgments.length + decisions.length > 0 && (
        <details className="fieldNotes">
          <summary>Decisions</summary>
          {[...judgments, ...decisions]
            .sort((a, b) => a.time - b.time)
            .map((e, i) => (
              <button
                key={i}
                className="row moment"
                onClick={() =>
                  review({
                    subject: u.s.id,
                    time: e.time,
                    text: e.title,
                    tone: 'neutral',
                    decision: true,
                  })
                }
              >
                <Play size={13} />
                <small>{clock(e.time)}</small>
                {e.title}
              </button>
            ))}
        </details>
      )}
      {moments.length > 0 && (
        <section>
          <label>Highlights</label>
          {moments.map(({ event, text, count }, i) => (
            <button key={i} className="row moment" onClick={() => review(event)}>
              <Play size={13} />
              <small>{clock(event.time)}</small>
              {text}
              {count > 1 && ' ×' + count}
            </button>
          ))}
        </section>
      )}
    </Modal>
  )
}
function TeamRecap({ b, units, review }: { b: Battle; units: Unit[]; review: (e: Event) => void }) {
  const team = teamName[units[0].side]
  const calls = b.signals.filter((c) => units.some((v) => v.s.id === c.from))
  const reports = calls.filter((c) => c.kind === 'Contact')
  const offers = calls.filter((c) => c.kind === 'Cover')
  const requests = calls.filter((c) => c.kind === 'Request')
  const moves = offers
    .filter((c) => c.recipients[0].result === 'Moving')
    .sort((a, b) => (b.recipients[0].activeDistance ?? 0) - (a.recipients[0].activeDistance ?? 0))
  const assists = offers
    .filter((c) => c.recipients[0].result === 'Assisted')
    .sort((a, b) => (b.recipients[0].supportedTime ?? 0) - (a.recipients[0].supportedTime ?? 0))
  const returned = offers.filter((c) => c.returnedFor != null)
  const best =
    moves.find((c) => c.recipients[0].activeDistance! > 0) ??
    assists[0] ??
    moves[0] ??
    requests[0] ??
    reports.find((c) => c.recipients.some((r) => r.result === 'New estimate')) ??
    reports[0]
  const highlights = [
    ...new Set([
      best,
      assists[0],
      returned.find((c) => c.recipients[0].result === 'Moving') ?? returned[0],
    ]),
  ].filter(Boolean)
  const name = (id: number) => last(units.find((v) => v.s.id === id)!.s)
  const handovers = b.handovers.filter((h) => h.side === units[0].side)
  if (!calls.length && !handovers.length) return null
  return (
    <details className="fieldNotes teamRecap">
      <summary>Radio{calls.length > 0 && ' · ' + calls.length}</summary>
      {handovers.map((h) => {
        const text = name(h.fallen) + ' → ' + name(h.next)
        const time = Math.max(h.at, ...h.candidates.map((c) => c.received ?? 0))
        return (
          <button
            key={h.at}
            className="radioHighlight"
            aria-label={'Review ' + team + ' command change to ' + name(h.next)}
            onClick={() =>
              review({ subject: h.next, decision: true, handover: true, time, text, tone: 'neutral' })
            }
          >
            <UserCheck size={14} />
            <time>{timecode(h.at)}</time>
            <span>
              {text}
              <small>Took command</small>
            </span>
          </button>
        )
      })}
      {highlights.map((c, i) => {
        const start = originCall(b, c)
        const r = c.recipients[0]
        const text =
          name(c.from) +
          (c.kind === 'Contact'
            ? ' reported a contact'
            : c.kind === 'Request'
              ? ' requested cover'
              : c.returnedFor != null
                ? ' offered cover back to ' + name(r.to)
                : r.result === 'Assisted'
                  ? ' guarded ' + name(r.to) + ' · ' + taskName(c.task)
                  : ' covered ' + name(r.to))
        return (
          <button
            key={c.id}
            className="radioHighlight"
            aria-label={'Watch ' + team + (i === 0 ? ' radio highlight' : ' ' + text)}
            onClick={() =>
              review({
                subject: start.from,
                signal: start.id,
                time: start.sent,
                tone: 'neutral',
                decision: true,
                text,
              })
            }
          >
            <Play size={13} />
            <time>{timecode(start.sent)}</time>
            <span>{text}</span>
          </button>
        )
      })}
    </details>
  )
}

// One line under a soldier's state. The dead keep only the time.
function summary(u: Unit) {
  if (u.dead) return u.deathAt != null ? clock(u.deathAt) : ''
  if (u.human.surrendered || !u.wounds.length) return ''
  if (u.lost) return 'Lost ' + lostLimbText(u)
  return u.wounds.length > 1 ? u.wounds.length + ' injuries' : capital(injuryName(u.wounds[0]))
}
function Results({ battle: b, review }: { battle: Battle; review: (event: Event) => void }) {
  const [inspected, show] = useState<Unit>()
  const report = fieldReport(b)
  const winner = b.crew.length
    ? rescueTitle(b)
    : b.plan.triageDrill
      ? drillResult(b)
      : b.playgroundResult
  return (
    <div className="flow">
      <div className="labTitle">
        <div>
          <label className="gold">Battle over · {clock(b.time)}</label>
          <h2>{winner}</h2>
        </div>
        <p>
          {b.crew.length
            ? 'Operation Lifeline · ' + b.pickup + ' pickup'
            : b.plan.triageDrill
              ? 'Triage drill'
              : b.plan.operation
                ? b.plan.operation.task +
                  ' · ' +
                  operationReturn(b.plan.operation.task, b.outcome === 'Secured', b.leg)
                : b.war?.retreat
                  ? (b.war.retreat.side ? 'Red' : 'Gold') + ' withdrew'
                  : b.progress.some((p) => p >= b.captureSeconds - 1e-8)
                    ? 'Zone captured'
                    : b.time >= b.duration
                      ? 'Time expired'
                      : 'Opposing force incapacitated'}
        </p>
      </div>
      {inspected && <SoldierReport b={b} u={inspected} review={review} close={() => show(undefined)} />}
      <div className="grid">
        {(b.plan.triageDrill ? [0] : [0, 1]).map((side) => {
          const units = b.units.filter((u) => u.side === side)
          const deaths = units.filter((u) => u.dead).length
          return (
            <section key={side} className={'panel force team' + side}>
              <div className="panelTitle">
                <span className="flag" />
                <h3>{teamName[side]} team</h3>
                <span className="spacer" />
                <small>
                  {units.filter((u) => !u.down && !u.reserve).length} active
                  {deaths > 0 && ' · ' + deaths + ' killed'}
                </small>
              </div>
              <TeamRecap b={b} units={units} review={review} />
              {units.map((u) => (
                <button onClick={() => show(u)} key={u.s.id} className="row reportRow">
                  <Avatar s={u.s} />
                  <div className="name">
                    <b>{u.s.name}</b>
                    {!u.dead && u.shots > 0 && (
                      <small>
                        Hits {u.hits}/{u.shots}
                      </small>
                    )}
                  </div>
                  <span className="spacer" />
                  <div className="name">
                    <b className={u.down ? 'red' : u.injury ? 'gold' : 'green'}>
                      {u.reserve ? 'Reserve' : u.down || u.injury ? condition(u) : 'Active'}
                    </b>
                    {summary(u) && <small>{summary(u)}</small>}
                  </div>
                  <ChevronDown size={13} />{' '}
                </button>
              ))}
            </section>
          )
        })}
      </div>
      {report && (
        <details className="fieldNotes reportNotes">
          <summary>Field analysis</summary>
          <FieldReview report={report} review={review} />
        </details>
      )}
      {b.events.length > 0 && (
        <details className="fieldNotes reportNotes">
          <summary>Battle log</summary>
          {fieldLog(b.events).map(({ event, text, count }, i) => (
            <button key={i} onClick={() => review(event)} className="row moment">
              <Play size={13} />
              <small>{clock(event.time)}</small>
              {text}
              {count > 1 && ' ×' + count}
            </button>
          ))}
        </details>
      )}
    </div>
  )
}
export function Playground({ fromMenu = false }: { fromMenu?: boolean }) {
  const [draftPlan, deploy] = useState<Plan>()
  const [initial] = useState(readPlayground)
  const [warning, warn] = useState(initial.warning)
  const [setup, set] = useState(initial.setup),
    [live, run] = useState<{ plan: Plan; rules: Rules }>(),
    [result, end] = useState<Battle>()
  const [moment, review] = useState<Event>()
  const [draft, type] = useState(String(setup.seed))
  const version = setup.simulation ?? campaignRules
  const update = (patch: Partial<PlaygroundSetup>) => {
    const reroll =
      warfareRules(version) && setup.fieldTier !== 0 && patch.seed != null && patch.seed !== setup.seed
    set({ ...setup, ...(reroll ? { placements: [] } : {}), ...patch })
  }
  function seed(n: number) {
    type(String(n))
    update({ seed: n })
  }
  useEffect(() => {
    if (setup === initial.setup) return
    warn(
      writePlayground(setup) ? undefined : 'Could not save the Playground setup. Check storage space.',
    )
  }, [setup, initial])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [live, result, moment])
  if (moment && result)
    return (
      <Live
        moment={moment}
        record={{
          rules: result.rules,
          plan: result.plan,
          tick: Math.max(
            0,
            Math.round((moment.time - (moment.decision || moment.cue === 'Reserves' ? 0 : 3)) * hz),
          ),
          commands: result.orders,
        }}
        replay
        save={() => {}}
        finish={() => review(undefined)}
      />
    )
  if (live)
    return (
      <Live
        record={{ ...live, tick: 0, commands: [] }}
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
  const nights =
    warfareRules(version) ||
    version === '0.9.9' ||
    version === '0.9.8' ||
    version === '0.9.7' ||
    version === '0.9.6'
  const outlook = nights || version === '0.9.5'
  const school = outlook || version === '0.9.4' || version === '0.9.6-visual'
  const readiness = warfareRules(version) && warfareVersions[version].revision >= 38
  const arsenal = warfareRules(version) && warfareVersions[version].revision >= arsenalRevision
  const newMemories = warfareRules(version) && warfareVersions[version].revision >= 45
  const tier = setup.fieldTier ?? 4
  function setupPlan(settings: Setup) {
    const base = toPlan(
      {
        ...settings,
        conditions: livingRules(version)
          ? fieldConditions(settings.conditions ?? daylight, version)
          : undefined,
      },
      version === '0.9.5-visual'
        ? '0.9.1'
        : version === '0.9.6-visual'
          ? '0.9.4'
          : version === '0.9.1' ||
              version === '0.9.2' ||
              version === '0.9.3' ||
              version === '0.9.4' ||
              version === '0.9.5'
            ? version
            : nights,
    )
    // Switching back to older rules shouldn't destroy the edited roster.
    if (!newMemories)
      for (const team of [base.team, base.adversary!.team])
        for (const s of team) if (s.outlook?.traces.some((t) => recentPattern(t.kind))) delete s.outlook
    if (readiness) applyReadiness(settings, base)
    const plan =
      warfareRules(version) && tier
        ? fieldExercise(base, tier, settings.site, settings.assignment, version)
        : base
    // Playground soldiers have no company file. Give the current rules a stable
    // manner so the same facets that campaign briefings freeze can act here too.
    if (warfareRules(version) && warfareVersions[version].revision >= 61)
      for (const s of [...plan.team, ...(plan.adversary?.team ?? [])])
        s.identity ??= makeIdentity(s, plan.mission.seed)
    return plan
  }
  const plan = setupPlan(setup)
  function preset(drill: PlaygroundSetup) {
    set(drill)
    type(String(drill.seed))
  }
  function prepare(order: Plan, rules = version) {
    if (order.field) deploy(order)
    else run({ plan: order, rules })
  }
  function exercise(drill: Plan) {
    if (livingRules(version)) run({ plan: { ...drill, conditions: plan.conditions }, rules: version })
    else run({ plan: drill, rules: '0.7.3' })
  }
  const rescue = !!result?.plan.mission.rescue
  const drill =
    rescue || !!result?.plan.triageDrill || !!result?.plan.perimeterDrill || !!result?.plan.rescueDrill
  return (
    <div className="playground">
      {draftPlan && (
        <DeploymentBoard
          plan={draftPlan}
          rules={version}
          close={() => deploy(undefined)}
          start={(p) => {
            if (setup.seed !== p.mission.seed) seed(p.mission.seed)
            deploy(undefined)
            run({ plan: p, rules: version })
          }}
        />
      )}
      <header>
        <button
          className="text"
          onClick={() => {
            if (result) end(undefined)
            else location.hash = ''
          }}
        >
          <ArrowLeft />
          {result ? 'Edit setup' : fromMenu ? 'Main menu' : 'Back to command'}
        </button>
        <span className="spacer" />
        {!result && (
          <button className="text" onClick={() => preset(opening())}>
            <RefreshCw size={14} />
            Reset setup
          </button>
        )}
        {!drill && (
          <div className="seed">
            <label htmlFor="seed" title="Reuse a seed to compare setups">
              Seed
            </label>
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
        )}
        {result && !drill && (
          <button
            className="secondary"
            onClick={() => {
              const n = randomSeed()
              if (!plan.field) seed(n)
              prepare(setupPlan({ ...setup, seed: n, placements: plan.field ? [] : setup.placements }))
            }}
          >
            <Shuffle />
            New seed
          </button>
        )}
        <button className="primary" onClick={() => prepare(result?.plan ?? plan, result?.rules)}>
          {result ? <RotateCcw /> : <Play />}
          {result ? 'Rematch' : plan.field ? 'Deploy squad' : 'Start battle'}
        </button>
      </header>
      <main>
        {result ? (
          <Results battle={result} review={review} />
        ) : (
          <>
            {warning && (
              <p className="gold" role="alert">
                {warning}
              </p>
            )}
            <div className="labTitle exercises">
              <div>
                <h2>Playground</h2>
              </div>
              <button
                className="secondary"
                onClick={() => {
                  exercise(lifelineDrill(plan.conditions, version))
                }}
              >
                Operation Lifeline
              </button>
              <button
                className="secondary"
                onClick={() => {
                  exercise(triageDrill())
                }}
              >
                Triage drill
              </button>
              <button
                className="secondary"
                onClick={() => {
                  preset({
                    ...medicDrill(),
                    conditions: setup.conditions,
                    simulation: livingRules(version) ? setup.simulation : '0.7.1',
                  })
                }}
              >
                Medic drill
              </button>
              <button className="secondary" onClick={() => preset(rallyDrill())}>
                Rally drill
              </button>
              <button
                className="secondary"
                onClick={() => run({ plan: rescueDrill(), rules: campaignRules })}
              >
                Rescue drill
              </button>
              <button
                className="secondary"
                onClick={() => run({ plan: perimeterDrill(), rules: campaignRules })}
              >
                Perimeter drill
              </button>
              <button className="secondary" onClick={() => preset(sixRoles())}>
                Six roles
              </button>
              <button className="secondary" onClick={() => preset(breachDrill())}>
                Breach drill
              </button>
            </div>
            <section className="panel scenario">
              <Terrain
                version={version}
                key={setup.map}
                plan={plan}
                change={(placements) => update({ placements })}
              />
              <div className="scenarioControls">
                <label htmlFor="simulation">Simulation</label>
                <select
                  id="simulation"
                  value={version}
                  onChange={(e) => {
                    const next = e.target.value as Rules
                    // Leaving the surveyed rules returns to an original site, and
                    // coming back picks surveyed ground again.
                    const from = surveyedFields(version),
                      to = surveyedFields(next)
                    const picked = setup.site ?? 0
                    const site =
                      from && !to && (picked === 1 || picked > 3)
                        ? 0
                        : !from && to && !picked
                          ? 1
                          : undefined
                    update({
                      simulation: next,
                      ...(site == null ? {} : { site: site as Site }),
                      conditions: setup.conditions ?? daylight,
                      placements: [],
                    })
                  }}
                >
                  <option value={campaignRules}>v{campaignRules} · Measured risk</option>
                  <option value="0.45.0">v0.45.0 · What a man knows</option>
                  <option value="0.43.0">v0.43.0 · Specialists</option>
                  <option value="0.42.0">v0.42.0 · Keeping low</option>
                  <option value="0.41.0">v0.41.0 · Human instincts</option>
                  <option value="0.40.0">v0.40.0 · Surveyed ground</option>
                  <option value="0.39.0">v0.39.0 · Grenade blasts</option>
                  <option value="0.38.0">v0.38.0 · Human-like battlefield</option>
                  <option value="0.37.0">v0.37.0 · Lasting wounds</option>
                  <option value="0.36.0">v0.36.0 · Manner in the field</option>
                  <option value="0.35.0">v0.35.0 · Wound control</option>
                  <option value="0.34.0">v0.34.0 · Wound aftercare</option>
                  <option value="0.33.0">v0.33.0 · Individual wound care</option>
                  <option value="0.32.0">v0.32.0 · Personal identity</option>
                  <option value="0.31.0">v0.31.0 · Sidearms and grenades</option>
                  <option value="0.30.0">v0.30.0 · Speaking up</option>
                  <option value="0.29.0">v0.29.0 · Wait for fire</option>
                  <option value="0.28.0">v0.28.0 · Friendly fire</option>
                  <option value="0.27.0">v0.27.0 · Fire from cover</option>
                  <option value="0.26.0">v0.26.0 · Breaking ranks</option>
                  <option value="0.25.0">v0.25.0 · Under fire</option>
                  <option value="0.24.0">v0.24.0 · Wider battlefields</option>
                  <option value="0.23.0">v0.23.0 · Divided loyalties</option>
                  <option value="0.22.0">v0.22.0 · Ducking back</option>
                  <option value="0.23.0-wide">v0.23.0 · Wider fields preview</option>
                  <option value="0.22.0-open">v0.22.0 · Open battles preview</option>
                  <option value="0.21.0">v0.21.0 · Inner lives</option>
                  <option value="0.20.0">v0.20.0 · Character and memory</option>
                  <option value="0.19.0">v0.19.0 · Moving together</option>
                  <option value="0.18.0">v0.18.0 · Fire and movement</option>
                  <option value="0.17.0">v0.17.0 · Movement and attention</option>
                  <option value="0.16.0">v0.16.0 · Perimeter defense</option>
                  <option value="0.15.0">v0.15.0 · Rescue under fire</option>
                  <option value="0.14.0">v0.14.0 · Rally and friendship</option>
                  <option value="0.13.0">v0.13.0 · Equipment and morale</option>
                  <option value="0.12.2">v0.12.2 · Mixed patrols</option>
                  <option value="0.12.1">v0.12.1 · Squad AI and combat roles</option>
                  <option value="0.12.0">v0.12.0 · Fire and movement</option>
                  <option value="0.11.1">v0.11.1 · Combat personalities</option>
                  <option value="0.11.0">v0.11.0 · Cover and movement</option>
                  <option value="0.10.3">v0.10.3 · Six combat roles</option>
                  <option value="0.10.2">v0.10.2 · Specialist kits</option>
                  <option value="0.10.1">v0.10.1 · Combat roles</option>
                  <option value="0.10.0">v0.10.0 · Emergent warfare</option>
                  <option value="0.9.9">v0.9.9 · Magazine compatibility</option>
                  <option value="0.9.8">v0.9.8 · Field lighting</option>
                  <option value="0.9.7">v0.9.7 · Field camera</option>
                  <option value="0.9.6">v0.9.6 · Barracks</option>
                  <option value="0.9.6-visual">v0.9.6 · Field rescue</option>
                  <option value="0.9.5">v0.9.5 · Combat psychology</option>
                  <option value="0.9.5-visual">v0.9.5 · Battlefield trauma</option>
                  <option value="0.9.4">v0.9.4 · Field school</option>
                  <option value="0.9.3">v0.9.3 · Relationships</option>
                  <option value="0.9.2">v0.9.2 · Field memories</option>
                  <option value="0.9.1">v0.9.1 · Personalities</option>
                  <option value={currentRules}>v{currentRules} · Illumination flares</option>
                  <option value="0.8.3">v0.8.3 · Shifting weather</option>
                  <option value="0.8.2">v0.8.2 · Battlefield acoustics</option>
                  <option value="0.8.1">v0.8.1 · Floors and visibility</option>
                  <option value="0.8.0">v0.8.0 · The living battlefield</option>
                  <option value="0.7.3">v0.7.3 · Lifeline</option>
                  <option value="0.7.2">v0.7.2 · Triage</option>
                  <option value="0.7.1">v0.7.1 · After combat</option>
                  <option value="0.7.0">v0.7.0 · The human cost</option>
                  <option value="0.6.12">v0.6.12 · Physics</option>
                  <option value="0.6.11">v0.6.11 · Legacy replays</option>
                </select>
                <label htmlFor="terrain">Terrain</label>
                <select
                  id="terrain"
                  value={setup.map}
                  onChange={(e) => update({ map: +e.target.value, placements: [] })}
                >
                  {maps.map(([name, text], i) => (
                    <option key={i} value={i}>
                      {name}
                      {plan.conditions && !plan.field && ' · ' + text}
                    </option>
                  ))}
                </select>
                {plan.field && (
                  <>
                    <label htmlFor="site">Site</label>
                    <select
                      id="site"
                      value={setup.site ?? 0}
                      onChange={(e) => update({ site: +e.target.value as Site, placements: [] })}
                    >
                      {sites[setup.map]
                        .slice(0, surveyedFields(version) ? 6 : 4)
                        .map(([name, description], i) => (
                          <option key={name} value={i} title={description}>
                            {name}
                          </option>
                        ))}
                    </select>
                  </>
                )}
                {warfareRules(version) && (
                  <>
                    <label htmlFor="fieldSize">Battlefield</label>
                    <select
                      id="fieldSize"
                      value={tier}
                      onChange={(e) => update({ fieldTier: +e.target.value, placements: [] })}
                    >
                      <option value={1}>Local patrol</option>
                      <option value={4}>District operation</option>
                      <option value={6}>Major operation</option>
                      <option value={0}>Original layout</option>
                    </select>
                  </>
                )}
                {plan.field && (
                  <>
                    <label htmlFor="mission">Mission</label>
                    <select
                      id="mission"
                      value={plan.operation?.task ?? ''}
                      onChange={(e) =>
                        update({ assignment: (e.target.value || undefined) as Assignment | undefined })
                      }
                    >
                      <option value="">Standard objectives</option>
                      {routeAssignments.map((task) => (
                        <option key={task}>{task}</option>
                      ))}
                    </select>
                  </>
                )}
                {plan.operation ? (
                  <p>
                    {routeRisk(plan.operation, true)} {circleBrief(plan)}
                  </p>
                ) : (
                  <>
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
                    <p>
                      {!openBattles(version)
                        ? rules[setup.objective]
                        : [
                            'Hold the middle circle alone for ' +
                              extendedCaptureTime +
                              's or defeat the other team.',
                            'Gold defends the western circle for 60s. Red needs 12s alone.',
                            'Defeat the other team.',
                          ][setup.objective]}
                    </p>
                  </>
                )}
                {plan.conditions && (
                  <>
                    <label>Light</label>
                    <div className="segments">
                      {(['Day', 'Dusk', 'Night'] as const).map((light, i) => {
                        const Icon = [Sun, Sunset, Moon][i]
                        return (
                          <button
                            key={light}
                            aria-pressed={light === setup.conditions?.light}
                            className={light === setup.conditions?.light ? 'on' : ''}
                            onClick={() => update({ conditions: { ...setup.conditions!, light } })}
                          >
                            <Icon size={15} />
                            {light}
                          </button>
                        )
                      })}
                    </div>
                    <label>Weather</label>
                    <div className="segments">
                      {(['Clear', 'Rain', 'Fog'] as const).map((weather, i) => {
                        const Icon = [CloudSun, CloudRain, CloudFog][i]
                        return (
                          <button
                            key={weather}
                            aria-pressed={weather === setup.conditions?.weather}
                            className={weather === setup.conditions?.weather ? 'on' : ''}
                            onClick={() =>
                              update({
                                conditions: {
                                  ...setup.conditions!,
                                  weather,
                                  front:
                                    setup.conditions?.front?.weather === weather
                                      ? undefined
                                      : setup.conditions?.front,
                                },
                              })
                            }
                          >
                            <Icon size={15} />
                            {weather}
                          </button>
                        )
                      })}
                    </div>
                  </>
                )}
                {warfareRules(version) && (
                  <label className="reliefSetting">
                    <input
                      type="checkbox"
                      checked={!!setup.relief}
                      onChange={(e) => update({ relief: e.target.checked })}
                    />{' '}
                    Reserves · 1 in 4
                  </label>
                )}
                {(warfareRules(version) ||
                  (version.startsWith('0.9.') && version !== '0.9.0') ||
                  version === currentRules ||
                  version === '0.8.3') &&
                  plan.conditions && (
                    <details className="fieldNotes">
                      <summary>
                        Wind &amp; weather changes
                        {plan.conditions.front &&
                          ' · ' +
                            plan.conditions.front.weather +
                            ' at ' +
                            plan.conditions.front.start +
                            's'}
                      </summary>
                      <div className="weatherSetup">
                        <label>
                          Wind to
                          <select
                            aria-label="Wind to"
                            value={plan.conditions.wind ?? ''}
                            onChange={(e) =>
                              update({
                                conditions: {
                                  ...plan.conditions!,
                                  wind: (e.target.value || undefined) as Wind | undefined,
                                },
                              })
                            }
                          >
                            <option value="">Seed · {setup.seed % 2 ? 'East' : 'West'}</option>
                            {windNames.map((w) => (
                              <option key={w} value={w}>
                                {w}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Changes to
                          <select
                            aria-label="Changes to"
                            value={plan.conditions.front?.weather ?? ''}
                            onChange={(e) =>
                              update({
                                conditions: {
                                  ...plan.conditions!,
                                  front: e.target.value
                                    ? {
                                        weather: e.target.value as Weather,
                                        start: plan.conditions?.front?.start ?? 5,
                                      }
                                    : undefined,
                                },
                              })
                            }
                          >
                            <option value="">Steady</option>
                            {weathers
                              .filter((w) => w !== plan.conditions!.weather)
                              .map((w) => (
                                <option key={w}>{w}</option>
                              ))}
                          </select>
                        </label>
                        <label>
                          Starts
                          <select
                            aria-label="Weather change starts"
                            disabled={!plan.conditions.front}
                            value={plan.conditions.front?.start ?? ''}
                            onChange={(e) =>
                              update({
                                conditions: {
                                  ...plan.conditions!,
                                  front: { ...plan.conditions!.front!, start: +e.target.value },
                                },
                              })
                            }
                          >
                            {!plan.conditions.front && <option value="">–</option>}
                            {[5, 10, 20, 40].map((t) => (
                              <option key={t} value={t}>
                                {t} s
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    </details>
                  )}
              </div>
            </section>
            <div className="grid">
              {setup.teams.map((s, i) => (
                <Team
                  nights={nights}
                  outlook={outlook}
                  newMemories={newMemories}
                  lived={school || version === '0.9.3' || version === '0.9.2'}
                  school={school}
                  relations={school || version === '0.9.3'}
                  readiness={readiness}
                  arsenal={arsenal}
                  soldierOrders={openBattles(version)}
                  personal={warfareRules(version) || (version.startsWith('0.9.') && version !== '0.9.0')}
                  specialists={warfareRules(version) && warfareVersions[version].roles >= 2}
                  newTactics={warfareRules(version) && warfareVersions[version].revision >= 35}
                  medical={
                    livingRules(version) ||
                    version === '0.7.3' ||
                    version === '0.7.2' ||
                    version === '0.7.1'
                  }
                  key={i}
                  squad={s}
                  side={i}
                  people={i === 0 ? plan.team : plan.adversary!.team}
                  change={(team) => update({ teams: changeSquad(setup, plan, i, team) })}
                />
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  )
}
