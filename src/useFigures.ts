import { useEffect, useRef, useState } from 'react'
import { Figures } from './figures'

// Replace the canvas on context loss. A canvas that already owns WebGL cannot
// also acquire the 2D pixel buffer used by the software renderer.
export function useFigures() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const figures = useRef<Figures | undefined>(undefined)
  const [software, setSoftware] = useState(false)
  useEffect(() => {
    const layer = canvas.current!
    const fallback = () => setSoftware(true)
    layer.addEventListener('webglcontextlost', fallback)
    if (software) figures.current = new Figures(layer, null)
    else {
      try {
        const gl = layer.getContext('webgl2', { alpha: true, antialias: true })
        if (gl) figures.current = new Figures(layer, gl)
        else fallback()
      } catch {
        fallback()
      }
    }
    return () => {
      layer.removeEventListener('webglcontextlost', fallback)
      figures.current?.dispose()
      figures.current = undefined
    }
  }, [software])
  return { canvas, figures, software }
}
