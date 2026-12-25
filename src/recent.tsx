import type { ReactNode } from 'react'

// The latest few rows, with the rest one click away.
export function Recent({
  rows,
  limit = 4,
  label = 'Earlier',
}: {
  rows: ReactNode[]
  limit?: number
  label?: string
}) {
  const most = rows.length === limit + 1 ? rows.length : limit
  return (
    <>
      {rows.slice(0, most)}
      {rows.length > most && (
        <details className="fieldNotes">
          <summary>
            {label} · {rows.length - most}
          </summary>
          {rows.slice(most)}
        </details>
      )}
    </>
  )
}
