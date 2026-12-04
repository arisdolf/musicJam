// src/pages/Settings.jsx
import { useEffect, useRef, useState } from 'react'
import UsernameForm from '../components/UsernameForm'
import { useAccount } from '../features/account/AccountContext'
import { User, Lock, LogOut, Trash2, Check, Monitor, AtSign, Gauge, Users, Bell, ChevronRight } from 'lucide-react'
import Quota from './Quota'
import Friends from './Friends'
import { useFriends } from '../features/friends/FriendsContext'
import { getTheme, applyTheme, getSkin, applySkin } from '../utils/theme'
import ConfirmModal from '../components/ConfirmModal'
import { ensureNotificationPermission } from '../utils/notify'
import { useTopbar } from '../components/TopBarContext'
// ADJUST these to match the routes in your server's auth file.
const APPEARANCE_MODES = [
  { id: 'light', label: 'Light', description: 'Bright, crisp surfaces.' },
  { id: 'dark', label: 'Dark', description: 'A softer low-light palette.' },
  { id: 'system', label: 'System', description: 'Follows your device setting.' },
]
const SKINS = [
  { id: 'default', label: 'Default', description: 'The original Melojam look.' },
  { id: 'liquid-glass', label: 'Liquid Glass', description: 'Frosted surfaces in neutral tones.' },
]
export default function Settings({ roomCode, section, onSectionChange }) {
  const { pendingCount } = useFriends()
  const [theme, setTheme] = useState(getTheme)
  const [skin, setSkin] = useState(getSkin)
  const themeOptionRefs = useRef([])
  const skinOptionRefs = useRef([])
  const [systemTheme, setSystemTheme] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light')
  const [resetAppearanceOpen, setResetAppearanceOpen] = useState(false)
  const [notifPerm, setNotifPerm] = useState(() => 'Notification' in window ? Notification.permission : 'unsupported')
  const chooseTheme = (mode) => { setTheme(mode); applyTheme(mode) }
  const chooseSkin = (nextSkin) => { setSkin(nextSkin); applySkin(nextSkin) }
  const moveRadio = (event, index, options, choose, refs) => {
    const offset = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0
    if (!offset) return
    event.preventDefault()
    const next = (index + offset + options.length) % options.length
    choose(options[next].id)
    refs.current[next]?.focus()
  }
  const moveTheme = (event, index) => moveRadio(event, index, APPEARANCE_MODES, chooseTheme, themeOptionRefs)
  const moveSkin = (event, index) => moveRadio(event, index, SKINS, chooseSkin, skinOptionRefs)
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!query) return undefined
    const syncSystemTheme = () => setSystemTheme(query.matches ? 'dark' : 'light')
    if (query.addEventListener) {
      query.addEventListener('change', syncSystemTheme)
      return () => query.removeEventListener('change', syncSystemTheme)
    }
    query.addListener?.(syncSystemTheme)
    return () => query.removeListener?.(syncSystemTheme)
  }, [])
  const resolvedTheme = theme === 'system' ? systemTheme : theme
  const resetAppearance = () => {
    applySkin('default')
    applyTheme('system')
    setSkin('default')
    setTheme('system')
    setResetAppearanceOpen(false)
  }
  const { user, logOut, updateName, changePassword, deleteAccount } = useAccount()
  useTopbar(section === 'friends' ? 'Friends' : section === 'quota' ? 'API Quota' : '', section ? () => onSectionChange(null) : null)
  const [name, setName]           = useState(user?.name || '')
  const [nameSaved, setNameSaved] = useState(false)
  const [nameErr, setNameErr]     = useState('')

  const [currPw, setCurrPw]   = useState('')
  const [newPw, setNewPw]     = useState('')
  const [pwSaved, setPwSaved] = useState(false)
  const [pwErr, setPwErr]     = useState('')

  const [deleteConfirm, setDeleteConfirm] = useState('')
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
  try { await deleteAccount(currPw) }   // see note below
  catch (err) { setDelErr(err.message); setBusy(false) }
}
  if (section === 'friends' || section === 'quota') {
    return <div className="settings-page settings-sub">
      {section === 'friends' ? <Friends roomCode={roomCode} /> : <Quota />}
    </div>
  }
  return (
    <main className="settings-page">
      <h1>Settings</h1>

      <section className="settings-card appearance-card">
        <div className="settings-card-header"><Monitor size={18} /><h2>Appearance</h2></div>
        <p className="settings-desc" id="appearance-description">Choose light, dark, or follow your device.</p>
        <div className="theme-options" role="radiogroup" aria-label="Appearance" aria-describedby="appearance-description">
          {APPEARANCE_MODES.map(({ id, label, description }, index) => (
            <button key={id} ref={(element) => { themeOptionRefs.current[index] = element }} type="button" role="radio"
              aria-label={label} aria-checked={theme === id} aria-describedby={`theme-${id}-description`} tabIndex={theme === id ? 0 : -1}
              className={`theme-option${theme === id ? ' active' : ''}`} onClick={() => chooseTheme(id)}
              onKeyDown={(event) => moveTheme(event, index)}>
              <ThemePreview skin={skin} mode={id === 'system' ? systemTheme : id} />
              <span className="theme-option-copy">
                <span className="theme-option-name">{label}</span>
                <span className="theme-option-description" id={`theme-${id}-description`}>{description}</span>
              </span>
              <span className="theme-option-check" aria-hidden="true"><Check size={14} /></span>
            </button>
          ))}
        </div>
      </section>

      <section className="settings-card skin-card">
        <div className="settings-card-header"><Monitor size={18} /><h2>Skin</h2></div>
        <p className="settings-desc settings-skin-description" id="skin-description">Changes how the app looks and feels. Appearance sets light or dark.</p>
        <div className="theme-options" role="radiogroup" aria-label="Skin" aria-describedby="skin-description">
          {SKINS.map(({ id, label, description }, index) => (
            <button key={id} ref={(element) => { skinOptionRefs.current[index] = element }} type="button" role="radio"
              aria-label={label} aria-checked={skin === id} aria-describedby={`skin-${id}-description`} tabIndex={skin === id ? 0 : -1}
              className={`theme-option${skin === id ? ' active' : ''}`} onClick={() => chooseSkin(id)}
              onKeyDown={(event) => moveSkin(event, index)}>
              <ThemePreview skin={id} mode={resolvedTheme} />
              <span className="theme-option-copy">
                <span className="theme-option-name">{label}</span>
                <span className="theme-option-description" id={`skin-${id}-description`}>{description}</span>
              </span>
              <span className="theme-option-check" aria-hidden="true"><Check size={14} /></span>
            </button>
          ))}
        </div>
        <button className="btn settings-reset-appearance" type="button" onClick={() => setResetAppearanceOpen(true)}>Reset to default</button>
      </section>

<section className="settings-card">
  <div className="settings-card-header"><Users size={18} /><h2>Social &amp; usage</h2></div>
  <button className="settings-row" onClick={() => onSectionChange('friends')}>
    <Users size={18} /><span>Friends</span>
    {pendingCount > 0 && <span className="nav-badge">{pendingCount}</span>}
    <ChevronRight size={17} />
  </button>
  <button className="settings-row" onClick={() => onSectionChange('quota')}>
    <Gauge size={18} /><span>API Quota</span><ChevronRight size={17} />
  </button>
</section>

<section className="settings-card">
  <div className="settings-card-header"><Bell size={18} /><h2>Notifications</h2></div>
  <p className="settings-desc">Get a phone notification when a friend invites you to a room.</p>
  {notifPerm === 'granted' && <div className="appearance-status"><Check size={14} /> On</div>}
  {notifPerm === 'denied' && <p className="settings-desc">Blocked. Allow notifications for this site in your browser settings.</p>}
  {notifPerm === 'unsupported' && <p className="settings-desc">This browser does not support notifications.</p>}
  {notifPerm === 'default' && <button className="btn btn-primary" onClick={async () => setNotifPerm(await ensureNotificationPermission())}>Turn on notifications</button>}
</section>

            <section className="settings-card">
        <div className="settings-card-header"><AtSign size={18} /><h2>Username</h2></div>
        <UsernameForm />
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
        <label className="field">Type <strong>DELETE</strong> to confirm
          <input value={deleteConfirm} onChange={e => setDeleteConfirm(e.target.value)} placeholder="DELETE" />
        </label>
        {delErr && <div className="form-error">{delErr}</div>}
        <button className="btn btn-danger" onClick={handleDelete} disabled={busy || deleteConfirm !== 'DELETE'}>
          Delete my account
        </button>
      </section>
      {resetAppearanceOpen && <ConfirmModal
        title="Reset appearance?"
        message="This resets the skin to Default and appearance to System."
        confirmLabel="Reset"
        danger={false}
        icon={Monitor}
        onCancel={() => setResetAppearanceOpen(false)}
        onConfirm={resetAppearance}
      />}
    </main>
    
  )
  
}

function ThemePreview({ skin, mode }) {
  const dark = mode === 'dark'
  const glass = skin === 'liquid-glass'
  const tokens = {
    '--bg-gradient': glass
      ? dark ? 'linear-gradient(135deg, #202024 0%, #2b2b31 52%, #1b1b20 100%)' : 'linear-gradient(135deg, #e8e8ec 0%, #f4f4f6 52%, #e2e2e7 100%)'
      : dark ? '#100d14' : '#f6f1ef',
    '--blob-1': glass ? dark ? '#55555e' : '#b7b7bf' : 'transparent',
    '--blob-2': glass ? dark ? '#3d3d45' : '#d2d2d8' : 'transparent',
    '--blob-3': glass ? dark ? '#676770' : '#a9a9b2' : 'transparent',
    '--art-blur-opacity': glass ? dark ? '.18' : '.2' : '0',
    '--glass-bg': glass
      ? dark ? 'linear-gradient(135deg, rgb(255 255 255 / 18%), rgb(255 255 255 / 6%))' : 'linear-gradient(135deg, rgb(255 255 255 / 26%), rgb(255 255 255 / 10%))'
      : dark ? '#151119' : '#fcf7f5',
    '--glass-bg-strong': glass ? dark ? 'rgb(255 255 255 / 15%)' : 'rgb(255 255 255 / 34%)' : dark ? '#1d1822' : '#fffdfc',
    '--glass-border': glass ? dark ? 'rgb(255 255 255 / 26%)' : 'rgb(255 255 255 / 58%)' : dark ? 'rgb(255 255 255 / 10%)' : '#e9d9dc',
    '--glass-highlight': glass ? dark ? 'rgb(255 255 255 / 42%)' : 'rgb(255 255 255 / 78%)' : dark ? 'rgb(255 255 255 / 7%)' : 'transparent',
    '--glass-shadow': glass ? dark ? '0 8px 32px rgb(0 0 0 / 38%)' : '0 8px 32px rgb(40 40 52 / 14%)' : dark ? '0 0 0 1px rgb(255 255 255 / 5%), 0 20px 48px rgb(0 0 0 / 44%)' : '0 16px 42px rgb(55 29 39 / 13%)',
    '--text-primary': glass ? dark ? '#f7f7f8' : '#292930' : dark ? '#f7f1f4' : '#26191f',
    '--text-secondary': glass ? dark ? 'rgb(247 247 248 / 78%)' : 'rgb(41 41 48 / 78%)' : dark ? '#c1b3bb' : '#6e5961',
    '--text-muted': glass ? dark ? 'rgb(247 247 248 / 56%)' : 'rgb(41 41 48 / 58%)' : dark ? '#c1b3bb' : '#6e5961',
    '--accent': glass ? dark ? '#ff8fbf' : '#873e55' : dark ? '#b72f49' : '#862840',
    '--accent-contrast': glass ? dark ? '#27172f' : '#fff' : '#fff',
    '--slider-track': glass ? dark ? 'rgb(255 255 255 / 20%)' : 'rgb(41 41 48 / 18%)' : dark ? 'rgb(255 255 255 / 20%)' : 'rgb(33 26 32 / 16%)',
    '--slider-fill': glass ? dark ? '#fff' : '#33333b' : dark ? '#fff' : '#211a20',
    '--overlay-dim': glass ? dark ? 'rgb(0 0 0 / 40%)' : 'rgb(22 22 28 / 28%)' : dark ? 'rgb(0 0 0 / 42%)' : 'rgb(22 22 28 / 24%)',
    '--danger': dark ? '#ff9e9e' : '#a74436',
    '--success': dark ? '#8ce4c0' : '#276a54',
  }
  const applyPreviewTokens = (elementStyle = {}) => ({
    background: 'var(--glass-bg)',
    borderColor: 'var(--glass-border)',
    boxShadow: 'var(--glass-shadow), inset 0 1px 0 var(--glass-highlight)',
    backdropFilter: glass ? 'blur(8px) saturate(150%)' : 'none',
    ...elementStyle,
  })

  return <span className="theme-preview" data-preview-skin={skin} data-mode={mode} style={{ ...tokens, background: 'var(--bg-gradient)' }} aria-hidden="true">
    <span className="theme-preview-ambient" style={{ background: 'var(--bg-gradient)' }} />
    <span className="theme-preview-rail" style={applyPreviewTokens()}><i style={{ background: 'var(--accent)' }} /><i /><i /></span>
    <span className="theme-preview-content">
      <span className="theme-preview-heading" style={{ background: 'var(--text-primary)' }} />
      <span className="theme-preview-feature">
        <span className="theme-preview-art" />
        <span className="theme-preview-copy"><i style={{ background: 'var(--text-primary)' }} /><i style={{ background: 'var(--text-muted)' }} /></span>
      </span>
      <span className="theme-preview-player" style={applyPreviewTokens()}><i style={{ background: 'var(--accent)' }} /><i style={{ background: 'var(--text-primary)' }} /></span>
    </span>
  </span>
}
