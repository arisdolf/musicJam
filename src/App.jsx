import { useState, useCallback, useMemo, useRef, useEffect, useLayoutEffect, lazy, Suspense } from 'react'
import { AccountProvider } from './features/account/AccountContext'
import { PlaybackProvider, usePlayback } from './features/playback/PlaybackContext'
import { useRoom } from './features/rooms/useRoom'
import Topbar from './components/Topbar'
import Sidenav from './components/Sidenav'
import BottomNav from './components/BottomNav'
import { PageSkeleton } from './components/Skeleton'
import AuthModal from './components/AuthModal'
import { playNow, replaceQueue, playNext } from './utils/queue'
import { TopbarProvider } from './components/TopBarContext'
import PersistentPlayer from './components/PersistentPlayer'
import QueueFly from './components/QueueFly'
import { useAccount } from './features/account/AccountContext'
import ErrorBoundary from './components/ErrorBoundary'
import { installAppHistory, routeFromHistory, pushAppRoute, replaceAppRoute } from './utils/appHistory'
import { normalizeRoomCode } from './utils/roomCode'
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
const Settings = lazyRoute(() => import('./pages/Settings'))

// ── Inner shell (needs AccountContext) ────────────────────────────────────────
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
  const [queueFly, setQueueFly] = useState(null)
  const queueFlyCounter = useRef(0)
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
    return savedRoute
  }, [])

  const navigate = useCallback((id) => {
    const targetView = id === 'home' && roomCode ? 'create' : id
    if (targetView === view) return
    commitRoute({ view: targetView, roomCode, settingsSection: null })
  }, [view, roomCode, commitRoute])

  const joinRoom = useCallback((code) => {
    const normalizedCode = normalizeRoomCode(code)
    if (!normalizedCode) return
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
    }
  }, [roomCode, transferRoomQueue])

  useEffect(() => {
    const historyListener = installAppHistory(window, (route) => popRouteRef.current?.(route))
    return historyListener.cleanup
  }, [])


  const leaveRoom = useCallback(() => {
    const currentRoute = routeFromHistory(window.history.state, window.location.search)
    if (currentRoute.returnTo && !currentRoute.returnTo.roomCode) {
      window.history.back()
      return
    }

    transferRoomQueue()
    const url = new URL(window.location.href)
    url.searchParams.delete('room')
    const route = replaceAppRoute(window, { view: 'home', roomCode: '' }, url.href)
    setView(route.view)
    setRoomCode(route.roomCode)
  }, [transferRoomQueue])

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [view, roomCode])

  useEffect(() => {
    if (loadingAccount || user || view !== 'settings') return
    setView('home')
  }, [loadingAccount, user, view])

  const roomPlaybackActive = Boolean(roomCode && roomQueue.length)
  const playbackState = roomPlaybackActive ? room : localPlaybackState

  const currentTrack = playbackState.queue[playbackState.current] || null
  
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
    if (!roomCode) { playLocalTracks(tracks, index); return }
    if (!tracks[index]?.id) return
    updateRoom((state) => replaceQueue(state, tracks, index))
    startVideo(tracks[index].id)
  }, [roomCode, updateRoom, playLocalTracks, startVideo])


const homePage = <JoinRoom onJoin={joinRoom} onNavigate={navigate} />

const renderContent = () => {
  if (roomCode && view === 'create') {
    return <MusicRoom roomCode={roomCode} room={room} updateRoom={updateRoom} connection={connection} members={members} onLeave={leaveRoom} onPlayTrack={playTrack} onQueueTrack={queueTrack} onPlayTracks={playTracks} onQueueTracks={queueTracks} onPlayNext={playNextTrack} />
  }

  switch (view) {
    case 'create': return homePage
    case 'playlists': return <Playlists currentTrack={currentTrack} onBrowse={() => navigate('home')} onPlayTracks={playTracks} onQueueTrack={queueTrack} />
    case 'settings': return user ? <Settings /> : homePage
    default: return homePage
  }
}

  return (
    <div className={`app-shell${playbackState.queue.length ? ' has-player' : ''}`}>
      <Sidenav view={view} onNavigate={navigate} />

      <div className="app-content">
        <Topbar />
        
        <ErrorBoundary label="The player">
          <PersistentPlayer
            playback={playbackState}

            onPlaybackChange={updateActivePlayback}
            onNavigate={navigate}
            sync={sync} />
        </ErrorBoundary>

        <QueueFly motion={queueFly} onComplete={completeQueueFly} />
        <div className="app-body">
          <ErrorBoundary label="This page" resetKey={`${view}:${roomCode || 'local'}`}>
            <div className="route-stage" key={`${view}:${roomCode || 'local'}`}>
              <Suspense fallback={<PageSkeleton view={view} roomCode={roomCode} />}>
                {loadingAccount
                  ? <PageSkeleton view={view} roomCode={roomCode} />
                  : renderContent()}
              </Suspense>
            </div>
          </ErrorBoundary>
        </div>
        <BottomNav view={view} onNavigate={navigate} />
      </div>

      <AuthModal />
    </div>
  )
}

export default function App() {
  return <AccountProvider><PlaybackProvider><TopbarProvider><Shell /></TopbarProvider></PlaybackProvider></AccountProvider>
}
