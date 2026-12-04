const MODE_KEY = 'jamroom:theme'
const SKIN_KEY = 'jamroom:skin'
const MODES = new Set(['light', 'dark', 'system'])
const SKINS = new Set(['default', 'liquid-glass'])

let colorSchemeQuery
let colorSchemeListener
let transitionTimer
let backgroundTransitionTimer

function readValue(key) {
  try { return globalThis.localStorage?.getItem(key) } catch { return null }
}

function migrateLegacySkin() {
  try {
    const storage = globalThis.localStorage
    if (storage?.getItem(MODE_KEY) !== 'liquid-glass') return
    if (!SKINS.has(storage.getItem(SKIN_KEY))) storage.setItem(SKIN_KEY, 'liquid-glass')
    storage.setItem(MODE_KEY, 'system')
  } catch { /* storage is optional */ }
}

export function getTheme() {
  const saved = readValue(MODE_KEY)
  if (saved === 'liquid-glass') {
    migrateLegacySkin()
    return 'system'
  }
  return MODES.has(saved) ? saved : 'system'
}

export function getSkin() {
  const saved = readValue(SKIN_KEY)
  if (SKINS.has(saved)) return saved
  if (readValue(MODE_KEY) === 'liquid-glass') {
    migrateLegacySkin()
    return 'liquid-glass'
  }
  return 'default'
}

function resolveMode(mode, isDark = colorSchemeQuery?.matches) {
  if (mode !== 'system') return mode
  return isDark ? 'dark' : 'light'
}

function reducedMotion() {
  try { return globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false }
  catch { return false }
}

function applyRoot(mode, skin, { animate = true, isDark } = {}) {
  const root = globalThis.document?.documentElement
  if (!root) return
  const previousSkin = root.dataset.skin
  let previousBackdrop
  try { previousBackdrop = globalThis.document.querySelector('.ambient-backdrop') } catch { previousBackdrop = null }
  let previousBackdropBackground = ''
  try {
    if (previousBackdrop) previousBackdropBackground = globalThis.window?.getComputedStyle?.(previousBackdrop)?.background || ''
  } catch { /* computed styles are optional */ }
  const resolved = resolveMode(mode, isDark)
  root.dataset.theme = resolved
  root.dataset.mode = mode
  root.dataset.skin = skin
  if (root.style) {
    root.style.colorScheme = resolved
    root.style.setProperty?.('color-scheme', resolved)
  }

  try {
    const themeColor = skin === 'liquid-glass'
      ? resolved === 'dark' ? '#202024' : '#e8e8ec'
      : resolved === 'dark' ? '#100d14' : '#f6f1ef'
    globalThis.document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor)
  } catch { /* browser chrome metadata is optional */ }

  clearTimeout(transitionTimer)
  clearTimeout(backgroundTransitionTimer)
  if (animate && !reducedMotion()) {
    root.classList?.add('theme-transition')
    transitionTimer = setTimeout(() => root.classList?.remove('theme-transition'), 300)
    if (previousBackdrop?.classList) {
      root.classList?.remove('theme-background-transition')
      void previousBackdrop.offsetWidth
      if (previousSkin === 'liquid-glass' && skin !== 'liquid-glass' && previousBackdropBackground) {
        previousBackdrop.style?.setProperty?.('background', previousBackdropBackground, 'important')
      } else {
        previousBackdrop.style?.removeProperty?.('background')
      }
      root.classList?.add('theme-background-transition')
      backgroundTransitionTimer = setTimeout(() => {
        root.classList?.remove('theme-background-transition')
        previousBackdrop.style?.removeProperty?.('background')
      }, 600)
    }
  } else {
    root.classList?.remove('theme-transition')
    root.classList?.remove('theme-background-transition')
    previousBackdrop?.style?.removeProperty?.('background')
  }
}

function watchSystemMode() {
  let nextQuery
  try { nextQuery = globalThis.window?.matchMedia?.('(prefers-color-scheme: dark)') }
  catch { nextQuery = null }
  if (nextQuery === colorSchemeQuery) return
  if (colorSchemeQuery && colorSchemeListener) {
    colorSchemeQuery.removeEventListener?.('change', colorSchemeListener)
    colorSchemeQuery.removeListener?.(colorSchemeListener)
  }
  colorSchemeQuery = nextQuery
  if (!colorSchemeQuery) return
  colorSchemeListener = (event) => {
    const mode = getTheme()
    if (mode === 'system') applyRoot(mode, getSkin(), { isDark: event.matches })
  }
  if (colorSchemeQuery.addEventListener) colorSchemeQuery.addEventListener('change', colorSchemeListener)
  else colorSchemeQuery.addListener?.(colorSchemeListener)
}

export function initializeTheme() {
  watchSystemMode()
  applyRoot(getTheme(), getSkin(), { animate: false })
}

export function applyTheme(mode) {
  const selected = MODES.has(mode) ? mode : 'system'
  try { globalThis.localStorage?.setItem(MODE_KEY, selected) } catch { /* storage is optional */ }
  watchSystemMode()
  applyRoot(selected, getSkin())
}

export function applySkin(skin) {
  const selected = SKINS.has(skin) ? skin : 'default'
  try { globalThis.localStorage?.setItem(SKIN_KEY, selected) } catch { /* storage is optional */ }
  watchSystemMode()
  applyRoot(getTheme(), selected)
}
