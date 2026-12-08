import { ArrowLeft } from 'lucide-react'
import { useAccount } from '../features/account/AccountContext'
import { useTopbarValue } from './TopBarContext'

export default function Topbar() {
  const { user, openAuth } = useAccount()
  const { title, onBack } = useTopbarValue()
  return <header className={`topbar${onBack ? ' topbar-has-back' : ''}`}>
    <div className="topbar-side">
      {onBack && <button className="icon-btn topbar-back" onClick={onBack} aria-label="Back"><ArrowLeft size={20} /></button>}
      <span className="topbar-title">{title || 'Your listening space'}</span>
    </div>
    <div className="topbar-side topbar-side-end">
      {!user && <div className="topbar-auth">
        <button className="btn btn-text btn-small" onClick={() => openAuth('login')}>Sign in</button>
      </div>}
    </div>
  </header>
}
