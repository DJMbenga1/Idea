import { useState } from 'react'
import { Crosshair, Timer } from 'lucide-react'
import { timecode } from './analysis'
import { elevation } from './arena'
import type { Shot } from './ballistics'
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
function Profile({ shot, map }: { shot: Shot; map: number }) {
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
  b,
  u,
  seek,
  followRound,
}: {
  b: Battle
  u: Unit
  seek: (tick: number) => void
  followRound: (shot: Shot) => void
}) {
  const [locked, select] = useState<number>()
  const gun = weapons[u.s.gun]
  const list = u.shotLog
  const index = locked != null && locked < list.length ? locked : list.length - 1
  const shot = list[index]
  const finish = shot?.contacts.at(-1)
  return (
    <>
      <div className="mindSection timing shotReview">
        <div className="mindLine">
          <label>
            <Crosshair size={14} />
            Shot review
          </label>
          <span>
            {u.hits} hits · {u.shots} fired
          </span>
        </div>
        {!shot ? (
          <p>No rounds fired yet. Choose Next shot in the playback controls to find a launch.</p>
        ) : (
          <>
            <select
              aria-label="Review shot"
              value={index === locked ? index : -1}
              onChange={(e) => select(+e.target.value < 0 ? undefined : +e.target.value)}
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
            <h2>{shot.endTick == null ? 'In flight' : finish?.result + ' · ' + finish?.surface}</h2>
            <p>
              Aimed at {shot.target} · {shot.range.toFixed(1)} m
            </p>
            <Profile shot={shot} map={b.map} />
            <div className="mindLine">
              <span>Flight · {Math.round(shot.seconds * 1000)} ms</span>
              <span>{gun.speed} m/s at muzzle</span>
            </div>
            {shot.pass && (
              <p>
                Passed {shot.pass.gap.toFixed(2)} m from the target’s centerline at{' '}
                {shot.pass.height.toFixed(2)} m above local ground.
              </p>
            )}
            <div className="shotActions">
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
          </>
        )}
      </div>
      {shot && (
        <div className="mindSection">
          <div className="mindLine">
            <label>Flight log</label>
            <span>Energy from launch</span>
          </div>
          <p className="launchDetail">
            {shot.stance}
            {shot.moving ? ' in motion' : ''} · {percent(shot.balance)} balance ·{' '}
            {Math.round(shot.fatigue)}% fatigue
            <br />
            Aim offset · {offset(shot.lateral, shot.vertical)}
            <br />
            Includes recoil · {offset(shot.drift, shot.rise)}
          </p>
          {shot.contacts.map((c, i) => (
            <button className="shotContact" key={i} onClick={() => seek(c.tick)}>
              <span>{c.meters.toFixed(1)} m</span>
              <div>
                <b>
                  {c.result} · {c.surface}
                </b>
                <small>
                  {percent(c.before)} → {percent(c.after)} energy
                  {c.remaining != null
                    ? ' · ' + (c.remaining > 0 ? percent(c.remaining) + ' integrity' : 'Broken')
                    : ''}
                </small>
                {c.incidence != null && (
                  <small>
                    {c.thickness?.toFixed(2)} m in line of fire ·{' '}
                    {Math.round((Math.acos(c.incidence) * 180) / Math.PI)}° from normal
                  </small>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
      <div className="mindSection">
        <div className="mindLine">
          <label>
            {gun.name} · {timecode(b.time)}
          </label>
          <span>
            {u.fault
              ? u.fault + ' · ' + u.jam.toFixed(1) + 's'
              : u.reload
                ? 'Reload · ' + u.reload.toFixed(1) + 's'
                : u.jams + (u.jams === 1 ? ' malfunction' : ' malfunctions')}
          </span>
        </div>
        <div className="magazines">
          {[u.mag, ...u.spares].map((n, i) => (
            <div key={i}>
              <span>{i ? 'Spare' : 'Loaded'}</span>
              <b>{n}</b>
              <i style={{ width: percent(n / gun.mag) }} />
            </div>
          ))}
        </div>
        <div className="vitals">
          <span>
            Heat <b>{percent(u.heat)}</b>
          </span>
          <span>
            Rise <b>{degrees(u.rise)}</b>
          </span>
          <span>
            Duds <b>{u.duds}</b>
          </span>
        </div>
      </div>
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
                Front plate <b>{percent(u.plates.front)}</b>
              </span>
              <span>
                Back plate <b>{percent(u.plates.back)}</b>
              </span>
            </>
          ) : (
            <span>No plates</span>
          )}
        </div>
      </div>
    </>
  )
}
