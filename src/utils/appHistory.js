const VALID_VIEWS = new Set(['home', 'create', 'playlists', 'recent', 'settings'])

export const APP_HISTORY_KEY = 'melojam'

function normalizeRoute(route) {
  return {
    view: VALID_VIEWS.has(route?.view) ? route.view : 'home',
    roomCode: typeof route?.roomCode === 'string' ? route.roomCode.trim().toUpperCase() : '',
    settingsSection: route?.view === 'settings' ? route.settingsSection || null : null,
    returnTo: route?.returnTo || null,
  }
}

export function routeFromHistory(state, search = '') {
  const savedRoute = state?.[APP_HISTORY_KEY]
  if (savedRoute && VALID_VIEWS.has(savedRoute.view)) return normalizeRoute(savedRoute)

  const roomCode = new URLSearchParams(search).get('room')?.trim().toUpperCase() || ''
  return normalizeRoute({ view: roomCode ? 'create' : 'home', roomCode })
}

export function installAppHistory(windowLike, onPopRoute) {
  const storedRoute = windowLike.history.state?.[APP_HISTORY_KEY]
  let route = routeFromHistory(windowLike.history.state, windowLike.location.search)
  if (!storedRoute && route.roomCode) {
    const roomUrl = windowLike.location.href
    const homeUrl = new URL(roomUrl)
    homeUrl.searchParams.delete('room')
    const homeRoute = normalizeRoute({ view: 'home' })
    route = normalizeRoute({ ...route, returnTo: homeRoute })
    windowLike.history.replaceState(
      { ...(windowLike.history.state || {}), [APP_HISTORY_KEY]: homeRoute },
      '',
      homeUrl.href,
    )
    windowLike.history.pushState(
      { ...(windowLike.history.state || {}), [APP_HISTORY_KEY]: route },
      '',
      roomUrl,
    )
  } else {
    windowLike.history.replaceState(
      { ...(windowLike.history.state || {}), [APP_HISTORY_KEY]: route },
      '',
      windowLike.location.href,
    )
  }

  const onPopState = (event) => onPopRoute(routeFromHistory(event.state, windowLike.location.search))
  windowLike.addEventListener('popstate', onPopState)

  return {
    route,
    cleanup: () => windowLike.removeEventListener('popstate', onPopState),
  }
}

export function pushAppRoute(windowLike, route, url = windowLike.location.href) {
  const previous = routeFromHistory(windowLike.history.state, windowLike.location.search)
  const nextRoute = normalizeRoute({ ...route, returnTo: route.returnTo ?? previous })
  windowLike.history.pushState(
    { ...(windowLike.history.state || {}), [APP_HISTORY_KEY]: nextRoute },
    '',
    url,
  )
  return nextRoute
}

export function replaceAppRoute(windowLike, route, url = windowLike.location.href) {
  const nextRoute = normalizeRoute(route)
  windowLike.history.replaceState(
    { ...(windowLike.history.state || {}), [APP_HISTORY_KEY]: nextRoute },
    '',
    url,
  )
  return nextRoute
}
