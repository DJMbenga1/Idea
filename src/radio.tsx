import { CommandReview } from './handover'
import { coordinated, trust } from './squad'
import { originCall, activeCall, taskName, partnerName } from './cooperation'
import { useEffect, useRef, useState } from 'react'
import {
  Play,
  ArrowRight,
  ChevronRight,
  CornerDownRight,
  Footprints,
  MapPin,
  Radio,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { Avatar } from './ui'
import { distance } from './arena'
import { last } from './model'
import { levelLabel } from './evidence'
import { bearing } from './perception'
import { timecode } from './analysis'
import { hz, type Battle, type Unit } from './sim'
import { radioMode, type TeamCall } from './team'

const tag = (n: number) => '#' + String(n).padStart(2, '0')
export type TraceCall = (id?: number, time?: number, watch?: boolean) => void
const modes = { Full: 'Reports + cover', Reports: 'Reports only', Silent: 'Radio silence' }
type Props = {
  seek: (tick: number) => void
  b: Battle
  u: Unit
  signal?: number
  trace: TraceCall
  choose: (v: Unit) => void
}

function seconds(t: number) {
  return (Math.round(t * 1000) / 1000).toFixed(3).replace(/0$/, '')
}
type Entry = { at: number; title: string; body: string; tone: string }
function details(b: Battle, root: TeamCall) {
  const name = (id: number) => partnerName(b, id)
  const rows: Entry[] = []
  function row(at: number, title: string, body: string, tone = 'sender') {
    rows.push({ at, title, body, tone })
  }
  const estimate = (c: TeamCall) =>
    tag(c.track) +
    ' · ' +
    bearing(c.origin, c.point) +
    ' · ' +
    Math.round(distance(c.origin, c.point)) +
    ' m' +
    levelLabel(c.point)
  const c = activeCall(b, root)
  if (root.kind === 'Request') {
    const from = name(root.from),
      r = root.recipients[0],
      to = name(r.to)
    row(root.sent, from + ' asked for cover', taskName(root.task) + ' · ' + estimate(root))
    if (r.arrived != null)
      row(
        r.arrived,
        to + ' received the request',
        '+' + seconds(r.arrived - root.sent) + 's · ' + (root.reason ?? 'Check sector'),
        'recipient',
      )
    if (r.waited != null) row(r.waited, from + ' held position', 'Waiting for a reply and covering fire')
    if (r.checking != null)
      row(r.checking, to + ' checked the sector', 'Looking for visual confirmation', 'recipient')
    if (r.result === 'Declined' && r.decided != null) {
      row(r.decided, to + ' declined', r.reason!, 'recipient')
      if (r.replyAt != null) row(r.replyAt, from + ' heard the reply', 'Reassess without cover')
    }
    if (r.timedOut != null) row(r.timedOut, from + ' stopped waiting', 'No answer in time')
  }
  if (c.kind !== 'Request') {
    const from = name(c.from)
    row(
      c.sent,
      from +
        (c.kind === 'Contact'
          ? ' sent a report'
          : c.request != null
            ? ' agreed to cover'
            : c.returnedFor != null
              ? ' offered cover in return'
              : ' offered cover'),
      estimate(c),
    )
    for (const r of c.recipients) {
      const to = name(r.to)
      if (r.arrived == null) continue
      const delay = seconds(r.arrived - c.sent) + 's'
      const moved = r.result === 'Moving',
        assisted = r.result === 'Assisted'
      const receipt = '+' + delay + (r.track ? ' · ' + tag(r.track) : '')
      if (r.waited != null) {
        row(r.arrived, to + ' received the offer', receipt, 'recipient')
        row(r.waited, to + ' held position', 'Asked for a fresh burst before moving', 'recipient')
        if (r.readyAt != null) row(r.readyAt, from + ' heard the request', to + ' is ready to move')
        if (r.heardAtDeparture != null)
          row(r.heardAtDeparture, to + ' heard covering fire', 'Shot on the agreed lane', 'recipient')
        if (r.departed != null) row(r.departed, to + ' started moving', r.reason!, 'moved')
        if (r.decided != null) row(r.decided, to + ' stayed behind', r.reason!, 'recipient')
      } else
        row(
          r.arrived,
          to + ' · ' + (r.result ?? 'Received'),
          receipt + (r.reason ? ' · ' + r.reason : ''),
          moved || assisted ? 'moved' : 'recipient',
        )
      if (r.replyAt != null)
        row(
          r.replyAt,
          from + ' heard the reply',
          to + (moved ? ' acknowledged the move' : assisted ? ' confirmed support' : ' declined cover'),
        )
      if (r.stopped != null)
        row(
          r.stopped,
          to + (moved ? ' ended the move' : ' ended support'),
          (moved ? r.progress!.toFixed(1) + ' m · ' : '') + r.stopReason,
          'moved',
        )
      if (r.closeHeard != null)
        row(
          r.closeHeard,
          from + ' heard the update',
          to + (r.completedAt != null ? ' ready' : ' stopped'),
        )
    }
    for (const loss of c.tracking ?? []) {
      row(loss.lost, from + ' lost sight', 'No confirmed target')
      if (loss.regained != null) row(loss.regained, from + ' regained sight', 'Visual contact restored')
    }
    if (c.ended != null) row(c.ended, from + ' stopped covering', c.endReason!)
    if (c.recalled != null)
      row(
        c.recalled,
        name(c.recipients[0].to) + ' heard the recall',
        '+' + seconds(c.recalled - c.ended!) + 's after cover ended',
        'recipient',
      )
  }
  return rows.sort((a, b) => a.at - b.at)
}

function Coverage({ c, b }: { c: TeamCall; b: Battle }) {
  const r = c.recipients[0]
  const moving = r.result === 'Moving'
  if (!moving && r.result !== 'Assisted') return null
  const start = r.departed ?? r.arrived!
  const elapsed = (r.stopped ?? b.time) - start
  const total = moving ? r.progress! : elapsed
  const amount = moving ? r.activeDistance! : r.supportedTime!
  const ratio = total > 0 ? Math.min(1, amount / total) : 0
  const unit = moving ? ' m' : 's'
  const shots =
    c.fire &&
    b.units
      .find((v) => v.s.id === c.from)
      ?.shotLog.filter(
        (shot) =>
          shot.coverCall === c.id && shot.tick / hz >= start && shot.tick / hz <= (r.stopped ?? b.time),
      )
  return (
    <div className="coverage">
      <div className="boundRead">
        {moving ? <Footprints size={15} /> : <ShieldCheck size={15} />}
        <b>
          {total.toFixed(1)}
          {unit}
        </b>
        <span>
          {r.stopReason ?? (b.outcome ? 'At battle end' : moving ? 'Moving' : taskName(c.task))}
        </span>
        {moving && <small>{elapsed.toFixed(2)}s</small>}
      </div>
      <div className="watchMeter">
        <div>
          <b>
            {Math.min(total, amount).toFixed(1)}
            {unit} with eyes on target
          </b>
          <span>{Math.round(100 * ratio)}%</span>
        </div>
        <div className="watchBar">
          <i style={{ width: ratio * 100 + '%' }} />
        </div>
        {r.destination && (
          <small>
            Planned {r.destination.length.toFixed(1)} m · {r.destination.reason}
          </small>
        )}
        {c.fire && (
          <small>
            Covering fire · {c.fire.rounds} {c.fire.rounds === 1 ? 'round' : 'rounds'} in sector
            {moving && shots && ' · ' + shots.length + ' during move'}
            {c.fire.area > 0 && ' · ' + c.fire.area + ' at last sighting'}
          </small>
        )}
        {!!c.notified?.length && (
          <small>Route sent to {c.notified.map((id) => partnerName(b, id)).join(', ')}</small>
        )}
      </div>
    </div>
  )
}

function SquadReadout({ b, u, seek }: Props) {
  const s = u.squad
  if (!coordinated(b, u)) return <p className="explain">Pairs only · No formation orders</p>
  const order = s.order
  const label = order ? order.formation : s.status
  const confirmed = s.listeners.filter((v) => v.reply === 'Confirmed').length
  const followers = b.units.filter(
    (v) => v.side === u.side && !v.down && v.squad.guide?.active && v.squad.guide.id === u.s.id,
  )
  const repeated = s.listeners.find((v) => v.reply === 'Repeated')
  return (
    <div className="squadReadout">
      <div className="mindLine">
        <b>
          {label}
          {order?.interval ? ' · ' + order.interval + ' m' : ''}
        </b>
        <span>Cohesion {Math.round(s.cohesion)}</span>
      </div>
      <div className="cohesionTrack">
        <div style={{ width: s.cohesion + '%' }} />
      </div>
      {order && (
        <p>
          {
            {
              Column: 'Obstacles ahead',
              Wedge: 'Open approach',
              Line: 'Recent threat on open ground',
              Hold: 'Hold orders',
            }[order.formation]
          }{' '}
          · {radioMode(b, u) === 'Full' ? 'Squad radio' : 'Visual signal'}
          {b.revision >= 63 && order.intent ? ' · ' + order.intent : ''}
        </p>
      )}
      <p>
        {u.down
          ? 'Last direction before going down'
          : order
            ? (order.from === u.s.id ? 'Issued' : 'Received from ' + partnerName(b, order.from)) +
              ' at ' +
              timecode(s.lastHeard)
            : s.refusal
              ? s.refusal.until == null
                ? (s.refusal.backing == null
                    ? 'Insubordination'
                    : 'Mutiny with ' + partnerName(b, s.refusal.backing)) +
                  ' · rejecting ' +
                  partnerName(b, s.refusal.from)
                : 'Refused move · holding ' + Math.max(0, s.refusal.until - b.time).toFixed(1) + 's'
              : s.status === 'Taking command'
                ? 'Reorganizing · ' + Math.max(0, s.ready - b.time).toFixed(1) + 's'
                : s.status === 'Initiative'
                  ? followers.length
                    ? 'Guiding ' + followers.map((v) => last(v.s)).join(', ')
                    : 'Steadying nearby teammates'
                  : s.status === 'Unclear'
                    ? 'Misheard the call · Slowing down'
                    : s.status === 'Scattered'
                      ? s.guide?.active
                        ? 'Keeping pace with ' + partnerName(b, s.guide.id)
                        : 'Lost contact · Slowing down'
                      : 'Waiting for direction'}
        {s.errors > 0 &&
          s.status !== 'Unclear' &&
          ' · ' + s.errors + (s.errors === 1 ? ' unclear call' : ' unclear calls')}
      </p>
      {order?.adjusted && (
        <p>Alternate stop · {distance(order.point!, order.adjusted).toFixed(1)} m from assignment</p>
      )}
      {order?.repeated && (
        <p>Repeat understood · {seconds(s.lastHeard - order.sent)}s from original call</p>
      )}
      {s.status === 'Unclear' && s.lastRepeat === s.lastChange && (
        <p>Asked for a repeat at {timecode(s.lastRepeat)}</p>
      )}
      {s.history.length > 0 && (
        <details className="teamStatus formationLog">
          <summary>
            <span>Formation log</span>
            <b>
              {s.listeners.length ? confirmed + ' / ' + s.listeners.length + ' confirmed' : 'Review'}
            </b>
          </summary>
          {s.listeners.length > 0 && (
            <>
              <p className="explain">Latest order · Replies reaching {last(u.s)}</p>
              <div className="formationReplies">
                {s.listeners.map((v) => (
                  <button
                    key={v.id}
                    data-reply={v.reply}
                    disabled={v.at == null}
                    onClick={() => v.at != null && seek(Math.round(v.at * hz))}
                  >
                    {partnerName(b, v.id)} · {v.reply ?? 'Waiting'}
                    {v.at != null && <time>{timecode(v.at)}</time>}
                  </button>
                ))}
              </div>
            </>
          )}

          {s.history.map((event, i) => (
            <button
              key={event.at + '-' + i}
              aria-current={event.at === b.time ? 'time' : undefined}
              onClick={() => seek(Math.round(event.at * hz))}
            >
              <time>{timecode(event.at)}</time>
              <span>
                {event.title}
                <small>{event.detail}</small>
              </span>
              <ChevronRight size={14} />
            </button>
          ))}
        </details>
      )}
      {repeated && (
        <p>
          Repeated to {partnerName(b, repeated.id)} at {timecode(repeated.at!)}
        </p>
      )}
    </div>
  )
}
function TeamStatus({ u, b, choose }: Props) {
  const t = u.mind.team
  const members = b.units.filter((v) => v.side === u.side && v !== u && !v.reserve)
  const pair = members.find((v) => v.slot === (u.s.buddy ?? u.slot ^ 1))
  function status(v: Unit) {
    const m = v.mind.team
    if (v.down) return v.state
    if (m.covering != null) return 'Covering ' + partnerName(b, b.signals[m.covering].recipients[0].to)
    if (m.crossing && m.crossing.until > b.time) return m.crossing.kind
    if (m.support != null)
      return (
        (m.leg?.flank ? 'Flanking ' + m.leg.flank.toLowerCase() + ' with ' : 'Moving with ') +
        partnerName(b, b.signals[m.support].from)
      )
    if (m.duty != null)
      return taskName(b.signals[m.duty].task) + ' with ' + partnerName(b, b.signals[m.duty].from)
    if (m.requests.length) return 'Checking request'
    if (m.requesting != null)
      return 'Waiting for ' + partnerName(b, b.signals[m.requesting].recipients[0].to)
    if (m.settleUntil > b.time) return 'Settling in'
    return v.state
  }
  if (!members.length) return null
  return (
    <details className="teamStatus">
      <summary>
        <span>
          {u.s.role ?? 'Flexible'} · {pair ? 'Paired with ' + last(pair.s) : 'Unpaired'}
        </span>
        <b>Squad</b>
      </summary>
      <p className="explain">
        {last(u.s)} · {status(u)}
      </p>
      {t.danger && t.danger.until > b.time && (
        <p className="explain">Avoiding an exposed route for {(t.danger.until - b.time).toFixed(1)}s</p>
      )}
      {members.map((v) => {
        const m = t.mates.get(v.s.id)
        return (
          <button key={v.s.id} onClick={() => choose(v)}>
            <Avatar s={v.s} />
            <span>
              <b>
                {last(v.s)}
                {v === pair ? ' · Partner' : ''}
              </b>
              <small>
                {v.s.role ?? 'Flexible'} · {status(v)}
                {coordinated(b, u) && ' · Trust ' + trust(u, v.s.id) + '%'}
              </small>
              {m && m.helped + m.missed > 0 && (
                <small>
                  {m.helped} completed · {m.missed} missed {m.busyUntil > b.time ? '· Try later' : ''}
                </small>
              )}
            </span>
            <ChevronRight size={14} />
          </button>
        )
      })}
    </details>
  )
}
function Thread({ b, u, signal, trace, choose, c: root }: { c: TeamCall } & Props) {
  const c = activeCall(b, root)
  const mapped = signal === root.id
  const request = c.kind === 'Request'
  const related =
    c.returnedFor != null
      ? originCall(b, b.signals[c.returnedFor])
      : b.signals.find((v) => v.returnedFor === c.id)
  const unit = (id: number) => b.units.find((v) => v.s.id === id)!
  const from = unit(c.from),
    r = c.recipients.find((r) => r.to === u.s.id) ?? c.recipients[0],
    to = unit(r.to)
  const cover = c.kind === 'Cover',
    group = !cover && u === from && c.recipients.length > 1
  const role = (v: Unit, title: string) => (
    <button
      className="speaker"
      onClick={() => choose(v)}
      disabled={v === u}
      aria-label={'Inspect ' + v.s.name}
    >
      <Avatar s={v.s} />
      <div>
        <b>{last(v.s)}</b>
        <small>{title}</small>
      </div>
    </button>
  )
  const elapsed = r.arrived == null ? undefined : r.arrived - c.sent
  const rows = details(b, root)
  const pending = c.recipients.filter((r) => r.arrived == null)
  return (
    <div className="transcript mindSection">
      <div className="mindLine">
        <label>
          {cover ? <ShieldCheck size={15} /> : <Radio size={15} />}
          {request
            ? 'Request'
            : cover
              ? c.returnedFor != null
                ? 'Return offer'
                : c.task === 'Rescue'
                  ? 'Rescue cover'
                  : c.task === 'Aid'
                    ? 'First aid'
                    : c.task === 'Reload'
                      ? 'Reload'
                      : 'Covering fire'
              : 'Contact report'}
        </label>
        <div className="callTools">
          <button
            className="mapClues"
            aria-label="Watch exchange"
            title="Replay this call at half speed"
            onClick={() => trace(root.id, root.sent, true)}
          >
            <Play size={12} /> Watch
          </button>
          <button
            className="mapClues"
            aria-pressed={mapped}
            onClick={() => trace(mapped ? undefined : root.id, rows.at(-1)!.at)}
          >
            <MapPin size={13} />
            {mapped ? 'Close map' : 'Map call'}
          </button>
        </div>
      </div>
      <div className="callPair">
        {role(from, request ? 'Requesting' : cover ? 'Guard' : 'Sender')}
        <span>
          <ArrowRight size={16} />
          <small>
            {group ? c.recipients.length + ' sent' : elapsed == null ? 'Sent' : seconds(elapsed) + 's'}
          </small>
        </span>
        {group ? (
          <div className="receiverGroup">
            <UserRound size={19} />
            <div>
              <b>Team</b>
              <small>{c.recipients.length - pending.length} received</small>
            </div>
          </div>
        ) : (
          role(to, request ? 'Asked' : cover ? taskName(c.task) : 'Listener')
        )}
      </div>
      <Coverage c={c} b={b} />
      {root.candidates && (
        <details key={root.id} className="partnerChoice">
          <summary>Why {partnerName(b, root.recipients[0].to)}?</summary>
          <p className="explain">
            {partnerName(b, root.from)}’s preferences at {timecode(root.sent)}.
          </p>
          {root.candidates.map((v) => (
            <div key={v.id}>
              <div>
                <b>{partnerName(b, v.id)}</b>
                <small>{v.reason}</small>
              </div>
              <b>{v.score != null ? v.score.toFixed(1) : '—'}</b>
            </div>
          ))}
        </details>
      )}
      {related && (
        <button className="returnLink" onClick={() => trace(related.id, related.sent)}>
          <CornerDownRight size={14} />
          {c.returnedFor != null ? 'See preceding move' : 'See return offer'} · {timecode(related.sent)}
        </button>
      )}
      <div className="radioEvents">
        {rows.map((e, i) => (
          <button
            key={i}
            className={e.tone + (b.time === e.at ? ' atCall' : '')}
            onClick={() => trace(root.id, e.at)}
          >
            <time>{timecode(e.at)}</time>
            <i />
            <span>
              <b>{e.title}</b>
              <small>{e.body}</small>
            </span>
          </button>
        ))}
      </div>
      {pending.length > 0 && (
        <p className="pendingCall">
          {pending
            .map(
              (r) => last(unit(r.to).s) + (b.outcome || unit(r.to).down ? ' · Missed' : ' · In transit'),
            )
            .join(' / ')}
        </p>
      )}
      {mapped && <p className="explain">Purple · Calls / Red · Threat / Gold · Planned stop</p>}
    </div>
  )
}
export function TeamRadio(props: Props) {
  const { u, b, signal, trace } = props
  const t = u.mind.team
  const [filter, setFilter] = useState('All')
  const [pinned, pin] = useState<number>()
  const anchor = useRef<HTMLDivElement>(null)
  // On a replay jump, keep the selected event visible in the narrow inspector.
  useEffect(() => {
    const panel = anchor.current?.closest('.mindScroll')
    if (!panel || signal != null) return
    const event =
      u.squad.lastRally === b.time
        ? panel.querySelector('.squadReadout')
        : panel.querySelector('.commandReview [aria-current]')?.closest('.commandReview')
    if (!event) return
    const top = event.getBoundingClientRect().top - panel.getBoundingClientRect().top
    panel.scrollTop += top - 5
    const current = event.querySelector('[aria-current]')
    if (current)
      panel.scrollTop += Math.max(
        0,
        current.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom + 5,
      )
  }, [])
  useEffect(() => {
    if (signal == null) return
    pin(originCall(b, b.signals[signal]).id)
    if (filter !== 'All' && b.signals[signal].kind !== filter) setFilter('All')
    anchor.current?.closest('.mindScroll')?.scrollTo({ top: 0 })
  }, [signal])
  const all = t.log.map((id) => b.signals[id])
  const mode = radioMode(b, u)
  const sharedMoves = all.filter((c) => c.kind === 'Cover' && c.recipients[0].result === 'Moving').length
  const filtered = [...new Set(all.map((c) => originCall(b, c)))].filter(
    (c) => filter === 'All' || c.kind === filter || activeCall(b, c).kind === filter,
  )
  const current =
    signal != null
      ? originCall(b, b.signals[signal])
      : (filtered.find((c) => c.id === pinned) ?? filtered[0])
  const name = (id: number) => partnerName(b, id)
  const leader = b.commander(u.side)
  return (
    <>
      <div ref={anchor} className="mindSection radioSummary">
        <div className="mindLine">
          <label>
            <Radio size={15} />
            Contacts & cover
          </label>
          <span>{modes[mode]}</span>
        </div>
        {all.length > 0 && (
          <div className="radioStats">
            <div>
              <b>{all.filter((c) => c.from === u.s.id).length}</b>Sent
            </div>
            <div>
              <b>{all.filter((c) => c.from !== u.s.id).length}</b>Received
            </div>
            <div>
              <b>{sharedMoves}</b>
              {sharedMoves === 1 ? 'Shared move' : 'Shared moves'}
            </div>
          </div>
        )}
        <div className="mindLine">
          <span>{leader ? 'Led by ' + last(leader.s) : 'No active leader'}</span>
          <span>
            {all.length === 0
              ? 'No exchanges yet'
              : all.length === 1
                ? '1 call'
                : 'Last ' + all.length + ' calls'}
          </span>
        </div>
        <CommandReview {...props} />
        <SquadReadout {...props} />
        <TeamStatus {...props} />
      </div>
      {current ? (
        <Thread {...props} c={current} />
      ) : (
        <div className="mindSection">
          <p className="explain">
            {mode === 'Silent'
              ? 'Radio silence · Visual signals only'
              : !filtered.length && all.length
                ? 'No matching calls yet.'
                : u.down || b.outcome
                  ? 'No contact reports or cover calls.'
                  : mode === 'Reports'
                    ? 'Reports only · No covering fire'
                    : 'Listening for calls.'}
          </p>
        </div>
      )}
      {mode !== 'Silent' && (
        <div className="mindSection radioHistory">
          <div className="callFilters">
            {['All', 'Contact', 'Request', 'Cover'].map((f) => (
              <button
                key={f}
                aria-pressed={f === filter}
                onClick={() => {
                  if (signal != null) trace()
                  pin(undefined)
                  setFilter(f)
                }}
              >
                {f === 'All'
                  ? 'All calls'
                  : f === 'Contact'
                    ? 'Reports'
                    : f === 'Request'
                      ? 'Requests'
                      : 'Cover'}
              </button>
            ))}
          </div>
          {pinned != null && signal == null && (
            <button className="followCalls" onClick={() => pin(undefined)}>
              Follow latest call
            </button>
          )}
          {filtered.map((c) => {
            const sent = c.from === u.s.id,
              r = c.recipients.find((r) => r.to === u.s.id) ?? c.recipients[0]
            const flank = activeCall(b, c).recipients[0].destination?.flank
            const partner = sent ? (c.recipients.length > 1 ? 'Team' : name(r.to)) : name(c.from)
            return (
              <button
                key={c.id}
                className="radioRow"
                aria-pressed={c === current}
                onClick={(e) => {
                  if (signal != null) trace()
                  pin(c.id)
                  e.currentTarget.closest('.mindScroll')?.scrollTo({ top: 0 })
                }}
              >
                <time>{timecode(sent ? c.sent : (r.arrived ?? c.sent))}</time>
                {sent ? <ArrowRight size={13} /> : <CornerDownRight size={13} />}
                <span>
                  <b>{(sent ? 'To ' : 'From ') + partner}</b>
                  <small>
                    {c.kind === 'Contact'
                      ? 'Contact report'
                      : (c.kind === 'Request'
                          ? taskName(c.task) + ' request'
                          : c.returnedFor != null
                            ? 'Return offer'
                            : 'Cover') +
                        ' · ' +
                        (flank
                          ? 'Flank ' + flank.toLowerCase()
                          : (activeCall(b, c).recipients[0].result ??
                            r.result ??
                            (b.outcome ? 'Missed' : 'Sent')))}
                  </small>
                </span>
                <ChevronRight size={14} />
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}
