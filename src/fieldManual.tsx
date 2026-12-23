import { useState, useRef } from 'react'
import { Modal } from './ui'
import text from './fieldManual.txt?raw'

const chapters = text
  .trim()
  .split(/^## /m)
  .slice(1)
  .map((chapter) => {
    const [name, ...sections] = chapter.split(/^# /m)
    return {
      name: name.trim(),
      topics: sections.map((section) => {
        const [title, ...body] = section.trim().split(/\n\n+/)
        return { title, body, search: section.toLowerCase().replace(/\s+/g, ' ') }
      }),
    }
  })
const topics = chapters.flatMap((chapter) => chapter.topics)

export function FieldManual({ close }: { close: () => void }) {
  const list = useRef<HTMLElement>(null)
  const [query, search] = useState('')
  const [index, select] = useState(0)
  const [chapter, browse] = useState(0)
  const term = query.toLowerCase().trim()
  const results = term ? topics.filter((t) => t.search.includes(term)) : chapters[chapter].topics
  const topic = results[index]
  return (
    <Modal title="Field manual" close={close}>
      <div className="manualIndex">
        <div className="manualSearch">
          <select
            aria-label="Manual chapter"
            value={term ? '' : chapter}
            onChange={(e) => {
              browse(+e.target.value)
              search('')
              select(0)
            }}
          >
            {term && (
              <option value="" disabled>
                All chapters
              </option>
            )}
            {chapters.map((c, i) => (
              <option value={i} key={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="search"
            autoFocus
            aria-label="Search manual"
            placeholder="Search all chapters"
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
        </div>
        <nav
          ref={list}
          key={chapter + '/' + query}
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
