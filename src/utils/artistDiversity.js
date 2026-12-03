export function takeArtistSlot(track, counts) {
  const artist = String(track?.artist || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  if (!artist) return true

  const count = counts.get(artist) || 0
  if (count >= 2) return false
  counts.set(artist, count + 1)
  return true
}
