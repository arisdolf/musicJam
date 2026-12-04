export const NOW_PLAYING_VIEW_KEY = 'app.nowPlayingView'

export function readNowPlayingView(storage) {
  try {
    const saved = (storage || globalThis.localStorage)?.getItem(NOW_PLAYING_VIEW_KEY)
    return saved === 'lyrics' ? 'lyrics' : 'player'
  } catch { return 'player' }
}

export function saveNowPlayingView(view, storage) {
  if (view !== 'player' && view !== 'lyrics') return false
  try {
    ;(storage || globalThis.localStorage)?.setItem(NOW_PLAYING_VIEW_KEY, view)
    return true
  } catch { return false }
}
