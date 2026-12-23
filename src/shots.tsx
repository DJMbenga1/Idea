import { MaterialReview } from './materialReview'
import { CollapseReview, fallLabel, type ReviewCollapse } from './collapseReview'
import { WeaponReview, cartridgeName, type ReviewWeapon } from './weaponReview'
import { CoverImpact, coverLabel, remaining } from './coverImpact'
import { ImpactDetail, PlateStatus } from './impact'
import { useState } from 'react'
import { Crosshair, Timer, Map as MapIcon, ArrowRight, List } from 'lucide-react'
import { timecode } from './analysis'
import { elevation } from './arena'
import { sampleFlight, type MapShot, type FlightReview, type Shot } from './ballistics'
import { loadKg } from './handling'
import { weapons } from './model'
import { hz, type Unit, type Battle } from './sim'

const percent = (n: number) => Math.round(n * 100) + '%'
const degrees = (n: number) => ((n * 180) / Math.PI).toFixed(2) + '°'

function offset(horizontal: number, vertical: number) {
  const angle = (n: number, positive: string, negative: string) =>
    Math.abs(n) < 0.00009 ? '0°' : degrees(Math.abs(n)) + ' ' + (n > 0 ? positive : negative)
  return angle(horizontal, 'right', 'left') + ', ' + angle(vertical, 'up', 'down')
}

// Use the integrated segments, including the actual point of each ricochet.
// Draw height against distance travelled so folded paths remain readable.
function Profile({
  shot,
  map,
  cursor,
}: {
  shot: Shot
  map: Battle['terrain']
  cursor?: ReturnType<typeof sampleFlight>
}) {
  const points = shot.path
  const terrain: number[][] = []
  for (const [i, p] of points.entries()) {
    const a = points[i - 1] ?? p
    const n = Math.max(1, Math.ceil(p.meters - a.meters))
    for (let j = 1; j <= n; j++) {
      const t = j / n
      terrain.push([
        a.meters + (p.meters - a.meters) * t,
        elevation(map, a.x + (p.x - a.x) * t, a.y + (p.y - a.y) * t),
      ])
    }
  }
  const top = Math.ceil(Math.max(1, ...points.map((p) => p.z), ...terrain.map((p) => p[1])))
  const x = (d: number) => 6 + (270 * d) / Math.max(0.01, shot.meters)
  const y = (z: number) => 72 - (z * 60) / top
  return (
    <svg
      className="flightProfile"
      viewBox="0 0 282 92"
      role="img"
      aria-label={'Side view of flight over terrain, height scale zero to ' + top + ' metres'}
    >
      <path d="M6 12H276 M6 42H276 M6 72H276" stroke="#ffffff22" strokeDasharray="3 3" />
      <polygon
        fill="#415149"
        points={'6,72 ' + terrain.map(([d, z]) => x(d) + ',' + y(z)).join(' ') + ' 276,72'}
      />
      <polyline
        fill="none"
        stroke="var(--gold)"
        strokeWidth="1.75"
        points={points.map((p) => x(p.meters) + ',' + y(p.z)).join(' ')}
      />
      <circle cx="6" cy={y(shot.muzzle.z)} r="3" fill="var(--gold)" />
      {shot.contacts.map((c, i) => (
        <circle key={i} cx={x(c.meters)} cy={y(c.z)} r="3.5" fill="var(--aqua)" stroke="#171b1f" />
      ))}
      {cursor && (
        <>
          <line
            x1={x(cursor.meters)}
            x2={x(cursor.meters)}
            y1="5"
            y2="72"
            stroke="#ffffff96"
            strokeDasharray="2 3"
          />
          <circle cx={x(cursor.meters)} cy={y(cursor.z)} r="4" fill="#fff9c6" stroke="#171b1f" />
        </>
      )}
      <text x="6" y="86">
        0 m
      </text>
      <text x="141" y="86" textAnchor="middle">
        Height scale 0–{top} m
      </text>
      <text x="276" y="86" textAnchor="end">
        {shot.meters.toFixed(1)} m
      </text>
    </svg>
  )
}

export function Shots({
  initial,
  initialLayer,
  reviewCollapse,
  collapse,
  reviewHit,
  weapon,
  reviewWeapon,
  choose,
  b,
  u,
  seek,
  followRound,
  mapShot,
  flight,
}: {
  b: Battle
  u: Unit
  initial?: number
  initialLayer?: number
  weapon: boolean
  reviewWeapon: ReviewWeapon
  collapse?: number
  reviewCollapse: ReviewCollapse
  reviewHit: (shooter: Unit, index: number, layer?: number) => void
  choose: (soldier: Unit) => void
  seek: (tick: number) => void
  followRound: (shot: Shot) => void
  mapShot: MapShot
  flight?: FlightReview
}) {
  const [region, setRegion] = useState(initialLayer)
  const [locked, select] = useState<number | undefined>(initial)
  const [showWeapon, setWeapon] = useState(weapon)
  const controls = (
    <div className="reviewSwitch">
      <button aria-pressed={!showWeapon} onClick={() => setWeapon(false)}>
        <Crosshair size={14} />
        Flight
      </button>
      <button
        aria-pressed={showWeapon}
        onClick={() => {
          if (flight || collapse != null) mapShot()
          setWeapon(true)
        }}
      >
        <List size={14} />
        Weapon
      </button>
    </div>
  )
  const equipment = (
    <div className="mindSection">
      <div className="mindLine">
        <label>Carried load</label>
        <span>
          {loadKg(u).toFixed(1)} kg · {Math.hypot(u.velocity.x, u.velocity.y).toFixed(1)} m/s
        </span>
      </div>
      <div className="vitals">
        <span>
          Balance <b>{percent(u.balance)}</b>
        </span>
        <span>
          Fatigue <b>{Math.round(u.fatigue)}%</b>
        </span>
      </div>
      <div className="vitals">
        {u.s.plates ? (
          <>
            <span>
              Front minimum <b>{percent(u.plates.front)}</b>
            </span>
            <span>
              Back minimum <b>{percent(u.plates.back)}</b>
            </span>
          </>
        ) : (
          <span>No plates</span>
        )}
      </div>
      {u.s.plates && <PlateStatus armor={u.armor} />}
    </div>
  )
  if (showWeapon)
    return (
      <>
        {controls}
        <WeaponReview u={u} b={b} reviewWeapon={reviewWeapon} openShot={(i) => reviewHit(u, i)} />
        {equipment}
      </>
    )
  const received = b.units
    .flatMap((shooter) =>
      shooter.shotLog.flatMap((s, i) =>
        (s.impacts ?? [])
          .filter((hit) => hit.victim === u.s.id)
          .map((hit) => ({ shooter, i, end: s.contacts[hit.contactIndex], hit, launch: s.tick })),
      ),
    )
    .sort((a, b) => (b.launch - a.launch) / hz + (b.end.seconds - a.end.seconds))
  const gun = weapons[u.s.gun]
  const list = u.shotLog
  const index = locked != null && locked < list.length ? locked : list.length - 1
  const shot = list[index]
  const finish = shot?.contacts.at(-1)
  const close =
    flight?.closeUp && flight.shot === shot && flight.layer != null
      ? shot.contacts[flight.layer]
      : undefined
  const fall = collapse != null ? b.collapses[collapse] : undefined
  const release = close
    ? b.collapses.findIndex(
        (e) =>
          e.cause === 'Impact' &&
          e.source.shooter === u.s.id &&
          e.source.shot === index &&
          e.source.contact === flight?.layer,
      )
    : -1
  const cursor =
    flight && flight.shot === shot ? sampleFlight(shot, flight.seconds, flight.layer) : undefined
  const impacts = shot?.impacts ?? []
  const viewed =
    (cursor
      ? impacts.findLast(
          (h) =>
            h.contactIndex <=
            (flight?.layer ?? shot.contacts.findLastIndex((c) => c.seconds <= cursor.seconds)),
        )
      : impacts.find((h) => h.contactIndex === region)) ?? impacts[0]
  const events = shot
    ? [...shot.contacts, ...shot.closePasses].sort((a, b) => a.seconds - b.seconds)
    : []
  const current = cursor
    ? flight?.layer != null
      ? shot.contacts[flight.layer]
      : events.findLast((c) => c.seconds <= cursor.seconds)
    : undefined
  return (
    <>
      {controls}
      {collapse != null && fall && (
        <CollapseReview
          b={b}
          index={collapse}
          review={reviewCollapse}
          source={() => reviewHit(u, fall.source.shot, fall.source.contact)}
        />
      )}
      <div className="mindSection timing shotReview">
        <div className="mindLine">
          <label>
            <Crosshair size={14} />
            Shot review
          </label>
          <span>
            {u.hits} {u.hits === 1 ? 'hit' : 'hits'} · {u.shots} fired
          </span>
        </div>
        <div className="reviewLinks">
          {!!received.length && (
            <select
              className="received"
              aria-label="Hits received"
              value=""
              onChange={(e) => {
                const hit = received[+e.target.value]
                if (hit) reviewHit(hit.shooter, hit.i, hit.hit.contactIndex)
              }}
            >
              <option disabled value="">
                Hits received · {received.length}
              </option>
              {received.map(({ shooter, i, end, hit }, n) => (
                <option key={n} value={n}>
                  {timecode(end.tick / hz)} · {b.name(shooter)} #{i + 1} ·{' '}
                  {hit.before != null ? hit.strike.plate + ' plate' : hit.strike.region}
                </option>
              ))}
            </select>
          )}
          {!!b.rubble.length && (
            <select
              value=""
              aria-label="Cover breaches"
              onChange={(e) => {
                const r = b.rubble[+e.target.value]
                if (r.charge) return seek(r.tick)
                reviewHit(
                  b.units.find((v) => v.s.id === r.shooter)!,
                  r.shot,
                  r.contact,
                )
              }}
            >
              <option value="" disabled>
                Breaches · {b.rubble.length}
              </option>
              {b.rubble
                .map((r, i) => (
                  <option key={i} value={i}>
                    {timecode(r.tick / hz)} · {coverLabel(r.kind, r.face)} ·{' '}
                    {b.name(b.units.find((v) => v.s.id === r.shooter)!)}{' '}
                    {r.charge ? '· Charge' : '#' + (r.shot + 1)}
                  </option>
                ))
                .reverse()}
            </select>
          )}
        </div>
        {!!b.collapses.length && (
          <div className="reviewLinks">
            <select
              aria-label="Building collapses"
              value=""
              onChange={(e) => reviewCollapse(+e.target.value)}
            >
              <option value="" disabled>
                Collapses · {b.collapses.length}
              </option>
              {b.collapses
                .map((event, i) => (
                  <option key={i} value={i}>
                    {timecode(event.tick / hz)} · {fallLabel(event)} ·{' '}
                    {event.cause === 'Header'
                      ? 'Span fracture'
                      : event.cause === 'Support'
                        ? 'Lost support'
                        : event.cause === 'Roof'
                          ? 'Lost end support'
                          : 'Direct hit'}
                  </option>
                ))
                .reverse()}
            </select>
          </div>
        )}
        {!shot ? (
          <p>No rounds fired yet. Choose Next shot in the playback controls to find a launch.</p>
        ) : (
          <>
            <select
              aria-label="Review shot"
              value={index === locked ? index : -1}
              onChange={(e) => {
                if (flight || collapse != null) mapShot()
                setRegion(undefined)
                select(+e.target.value < 0 ? undefined : +e.target.value)
              }}
            >
              <option value={-1}>
                Latest · #{list.length} · {timecode(list.at(-1)!.tick / hz)}
              </option>
              {list
                .map((s, i) => (
                  <option key={i} value={i}>
                    #{i + 1} · {timecode(s.tick / hz)} ·{' '}
                    {s.endTick == null
                      ? 'In flight'
                      : s.contacts.at(-1)?.result + ' · ' + s.contacts.at(-1)?.surface}
                  </option>
                ))
                .reverse()}
            </select>
            <h2>
              {close
                ? `Contact ${shot.contacts.indexOf(close) + 1} · ${close.result} · ${close.surface}`
                : shot.endTick == null
                  ? 'In flight'
                  : finish?.result + ' · ' + finish?.surface}
            </h2>
            <p>
              {shot.coverCall != null ? 'Covering fire · ' : 'Aimed at '}
              {shot.target} · {shot.range.toFixed(1)} m
            </p>
            {close?.damage ? (
              <CoverImpact
                key={u.s.id + '-' + index + '-' + flight?.layer}
                contact={close}
                follow={release < 0 ? undefined : () => reviewCollapse(release, 0, true)}
                fullFlight={() => mapShot(index, close.seconds, flight?.layer)}
              />
            ) : (
              <>
                <Profile shot={shot} map={b.terrain} cursor={cursor} />
                {cursor ? (
                  <div className="flightScrub">
                    <div className="mindLine">
                      <b>{(cursor.seconds * 1000).toFixed(1)} ms</b>
                      <span>
                        {cursor.meters.toFixed(2)} m · {percent(cursor.energy)} energy
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Flight time"
                      aria-valuetext={(cursor.seconds * 1000).toFixed(1) + ' milliseconds'}
                      min="0"
                      max="1000"
                      step="1"
                      value={shot.seconds ? Math.round((cursor.seconds * 1000) / shot.seconds) : 0}
                      onChange={(e) => mapShot(index, shot.seconds * (+e.target.value / 1000))}
                    />
                    <div className="flightLegend">
                      <span>Aim point</span>
                      <span>Flight</span>
                      <span>Contacts</span>
                    </div>
                    <small>
                      {flight?.layer != null && current && 'surface' in current
                        ? 'After contact ' + (flight.layer + 1) + ' · ' + current.surface
                        : 'Battle paused at ' + timecode(b.time) + ' · Slide to trace the round'}
                    </small>
                  </div>
                ) : (
                  <div className="mindLine">
                    <span>Flight · {Math.round(shot.seconds * 1000)} ms</span>
                    <span>{gun.speed} m/s at muzzle</span>
                  </div>
                )}
              </>
            )}
            {shot.pass && (
              <p>
                Passed {shot.pass.gap.toFixed(2)} m{' '}
                {shot.pass.side > 0 ? 'right' : shot.pass.side < 0 ? 'left' : 'off center'} at{' '}
                {shot.pass.height.toFixed(2)} m above ground.{' '}
                {shot.pass.movement >= 0.005 &&
                  `The target moved ${shot.pass.movement.toFixed(2)} m since launch.`}
              </p>
            )}
            {finish?.outcome && <p>{finish.outcome}</p>}
            <div className="shotActions">
              <button aria-pressed={!!cursor} onClick={() => (cursor ? mapShot() : mapShot(index))}>
                <MapIcon size={13} /> {cursor ? 'Close map' : 'Map shot'}
              </button>
              <button onClick={() => seek(shot.tick)}>
                <Timer size={13} />
                Launch {timecode(shot.tick / hz)}
              </button>
              <button
                onClick={() => {
                  if (shot.endTick == null) followRound(shot)
                  else seek(shot.endTick)
                }}
              >
                {shot.endTick == null ? 'Track to end' : 'End ' + timecode(shot.endTick / hz)}
              </button>
            </div>
            <MaterialReview
              shot={shot}
              current={current && 'surface' in current ? current : undefined}
              select={(i) => mapShot(index, shot.contacts[i].seconds, i)}
              fall={(i) => reviewCollapse(i, 0, true)}
            />
            {shot.contacts.some((c) => c.damage) && (
              <div className="coverLinks">
                {shot.contacts.map(
                  (c, i) =>
                    c.damage && (
                      <button key={i} aria-pressed={close === c} onClick={() => reviewHit(u, index, i)}>
                        Inspect #{i + 1} · {coverLabel(c.surface, c.damage.face)}
                      </button>
                    ),
                )}
              </div>
            )}
          </>
        )}
      </div>
      {viewed && (
        <ImpactDetail
          flow={
            b.units
              .find((v) => v.s.id === viewed.victim)
              ?.wounds.find((w) => w.response === viewed.strike.response)?.flow
          }
          hit={viewed}
          shot={shot}
          select={(h) => {
            setRegion(h.contactIndex)
            if (cursor) mapShot(index, shot.contacts[h.contactIndex].seconds, h.contactIndex)
          }}
          time={timecode(shot.contacts[viewed.contactIndex].tick / hz)}
          inspect={() => {
            const victim = b.units.find((v) => v.s.id === viewed.victim)
            if (victim) choose(victim)
          }}
        />
      )}
      {shot && (
        <div className="mindSection">
          <div className="mindLine">
            <label>Flight log</label>
            <span>Energy from launch</span>
          </div>
          <button className="launchRound" onClick={() => reviewWeapon(u.s.id, shot.tick)}>
            {cartridgeName(shot.feed.round)}{' '}
            <small>
              Weapon at launch <ArrowRight size={12} />
            </small>
          </button>
          <p className="launchDetail">
            {shot.feed.inserted} inserted · {shot.feed.rounds} in magazine · 1 in chamber
            <br />
            {shot.feed.load.toFixed(2)} kg load · {percent(shot.feed.heat)} heat at launch
            <br />
            {shot.stance}
            {shot.moving ? ' in motion' : ''} · {percent(shot.balance)} balance ·{' '}
            {Math.round(shot.fatigue)}% fatigue
            <br />
            Aim offset · {offset(shot.lateral, shot.vertical)}
            <br />
            Includes recoil · {offset(shot.drift, shot.rise)}
          </p>
          {events.map((c, i) => (
            <button
              className="shotContact"
              key={i}
              aria-current={current === c ? 'step' : undefined}
              onClick={() =>
                cursor
                  ? mapShot(index, c.seconds, 'surface' in c ? shot.contacts.indexOf(c) : undefined)
                  : seek(c.tick)
              }
            >
              <span>
                {'surface' in c && <strong>{shot.contacts.indexOf(c) + 1}</strong>}
                {(c.seconds * 1000).toFixed(1)} ms
              </span>
              {'surface' in c ? (
                <div>
                  <b>
                    {c.result} · {c.surface}
                  </b>
                  <small>
                    {c.meters.toFixed(2)} m · {Math.round(c.speed)} m/s on arrival
                  </small>
                  <small>
                    {percent(c.before)} → {percent(c.after)} energy
                    {c.remaining != null
                      ? ' · ' +
                        (c.remaining > 0
                          ? remaining(c.remaining) +
                            (c.thickness == null ? ' zone integrity' : ' integrity')
                          : c.thickness == null
                            ? 'Zone broken'
                            : 'Broken')
                      : ''}
                  </small>
                  {c.material && (
                    <small>
                      {c.result === 'Deflected'
                        ? c.material.layers[0].name
                        : c.material.layers
                            .filter((l) => l.absorbed > 0)
                            .map((l) => l.name)
                            .join(' → ')}
                      {' · '}
                      {Math.round(c.material.strength * 100)}% resistance
                    </small>
                  )}
                  {c.roof &&
                    c.material?.layers.map((l) => (
                      <small key={l.name}>
                        {l.name} · {(100 * l.traveled).toFixed(1)} cm traveled · {percent(l.absorbed)}{' '}
                        absorbed
                      </small>
                    ))}
                  {c.incidence != null && (
                    <small>
                      {c.thickness?.toFixed(2)} m in line of fire ·{' '}
                      {Math.round((Math.acos(c.incidence) * 180) / Math.PI)}° from normal
                    </small>
                  )}
                </div>
              ) : (
                <div>
                  <b>Close pass · {c.name}</b>
                  <small>{c.gap.toFixed(2)} m clearance · Stress response</small>
                </div>
              )}
            </button>
          ))}
        </div>
      )}
      {equipment}
    </>
  )
}
