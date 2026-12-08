import { useState } from 'react'
import { ArrowRight, Headphones, Link2, Music2, Plus } from 'lucide-react'
import { useAccount } from '../features/account/AccountContext'
import { parseRoomCodeInput } from '../utils/roomCode'

export default function JoinRoom({ onJoin, onNavigate }) {
  const { user, openAuth } = useAccount()
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')

  const submit = (event) => {
    event.preventDefault()
    const value = parseRoomCodeInput(code, window.location.origin)
    if (!value) {
      setMessage('Enter a room code with 4 to 8 letters or numbers.')
      return
    }
    onJoin(value)
  }

  return <main className="page connect-page">
    <header className="connect-intro">
      <span className="connect-mark" aria-hidden="true"><i /><i /><i /><i /><i /></span>
      <h1>Your next listen starts here.</h1>
      <p>Create a room to share your queue, or enter the code she sent you.</p>
    </header>

    <section className="connect-panel" aria-labelledby="connect-title">
      <div className="connect-copy">
        <div className="connect-title-row"><Headphones size={20} /><h2 id="connect-title">Start listening together</h2></div>
        <p>One room keeps your music and queue in sync.</p>
        <button className="btn btn-primary btn-large" onClick={() => onJoin(Math.random().toString(36).slice(2, 8).toUpperCase())}>
          <Plus size={17} /> Create a room
        </button>
        <div className="divider"><span>or join her room</span></div>
        <form onSubmit={submit} className="connect-join-form">
          <input
            id="room-code"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Room code or link"
            aria-label="Room code or invite link"
            value={code}
            onChange={(event) => { setCode(event.target.value); setMessage('') }}
          />
          <button className="btn" type="submit" disabled={!code.trim()}><ArrowRight size={16} /> Join</button>
        </form>
        {message && <div className="form-error" role="alert">{message}</div>}
      </div>

      <div className="connect-signal" aria-hidden="true">
        <span className="connect-signal-ring"><span /></span>
        <span className="connect-signal-caption"><Link2 size={14} /> Your room. Your songs. In sync.</span>
      </div>
    </section>

    <section className="connect-library">
      <div className="connect-library-icon"><Music2 size={18} /></div>
      <div>
        <h2>{user ? 'Your playlists' : 'Save your playlists'}</h2>
        <p>{user ? 'Your saved music is ready inside a room.' : 'Sign in to keep your favorite songs.'}</p>
      </div>
      {user
        ? <button className="btn btn-small" onClick={() => onNavigate('playlists')}>Open playlists <ArrowRight size={15} /></button>
        : <button className="btn btn-small" onClick={() => openAuth('signup')}>Create account <ArrowRight size={15} /></button>}
    </section>
  </main>
}
