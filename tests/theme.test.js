import test from 'node:test'
import assert from 'node:assert/strict'
import { applyTheme, getTheme } from '../src/utils/theme.js'

const KEY = 'jamroom:theme'

function themeEnvironment(saved) {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const values = new Map(saved ? [[KEY, saved]] : [])
  const root = { dataset: {} }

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
    value: { documentElement: root },
  })

  return {
    root,
    values,
    restore() {
      if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage)
      else delete globalThis.localStorage
      if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument)
      else delete globalThis.document
    },
  }
}

test('getTheme preserves saved modes and recognizes Liquid Glass', (t) => {
  for (const mode of ['light', 'dark', 'liquid-glass']) {
    const env = themeEnvironment(mode)
    t.after(() => env.restore())
    assert.equal(getTheme(), mode)
    env.restore()
  }

  const invalid = themeEnvironment('unknown')
  t.after(() => invalid.restore())
  assert.equal(getTheme(), 'system')
})

test('applyTheme persists Light, Dark, and Liquid Glass, then clears System', (t) => {
  const env = themeEnvironment('dark')
  t.after(() => env.restore())

  for (const mode of ['light', 'dark', 'liquid-glass']) {
    applyTheme(mode)
    assert.equal(env.root.dataset.theme, mode)
    assert.equal(env.values.get(KEY), mode)
    assert.equal(getTheme(), mode)
  }

  applyTheme('system')
  assert.deepEqual(env.root.dataset, {})
  assert.equal(env.values.has(KEY), false)
})
