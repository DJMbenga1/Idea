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
import { bearing } from './perception'
import { timecode } from './analysis'
import type { Battle, Unit } from './sim'
import { radioMode, type TeamCall } from './team'

const tag = (n: number) => '#' + String(n).padStart(2, '0')
export type TraceCall = (id?: number, time?: number, watch?: boolean) => void
const modes = { Full: 'Reports + cover', Reports: 'Reports only', Silent: 'Radio silence' }
type Props = { b: Battle; u: Unit; signal?: number; trace: TraceCall; choose: (v: Unit) => void }

function seconds(t: number) {
  return (Math.round(t * 1000) / 1000).toFixed(3).replace(/0$/, '')
}
function details(b: Battle, c: TeamCall) {
  const name = (id: number) => last(b.units.find((v) => v.s.id === id)!.s)
  const from = name(c.from)
  const cover = c.kind === 'Cover'
  const rows = [
    {
      at: c.sent,
      title: from + (cover ? ' offered cover' : ' sent a report'),
      body:
        tag(c.track) +
        ' · ' +
        bearing(c.origin, c.point) +
        ' · ' +
        Math.round(distance(c.origin, c.point)) +
        ' m',
      tone: 'sender',
    },
  ]
  for (const r of c.recipients) {
    const to = name(r.to)
    if (r.arrived == null) continue
    const delay = seconds(r.arrived - c.sent) + 's'
    rows.push({
      at: r.arrived,
      title: to + ' · ' + (r.result ?? 'Received'),
      body: '+' + delay + (r.track ? ' · ' + tag(r.track) : '') + (r.reason ? ' · ' + r.reason : ''),
      tone: r.result === 'Moving' ? 'moved' : 'recipient',
    })
    if (r.replyAt != null)
      rows.push({
        at: r.replyAt,
        title: from + ' heard the reply',
        body: to + (r.result === 'Moving' ? ' acknowledged the move' : ' declined cover'),
        tone: 'sender',
      })
    if (r.stopped != null)
      rows.push({
        at: r.stopped,
        title: to + ' ended the move',
        body: r.progress!.toFixed(1) + ' m · ' + r.stopReason,
        tone: 'moved',
      })
  }
  if (c.ended != null)
    rows.push({ at: c.ended, title: from + ' stopped covering', body: c.endReason!, tone: 'sender' })
  if (c.recalled != null)
    rows.push({
      at: c.recalled,
      title: name(c.recipients[0].to) + ' heard the recall',
      body: '+' + seconds(c.recalled - c.ended!) + 's after cover ended',
      tone: 'recipient',
    })
  return rows.sort((a, b) => a.at - b.at)
}
function Thread({ b, u, signal, trace, choose, c }: { c: TeamCall } & Props) {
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
  const rows = details(b, c)
  const pending = c.recipients.filter((r) => r.arrived == null)
  const over = !!b.outcome
  return (
    <div className="transcript mindSection">
      <div className="mindLine">
        <label>
          {cover ? <ShieldCheck size={15} /> : <Radio size={15} />}
          {cover ? 'Covering fire' : 'Contact report'}
        </label>
        <div className="callTools">
          <button
            className="mapClues"
            aria-label="Watch exchange"
            title="Replay this call at half speed"
            onClick={() => trace(c.id, c.sent, true)}
          >
            <Play size={12} /> Watch
          </button>
          <button
            className="mapClues"
            aria-pressed={signal === c.id}
            onClick={() => trace(signal === c.id ? undefined : c.id, rows.at(-1)!.at)}
          >
            <MapPin size={13} />
            {signal === c.id ? 'Close map' : 'Map call'}
          </button>
        </div>
      </div>
      <div className="callPair">
        {role(from, cover ? 'Covering' : 'Sender')}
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
          role(to, cover ? 'Receiver' : 'Listener')
        )}
      </div>
      {cover && r.result === 'Moving' && (
        <div className="boundRead">
          <Footprints size={15} />
          <b>{r.progress!.toFixed(1)} m</b>
          <span>{r.stopped != null ? 'Move ended' : over ? 'At battle end' : 'Moving under cover'}</span>
          <small>{seconds((r.stopped ?? b.time) - r.arrived!)}s</small>
        </div>
      )}
      <div className="radioEvents">
        {rows.map((e, i) => (
          <button
            key={i}
            className={e.tone + (b.time === e.at ? ' atCall' : '')}
            onClick={() => trace(c.id, e.at)}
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
            .map((r) => last(unit(r.to).s) + (over || unit(r.to).down ? ' · Missed' : ' · In transit'))
            .join(' / ')}
        </p>
      )}
      <p className="explain">
        {signal === c.id
          ? 'Purple links show radio traffic. The red arrow marks the reported direction.'
          : 'Select a time to replay the exchange. Contact numbers belong to each soldier.'}
      </p>
    </div>
  )
}
export function TeamRadio(props: Props) {
  const { u, b, signal, trace } = props
  const t = u.mind.team
  const [filter, setFilter] = useState('All')
  const [pinned, pin] = useState<number>()
  const anchor = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (signal == null) return
    pin(signal)
    if (filter !== 'All' && b.signals[signal].kind !== filter) setFilter('All')
    anchor.current?.closest('.mindScroll')?.scrollTo({ top: 0 })
  }, [signal])
  const all = t.log.map((id) => b.signals[id])
  const mode = radioMode(b, u)
  const filtered = all.filter((c) => filter === 'All' || c.kind === filter)
  const current =
    signal != null ? b.signals[signal] : (filtered.find((c) => c.id === pinned) ?? filtered[0])
  const name = (id: number) => last(b.units.find((v) => v.s.id === id)!.s)
  const leader = b.commander(u.side)
  return (
    <>
      <div ref={anchor} className="mindSection radioSummary">
        <div className="mindLine">
          <label>
            <Radio size={15} />
            Team radio
          </label>
          <span>{modes[mode]}</span>
        </div>
        <div className="radioStats">
          <div>
            <b>{all.filter((c) => c.from === u.s.id).length}</b>Sent
          </div>
          <div>
            <b>{all.filter((c) => c.from !== u.s.id).length}</b>Received
          </div>
          <div>
            <b>{all.filter((c) => c.kind === 'Cover' && c.recipients[0].result === 'Moving').length}</b>
            Shared moves
          </div>
        </div>
        <div className="mindLine">
          <span>{leader ? 'Led by ' + last(leader.s) : 'No active leader'}</span>
          <span>Last {all.length} calls</span>
        </div>
      </div>
      {current ? (
        <Thread {...props} c={current} />
      ) : (
        <div className="mindSection">
          <p className="explain">
            {mode === 'Silent'
              ? 'Radio silence. Each soldier relies on their own sight, hearing and memory.'
              : !filtered.length && all.length
                ? 'No matching calls yet.'
                : u.down || b.outcome
                  ? 'No radio contact.'
                  : mode === 'Reports'
                    ? 'Waiting for a contact report. This team cannot offer covering fire.'
                    : 'Waiting for a call. Try Next radio to follow a report or Next bound to see this soldier accept cover.'}
          </p>
        </div>
      )}
      {mode !== 'Silent' && (
        <div className="mindSection radioHistory">
          <div className="callFilters">
            {['All', 'Contact', 'Cover'].map((f) => (
              <button
                key={f}
                aria-pressed={f === filter}
                onClick={() => {
                  if (signal != null) trace()
                  pin(undefined)
                  setFilter(f)
                }}
              >
                {f === 'All' ? 'All calls' : f === 'Contact' ? 'Reports' : 'Cover'}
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
                      : 'Cover · ' + (r.result ?? (b.outcome ? 'Missed' : 'Sent'))}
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
