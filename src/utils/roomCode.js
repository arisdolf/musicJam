const ROOM_CODE_PATTERN = /^[A-Z0-9]{4,8}$/

export function normalizeRoomCode(value) {
  const code = String(value || '').trim().toUpperCase()
  return ROOM_CODE_PATTERN.test(code) ? code : ''
}

export function parseRoomCodeInput(value, base = 'https://melojam.local/') {
  const input = String(value || '').trim()
  if (!input) return ''

  const looksLikeInvite = /^[a-z][a-z\d+.-]*:/i.test(input)
    || input.startsWith('/')
    || input.startsWith('?')
    || /[?&]room=/i.test(input)

  if (!looksLikeInvite) return normalizeRoomCode(input)

  try {
    const invite = new URL(input, base)
    return normalizeRoomCode(invite.searchParams.get('room'))
  } catch {
    return ''
  }
}
