import { Link } from 'react-router-dom'
import { ChevronsUpDown, Monitor, Moon, Sun } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { setTheme, type Appearance } from '../services/theme'

export function Brand({ to = '/', onClick }: { to?: string; onClick?: () => void }) {
  return (
    <Link to={to} onClick={onClick} className="brand" aria-label="SkillMatch AI home">
      <img width={36} height={36} alt="" src="/mark.svg" />
      <span>
        SkillMatch <b>AI</b>
      </span>
    </Link>
  )
}

function subscribe(callback: () => void) {
  window.addEventListener('theme-change', callback)
  return () => window.removeEventListener('theme-change', callback)
}

const options = { system: Monitor, light: Sun, dark: Moon }
export function ThemeButton({
  label = false,
  onPick,
}: {
  label?: boolean
  onPick?: (choice: Appearance) => void
}) {
  const value = useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.appearance ?? 'system') as Appearance,
  )
  const Icon = options[value]
  return (
    <label
      className={'theme-picker ' + (label ? 'btn secondary' : 'icon-btn')}
      title={'Appearance · ' + value}
    >
      <Icon size={18} aria-hidden />
      {label && (
        <>
          <span className="capitalize">{value}</span>
          <ChevronsUpDown size={14} />
        </>
      )}
      <select
        aria-label="Appearance"
        value={value}
        onChange={(event) => {
          const choice = event.target.value as Appearance
          setTheme(choice)
          onPick?.(choice)
        }}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
        <option value="system">System</option>
      </select>
    </label>
  )
}
