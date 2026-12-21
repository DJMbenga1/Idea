import type { Faction } from './model'

// Icons share the 16-dot grid of the terminal's character generator.
const glyphs = {
  Overview: 'M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z',
  Inbox: 'M0 2h16v12H0zM2 4l6 5 6-5zM2 6v6h12V6l-6 5z',
  Contracts:
    'M7 0h2v2h3v2H9v2H7V4H4V2h3zM0 7h2V4h2v3h2v2H4v3H2V9H0zM16 7h-2V4h-2v3h-2v2h2v3h2V9h2zM7 16h2v-2h3v-2H9v-2H7v2H4v2h3z',
  Personnel: 'M5 1h5v6H5zM4 8h7v1h2v6H2V9h2zM12 3h3v5h-3zM14 9h2v5h-2z',
  Recruitment: 'M3 2h5v6H3zM2 9h7v1h2v4H0v-4h2zM12 2h2v2h2v2h-2v2h-2V6h-2V4h2z',
  Armory: 'M4 2h8v2h3v10H1V4h3zM6 4h4V3H6zM3 6v6h10V6zM7 7h2v4H7zM5 8h6v2H5z',
  Training: 'M1 3l7-3 7 3v3L8 3 1 6zM1 8l7-3 7 3v3l-7-3-7 3zM1 13l7-3 7 3v3l-7-3-7 3z',
  Finances: 'M0 3h16v10H0zM2 6v4h1v1h10v-1h1V6h-1V5H3v1zM6 6h4v4H6z',
  Reports: 'M2 0h9l3 3v13H2zM4 2v12h8V4H9V2zM5 6h6v1H5zM5 9h6v1H5zM5 11h4v1H5z',
  Playground:
    'M1 1h3l9 9 2-2 1 1-2 3 2 2-2 2-2-2-3 2-1-1 2-2-9-9zM15 1h-3L9 4l3 3 3-3zM4 9 2 11 1 10l-1 2 1 1-1 1 2 2 2-2 2 2 2-1-1-1 1-1z',
  Calendar: 'M1 3h2V1h2v2h6V1h2v2h2v12H1zM3 7v6h10V7zM5 9h2v2H5zM9 9h2v2H9z',
  Rank: 'M7 0h2v3h1v2h6v2h-2v2h-2v3h1v3h-2v-1H9v-1H7v1H5v1H3v-3h1V9H2V7H0V5h6V3h1z',
}
export function Glyph({ name }: { name: keyof typeof glyphs }) {
  return (
    <svg
      className="glyph"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-hidden="true"
      fill="currentColor"
      shapeRendering="crispEdges"
    >
      <path fillRule="evenodd" d={glyphs[name]} />
    </svg>
  )
}

export function Flag({ country }: { country: Faction }) {
  return (
    <svg className="ensign" viewBox="0 0 44 26" aria-hidden="true" shapeRendering="crispEdges">
      {country === 'USA' ? (
        <>
          <rect width="44" height="26" fill="#d86150" />
          <path stroke="#f9e5b8" strokeWidth="2" d="M0 3h44M0 7h44M0 11h44M0 15h44M0 19h44M0 23h44" />
          <rect width="20" height="14" fill="#405a8e" />
          <path stroke="#ffebc7" strokeDasharray="2 2" strokeWidth="2" d="M1 3h18M3 7h15M1 11h18" />
        </>
      ) : (
        <>
          <rect width="44" height="26" fill="#c94434" />
          <g fill="#ffcf4f" shapeRendering="geometricPrecision">
            <path d="m12 1 1 2h2l-2 1 1 2-2-1-2 1 1-2-2-1h2zM6 11l5-4h4l-3 3 8 8-2 2-8-8-2 2z" />
            <path d="M14 6C25 18 12 20 6 14l1 3-4 3 2 2 4-4C21 24 26 12 14 6" />
          </g>
        </>
      )}
    </svg>
  )
}
