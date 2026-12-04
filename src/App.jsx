import { useState, useCallback, useMemo, useRef, useEffect, useLayoutEffect, lazy, Suspense } from 'react'
import { FriendsProvider } from './features/friends/FriendsContext'
import { getSimilarTracks } from './services/youtube'
import InviteToasts from './components/InviteToasts'
import { AccountProvider } from './features/account/AccountContext'
import { PlaybackProvider, usePlayback } from './features/playback/PlaybackContext'
import { useRoom } from './features/rooms/useRoom'
import Topbar from './components/Topbar'
import Sidenav from './components/Sidenav'
import Home from './pages/Home'
import BottomNav from './components/BottomNav'
import { PageSkeleton } from './components/Skeleton'
import AuthModal from './components/AuthModal'
import { playNow, replaceQueue, playNext } from './utils/queue'
import { TopbarProvider } from './components/TopBarContext'
import PersistentPlayer from './components/PersistentPlayer'
import QueueFly from './components/QueueFly'
import { useAccount } from './features/account/AccountContext'
import ErrorBoundary from './components/ErrorBoundary'
import { recordPlay } from './utils/taste'
import { installAppHistory, routeFromHistory, pushAppRoute, replaceAppRoute } from './utils/appHistory'
function lazyRoute(importer) {
  return lazy(async () => {
    let lastError
    for (let attempt = 0; attempt < 3; attempt++) {
      try { return await importer() }
      catch (error) {
        lastError = error
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)))
      }
    }
    throw lastError
  })
}

const JoinRoom = lazyRoute(() => import('./components/JoinRoom'))
const MusicRoom = lazyRoute(() => import('./components/MusicRoom'))
const Playlists = lazyRoute(() => import('./pages/Playlists'))
const RecentRooms = lazyRoute(() => import('./pages/RecentRooms'))
const Settings = lazyRoute(() => import('./pages/Settings'))

// ── Inner shell (needs AccountContext) ────────────────────────────────────────
function AmbientBackdrop({ track }) {
  const art = track?.thumbnail || (track?.id ? `https://i.ytimg.com/vi/${track.id}/hqdefault.jpg` : '')
  const [layers, setLayers] = useState({ current: art, previous: '' })
  const [changing, setChanging] = useState(false)

  useEffect(() => {
    let timer
    const frame = requestAnimationFrame(() => {
      setLayers((current) => current.current === art ? current : { current: art, previous: current.current })
      setChanging(true)
      timer = setTimeout(() => {
        setChanging(false)
        setLayers((current) => ({ ...current, previous: '' }))
      }, 600)
    })
    return () => { cancelAnimationFrame(frame); clearTimeout(timer) }
  }, [art])

  return <div className="ambient-backdrop" aria-hidden="true">
    <span className="ambient-blob ambient-blob-one" />
    <span className="ambient-blob ambient-blob-two" />
    <span className="ambient-blob ambient-blob-three" />
    <span className="ambient-blob ambient-blob-four" />
    {layers.previous && <img className="ambient-art ambient-art-leaving" src={layers.previous} alt="" />}
    {layers.current && <img className={`ambient-art${changing ? ' ambient-art-entering' : ' ambient-art-current'}`} src={layers.current} alt="" />}
  </div>
}

function Shell() {
  const { user, loadingAccount } = useAccount()
  const {
    state: localPlaybackState,
    updatePlayback: updateLocalPlayback,
    playTrack: playLocalTrack,
    addToQueue: addLocalTrack,
    playTracks: playLocalTracks,
    
    startVideo,
  } = usePlayback()
  const initialRoute = useMemo(() => routeFromHistory(window.history.state, window.location.search), [])
  const [view, setView] = useState(initialRoute.view)
  const [roomCode, setRoomCode] = useState(initialRoute.roomCode)
  const [settingsSection, setSettingsSection] = useState(initialRoute.settingsSection) // null | 'friends' | 'quota'
  const [queueFly, setQueueFly] = useState(null)
  const queueFlyCounter = useRef(0)
  const similarRequest = useRef(0) // invalidates an older "similar songs" fetch if you play something else
  const { room, updateRoom, connection, members, serverNow } = useRoom(roomCode)
  const roomQueue = room.queue
  const roomCurrent = room.current
  const roomPlaying = room.playing

  const transferRoomQueue = useCallback(() => {
    if (!roomQueue.length) return
    const queue = [...roomQueue]
    for (const track of localPlaybackState.queue) {
      if (!queue.some((item) => item.id === track.id)) queue.push(track)
    }
    const currentTrackId = roomQueue[roomCurrent]?.id
    updateLocalPlayback({
      queue,
      current: Math.max(0, queue.findIndex((item) => item.id === currentTrackId)),
      playing: roomPlaying,
    })
  }, [updateLocalPlayback, localPlaybackState.queue, roomQueue, roomCurrent, roomPlaying])

  const commitRoute = useCallback((route, url) => {
    const savedRoute = pushAppRoute(window, route, url)
    setView(savedRoute.view)
    setRoomCode(savedRoute.roomCode)
    setSettingsSection(savedRoute.settingsSection)
    return savedRoute
  }, [])

  const navigate = useCallback((id) => {
    if (id === view && (id !== 'settings' || !settingsSection)) return
    commitRoute({ view: id, roomCode, settingsSection: null })
  }, [view, settingsSection, roomCode, commitRoute])

  const changeSettingsSection = useCallback((section) => {
    if (!section && settingsSection) {
      const currentRoute = routeFromHistory(window.history.state, window.location.search)
      if (currentRoute.returnTo?.view === 'settings') {
        window.history.back()
        return
      }
    }
    commitRoute({ view: 'settings', roomCode, settingsSection: section })
  }, [settingsSection, roomCode, commitRoute])

  const openFriends = useCallback(() => {
    commitRoute({ view: 'settings', roomCode, settingsSection: 'friends' })
  }, [roomCode, commitRoute])

  const joinRoom = useCallback((code) => {
    const normalizedCode = String(code || '').trim().toUpperCase()
    const url = new URL(window.location.href)
    if (normalizedCode) url.searchParams.set('room', normalizedCode)
    commitRoute({ view: 'create', roomCode: normalizedCode, settingsSection: null }, url.href)
  }, [commitRoute])

  const popRouteRef = useRef(null)
  useEffect(() => {
    popRouteRef.current = (route) => {
      if (roomCode && route.roomCode !== roomCode) transferRoomQueue()
      setView(route.view)
      setRoomCode(route.roomCode)
      setSettingsSection(route.settingsSection)
    }
  }, [roomCode, transferRoomQueue])

  useEffect(() => {
    const historyListener = installAppHistory(window, (route) => popRouteRef.current?.(route))
    return historyListener.cleanup
  }, [])


  // Clicking a system notification: join the invited room, or open Friends.
  useEffect(() => {
    const open = (detail) => {
      if (detail?.roomCode) joinRoom(detail.roomCode)
      else openFriends()
    }
    const onWindow = (event) => open(event.detail)
    const onWorker = (event) => { if (event.data?.type === 'jamroom:notification') open(event.data.data) }
    window.addEventListener('jamroom:notification', onWindow)
    navigator.serviceWorker?.addEventListener('message', onWorker)
    return () => {
      window.removeEventListener('jamroom:notification', onWindow)
      navigator.serviceWorker?.removeEventListener('message', onWorker)
    }
  }, [joinRoom, openFriends])


  const leaveRoom = useCallback(() => {
    const currentRoute = routeFromHistory(window.history.state, window.location.search)
    if (currentRoute.returnTo) {
      window.history.back()
      return
    }

    transferRoomQueue()
    const url = new URL(window.location.href)
    url.searchParams.delete('room')
    const route = replaceAppRoute(window, { view: 'home', roomCode: '', settingsSection: null }, url.href)
    setView(route.view)
    setRoomCode(route.roomCode)
    setSettingsSection(route.settingsSection)
  }, [transferRoomQueue])

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [view, settingsSection, roomCode])

  useEffect(() => {
    if (loadingAccount || user || !['playlists', 'settings'].includes(view)) return
    setSettingsSection(null)
    setView('home')
  }, [loadingAccount, user, view])

  const roomPlaybackActive = Boolean(roomCode && roomQueue.length)
  const playbackState = roomPlaybackActive ? room : localPlaybackState

    // A song counts toward "For you" after 15 seconds of playing, so skipped songs don't.
  const currentTrack = playbackState.queue[playbackState.current] || null
  const currentTrackId = currentTrack?.id
  const isPlaying = playbackState.playing
  const trackRef = useRef(null)
  useEffect(() => { trackRef.current = currentTrack })
  useEffect(() => {
    if (!currentTrackId || !isPlaying) return undefined
    const timer = setTimeout(() => recordPlay(trackRef.current), 15000)
    return () => clearTimeout(timer)
  }, [currentTrackId, isPlaying])
  
  // The player only follows the room's clock while a room is driving playback.
  const sync = useMemo(() => roomPlaybackActive ? { now: serverNow } : null, [roomPlaybackActive, serverNow])

  // options.position = the real playhead (seconds) for pause / resume / seek; ignored for local playback.
  const updateActivePlayback = useCallback((update, options) => {
    if (roomPlaybackActive) updateRoom(update, options)
    else updateLocalPlayback(update)
  }, [roomPlaybackActive, updateRoom, updateLocalPlayback])

  const animateQueueAdd = useCallback((track, trigger) => {
    if (!trigger?.getBoundingClientRect) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const source = trigger.getBoundingClientRect()
    const start = { x: source.left + source.width / 2, y: source.top + source.height / 2 }
    requestAnimationFrame(() => {
      const queueButton = document.querySelector('[data-player-queue-trigger]')
      const playerDock = document.querySelector('.persistent-player:not(.is-empty)')
      const target = queueButton?.getBoundingClientRect() || playerDock?.getBoundingClientRect()
      if (!target) return
      const key = ++queueFlyCounter.current
      setQueueFly({ key, track, start, end: { x: target.left + target.width / 2, y: target.top + target.height / 2 } })
    })
  }, [])

  const completeQueueFly = useCallback((key) => {
    setQueueFly((current) => current?.key === key ? null : current)
  }, [])
 
  const playTrack = useCallback((track) => {
     similarRequest.current++
    if (!track?.id) return
    if (!roomCode) { playLocalTrack(track); return }
    updateRoom((state) => playNow(state, [track]))
    startVideo(track.id)
  }, [roomCode, updateRoom, playLocalTrack, startVideo])



  const queueTracks = useCallback((tracks) => {
    const list = (Array.isArray(tracks) ? tracks : []).filter((track) => track?.id)
    if (!list.length) return
    if (!roomCode) { list.forEach((track) => addLocalTrack(track)); return }
    updateRoom((state) => {
      const queue = [...state.queue]
      for (const track of list) {
        if (!queue.some((item) => item.id === track.id)) queue.push(track)
      }
      return { ...state, queue, current: state.queue.length ? state.current : 0 }
    })
  }, [roomCode, updateRoom, addLocalTrack])

  const playNextTrack = useCallback((track) => {
    if (!track?.id) return
    if (!roomCode) { updateLocalPlayback((state) => playNext(state, track)); return }
    updateRoom((state) => playNext(state, track))
  }, [roomCode, updateRoom, updateLocalPlayback])

  const queueTrack = useCallback((track, trigger) => {
    if (!track?.id) return
    animateQueueAdd(track, trigger)
    if (!roomCode) {
      addLocalTrack(track)
      return
    }
    updateRoom((state) => state.queue.some((item) => item.id === track.id)
      ? state
      : { ...state, queue: [...state.queue, track], current: state.queue.length ? state.current : 0 })
  }, [roomCode, updateRoom, addLocalTrack, animateQueueAdd])

  const playTracks = useCallback((tracks, index = 0) => {
    similarRequest.current++
    if (!roomCode) { playLocalTracks(tracks, index); return }
    if (!tracks[index]?.id) return
    updateRoom((state) => replaceQueue(state, tracks, index))
    startVideo(tracks[index].id)
  }, [roomCode, updateRoom, playLocalTracks, startVideo])


// Plays this song on its own (the old queue/playlist is replaced), then adds up to 35 similar songs after it.
const playWithSimilar = useCallback(async (track) => {
  if (!track?.id) return
  playTracks([track], 0)
  const request = ++similarRequest.current
  try {
    const similar = await getSimilarTracks(track, undefined, { ignoreHistory: true })
    if (request !== similarRequest.current) return // you already played something else
    queueTracks(similar.slice(0, 35))
  } catch { /* the song is already playing; recommendations are a bonus */ }
}, [playTracks, queueTracks])

// When the last queued song finishes, silently fetch 25 more similar songs and queue them.
// ignoreHistory: true so the taste filter never blocks the refill — we always get a full 25.
const handleQueueEnd = useCallback(async (seed) => {
  if (!seed?.id) return
  try {
    const similar = await getSimilarTracks(seed, undefined, { limit: 25, ignoreHistory: true })
    if (similar.length) queueTracks(similar)
  } catch { /* bonus feature — ignore failures */ }
}, [queueTracks])

const homePage = <Home user={user} currentTrack={currentTrack} isPlaying={isPlaying} onOpenJamRoom={() => navigate('create')} onQueueTrack={queueTrack} onPlaySong={playWithSimilar} />

const renderContent = () => {
  if (roomCode && view === 'create') {
    return <MusicRoom roomCode={roomCode} room={room} updateRoom={updateRoom} connection={connection} members={members} onLeave={leaveRoom} onPlayTrack={playTrack} onPlaySong={playWithSimilar} onQueueTrack={queueTrack} onPlayTracks={playTracks} onQueueTracks={queueTracks} onPlayNext={playNextTrack} />
  }

  switch (view) {
    case 'create': return <JoinRoom onJoin={joinRoom} />
    case 'playlists': return user ? <Playlists currentTrack={currentTrack} onBrowse={() => navigate('home')} onPlayTracks={playTracks} onQueueTrack={queueTrack} /> : homePage
    case 'recent': return <RecentRooms onJoin={joinRoom} />
    case 'settings': return user ? <Settings roomCode={roomCode} section={settingsSection} onSectionChange={changeSettingsSection} /> : homePage
    default: return homePage
  }
}

  return (
    <>
    <AmbientBackdrop track={currentTrack} />
    <div className={`app-shell${playbackState.queue.length ? ' has-player' : ''}`}>
      <Sidenav view={view} onNavigate={navigate} />

      <div className="app-content">
        <Topbar onPlaySong={playWithSimilar} onQueueTrack={queueTrack} />
        
        <ErrorBoundary label="The player">
          <PersistentPlayer
            playback={playbackState}

            onPlaybackChange={updateActivePlayback}
            onNavigate={navigate}
            onPlayTrack={playTrack}
            onQueueTrack={queueTrack}
            sync={sync}
            onQueueEnd={handleQueueEnd}
            onPlaySong={playWithSimilar}
            onPlayNext={playNextTrack} />
        </ErrorBoundary>

        <QueueFly motion={queueFly} onComplete={completeQueueFly} />
        <div className="app-body">
          <ErrorBoundary label="This page" resetKey={`${view}:${roomCode || 'local'}`}>
            <div className="route-stage" key={`${view}:${roomCode || 'local'}`}>
              <Suspense fallback={<PageSkeleton view={view} roomCode={roomCode} settingsSection={settingsSection} />}>
                {loadingAccount
                  ? <PageSkeleton view={view} roomCode={roomCode} settingsSection={settingsSection} />
                  : renderContent()}
              </Suspense>
            </div>
          </ErrorBoundary>
        </div>
        <BottomNav view={view} onNavigate={navigate} />
      </div>

      <InviteToasts onJoin={joinRoom} onOpenFriends={openFriends} />
      <AuthModal />
    </div>
    </>
  )
}

export default function App() {
  return <AccountProvider><FriendsProvider><PlaybackProvider><TopbarProvider><Shell /></TopbarProvider></PlaybackProvider></FriendsProvider></AccountProvider>
}
