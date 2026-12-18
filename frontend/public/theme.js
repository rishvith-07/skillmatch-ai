// Resolve the theme before the first paint, including when browser storage is unavailable.
;(() => {
  const root = document.documentElement
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  function refresh() {
    const preference = root.dataset.appearance
    root.dataset.theme = preference === 'system' ? (query.matches ? 'dark' : 'light') : preference
  }
  function restore() {
    let value
    try {
      value = localStorage.getItem('skillmatch-theme')
    } catch {
      /* Use the OS preference. */
    }
    root.dataset.appearance = value === 'dark' || value === 'light' ? value : 'system'
    refresh()
    window.dispatchEvent(new Event('theme-change'))
  }
  restore()
  query.addEventListener('change', refresh)
  window.addEventListener('storage', (event) => {
    if (event.key === 'skillmatch-theme' || !event.key) restore()
  })
})()
