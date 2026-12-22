import { useState, useRef } from 'react'
import { Modal } from './ui'
import text from './fieldManual.txt?raw'

const topics = text
  .trim()
  .split(/^# /m)
  .slice(1)
  .map((section) => {
    const [title, ...body] = section.trim().split(/\n\n+/)
    return { title, body, search: section.toLowerCase().replace(/\s+/g, ' ') }
  })

export function FieldManual({ close }: { close: () => void }) {
  const list = useRef<HTMLElement>(null)
  const [query, search] = useState('')
  const [index, select] = useState(0)
  const results = topics.filter((t) => t.search.includes(query.toLowerCase().trim()))
  const topic = results[index]
  return (
    <Modal title="Field manual" close={close}>
      <div className="manualIndex">
        <label>
          <span>Find</span>
          <input
            type="search"
            autoFocus
            aria-label="Search manual"
            placeholder="Search field manual"
            value={query}
            onChange={(e) => {
              search(e.target.value)
              select(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') e.preventDefault()
              if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const buttons = list.current?.querySelectorAll('button')
                const target = e.key === 'ArrowUp' ? results.length - 1 : index
                buttons?.[target]?.focus()
              }
            }}
          />
        </label>
        <nav
          ref={list}
          key={query}
          aria-label="Manual topics"
          onKeyDown={(e) => {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
            e.preventDefault()
            const next = (index + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length
            e.currentTarget.querySelectorAll('button')[next]?.focus()
          }}
        >
          {results.map((t, i) => (
            <button
              key={t.title}
              tabIndex={index === i ? 0 : -1}
              onFocus={() => select(i)}
              onClick={() => select(i)}
              aria-current={index === i ? 'page' : undefined}
            >
              {t.title}
            </button>
          ))}
        </nav>
        {topic ? (
          <article key={topic.title} tabIndex={0}>
            <h3>{topic.title}</h3>
            {topic.body.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </article>
        ) : (
          <p role="status">No matching topics.</p>
        )}
      </div>
    </Modal>
  )
}
