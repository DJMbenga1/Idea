import { useEffect, useRef, useState } from 'react'
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react'
import { Figures } from './figures'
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
  const canvas = useRef<HTMLCanvasElement>(null)
  const [close, zoom] = useState(false)
  const [failed, error] = useState(false)
  const angle = useRef(0.94)
  const drag = useRef<number | undefined>(undefined)
  const config = useRef({ operator, leader, close })
  useEffect(() => {
    config.current = { operator, leader, close }
  }, [operator, leader, close])
  useEffect(() => {
    const el = canvas.current!
    let renderer: Figures
    try {
      const gl = el.getContext('webgl2', { alpha: true, antialias: true })
      if (!gl) throw Error('WebGL unavailable')
      renderer = new Figures(el, gl)
    } catch {
      error(true)
      return
    }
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
        renderer.inspect(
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
      renderer.dispose()
    }
  }, [side])
  if (failed) return null
  return (
    <div className="inspection">
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="Rotate soldier with drag or arrow keys"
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
          {weapons[operator.gun].name} · {operator.plates ? 'Armored' : 'Light'}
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
      <small>Drag to rotate</small>
    </div>
  )
}
