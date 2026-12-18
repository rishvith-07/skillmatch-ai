import { Link } from 'react-router-dom'
import { Moon, Sun } from 'lucide-react'
import { useSyncExternalStore } from 'react'

export function Brand({ to = '/', onClick }: { to?: string; onClick?: () => void }) {
  return (
    <Link
      to={to}
      onClick={onClick}
      className="brand inline-flex items-center gap-2 text-[22px] font-[680] tracking-[-.05em]"
      aria-label="SkillMatch AI home"
    >
      <img width={36} height={36} alt="" src="/mark.svg" />
      <span>
        SkillMatch <span className="text-[var(--accent)]">AI</span>
      </span>
    </Link>
  )
}

function subscribe(callback: () => void) {
  window.addEventListener('theme-change', callback)
  return () => window.removeEventListener('theme-change', callback)
}

export function ThemeButton({ label = false }: { label?: boolean }) {
  const dark = useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme === 'dark')
  function toggle() {
    const value = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = value
    window.dispatchEvent(new Event('theme-change'))
    try {
      localStorage.setItem('skillmatch-theme', value)
    } catch {
      /* Private browsing can disable storage. */
    }
  }
  const title = 'Switch to ' + (dark ? 'light' : 'dark') + ' mode'
  return (
    <button
      type="button"
      className={label ? 'btn secondary' : 'icon-btn'}
      aria-label={title}
      title={title}
      onClick={toggle}
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />}
      {label && title}
    </button>
  )
}
