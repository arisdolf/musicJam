export function Skeleton({ className = '', style }) {
  return <span className={`skeleton ${className}`} style={style} aria-hidden="true" />
}

export function TrackSkeletonList({ count = 5, className = '', announce = true, actions = 1 }) {
  return <div className={`skeleton-track-list${actions > 1 ? ` actions-${actions}` : ''} ${className}`} role={announce ? 'status' : undefined} aria-label={announce ? 'Loading songs' : undefined} aria-hidden={announce ? undefined : true}>
    {announce && <span className="sr-only">Loading songs…</span>}
    {Array.from({ length: count }, (_, index) => <div className="skeleton-track" key={index}>
      <Skeleton className="skeleton-cover" />
      <span className="skeleton-track-copy"><Skeleton className="skeleton-title" /><Skeleton className="skeleton-subtitle" /></span>
      <span className="skeleton-actions">{Array.from({ length: actions }, (_, action) => <Skeleton className="skeleton-action" key={action} />)}</span>
    </div>)}
  </div>
}

export function PlaylistListSkeleton({ count = 3, className = '', announce = true }) {
  return <div className={`playlist-list-skeleton ${className}`} role={announce ? 'status' : undefined} aria-label={announce ? 'Loading playlists' : undefined} aria-hidden={announce ? undefined : true}>
    {announce && <span className="sr-only">Loading playlists…</span>}
    {Array.from({ length: count }, (_, index) => <div className="playlist-row-skeleton" key={index}>
      <span><Skeleton className="playlist-skeleton-name" /><Skeleton className="playlist-skeleton-count" /></span>
      <Skeleton className="playlist-skeleton-check" />
    </div>)}
  </div>
}

function PageHeadingSkeleton() {
  return <>
    <Skeleton className="page-skeleton-title" />
    <Skeleton className="page-skeleton-description" />
  </>
}

function PlaylistPageSkeleton() {
  return <>
    <PageHeadingSkeleton />
    <div className="skeleton-page-actions"><Skeleton /><Skeleton /></div>
    <div className="playlist-cards-skeleton">
      {Array.from({ length: 4 }, (_, index) => <div key={index} className="playlist-card-skeleton">
        <Skeleton className="playlist-card-cover-skeleton" />
        <Skeleton className="playlist-card-title-skeleton" />
        <Skeleton className="playlist-card-count-skeleton" />
      </div>)}
    </div>
  </>
}

function SettingsPageSkeleton() {
  return <>
    <PageHeadingSkeleton />
    {[0, 1, 2].map((index) => <div key={index} className="settings-card-skeleton">
      <Skeleton className="settings-card-heading-skeleton" />
      <Skeleton className="settings-card-copy-skeleton" />
      <Skeleton className="settings-card-row-skeleton" />
    </div>)}
  </>
}

function RoomPageSkeleton({ joined }) {
  return <>
    {joined ? <>
      <div className="room-actions-skeleton"><Skeleton /><Skeleton /></div>
      <Skeleton className="room-status-skeleton" />
      <Skeleton className="room-search-skeleton" />
      <TrackSkeletonList count={3} announce={false} actions={4} />
      <Skeleton className="room-section-heading-skeleton" />
      <PlaylistListSkeleton count={2} announce={false} />
    </> : <>
      <PageHeadingSkeleton />
      <Skeleton className="room-search-skeleton" />
      <Skeleton className="room-submit-skeleton" />
    </>}
  </>
}

export function PageSkeleton({ view, roomCode }) {
  let content
  if (view === 'playlists') content = <PlaylistPageSkeleton />
  else if (view === 'settings') content = <SettingsPageSkeleton />
  else if (view === 'create') content = <RoomPageSkeleton joined={Boolean(roomCode)} />
  else if (view === 'home' || view === 'recent') content = <><PageHeadingSkeleton /><Skeleton className="connect-panel-skeleton" /></>
  else content = <PageHeadingSkeleton />

  return <div className={`page page-skeleton page-skeleton-${view || 'default'}`} role="status" aria-label="Loading page">
    <span className="sr-only">Loading page…</span>
    {content}
  </div>
}

export function LyricsSkeleton() {
  return <div className="lyrics-skeleton" role="status" aria-label="Loading lyrics">
    <span className="sr-only">Loading lyrics…</span>
    <Skeleton className="lyrics-line short" />
    <Skeleton className="lyrics-line current" />
    <Skeleton className="lyrics-line medium" />
  </div>
}

export function Spinner({ size = 18, thickness = 2, label, className = '' }) {
  return <span
    className={`spinner ${className}`}
    style={{ '--size': `${size}px`, '--thick': `${thickness}px` }}
    role={label ? 'status' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
  />
}
