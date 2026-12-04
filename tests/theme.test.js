import test from 'node:test'
import assert from 'node:assert/strict'
import { applySkin, applyTheme, getSkin, getTheme } from '../src/utils/theme.js'

const MODE_KEY = 'jamroom:theme'
const SKIN_KEY = 'jamroom:skin'

function themeEnvironment(saved = {}) {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const values = new Map(Object.entries(saved))
  const mediaListeners = new Set()
  const classes = new Set()
  const root = {
    dataset: {},
    classList: {
      add: (value) => classes.add(value),
      remove: (value) => classes.delete(value),
    },
    style: { setProperty() {} },
  }
  const media = {
    matches: false,
    addEventListener: (_, listener) => mediaListeners.add(listener),
    removeEventListener: (_, listener) => mediaListeners.delete(listener),
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    },
  })
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { documentElement: root, querySelector: () => null },
  })
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { matchMedia: () => media },
  })

  return {
    root, values, media, mediaListeners,
    restore() {
      if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage)
      else delete globalThis.localStorage
      if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument)
      else delete globalThis.document
      if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow)
      else delete globalThis.window
    },
  }
}

test('appearance and skin persist independently', (t) => {
  const env = themeEnvironment({ [MODE_KEY]: 'dark' })
  t.after(() => env.restore())

  applySkin('liquid-glass')
  assert.equal(env.root.dataset.skin, 'liquid-glass')
  assert.equal(env.root.dataset.theme, 'dark')
  assert.equal(env.values.get(SKIN_KEY), 'liquid-glass')
  assert.equal(getTheme(), 'dark')

  applyTheme('light')
  assert.equal(env.root.dataset.skin, 'liquid-glass')
  assert.equal(env.root.dataset.theme, 'light')
  assert.equal(env.values.get(SKIN_KEY), 'liquid-glass')
  assert.equal(env.values.get(MODE_KEY), 'light')
  assert.equal(getSkin(), 'liquid-glass')
})

test('legacy Liquid Glass preference restores as Liquid Glass plus System', (t) => {
  const env = themeEnvironment({ [MODE_KEY]: 'liquid-glass' })
  t.after(() => env.restore())
  assert.equal(getSkin(), 'liquid-glass')
  assert.equal(getTheme(), 'system')
  applySkin(getSkin())
  applyTheme(getTheme())
  assert.equal(env.root.dataset.skin, 'liquid-glass')
  assert.equal(env.root.dataset.theme, 'light')
  assert.equal(env.root.dataset.mode, 'system')
})

test('System follows operating-system changes live', (t) => {
  const env = themeEnvironment()
  t.after(() => env.restore())
  applyTheme('system')
  assert.equal(env.root.dataset.theme, 'light')
  env.media.matches = true
  for (const listener of env.mediaListeners) listener({ matches: true })
  assert.equal(env.root.dataset.theme, 'dark')
  assert.equal(env.root.dataset.mode, 'system')
})

test('invalid skin falls back to Default and skin changes do not rewrite mode', (t) => {
  const env = themeEnvironment({ [MODE_KEY]: 'light', [SKIN_KEY]: 'broken' })
  t.after(() => env.restore())
  assert.equal(getSkin(), 'default')
  applySkin('liquid-glass')
  assert.equal(env.values.get(MODE_KEY), 'light')
  assert.equal(env.root.dataset.theme, 'light')
})
