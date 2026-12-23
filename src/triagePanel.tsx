import { Crosshair, HeartPulse } from 'lucide-react'
import { rescueTitle } from './lifeline'
import { last, type Route } from './model'
import type { Battle, Unit } from './sim'
import { condition, bloodLossRate, injuryName } from './care'
import { openWounds, woundSummary } from './wounds'
import { careHistory, needsAid, untreatedSeconds, urgency, drillResult } from './triage'
import { Avatar } from './ui'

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
  const waiting = patients.filter(needsAid)
  const rescue = !!b.crew.length && !side
  const drill = b.plan.triageDrill
  const live = !b.outcome
  return (
    <div className={rescue ? 'triagePanel lifeline' : 'triagePanel'}>
      <div className="triageHead">
        <div className="triageRow">
          <h3>{rescue ? b.plan.mission.name : drill ? 'Field exercise' : 'Casualty board'}</h3>
          {!drill && b.plan.adversary && (
            <select aria-label="Triage team" value={side} onChange={(e) => switchTeam(+e.target.value)}>
              <option value={0}>Gold</option>
              <option value={1}>Red</option>
            </select>
          )}
          {rescue && <b>{rescueTitle(b)}</b>}
          {drill && <b>{drillResult(b)}</b>}
        </div>
        {drill && (
          <p>
            {live
              ? b.tick === 0
                ? 'Evacuate both men in 60 seconds. Choose who goes first or let Voss decide, then press Play.'
                : 'Stabilize both casualties and drag them to safety before time runs out.'
              : b.outcome === 'Secured'
                ? 'Both casualties reached field care. Try treating Hayes first to compare outcomes.'
                : 'Cole needed care first. Try a rematch and compare when Voss reached him.'}
          </p>
        )}
        {rescue ? (
          <div className="pickupControl">
            <p>{live ? 'Bring both crew to the marked post by 01:15.' : 'Final pickup · ' + b.pickup}</p>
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
        ) : (
          <div className="triageTotals">
            <div>
              <b className={waiting.length ? 'red' : ''}>{waiting.length}</b>
              <label>Bleeding</label>
            </div>
            <div>
              <b>{patients.filter((p) => !needsAid(p) && !p.dead && p.evacuatedAt == null).length}</b>
              <label>Stable</label>
            </div>
            <div>
              <b>{patients.filter((p) => p.evacuatedAt != null).length}</b>
              <label>Evacuated</label>
            </div>
          </div>
        )}
      </div>
      <div className="triageList">
        {patients.length === 0 && <p className="triageEmpty">No casualties.</p>}
        {patients.map((p) => {
          const helper = team.find((v) => v.aid?.patient === p) ?? p.draggedBy
          const aid = helper?.aid

          const marked = !side && b.priority === p.s.id
          const bleeding = needsAid(p)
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
                      {p.convoyIndex != null ? (b.plan.mission.task ? 'Aircrew · ' : 'Convoy · ') : ''}
                      {p.wounds.length
                        ? b.revision >= 57
                          ? openWounds(p)[0]
                            ? woundSummary(openWounds(p)[0])
                            : woundSummary(p.wounds.at(-1)!)
                          : injuryName(p.wounds.at(-1)!)
                        : p.injury}
                    </small>
                  </span>
                  {p.evacuatedAt == null && <Crosshair size={13} />}
                </button>
                <label className={color}>{category}</label>
              </div>
              {bleeding && (
                <>
                  <div className="triageRow">
                    <span>Blood {Math.round(p.blood)}%</span>
                    <b className={color}>~{Math.ceil(untreatedSeconds(p))}s untreated</b>
                  </div>
                  <div className={'triageBar ' + color}>
                    <i style={{ width: p.blood + '%' }} />
                  </div>
                  <div className="triageRow">
                    <small>Loss {bloodLossRate(p).toFixed(2)}%/s</small>
                    <small>Shock {Math.round(p.human.shock)}%</small>
                  </div>
                </>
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
                    {aid?.started && <b>{(aid.duration - aid.elapsed).toFixed(1)}s</b>}
                  </div>
                  {aid?.started && (
                    <div className="triageBar">
                      <i style={{ width: (100 * aid.elapsed) / aid.duration + '%' }} />
                    </div>
                  )}
                  {helper?.traumaBag && helper.medic && aid && <small>Trauma bag in use</small>}
                  {aid?.usePatientKit && <small>Using casualty’s dressing</small>}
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
                  <small>{marked ? 'Marked for priority' : 'Waiting for help'}</small>
                ))}
              {careHistory(p, team).map((item) => (
                <small key={item}>{item}</small>
              ))}
            </section>
          )
        })}
      </div>
      <div className="triageFoot">
        <div className="triageRow">
          <b>
            <HeartPulse size={15} />{' '}
            {medics.length === 1 ? 'Medic · ' + last(medics[0].s) : medics.length + ' medics'}
          </b>
          <span>
            {team.reduce((sum, v) => sum + Number(!v.down) * (Number(v.kit) + v.sparesMedical), 0)}{' '}
            dressings
          </span>
        </div>
        {live && patients.length > 0 && (
          <small>Time left without care · Priority applies when safe.</small>
        )}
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
