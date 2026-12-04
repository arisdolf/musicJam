import test from 'node:test'
import assert from 'node:assert/strict'

const appHistory = await import('../src/utils/appHistory.js').catch(() => null)

function api() {
  assert.ok(appHistory?.APP_HISTORY_KEY, 'app history API must exist')
  assert.equal(typeof appHistory.routeFromHistory, 'function')
  assert.equal(typeof appHistory.installAppHistory, 'function')
  assert.equal(typeof appHistory.pushAppRoute, 'function')
  return appHistory
}

function fakeWindow(search = '', state = null) {
  const listeners = new Map()
  const history = {
    state,
    pushed: [],
    replaced: [],
    pushState(nextState, _title, url) {
      this.state = nextState
      this.pushed.push({ state: nextState, url })
    },
    replaceState(nextState, _title, url) {
      this.state = nextState
      this.replaced.push({ state: nextState, url })
    },
  }
  const location = { href: `https://melojam.test/${search}`, search }
  return {
    history,
    location,
    addEventListener: (type, listener) => listeners.set(type, listener),
    removeEventListener: (type, listener) => {
      if (listeners.get(type) === listener) listeners.delete(type)
    },
    emitPopState: (nextState) => listeners.get('popstate')?.({ state: nextState }),
    hasPopStateListener: () => listeners.has('popstate'),
  }
}

test('initial phone route comes from the URL and is stored without navigating', () => {
  const { installAppHistory, APP_HISTORY_KEY } = api()
  const browser = fakeWindow('?room=ab12')
  const restored = []
  const installed = installAppHistory(browser, (route) => restored.push(route))

  assert.deepEqual(installed.route, {
    view: 'create',
    roomCode: 'AB12',
    settingsSection: null,
    returnTo: { view: 'home', roomCode: '', settingsSection: null, returnTo: null },
  })
  assert.equal(browser.history.replaced.length, 1)
  assert.equal(browser.history.replaced[0].state[APP_HISTORY_KEY].view, 'home')
  assert.equal(browser.history.pushed.length, 1)
  assert.deepEqual(browser.history.state[APP_HISTORY_KEY], installed.route)
  browser.emitPopState(browser.history.replaced[0].state)
  assert.equal(restored[0].view, 'home')
  assert.equal(restored[0].roomCode, '')
  assert.equal(browser.hasPopStateListener(), true)
  installed.cleanup()
  assert.equal(browser.hasPopStateListener(), false)
})

test('in-app navigation pushes route state without assigning a new page URL', () => {
  const { installAppHistory, pushAppRoute, APP_HISTORY_KEY } = api()
  const browser = fakeWindow()
  installAppHistory(browser, () => {})

  const next = pushAppRoute(browser, { view: 'settings', roomCode: '', settingsSection: null })

  assert.equal(browser.history.pushed.length, 1)
  assert.equal(browser.history.pushed[0].url, browser.location.href)
  assert.equal(browser.history.state[APP_HISTORY_KEY].view, 'settings')
  assert.equal(next.returnTo.view, 'home')
})

test('phone Back restores the saved in-app route through popstate', () => {
  const { installAppHistory, APP_HISTORY_KEY } = api()
  const browser = fakeWindow()
  const restored = []
  const installed = installAppHistory(browser, (route) => restored.push(route))
  const previous = { view: 'recent', roomCode: '', settingsSection: null, returnTo: null }

  browser.emitPopState({ [APP_HISTORY_KEY]: previous })

  assert.deepEqual(restored, [previous])
  assert.equal(browser.history.pushed.length, 0)
  installed.cleanup()
})
