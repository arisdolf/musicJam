const KEY = 'jamroom:theme'
const MODES = new Set(['light', 'dark', 'liquid-glass'])

export const getTheme = () => {
  try { const saved = localStorage.getItem(KEY); return MODES.has(saved) ? saved : 'system' }
  catch { return 'system' }
}

export function applyTheme(mode) {
  const root = document.documentElement
  const selected = mode === 'system' || MODES.has(mode) ? mode : 'system'
  if (selected !== 'system') root.dataset.theme = selected
  else delete root.dataset.theme
  try { selected === 'system' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, selected) } catch { /* optional */ }
}
