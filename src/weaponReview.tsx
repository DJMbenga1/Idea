import { spec } from './logistics'
import { ArrowRight, Timer } from 'lucide-react'
import { timecode } from './analysis'
import type { Cartridge, WeaponEvent } from './feed'
import { weapons } from './model'
import { hz, type Battle, type Unit } from './sim'
import './weaponReview.css'

export const cartridgeName = (c: Cartridge) => c.source + ' · Round ' + c.number
const pct = (v: number) => Math.round(100 * v) + '%'

function eventText(b: Battle, u: Unit, e: WeaponEvent) {
  switch (e.kind) {
    case 'Misfire':
    case 'Feed jam':
      return [
        e.kind + ' · ' + (e.kind === 'Misfire' ? 'Dud discarded' : 'Round retained'),
        cartridgeName(e.round) + ' · ' + e.duration.toFixed(1) + ' s to clear',
      ]
    case 'Reload':
      return [
        e.retained ? 'Early reload' : 'Empty reload',
        e.next + ' selected · ' + (e.retained ? 'Chamber retained' : 'Empty chamber'),
      ]
    case 'Stowed':
    case 'Inserted':
    case 'Dropped':
      return [e.kind + ' ' + e.magazine, e.rounds ? e.rounds + ' rounds' : 'Empty magazine']
    case 'Ready':
    case 'Cleared':
      return [
        e.kind === 'Ready' ? 'Reload complete' : 'Stoppage cleared',
        e.chamber ? cartridgeName(e.chamber) : 'Empty chamber',
      ]
    case 'Passed': {
      const gave = e.soldier === u.s.id
      const other = b.units.find((v) => v.s.id === (gave ? e.recipient : e.soldier))!
      return [
        (gave ? 'Passed to ' : 'Received from ') + b.name(other),
        e.magazine + ' · ' + e.rounds + ' rounds',
      ]
    }
  }
}

function FeedDiagram({ u, fired }: { u: Unit; fired: boolean }) {
  const capacity = u.inserted?.capacity ?? weapons[u.s.gun].mag
  const round = u.chamber ?? u.blockedRound
  const m = u.inserted
  const cells = 15
  const rows = Math.ceil(capacity / cells)
  const color = u.fault ? '#ff947f' : '#ffcb78'
  return (
    <div className="feedDiagram">
      <div className="feedLine">
        <span>{u.blockedRound ? 'Blocked feed' : fired ? 'Chamber after shot' : 'Chamber'}</span>
        <b>{round ? cartridgeName(round) : 'Empty'}</b>
      </div>
      <svg viewBox="0 0 288 37" aria-hidden="true">
        <path fill="#273237" stroke="#576368" d="M7 4H111L119 10H281V27H119L111 33H7Z" />
        <path fill="#0f171a" d="M11 8H109L117 14H281V23H117L109 29H11Z" />
        <path d="M123 18.5H275" stroke="#657372" strokeDasharray="4 4" />
        {round && (
          <g transform={u.blockedRound ? 'translate(-3 6) rotate(-7 18 19)' : undefined}>
            <path fill={color} d="M81 13H100L115 18.5L100 24H81Z" />
            <path fill="#b98648" d="M17 10H76L85 13V24L76 27H17Z" />
            <path d="M19 12H76L83 14" stroke="#f7d292" strokeWidth="2" />
            <path stroke="#66432a" strokeWidth="2" d="M23 10V27M76 10V27" />
          </g>
        )}
      </svg>
      <div className="feedLine">
        <span>{m ? 'Inserted · ' + m.id : 'Magazine removed'}</span>
        <b>{m ? m.rounds + ' / ' + capacity : '—'}</b>
      </div>
      <svg
        viewBox={'0 0 288 ' + (rows * 13 + 3)}
        role="img"
        aria-label={
          m
            ? m.id + ' · ' + m.rounds + ' of ' + capacity + ' rounds in magazine'
            : 'No magazine inserted'
        }
      >
        {Array.from({ length: capacity }, (_, i) => (
          <rect
            key={i}
            x={1 + (i % cells) * 19.2}
            y={3 + Math.floor(i / cells) * 13}
            rx="2"
            width="16"
            height="10"
            fill={m && i < m.rounds ? '#78c5b8' : '#243135'}
          />
        ))}
      </svg>
      {round && m && round.source !== m.id && (
        <p className="retainedRound">
          Retained from {round.source}. This round fires before any from {m.id}.
        </p>
      )}
    </div>
  )
}

export type ReviewWeapon = (id: number, at?: number) => void
export function WeaponReview({
  u,
  b,
  reviewWeapon,
  openShot,
}: {
  u: Unit
  b: Battle
  reviewWeapon: ReviewWeapon
  openShot: (index: number) => void
}) {
  const gun = weapons[u.s.gun]
  const all = b.weaponEvents.filter(
    (e) => e.kind === 'Reload' || e.kind === 'Misfire' || e.kind === 'Feed jam' || e.kind === 'Passed',
  )
  const actions = b.weaponEvents.filter(
    (e) => e.soldier === u.s.id || (e.kind === 'Passed' && e.recipient === u.s.id),
  )
  const current = actions.findLast(
    (e) => e.kind === 'Reload' || e.kind === 'Misfire' || e.kind === 'Feed jam',
  )
  const last = u.shotLog.at(-1)
  const fired = last?.tick === b.tick ? last : undefined
  const remaining = u.jam || u.reload
  const phase = u.swap?.phase
  const state =
    u.fault ??
    (phase === 'Removing'
      ? 'Removing magazine'
      : phase === 'Inserting'
        ? 'Inserting ' + u.swap?.next
        : phase === 'Finishing'
          ? u.chamber
            ? 'Securing magazine'
            : 'Chambering round'
          : u.chamber
            ? 'Loaded'
            : u.ammo
              ? 'Needs reload'
              : 'Empty')
  const history = [
    ...actions.map((e) => ({ tick: e.tick, action: e })),
    ...u.shotLog.map((s, i) => ({ tick: s.tick, shot: s, index: i })),
  ].sort((a, b) => b.tick - a.tick)
  return (
    <>
      <div className="mindSection timing weaponReview">
        <div className="mindLine">
          <label>
            {gun.name} · {timecode(b.time)}
          </label>
          <span>
            {u.shots} fired · {u.duds} {u.duds === 1 ? 'dud' : 'duds'}
          </span>
        </div>
        {u.s.equipment && (
          <small>
            {u.s.equipment.serial} · {u.s.equipment.condition}% at issue
            {u.s.equipment.optic &&
              ' · ' + spec({ slot: 'Optic', model: u.s.equipment.variants?.Optic ?? 0 }).name}
            {u.s.equipment.brake &&
              ' · ' + spec({ slot: 'Brake', model: u.s.equipment.variants?.Brake ?? 0 }).name}
          </small>
        )}
        <select
          aria-label="Weapon events"
          value=""
          onChange={(e) => {
            const event = all[+e.target.value]
            if (event) reviewWeapon(event.soldier, event.tick)
          }}
        >
          <option value="" disabled>
            Both teams · {all.length} weapon {all.length === 1 ? 'event' : 'events'}
          </option>
          {all
            .map((e, i) => (
              <option key={i} value={i}>
                {timecode(e.tick / hz)} · {e.kind} · {b.name(b.units.find((v) => v.s.id === e.soldier)!)}
              </option>
            ))
            .reverse()}
        </select>
        <div className="weaponPhase">
          <h2 className={u.fault ? 'faulted' : ''}>{state}</h2>
          {!!remaining && (
            <span>{u.down || b.outcome ? 'Interrupted' : remaining.toFixed(2) + ' s left'}</span>
          )}
        </div>
        {!!remaining && current && 'duration' in current && (
          <div className="actionTrack">
            <i style={{ width: pct(1 - remaining / current.duration) }} />
          </div>
        )}
        {u.fault && current && 'round' in current && (
          <p className="faultInfo">
            {u.fault === 'Misfire'
              ? 'Dud discarded from ' + current.round.source + ' · Round ' + current.round.number + '.'
              : 'Feed blocked. The round stays in the weapon.'}{' '}
            No projectile launched.
            <small>
              {pct(current.heat)} heat · {(current.chance * 100).toFixed(2)}% stoppage chance at trigger
            </small>
          </p>
        )}
        {fired && (
          <button className="launchRound" onClick={() => openShot(u.shotLog.length - 1)}>
            Shot #{u.shots} · {cartridgeName(fired.feed.round)}
            <small>
              Flight <ArrowRight size={12} />
            </small>
          </button>
        )}
        <FeedDiagram u={u} fired={!!fired} />
        <div className="magazines">
          {u.spares.map((m) => (
            <div key={m.id} className={m.id === u.swap?.next ? 'reserved' : ''}>
              <span>{m.id}</span>
              <b>{m.rounds}</b>
              <i style={{ width: pct(m.rounds / (m.capacity ?? gun.mag)) }} />
            </div>
          ))}
        </div>
        <div className="feedLine">
          <span>
            {u.spares.length} spare {u.spares.length === 1 ? 'magazine' : 'magazines'}
          </span>
          <span>
            {u.mag + u.ammo} live {u.mag + u.ammo === 1 ? 'round' : 'rounds'}
          </span>
        </div>
        {!!remaining && !b.outcome && !u.down && (
          <button className="followAction" onClick={() => reviewWeapon(u.s.id)}>
            <Timer size={13} />
            {u.fault ? 'Follow clearance' : 'Follow reload'}
            <ArrowRight size={13} />
          </button>
        )}
        <div className="vitals">
          <span>
            Heat <b>{pct(u.heat)}</b>
          </span>
          <span>
            Rise <b>{((u.rise * 180) / Math.PI).toFixed(2)}°</b>
          </span>
          <span>
            Faults <b>{u.jams}</b>
          </span>
        </div>
      </div>
      <div className="mindSection weaponHistory">
        <div className="mindLine">
          <label>Weapon history</label>
          <span>Newest first</span>
        </div>
        {!history.length && <p>No shots or weapon actions yet.</p>}
        {history.map((item, i) => {
          const [heading, detail] =
            'action' in item
              ? eventText(b, u, item.action)
              : [
                  'Shot #' + (item.index + 1) + ' · ' + item.shot.target,
                  cartridgeName(item.shot.feed.round),
                ]
          return (
            <button
              className="shotContact"
              key={i}
              aria-current={b.tick === item.tick ? 'step' : undefined}
              onClick={() => ('action' in item ? reviewWeapon(u.s.id, item.tick) : openShot(item.index))}
            >
              <span>{timecode(item.tick / hz)}</span>
              <div>
                <b>{heading}</b>
                <small>{detail}</small>
              </div>
            </button>
          )
        })}
      </div>
    </>
  )
}
