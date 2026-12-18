try {
  document.documentElement.dataset.theme = localStorage.getItem('skillmatch-theme') === 'dark' ? 'dark' : 'light'
} catch {
  document.documentElement.dataset.theme = 'light'
}
