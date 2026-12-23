import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { Sun } from 'lucide-react'
import { burn, burnout, drift, flareAge, ignition, radius } from './flare'
import { groundPoint, projectedRow } from './groundProjection'
import { clamp } from './model'
import type { Point } from './arena'
import type { Battle } from './sim'
import { winds } from './weather'

export function FlareControl({ b, replay, aim }: { b: Battle; replay: boolean; aim: () => void }) {
  const f = b.environment?.flare
  if (f) {
    const age = flareAge(f, b.time)
    return (
      <span className="flareState" role="status">
        <Sun size={15} />
        {age < ignition
          ? 'Ignition · ' + Math.ceil(ignition - age) + 's'
          : age < burnout
            ? 'Flare · ' + Math.ceil(burnout - age) + 's'
            : 'Flare spent'}
      </span>
    )
  }
  if (replay || !b.canFlare) return null
  return (
    <button
      className="icon director flareButton"
      aria-label="Aim illumination flare"
      aria-keyshortcuts="L"
      title="One illumination flare · Lights both squads [L]"
      onClick={aim}
    >
      <Sun size={16} /> Flare ×1 <kbd>L</kbd>
    </button>
  )
}

export function FlareAim({
  b,
  canvas,
  close,
}: {
  b: Battle
  canvas: HTMLCanvasElement
  close: (p?: Point) => void
}) {
  const env = b.environment!
  const { bounds } = b
  const [point, setPoint] = useState<Point>(b.center)
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    const align = () => {
      const { x, y, width, height } = canvas.getBoundingClientRect()
      Object.assign(dialog.style, {
        left: x + 'px',
        top: y + 'px',
        width: width + 'px',
        height: height + 'px',
      })
    }
    const resize = new ResizeObserver(align)
    resize.observe(canvas)
    window.addEventListener('scroll', align)
    align()
    dialog.showModal()
    dialog.focus()
    return () => {
      window.removeEventListener('scroll', align)
      resize.disconnect()
      dialog.close()
    }
  }, [canvas])
  const move = (x: number, y: number) => {
    const target = {
      x: clamp(Math.round(x), bounds.left, bounds.right),
      y: clamp(Math.round(y), bounds.top, bounds.bottom),
    }
    setPoint(target)
    return target
  }
  function pointer(e: MouseEvent<SVGSVGElement>) {
    const ctm = e.currentTarget.getScreenCTM()
    if (!ctm) return
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    if (!bounds.contains({ x, y: (y * 7) / 5 }, 0)) return
    return move(x, groundPoint(env, Math.round(x), (y * 7) / 5, bounds).y)
  }
  const end = drift(point, env.wind, burn)
  const y = projectedRow(env, point),
    endY = projectedRow(env, end)
  const calm = env.wind === 'Calm'
  return (
    <dialog
      className="flareAim"
      aria-label="Place illumination flare"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.altKey || e.metaKey) return
        const step = e.shiftKey ? 5 : 1
        if (e.key === 'ArrowLeft') move(point.x - step, point.y)
        else if (e.key === 'ArrowRight') move(point.x + step, point.y)
        else if (e.key === 'ArrowUp') move(point.x, point.y - step)
        else if (e.key === 'ArrowDown') move(point.x, point.y + step)
        else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) close(point)
        else if (e.key.toLowerCase() === 'l' && !e.repeat) close()
        else return
        e.preventDefault()
      }}
    >
      <svg
        viewBox={[
          50 - 50 / bounds.zoom,
          25 - 25 / bounds.zoom,
          100 / bounds.zoom,
          50 / bounds.zoom,
        ].join(' ')}
        aria-label="Flare target map"
        onMouseMove={(e) => pointer(e)}
        onClick={(e) => {
          const target = pointer(e)
          if (target) close(target)
        }}
      >
        <g transform="scale(1 0.7142857143)" stroke="#ffd990" fill="none" strokeWidth={0.18}>
          <circle cx={point.x} cy={y} r={radius} fill="#ffcb6428" strokeDasharray="1 0.8" />
          {!calm && (
            <>
              <circle cx={end.x} cy={endY} r={radius} strokeOpacity={0.55} strokeDasharray="0.3 0.8" />
              <line
                x1={point.x}
                y1={y}
                x2={end.x}
                y2={endY}
                strokeWidth={0.33}
                strokeDasharray="0.6 0.65"
              />
              <circle cx={end.x} cy={endY} r={0.68} fill="#ffe3ad" />
            </>
          )}
          <g transform={'translate(' + point.x + ' ' + y + ')'} strokeWidth={0.26}>
            <circle r={1.55} />
            <path d="M-3 0H-0.65 M3 0H0.65 M0 -3V-0.65 M0 3V0.65" />
          </g>
        </g>
      </svg>
      <header>
        <strong>Illumination flare</strong>
        <span>
          Ignites in {ignition}s · Burns for {burn}s · {calm ? 'Calm' : winds[env.wind].label + ' drift'}
        </span>
        <span>Light can expose either squad</span>
      </header>
      <footer>
        <output aria-label="Flare coordinates">
          {point.x}, {point.y} m
        </output>
        <span>Click map or use arrows + Enter</span>
        <button onClick={() => close()}>
          Cancel <kbd>Esc</kbd>
        </button>
        <button className="launch" onClick={() => close(point)}>
          Launch flare
        </button>
      </footer>
    </dialog>
  )
}
