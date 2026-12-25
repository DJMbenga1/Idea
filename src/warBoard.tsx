import { strength, maxTeam, payroll, type Report } from './campaign'
import { eliteRequirement, memberById } from './career'
import { factions } from './factions'
import { stations } from './liaison'
import { Insignia } from './liaisonTelex'
import { buildingCost, bunks, finderCost } from './management'
import { bonusText } from './bonus'
import { cash, date, last, rank, rate, type Mission, type Plan } from './model'
import type { UI } from './ui'
import { finalMission } from './world'
import {
  finalOrders,
  finalRep,
  finalist,
  forecastWin,
  gearNames,
  gearProgress,
  nextRank,
  progressAt,
  share,
} from './war'

export function CampaignGoal({ ui }: { ui: UI }) {
  const { c } = ui
  const side = finalist(c)
  return (
    <button className="warGoal" onClick={() => ui.go(c.verdict ? 'Reports' : 'Contracts')}>
      <strong>
        {c.verdict
          ? c.verdict.winner + ' won the war'
          : side
            ? 'Final operation · ' + side
            : 'Decide who governs Drevnik'}
      </strong>
      <span>
        {c.verdict
          ? '[9] Campaign record · Free play'
          : side
            ? '[3] Review ' + finalOrders[side].name
            : '[3] Rank 5 + 50% influence for one client'}{' '}
        ↗
      </span>
    </button>
  )
}

export function WarBoard({ ui }: { ui: UI }) {
  const { c } = ui
  const final = finalMission(c)
  const beds = bunks(c)
  const members = strength(c)
  const cost = payroll(c)
  const trainees = c.team.filter((s) => !c.files[s.id].elite).sort((a, b) => b.ops - a.ops)
  const candidate = trainees.find((s) => !eliteRequirement(s, c.files[s.id]))
  const ready = rank(c.rep) >= 3 && !c.management.directionFinder
  const tasks = members < maxTeam || c.funds < cost || candidate || ready
  return (
    <section className="panel warBoard" aria-label="Campaign progress">
      <div className="warHeadline">
        {c.verdict ? (
          <button onClick={() => ui.go('Reports')}>Free play · {c.verdict.winner} won the war ↗</button>
        ) : (
          <strong>Decide who governs Drevnik</strong>
        )}
        <span>
          {c.rep} rep{c.rep < finalRep && ' · ' + nextRank(c.rep)}
        </span>
      </div>
      {!c.verdict && !final && (
        <p>The final operation needs {c.rep < finalRep && 'rank 5 and '}50% influence for one client.</p>
      )}
      <div className="warSides">
        {factions.map((side) => {
          const { influence, tier, held, arsenal } = progressAt(c, side)
          const next = gearNames(side, tier, tier + 1)[0]
          const pay = rate(c.standing[side])
          return (
            <div key={side}>
              <div className="warSide" style={{ color: stations[side].color }}>
                <Insignia side={side} />
                <strong>
                  {side} · {share(influence)}
                </strong>
                <span title="Each removes one opponent from the final battle">{held}/4 districts</span>
              </div>
              <div className="warTerms">
                <button onClick={() => ui.gear(side)}>
                  Gear {tier}/4 · {next ? 'Next ' + next + ' ' + gearProgress(arsenal) : 'Full access'} ↗
                </button>
                {pay !== 0 && (
                  <span className={pay > 0 ? 'green' : 'red'}>
                    {pay > 0 ? '+' : '−'}
                    {Math.abs(pay)}% pay
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
      {final && (
        <div className="finalOrder">
          <div>
            <b>
              Final operation · {final.client} / {final.name}
            </b>
            <p>
              {finalOrders[final.client].aim} {final.location} · {cash(final.pay)}
            </p>
          </div>
          <button className="primary" onClick={() => ui.brief(final)}>
            Review final operation ↗
          </button>
        </div>
      )}
      {tasks && (
        <div className="warCompany">
          {members < beds ? (
            <button onClick={() => ui.go('Recruitment')}>
              {members}/{beds} bunks · Recruit ↗
            </button>
          ) : (
            beds < maxTeam && (
              <button onClick={ui.depot}>
                Bunks full · Expand · {cash(buildingCost(c, 'Quarters'))} ↗
              </button>
            )
          )}
          {c.funds < cost && (
            <button onClick={() => ui.go('Finances')}>
              <span className="red">Payroll short {cash(cost - c.funds)} ↗</span>
            </button>
          )}
          {candidate && (
            <button onClick={() => ui.profile(candidate.id, 'Development')}>
              Designate {last(candidate)} elite ↗
            </button>
          )}
          {ready && <button onClick={ui.depot}>Direction finder · {cash(finderCost)} ↗</button>}
        </div>
      )}
    </section>
  )
}

export function Stakes({ ui, m, plan }: { ui: UI; m: Mission; plan?: Plan }) {
  const { c } = ui
  if (m.finale)
    return (
      <div className="stakes">
        <p className="gold">
          <b>Win the war for {m.client}.</b> {m.story} Defeat leaves the war open.
        </p>
      </div>
    )
  const win = forecastWin(c, m)
  const before = progressAt(c, m.client)
  return (
    <div className="stakes">
      <b style={{ color: stations[m.client].color }}>
        On victory · {m.client} {share(before.influence)} → at least {share(win.influence)}
      </b>
      <p>
        +{win.rep} rep
        {win.held > before.held && ' · ' + win.held + '/4 districts held'}
        {win.unlocks.length > 0 && ' · Unlock ' + win.unlocks.join(', ')}
      </p>
      {m.bonus && (
        <p>
          <b className="extra">
            Side goal · {m.bonus.kind} · +{cash(m.bonus.pay)}
          </b>
          <br />
          {bonusText(m.bonus, plan)}. Optional, paid only with a win.
        </p>
      )}
    </div>
  )
}

export function WarReturn({ ui, report }: { ui: UI; report: Report }) {
  const m = report.record.plan.mission
  if (!report.campaign) return null
  const { before, after } = report.campaign
  const unlocked = gearNames(m.client, before.tier, after.tier)
  const next = gearNames(m.client, after.tier, after.tier + 1)[0]
  const current = ui.c.day === report.day + 1
  const changes = [
    before.held !== after.held && 'Districts ' + before.held + ' → ' + after.held,
    after.rep < finalRep && nextRank(after.rep),
  ].filter(Boolean)
  return (
    <section className="panel warReturn">
      <div>
        <b style={{ color: stations[m.client].color }}>
          {m.client} influence · {share(before.influence)} → {share(after.influence)}
        </b>
        {changes.length > 0 && <span>{changes.join(' · ')}</span>}
        {m.finale && current && report.outcome !== 'Secured' && (
          <p className="gold">
            The war continues.{' '}
            {after.rep < finalRep
              ? 'Restore rank 5 to try again.'
              : 'The final operation can be attempted again.'}
          </p>
        )}
      </div>
      {unlocked.length > 0 ? (
        <button onClick={() => ui.gear(m.client)}>Unlocked · {unlocked.join(', ')} ↗</button>
      ) : (
        next && (
          <button onClick={() => ui.gear(m.client)}>
            {next} · {gearProgress(before.arsenal)} → {gearProgress(after.arsenal)} ↗
          </button>
        )
      )}
      {current && finalist(ui.c) && (
        <button className="primary" onClick={() => ui.go('Contracts')}>
          Final operation ↗
        </button>
      )}
    </section>
  )
}

export function Epilogue({ ui }: { ui: UI }) {
  const v = ui.c.verdict
  if (!v) return null
  return (
    <section className="panel epilogue">
      <div>
        <label>
          {date(v.day)} · Ceasefire / {v.operation}
        </label>
        <h1 style={{ color: stations[v.winner].color }}>{v.winner} wins the war</h1>
        <p>{finalOrders[v.winner].ending}</p>
        <p>
          {v.company} secured {v.wins} contracts. At the ceasefire, {v.winner} had {share(v.influence)}{' '}
          influence and held {v.districts} of 4 districts. {v.displaced.toLocaleString('en-US')}{' '}
          residents were displaced.
        </p>
        <div className="warLedger" aria-label="Paid contracts by client">
          {factions
            .filter((side) => v.paid[side])
            .map((side) => (
              <span key={side} style={{ color: stations[side].color }}>
                {side} · {v.paid[side]} paid
              </span>
            ))}
        </div>
      </div>
      <div>
        <label>Service roll · Deployments at ceasefire</label>
        <div className="serviceRoll">
          {v.veterans.map((s) => (
            <button key={s.id} disabled={!memberById(ui.c, s.id)} onClick={() => ui.profile(s.id)}>
              {s.name} · {s.ops}
              {s.elite && ' · Elite ' + s.elite}
              {s.status && ' · ' + s.status} ↗
            </button>
          ))}
        </div>
        {v.fallen.length ? (
          <details className="fieldNotes" open={v.fallen.length <= 3}>
            <summary>In memory · {v.fallen.length} fallen</summary>
            <div className="serviceRoll">
              {v.fallen.map((s) => (
                <button key={s.id} onClick={() => ui.profile(s.id)}>
                  {s.name} ↗
                </button>
              ))}
            </div>
          </details>
        ) : (
          <p>No company fatalities.</p>
        )}
      </div>
    </section>
  )
}
