import { useEffect, useState } from 'react'
import { ArrowRight, Search, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { useNavigate } from 'react-router-dom'

type Command = readonly [string, string, LucideIcon]
export function Commands({ items }: { items: readonly Command[] }) {
  const [open, show] = useState(false)
  const [search, filter] = useState('')
  const [active, select] = useState(0)
  const navigate = useNavigate()
  const rows = items.filter(([name]) =>
    name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  )
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== 'k' ||
        event.altKey ||
        event.isComposing
      )
        return
      event.preventDefault()
      show((value) => !value)
      filter('')
      select(0)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  function go(row: Command) {
    show(false)
    navigate(row[1])
  }
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        show(value)
        filter('')
        select(0)
      }}
    >
      <Dialog.Trigger
        className="command-open"
        aria-label="Open command palette"
        aria-keyshortcuts="Control+k Meta+k"
      >
        <Search size={16} />
        <span>Quick actions</span>
        <kbd>{navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'} K</kbd>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="palette" aria-describedby={undefined}>
          <Dialog.Title className="sr-only">Quick actions</Dialog.Title>
          <div className="command-input">
            <Search size={18} />
            <input
              aria-label="Search commands"
              role="combobox"
              value={search}
              aria-expanded
              aria-autocomplete="list"
              autoComplete="off"
              aria-controls="commands"
              aria-activedescendant={rows.length ? 'command-' + active : undefined}
              placeholder="Go to a page or start an analysis…"
              onChange={(event) => {
                filter(event.target.value)
                select(0)
              }}
              onKeyDown={(event) => {
                if (!rows.length) return
                if (event.key === 'Enter') {
                  event.preventDefault()
                  go(rows[active])
                  return
                }
                if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                  event.preventDefault()
                  const index =
                    (active + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
                  select(index)
                  document.getElementById('command-' + index)?.scrollIntoView({ block: 'nearest' })
                }
              }}
            />
            <Dialog.Close className="icon-btn" aria-label="Close commands">
              <X size={18} />
            </Dialog.Close>
          </div>
          <div role="listbox" id="commands" aria-label="Workspace commands">
            {rows.map((row, i) => {
              const [label, path, Icon] = row
              return (
                <button
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  id={'command-' + i}
                  tabIndex={-1}
                  key={path}
                  onMouseMove={() => select(i)}
                  onClick={() => go(row)}
                >
                  <Icon size={18} />
                  {label}
                  <ArrowRight size={15} />
                </button>
              )
            })}
          </div>
          {!rows.length && <p role="status">No commands match your search.</p>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
