import { strength, maxTeam, payroll, type Report } from './campaign'
import { eliteRequirement, memberById } from './career'
import { factions } from './factions'
import { stations } from './liaison'
import { Insignia } from './liaisonTelex'
import { buildingCost, bunks, finderCost } from './management'
import { bonusText } from './bonus'
import { cash, date, last, rank, type Mission, type Plan } from './model'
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
            : '[3] Final operation · Rank 5 + 50% influence for one client'}{' '}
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
  const candidate = trainees.find((s) => !eliteRequirement(s, c.files[s.id])) ?? trainees[0]
  return (
    <section className="panel warBoard" aria-label="Campaign progress">
      <div className="warHeadline">
        {c.verdict ? (
          <button onClick={() => ui.go('Reports')}>Free play · {c.verdict.winner} won the war ↗</button>
        ) : (
          <strong>Decide who governs Drevnik · Win a final operation</strong>
        )}
        <span>
          {c.rep} rep · {nextRank(c.rep)}
        </span>
      </div>
      {!c.verdict && (
        <p>
          Reach rank 5 ({finalRep} rep) and 50% influence for one client. Each district they hold removes
          one opponent from the final battle.
        </p>
      )}
      <div className="warSides">
        {factions.map((side) => {
          const { influence, tier, held, arsenal } = progressAt(c, side)
          const next = gearNames(side, tier, tier + 1)[0]
          return (
            <div key={side}>
              <div className="warSide" style={{ color: stations[side].color }}>
                <Insignia side={side} />
                <strong>
                  {side} · {share(influence)}
                </strong>
                <span>{held}/4 districts</span>
              </div>
              {!c.verdict && <p>{finalOrders[side].aim}</p>}
              <button onClick={() => ui.gear(side)}>
                Gear {tier}/4 · {next ? 'Next ' + next + ' ' + gearProgress(arsenal) : 'Full access'} ↗
              </button>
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
              {final.task} · {final.location} · {cash(final.pay)}. Win for {final.client} or keep taking
              other contracts.
            </p>
          </div>
          <button className="primary" onClick={() => ui.brief(final)}>
            Review final operation ↗
          </button>
        </div>
      )}
      <div className="warCompany">
        <button onClick={() => ui.go(members < beds ? 'Recruitment' : 'Personnel')}>
          {members}/{beds} bunks · {members < beds ? 'Recruit' : 'View roster'} ↗
        </button>
        {beds < maxTeam && (
          <button onClick={ui.depot}>
            Expand to {Math.min(beds + 4, maxTeam)} · {cash(buildingCost(c, 'Quarters'))} ↗
          </button>
        )}
        <button onClick={() => ui.go('Finances')} title="See the seven-day forecast without deployments">
          {c.funds < cost ? (
            <span className="red">Rest day · Short {cash(cost - c.funds)}</span>
          ) : (
            'Payroll ' + cash(cost) + '/day'
          )}{' '}
          ↗
        </button>
        <button
          onClick={() => (candidate ? ui.profile(candidate.id, 'Development') : ui.go('Personnel'))}
        >
          {c.team.length - trainees.length} elite ·{' '}
          {candidate
            ? last(candidate) +
              ' · ' +
              (eliteRequirement(candidate, c.files[candidate.id]) || 'Designate elite')
            : 'Personnel'}{' '}
          ↗
        </button>
        <button onClick={() => (c.management.directionFinder ? ui.armory() : ui.depot())}>
          {c.management.directionFinder
            ? 'Direction finder · Issue two radios'
            : 'Direction finder · ' + (rank(c.rep) < 3 ? 'Rank 3' : cash(finderCost))}{' '}
          ↗
        </button>
      </div>
    </section>
  )
}

export function Stakes({ ui, m, plan }: { ui: UI; m: Mission; plan?: Plan }) {
  const { c } = ui
  const win = forecastWin(c, m)
  const before = progressAt(c, m.client)
  const next = gearNames(m.client, before.tier, before.tier + 1)[0]
  return (
    <div className="stakes">
      {m.finale && (
        <p className="gold">
          <b>Final operation · Win the war for {m.client}.</b> {m.story} Defeat leaves the war open.
        </p>
      )}
      <b style={{ color: stations[m.client].color }}>
        On victory · {m.client} {share(before.influence)} → at least {share(win.influence)}
      </b>
      <p>
        +{win.rep} rep · {win.territorial ? win.held + '/4 districts held' : 'Control unchanged'}
        {win.unlocks.length > 0
          ? ' · Unlock ' + win.unlocks.join(', ')
          : next && ' · ' + next + ' ≥ ' + gearProgress(win.arsenal)}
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
  return (
    <section className="panel warReturn">
      <div>
        <b style={{ color: stations[m.client].color }}>
          {m.client} influence · {share(before.influence)} → {share(after.influence)}
        </b>
        <span>
          Districts {before.held} → {after.held} · {after.rep} rep · {nextRank(after.rep)}
        </span>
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
          {factions.map((side) => (
            <span key={side} style={{ color: stations[side].color }}>
              {side} · {v.paid[side]} paid
            </span>
          ))}
        </div>
        <small>
          The result is permanent. You can keep this company and take contracts in free play.
        </small>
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
