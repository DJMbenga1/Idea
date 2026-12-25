import { rescueChapters, rescueCases, rescueMarks, mainWound } from './rescue'
import { condition } from './care'
import { capital, stressed } from './unitText'
import { traumaCues, type TraumaCue } from './trauma'
import { deathTime, leftFight, mergeRepeats } from './fate'
import { signalLabel, signals } from './signals'
import { weaponStatus } from './weaponMotion'
import { type Angles } from './orbit'
import { flybys } from './experience'
import { burn, burnout, flareEvent, ignition } from './flare'
import { crossing, weatherEvent } from './weather'
import { intention } from './judgment'
import { journal } from './psychology'
import { upstairs } from './floors'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw, StepForward, Undo2 } from 'lucide-react'
import type { ShotStyle } from './camera'
import { clock, last, timecode, weapons } from './model'
import { hz, skipSeconds, type Unit, type Battle } from './sim'

export function ReplaySoldier({ start }: { start: () => void }) {
  return (
    <button
      className="replaySoldier"
      aria-label="Replay soldier"
      aria-keyshortcuts="R"
      title="Follow this soldier from deployment [R]"
      onClick={(e) => {
        e.currentTarget.blur()
        start()
      }}
    >
      Replay soldier <kbd>R</kbd>
    </button>
  )
}

export function CinemaSlate({
  b,
  focus,
  track,
  style,
  personal,
  toggle,
  choose,
  angles,
  rotate,
  toggleSweep,
  replay,
  impact,
  empty,
  rescue,
  noRescues,
  scanTime,
}: {
  b: Battle
  focus: Unit
  style: ShotStyle
  personal: boolean
  toggle: () => void
  replay?: () => void
  rescue?: () => void
  scanTime?: number
  noRescues?: boolean
  impact?: () => void
  empty?: boolean
  angles: Angles
  rotate: (dx: number, dy: number) => void
  toggleSweep: () => void
  choose: (v: ShotStyle) => void
  track: (u: Unit) => void
}) {
  return (
    <div className="slate">
      <select
        aria-label="Cinema soldier"
        value={focus.s.id}
        className={focus.side ? 'red' : 'gold'}
        onChange={(e) => {
          track(b.units.find((u) => u.s.id === Number(e.target.value))!)
          e.currentTarget.blur()
        }}
      >
        {b.units
          .filter((u) => !b.plan.field || replay || !u.side)
          .map((u) => (
            <option key={u.s.id} value={u.s.id}>
              {u.s.name} ·{' '}
              {u.side
                ? b.plan.adversary
                  ? 'Red'
                  : b.plan.mission.enemy
                : b.plan.adversary
                  ? 'Gold'
                  : 'PMC'}
            </option>
          ))}
      </select>
      {/* The personal report already says when he went down. */}
      {!(personal && focus.down) && (
        <span>{focus.down ? condition(focus) : weapons[focus.s.gun].name + ' · ' + focus.state}</span>
      )}
      <div role="group" aria-label="Camera framing" className="framing">
        {(['Follow', 'Close', 'Contact', 'Auto', 'Orbit'] as const).map((v) => (
          <button
            key={v}
            aria-keyshortcuts={v === 'Orbit' ? 'O' : undefined}
            title={
              v === 'Orbit'
                ? 'Orbit the soldier · Drag to turn and tilt [O]'
                : v === 'Follow'
                  ? 'Track the soldier and nearby care'
                  : v === 'Close'
                    ? 'Frame the upper body and weapon'
                    : v === 'Auto'
                      ? 'Follow this soldier, moving in for shots, reloads and near misses'
                      : 'Include the current target'
            }
            aria-pressed={style === v}
            onClick={(e) => {
              choose(v)
              e.currentTarget.blur()
            }}
          >
            {v}
          </button>
        ))}
      </div>
      {style === 'Orbit' && (
        <div className="orbitControls" role="group" aria-label="Orbit controls">
          <button
            title="Rotate left [Q]"
            aria-label="Rotate left"
            aria-keyshortcuts="Q"
            onClick={(e) => {
              e.currentTarget.blur()
              rotate(-15, 0)
            }}
          >
            ‹ Q
          </button>
          <button
            title="Reset view [O] · Drag the battlefield to turn and tilt"
            aria-label="Reset orbit"
            onClick={(e) => {
              e.currentTarget.blur()
              choose('Orbit')
            }}
          >
            Reset O
          </button>
          <button
            title="Rotate right [E]"
            aria-label="Rotate right"
            aria-keyshortcuts="E"
            onClick={(e) => {
              e.currentTarget.blur()
              rotate(15, 0)
            }}
          >
            E ›
          </button>
          <button
            aria-pressed={angles.sweepAt != null}
            title="Turn with the replay clock"
            onClick={(e) => {
              e.currentTarget.blur()
              toggleSweep()
            }}
          >
            Sweep
          </button>
        </div>
      )}
      <button
        className="personalFeed"
        aria-label="Personal feed"
        aria-keyshortcuts="V"
        aria-pressed={personal}
        title="Follow this soldier’s observations and estimated sounds [V]"
        onClick={(e) => {
          e.currentTarget.blur()
          toggle()
        }}
      >
        <span>Personal feed</span>
        <kbd>V</kbd>
      </button>
      {replay && <ReplaySoldier start={replay} />}
      {rescue && (
        <button
          type="button"
          className="replaySoldier rescueReplay"
          disabled={noRescues}
          aria-label={scanTime == null ? 'Next rescue' : 'Cancel rescue search'}
          aria-keyshortcuts="K"
          title="Follow a casualty from first aid to evacuation [K]"
          onClick={(e) => {
            e.currentTarget.blur()
            rescue()
          }}
        >
          {scanTime != null
            ? 'Scanning ' + clock(scanTime) + ' · Cancel'
            : noRescues
              ? 'No rescues'
              : 'Next rescue'}{' '}
          <kbd>K</kbd>
        </button>
      )}
      {impact && (
        <button
          type="button"
          className="replaySoldier impactReplay"
          disabled={empty}
          aria-keyshortcuts="J"
          aria-label="Next impact"
          title="Find the next major injury and follow the impact at half speed [J]"
          onClick={(e) => {
            e.currentTarget.blur()
            impact()
          }}
        >
          {empty ? 'No major injuries' : 'Next impact'} <kbd>J</kbd>
        </button>
      )}
    </div>
  )
}

// Report only what has already happened at this tick. The end-of-tape
// index is used for navigation and never for live observations.
export function PersonalReport({ b, u }: { b: Battle; u: Unit }) {
  const last = u.mind.journal.findLast(
    (e) => e.kind === 'Sound' || e.kind === 'Sight' || e.kind === 'Radio',
  )
  const heard = u.mind.heard[0]
  const sound = heard && heard.time >= (last?.time ?? -1) && b.time - heard.time < 4
  const cue = last && b.time - last.time < 4 ? last : undefined
  const pass = flybys(u).at(-1)
  const alarm = pass && b.time - pass.time < 0.82 && pass.time >= (last?.time ?? -1)
  const order = signals(u).at(-1)
  const exchange = u.social?.events.at(-1)
  const recent = Math.max(last?.time ?? -1, heard?.time ?? -1)
  const end =
    u.evacuatedAt != null
      ? 'Evacuated'
      : u.reserve
        ? 'Awaiting deployment'
        : u.dead
          ? 'Killed'
          : u.down
            ? condition(u)
            : undefined
  return (
    <aside className="personalReport" aria-label="Soldier report">
      {!end && (
        <div className="readouts">
          {(u.stair || upstairs(u)) && <span>{u.stair ? 'Stairs' : '2F'}</span>}
          <span>{weaponStatus(u)}</span>
          {(u.pinned || stressed(u)) && (
            <span>{u.pinned ? 'Pinned' : 'Stress ' + Math.round(u.stress) + '%'}</span>
          )}
        </div>
      )}
      {end ? (
        <strong>
          {end} {leftFight(u) > 0 && clock(leftFight(u))}
        </strong>
      ) : alarm ? (
        <strong className="passAlert">Near miss · {pass.side}</strong>
      ) : exchange &&
        b.time - exchange.time < 2.5 &&
        exchange.time >= Math.max(recent, order?.at ?? -1) ? (
        <>
          <strong>{exchange.kind}</strong>
          <span>{exchange.text}</span>
        </>
      ) : order && b.time - order.at < 1.65 && order.at >= recent ? (
        <strong>{signalLabel(u, order)}</strong>
      ) : sound ? (
        <>
          <strong>Sound · {heard.cue}</strong>
          <span>
            Est. {Math.round(Math.hypot(heard.x - heard.origin.x, heard.y - heard.origin.y))} m{' '}
            {
              ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'][
                (Math.round(
                  (Math.atan2(heard.y - heard.origin.y, heard.x - heard.origin.x) * 4) / Math.PI,
                ) +
                  8) %
                  8
              ]
            }
            {heard.muffled ? ' · Muffled' : ''}
          </span>
        </>
      ) : cue ? (
        <>
          <strong>
            {cue.kind} · {cue.title}
          </strong>
          <span>{cue.detail}</span>
        </>
      ) : (
        <strong>{intention(b, u).title}</strong>
      )}
    </aside>
  )
}

// Events come from the farthest observed point, never a second simulation.
export function highlights(b: Battle, id: number, personal = false) {
  const u = b.units.find((v) => v.s.id === id)!
  const events: { tick: number; label: string; peer?: number }[] = []
  const add = (seconds: number | undefined, label: string) => {
    if (seconds != null && seconds >= 0) events.push({ tick: Math.round(seconds * hz), label })
  }
  for (const e of b.war?.moments ?? []) {
    if (e.cue === 'Relocation') add(e.time, 'Objective · ' + e.text)
    else if (e.subject === id && e.cue !== 'Surrender')
      add(e.time, personal && e.cue === 'Custody' ? 'Prisoner detail' : e.text)
  }
  const env = b.environment
  if (env?.flare) {
    for (const age of [ignition, ignition + burn / 2, burnout]) {
      const at = env.flare.start + age
      if (Math.round(at * hz) <= b.tick) add(at, flareEvent(env.flare, at)!)
    }
  }
  if (b.plan.mission.blackout)
    for (const e of b.events) if (/^(Air warning|Blackout) ·/.test(e.text)) add(e.time, e.text)
  const front = env?.conditions.front
  if (env && front) {
    for (const offset of [0, crossing / 2, crossing]) {
      const at = front.start + offset
      if (at <= b.time) add(at, weatherEvent(env.conditions, at)!)
    }
  }
  for (const s of signals(u)) {
    events.push({
      tick: Math.round(s.at * hz),
      label: signalLabel(u, s),
      peer: s.from === id ? undefined : s.from,
    })
  }
  for (const e of u.social?.events ?? []) {
    const partner = b.units.find((v) => v.side === u.side && v.s.id === e.peer)
    if (partner)
      events.push({
        tick: Math.round(e.time * hz),
        label: e.kind + ' · ' + last(partner.s),
        peer: e.peer,
      })
  }
  for (const p of flybys(u))
    add(p.time, 'Near miss · ' + p.side + (personal ? '' : ' · ' + p.gap.toFixed(1) + ' m'))
  for (const s of u.shotLog)
    events.push({ tick: s.tick, label: personal ? 'Shot' : 'Shot · ' + s.target })
  for (const e of b.events) if (e.subject === id && e.terrain) add(e.time, e.text.split(' · ').at(-1)!)
  if (personal)
    for (const e of journal(u)) {
      if (e.title === 'Killed') continue
      if (e.kind === 'Sound' || e.kind === 'Radio' || e.kind === 'Sight' || e.kind === 'Decision')
        add(e.time, e.kind + ' · ' + e.title)
    }
  // A dead man's hits keep their moment, not the damage.
  const hits = u.wounds
    .filter((w) => !u.dead || w.time !== deathTime(u))
    .map((w) => ({
      time: w.time,
      label: w.blunt ? 'Armor impact' : u.dead ? 'Hit' : 'Hit · ' + capital(w.limb ?? w.part),
    }))
  for (const { item } of mergeRepeats(hits, (h) => h.time + h.label)) add(item.time, item.label)
  for (const v of b.weaponEvents)
    if (v.soldier === id && v.kind !== 'Passed') events.push({ tick: v.tick, label: v.kind })
  // A blast leaves the time of the fall at zero.
  if (u.down && u.fell && !(u.dead && u.fell === deathTime(u)))
    add(u.fell, u.human.surrendered ? 'Surrender' : 'Down')
  add(u.treatedAt, 'Stabilized')
  add(u.evacuatedAt, 'Evacuated')
  if (u.dead) add(deathTime(u), 'Killed')
  for (const p of b.units) {
    if (p.treatedBy === id) add(p.treatedAt, 'Treated ' + p.s.name)
    if (p.evacuatedBy === id) add(p.evacuatedAt, 'Evacuated ' + p.s.name)
  }
  return events.sort((a, b) => a.tick - b.tick)
}

// Major injuries to jump to. A dead man has one for each moment, without the damage.
export function impacts(end: Battle) {
  const seen = new Set<string>()
  return traumaCues(end).flatMap((cue) => {
    const u = end.units.find((v) => v.s.id === cue.id)!
    if (!u.dead) return [{ ...cue, label: cue.effect + (cue.limb ? ' · ' + capital(cue.limb) : '') }]
    const key = cue.id + ' ' + cue.time
    if (seen.has(key)) return []
    seen.add(key)
    return [{ ...cue, label: cue.time === deathTime(u) ? 'Killed' : 'Hit' }]
  })
}

export function filmEvents(end: Battle, focus: Unit, personal: boolean, partner?: Unit) {
  const a = highlights(end, focus.s.id, personal)
  const first = partner ? 'A · ' + last(focus.s) + ' · ' : ''
  const events = a.map((e) => ({ ...e, channel: first }))
  if (!partner) return events
  // Shared atmospheric and objective cues occur once. Same-tick personal events are
  // independent, including shots from two people at the same instant.
  const channel = 'B · ' + last(partner.s) + ' · '
  for (const e of highlights(end, partner.s.id, true)) {
    if (!/^(Flare|Weather|Air warning|Blackout|Objective) /.test(e.label)) events.push({ ...e, channel })
  }
  return events.sort((x, y) => x.tick - y.tick)
}

export function CinemaTimeline({
  b,
  end,
  personal,
  focus,
  partner,
  recordedEnd,
  reviewTrauma,
  seek,
  restart,
}: {
  b: Battle
  end: Battle
  personal: boolean
  focus: Unit
  partner?: Unit
  recordedEnd?: number
  reviewTrauma?: (cue: TraumaCue) => void
  seek: (tick: number) => void
  restart: () => void
}) {
  // Rebuild only on release. Seeking on every mousemove would replay many
  // thousands of AI steps while dragging across a completed operation.
  const events = filmEvents(end, focus, personal, partner)
  const injuries = reviewTrauma ? impacts(end) : []
  const limit = end.outcome
    ? end.tick
    : recordedEnd || (b.timed ? b.duration * hz : end.tick + skipSeconds * hz)
  const [preview, setPreview] = useState<number>()
  const commit = (at: number) => {
    setPreview(undefined)
    seek(at)
  }
  return (
    <div className="filmControls">
      <button
        className="secondary"
        onClick={(e) => {
          e.currentTarget.blur()
          restart()
        }}
        title="Replay from deployment with this soldier"
      >
        <RotateCcw size={15} />
        From start
      </button>
      <select
        aria-label="Soldier events"
        title="Pause half a second before an event"
        value=""
        disabled={!events.length && !injuries.length}
        onChange={(e) => {
          const choice = e.target.value
          if (choice.startsWith('trauma-')) reviewTrauma?.(injuries[Number(choice.slice(7))])
          else commit(Number(choice) - hz / 2)
          e.currentTarget.blur()
        }}
      >
        <option value="" disabled>
          Events · {events.length + injuries.length}
        </option>
        {injuries.length > 0 && (
          <optgroup label="Battlefield trauma · ¼× orbit">
            {injuries.map((cue, i) => (
              <option key={i} value={'trauma-' + i}>
                {timecode(cue.time)} · {cue.label} · {cue.name}
              </option>
            ))}
          </optgroup>
        )}
        {events.map(({ tick, label, channel }, i) => (
          <option key={i} value={tick}>
            {timecode(tick / hz)} · {channel}
            {label}
          </option>
        ))}
      </select>
      <button
        className="icon"
        disabled={!b.tick}
        aria-label="Rewind five seconds"
        onClick={(e) => {
          e.currentTarget.blur()
          seek(b.tick - 5 * hz)
        }}
      >
        <Undo2 size={15} />
      </button>
      <button
        className="icon singleFrame"
        title="Previous frame (,)"
        aria-label="Previous frame"
        aria-keyshortcuts=","
        disabled={!b.tick}
        onClick={(e) => {
          e.currentTarget.blur()
          commit(b.tick - 1)
        }}
      >
        <ChevronLeft size={14} />
        <kbd>,</kbd>
      </button>
      <time>{timecode((preview ?? b.tick) / hz)}</time>
      <button
        className="icon singleFrame"
        title="Next frame (.)"
        aria-label="Next frame"
        aria-keyshortcuts="."
        disabled={!!b.outcome}
        onClick={(e) => {
          e.currentTarget.blur()
          commit(b.tick + 1)
        }}
      >
        <kbd>.</kbd>
        <ChevronRight size={14} />
      </button>
      <div className="filmStrip">
        <div aria-hidden className="filmMarks">
          {events.map(({ tick, label, channel }, i) => (
            <i
              key={i}
              style={{ left: (100 * tick) / Math.max(1, limit) + '%' }}
              data-channel={channel[0]}
              data-kind={label.split(' · ')[0]}
            />
          ))}
        </div>
        <input
          type="range"
          aria-label="Cinema timeline"
          min={0}
          max={limit}
          value={preview ?? b.tick}
          onChange={(e) => setPreview(e.target.valueAsNumber)}
          onPointerUp={(e) => {
            commit(e.currentTarget.valueAsNumber)
            e.currentTarget.blur()
          }}
          onPointerCancel={() => setPreview(undefined)}
          onKeyUp={(e) => {
            if (preview != null) commit(e.currentTarget.valueAsNumber)
          }}
          onBlur={() => setPreview(undefined)}
        />
      </div>
      <button
        className="icon"
        disabled={!!b.outcome}
        aria-label="Step forward 0.25 seconds"
        onClick={(e) => {
          e.currentTarget.blur()
          seek(b.tick + hz / 4)
        }}
      >
        <StepForward size={15} />
      </button>
    </div>
  )
}

export function RescueMonitor({
  b,
  end,
  u,
  seek,
}: {
  b: Battle
  end: Battle
  u: Unit
  seek: (tick: number) => void
}) {
  const cases = rescueCases(end)
  const index = cases.findIndex((c) => c.patient === u.s.id)
  if (index < 0) return null
  const marks = rescueChapters(end, u.s.id)
  const latest = rescueMarks(b).findLast((m) => m.patient === u.s.id)
  const helper =
    u.compression ??
    u.draggedBy ??
    b.units.find((v) => v.aid?.patient === u) ??
    b.units.find((v) => v.s.id === latest?.helper)
  const aid = helper?.aid?.patient === u ? helper.aid : undefined
  const drag = helper?.drag?.patient === u ? helper.drag : undefined
  const injury = mainWound(u) ?? u.wounds.findLast((w) => w.dressed)
  const title = u.dead
    ? 'Killed'
    : u.evacuatedAt != null
      ? 'Evacuated'
      : drag?.linked
        ? drag.rescue
          ? 'Pulling to cover'
          : 'Evacuating'
        : aid?.started
          ? u.compression
            ? aid.elapsed / aid.duration > 0.32
              ? 'Dressing wound'
              : 'Applying pressure'
            : 'First aid'
          : aid
            ? 'Approaching'
            : drag
              ? 'Moving to lift'
              : (latest?.stage ?? condition(u))
  const settled = u.dead || u.evacuatedAt != null
  const phase = aid?.started ? Math.min(100, Math.round((100 * aid.elapsed) / aid.duration)) : undefined
  return (
    <div className="rescueMonitor" aria-label="Rescue monitor" role="region">
      <div className="caseHead">
        <span>Field care</span>
        <span>
          Case {index + 1} / {cases.length}
        </span>
      </div>
      <strong>{title}</strong>
      {phase != null && (
        <div className="careMeter">
          <i style={{ width: phase + '%' }} />
        </div>
      )}
      <div>
        {last(u.s)}
        {!settled && injury && ' · ' + capital(injury.limb ?? injury.part)}
      </div>
      {!settled && (
        <>
          {helper && (
            <div className="careLine">
              <span>Responder</span>
              <span>{helper === u ? 'Self' : last(helper.s)}</span>
            </div>
          )}
          <div className="careLine">
            <span>Blood</span>
            <span>{Math.round(u.blood)}%</span>
          </div>
        </>
      )}
      {drag?.linked && (
        <div className="careLine">
          <span>{drag.rescue ? 'To cover' : 'To handoff'}</span>
          <span>{Math.ceil(Math.hypot(helper!.x - drag.exit.x, helper!.y - drag.exit.y))} m</span>
        </div>
      )}
      <select
        aria-label="Rescue chapters"
        value=""
        onChange={(e) => {
          const mark = marks[Number(e.target.value)]
          e.currentTarget.blur()
          seek(Math.round(mark.time * hz))
        }}
      >
        <option value="" disabled>
          Rescue chapters · {marks.length}
        </option>
        {marks.map((m, i) => (
          <option key={i} value={i}>
            {timecode(m.time)} · {m.stage}
          </option>
        ))}
      </select>
    </div>
  )
}
