import { useEffect, useState } from 'react'
import { Bookmark, CircleAlert, CircleCheck, LoaderCircle, X } from 'lucide-react'
import { useFavorite, usePreferences } from '../services/saved'
import { setTheme } from '../services/theme'
import { ThemeButton } from './Brand'
import type { Entry } from '../types'

export function AppearancePicker({ label = false }: { label?: boolean }) {
  const { query, update } = usePreferences()
  const choice = query.data?.appearance
  useEffect(() => {
    if (choice) setTheme(choice)
  }, [choice])
  return <ThemeButton label={label} onPick={(appearance) => update.mutate({ appearance })} />
}
export function BookmarkButton({ item, compact = false }: { item: Entry; compact?: boolean }) {
  const favorite = useFavorite()
  const label = item.favorite ? 'Remove from favorites' : 'Add to favorites'
  return (
    <button
      type="button"
      className={compact ? 'icon-btn bookmark' : 'btn secondary bookmark'}
      title={label}
      aria-label={label + ' · ' + item.role}
      aria-pressed={item.favorite}
      disabled={favorite.isPending}
      onClick={() => favorite.mutate({ id: item.id, favorite: !item.favorite })}
    >
      {favorite.isPending ? (
        <LoaderCircle className="spin" size={17} />
      ) : (
        <Bookmark size={17} fill={item.favorite ? 'currentColor' : 'none'} />
      )}
      {!compact && <span>{item.favorite ? 'Favorited' : 'Favorite'}</span>}
    </button>
  )
}

export function Feedback() {
  const [notice, setNotice] = useState<{ text: string; error: boolean }>()
  useEffect(() => {
    let timer: number | undefined
    function receive(event: Event) {
      const next = (event as CustomEvent).detail
      setNotice(next)
      window.clearTimeout(timer)
      if (!next.error) timer = window.setTimeout(() => setNotice(undefined), 3500)
    }
    window.addEventListener('feedback', receive)
    return () => {
      window.removeEventListener('feedback', receive)
      window.clearTimeout(timer)
    }
  }, [])
  if (!notice) return null
  return (
    <div className="toast" role={notice.error ? 'alert' : 'status'}>
      {notice.error ? (
        <CircleAlert size={19} color="var(--bad)" />
      ) : (
        <CircleCheck size={19} color="var(--good)" />
      )}
      {notice.text}
      <button
        type="button"
        className="icon-btn"
        aria-label="Dismiss notification"
        onClick={() => setNotice(undefined)}
      >
        <X size={16} />
      </button>
    </div>
  )
}
