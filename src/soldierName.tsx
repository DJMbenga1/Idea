import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { normalizeSoldierName, soldierNameLimit } from './model'

export function SoldierName({
  name,
  onRename,
  heading: Heading,
}: {
  name: string
  onRename: (name: string) => void
  heading: 'h1' | 'h3'
}) {
  const [draft, edit] = useState<string>()
  function close() {
    edit(undefined)
  }
  if (draft === undefined)
    return (
      <div className="soldierName">
        <Heading>{name}</Heading>
        <button autoFocus type="button" onClick={() => edit(name)}>
          <Pencil size={14} /> Rename
        </button>
      </div>
    )
  const next = normalizeSoldierName(draft)
  return (
    <form
      className="soldierName"
      onSubmit={(e) => {
        e.preventDefault()
        if (!next) return
        onRename(next)
        close()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          close()
        }
      }}
    >
      <input
        autoFocus
        aria-label="Soldier name"
        placeholder="Soldier name"
        autoComplete="off"
        spellCheck={false}
        maxLength={soldierNameLimit}
        value={draft}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => edit(e.target.value)}
      />
      <button type="submit" disabled={!next || next === name}>
        Save
      </button>
      <button type="button" onClick={close}>
        Cancel
      </button>
    </form>
  )
}
