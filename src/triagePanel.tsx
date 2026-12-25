import { Crosshair, HeartPulse } from 'lucide-react'
import { rescueTitle } from './lifeline'
import { clock, last, type Route } from './model'
import type { Battle, Unit } from './sim'
import { condition } from './care'
import { careHistory, criticalBlood, needsAid, untreatedSeconds, urgency, drillResult } from './triage'
import { pressingWound } from './unitText'
import { Avatar } from './ui'

// The last thing that happened to a casualty who is no longer waiting for care.
function lastCare(p: Unit, team: Unit[]) {
  if (p.dead)
    return p.deathAt == null ? '' : (p.blood < criticalBlood ? 'Blood loss · ' : '') + clock(p.deathAt)
  return careHistory(p, team)
    .at(-1)
    ?.replace(/^(\d+:\d+)\.\d+ · (.+)$/, '$2 · $1')
}

export function TriagePanel({
  b,
  side,
  switchTeam,
  track,
  prioritize,
  divert,
  autoPause,
  setAutoPause,
}: {
  b: Battle
  side: number
  switchTeam: (n: number) => void
  track: (u: Unit) => void
  divert?: (route: Route) => void
  prioritize?: (id: number | null) => void
  autoPause: boolean
  setAutoPause: (v: boolean) => void
}) {
  const team = b.units.filter((u) => u.side === side && !u.reserve)
  const patients = team
    .filter((p) => p.down && !p.human.surrendered)
    .sort((a, d) => untreatedSeconds(a) - untreatedSeconds(d) || Number(a.dead) - Number(d.dead))
  const medics = team.filter((v) => v.medic && !v.down)
  const rescue = !!b.crew.length && !side
  const drill = b.plan.triageDrill
  const live = !b.outcome
  return (
    <div className={rescue ? 'triagePanel lifeline' : 'triagePanel'}>
      {(rescue || drill || b.plan.adversary) && (
        <div className="triageHead">
          <div className="triageRow">
            <h3>{rescue ? b.plan.mission.name : drill ? 'Field exercise' : 'Casualties'}</h3>
            {!drill && b.plan.adversary && (
              <select
                aria-label="Triage team"
                value={side}
                onChange={(e) => switchTeam(+e.target.value)}
              >
                <option value={0}>Gold</option>
                <option value={1}>Red</option>
              </select>
            )}
            {rescue && <b>{rescueTitle(b)}</b>}
            {drill && <b>{drillResult(b)}</b>}
          </div>
          {rescue && (
            <div className="pickupControl">
              <p>{live ? 'Both crew to the pickup by 01:15' : 'Pickup · ' + b.pickup}</p>
              {live && (
                <div className="segments" role="group" aria-label="Pickup point">
                  {(['North', 'Center', 'South'] as const).map((route) => (
                    <button
                      key={route}
                      disabled={!divert}
                      aria-pressed={b.pickup === route}
                      className={b.pickup === route ? 'on' : ''}
                      onClick={(e) => {
                        e.currentTarget.blur()
                        divert?.(route)
                      }}
                    >
                      {route}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      <div className="triageList">
        {patients.length === 0 && <p className="triageEmpty">No casualties.</p>}
        {patients.map((p) => {
          const marked = !side && b.priority === p.s.id
          const bleeding = needsAid(p)
          const helper = p.dead ? undefined : (team.find((v) => v.aid?.patient === p) ?? p.draggedBy)
          const aid = helper?.aid
          const settled = p.dead || p.evacuatedAt != null
          const line = settled ? lastCare(p, team) : pressingWound(p)
          const care = !settled && !bleeding && !helper && lastCare(p, team)
          const category = bleeding ? urgency(p) : condition(p)
          const color = category === 'Immediate' || p.dead ? 'red' : bleeding ? 'gold' : 'green'
          return (
            <section key={p.s.id} className={'triageCase ' + (marked ? 'designated' : '')}>
              <div className="triageRow">
                <button
                  className="triageTrack"
                  disabled={p.evacuatedAt != null}
                  title={'Follow ' + last(p.s)}
                  onClick={() => track(p)}
                >
                  <Avatar s={p.s} />
                  <span>
                    <b>{p.s.name}</b>
                    <small>
                      {!settled &&
                        p.convoyIndex != null &&
                        patients.some((v) => v.convoyIndex == null) &&
                        (b.plan.mission.task ? 'Aircrew' : 'Convoy') + (line ? ' · ' : '')}
                      {line}
                    </small>
                  </span>
                  {p.evacuatedAt == null && <Crosshair size={13} />}
                </button>
                <label className={color}>{category}</label>
              </div>
              {bleeding && (
                <div className="triageRow">
                  <span>Blood {Math.round(p.blood)}%</span>
                  <b className={color} title="Time left without care">
                    ~{Math.ceil(untreatedSeconds(p))}s left
                  </b>
                </div>
              )}
              {helper && (
                <div className="triageWork">
                  <div className="triageRow">
                    {last(helper.s)} ·{' '}
                    {aid
                      ? p.compression
                        ? 'Applying pressure'
                        : aid.started
                          ? 'Treating'
                          : 'On the way'
                      : helper.drag?.rescue
                        ? helper.drag.linked
                          ? 'Pulling to cover'
                          : helper.state
                        : helper.drag?.linked
                          ? 'Evacuating'
                          : 'Collecting'}
                  </div>
                  {aid?.started && (
                    <div className="triageBar">
                      <i style={{ width: (100 * aid.elapsed) / aid.duration + '%' }} />
                    </div>
                  )}
                </div>
              )}
              {bleeding &&
                !helper &&
                (prioritize && !side && live ? (
                  <button
                    className="secondary wide"
                    aria-pressed={marked}
                    onClick={(e) => {
                      e.currentTarget.blur()
                      prioritize(marked ? null : p.s.id)
                    }}
                  >
                    {marked ? 'Clear priority' : 'Prioritize ' + last(p.s)}
                  </button>
                ) : (
                  marked && <small>Priority</small>
                ))}
              {care && <small>{care}</small>}
            </section>
          )
        })}
      </div>
      <div className="triageFoot">
        <div className="triageRow">
          <b>
            <HeartPulse size={15} />{' '}
            {medics.length > 1
              ? medics.length + ' medics'
              : medics.length
                ? 'Medic · ' + last(medics[0].s)
                : 'No medic'}
          </b>
          <span>
            {team.reduce((sum, v) => sum + Number(!v.down) * (Number(v.kit) + v.sparesMedical), 0)}{' '}
            dressings
          </span>
        </div>
        {!drill && live && (
          <label>
            <input
              type="checkbox"
              checked={autoPause}
              onChange={(e) => setAutoPause(e.target.checked)}
            />{' '}
            Pause on friendly casualty
          </label>
        )}
      </div>
    </div>
  )
}
