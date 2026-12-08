// src/pages/Settings.jsx
import { useRef, useState } from 'react'
import { useAccount } from '../features/account/AccountContext'
import { User, Lock, LogOut, Trash2, Check, Monitor } from 'lucide-react'
import { getTheme, applyTheme } from '../utils/theme'
import { useTopbar } from '../components/TopBarContext'
const THEMES = [
  { id: 'light', label: 'Light', description: 'Bright, crisp surfaces.' },
  { id: 'dark', label: 'Dark', description: 'A softer low-light palette.' },
  { id: 'system', label: 'System', description: 'Follows your device setting.' },
]
export default function Settings() {
  const [theme, setTheme] = useState(getTheme)
  const themeOptionRefs = useRef([])
  const chooseTheme = (mode) => { setTheme(mode); applyTheme(mode) }
  const moveTheme = (event, index) => {
    const offset = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0
    if (!offset) return
    event.preventDefault()
    const next = (index + offset + THEMES.length) % THEMES.length
    chooseTheme(THEMES[next].id)
    themeOptionRefs.current[next]?.focus()
  }
  const { user, logOut, updateName, changePassword, deleteAccount } = useAccount()
  useTopbar('Account')
  const [name, setName]           = useState(user?.name || '')
  const [nameSaved, setNameSaved] = useState(false)
  const [nameErr, setNameErr]     = useState('')

  const [currPw, setCurrPw]   = useState('')
  const [newPw, setNewPw]     = useState('')
  const [pwSaved, setPwSaved] = useState(false)
  const [pwErr, setPwErr]     = useState('')

  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [deletePassword, setDeletePassword] = useState('')
  const [delErr, setDelErr]               = useState('')
  const [busy, setBusy]                   = useState(false)

 const saveName = async (e) => {
  e.preventDefault()
  const cleanName = name.trim()
  if (!cleanName) return
  setBusy(true); setNameErr('')
  try {
    await updateName(cleanName)
    setNameSaved(true); setTimeout(() => setNameSaved(false), 2000)
  } catch (err) { setNameErr(err.message) }
  finally { setBusy(false) }
}

  const savePassword = async (e) => {
  e.preventDefault()
  if (newPw.length < 6) { setPwErr('Password must be at least 6 characters.'); return }
  setBusy(true); setPwErr('')
  try {
    await changePassword(currPw, newPw)
    setCurrPw(''); setNewPw('')
    setPwSaved(true); setTimeout(() => setPwSaved(false), 2000)
  } catch (err) {
    setPwErr(err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password'
      ? 'Current password is incorrect.' : err.message)
  } finally { setBusy(false) }
}

  const handleDelete = async () => {
  if (deleteConfirm !== 'DELETE') { setDelErr('Type DELETE to confirm.'); return }
  setBusy(true); setDelErr('')
  try { await deleteAccount(deletePassword) }
  catch (err) { setDelErr(err.message); setBusy(false) }
}
  return (
    <main className="settings-page">
      <h1>Account</h1>

      <section className="settings-card">
  <div className="settings-card-header"><Monitor size={18} /><h2>Appearance</h2></div>
  <p className="settings-desc" id="appearance-description">Choose how Melojam looks. System follows your device.</p>
  <div className="theme-options" role="radiogroup" aria-label="Appearance" aria-describedby="appearance-description">
    {THEMES.map(({ id, label, description }, index) => (
      <button key={id} ref={(element) => { themeOptionRefs.current[index] = element }} type="button" role="radio"
        aria-label={label} aria-checked={theme === id} aria-describedby={`theme-${id}-description`} tabIndex={theme === id ? 0 : -1}
        className={`theme-option${theme === id ? ' active' : ''}`} onClick={() => chooseTheme(id)}
        onKeyDown={(event) => moveTheme(event, index)}>
        <span className={`theme-option-swatch ${id}`} aria-hidden="true" />
        <span className="theme-option-copy">
          <span className="theme-option-name">{label}</span>
          <span className="theme-option-description" id={`theme-${id}-description`}>{description}</span>
        </span>
        <span className="theme-option-check" aria-hidden="true"><Check size={14} /></span>
      </button>
    ))}
  </div>
</section>

      {/* ── Profile ── */}
      <section className="settings-card">
        <div className="settings-card-header"><User size={18} /><h2>Profile</h2></div>
        <form onSubmit={saveName}>
          <label className="field">Display name
            <input value={name} onChange={e => setName(e.target.value)} autoComplete="name" maxLength={60} />
          </label>
          <label className="field">Email
            <input value={user?.email || ''} readOnly className="readonly" />
          </label>
          {nameErr && <div className="form-error">{nameErr}</div>}
          <button className="btn btn-primary" type="submit" disabled={busy || !name.trim()}>
            {nameSaved ? <><Check size={15} /> Saved</> : 'Save changes'}
          </button>
        </form>
      </section>

      {/* ── Change password ── */}
      <section className="settings-card">
        <div className="settings-card-header"><Lock size={18} /><h2>Change password</h2></div>
        <form onSubmit={savePassword}>
          <label className="field">Current password
            <input type="password" value={currPw} onChange={e => setCurrPw(e.target.value)} autoComplete="current-password" />
          </label>
          <label className="field">New password
            <input type="password" value={newPw} onChange={e => setNewPw(e.target.value)} autoComplete="new-password" />
          </label>
          {pwErr && <div className="form-error">{pwErr}</div>}
          <button className="btn btn-primary" type="submit" disabled={busy || !currPw || !newPw}>
            {pwSaved ? <><Check size={15} /> Saved</> : 'Update password'}
          </button>
        </form>
      </section>

      {/* ── Sign out ── */}
      <section className="settings-card">
        <div className="settings-card-header"><LogOut size={18} /><h2>Session</h2></div>
        <p className="settings-desc">You are signed in as <strong>{user?.email}</strong>.</p>
        <button className="btn" onClick={logOut}>Sign out</button>
      </section>

      {/* ── Danger zone ── */}
      <section className="settings-card danger-card">
        <div className="settings-card-header"><Trash2 size={18} /><h2>Delete account</h2></div>
        <p className="settings-desc">This permanently deletes your account and all playlists. This cannot be undone.</p>
        {user?.hasPassword
          ? <label className="field">Current password
            <input type="password" value={deletePassword} onChange={e => setDeletePassword(e.target.value)} autoComplete="current-password" />
          </label>
          : <p className="settings-desc">{user?.hasGoogle ? 'You will confirm with Google before your account is deleted.' : 'Sign in again before confirming account deletion.'}</p>}
        <label className="field">Type <strong>DELETE</strong> to confirm
          <input value={deleteConfirm} onChange={e => setDeleteConfirm(e.target.value)} placeholder="DELETE" />
        </label>
        {delErr && <div className="form-error">{delErr}</div>}
        <button className="btn btn-danger" onClick={handleDelete} disabled={busy || deleteConfirm !== 'DELETE'}>
          Delete my account
        </button>
      </section>
    </main>
    
  )
  
}
