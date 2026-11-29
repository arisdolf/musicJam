import { cleanTrackInfo } from '../utils/cleanTrack'
import { getTaste } from '../utils/taste'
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
export const QUOTA_LIMIT = 10000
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
  window.dispatchEvent(new Event('jamroom:quota'))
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

export function quotaStatus() {
  const { used } = readUsage()
  return Array.from({ length: KEY_COUNT }, (_, i) => ({
    label: KEYS.length || KEY_COUNT > 1 ? `Key ${i + 1}` : 'Server key',
    hint: KEYS[i] ? KEYS[i].slice(-4) : '',
    used: used[i] || 0,
    remaining: Math.max(0, QUOTA_LIMIT - (used[i] || 0)),
  }))
}

export function resetQuota() { writeUsage({ day: pacificDay(), used: {} }) }

// Quota resets at midnight Pacific time.
export function msUntilReset() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', hour12: false, hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(new Date())
  const get = (type) => Number(parts.find((p) => p.type === type).value) % 24
  return (86400 - (get('hour') * 3600 + get('minute') * 60 + get('second'))) * 1000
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

// Finds the best playable YouTube match for one imported song.
// Costs one search + one videos.list call. Returns null when nothing fits.
export async function matchSong({ title, artist, duration }, signal) {
  const q = `${artist} ${title}`.trim()
  const search = await yt('search', {
    part: 'snippet', type: 'video', videoCategoryId: '10',
    videoEmbeddable: 'true', videoSyndicated: 'true', regionCode: REGION,
    maxResults: '5', order: 'relevance', q,
  }, signal)
  const ids = (search.items || []).map((item) => item.id?.videoId).filter(Boolean)
  if (!ids.length) return null

  const details = await yt('videos', { part: 'snippet,status,contentDetails,statistics', id: ids.join(',') }, signal)
  const byId = new Map((details.items || []).map((item) => [item.id, item]))
  const wanted = title.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)

  let best = null, bestScore = -Infinity
  ids.forEach((id, index) => {
    const item = byId.get(id)
    if (!item || !isPlayable(item, REGION)) return
    const track = toTrack(item)
    if (audioScore(item, track.duration) === null) return 
    const haystack = track.title.toLowerCase()
    const titleHits = wanted.filter((word) => haystack.includes(word)).length
    let score = (wanted.length ? titleHits / wanted.length : 0) * 3 - index * 0.3
    if (duration && track.duration) {
      const diff = Math.abs(track.duration - duration)
      score += diff <= 5 ? 3 : diff <= 15 ? 1 : diff > 40 ? -3 : 0
    }
    if (score > bestScore) { best = track; bestScore = score }
  })
  return bestScore > 0 ? best : null
}

// ── Similar songs ─────────────────────────────────────────────────────────────
const LANGUAGES = [
  [/tagalog|opm|filipino|pinoy|p-?pop|\b(ikaw|ako|kita|sayo|pag-ibig|bakit|ngayon|walang|tayo|puso)\b/i, 'OPM Tagalog'],
  [/k-?pop|korean/i, 'K-pop'],
  [/j-?pop|japanese/i, 'J-pop'],
]
const MOODS = [
  [/\b(sad|hugot|heartbreak|broken|cry|iyak|luha|lonely|miss you|sakit|goodbye|paalam)\b/i, 'sad'],
  [/\b(chill|lofi|lo-fi|relax|calm|acoustic)\b/i, 'chill acoustic'],
  [/\b(love|romantic|romance|mahal|kilig|serenade)\b/i, 'love'],
  [/\b(party|dance|upbeat|energetic|hype)\b/i, 'upbeat'],
]
const GENRES = [
  [/\b(r&b|rnb)\b/i, 'R&B'], [/\b(hip[- ]?hop|rap)\b/i, 'hip hop'], [/\brock\b/i, 'rock'],
  [/\bindie\b/i, 'indie'], [/\bballad\b/i, 'ballad'], [/\b(edm|electronic)\b/i, 'EDM'], [/\bpop\b/i, 'pop'],
]


const BAD_VERSION = /\b(live|cover|remix|slowed|sped up|reverb|karaoke|instrumental|acoustic version|nightcore|8d|mashup|medley|tribute|loop)\b/i
//eslint-disable-next-line no-misleading-character-class
const FOREIGN_SCRIPT = /[\u0400-\u04FF\u0590-\u06FF\u0900-\u0DFF\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/

// Channels that re-upload other people's songs.
const SPAM_CHANNEL = /\b(lyrics?|lyric|nation|vibes?|playlist|covers?|mix|radio|hits|songs|chill|best of|compilation|jukebox|karaoke|beats?|nightcore|reupload)\b/i
// Labels and networks that really publish music (add more as you notice them).
const LABELS = /\b(star music|star pop|viva (records|music)|gma music|universal records|sony music|warner music|ivory music|offshore music|tarsier records|cornerstone|abs-cbn|mca music|vevo|republic records|atlantic records|columbia records|interscope|capitol records|rca records|island records|hybe|smtown|jyp|yg entertainment)\b/i
const norm = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '')

// True only for auto-generated Topic channels, VEVO, labels, or the artist's own channel.
function isOfficialSource(track) {
  const channel = track.channel || track.artist || ''
  if (/\s-\s*topic$/i.test(channel) || /vevo$/i.test(channel)) return true
  if (SPAM_CHANNEL.test(channel)) return false
  if (LABELS.test(channel)) return true
  // Artist channel: its name appears at the front of the title ("Artist - Song").
  const name = norm(channel.replace(/\bofficial\b/gi, ''))
  const head = norm((track.rawTitle || track.title).split(/\s[-–—|]\s/)[0])
  return name.length >= 3 && head.length >= 3 && (head.includes(name) || name.includes(head))
}

const pick = (list, text) => list.find(([pattern]) => pattern.test(text))?.[1] || ''
const titleKey = (title) => title.toLowerCase().replace(/[^a-z0-9]/g, '')

// Top music in the Philippines right now. Costs 1 unit per page, so it is almost free.
function phChart(signal) {
  return cached('chart|PH', async () => {
    try {
      const tracks = []
      let pageToken = ''
      for (let page = 0; page < 2; page++) {
        const data = await yt('videos', {
          part: 'snippet,status,contentDetails,statistics',
          chart: 'mostPopular', videoCategoryId: '10', regionCode: REGION, maxResults: '50',
          ...(pageToken ? { pageToken } : {}),
        }, signal)
        for (const item of data.items || []) {
          if (!isPlayable(item, REGION)) continue
          const track = toTrack(item)
          if (audioScore(item, track.duration) === null) continue
          tracks.push(track)
        }
        pageToken = data.nextPageToken || ''
        if (!pageToken) break
      }
      return tracks
    } catch (error) {
      if (error.name === 'AbortError') throw error
      return [] // chart is a bonus; recommendations still work without it
    }
  })
}

export function getSimilarTracks(seed, signal, { limit = 35, ignoreHistory = false } = {}) {
  return cached(`similar35|${seed.id}`, async () => {
    let text = `${seed.title} ${seed.artist}`
    try {
      const data = await yt('videos', { part: 'snippet', id: seed.id }, signal)
      const snippet = data.items?.[0]?.snippet
      if (snippet) text += ` ${(snippet.tags || []).join(' ')} ${(snippet.description || '').slice(0, 600)}`
    } catch (error) { if (error.name === 'AbortError') throw error }

    const lang = pick(LANGUAGES, text)
    const mood = pick(MOODS, text)
    const genre = pick(GENRES, text)
    const allowForeign = lang === 'K-pop' || lang === 'J-pop' || FOREIGN_SCRIPT.test(`${seed.title} ${seed.artist}`)

    
    const vibeQuery = lang || mood
      ? `${[lang, mood, genre].filter(Boolean).join(' ')} hits`
      : `${genre || 'pop'} hits philippines`

    const [byArtist, byVibe, chart] = await Promise.all([
  searchMusic(`${seed.artist} songs`, { signal, limit: 50, order: 'relevance' }),
  searchMusic(vibeQuery, { signal, limit: 50, order: 'relevance', extra: lang === 'OPM Tagalog' ? { relevanceLanguage: 'tl' } : {} }),
  phChart(signal),
])

    const byViews = (list) => [...list].sort((a, b) => (b.views || 0) - (a.views || 0))
    const out = []
    const seen = new Set([seed.id, titleKey(seed.title)])
    const sameArtist = (track) => track.artist.toLowerCase() === seed.artist.toLowerCase()
    const good = (track, strictness) =>
  isPopular(track, strictness)
  && !BAD_VERSION.test(track.title)
  
   && (allowForeign || !isForeign(track))
  && (isOfficialSource(track) || (sameArtist(track) && !SPAM_CHANNEL.test(track.channel || '')))
    const push = (track) => {
      if (seen.has(track.id) || seen.has(titleKey(track.title))) return false
      seen.add(track.id); seen.add(titleKey(track.title)); out.push(track)
      return true
    }

    // Pass 1 wants very popular songs. Pass 2 relaxes only if we are short of 35.
    for (const strictness of [2, 1]) {
      if (out.length >= 35) break
      // [source, max songs from it]; chart + vibe fill the most slots.
      const sources = [
        { list: byViews(byArtist).filter((t) => sameArtist(t) && good(t, strictness)), cap: 4, taken: 0 },
        { list: byViews(chart).filter((t) => good(t, strictness)), cap: 18, taken: 0 },
        { list: byViews(byVibe).filter((t) => good(t, strictness)), cap: 13, taken: 0 },
      ]
      let progress = true
      while (out.length < 70 && progress) {
        progress = false
        for (const source of sources) {
          if (out.length >= 70 || source.taken >= source.cap) continue
          while (source.list.length) {
            const track = source.list.shift()
            if (push(track)) { source.taken++; progress = true; break }
          }
        }
      }
    }
    return out
  }).then((tracks) => {
    if (ignoreHistory) return tracks.slice(0, limit)
    const taste = getTaste()
    const heardIds = new Set(taste.playedIds)
    const heardKeys = new Set(taste.playedKeys)
    return tracks
      .filter((track) => !heardIds.has(track.id) && !heardKeys.has(`${titleKey(track.title)}|${norm(track.artist)}`))
      .slice(0, limit)
  })
}


// ── Paged song search (home search box, infinite scroll) ──────────────────────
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

// 1 quota unit. Adds duration and views so lyrics match the right version.
export async function getTrackDetails(track, signal) {
  try {
    const data = await yt('videos', { part: 'snippet,contentDetails,statistics', id: track.id }, signal)
    const item = data.items?.[0]
    return item ? { ...track, ...toTrack(item), thumbnail: track.thumbnail } : track
  } catch (error) {
    if (error.name === 'AbortError') throw error
    return track
  }
}

// Top 25 songs in the Philippines right now (YouTube's chart). ~2 quota units, cached 10 min.
export function getTrending(signal) {
  return cached('trending|PH|25', async () => {
    const tracks = []
    let pageToken = ''
    for (let page = 0; page < 2 && tracks.length < 25; page++) {
      const data = await yt('videos', {
        part: 'snippet,status,contentDetails,statistics',
        chart: 'mostPopular', videoCategoryId: '10', regionCode: REGION, maxResults: '50',
        ...(pageToken ? { pageToken } : {}),
      }, signal)
      for (const item of data.items || []) {
        if (!isPlayable(item, REGION)) continue
        if (NOT_A_SONG.test(item.snippet?.title || '')) continue
        const track = toTrack(item)
        if (track.duration < MIN_SONG_SECONDS || track.duration > MAX_SONG_SECONDS) continue
        tracks.push(track)
      }
      pageToken = data.nextPageToken || ''
      if (!pageToken) break
    }
    return tracks.slice(0, 25)
  })
}
