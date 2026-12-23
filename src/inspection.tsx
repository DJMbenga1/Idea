import { useEffect, useRef, useState } from 'react'
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react'
import { useFigures } from './useFigures'
import { makeUnit } from './sim'
import { weapons, type Soldier } from './model'

// Use exactly the battlefield model. Only the camera angle and lighting framing differ.
export function Inspection({
  operator,
  side,
  leader,
}: {
  operator: Soldier
  side: number
  leader: boolean
}) {
  const { canvas, figures, software } = useFigures()
  const [close, zoom] = useState(false)
  const angle = useRef(0.94)
  const drag = useRef<number | undefined>(undefined)
  const config = useRef({ operator, leader, close })
  useEffect(() => {
    config.current = { operator, leader, close }
  }, [operator, leader, close])
  useEffect(() => {
    const el = canvas.current!
    const u = makeUnit(config.current.operator, side ? 1 : 0, 0, 1, 0)
    u.x = u.y = 0
    let frame = 0,
      last = -Infinity
    function refresh(now: number) {
      if (now - last > 55 || drag.current != null) {
        last = now
        u.face = angle.current
        const settings = config.current
        u.s = settings.operator
        figures.current?.inspect(
          u,
          settings.leader,
          el.clientWidth,
          el.clientHeight,
          settings.close,
          now * 0.001,
        )
      }
      frame = requestAnimationFrame(refresh)
    }
    frame = requestAnimationFrame(refresh)
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [side, software, canvas, figures, operator.equipment?.serial, operator.equipment?.magazines.length])
  return (
    <div className="inspection">
      <canvas
        key={software ? 'software' : 'webgl'}
        ref={canvas}
        tabIndex={0}
        aria-label="Rotate soldier with drag or arrow keys"
        onWheel={(e) => zoom(e.deltaY < 0)}
        onPointerDown={(e) => {
          drag.current = e.clientX
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (drag.current == null) return
          angle.current -= (e.clientX - drag.current) * 0.017
          drag.current = e.clientX
        }}
        onLostPointerCapture={() => (drag.current = undefined)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault()
            angle.current += e.key === 'ArrowRight' ? -0.23 : 0.23
          }
        }}
      />
      <div className="inspectActions">
        <span>
          {operator.guns.length ? weapons[operator.gun].name : 'Unarmed'} ·{' '}
          {operator.plates ? 'Armored' : 'Light'}
        </span>
        <span className="spacer" />
        <button className="icon" aria-label="Reset rotation" onClick={() => (angle.current = 0.94)}>
          <RotateCcw />
        </button>
        <button
          className="icon"
          aria-label={close ? 'Full figure' : 'Inspect equipment'}
          onClick={() => zoom(!close)}
        >
          {close ? <ZoomOut /> : <ZoomIn />}
        </button>
      </div>
      <small title={software ? 'Software 3D' : 'WebGL 3D'}>Drag to rotate</small>
    </div>
  )
}
