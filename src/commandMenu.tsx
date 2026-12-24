import { useEffect, useRef, useState } from 'react'
import { normalizeCompanyName, companyNameLimit, type Company } from './campaign'
import { cash, date, timecode } from './model'
import { hz } from './sim'
import { readSlot, type SaveSlot } from './saves'
import { FieldManual } from './fieldManual'
import { Modal } from './ui'
import { drawWatch } from './titleScene'

// Written into the packaged game by scripts/standalone.mjs. Absent in development.
const desktopBuild = globalThis.document?.querySelector<HTMLMetaElement>(
  'meta[name="desktop-build"]',
)?.content

export function Insignia() {
  return (
    <svg aria-hidden="true" width="34" height="26" viewBox="0 0 34 26" fill="currentColor">
      <path d="M0 23 13 3l6 9 4-6 11 17h-6l-5-8-2 3 3 5h-6L13 14l-6 9Z" />
    </svg>
  )
}

export function CompanyForm({
  current,
  veteran,
  warning,
  close,
  submit,
}: {
  current?: string
  veteran?: boolean
  warning?: string
  close: () => void
  submit: (name: string) => void
}) {
  const [value, setValue] = useState(current ?? '')
  const name = normalizeCompanyName(value)
  const title = current ? 'Rename company' : veteran ? 'Veteran campaign' : 'Form a company'
  return (
    <Modal title={title} close={close}>
      <form
        className="companyForm flow"
        onSubmit={(e) => {
          e.preventDefault()
          if (name && name !== current) submit(name)
        }}
      >
        {!current && (
          <div className="companyBrief">
            <Insignia />
            <div>
              <b>{veteran ? 'Veteran file' : '14 March 1986'}</b>
              <small>
                {veteran ? 'Marek Voss · 50 deployments' : 'Marek Voss and Evan Hayes · $8,000'}
              </small>
            </div>
          </div>
        )}
        {!current && (
          <p>
            Choose who governs Drevnik. Build an elite company, back the USA, the USSR or Drevnik through
            contracts, then win your client’s final operation.
          </p>
        )}
        <div>
          <label htmlFor="companyName">Company name</label>
          <input
            id="companyName"
            autoFocus
            autoComplete="off"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={companyNameLimit}
            required
            placeholder="e.g. Overseas Liaison Services"
            aria-describedby="nameHelp"
          />
          <small id="nameHelp">
            Radio call sign · Kestrel{' '}
            <span>
              {value.length} / {companyNameLimit}
            </span>
          </small>
        </div>
        {warning && <p className="gold">{warning}</p>}
        <div className="actions">
          <button type="button" className="secondary" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!name || name === current}>
            {current ? 'Save name' : warning ? 'Start over' : 'Start campaign'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function CampaignLine({ c }: { c: Company }) {
  return (
    <>
      <span className="slotName" title={c.companyName}>
        {c.companyName}
      </span>{' '}
      · {date(c.day)} ·{' '}
      {c.battle
        ? c.battle.plan.mission.name + ' / ' + timecode(c.battle.tick / hz)
        : c.team.length + ' personnel · ' + cash(c.funds)}
    </>
  )
}

export function CommandMenu({
  slot,
  manualKey,
  veteran,
  enter,
  start,
}: {
  slot: SaveSlot
  manualKey: string
  veteran: boolean
  enter: (c: Company) => void
  start: (name: string) => void
}) {
  const [archive] = useState(() => readSlot(manualKey))
  const [dialog, open] = useState<'new' | 'load' | 'manual'>()
  const scene = useRef<HTMLCanvasElement>(null)
  const list = useRef<HTMLElement>(null)
  const [index, select] = useState(slot.company ? 0 : 1)
  const conflict = !!slot.company || slot.error === 'damaged'
  const warning = conflict
    ? 'This replaces the autosave' +
      (slot.company ? ' for ' + slot.company.companyName + ' on day ' + slot.company.day : '') +
      '.' +
      (archive.company ? ' Your manual save stays available.' : '')
    : undefined
  const choices = [
    {
      label: 'Continue game',
      run: () => slot.company && enter(slot.company),
      disabled: !slot.company,
      company: slot.company,
      hint: slot.company && <CampaignLine c={slot.company} />,
    },
    {
      label: veteran ? 'Veteran campaign' : 'New game',
      run: () => open('new'),
      hint: veteran ? 'Marek Voss · 50 deployments' : '14 Mar 1986 · Form a new company',
    },
    {
      label: 'Load game',
      run: () => open('load'),
      disabled: !archive.company,
      company: archive.company,
      hint: archive.company && <CampaignLine c={archive.company} />,
    },
    {
      label: 'Playground',
      hint: 'Practice outside the campaign',
      run: () => {
        location.hash = 'playground'
      },
    },
    { label: 'Field manual', run: () => open('manual'), hint: 'Orders, equipment and field controls' },
  ]
  useEffect(() => {
    const canvas = scene.current!
    drawWatch(canvas)
  }, [])
  useEffect(() => {
    if (dialog) return
    const keys = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        let next = index
        do next = (next + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length
        while (choices[next].disabled)
        list.current?.querySelectorAll('button')[next].focus()
      } else if (e.key === 'Enter' && e.target === document.body) {
        e.preventDefault()
        if (!e.repeat) choices[index].run()
      } else if (!e.repeat && e.key.toLowerCase() === 'm') {
        e.preventDefault()
        open('manual')
      } else if (!e.repeat && e.key.toLowerCase() === 'p') location.hash = 'playground'
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  return (
    <>
      <div className="commandMenu" inert={!!dialog}>
        <canvas className="watch" ref={scene} width={480} height={270} aria-hidden="true" />
        <header>
          <Insignia /> Field command <span className="unitID">/ &nbsp; Terminal 01</span>
          <span className="spacer" />
          <i className="linkSignal" aria-hidden="true" /> System online
        </header>
        <main>
          <h1>Drevnik '86</h1>
          <div className="theatreName">
            <i /> Orna district &nbsp; // &nbsp; Mar 1986 <i />
          </div>
          <nav aria-label="Main menu" ref={list}>
            {choices.map(({ label, disabled, run, company }, i) => (
              <button
                key={label}
                disabled={disabled}
                aria-label={label}
                className={i === index ? 'chosen' : ''}
                onMouseMove={(e) => {
                  if (index !== i && !disabled) {
                    if (list.current?.contains(document.activeElement)) e.currentTarget.focus()
                    else select(i)
                  }
                }}
                onFocus={() => select(i)}
                onClick={run}
              >
                <i aria-hidden="true" />
                {label}
                {company && <small>Day {String(company.day).padStart(3, '0')}</small>}
              </button>
            ))}
          </nav>
          <div className="commandHint" aria-live="polite">
            {choices[index].hint}
          </div>
          {slot.error === 'unavailable' && (
            <p role="alert">Storage unavailable. Progress lasts only in this tab.</p>
          )}
          {slot.error === 'damaged' && <p role="alert">Cannot read the autosave.</p>}
          {archive.error === 'damaged' && <p role="alert">Cannot read the manual save.</p>}
        </main>
        <footer>
          <kbd>↑</kbd>
          <kbd>↓</kbd> Select <kbd>Enter</kbd> Confirm
          <span className="spacer" />{' '}
          <span>
            Drevnik '86 &nbsp; / &nbsp; v0.11.13
            {desktopBuild && <> &nbsp; / &nbsp; Desktop build {desktopBuild}</>}
          </span>
        </footer>
      </div>
      {dialog === 'manual' && <FieldManual close={() => open(undefined)} />}
      {dialog === 'new' && (
        <CompanyForm veteran={veteran} warning={warning} close={() => open(undefined)} submit={start} />
      )}
      {dialog === 'load' && archive.company && (
        <Modal title="Load saved game?" close={() => open(undefined)}>
          <h3>
            Manual save · Day {archive.company.day}
            <br />
            <CampaignLine c={archive.company} />
          </h3>
          {warning && <p>{warning}</p>}
          <div className="actions">
            <button className="secondary" autoFocus onClick={() => open(undefined)}>
              Cancel
            </button>
            <button className="primary" onClick={() => enter(archive.company!)}>
              Load game
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}

export function SaveControls({
  save,
  menu,
  saved,
  canExit = true,
}: {
  save: () => boolean
  menu: () => void
  saved: boolean
  canExit?: boolean
}) {
  const [notice, show] = useState<{ ok: boolean }>()
  function store() {
    show({ ok: save() })
  }
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => show(undefined), notice.ok ? 2300 : 6000)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.defaultPrevented) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!e.repeat && !document.querySelector('[role=dialog]')) store()
      } else if (
        canExit &&
        e.key === 'Escape' &&
        !e.repeat &&
        !document.querySelector('[role=dialog]') &&
        !(e.target instanceof HTMLElement && e.target.matches('input,select,textarea,[contenteditable]'))
      ) {
        e.preventDefault()
        menu()
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  return (
    <div className="saveControls">
      <button
        className={notice?.ok ? 'saved' : undefined}
        title="Save game · Ctrl+S"
        aria-label="Save game"
        aria-keyshortcuts="Control+s Meta+s"
        onClick={(e) => {
          e.currentTarget.blur()
          store()
        }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path fillRule="evenodd" d="M1 1h12l2 2v12H1zm3 0v5h7V1zm0 8v5h8V9zM9 2h1v3H9z" />
        </svg>
        <span role="status">{notice?.ok ? 'Saved' : 'Save game'}</span>
      </button>
      <button aria-label="Main menu" title="Main menu · Autosave and exit" onClick={menu}>
        {canExit && <kbd>Esc</kbd>} Menu
      </button>
      {(!saved || notice?.ok === false) && (
        <span role="alert">
          {!saved ? 'Autosave failed. Keep this tab open.' : 'Save failed. Check local storage space.'}
        </span>
      )}
    </div>
  )
}
