export type Appearance = 'light' | 'dark' | 'system'

export function setTheme(value: Appearance) {
  const root = document.documentElement
  root.dataset.appearance = value
  root.dataset.theme =
    value === 'system'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : value
  try {
    localStorage.setItem('skillmatch-theme', value)
  } catch {
    /* Keep the in-memory choice. */
  }
  window.dispatchEvent(new Event('theme-change'))
}
