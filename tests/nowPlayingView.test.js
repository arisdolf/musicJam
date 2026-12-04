import test from 'node:test'
import assert from 'node:assert/strict'
import { NOW_PLAYING_VIEW_KEY, readNowPlayingView, saveNowPlayingView } from '../src/utils/nowPlayingView.js'

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  }
}

test('now-playing view defaults to player and restores saved lyrics view', () => {
  assert.equal(readNowPlayingView(memoryStorage()), 'player')
  assert.equal(readNowPlayingView(memoryStorage({ [NOW_PLAYING_VIEW_KEY]: 'lyrics' })), 'lyrics')
  assert.equal(readNowPlayingView(memoryStorage({ [NOW_PLAYING_VIEW_KEY]: 'queue' })), 'player')
})

test('now-playing view saves only player or lyrics', () => {
  const storage = memoryStorage()
  assert.equal(saveNowPlayingView('lyrics', storage), true)
  assert.equal(storage.getItem(NOW_PLAYING_VIEW_KEY), 'lyrics')
  assert.equal(saveNowPlayingView('queue', storage), false)
  assert.equal(storage.getItem(NOW_PLAYING_VIEW_KEY), 'lyrics')
})
