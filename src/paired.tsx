import { useImperativeHandle, useRef, type Ref } from 'react'
import { Headphones } from 'lucide-react'
import { TrackingShot, type Camera } from './camera'
import { useFigures } from './useFigures'
import { draw } from './view'
import { weaponStatus } from './weaponMotion'
import { signalLabel, signals } from './signals'
import { confidenceIn, signed } from './social'
import { flybys } from './experience'
import { last, weapons } from './model'
import { teammates } from './partners'
import type { Angles } from './orbit'
import type { Battle, Unit } from './sim'

export interface SecondFeed {
  camera: Camera
  paint: (time: number, zoom: number, lens: number, angles: Angles, gore: boolean) => void
}

// Both pictures are drawn by Live's single animation callback. This
// component owns only the second renderer and lens, never a second clock.
export function PartnerCamera({ b, u, ref }: { b: Battle; u: Unit; ref: Ref<SecondFeed> }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    fx = useRef<HTMLCanvasElement>(null),
    hud = useRef<HTMLCanvasElement>(null)
  const { canvas: actors, figures, software } = useFigures()
  const shot = useRef(new TrackingShot())
  const camera = useRef<Camera>({ x: 0, y: 0, zoom: 1 })
  useImperativeHandle(
    ref,
    () => ({
      camera: camera.current,
      paint(time, zoom, lens, angles, gore) {
        const cam = camera.current
        shot.current.frame(b, u, time, cam, zoom, 'Orbit', true, { angles, lens })
        draw(
          canvas.current!,
          fx.current!,
          hud.current!,
          figures.current,
          b,
          cam,
          gore,
          u,
          time,
          u,
          u,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          true,
        )
      },
    }),
    [b, u, figures],
  )
  return (
    <>
      <canvas className="feed otherFeed" aria-label="Partner battlefield" ref={canvas} />
      <canvas
        className="feed actorLayer otherFeed"
        key={software ? 'cpu' : 'gl'}
        ref={actors}
        aria-hidden
      />
      <canvas className="feed actorLayer otherFeed" ref={fx} aria-hidden />
      <canvas className="actorLayer otherFeed" ref={hud} aria-hidden />
      <div className="viewfinder otherFeed" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </div>
    </>
  )
}

function updateLine(b: Battle, u: Unit, other: Unit) {
  if (u.reserve) return 'Awaiting deployment'
  if (u.evacuatedAt != null) return 'Evacuated'
  if (u.dead) return 'Killed'
  if (u.down) return u.state
  const event = u.social?.events.findLast((e) => e.peer === other.s.id)
  const call = signals(u).at(-1)
  const miss = flybys(u).at(-1)
  if (miss && b.time - miss.time < 0.84) return 'Near miss · ' + miss.side
  if (event && b.time - event.time < 2.7 && event.time >= (call?.at ?? -1))
    return event.kind + (event.delta ? ' · Trust ' + signed(event.delta) : '')
  if (call && b.time - call.at < 1.65)
    return (
      signalLabel(u, call) +
      (call.from !== u.s.id ? ' · ' + (call.at - call.sent).toFixed(2) + ' s' : '')
    )
  const cue = u.mind.journal.findLast(
    (e) => e.kind === 'Radio' || e.kind === 'Sight' || e.kind === 'Sound',
  )
  return cue && b.time - cue.time < 2.5 ? cue.title : u.state + ' · ' + u.stance
}

export function Channel({
  b,
  u,
  other,
  right,
  listening,
  change,
  monitor,
}: {
  b: Battle
  u: Unit
  other: Unit
  right: boolean
  listening: boolean
  change: (v: Unit) => void
  monitor: () => void
}) {
  const roster = teammates(b, other)
  const name = right ? 'B' : 'A'
  return (
    <section
      className={'channel ' + (right ? 'rightChannel ' : '') + (listening ? 'tuned' : '')}
      aria-label={'Camera ' + name}
    >
      <header>
        <span>CAM {name}</span>
        <select
          aria-label={right ? 'Partner soldier' : 'Cinema soldier'}
          value={u.s.id}
          onChange={(e) => {
            change(roster.find((v) => v.s.id === Number(e.target.value))!)
            e.currentTarget.blur()
          }}
        >
          {roster.map((v) => (
            <option key={v.s.id} value={v.s.id}>
              {v.s.name}
              {v.reserve ? ' · Reserve' : ''}
            </option>
          ))}
        </select>
        <button
          aria-label={'Monitor ' + name}
          aria-pressed={listening}
          title={'Route battle audio from ' + u.s.name + ' [X]'}
          onClick={(e) => {
            monitor()
            e.currentTarget.blur()
          }}
        >
          <Headphones size={15} />
          {listening ? 'Monitor' : 'Listen'}
        </button>
      </header>
      <div className="channelLog">
        <strong>{updateLine(b, u, other)}</strong>
        <div>
          <span>
            {weapons[u.s.gun].name} · {weaponStatus(u)}
          </span>
          <span>Stress {Math.round(u.stress)}%</span>
          {u.social && (
            <span>
              Trust in {last(other.s)} {confidenceIn(u, other.s.id)}%
            </span>
          )}
        </div>
      </div>
    </section>
  )
}
