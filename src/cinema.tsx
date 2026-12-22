import { useState } from 'react'
import { RotateCcw, StepForward, Undo2 } from 'lucide-react'
import type { ShotStyle } from './camera'
import { timecode, weapons } from './model'
import { hz, type Unit, type Battle } from './sim'

export function CinemaSlate({
  b,
  focus,
  track,
  style,
  choose,
}: {
  b: Battle
  focus: Unit
  style: ShotStyle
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
        {b.units.map((u) => (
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
      <span>
        {weapons[focus.s.gun].name} · {focus.state}
        {!focus.down && !focus.reserve && ' · ' + focus.stance}
      </span>
      <div role="group" aria-label="Camera framing" className="framing">
        {(['Follow', 'Close', 'Contact'] as const).map((v) => (
          <button
            key={v}
            title={
              v === 'Follow'
                ? 'Track the soldier and nearby care'
                : v === 'Close'
                  ? 'Frame the upper body and weapon'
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
    </div>
  )
}

// Events come from the farthest observed point, never a second simulation.
export function highlights(b: Battle, id: number) {
  const u = b.units.find((v) => v.s.id === id)!
  const events: { tick: number; label: string }[] = []
  const add = (seconds: number | undefined, label: string) => {
    if (seconds != null && seconds >= 0) events.push({ tick: Math.round(seconds * hz), label })
  }
  for (const s of u.shotLog) events.push({ tick: s.tick, label: 'Shot · ' + s.target })
  for (const w of u.wounds) add(w.time, w.blunt ? 'Armor impact' : 'Hit · ' + (w.limb ?? w.part))
  for (const v of b.weaponEvents)
    if (v.soldier === id && ['Reload', 'Feed jam', 'Misfire'].includes(v.kind))
      events.push({ tick: v.tick, label: v.kind })
  if (u.down) add(u.fell, u.human.surrendered ? 'Surrender' : 'Down')
  add(u.treatedAt, 'Stabilized')
  add(u.evacuatedAt, 'Evacuated')
  add(u.deathAt, 'Killed')
  for (const p of b.units) {
    if (p.treatedBy === id) add(p.treatedAt, 'Treated ' + p.s.name)
    if (p.evacuatedBy === id) add(p.evacuatedAt, 'Evacuated ' + p.s.name)
  }
  return events.sort((a, b) => a.tick - b.tick)
}

export function CinemaTimeline({
  b,
  end,
  focus,
  recordedEnd,
  seek,
  restart,
}: {
  b: Battle
  end: Battle
  focus: Unit
  recordedEnd?: number
  seek: (tick: number) => void
  restart: () => void
}) {
  // Rebuild only on release. Seeking on every mousemove would replay many
  // thousands of AI steps while dragging across a completed operation.
  const events = highlights(end, focus.s.id)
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
        disabled={!events.length}
        onChange={(e) => {
          commit(Number(e.target.value) - hz / 2)
          e.currentTarget.blur()
        }}
      >
        <option value="" disabled>
          Events · {events.length}
        </option>
        {events.map(({ tick, label }, i) => (
          <option key={i} value={tick}>
            {timecode(tick / hz)} · {label}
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
      <time>{timecode((preview ?? b.tick) / hz)}</time>
      <input
        type="range"
        aria-label="Cinema timeline"
        min={0}
        max={end.outcome ? end.tick : recordedEnd || b.duration * hz}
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
