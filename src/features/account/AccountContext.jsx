import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'


import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider,
  browserLocalPersistence, onAuthStateChanged, setPersistence, signOut, updateProfile, EmailAuthProvider, reauthenticateWithCredential,
  reauthenticateWithPopup, updatePassword, deleteUser,
} from 'firebase/auth'
import { ref, onValue, push, set, remove, get, update } from 'firebase/database'
import { auth, db } from '../../services/firebase'

const AccountContext = createContext(null)
export const useAccount = () => useContext(AccountContext)

const MAX_TRACKS = 200
export const LIKED_ID = 'liked'
const LIKED_NAME = 'Liked songs'

const toUser = (u) => u && ({
  id: u.uid,
  name: u.displayName || u.email?.split('@')[0] || 'Listener',
  email: u.email || '',
  hasPassword: u.providerData.some((p) => p.providerId === 'password'),
  hasGoogle: u.providerData.some((p) => p.providerId === 'google.com'),
})

const trackNode = (t, position) => ({
  title: String(t.title).slice(0, 300),
  artist: String(t.artist || '').slice(0, 200),
  thumbnail: t.thumbnail || null,
  duration: t.duration || null,
  lyricsId: t.lyricsId || null,
  position,
  addedAt: Date.now(),
})

const parsePlaylists = (val) => Object.entries(val || {}).map(([id, p]) => ({
  id,
  name: p.name,
  createdAt: p.createdAt || 0,
  tracks: Object.entries(p.tracks || {})
    .map(([videoId, t]) => ({
      id: videoId, title: t.title, artist: t.artist || '', thumbnail: t.thumbnail || null,
      ...(t.duration ? { duration: t.duration } : {}),
      ...(t.lyricsId ? { lyricsId: t.lyricsId } : {}),
      position: t.position ?? 0,
    }))
    .sort((a, b) => a.position - b.position)
    .map(({ position, ...track }) => track), // eslint-disable-line no-unused-vars
})).sort((a, b) => b.createdAt - a.createdAt)

const uid = () => {
  const id = auth.currentUser?.uid
  if (!id) throw new Error('Not logged in.')
  return id
}

// Liked songs always exists and always comes first, even before the first like.
const withLiked = (list) => {
  const liked = list.find((p) => p.id === LIKED_ID) || { id: LIKED_ID, createdAt: 0, tracks: [] }
  return [{ ...liked, name: LIKED_NAME, isLiked: true }, ...list.filter((p) => p.id !== LIKED_ID)]
}

export function AccountProvider({ children }) {
  const [user, setUser] = useState(null)
  const [playlists, setPlaylists] = useState([])
  const [playlistsReady, setPlaylistsReady] = useState(false)
  const [playlistsError, setPlaylistsError] = useState('')
  const [authMode, setAuthMode] = useState(null)
  const [loadingAccount, setLoadingAccount] = useState(true)
  const playlistsRef = useRef([])
  const userId = user?.id

  useEffect(() => {
    let active = true
    let unsubscribe
    const restoreAuth = async () => {
      try { await setPersistence(auth, browserLocalPersistence) }
      catch (error) { console.warn('Could not enable persistent sign-in:', error) }
      if (!active) return
      unsubscribe = onAuthStateChanged(auth, (u) => {
        setUser(toUser(u))
        setLoadingAccount(false)
      }, () => setLoadingAccount(false))
    }
    restoreAuth()
    return () => { active = false; unsubscribe?.() }
  }, [])

  // Live playlists: any change (even from another device) shows up instantly.
  useEffect(() => {
    if (!userId) { setPlaylists([]); setPlaylistsReady(false); setPlaylistsError(''); return undefined }
    setPlaylistsReady(false); setPlaylistsError('')
    return onValue(ref(db, `playlists/${userId}`),
      (snap) => {
        const list = withLiked(parsePlaylists(snap.val()))
        playlistsRef.current = list
        setPlaylists(list); setPlaylistsReady(true)
      },
      (error) => { setPlaylistsError(error.message || 'Could not load your playlists.'); setPlaylistsReady(true) })
  }, [userId])

  // ── Auth ──────────────────────────────────────────────────────────────
  const signUp = useCallback(async ({ name, email, password }) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password)
    await updateProfile(cred.user, { displayName: name.trim().slice(0, 60) })
    setUser(toUser(auth.currentUser)); setAuthMode(null)
  }, [])

  const logIn = useCallback(async ({ email, password }) => {
    await signInWithEmailAndPassword(auth, email.trim(), password)
    setAuthMode(null)
  }, [])

 const logInWithGoogle = useCallback(async () => {
  await signInWithPopup(auth, new GoogleAuthProvider())
  setAuthMode(null)
}, [])

  const logOut = useCallback(() => signOut(auth), [])

  const reauth = async (password) => {
    const u = auth.currentUser
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, password))
  }

  const updateName = useCallback(async (name) => {
    await updateProfile(auth.currentUser, { displayName: name.trim().slice(0, 60) })
    setUser(toUser(auth.currentUser))
  }, [])

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    await reauth(currentPassword)
    await updatePassword(auth.currentUser, newPassword)
  }, [])

    const deleteAccount = useCallback(async (password) => {
    const u = auth.currentUser
    const providers = u.providerData.map((provider) => provider.providerId)
    if (providers.includes('password')) await reauth(password)
    else if (providers.includes('google.com')) await reauthenticateWithPopup(u, new GoogleAuthProvider())
    else throw new Error('This sign-in method cannot confirm account deletion here. Sign in again and retry.')
    const name = await get(ref(db, `users/${u.uid}/username`))
    if (name.exists()) await remove(ref(db, `usernames/${name.val()}`))
    await remove(ref(db, `users/${u.uid}`))
    await remove(ref(db, `friends/${u.uid}`))
    await remove(ref(db, `playlists/${u.uid}`))
    await deleteUser(u)
  }, [])


  const likedIds = useMemo(
  () => new Set((playlists.find((p) => p.id === LIKED_ID)?.tracks || []).map((t) => t.id)),
  [playlists],
)

// Heart button: adds to / removes from the constant "Liked songs" playlist (newest first).
const toggleLike = useCallback(async (track) => {
  if (!track?.id) return
  const id = uid()
  const liked = playlistsRef.current.find((p) => p.id === LIKED_ID)
  if (liked?.tracks.some((t) => t.id === track.id)) {
    await remove(ref(db, `playlists/${id}/${LIKED_ID}/tracks/${track.id}`))
    return
  }
  if ((liked?.tracks.length || 0) >= MAX_TRACKS) throw new Error(`Liked songs can hold up to ${MAX_TRACKS} songs.`)
  await update(ref(db, `playlists/${id}/${LIKED_ID}`), {
    name: LIKED_NAME,
    createdAt: 0,
    [`tracks/${track.id}`]: trackNode(track, -Date.now()),
  })
}, [])


  // ── Playlists ─────────────────────────────────────────────────────────
  const createPlaylist = useCallback(async (name, tracks = []) => {
    const id = uid()
    const clean = name.trim().slice(0, 60)
    if (!clean) throw new Error('Enter a playlist name.')
    const seen = new Set()
    const unique = tracks.filter((t) => t?.id && !seen.has(t.id) && seen.add(t.id)).slice(0, MAX_TRACKS)
    const node = push(ref(db, `playlists/${id}`))
    await set(node, {
      name: clean,
      createdAt: Date.now(),
      tracks: Object.fromEntries(unique.map((t, i) => [t.id, trackNode(t, i)])),
    })
    return node.key
  }, [])

  const addToPlaylist = useCallback(async (playlistId, track) => {
  if (playlistId === LIKED_ID) {
    if (!playlistsRef.current.find((p) => p.id === LIKED_ID)?.tracks.some((t) => t.id === track.id)) await toggleLike(track)
    return
  }
    const id = uid()
    const playlist = playlistsRef.current.find((p) => p.id === playlistId)
    if (!playlist) throw new Error('Playlist not found.')
    if (playlist.tracks.some((t) => t.id === track.id)) return
    if (playlist.tracks.length >= MAX_TRACKS) throw new Error(`A playlist can hold up to ${MAX_TRACKS} songs.`)
    await set(ref(db, `playlists/${id}/${playlistId}/tracks/${track.id}`), trackNode(track, playlist.tracks.length))
  }, [toggleLike])

  const removeFromPlaylist = useCallback(async (playlistId, trackId) => {
    await remove(ref(db, `playlists/${uid()}/${playlistId}/tracks/${trackId}`))
  }, [])

  const reorderPlaylistTracks = useCallback(async (playlistId, trackIds) => {
    const playlist = playlistsRef.current.find((item) => item.id === playlistId)
    if (!playlist) throw new Error('Playlist not found.')
    const currentIds = playlist.tracks.map((track) => track.id)
    if (trackIds.length !== currentIds.length || currentIds.some((id) => !trackIds.includes(id))) {
      throw new Error('This playlist changed. Refresh it and try again.')
    }
    const positions = Object.fromEntries(trackIds.map((trackId, position) => [`${trackId}/position`, position]))
    await update(ref(db, `playlists/${uid()}/${playlistId}/tracks`), positions)
  }, [])

  const renamePlaylist = useCallback(async (playlistId, name) => {
  if (playlistId === LIKED_ID) throw new Error('Liked songs can’t be renamed.')
    const clean = name.trim().slice(0, 60)
    if (!clean) throw new Error('Enter a playlist name.')
    await set(ref(db, `playlists/${uid()}/${playlistId}/name`), clean)
  }, [])

 const deletePlaylist = useCallback(async (playlistId) => {
  if (playlistId === LIKED_ID) throw new Error('Liked songs can’t be deleted.')
    await remove(ref(db, `playlists/${uid()}/${playlistId}`))
  }, [])

  const value = useMemo(() => ({
    user, playlists, playlistsReady, playlistsError, authMode, loadingAccount,
    openAuth: setAuthMode, closeAuth: () => setAuthMode(null),
    signUp, logIn, logInWithGoogle, logOut, updateName, changePassword, deleteAccount,
    likedIds, toggleLike,
    createPlaylist, renamePlaylist, addToPlaylist, removeFromPlaylist, reorderPlaylistTracks, deletePlaylist,
  }), [user, playlists, playlistsReady, playlistsError, authMode, loadingAccount,
    likedIds, toggleLike,
       signUp, logIn, logInWithGoogle, logOut, updateName, changePassword, deleteAccount,
       createPlaylist, renamePlaylist, addToPlaylist, removeFromPlaylist, reorderPlaylistTracks, deletePlaylist])

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
}
