import test from 'node:test'
import assert from 'node:assert/strict'
import { findLyricsForTrack, getSyncedLyrics } from '../src/services/lyrics.js'

async function lookupRecord(record, track) {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify([record]), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
  try {
    return await findLyricsForTrack(track, new AbortController().signal)
  } finally {
    globalThis.fetch = originalFetch
  }
}

test('lyrics lookup keeps plain-only records for the static lyrics view', async () => {
  const record = {
    id: 'plain-only-test', trackName: 'Quiet Song', artistName: 'Example Artist', duration: 180,
    plainLyrics: 'First line\nSecond line', syncedLyrics: '', instrumental: false,
  }
  const found = await lookupRecord(record, { id: 'plain-only-video', title: 'Quiet Song', artist: 'Example Artist', duration: 180 })
  assert.equal(found?.plainLyrics, record.plainLyrics)
  assert.equal(found?.syncedLyrics, '')
})

test('lyrics lookup keeps instrumental records', async () => {
  const record = {
    id: 'instrumental-test', trackName: 'Quiet Song', artistName: 'Example Artist', duration: 180,
    plainLyrics: '', syncedLyrics: '', instrumental: true,
  }
  const found = await lookupRecord(record, { id: 'instrumental-video', title: 'Quiet Song', artist: 'Example Artist', duration: 180 })
  assert.equal(found?.instrumental, true)
})

test('lyrics ID lookup retains plain-only records', async () => {
  const record = {
    id: 918273, trackName: 'Quiet Song', artistName: 'Example Artist', duration: 180,
    plainLyrics: 'First line', syncedLyrics: '', instrumental: false,
  }
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify(record), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
  try {
    const found = await getSyncedLyrics({ lyricsId: record.id, title: 'Quiet Song' }, new AbortController().signal)
    assert.equal(found?.plainLyrics, record.plainLyrics)
  } finally {
    globalThis.fetch = originalFetch
  }
})
