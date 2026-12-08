import { useAccount } from '../features/account/AccountContext'
import { Music2, Headphones, ListMusic, Settings } from 'lucide-react'

const NAV = [
  { id: 'home', label: 'Connect', icon: Headphones },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
  { id: 'settings', label: 'Account', icon: Settings },
]

export default function Sidenav({ view, onNavigate }) {
  const { user, openAuth } = useAccount()

  return <nav className="sidenav" aria-label="Main navigation">
    <div className="sidenav-logo">
      <span className="logo-mark"><Music2 size={16} strokeWidth={2.4} /></span>
      <span className="sidenav-logo-text">melojam</span>
    </div>

    <ul className="sidenav-nav">
      {NAV.map(({ id, label, icon: Icon }) => {
        const active = id === 'home' ? ['home', 'create', 'recent'].includes(view) : view === id
        return <li key={id}>
          <button className={`sidenav-item${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}
            onClick={() => id === 'settings' && !user ? openAuth('login') : onNavigate(id)}>
            <Icon size={19} /><span>{label}</span>
          </button>
        </li>
      })}
    </ul>

    <p className="sidenav-note">A room link is all you need to start listening together.</p>
    {user && <div className="sidenav-footer">
      <div className="sidenav-user">
        <div className="sidenav-avatar">{user.name?.charAt(0).toUpperCase() || user.email?.charAt(0).toUpperCase()}</div>
        <div className="sidenav-user-info"><strong>{user.name || 'Your account'}</strong><small>{user.email}</small></div>
      </div>
    </div>}
  </nav>
}
