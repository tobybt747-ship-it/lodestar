;(() => {
  try {
    const raw = localStorage.getItem('lodestar-appearance')
    let appearance = {}
    if (raw) {
      try {
        appearance = JSON.parse(raw) || {}
      } catch {
        appearance = {}
      }
    }
    const legacy = localStorage.getItem('lodestar-theme')
    const pref =
      appearance.theme === 'light' || appearance.theme === 'dark' || appearance.theme === 'system'
        ? appearance.theme
        : legacy === 'light'
          ? 'light'
          : 'dark'
    const systemDark =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    const theme = pref === 'system' ? (systemDark ? 'dark' : 'light') : pref
    const root = document.documentElement
    root.dataset.theme = theme
    root.dataset.font =
      appearance.font === 'instrument' ||
      appearance.font === 'newsreader' ||
      appearance.font === 'system'
        ? appearance.font
        : 'geist'
    root.dataset.accent =
      appearance.accent === 'amber' ||
      appearance.accent === 'violet' ||
      appearance.accent === 'rose' ||
      appearance.accent === 'blue'
        ? appearance.accent
        : 'teal'
    root.dataset.motion = appearance.reduceMotion === true ? 'reduced' : 'full'
    root.style.colorScheme = theme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f7f4ed' : '#0b0e11')
  } catch {
    document.documentElement.dataset.theme = 'dark'
  }
})()
