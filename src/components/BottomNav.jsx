import { Headphones, ListMusic, Settings } from 'lucide-react'
import { useAccount } from '../features/account/AccountContext'

const NAV = [
  { id: 'home', label: 'Connect', icon: Headphones },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
  { id: 'settings', label: 'Account', icon: Settings },
]

export default function BottomNav({ view, onNavigate }) {
  const { user, openAuth } = useAccount()
  return <nav className="bottom-nav" aria-label="Mobile navigation">
    {NAV.map(({ id, label, icon: Icon }) => {
      const active = id === 'home' ? ['home', 'create', 'recent'].includes(view) : view === id
      return <button key={id} className={`bottom-nav-item${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}
        onClick={() => id === 'settings' && !user ? openAuth('login') : onNavigate(id)}>
        <Icon size={21} /><span>{label}</span>
      </button>
    })}
  </nav>
}
