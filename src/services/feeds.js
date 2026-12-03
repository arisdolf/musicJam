import { searchMusic, getSimilarTracks } from './youtube'
import { getTaste } from '../utils/taste'

const FEED_TTL = 3 * 60 * 60 * 1000
const norm = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const VIBE_QUERIES = {
  pinoy: { query: 'OPM hits', extra: { relevanceLanguage: 'tl' } },
  kpop: { query: 'K-pop hits' },
  gloomy: { query: 'sad songs' },
  chill: { query: 'chill acoustic songs' },
  love: { query: 'love songs' },
  party: { query: 'upbeat dance hits' },
  hiphop: { query: 'hip hop hits' },
  rnb: { query: 'R&B songs' },
  rock: { query: 'rock hits' },
}

async function feedCached(key, load) {
  const storageKey = `jamroom:feed:v1:${key}`
  try {
    const hit = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (hit && Date.now() - hit.at < FEED_TTL && hit.tracks?.length) return hit.tracks
  } catch { /* ignore */ }
  const tracks = await load()
  if (tracks.length) {
    try { localStorage.setItem(storageKey, JSON.stringify({ at: Date.now(), tracks })) } catch { /* optional */ }
  }
  return tracks
}

function tidy(tracks, limit = 30) {
  const seen = new Set()
  const counts = new Map()
  const out = []
  for (const track of tracks) {
    if (!track?.id) continue
    const key = `${norm(track.title)}|${norm(track.artist)}`
    if (seen.has(key)) continue
    const artist = norm(track.artist)
    if ((counts.get(artist) || 0) >= 3) continue
    seen.add(key)
    counts.set(artist, (counts.get(artist) || 0) + 1)
    out.push(track)
    if (out.length >= limit) break
  }
  return out
}

function interleave(lists) {
  const out = []
  for (let index = 0; lists.some((list) => index < list.length); index++) {
    for (const list of lists) if (list[index]) out.push(list[index])
  }
  return out
}

export async function getForYou(signal) {
  const taste = getTaste()
  if (!taste.count) return []

  const vibe = VIBE_QUERIES[taste.tags[0]]
  const key = `foryou|local-v3|${taste.signature}|${taste.seed?.id || ''}`
  const list = await feedCached(key, async () => {
    const jobs = taste.artists.map((name) => searchMusic(`${name} songs`, { signal, limit: 20, order: 'relevance' }))
    if (taste.seed) jobs.push(getSimilarTracks(taste.seed, signal, { ignoreHistory: true }))
    if (vibe) jobs.push(searchMusic(vibe.query, { signal, limit: 20, order: 'relevance', extra: vibe.extra || {} }))

    const settled = await Promise.allSettled(jobs)
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const lists = settled.filter((result) => result.status === 'fulfilled').map((result) => result.value)
    if (!lists.length) {
      const failure = settled.find((result) => result.status === 'rejected')
      if (failure) throw failure.reason
    }
    return tidy(interleave(lists), 40)
  })

  const playedIds = new Set(taste.playedIds)
  const playedKeys = new Set(taste.playedKeys)
  return tidy(list.filter((track) =>
    !playedIds.has(track.id) && !playedKeys.has(`${norm(track.title)}|${norm(track.artist)}`),
  ))
}
