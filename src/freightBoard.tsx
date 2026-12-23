import type { Foreign } from './factions'
import { ArrowUpRight, Inbox, PackageOpen } from 'lucide-react'
import {
  arrival,
  clearance,
  contents,
  invoice,
  openFreight,
  reserved,
  routes,
  sponsors,
} from './freight'
import { active, storage, stored } from './management'
import { cash, date, places } from './model'
import { dealers } from './market'
import { offers } from './campaign'
import { roadClosure } from './frontline'
import type { UI } from './ui'
import './freight.css'

// Quartermaster's recognition silhouettes. Shared scale and colour with the
// timetable, drawn on a 128 by 44 dot grid.
function Transport({ air }: { air: boolean }) {
  return (
    <svg
      className="freightMark"
      viewBox="0 0 128 44"
      aria-hidden="true"
      shapeRendering="crispEdges"
      fill="currentColor"
    >
      {air ? (
        <>
          <path d="M5 6H15L31 20H52L45 16H84V19H98L105 22L111 27L119 30L121 34L117 36H50L44 33L12 25Z" />
          <path d="M29 22L38 18H67L76 24L39 27H26ZM5 22H26V25H5ZM66 19H77V27H66Z" />
          <path d="M102 23H105L109 27H103ZM96 23H100L101 27H96ZM65 24H77V26H65Z" fill="var(--bg)" />
          <path d="M79 8V35M62 9V32" stroke="currentColor" strokeWidth="2" />
          <path d="M50 20H79V23H42M54 28H92" fill="none" stroke="var(--bg)" strokeDasharray="2 3" />
        </>
      ) : (
        <>
          <path d="M6 12H45V32H6ZM49 14L55 10H96L101 7H114L120 15V32H49ZM52 7H59V12H52ZM71 8H89V11H71Z" />
          <path
            d="M102 12H110V19H102ZM112 12H115L118 19H112ZM55 15H97V21H55ZM9 16H42V29H9Z"
            fill="var(--bg)"
          />
          <path
            d="M57 16H96M57 18H96M57 20H96M54 27H96M10 22H42"
            stroke="currentColor"
            strokeDasharray="2 2"
            strokeWidth="1.2"
          />
          <path d="M50 25H120M16 16V29M36 16V29" stroke="var(--bg)" strokeWidth="2" />
          {[14, 35, 58, 68, 78, 98, 108].map((x) => (
            <circle key={x} cx={x} cy="34" r="4" />
          ))}
          <path d="M1 39H127M43 30H52" stroke="currentColor" strokeWidth="2" />
        </>
      )}
    </svg>
  )
}
const weekdays = ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu']
function Service({ ui, client }: { ui: UI; client: Foreign }) {
  const { c } = ui
  const route = routes[client],
    eta = arrival(c.day, client)
  const risk = clearance(c, client)
  const road = roadClosure(c, route.gate) && offers(c).find((m) => m.map === route.gate)
  const network = dealers.findIndex((d) => 'faction' in d && d.faction === client)
  return (
    <section className="serviceSheet">
      <div className="serviceTitle">
        <Transport air={client === 'USA'} />
        <div>
          <label>
            {client} / {route.mode}
          </label>
          <h3>{route.name}</h3>
        </div>
        <span className="spacer" />
        <button
          className="secondary"
          onClick={() => ui.armory(undefined, network)}
          aria-label={'Order from ' + route.name}
        >
          Order <ArrowUpRight />
        </button>
      </div>
      <div className="freightLine">
        <span>{route.origin}</span>
        <i />
        <b>{places[route.gate]}</b>
        <i />
        <span>Orna</span>
      </div>
      <div className="timetable">
        <span>
          <label>Departure days</label>
          {route.departures.map((d) => weekdays[d]).join(' · ')}
        </span>
        <span>
          <label>Next departure</label>
          {eta === c.day + 1 ? 'Today' : date(eta - 1).slice(0, 6)}
        </span>
        <span>
          <label>Due at depot</label>
          {date(eta).slice(0, 6)}
        </span>
      </div>
      <div className="clearance">
        <b className={risk ? 'caution' : ''}>{risk ? 'Review likely' : 'Route open'}</b>
        <span>
          {risk ||
            (c.control[route.gate] ?? 'Contested') +
              ' sector · ' +
              client +
              ' standing ' +
              c.standing[client]}
        </span>
        {road && (
          <button className="caution" onClick={() => ui.brief(road)}>
            Road contract ↗
          </button>
        )}
      </div>
    </section>
  )
}
export function Freight({ ui }: { ui: UI }) {
  const { c } = ui
  const pending = openFreight(c)
  const manifests = [
    ...pending.filter((f) => f.state === 'Held').sort((a, b) => a.arrival - b.arrival),
    ...pending.filter((f) => f.state !== 'Held').sort((a, b) => a.arrival - b.arrival),
    ...(c.freight ?? []).filter((f) => f.closed).sort((a, b) => b.closed! - a.closed!),
  ]
  return (
    <div className="freight">
      <div className="services">
        {sponsors.map((client) => (
          <Service key={client} ui={ui} client={client} />
        ))}
      </div>
      <div className="waybills">
        <div className="manifestHead">
          <h3>Consignments</h3>
          <span>{pending.length} open · 14-day archive</span>
          <span className="spacer" />
          <button onClick={ui.depot}>
            Depot · {stored(c)} stored + {reserved(c)} reserved / {storage(c)} slots{' '}
            <ArrowUpRight size={15} />
          </button>
        </div>
        {manifests.length === 0 ? (
          <div className="emptyFreight">
            <PackageOpen size={34} />
            <div>
              <h3>No consignments on file</h3>
              <p>
                {c.day === 1
                  ? 'Order on the next service to save 20% on today’s local import prices.'
                  : 'Order through Atlantic Line or Volga Export to reserve space on the next service.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="freightList">
            {manifests.map((f) => {
              const index = c.inbox.findIndex((m) => active(m) && m.dispatch?.manifest === f.id)
              const risk = f.state === 'Booked' && clearance(c, f.client, f.foreignJobs)
              return (
                <div key={f.id} className="manifestRow">
                  <div>
                    <b>{f.id}</b>
                    <small>{date(f.ordered).slice(0, 6)}</small>
                  </div>
                  <div>
                    <b>{routes[f.client].name}</b>
                    <small>{contents(f)}</small>
                  </div>
                  <div>
                    <label>Invoice</label>
                    {cash(invoice(f))}
                  </div>
                  <div className={index >= 0 || risk ? 'caution' : ''}>
                    <b>{risk ? 'Review likely' : f.state}</b>
                    <small>
                      {index >= 0
                        ? 'Reply before ' + date(c.inbox[index].dispatch!.due).slice(0, 6)
                        : (f.closed ? '' : 'Due ') + date(f.closed ?? f.arrival).slice(0, 6)}
                    </small>
                  </div>
                  {index >= 0 ? (
                    <button onClick={() => ui.read(index)} className="caution">
                      <Inbox size={17} /> Respond ↗
                    </button>
                  ) : f.state === 'Received' ? (
                    <button onClick={() => ui.go('Armory')}>Stores ↗</button>
                  ) : null}
                  {(index >= 0 || risk) && <small className="caution cause">{risk || f.reason}</small>}
                </div>
              )
            })}
          </div>
        )}
      </div>
      <div className="freightFoot">
        <p>Prepaid · Checked on arrival. Payment from the other side en route will trigger a hold.</p>
        <button onClick={() => ui.go('Armory')}>Local stores [6] ↗</button>
      </div>
    </div>
  )
}
