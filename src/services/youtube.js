import { cleanTrackInfo } from '../utils/cleanTrack'
import { findLyricsForTrack } from './lyrics'
const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')
const REGION = 'PH'
const CACHE_TTL = 10 * 60 * 1000
const KEYS = (import.meta.env.VITE_YOUTUBE_API_KEYS || import.meta.env.VITE_YOUTUBE_API_KEY || '')
  .split(',').map((key) => key.trim()).filter(Boolean)

// With no keys in the browser env the server picks the key, so we track it as one "Server key".
const SERVER_KEY_COUNT = Number(import.meta.env.VITE_YOUTUBE_KEY_COUNT) || 0
const KEY_COUNT = Math.max(KEYS.length, SERVER_KEY_COUNT, 1)
const QUOTA_REASONS = ['quotaExceeded', 'dailyLimitExceeded', 'RESOURCE_EXHAUSTED']

// ── Quota tracking (local to this browser) ────────────────────────────────────
const QUOTA_LIMIT = 10000
// Song length window. Raise MAX_SONG_SECONDS if you want to allow longer tracks.
export const MIN_SONG_SECONDS = 90
export const MAX_SONG_SECONDS = 450 // 7:30

const COSTS = { search: 100, videos: 1 }
const USAGE_KEY = 'jamroom:yt-usage'

// YouTube quotas reset at midnight Pacific time, so "exhausted" only lasts for that day.
const pacificDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date())

function readUsage() {
  try {
    const saved = JSON.parse(localStorage.getItem(USAGE_KEY) || 'null')
    return saved?.day === pacificDay() ? saved : { day: pacificDay(), used: {} }
  } catch { return { day: pacificDay(), used: {} } }
}

function writeUsage(usage) {
  try { localStorage.setItem(USAGE_KEY, JSON.stringify(usage)) } catch { /* optional */ }
}

function addUsage(index, cost) {
  const usage = readUsage()
  usage.used[index] = Math.min(QUOTA_LIMIT, (usage.used[index] || 0) + cost)
  writeUsage(usage)
}

function markFull(index) {
  const usage = readUsage()
  usage.used[index] = QUOTA_LIMIT
  writeUsage(usage)
}

// First key that still has room and has not failed for this request. If every key looks full locally
// we still try the untried ones: the local counter is per browser, the real quota is shared.
function pickKey(tried) {
  const { used } = readUsage()
  const open = Array.from({ length: KEY_COUNT }, (_, i) => i).filter((i) => !tried.has(i))
  return open.find((i) => (used[i] || 0) < QUOTA_LIMIT) ?? open[0] ?? -1
}

const cache = new Map()

export function searchYouTube(query, signal) {
  return searchMusic(query, { signal, limit: 10, order: 'relevance' })
}

// ── Song vs. random video ─────────────────────────────────────────────────────
// Hard no: anything that is not just the song.
const NOT_A_SONG = /\b(reaction|reacts?|reacting|review|tutorial|how to|lesson|karaoke|vlog|interview|behind the scenes|making of|trailer|teaser|podcast|compilation|full album|shorts|dance practice|choreography|1 hour|2 hours|10 hours|nightcore|8d|asmr|cover|live|concert|performance|session|remix|slowed|sped up|reverb|mashup|medley|instrumental|acoustic|unplugged|fan ?made|skit|intro|outro|short film|film|episode|ep\.?\s?\d+|bts|teaser|snippet|preview|clip|dance version|piano version|tribute|loop|bass boosted|lyric prank|ringtone|jingle|sfx|tiktok|whatsapp status|status video)\b/i

const ALLOWED_LANGS = new Set(['', 'en', 'tl', 'fil', 'ceb', 'und', 'zxx'])
const WANTS_FOREIGN = /k-?pop|korean|j-?pop|japanese|anime|chinese|c-?pop|mandarin|thai|hindi|bollywood|spanish|latin|reggaeton|arabic/i

// Foreign = non-Latin script, or YouTube says the audio language isn't English/Filipino.
function isForeign(track) {
  return FOREIGN_SCRIPT.test(`${track.title} ${track.artist}`) || !ALLOWED_LANGS.has(track.lang || '')
}
// If you searched that artist or song by name, don't hide it just because it's foreign.
function namedInQuery(track, query) {
  const q = norm(query)
  if (q.length < 3) return false
  const artist = norm(track.artist)
  const title = norm(track.title)
  return (artist.length >= 3 && q.includes(artist)) || (title.length >= 4 && q.includes(title))
}


// What we accept: plain audio, lyric videos, or official music videos.
const IS_AUDIO = /\b(official audio|audio|lyrics?|lyric video|lyrical|visuali[sz]er)\b/i
const IS_MV = /\b(official (music )?video|music video|m\/?v)\b/i

// Returns null when the item should be dropped, otherwise a score (higher = plainer audio).
function audioScore(item, seconds, { allowMv = true } = {}) {
  
  const title = item.snippet?.title || ''
  const channel = item.snippet?.channelTitle || ''
  const isTopic = /\s-\s*topic$/i.test(channel)
  const isVevo = /vevo$/i.test(channel)
  const audio = IS_AUDIO.test(title)
  const mv = IS_MV.test(title)

  if (NOT_A_SONG.test(title)) return null
  if (seconds < MIN_SONG_SECONDS || seconds > MAX_SONG_SECONDS) return null
  if (!allowMv && !isTopic && !audio) return null // plain music videos carry intros, skits and noise
  // Must be clearly one of the 3 accepted kinds.
  if (!isTopic && !audio && !mv && !isVevo) return null

  let score = 0
  if (isTopic) score += 6 // auto-generated "Artist - Topic" uploads are pure studio audio
  if (audio) score += 4
  if (mv) score += 1
  if (isVevo) score += 1
  return score
}

// ── Popularity (Philippines + modern) ─────────────────────────────────────────
// YouTube only gives us view count and upload year, so "popular" = enough views for its age.
// New songs need fewer views because they have had less time to collect them; old songs must be real hits.
const THIS_YEAR = new Date().getFullYear()
function isPopular(track, strictness = 1) {
  const age = THIS_YEAR - (track.year || THIS_YEAR)
  const base = age <= 2 ? 300_000 : age <= 6 ? 1_000_000 : 5_000_000
  return (track.views || 0) >= base * strictness
}


// ── Core search ───────────────────────────────────────────────────────────────
export function searchMusic(query, { signal, limit, order, extra = {} }) {
  return cached(`${order}|${JSON.stringify(extra)}|${query.toLowerCase()}`, async () => {
    const search = await yt('search', {
      part: 'snippet', type: 'video', videoCategoryId: '10',
      videoEmbeddable: 'true', videoSyndicated: 'true', regionCode: REGION,
      maxResults: '50', order, q: `${query} audio`, ...extra,
    }, signal)
    const ids = (search.items || []).map((item) => item.id?.videoId).filter(Boolean)
    if (!ids.length) return []

    const details = await yt('videos', {
      part: 'snippet,status,contentDetails,statistics', id: ids.join(','),
    }, signal)
    const byId = new Map((details.items || []).map((item) => [item.id, item]))

      const wantsForeign = WANTS_FOREIGN.test(query)
    const scored = []
    ids.forEach((id, index) => {
      const item = byId.get(id)
      if (!item || !isPlayable(item, REGION)) return
      const track = toTrack(item)
      if (!wantsForeign && isForeign(track) && !namedInQuery(track, query)) return
      const score = audioScore(item, track.duration, { allowMv: false })
      if (score === null) return
      if (!isPopular(track)) return
      scored.push({ track, score, index })
    })

    // Audio uploads first, then keep YouTube's own order (relevance or views).
    scored.sort((a, b) => b.score - a.score || a.index - b.index)
    return scored.slice(0, limit).map((entry) => entry.track)
  })
}

// Looks up lyrics per track (6 at a time) and keeps the first `limit` that have them.
export async function withLyrics(candidates, limit, signal) {
  const found = new Array(candidates.length).fill(null)
  let next = 0, hits = 0, attempted = 0, failures = 0

  const worker = async () => {
    while (hits < limit) {
      const index = next++
      if (index >= candidates.length) return
      attempted++
      try {
        const record = await findLyricsForTrack(candidates[index], signal)
        if (record) { found[index] = record; hits++ }
      } catch (error) {
        if (error.name === 'AbortError') throw error
        failures++
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))

  if (!hits && attempted && failures === attempted) {
    throw new Error('Could not reach the lyrics service (LRCLIB). Check your connection and try again.')
  }
  return candidates
    .flatMap((track, index) => found[index] ? [{ ...track, lyricsId: found[index].id }] : [])
    .slice(0, limit)
}

// ── Helpers ───────────────────────────────────────────────────────────────────
// Every request goes through the /api/youtube proxy. We tell it which key to use (keyIndex), count the
// cost once it succeeds, and when a key runs out we mark it full and retry on the next one.
async function yt(path, params, signal) {
  const cost = COSTS[path] ?? 1
  const tried = new Set()
  let failure = null

  for (;;) {
    const index = pickKey(tried)
    if (index < 0) throw failure
    tried.add(index)

    const query = new URLSearchParams({ path, ...params })
    if (KEYS.length || KEY_COUNT > 1) query.set('keyIndex', String(index))
    const response = await fetch(`${API_BASE}/api/youtube?${query}`, { signal })
    const data = await response.json().catch(() => ({}))

    if (response.ok) { addUsage(index, cost); return data }

const reason = data.error?.errors?.[0]?.reason || data.error?.status || ''
const quota = QUOTA_REASONS.includes(reason)
  || response.status === 429
  || /quota/i.test(data.error?.message || '')
const error = new Error(friendlyError(quota ? 'quotaExceeded' : reason, data.error?.message))
error.reason = quota ? 'quotaExceeded' : reason
if (!quota) throw error
markFull(index)
failure = error
  }
}

function friendlyError(reason, fallback) {
  if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded' || reason === 'RESOURCE_EXHAUSTED') {
    return 'YouTube daily quota reached. Try again tomorrow or use another API key.'
  }
  if (reason === 'keyInvalid' || reason === 'forbidden' || reason === 'PERMISSION_DENIED' || reason === 'INVALID_ARGUMENT') {
    return 'YouTube rejected the API key. Check VITE_YOUTUBE_API_KEY, that YouTube Data API v3 is enabled, and any key restrictions.'
  }
  return fallback || 'YouTube request failed.'
}

async function cached(key, load) {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.time < CACHE_TTL) return hit.value
  const value = await load()
  const size = Array.isArray(value) ? value.length : value?.tracks?.length
  if (size) cache.set(key, { time: Date.now(), value })
  return value
}

function toTrack(item) {
  const { snippet, contentDetails, statistics } = item
  const info = cleanTrackInfo(snippet.title, snippet.channelTitle)
  return {
    id: item.id,
    title: info.title,
    artist: info.artist,
    rawTitle: snippet.title,
    channel: snippet.channelTitle,
        lang: String(snippet.defaultAudioLanguage || snippet.defaultLanguage || '').toLowerCase().split('-')[0],
    thumbnail: snippet.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg`,
    duration: parseDuration(contentDetails?.duration),
    views: Number(statistics?.viewCount || 0),
    year: Number((snippet.publishedAt || '').slice(0, 4)) || 0,
  }
}

// "PT3M45S" -> 225
function parseDuration(iso = '') {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso)
  if (!match) return 0
  return Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0)
}

function isPlayable(item, regionCode) {
  return item.snippet?.categoryId === '10'
    && Boolean(item.status?.embeddable)
    && item.status?.privacyStatus === 'public'
    && isAvailableInRegion(item.contentDetails, regionCode)
}

function isAvailableInRegion(details, regionCode) {
  if (details?.contentRating?.ytRating === 'ytAgeRestricted') return false
  const restriction = details?.regionRestriction
  if (!restriction) return true
  if (restriction.blocked?.includes(regionCode)) return false
  if (restriction.allowed && !restriction.allowed.includes(regionCode)) return false
  return true
}

//eslint-disable-next-line no-misleading-character-class
const FOREIGN_SCRIPT = /[\u0400-\u04FF\u0590-\u06FF\u0900-\u0DFF\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/

const norm = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '')

// ── Paged song search (room search box, infinite scroll) ──────────────────────
// Each page costs ~101 quota units (100 search + 1 details). The details call is what lets us
// check the category and the length, so only real songs of a sensible length come back.
export function searchSongsPage(query, pageToken, signal) {
  return cached(`page-v2|${query.toLowerCase()}|${pageToken || 'first'}`, async () => {
    const search = await yt('search', {
      part: 'snippet', type: 'video', videoCategoryId: '10',
      videoEmbeddable: 'true', videoSyndicated: 'true', regionCode: REGION,
      maxResults: '25', order: 'relevance', q: `${query} audio`,
      ...(pageToken ? { pageToken } : {}),
    }, signal)
    const nextPageToken = search.nextPageToken || ''
    const ids = (search.items || []).map((item) => item.id?.videoId).filter(Boolean)
    if (!ids.length) return { tracks: [], nextPageToken }

    const details = await yt('videos', {
      part: 'snippet,status,contentDetails,statistics', id: ids.join(','),
    }, signal)
    const byId = new Map((details.items || []).map((item) => [item.id, item]))

        const wantsForeign = WANTS_FOREIGN.test(query)
    const scored = []
    ids.forEach((id, index) => {
      const item = byId.get(id)
      if (!item || !isPlayable(item, REGION)) return
      const track = toTrack(item)
      if (!wantsForeign && isForeign(track) && !namedInQuery(track, query)) return
      const score = audioScore(item, track.duration) // also rejects non-songs and bad lengths
      if (score === null) return
      scored.push({ track, score, index })
    })
    const words = (value) => String(value || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []
    const titleMatch = (title) => {
      const titleWords = words(title)
      const queryWords = words(query)
      const normalizedTitle = titleWords.join(' ')
      const normalizedQuery = queryWords.join(' ')
      if (!normalizedTitle || !normalizedQuery) return 0
      if (normalizedTitle === normalizedQuery) return 4
      if (normalizedTitle.startsWith(normalizedQuery)) return 3
      if (normalizedTitle.includes(normalizedQuery)) return 2
      const titleCoverage = titleWords.filter((word) => queryWords.includes(word)).length / titleWords.length
      const queryCoverage = queryWords.filter((word) => titleWords.includes(word)).length / queryWords.length
      return Math.max(titleCoverage, queryCoverage)
    }
    const titleMatches = new Map(scored.map((entry) => [entry.track.id, titleMatch(entry.track.title)]))
    // Prefer Topic / official audio / lyric videos (score 4+). Keep title matches in the pool,
    // so exact song matches are not hidden when enough clean results exist.
    const clean = scored.filter((entry) => entry.score >= 4)
    const matchingTitles = scored.filter((entry) => titleMatches.get(entry.track.id) > 0)
    const candidates = clean.length >= 5 ? [...matchingTitles, ...clean] : scored
    const seen = new Set()
    const pool = candidates.filter((entry) => {
      if (seen.has(entry.track.id)) return false
      seen.add(entry.track.id)
      return true
    })
    pool.sort((a, b) =>
      titleMatches.get(b.track.id) - titleMatches.get(a.track.id)
      || Number(isPopular(b.track)) - Number(isPopular(a.track))
      || (b.track.views || 0) - (a.track.views || 0)
      || b.score - a.score
      || a.index - b.index,
    )
    return { tracks: pool.map((entry) => entry.track), nextPageToken }
  })
}
